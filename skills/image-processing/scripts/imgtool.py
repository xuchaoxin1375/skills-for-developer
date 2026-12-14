#!/usr/bin/env python3
# /// script
# requires-python = ">=3.10"
# dependencies = ["Pillow>=11.3"]
# ///
"""imgtool.py - 图片批量转换、压缩与检查。

默认策略：输出到独立文件或独立目录、仅当体积变小才替换、清除 EXIF/GPS 但保留 ICC、
不放大、不默认处理动图。需要覆盖源文件时显式使用 --in-place。

依赖：Python 3.10+、Pillow>=11.3（AVIF 内置支持）；HEIC 输入可选安装 pillow-heif。
"""

from __future__ import annotations

import argparse
import csv
import json
import logging
import os
import sys
import tempfile
import time
from collections.abc import Sequence
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import asdict, dataclass
from pathlib import Path

try:
    from PIL import (
        Image,
        ImageColor,
        ImageFile,
        ImageOps,
        UnidentifiedImageError,
        features,
    )
except ImportError as exc:  # pragma: no cover - 依赖缺失时直接给出可读提示
    sys.stderr.write('缺少 Pillow：python -m pip install "Pillow>=11.3"\n')
    raise SystemExit(3) from exc

logger = logging.getLogger("imgtool")

SUPPORTED_SUFFIXES = {
    ".jpg",
    ".jpeg",
    ".jfif",
    ".png",
    ".webp",
    ".avif",
    ".heic",
    ".heif",
    ".tif",
    ".tiff",
    ".bmp",
    ".gif",
}

FORMAT_EXT = {
    "webp": ".webp",
    "avif": ".avif",
    "jpeg": ".jpg",
    "png": ".png",
}

SUFFIX_FORMAT = {
    ".jpg": "JPEG",
    ".jpeg": "JPEG",
    ".jfif": "JPEG",
    ".png": "PNG",
    ".webp": "WEBP",
    ".avif": "AVIF",
    ".tif": "TIFF",
    ".tiff": "TIFF",
    ".bmp": "BMP",
    ".gif": "GIF",
}

FORMAT_ALIASES = {
    "jpeg": "jpg",
    "jfif": "jpg",
    "tif": "tiff",
    "heif": "heic",
}

PILLOW_TO_EXT = {
    "JPEG": ".jpg",
    "PNG": ".png",
    "WEBP": ".webp",
    "AVIF": ".avif",
    "TIFF": ".tif",
    "BMP": ".bmp",
    "GIF": ".gif",
}

# 参考既有压缩脚本的按体积分档规则：小图高质量，大图低质量（单位 KB）。
AUTO_QUALITY_RULE = "0,50,75;50,100,60;100,200,45;200,100000,30"
DEFAULT_WORKERS = min(8, max(1, os.cpu_count() or 4))


@dataclass(frozen=True)
class Task:
    """一张图片的输入与输出路径。"""

    source: Path
    target: Path


@dataclass
class Result:
    """单张图片的处理结果，同时用于日志、汇总与 CSV。"""

    source: str
    target: str
    status: str
    src_bytes: int = 0
    out_bytes: int = 0
    width: int = 0
    height: int = 0
    format: str = ""
    note: str = ""

    @property
    def saved_bytes(self) -> int:
        if self.status != "ok":
            return 0
        return max(0, self.src_bytes - self.out_bytes)


def human_size(num_bytes: int) -> str:
    """把字节数格式化为便于阅读的大小。"""
    value = float(num_bytes)
    for unit in ("B", "KB", "MB", "GB"):
        if value < 1024 or unit == "GB":
            return f"{value:.1f}{unit}" if unit != "B" else f"{int(value)}B"
        value /= 1024
    return f"{value:.1f}GB"


def parse_size(value: str) -> tuple[int, int]:
    """解析 WxH 或 W,H 形式的尺寸。"""
    raw = value.lower().replace(",", "x")
    parts = raw.split("x")
    if len(parts) != 2:
        raise argparse.ArgumentTypeError("尺寸格式应为 WxH，例如 1600x1600")
    try:
        width, height = int(parts[0]), int(parts[1])
    except ValueError as exc:
        raise argparse.ArgumentTypeError("尺寸必须为正整数") from exc
    if width <= 0 or height <= 0:
        raise argparse.ArgumentTypeError("尺寸必须为正整数")
    return width, height


def parse_quality_rule(rule: str) -> list[tuple[int, int, int]]:
    """解析 min,max,quality 分号分隔规则，min/max 单位为 KB。"""
    segments: list[tuple[int, int, int]] = []
    for segment in rule.split(";"):
        segment = segment.strip()
        if not segment:
            continue
        parts = segment.split(",")
        if len(parts) != 3:
            raise ValueError(f"质量规则片段应为 min,max,quality: {segment}")
        try:
            low, high, quality = (int(part.strip()) for part in parts)
        except ValueError as exc:
            raise ValueError(f"质量规则片段不是整数: {segment}") from exc
        if low < 0 or high <= low or not 1 <= quality <= 100:
            raise ValueError(f"质量规则片段越界: {segment}")
        segments.append((low, high, quality))
    if not segments:
        raise ValueError("质量规则为空")
    return segments


def quality_from_rule(rule: Sequence[tuple[int, int, int]], size_bytes: int) -> int:
    """按体积区间返回 quality；未命中时返回最后一个档位。"""
    size_kb = size_bytes / 1024
    for low, high, quality in rule:
        if low <= size_kb < high:
            return quality
    return rule[-1][2]


def supported_image(path: Path) -> bool:
    """按扩展名判断是否为待处理图片。"""
    return path.is_file() and path.suffix.lower() in SUPPORTED_SUFFIXES


def normalize_format_name(value: str) -> str:
    """把 jpeg/jfif/tif/heif 等别名归一到稳定比较名。"""
    name = value.strip().lower().lstrip(".")
    return FORMAT_ALIASES.get(name, name)


def is_relative_to(path: Path, root: Path) -> bool:
    """兼容旧 Python 的 Path.is_relative_to。"""
    try:
        path.relative_to(root)
        return True
    except ValueError:
        return False


def path_key(path: Path) -> str:
    """用于比较/去重的规范化绝对路径键。"""
    return os.path.normcase(os.path.abspath(path))


def collect_images(
    inputs: Sequence[Path], recurse: bool, excluded_roots: Sequence[Path]
) -> list[Path]:
    """收集输入路径下的图片，并排除输出目录，避免递归时处理自己生成的文件。"""
    found: list[Path] = []
    excluded = [root.expanduser().resolve() for root in excluded_roots if root]
    for raw in inputs:
        path = raw.expanduser().absolute()
        if path.is_file():
            if supported_image(path):
                found.append(path)
            else:
                logger.warning("跳过非图片文件: %s", path)
            continue
        if path.is_dir():
            iterator = path.rglob("*") if recurse else path.glob("*")
            for candidate in iterator:
                if not supported_image(candidate):
                    continue
                try:
                    resolved = candidate.resolve()
                except OSError:
                    resolved = candidate
                if any(is_relative_to(resolved, root) for root in excluded):
                    continue
                found.append(candidate.absolute())
            continue
        logger.warning("输入路径不存在: %s", path)
    unique: dict[str, Path] = {}
    for path in found:
        try:
            key = str(path.resolve())
        except OSError:
            key = str(path.absolute())
        unique.setdefault(key, path)
    return sorted(unique.values(), key=lambda item: str(item).lower())


def target_extension(args: argparse.Namespace, source: Path) -> str:
    """计算目标扩展名；fake-extension 时沿用源扩展名。"""
    if args.fake_extension:
        if not source.suffix:
            raise ValueError(f"假后缀模式要求源文件有扩展名: {source}")
        if source.suffix.lower() not in {".jpg", ".jpeg", ".jfif", ".png", ".webp"}:
            raise ValueError(
                f"--fake-extension 只适用于 .jpg/.jpeg/.jfif/.png/.webp 源文件: {source}"
            )
        return source.suffix.lower()
    if args.format == "keep":
        if not source.suffix:
            raise ValueError(f"--format keep 要求源文件有扩展名: {source}")
        if source.suffix.lower() in (".heic", ".heif"):
            raise ValueError(
                "--format keep 不支持 HEIC/HEIF 输出，请显式选择 webp/jpeg/png"
            )
        if (
            source.suffix.lower() not in PILLOW_TO_EXT.values()
            and source.suffix.lower()
            not in {
                ".jpeg",
                ".jfif",
                ".tif",
                ".tiff",
            }
        ):
            raise ValueError(f"不支持的 keep 输出扩展名: {source.suffix}")
        return source.suffix.lower()
    return FORMAT_EXT[args.format]


def default_output_root(input_path: Path) -> Path:
    """未指定 --output-dir 时，目录输入的默认输出目录。"""
    return input_path.parent / f"{input_path.name}-compressed"


def build_tasks(args: argparse.Namespace, files: Sequence[Path]) -> list[Task]:
    """把输入文件映射为输出任务；in-place 允许替换源文件。"""
    input_dirs = [path.expanduser().absolute() for path in args.inputs if path.is_dir()]
    multiple_inputs = len(args.inputs) > 1
    tasks: list[Task] = []
    for source in files:
        extension = target_extension(args, source)
        if args.in_place:
            target = (
                source
                if extension == source.suffix.lower()
                else source.with_suffix(extension)
            )
            tasks.append(Task(source=source, target=target))
            continue
        owner = next(
            (root for root in input_dirs if is_relative_to(source, root)), None
        )
        if owner is not None:
            base = args.output_dir if args.output_dir else default_output_root(owner)
            if args.output_dir and multiple_inputs:
                base = base / owner.name
            relative = source.relative_to(owner)
            target = base / relative.with_suffix(extension)
        else:
            base = args.output_dir if args.output_dir else source.parent
            filename = f"{source.stem}{extension}"
            if args.output_dir is None and filename == source.name:
                filename = f"{source.stem}-compressed{extension}"
            target = base / filename
        tasks.append(Task(source=source, target=target))
    seen: dict[str, Path] = {}
    for task in tasks:
        key = path_key(task.target)
        if key in seen:
            raise ValueError(
                f"输出路径冲突: {task.source} 与 {seen[key]} 都会写到 {task.target}；请分开处理或指定输出目录"
            )
        seen[key] = task.source
        if not args.in_place and path_key(task.source) == key:
            raise ValueError(f"输出路径与源文件相同但未使用 --in-place: {task.source}")
    return tasks


def ensure_format_support(output_format: str) -> None:
    """检查 Pillow 是否具备目标编码能力。"""
    if output_format == "JPEG":
        supported = bool(features and features.check("jpg"))
        hint = "Pillow 缺少 JPEG 支持"
    elif output_format == "PNG":
        supported = bool(features and features.check("zlib"))
        hint = "Pillow 缺少 PNG/zlib 支持"
    elif output_format == "WEBP":
        supported = bool(features and features.check("webp"))
        hint = "Pillow 缺少 WebP 支持"
    elif output_format == "AVIF":
        supported = bool(features and features.check("avif"))
        hint = "Pillow 缺少 AVIF 支持；请升级到 Pillow>=11.3，或安装 pillow-avif-plugin"
    elif output_format in {"TIFF", "BMP", "GIF"}:
        supported = True
        hint = ""
    else:
        supported = False
        hint = f"未知输出格式: {output_format}"
    if not supported:
        raise RuntimeError(hint)


def load_optional_plugins() -> None:
    """注册可选的 HEIC/AVIF 解码插件。"""
    try:
        import pillow_heif  # type: ignore[import-not-found]

        pillow_heif.register_heif_opener()
        logger.debug("已启用 pillow-heif")
    except ImportError:
        pass
    if features is not None and not features.check("avif"):
        try:
            import pillow_avif  # type: ignore[import-not-found]  # noqa: F401

            logger.debug("已启用 pillow-avif-plugin")
        except ImportError:
            pass


def apply_pixel_limit(args: argparse.Namespace) -> None:
    """按 CLI 覆盖 Pillow 的像素保护上限；0 表示关闭。"""
    max_pixels = getattr(args, "max_pixels", None)
    if max_pixels is not None:
        Image.MAX_IMAGE_PIXELS = max_pixels or None
        if max_pixels == 0:
            logger.warning("已关闭 Pillow 像素保护；只对可信本地文件使用")


def resolve_output_format(args: argparse.Namespace, source: Path) -> str:
    """把 CLI 目标格式转换为 Pillow 格式名。"""
    if args.format != "keep":
        return args.format.upper()
    suffix = source.suffix.lower()
    output_format = SUFFIX_FORMAT.get(suffix)
    if not output_format:
        raise ValueError(f"无法从扩展名判断输出格式: {source.suffix}")
    return output_format


def prepare_mode(
    image: Image.Image,
    output_format: str,
    flatten_color: str,
    source_label: str = "",
    will_resize: bool = False,
) -> Image.Image:
    """把图像模式转换为目标格式可保存的模式，并按需拍平透明通道。"""
    has_alpha = image.mode in {"RGBA", "LA", "PA"} or "transparency" in image.info
    if output_format == "JPEG":
        if has_alpha:
            rgba = image.convert("RGBA")
            background = Image.new("RGB", rgba.size, ImageColor.getrgb(flatten_color))
            background.paste(rgba, mask=rgba.getchannel("A"))
            return background
        if image.mode == "CMYK":
            logger.warning("CMYK 转 RGB 未做色彩管理，颜色可能偏移: %s", source_label)
            return image.convert("RGB")
        if image.mode not in {"RGB", "L"}:
            return image.convert("RGB")
        return image

    if image.mode == "CMYK":
        logger.warning("CMYK 转 RGB 未做色彩管理，颜色可能偏移: %s", source_label)
        return image.convert("RGB")
    if image.mode in {"P", "PA", "1"}:
        if output_format == "PNG" and not will_resize:
            return image
        if has_alpha:
            return image.convert("RGBA")
        return image.convert("RGB")
    if image.mode not in {"RGB", "RGBA", "L", "LA"}:
        logger.warning("图像模式 %s 将转换为 8 位 RGB(A): %s", image.mode, source_label)
        return image.convert("RGBA" if has_alpha else "RGB")
    return image


def resize_image(
    image: Image.Image, max_size: tuple[int, int] | None
) -> tuple[Image.Image, tuple[int, int], tuple[int, int], bool]:
    """等比缩小到不超过 max_size，不放大。"""
    old_size = image.size
    if not max_size:
        return image, old_size, old_size, False
    max_width, max_height = max_size
    width, height = image.size
    if width <= max_width and height <= max_height:
        return image, old_size, old_size, False
    ratio = min(max_width / width, max_height / height)
    new_size = (max(1, int(width * ratio)), max(1, int(height * ratio)))
    image = image.resize(new_size, Image.Resampling.LANCZOS)
    return image, old_size, new_size, True


def save_kwargs(
    args: argparse.Namespace,
    output_format: str,
    quality: int,
    exif: bytes | None,
    icc_profile: bytes | None,
) -> dict[str, object]:
    """按格式生成 Pillow 保存参数。"""
    kwargs: dict[str, object] = {}
    if output_format == "WEBP":
        kwargs["quality"] = quality
        kwargs["method"] = 6
        if args.lossless:
            kwargs["lossless"] = True
    elif output_format == "JPEG":
        kwargs.update(quality=quality, optimize=True, progressive=True)
    elif output_format == "PNG":
        kwargs.update(optimize=True, compress_level=9)
    elif output_format == "AVIF":
        kwargs.update(quality=quality, speed=args.avif_speed)
    elif output_format == "TIFF":
        kwargs.update(compression="tiff_deflate")
    elif output_format == "GIF":
        kwargs.update(optimize=True)
    if (
        icc_profile
        and not args.strip_icc
        and output_format in {"JPEG", "WEBP", "PNG", "AVIF", "TIFF"}
    ):
        kwargs["icc_profile"] = icc_profile
    if (
        exif
        and args.keep_exif
        and output_format in {"JPEG", "WEBP", "PNG", "AVIF", "TIFF"}
    ):
        kwargs["exif"] = exif
    return kwargs


def verify_output(
    path: Path, expected_format: str, expected_size: tuple[int, int]
) -> None:
    """重新打开产物，确认可解码、尺寸与格式符合预期。"""
    with Image.open(path) as check:
        check.load()
        if check.size != expected_size:
            raise RuntimeError(f"产物尺寸异常: {check.size} != {expected_size}")
        if check.format != expected_format:
            raise RuntimeError(f"产物格式异常: {check.format} != {expected_format}")


def process_image(
    task: Task,
    args: argparse.Namespace,
    quality_rule: Sequence[tuple[int, int, int]] | None,
) -> Result:
    """处理一张图片；异常转换为失败结果，不中断整批任务。"""
    source = task.source
    target = task.target
    result = Result(source=str(source), target=str(target), status="failed")
    temp_path: Path | None = None
    try:
        src_size = source.stat().st_size
        result.src_bytes = src_size
        if args.min_kb and src_size < args.min_kb * 1024:
            result.status = "skipped"
            result.note = f"小于 {args.min_kb:g}KB"
            return result
        # in-place 允许替换源文件本身；若格式变化产生新文件，已有目标同样需要 --overwrite。
        if (
            target.exists()
            and path_key(target) != path_key(source)
            and not args.overwrite
        ):
            result.status = "skipped"
            result.note = "输出已存在（用 --overwrite 覆盖）"
            return result

        output_format = resolve_output_format(args, source)
        ensure_format_support(output_format)
        if args.lossless and output_format not in {"WEBP", "PNG"}:
            raise ValueError("--lossless 只适用于 WebP/PNG 输出")

        with Image.open(source) as opened:
            opened.load()
            frames = getattr(opened, "n_frames", 1)
            if frames > 1 and not args.first_frame:
                result.status = "skipped"
                result.note = (
                    f"多帧图片（{frames} 帧），默认跳过；用 --first-frame 只处理首帧"
                )
                return result
            if args.format == "keep" and opened.format:
                expected = SUFFIX_FORMAT.get(source.suffix.lower())
                if expected and opened.format != expected:
                    raise ValueError(
                        f"源扩展名 {source.suffix} 与实际格式 {opened.format} 不一致；请显式选择输出格式"
                    )
            if frames > 1:
                opened.seek(0)
            image = ImageOps.exif_transpose(opened)
            exif = image.info.get("exif") if args.keep_exif else None
            icc_profile = image.info.get("icc_profile")
            will_resize = bool(
                args.max_size
                and (image.width > args.max_size[0] or image.height > args.max_size[1])
            )
            image = prepare_mode(
                image,
                output_format,
                args.flatten_color,
                source_label=str(source),
                will_resize=will_resize,
            )
            image, old_size, new_size, resized = resize_image(image, args.max_size)
            # 在关闭源文件前确保像素已读入内存，避免 Windows 上覆盖时文件仍被占用。
            image.load()

        if quality_rule is None:
            quality_rule = parse_quality_rule(AUTO_QUALITY_RULE)
        if args.quality_rule or args.quality == "auto":
            quality_size = int(
                src_size
                * (new_size[0] * new_size[1])
                / max(1, old_size[0] * old_size[1])
            )
            quality = quality_from_rule(quality_rule, quality_size)
        else:
            quality = int(args.quality)
        if resized:
            quality = min(100, quality + 5)

        target.parent.mkdir(parents=True, exist_ok=True)
        fd, temp_name = tempfile.mkstemp(
            prefix=f".{target.stem}.", suffix=target.suffix, dir=str(target.parent)
        )
        os.close(fd)
        temp_path = Path(temp_name)
        kwargs = save_kwargs(args, output_format, quality, exif, icc_profile)
        image.save(temp_path, format=output_format, **kwargs)
        out_size = temp_path.stat().st_size
        verify_output(temp_path, output_format, image.size)
        result.out_bytes = out_size
        result.width, result.height = image.size
        result.format = output_format
        if out_size >= src_size and not args.allow_bigger:
            result.status = "skipped"
            result.note = (
                f"产物未变小（{human_size(out_size)} >= {human_size(src_size)}）"
            )
            return result
        os.replace(temp_path, target)
        temp_path = None
        cleanup_note = ""
        if args.in_place and path_key(source) != path_key(target):
            try:
                source.unlink()
            except OSError as exc:
                cleanup_note = f"；原文件未删除: {exc}"
        result.status = "ok"
        lossless_output = output_format == "PNG" or (
            output_format == "WEBP" and args.lossless
        )
        quality_note = "lossless" if lossless_output else f"quality={quality}"
        result.note = (
            f"{human_size(src_size)} -> {human_size(out_size)}"
            f"（{quality_note}，{old_size[0]}x{old_size[1]} -> {image.size[0]}x{image.size[1]}）"
            f"{cleanup_note}"
        )
        return result
    except Exception as exc:  # noqa: BLE001 - 单张失败不拖垮整批；KeyboardInterrupt 等 BaseException 不捕获
        result.status = "failed"
        result.note = str(exc)
        if (
            source.suffix.lower() in {".heic", ".heif"}
            and "cannot identify" in str(exc).lower()
        ):
            result.note += (
                "；HEIC 输入需要 pillow-heif：python -m pip install pillow-heif"
            )
        return result
    finally:
        if temp_path is not None and temp_path.exists():
            temp_path.unlink()


def print_summary(results: Sequence[Result], elapsed: float) -> None:
    """输出批次汇总，失败项给出重跑提示。"""
    ok = [item for item in results if item.status == "ok"]
    skipped = [item for item in results if item.status == "skipped"]
    failed = [item for item in results if item.status == "failed"]
    before = sum(item.src_bytes for item in ok)
    after = sum(item.out_bytes for item in ok)
    saved = max(0, before - after)
    percent = (saved / before * 100) if before else 0
    logger.info("=" * 60)
    logger.info(
        "汇总: 总数=%d 成功=%d 跳过=%d 失败=%d 用时=%.1fs",
        len(results),
        len(ok),
        len(skipped),
        len(failed),
        elapsed,
    )
    if ok:
        logger.info(
            "体积: %s -> %s，节省 %s（%.1f%%）",
            human_size(before),
            human_size(after),
            human_size(saved),
            percent,
        )
    if failed:
        logger.warning("失败项可用同一条命令重跑；加 --log-level DEBUG 查看细节")
        for item in failed:
            logger.warning("FAIL %s: %s", item.source, item.note)


def write_report(path: Path, results: Sequence[Result]) -> None:
    """写出 UTF-8 BOM 的 CSV，便于 Excel 直接打开。"""
    path.parent.mkdir(parents=True, exist_ok=True)
    fields = [
        "source",
        "target",
        "status",
        "src_bytes",
        "out_bytes",
        "saved_bytes",
        "width",
        "height",
        "format",
        "note",
    ]
    with path.open("w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=fields)
        writer.writeheader()
        for item in results:
            row = asdict(item)
            row["saved_bytes"] = item.saved_bytes
            writer.writerow(row)


def command_compress(args: argparse.Namespace) -> int:
    """执行批量压缩/转换。"""
    load_optional_plugins()
    apply_pixel_limit(args)
    if args.allow_truncated:
        ImageFile.LOAD_TRUNCATED_IMAGES = True
    quality_rule = parse_quality_rule(args.quality_rule or AUTO_QUALITY_RULE)
    excluded_roots: list[Path] = []
    if args.output_dir:
        excluded_roots.append(args.output_dir)
    else:
        excluded_roots.extend(
            default_output_root(path) for path in args.inputs if path.is_dir()
        )
    files = collect_images(args.inputs, args.recurse, excluded_roots)
    skip_formats = getattr(args, "skip_format_set", set())
    if skip_formats:
        files = [
            path
            for path in files
            if normalize_format_name(path.suffix) not in skip_formats
        ]
    if not files:
        logger.error("没有找到可处理的图片")
        return 1
    try:
        tasks = build_tasks(args, files)
    except ValueError as exc:
        logger.error("无法生成输出计划: %s", exc)
        return 1
    logger.info(
        "计划: %d 张图片，格式=%s，质量=%s，尺寸上限=%s，并发=%d%s",
        len(tasks),
        args.format,
        "lossless"
        if args.format == "png" or args.lossless
        else (args.quality_rule or args.quality),
        f"{args.max_size[0]}x{args.max_size[1]}" if args.max_size else "不缩放",
        args.workers,
        "，in-place" if args.in_place else "",
    )
    if args.dry_run:
        for task in tasks:
            logger.info("PLAN %s -> %s", task.source, task.target)
        return 0

    started = time.monotonic()
    results: list[Result] = []
    if args.workers == 1:
        for task in tasks:
            result = process_image(task, args, quality_rule)
            results.append(result)
            log_result(result)
    else:
        with ThreadPoolExecutor(max_workers=args.workers) as executor:
            futures = {
                executor.submit(process_image, task, args, quality_rule): task
                for task in tasks
            }
            for future in as_completed(futures):
                result = future.result()
                results.append(result)
                log_result(result)
    results.sort(key=lambda item: item.source.lower())
    elapsed = time.monotonic() - started
    if args.report:
        write_report(args.report, results)
        logger.info("报告已写入: %s", args.report)
    print_summary(results, elapsed)
    return 1 if any(item.status == "failed" for item in results) else 0


def log_result(result: Result) -> None:
    """按状态输出单条结果，失败与跳过走警告级别。"""
    if result.status == "ok":
        logger.info("OK   %s -> %s %s", result.source, result.target, result.note)
    elif result.status == "skipped":
        logger.warning("SKIP %s: %s", result.source, result.note)
    else:
        logger.error("FAIL %s: %s", result.source, result.note)


def inspect_one(path: Path) -> dict[str, object]:
    """读取单张图片的基本信息与元数据状态。"""
    with Image.open(path) as image:
        exif = image.getexif()
        orientation = exif.get(0x0112)
        gps = False
        try:
            gps = bool(exif.get_ifd(0x8825))
        except (KeyError, AttributeError, OSError):
            gps = False
        actual = image.format or "UNKNOWN"
        expected = PILLOW_TO_EXT.get(actual)
        suffix = path.suffix.lower()
        equivalents = {
            ".jpg": {".jpg", ".jpeg", ".jfif"},
            ".tif": {".tif", ".tiff"},
        }
        mismatch = bool(
            expected and suffix not in equivalents.get(expected, {expected})
        )
        return {
            "path": str(path),
            "format": actual,
            "width": image.width,
            "height": image.height,
            "mode": image.mode,
            "frames": getattr(image, "n_frames", 1),
            "bytes": path.stat().st_size,
            "orientation": orientation,
            "exif": bool(image.info.get("exif")),
            "gps": gps,
            "icc": bool(image.info.get("icc_profile")),
            "ext_mismatch": mismatch,
        }


def command_inspect(args: argparse.Namespace) -> int:
    """输出图片清单，用于压缩前盘点和压缩后验收。"""
    load_optional_plugins()
    apply_pixel_limit(args)
    files = collect_images(args.inputs, args.recurse, [])
    if not files:
        logger.error("没有找到可检查的图片")
        return 1
    items: list[dict[str, object]] = []
    failures = 0
    for path in files:
        try:
            items.append(inspect_one(path))
        except (
            UnidentifiedImageError,
            OSError,
            ValueError,
            Image.DecompressionBombError,
        ) as exc:
            failures += 1
            logger.error("FAIL %s: %s", path, exc)
    if args.json:
        print(json.dumps(items, ensure_ascii=False, indent=2))
    else:
        print(
            "path\tformat\twidth\theight\tmode\tframes\tbytes\torientation\texif\tgps\ticc\text_mismatch"
        )
        for item in items:
            print(
                "\t".join(
                    str(item[key])
                    for key in (
                        "path",
                        "format",
                        "width",
                        "height",
                        "mode",
                        "frames",
                        "bytes",
                        "orientation",
                        "exif",
                        "gps",
                        "icc",
                        "ext_mismatch",
                    )
                )
            )
    logger.info("检查完成: %d 张，失败 %d 张", len(items), failures)
    return 1 if failures else 0


def add_common_input_args(parser: argparse.ArgumentParser) -> None:
    """加入 inspect/compress 共用的输入参数。"""
    parser.add_argument("inputs", nargs="+", type=Path, help="输入图片文件或目录")
    parser.add_argument("--recurse", action="store_true", help="递归处理子目录")
    parser.add_argument(
        "--max-pixels",
        type=int,
        default=None,
        help="Pillow 像素保护上限；0 表示关闭（仅可信本地文件）",
    )


def add_log_level(parser: argparse.ArgumentParser) -> None:
    """加入日志级别参数。"""
    parser.add_argument(
        "--log-level",
        choices=["DEBUG", "INFO", "WARNING", "ERROR"],
        default="INFO",
        help="日志级别（默认 INFO）",
    )


def build_parser() -> argparse.ArgumentParser:
    """构建命令行解析器。"""
    parser = argparse.ArgumentParser(
        prog="imgtool.py",
        description="图片批量转换、压缩与检查（Pillow）",
        epilog=(
            "示例:\n"
            "  python -X utf8 imgtool.py inspect photos --recurse\n"
            "  python -X utf8 imgtool.py compress photos -o photos-web --format webp "
            "--quality auto --max-size 1600x1600 --recurse\n"
            "  python -X utf8 imgtool.py compress screenshots -o screenshots-out --format png --recurse\n"
            "  python -X utf8 imgtool.py compress assets -o assets-out --format keep --quality auto --overwrite"
        ),
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument("--version", action="version", version="%(prog)s 2026.12.14")
    subparsers = parser.add_subparsers(dest="command", required=True)

    compress = subparsers.add_parser("compress", help="批量转换/压缩图片")
    add_common_input_args(compress)
    compress.add_argument(
        "-o",
        "--output-dir",
        type=Path,
        help="输出目录；省略时目录输入写到同级 <name>-compressed，文件写到 <stem>-compressed.<ext>",
    )
    compress.add_argument(
        "-f",
        "--format",
        choices=["webp", "avif", "jpeg", "png", "keep"],
        default="webp",
        help="目标格式（默认 webp；keep 表示沿用源格式）",
    )
    compress.add_argument(
        "-q",
        "--quality",
        default="auto",
        help="质量 1-100 或 auto（默认 auto，按体积分档）",
    )
    compress.add_argument(
        "--quality-rule",
        help="自定义分档规则，如 '0,50,80;50,200,60;200,100000,45'（单位 KB）",
    )
    compress.add_argument(
        "--max-size",
        type=parse_size,
        metavar="WxH",
        help="等比缩小到不超过 WxH，不放大；省略则不缩放",
    )
    compress.add_argument(
        "--min-kb", type=float, default=0, help="跳过小于该 KB 的文件（默认 0）"
    )
    compress.add_argument(
        "--skip-format", default="", help="跳过的源格式，逗号分隔，如 heic,avif"
    )
    compress.add_argument(
        "--in-place", action="store_true", help="允许替换源文件；格式变化时会删除原文件"
    )
    compress.add_argument(
        "--overwrite", action="store_true", help="覆盖已存在的输出文件"
    )
    compress.add_argument(
        "--keep-exif",
        action="store_true",
        help="保留 EXIF（默认清除，EXIF 方向仍会先应用）",
    )
    compress.add_argument(
        "--strip-icc", action="store_true", help="同时清除 ICC 色彩配置（默认保留）"
    )
    compress.add_argument(
        "--lossless", action="store_true", help="WebP/PNG 无损模式；JPEG/AVIF 不支持"
    )
    compress.add_argument(
        "--fake-extension",
        action="store_true",
        help="WebP 内容沿用源扩展名（默认关闭；本地看图与 MIME 校验可能失败）",
    )
    compress.add_argument(
        "--first-frame", action="store_true", help="多帧图片只处理首帧（默认跳过）"
    )
    compress.add_argument(
        "--allow-bigger", action="store_true", help="即使产物更大也保留"
    )
    compress.add_argument(
        "--allow-truncated",
        action="store_true",
        help="允许处理被截断的图片（可能产出破损图）",
    )
    compress.add_argument(
        "--flatten-color",
        default="#FFFFFF",
        help="透明图转 JPEG 时的背景色（默认 #FFFFFF）",
    )
    compress.add_argument(
        "--avif-speed",
        type=int,
        choices=range(11),
        default=6,
        help="AVIF 编码速度 0-10（默认 6）",
    )
    compress.add_argument(
        "--workers",
        type=int,
        default=DEFAULT_WORKERS,
        help=f"并发线程数（默认 {DEFAULT_WORKERS}）",
    )
    compress.add_argument("--dry-run", action="store_true", help="只打印计划，不写文件")
    compress.add_argument("--report", type=Path, help="把逐项结果写入 CSV（UTF-8 BOM）")
    add_log_level(compress)

    inspect = subparsers.add_parser(
        "inspect", help="检查图片格式、尺寸、EXIF/GPS/ICC 与扩展名一致性"
    )
    add_common_input_args(inspect)
    inspect.add_argument("--json", action="store_true", help="输出 JSON")
    add_log_level(inspect)
    return parser


def validate_args(parser: argparse.ArgumentParser, args: argparse.Namespace) -> None:
    """在运行前检查互斥与取值约束。"""
    if getattr(args, "max_pixels", None) is not None and args.max_pixels < 0:
        parser.error("--max-pixels 不能为负数；0 表示关闭保护")
    if args.command != "compress":
        return
    if args.in_place and args.output_dir:
        parser.error("--in-place 与 --output-dir 不能同时使用")
    if args.output_dir:
        output_root = args.output_dir.expanduser().resolve()
        for input_path in args.inputs:
            if input_path.is_dir() and input_path.expanduser().resolve() == output_root:
                parser.error("--output-dir 不能与输入目录相同；原地替换请用 --in-place")
    if args.fake_extension and args.format != "webp":
        parser.error("--fake-extension 只能与 --format webp 一起使用")
    if args.lossless and args.format not in {"webp", "png", "keep"}:
        parser.error("--lossless 只适用于 WebP/PNG（或 keep 到这两种格式）")
    if args.quality != "auto":
        try:
            quality = int(args.quality)
        except ValueError:
            parser.error("--quality 必须是 1-100 或 auto")
        if not 1 <= quality <= 100:
            parser.error("--quality 必须在 1-100 之间")
    if args.quality_rule and args.quality != "auto":
        parser.error("--quality-rule 与 --quality 数值不能同时使用")
    try:
        parse_quality_rule(args.quality_rule or AUTO_QUALITY_RULE)
    except ValueError as exc:
        parser.error(str(exc))
    if args.workers < 1 or args.workers > 64:
        parser.error("--workers 必须在 1-64 之间")
    if args.min_kb < 0:
        parser.error("--min-kb 不能为负数")
    try:
        ImageColor.getrgb(args.flatten_color)
    except ValueError:
        parser.error(f"--flatten-color 不是有效颜色: {args.flatten_color}")
    skip = {
        normalize_format_name(item)
        for item in args.skip_format.split(",")
        if item.strip()
    }
    supported_formats = {normalize_format_name(suffix) for suffix in SUPPORTED_SUFFIXES}
    if skip and not skip <= supported_formats:
        unknown = sorted(skip - supported_formats)
        parser.error(f"--skip-format 含未知格式: {','.join(unknown)}")
    args.skip_format_set = skip


def main(argv: Sequence[str] | None = None) -> int:
    """入口函数：返回进程退出码。"""
    parser = build_parser()
    args = parser.parse_args(argv)
    logging.basicConfig(
        level=getattr(logging, args.log_level),
        format="%(asctime)s [%(levelname)s] %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
        stream=sys.stderr,
    )
    validate_args(parser, args)
    if args.command == "inspect":
        return command_inspect(args)
    return command_compress(args)


if __name__ == "__main__":
    sys.exit(main())
