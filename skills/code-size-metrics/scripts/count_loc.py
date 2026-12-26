#!/usr/bin/env python3
"""count_loc.py - 统计仓库文本文件的行数、语言与目录分布。

用法:
    python <skill>/scripts/count_loc.py
    python <skill>/scripts/count_loc.py . --format markdown --top 20
    python <skill>/scripts/count_loc.py . --format json --by-file --output loc-count.json
    python <skill>/scripts/count_loc.py --output loc-report.md

默认扫描当前工作目录，以 git 跟踪文件和未忽略的新文件为范围，自动排除
node_modules、虚拟环境、构建产物和缓存目录；不在 git 仓库内时退化为剪枝后的目录遍历。
提供的分类是通用默认值，项目可按实际结构调整 LANGUAGES 与 PRUNE_DIRS。

统计口径:
    - 总行数为物理行，空行单列。
    - 注释行只识别整行注释（含 Python 文档字符串），为估算值。
    - 代码/内容行 = 总行数 - 空行 - 注释行。
"""

from __future__ import annotations

import argparse
import json
import logging
import os
import subprocess
import sys
import unicodedata
from collections import defaultdict
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path

logger = logging.getLogger("count_loc")

CATEGORY_ORDER = ("源码", "文档", "配置", "数据", "锁文件", "其他")
PRUNE_DIRS = {
    ".git",
    ".hg",
    ".svn",
    ".venv",
    "venv",
    "node_modules",
    "__pycache__",
    ".mypy_cache",
    ".ruff_cache",
    ".pytest_cache",
    ".next",
    ".turbo",
    "dist",
    "build",
    "coverage",
    "htmlcov",
    ".runtime",
    "test-results",
    "playwright-report",
}


@dataclass(frozen=True)
class Language:
    """一种语言的显示名、分类与注释语法。"""

    label: str
    category: str
    line_comments: tuple[str, ...] = ()
    block_comments: tuple[tuple[str, str], ...] = ()


LANGUAGES: dict[str, Language] = {
    "python": Language("Python", "源码", ("#",), (('"""', '"""'), ("'''", "'''"))),
    "typescript": Language("TypeScript", "源码", ("//",), (("/*", "*/"),)),
    "javascript": Language("JavaScript", "源码", ("//",), (("/*", "*/"),)),
    "css": Language("CSS/样式", "源码", ("//",), (("/*", "*/"),)),
    "html": Language("HTML", "源码", (), (("<!--", "-->"),)),
    "vue": Language("Vue/Svelte", "源码", ("//",), (("/*", "*/"), ("<!--", "-->"))),
    "shell": Language("Shell", "源码", ("#",)),
    "powershell": Language("PowerShell", "源码", ("#",), (("<#", "#>"),)),
    "sql": Language("SQL", "源码", ("--",), (("/*", "*/"),)),
    "c_like": Language("C/C++/Java/C#", "源码", ("//",), (("/*", "*/"),)),
    "go": Language("Go", "源码", ("//",), (("/*", "*/"),)),
    "rust": Language("Rust", "源码", ("//",), (("/*", "*/"),)),
    "ruby": Language("Ruby", "源码", ("#",)),
    "php": Language("PHP", "源码", ("//", "#"), (("/*", "*/"),)),
    "markdown": Language("Markdown", "文档"),
    "rst": Language("reStructuredText", "文档"),
    "text": Language("纯文本", "文档"),
    "json": Language("JSON", "配置"),
    "yaml": Language("YAML", "配置", ("#",)),
    "toml": Language("TOML", "配置", ("#",)),
    "ini": Language("INI/配置", "配置", ("#", ";")),
    "xml": Language("XML", "配置", (), (("<!--", "-->"),)),
    "jsonl": Language("JSONL/NDJSON", "数据"),
    "csv": Language("CSV/TSV", "数据"),
    "lock": Language("锁文件", "锁文件", ("#",)),
    "other": Language("其他/未识别", "其他"),
}

SUFFIX_LANGUAGES = {
    ".py": "python",
    ".pyi": "python",
    ".ts": "typescript",
    ".tsx": "typescript",
    ".mts": "typescript",
    ".cts": "typescript",
    ".js": "javascript",
    ".jsx": "javascript",
    ".mjs": "javascript",
    ".cjs": "javascript",
    ".css": "css",
    ".scss": "css",
    ".sass": "css",
    ".less": "css",
    ".html": "html",
    ".htm": "html",
    ".vue": "vue",
    ".svelte": "vue",
    ".sh": "shell",
    ".bash": "shell",
    ".zsh": "shell",
    ".ps1": "powershell",
    ".psm1": "powershell",
    ".sql": "sql",
    ".c": "c_like",
    ".h": "c_like",
    ".cc": "c_like",
    ".cpp": "c_like",
    ".hpp": "c_like",
    ".java": "c_like",
    ".cs": "c_like",
    ".kt": "c_like",
    ".go": "go",
    ".rs": "rust",
    ".rb": "ruby",
    ".php": "php",
    ".md": "markdown",
    ".mdx": "markdown",
    ".rst": "rst",
    ".txt": "text",
    ".json": "json",
    ".jsonl": "jsonl",
    ".ndjson": "jsonl",
    ".yaml": "yaml",
    ".yml": "yaml",
    ".toml": "toml",
    ".ini": "ini",
    ".cfg": "ini",
    ".conf": "ini",
    ".properties": "ini",
    ".xml": "xml",
    ".svg": "xml",
    ".csv": "csv",
    ".tsv": "csv",
    ".lock": "lock",
}
NAME_LANGUAGES = {
    ".gitignore": "ini",
    ".gitattributes": "ini",
    ".editorconfig": "ini",
    ".nvmrc": "ini",
    "makefile": "shell",
    "dockerfile": "ini",
}
LOCK_NAMES = {
    "package-lock.json",
    "npm-shrinkwrap.json",
    "pnpm-lock.yaml",
    "yarn.lock",
    "uv.lock",
    "poetry.lock",
    "cargo.lock",
    "composer.lock",
    "gemfile.lock",
}


class SkipFile(Exception):
    """文件无法作为 UTF-8 文本统计。"""


@dataclass
class Counts:
    """一组文件的行数汇总。"""

    files: int = 0
    total: int = 0
    blank: int = 0
    comment: int = 0
    code: int = 0

    def add(self, total: int, blank: int, comment: int) -> None:
        """累加单个文件的统计结果。"""
        self.files += 1
        self.total += total
        self.blank += blank
        self.comment += comment
        self.code += total - blank - comment


@dataclass(frozen=True)
class FileRecord:
    """单个纳入统计文件的统计结果。"""

    path: str
    language: str
    category: str
    total: int
    blank: int
    comment: int
    code: int


@dataclass
class ScanResult:
    """一次扫描的完整结果。"""

    root: Path
    source: str
    candidates: int
    skipped: dict[str, int]
    total: Counts
    by_category: dict[str, Counts]
    by_language: dict[str, Counts]
    by_directory: dict[str, dict[str, Counts]]
    files: list[FileRecord]


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    """解析命令行参数。"""
    parser = argparse.ArgumentParser(
        description="统计仓库文本文件的行数、语言与目录分布。",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog=(
            "示例:\n"
            "  python <skill>/scripts/count_loc.py\n"
            "  python <skill>/scripts/count_loc.py . --format markdown --top 20\n"
            "  python <skill>/scripts/count_loc.py --output loc-report.md\n"
        ),
    )
    parser.add_argument(
        "root",
        nargs="?",
        default=str(Path.cwd()),
        help="扫描根目录，默认为当前工作目录",
    )
    parser.add_argument(
        "--format",
        choices=("text", "markdown", "json"),
        default="text",
        help="输出格式，默认 text；json 适合机器对账",
    )
    parser.add_argument(
        "--top",
        type=int,
        default=15,
        metavar="N",
        help="目录明细最多显示 N 行，默认 15",
    )
    parser.add_argument(
        "--depth",
        type=int,
        default=2,
        metavar="N",
        help="目录聚合深度，默认 2（如 app/frontend）",
    )
    parser.add_argument(
        "--by-file",
        action="store_true",
        help="在 JSON 输出中包含逐文件明细（需配合 --format json）",
    )
    parser.add_argument(
        "--output",
        metavar="PATH",
        help="将报告写入 UTF-8 文件；省略时输出到 stdout",
    )
    return parser.parse_args(argv)


def language_for(path: Path) -> Language:
    """按文件名或后缀判断语言与分类。"""
    name = path.name.lower()
    if name in LOCK_NAMES or name.endswith((".lock", "-lock.json")):
        return LANGUAGES["lock"]
    if name.startswith(("license", "notice", "copying")):
        return LANGUAGES["text"]
    if name in NAME_LANGUAGES:
        return LANGUAGES[NAME_LANGUAGES[name]]
    suffix = path.suffix.lower()
    if suffix in SUFFIX_LANGUAGES:
        return LANGUAGES[SUFFIX_LANGUAGES[suffix]]
    return LANGUAGES["other"]


def read_text(path: Path) -> str:
    """读取 UTF-8 文本；二进制或非 UTF-8 文件抛出 SkipFile。"""
    payload = path.read_bytes()
    if b"\x00" in payload[:8192]:
        raise SkipFile("二进制")
    try:
        return payload.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise SkipFile("非 UTF-8") from exc


def count_comment_lines(lines: list[str], language: Language) -> int:
    """估算整行注释数量；空行不计入注释。"""
    comment = 0
    block_end: str | None = None
    for line in lines:
        stripped = line.strip()
        if not stripped:
            continue
        if block_end is not None:
            comment += 1
            if block_end in stripped:
                block_end = None
            continue
        if any(stripped.startswith(prefix) for prefix in language.line_comments):
            comment += 1
            continue
        for start, end in language.block_comments:
            if stripped.startswith(start):
                comment += 1
                if end not in stripped[len(start) :]:
                    block_end = end
                break
    return comment


def list_git_files(root: Path) -> list[Path] | None:
    """用 git 清单收集文件；失败时返回 None。"""
    command = [
        "git",
        "-C",
        str(root),
        "ls-files",
        "-z",
        "--cached",
        "--others",
        "--exclude-standard",
    ]
    try:
        completed = subprocess.run(command, capture_output=True, check=False)
    except OSError as exc:
        logger.warning("无法调用 git，改用目录遍历: %s", exc)
        return None
    if completed.returncode != 0:
        message = completed.stderr.decode("utf-8", "replace").strip()
        logger.warning("git ls-files 失败，改用目录遍历: %s", message or completed.returncode)
        return None
    names = [os.fsdecode(raw) for raw in completed.stdout.split(b"\0") if raw]
    return [root / name for name in names]


def walk_files(root: Path) -> list[Path]:
    """遍历目录并按常见生成目录剪枝，作为 git 不可用时的回退。"""
    paths: list[Path] = []
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = sorted(name for name in dirnames if name not in PRUNE_DIRS)
        for name in sorted(filenames):
            paths.append(Path(dirpath) / name)
    return paths


def directory_key(relative: Path, depth: int) -> str:
    """返回文件所属的聚合目录。"""
    parts = relative.parts[:-1]
    if not parts:
        return "(根目录)"
    return "/".join(parts[:depth])


def scan(root: Path, depth: int) -> ScanResult:
    """扫描根目录并汇总行数。"""
    git_files = list_git_files(root)
    if git_files is None:
        paths = walk_files(root)
        source = "目录遍历（已剪枝）"
    else:
        paths = git_files
        source = "git 跟踪文件 + 未忽略的新文件"

    total = Counts()
    by_category: dict[str, Counts] = defaultdict(Counts)
    by_language: dict[str, Counts] = defaultdict(Counts)
    by_directory: dict[str, dict[str, Counts]] = defaultdict(lambda: defaultdict(Counts))
    skipped: dict[str, int] = defaultdict(int)
    records: list[FileRecord] = []

    for path in paths:
        try:
            if not path.is_file():
                skipped["缺失/非文件"] += 1
                continue
            relative = path.relative_to(root)
            language = language_for(relative)
            text = read_text(path)
        except SkipFile as exc:
            skipped[str(exc)] += 1
            continue
        except OSError as exc:
            logger.warning("读取失败: %s: %s", path, exc)
            skipped["读取失败"] += 1
            continue

        lines = text.splitlines()
        comment = count_comment_lines(lines, language)
        blank = sum(1 for line in lines if not line.strip())
        stats = (len(lines), blank, comment)

        total.add(*stats)
        by_category[language.category].add(*stats)
        by_language[language.label].add(*stats)
        by_directory[directory_key(relative, depth)][language.category].add(*stats)
        records.append(
            FileRecord(
                path=relative.as_posix(),
                language=language.label,
                category=language.category,
                total=len(lines),
                blank=blank,
                comment=comment,
                code=len(lines) - blank - comment,
            )
        )

    return ScanResult(
        root=root,
        source=source,
        candidates=len(paths),
        skipped=dict(skipped),
        total=total,
        by_category=dict(by_category),
        by_language=dict(by_language),
        by_directory={key: dict(value) for key, value in by_directory.items()},
        files=records,
    )


def display_width(text: str) -> int:
    """按终端显示宽度计算字符串长度（CJK 字符占两列）。"""
    return sum(2 if unicodedata.east_asian_width(char) in ("W", "F") else 1 for char in text)


def render_table(
    headers: list[str],
    rows: list[list[str]],
    style: str,
    right_align: set[int] | None = None,
) -> list[str]:
    """渲染 text 或 markdown 表格。"""
    right_align = right_align or set()
    if style == "markdown":
        header = "| " + " | ".join(headers) + " |"
        separator = "| " + " | ".join(
            "---:" if index in right_align else "---" for index in range(len(headers))
        ) + " |"
        body = ["| " + " | ".join(row) + " |" for row in rows]
        return [header, separator, *body]

    widths = [
        max(display_width(value) for value in [headers[index], *[row[index] for row in rows]])
        for index in range(len(headers))
    ]

    def format_row(row: list[str]) -> str:
        cells = []
        for index, value in enumerate(row):
            padding = " " * (widths[index] - display_width(value))
            cells.append(padding + value if index in right_align else value + padding)
        return "  ".join(cells).rstrip()

    separator = "-+-".join("-" * width for width in widths)
    return [format_row(headers), separator, *(format_row(row) for row in rows)]


class Report:
    """按指定格式累积报告内容。"""

    def __init__(self, style: str) -> None:
        self.style = style
        self.lines: list[str] = []

    def heading(self, text: str, level: int = 2) -> None:
        """添加标题。"""
        self.lines.extend([f"{'#' * level} {text}", ""])

    def paragraph(self, text: str) -> None:
        """添加段落。"""
        self.lines.extend([text, ""])

    def bullet(self, text: str) -> None:
        """添加无序列表项。"""
        self.lines.append(f"- {text}")

    def table(self, headers: list[str], rows: list[list[str]], right_align: set[int]) -> None:
        """添加表格并补空行。"""
        self.lines.extend(render_table(headers, rows, self.style, right_align))
        self.lines.append("")

    def render(self) -> str:
        """返回完整报告文本。"""
        return "\n".join(self.lines).rstrip() + "\n"


def format_count(value: int) -> str:
    """格式化整数。"""
    return f"{value:,}"


def counts_payload(counts: Counts) -> dict[str, int]:
    """把统计结果转成 JSON 字段。"""
    return {
        "files": counts.files,
        "total": counts.total,
        "blank": counts.blank,
        "comment": counts.comment,
        "code": counts.code,
    }


def build_json(result: ScanResult, by_file: bool) -> str:
    """生成机器可读的 JSON 报告。"""
    payload: dict[str, object] = {
        "generated_at": datetime.now().astimezone().isoformat(timespec="seconds"),
        "root": str(result.root),
        "source": result.source,
        "candidates": result.candidates,
        "counted": result.total.files,
        "skipped": dict(sorted(result.skipped.items())),
        "totals": counts_payload(result.total),
        "by_category": {
            category: counts_payload(result.by_category[category])
            for category in CATEGORY_ORDER
            if category in result.by_category
        },
        "by_language": {
            label: counts_payload(counts)
            for label, counts in sorted(
                result.by_language.items(), key=lambda item: (-item[1].code, item[0])
            )
        },
        "by_directory": {
            directory: {
                category: counts_payload(categories[category])
                for category in CATEGORY_ORDER
                if category in categories
            }
            for directory, categories in sorted(
                result.by_directory.items(),
                key=lambda item: (
                    -sum(counts.code for counts in item[1].values()),
                    item[0],
                ),
            )
        },
    }
    if by_file:
        payload["files"] = [
            {
                "path": record.path,
                "language": record.language,
                "category": record.category,
                "total": record.total,
                "blank": record.blank,
                "comment": record.comment,
                "code": record.code,
            }
            for record in sorted(result.files, key=lambda item: (-item.code, item.path))
        ]
    return json.dumps(payload, ensure_ascii=False, indent=2) + "\n"


def category_counts(result: ScanResult, categories: tuple[str, ...]) -> Counts:
    """合并多个分类的统计。"""
    merged = Counts()
    for category in categories:
        counts = result.by_category.get(category)
        if counts is None:
            continue
        merged.files += counts.files
        merged.total += counts.total
        merged.blank += counts.blank
        merged.comment += counts.comment
        merged.code += counts.code
    return merged


def build_report(result: ScanResult, top: int, style: str) -> str:
    """按指定格式生成报告。"""
    report = Report(style)
    source = category_counts(result, ("源码",))
    docs = category_counts(result, ("文档",))
    config = category_counts(result, ("配置", "数据", "其他"))
    locks = category_counts(result, ("锁文件",))
    counted = result.total.files
    skipped_total = sum(result.skipped.values())

    report.heading("代码行数统计报告", 1)
    report.paragraph(f"- 生成时间：{datetime.now().astimezone().strftime('%Y-%m-%d %H:%M:%S %z')}")
    report.paragraph(f"- 扫描根目录：`{result.root}`")
    report.paragraph(f"- 文件来源：{result.source}")
    report.paragraph(
        f"- 候选文件：{format_count(result.candidates)} 个；"
        f"纳入统计：{format_count(counted)} 个；跳过：{format_count(skipped_total)} 个"
    )

    report.heading("结论")
    report.paragraph(
        f"**仓库文本合计 {format_count(result.total.total)} 行；其中源码 "
        f"{format_count(source.code)} 行、文档 {format_count(docs.code)} 行、"
        f"配置/数据 {format_count(config.code)} 行、锁文件 {format_count(locks.code)} 行。**"
    )
    report.paragraph(
        "> 统计的是当前工作区快照，包含未提交改动；"
        "按 git 忽略规则排除 node_modules、虚拟环境、构建产物和缓存目录。"
    )

    report.heading("总览")
    overview_rows = [
        ["文本文件", format_count(counted)],
        ["总行数", format_count(result.total.total)],
        ["空行", format_count(result.total.blank)],
        ["注释行（估算）", format_count(result.total.comment)],
        ["代码/内容行", format_count(result.total.code)],
        ["其中：源码行", format_count(source.code)],
        ["其中：文档行", format_count(docs.code)],
        ["其中：配置/数据/其他", format_count(config.code)],
        ["其中：锁文件", format_count(locks.code)],
    ]
    if result.skipped:
        details = "，".join(f"{name} {count} 个" for name, count in sorted(result.skipped.items()))
        overview_rows.append(["跳过明细", details])
    report.table(["指标", "数值"], overview_rows, {1})

    report.heading("按类别")
    category_rows: list[list[str]] = []
    for category in CATEGORY_ORDER:
        counts = result.by_category.get(category)
        if counts is None or counts.files == 0:
            continue
        share = counts.code / result.total.code * 100 if result.total.code else 0.0
        category_rows.append(
            [
                category,
                format_count(counts.files),
                format_count(counts.total),
                format_count(counts.blank),
                format_count(counts.comment),
                format_count(counts.code),
                f"{share:.1f}%",
            ]
        )
    report.table(
        ["类别", "文件数", "总行数", "空行", "注释行", "代码/内容行", "占比"],
        category_rows,
        {1, 2, 3, 4, 5, 6},
    )

    report.heading("按语言")
    label_categories = {language.label: language.category for language in LANGUAGES.values()}
    language_rows = [
        [
            label,
            label_categories[label],
            format_count(counts.files),
            format_count(counts.total),
            format_count(counts.comment),
            format_count(counts.code),
        ]
        for label, counts in sorted(
            result.by_language.items(), key=lambda item: (-item[1].code, item[0])
        )
    ]
    report.table(
        ["语言", "类别", "文件数", "总行数", "注释行", "代码/内容行"],
        language_rows,
        {2, 3, 4, 5},
    )

    report.heading(f"按目录（前 {top}）")
    directory_rows: list[list[str]] = []
    ranked_directories = sorted(
        result.by_directory.items(),
        key=lambda item: (
            -sum(counts.code for counts in item[1].values()),
            -sum(counts.total for counts in item[1].values()),
            item[0],
        ),
    )[:top]
    for directory, counts_by_category in ranked_directories:
        files = sum(counts.files for counts in counts_by_category.values())
        total = sum(counts.total for counts in counts_by_category.values())
        directory_source = sum(
            counts.code for category, counts in counts_by_category.items() if category == "源码"
        )
        directory_docs = sum(
            counts.code for category, counts in counts_by_category.items() if category == "文档"
        )
        directory_other = sum(
            counts.code for category, counts in counts_by_category.items() if category not in ("源码", "文档")
        )
        directory_rows.append(
            [
                directory,
                format_count(files),
                format_count(total),
                format_count(directory_source),
                format_count(directory_docs),
                format_count(directory_other),
            ]
        )
    report.table(
        ["目录", "文件数", "总行数", "源码行", "文档行", "其他行"],
        directory_rows,
        {1, 2, 3, 4, 5},
    )

    report.heading("口径与边界")
    report.bullet("总行数为物理行；代码/内容行 = 总行数 - 空行 - 注释行。")
    report.bullet(
        "源码只统计编程语言（Python、TypeScript、JavaScript、CSS、HTML、SQL、Shell 等）；"
        "Markdown 等计入文档；JSON、YAML、TOML、XML 等计入配置；CSV、JSONL 计入数据。"
    )
    report.bullet("package-lock.json、uv.lock 等锁文件单列，不计入源码行。")
    report.bullet("注释行只识别整行注释和块注释，不解析行内注释或字符串内的注释符，因此为估算值。")
    report.bullet("二进制文件和无法按 UTF-8 解码的文件跳过，并在总览中列出原因。")

    return report.render()


def main(argv: list[str] | None = None) -> int:
    """入口函数：返回进程退出码。"""
    args = parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")

    if args.top < 1:
        logger.error("--top 必须大于 0")
        return 2
    if args.depth < 1:
        logger.error("--depth 必须大于 0")
        return 2
    if args.by_file and args.format != "json":
        logger.error("--by-file 仅适用于 --format json")
        return 2

    root = Path(args.root).expanduser().resolve()
    if not root.is_dir():
        logger.error("扫描根目录不存在或不是目录: %s", root)
        return 1

    try:
        result = scan(root, args.depth)
    except OSError as exc:
        logger.error("扫描失败: %s", exc)
        return 1

    if args.format == "json":
        report = build_json(result, args.by_file)
    else:
        report = build_report(result, args.top, args.format)
    if args.output:
        output = Path(args.output).expanduser().resolve()
        try:
            output.parent.mkdir(parents=True, exist_ok=True)
            output.write_text(report, encoding="utf-8", newline="\n")
        except OSError as exc:
            logger.error("写入报告失败: %s", exc)
            return 1
        print(output)
        return 0

    print(report, end="")
    return 0


if __name__ == "__main__":
    sys.exit(main())
