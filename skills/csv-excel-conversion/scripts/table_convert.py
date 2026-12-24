#!/usr/bin/env python3
# /// script
# requires-python = ">=3.10"
# dependencies = ["openpyxl>=3.1"]
# ///
"""table_convert.py - CSV/Excel 表格转换 CLI。

用途:
    XLSX/XLSM 与 CSV/TSV 互转、表格转 Markdown/JSONL、结构探测。

用法:
    python -X utf8 table_convert.py --help
    python -X utf8 table_convert.py inspect <input>
    python -X utf8 table_convert.py to-csv <input.xlsx> [-o <dir>]
    python -X utf8 table_convert.py to-xlsx <input.csv> [-o <out.xlsx>] [--schema <schema.json>]
    python -X utf8 table_convert.py to-md <input.xlsx|csv> [-o <out.md>]
    python -X utf8 table_convert.py to-jsonl <input.csv> [-o <out.jsonl>] [--schema <schema.json>]

依赖:
    - Python 3.10+
    - XLSX 读写需要 openpyxl；推荐用 `uv run --script table_convert.py ...` 自动安装，
      或先 `python -m pip install openpyxl` 再用 `python -X utf8 table_convert.py ...`。
    - 旧 .xls 请先用 LibreOffice 转 XLSX，本脚本不直接读 .xls。

版本唯一来源：本文件的 VERSION 常量。
"""

from __future__ import annotations

import argparse
import codecs
import csv
import importlib
import json
import logging
import math
import os
import sys
from collections.abc import Iterator, Sequence
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import date, datetime, time
from pathlib import Path
from typing import Any

VERSION = "2026.12.13.1527"

EXIT_OK = 0
EXIT_ERROR = 1
EXIT_USAGE = 2

EXCEL_MAX_ROWS = 1_048_576
EXCEL_MAX_COLUMNS = 16_384
EXCEL_MAX_CELL_CHARS = 32_767

SCHEMA_TYPES = {"text", "int", "float", "date", "datetime", "bool"}
WINDOWS_RESERVED_NAMES = {
    "CON",
    "PRN",
    "AUX",
    "NUL",
    "COM1",
    "COM2",
    "COM3",
    "COM4",
    "COM5",
    "COM6",
    "COM7",
    "COM8",
    "COM9",
    "LPT1",
    "LPT2",
    "LPT3",
    "LPT4",
    "LPT5",
    "LPT6",
    "LPT7",
    "LPT8",
    "LPT9",
}
EXAMPLES = """\
示例:
  python -X utf8 table_convert.py inspect input.xlsx
  python -X utf8 table_convert.py to-csv input.xlsx -o out
  python -X utf8 table_convert.py to-xlsx input.csv -o out.xlsx
  python -X utf8 table_convert.py to-xlsx input.csv --schema schema.json -o out.xlsx
  python -X utf8 table_convert.py to-md input.xlsx --max-rows 100 -o out.md
  python -X utf8 table_convert.py to-jsonl input.csv -o out.jsonl

没有安装 openpyxl 时，可用 uv 自动准备依赖:
  uv run --script table_convert.py to-csv input.xlsx -o out
"""

logger = logging.getLogger("table_convert")


class ConversionError(Exception):
    """可预期的输入、转换或写入错误。"""


class DependencyError(ConversionError):
    """缺少可选依赖。"""


# ---------------------------------------------------------------------------
# 基础辅助
# ---------------------------------------------------------------------------


def read_prefix(path: Path, size: int) -> bytes:
    try:
        with path.open("rb") as handle:
            return handle.read(size)
    except OSError as exc:
        raise ConversionError(f"无法读取文件: {path}: {exc}") from exc


def detect_input_format(path: Path) -> str:
    if not path.exists():
        raise ConversionError(f"输入文件不存在: {path}")
    if not path.is_file():
        raise ConversionError(f"输入不是文件: {path}")

    head = read_prefix(path, 8)
    suffix = path.suffix.lower()
    if suffix == ".ods":
        return "ods"
    if suffix == ".xls":
        return "xls"
    if head.startswith((b"PK\x03\x04", b"PK\x05\x06", b"PK\x07\x08")):
        return "xlsx"
    if head.startswith(b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"):
        return "xls"
    if suffix in {".xlsx", ".xlsm", ".xltx", ".xltm"}:
        raise ConversionError(
            f"扩展名是 {suffix}，但文件头不是 XLSX；请检查文件是否被改名或损坏"
        )
    if suffix in {".csv", ".tsv", ".txt"}:
        return "csv"
    raise ConversionError(
        f"无法识别的输入格式: {suffix or '(无扩展名)'}；支持 .xlsx/.xlsm/.csv/.tsv"
    )


def require_openpyxl() -> Any:
    try:
        return importlib.import_module("openpyxl")
    except ImportError as exc:
        raise DependencyError(
            "XLSX 功能需要 openpyxl；安装：python -m pip install openpyxl，"
            "或使用 uv run --script 本脚本"
        ) from exc


def load_xlsx(path: Path, *, read_only: bool, data_only: bool = True) -> Any:
    openpyxl = require_openpyxl()
    try:
        return openpyxl.load_workbook(
            path,
            read_only=read_only,
            data_only=data_only,
            keep_links=False,
        )
    except Exception as exc:
        raise ConversionError(f"无法读取 XLSX: {path}: {exc}") from exc


def select_sheets(workbook: Any, names: Sequence[str] | None) -> list[Any]:
    sheets = list(workbook.worksheets)
    if not names:
        return sheets
    index = {sheet.title: sheet for sheet in sheets}
    missing = [name for name in names if name not in index]
    if missing:
        raise ConversionError(f"未找到 sheet: {missing}；可用: {list(index)}")
    return [index[name] for name in dict.fromkeys(names)]


def safe_sheet_name(name: str) -> str:
    cleaned = (
        "".join("_" if ch in '\\/:*?"<>|' else ch for ch in name).strip().rstrip(".")
    )
    cleaned = cleaned or "sheet"
    if cleaned.upper() in WINDOWS_RESERVED_NAMES:
        cleaned = "_" + cleaned
    return cleaned


def validate_sheet_name(name: str) -> str:
    if not name or len(name) > 31:
        raise ConversionError("sheet 名必须是 1-31 个字符")
    if any(ch in "[]:*?/\\" for ch in name):
        raise ConversionError("sheet 名不能包含 []:*?/\\ 这些字符")
    if name.startswith("'") or name.endswith("'"):
        raise ConversionError("sheet 名不能以单引号开头或结尾")
    return name


def cell_text(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, datetime):
        return value.isoformat(sep="T")
    if isinstance(value, (date, time)):
        return value.isoformat()
    if isinstance(value, float):
        if math.isnan(value) or math.isinf(value):
            return ""
        return repr(value)
    return str(value)


def display_cell(value: str) -> str:
    return (
        value.replace("\\", "\\\\")
        .replace("\t", "\\t")
        .replace("\r", "\\r")
        .replace("\n", "\\n")
    )


def json_value(value: Any) -> Any:
    if isinstance(value, (datetime, date, time)):
        return value.isoformat()
    return value


def parse_delimiter(text: str) -> str:
    lowered = text.lower()
    if lowered in {"\\t", "tab"}:
        return "\t"
    if len(text) != 1:
        raise ConversionError("分隔符必须是单个字符（如 ','、';'、'\\t'）")
    return text


def encoding_arg(value: str) -> str:
    try:
        codecs.lookup(value)
    except LookupError as exc:
        raise argparse.ArgumentTypeError(f"未知编码: {value}") from exc
    return value


def delimiter_arg(value: str) -> str:
    try:
        return parse_delimiter(value)
    except ConversionError as exc:
        raise argparse.ArgumentTypeError(str(exc)) from exc


def positive_int(value: str) -> int:
    try:
        number = int(value)
    except ValueError as exc:
        raise argparse.ArgumentTypeError(f"需要正整数: {value}") from exc
    if number <= 0:
        raise argparse.ArgumentTypeError(f"需要正整数: {value}")
    return number


def non_negative_int(value: str) -> int:
    try:
        number = int(value)
    except ValueError as exc:
        raise argparse.ArgumentTypeError(f"需要非负整数: {value}") from exc
    if number < 0:
        raise argparse.ArgumentTypeError(f"需要非负整数: {value}")
    return number


def setup_logging(args: argparse.Namespace) -> None:
    if getattr(args, "quiet", False):
        level = logging.ERROR
    elif getattr(args, "verbose", False):
        level = logging.DEBUG
    else:
        level = logging.INFO
    logging.basicConfig(
        level=level,
        format="%(levelname)s %(message)s",
        stream=sys.stderr,
        force=True,
    )
    if getattr(args, "json", False) and not getattr(args, "quiet", False):
        logging.getLogger().setLevel(logging.WARNING)


def emit_output(path: Path) -> None:
    print(path)


def best_effort_unlink(path: Path) -> None:
    if not path.exists():
        return
    try:
        path.unlink()
    except OSError as exc:
        logger.warning("临时文件未能清理，请手动删除: %s (%s)", path, exc)


# ---------------------------------------------------------------------------
# CSV 探测与读取
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class CsvInfo:
    encoding: str
    delimiter: str
    skip_first_row: bool


def detect_encoding(path: Path, override: str | None) -> str:
    if override:
        try:
            codecs.lookup(override)
        except LookupError as exc:
            raise ConversionError(f"未知编码: {override}") from exc
        return override

    raw = read_prefix(path, 65536)
    if raw.startswith(b"\xef\xbb\xbf"):
        return "utf-8-sig"
    if raw.startswith((b"\xff\xfe\x00\x00", b"\x00\x00\xfe\xff")):
        return "utf-32"
    if raw.startswith((b"\xff\xfe", b"\xfe\xff")):
        return "utf-16"
    for encoding in ("utf-8", "gb18030"):
        decoder = codecs.getincrementaldecoder(encoding)()
        try:
            decoder.decode(raw, final=False)
            return encoding
        except UnicodeDecodeError:
            continue
    raise ConversionError(
        "无法判断编码；请用 --input-encoding 指定（常见：utf-8-sig、gb18030、utf-16、utf-32）"
    )


def csv_info(
    path: Path,
    input_encoding: str | None,
    delimiter_override: str | None,
    default_delimiter: str = ",",
) -> CsvInfo:
    encoding = detect_encoding(path, input_encoding)
    try:
        with path.open("r", encoding=encoding, newline="") as handle:
            first = handle.readline()
            if first.lower().startswith("sep="):
                if delimiter_override:
                    return CsvInfo(encoding, parse_delimiter(delimiter_override), True)
                return CsvInfo(encoding, parse_delimiter(first.strip()[4:]), True)
            sample = first + handle.read(65536)
    except OSError as exc:
        raise ConversionError(f"无法读取 CSV: {path}: {exc}") from exc

    delimiter = default_delimiter
    try:
        dialect = csv.Sniffer().sniff(sample, delimiters=",;\t|")
        delimiter = dialect.delimiter
    except csv.Error:
        delimiter = default_delimiter

    if delimiter_override:
        delimiter = parse_delimiter(delimiter_override)
    return CsvInfo(encoding, delimiter, False)


@contextmanager
def open_csv_rows(path: Path, info: CsvInfo) -> Iterator[Iterator[list[str]]]:
    try:
        handle = path.open("r", encoding=info.encoding, newline="")
    except OSError as exc:
        raise ConversionError(f"无法读取 CSV: {path}: {exc}") from exc
    try:
        if info.skip_first_row:
            handle.readline()
        try:
            yield csv.reader(handle, delimiter=info.delimiter)
        except UnicodeDecodeError as exc:
            raise ConversionError(
                f"按 {info.encoding} 读取失败；请用 --input-encoding 指定编码: {exc}"
            ) from exc
        except csv.Error as exc:
            raise ConversionError(f"CSV 解析失败: {path}: {exc}") from exc
    finally:
        handle.close()


def check_row_width(row: Sequence[str], header_len: int, row_no: int) -> None:
    if len(row) != header_len:
        raise ConversionError(
            f"第 {row_no} 行有 {len(row)} 列，表头是 {header_len} 列；"
            "请检查分隔符、引号或字段内换行"
        )


# ---------------------------------------------------------------------------
# 输出与原子写入
# ---------------------------------------------------------------------------


def _reject_duplicate_keys(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
    result: dict[str, Any] = {}
    for key, value in pairs:
        if key in result:
            raise ConversionError(f"schema 键重复: {key!r}")
        result[key] = value
    return result


def load_schema(path: Path | None) -> dict[str, str]:
    if path is None:
        return {}
    try:
        text = path.read_text(encoding="utf-8-sig")
    except OSError as exc:
        raise ConversionError(f"无法读取 schema: {path}: {exc}") from exc
    try:
        raw = json.loads(text, object_pairs_hook=_reject_duplicate_keys)
    except json.JSONDecodeError as exc:
        raise ConversionError(f"schema 不是合法 JSON: {path}: {exc}") from exc
    if not isinstance(raw, dict):
        raise ConversionError('schema 必须是 JSON 对象，例如 {"编码": "text"}')

    schema: dict[str, str] = {}
    for key, value in raw.items():
        if not isinstance(key, str) or not key:
            raise ConversionError("schema 的键必须是非空字符串")
        if value not in SCHEMA_TYPES:
            allowed = ", ".join(sorted(SCHEMA_TYPES))
            raise ConversionError(f"schema 类型 {value!r} 无效；可用: {allowed}")
        schema[key] = value
    return schema


def parse_value(text: str, kind: str, row_no: int, column: str) -> Any:
    if kind == "text":
        return text
    if text == "":
        return None
    try:
        if kind == "int":
            return int(text)
        if kind == "float":
            value = float(text)
            if not math.isfinite(value):
                raise ValueError("不是有限数值")
            return value
        if kind == "date":
            return date.fromisoformat(text)
        if kind == "datetime":
            normalized = text[:-1] + "+00:00" if text.endswith("Z") else text
            return datetime.fromisoformat(normalized)
        if kind == "bool":
            lowered = text.strip().lower()
            if lowered in {"true", "1", "yes", "y"}:
                return True
            if lowered in {"false", "0", "no", "n"}:
                return False
            raise ValueError("布尔值应为 true/false、1/0、yes/no")
    except ValueError as exc:
        raise ConversionError(
            f"第 {row_no} 行 {column!r} 无法按 {kind} 解析: {text!r} ({exc})"
        ) from exc
    raise ConversionError(f"未知类型 {kind!r}")


def validate_csv_rows(
    path: Path,
    info: CsvInfo,
    schema: dict[str, str],
    max_text_chars: int | None = None,
) -> tuple[list[str], int]:
    with open_csv_rows(path, info) as rows:
        header = next(rows, None)
        if header is None:
            raise ConversionError("CSV 为空，缺少表头")
        if len(header) != len(set(header)):
            raise ConversionError(f"表头重复，先改名: {header}")
        missing = [name for name in schema if name not in header]
        if missing:
            raise ConversionError(f"表头缺少 schema 映射列: {missing}")
        if max_text_chars is not None:
            for value in header:
                if len(value) > max_text_chars:
                    raise ConversionError(
                        f"表头 {value[:30]!r} 超过 Excel 单元格上限 "
                        f"{max_text_chars} 字符"
                    )

        count = 0
        for row_no, row in enumerate(rows, start=2):
            check_row_width(row, len(header), row_no)
            for column, text in zip(header, row):
                kind = schema.get(column, "text")
                if (
                    max_text_chars is not None
                    and kind == "text"
                    and len(text) > max_text_chars
                ):
                    raise ConversionError(
                        f"第 {row_no} 行 {column!r} 超过 Excel 单元格上限 "
                        f"{max_text_chars} 字符"
                    )
                parse_value(text, kind, row_no, column)
            count += 1
    return header, count


def preflight(
    paths: Sequence[Path],
    force: bool,
    source: Path | None = None,
    dry_run: bool = False,
) -> None:
    if not force:
        existing = [path for path in paths if path.exists()]
        if existing:
            shown = ", ".join(str(path) for path in existing[:5])
            more = "" if len(existing) <= 5 else f" 等 {len(existing)} 个"
            message = f"输出已存在（用 --force 覆盖）: {shown}{more}"
            if dry_run:
                logger.warning("%s", message)
            else:
                raise ConversionError(message)
    if source is not None:
        source_resolved = source.resolve()
        for path in paths:
            if path.exists() and path.is_dir():
                raise ConversionError(f"输出路径是目录，不能写入文件: {path}")
            if path.resolve() == source_resolved:
                raise ConversionError(f"输出路径与输入相同: {path}")


def guard_formula(value: str) -> str:
    if value.startswith(("=", "+", "-", "@", "\t", "\r")):
        return "'" + value
    return value


def write_csv_file(
    path: Path,
    rows: Iterator[Sequence[Any]],
    *,
    encoding: str,
    delimiter: str,
    line_ending: str,
    guard_formulas: bool = False,
) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    try:
        with tmp.open("w", encoding=encoding, newline="") as handle:
            writer = csv.writer(
                handle,
                delimiter=delimiter,
                lineterminator=line_ending,
            )
            for row in rows:
                values = []
                for value in row:
                    text = cell_text(value)
                    if guard_formulas and isinstance(value, str):
                        text = guard_formula(text)
                    values.append(text)
                writer.writerow(values)
        os.replace(tmp, path)
    except OSError as exc:
        raise ConversionError(f"写入 CSV 失败: {path}: {exc}") from exc
    finally:
        best_effort_unlink(tmp)


def write_text_file(path: Path, text: str, *, encoding: str = "utf-8") -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    try:
        with tmp.open("w", encoding=encoding, newline="\n") as handle:
            handle.write(text)
        os.replace(tmp, path)
    except OSError as exc:
        raise ConversionError(f"写入文件失败: {path}: {exc}") from exc
    finally:
        best_effort_unlink(tmp)


# ---------------------------------------------------------------------------
# XLSX 读取与写出
# ---------------------------------------------------------------------------


def iter_sheet_rows(ws: Any, keep_blank_rows: bool) -> Iterator[tuple[Any, ...]]:
    for row in ws.iter_rows(values_only=True):
        if not keep_blank_rows and all(value is None for value in row):
            continue
        yield row


def fill_merged_cells(ws: Any) -> int:
    filled = 0
    for merged in list(ws.merged_cells.ranges):
        value = ws.cell(merged.min_row, merged.min_col).value
        ws.unmerge_cells(
            start_row=merged.min_row,
            start_column=merged.min_col,
            end_row=merged.max_row,
            end_column=merged.max_col,
        )
        for row in range(merged.min_row, merged.max_row + 1):
            for column in range(merged.min_col, merged.max_col + 1):
                cell = ws.cell(row, column)
                if cell.value != value:
                    cell.value = value
                    filled += 1
    return filled


def plan_sheet_outputs(
    sheets: Sequence[Any],
    out_dir: Path,
    stem: str,
    suffix: str,
) -> list[tuple[Any, Path]]:
    used: set[str] = set()
    plans: list[tuple[Any, Path]] = []
    for ws in sheets:
        base = safe_sheet_name(ws.title)
        candidate = base
        index = 2
        while candidate.lower() in used:
            candidate = f"{base}_{index}"
            index += 1
        used.add(candidate.lower())
        plans.append((ws, out_dir / f"{stem}_{candidate}{suffix}"))
    return plans


# ---------------------------------------------------------------------------
# 子命令：inspect
# ---------------------------------------------------------------------------


def inspect_csv(path: Path, args: argparse.Namespace) -> dict[str, Any]:
    default_delimiter = "\t" if path.suffix.lower() == ".tsv" else ","
    info = csv_info(path, args.input_encoding, args.delimiter, default_delimiter)
    sample: list[list[str]] = []
    widths: set[int] = set()
    with open_csv_rows(path, info) as rows:
        for _, row in zip(range(args.sample_rows), rows):
            widths.add(len(row))
            sample.append([cell_text(value) for value in row])

    return {
        "path": str(path),
        "format": "csv",
        "encoding": info.encoding,
        "delimiter": info.delimiter,
        "skip_sep_line": info.skip_first_row,
        "columns": len(sample[0]) if sample else 0,
        "widths": sorted(widths),
        "consistent": len(widths) <= 1,
        "sample": sample,
    }


def inspect_xlsx(path: Path, args: argparse.Namespace) -> dict[str, Any]:
    workbook = load_xlsx(path, read_only=args.quick, data_only=False)
    try:
        sheets = []
        for ws in select_sheets(workbook, args.sheet):
            entry: dict[str, Any] = {
                "name": ws.title,
                "state": ws.sheet_state,
                "rows": ws.max_row or 0,
                "columns": ws.max_column or 0,
                "merged": None,
                "hidden_rows": None,
                "hidden_columns": None,
                "formula_sample": None,
                "formula_count": None,
                "formula_scan_rows": None,
                "sample": [],
            }

            if not args.quick:
                entry["merged"] = [str(rng) for rng in ws.merged_cells.ranges]
                entry["hidden_rows"] = [
                    str(index)
                    for index, dimension in ws.row_dimensions.items()
                    if dimension.hidden
                ]
                entry["hidden_columns"] = [
                    str(index)
                    for index, dimension in ws.column_dimensions.items()
                    if dimension.hidden
                ]

                scan_limit = args.scan_rows or (ws.max_row or 0)
                scan_limit = min(scan_limit, ws.max_row or 0)
                formulas: list[str] = []
                for row in ws.iter_rows(min_row=1, max_row=scan_limit):
                    for cell in row:
                        if cell.data_type == "f":
                            formulas.append(cell.coordinate)
                entry["formula_sample"] = formulas[:20]
                entry["formula_count"] = len(formulas)
                entry["formula_scan_rows"] = scan_limit

            for row in ws.iter_rows(values_only=True):
                if all(value is None for value in row):
                    continue
                entry["sample"].append([cell_text(value) for value in row])
                if len(entry["sample"]) >= args.sample_rows:
                    break
            sheets.append(entry)
    finally:
        workbook.close()
    return {"path": str(path), "format": "xlsx", "sheets": sheets}


def print_inspection(data: dict[str, Any]) -> None:
    print(f"path: {data['path']}")
    print(f"format: {data['format']}")
    if data["format"] == "csv":
        print(f"encoding: {data['encoding']}")
        print(f"delimiter: {data['delimiter']!r}")
        print(f"columns: {data['columns']}")
        consistent = "yes" if data["consistent"] else "no"
        print(f"widths: {data['widths']} (consistent={consistent})")
        print("sample:")
        for row in data["sample"]:
            print("  " + " | ".join(display_cell(value) for value in row))
        return

    for sheet in data["sheets"]:
        print(
            f"[{sheet['name']}] state={sheet['state']} "
            f"rows={sheet['rows']} cols={sheet['columns']}"
        )
        if sheet["merged"] is not None:
            print("  merged: " + (", ".join(sheet["merged"]) or "-"))
        if sheet["formula_sample"] is not None:
            scan_rows = sheet["formula_scan_rows"]
            print(
                f"  formulas (scanned): {sheet['formula_count']} "
                f"(scan rows {scan_rows}; sample {len(sheet['formula_sample'])})"
            )
        if sheet["hidden_rows"]:
            print("  hidden rows: " + ", ".join(sheet["hidden_rows"][:10]))
        if sheet["hidden_columns"]:
            print("  hidden cols: " + ", ".join(sheet["hidden_columns"][:10]))
        if not sheet["sample"]:
            print("  sample: (no rows)")
        else:
            print("  sample:")
            for row in sheet["sample"]:
                print("  " + " | ".join(display_cell(value) for value in row))


def command_inspect(args: argparse.Namespace) -> int:
    path = args.input
    fmt = detect_input_format(path)
    if fmt == "csv":
        if args.sheet:
            raise ConversionError("--sheet 只用于 XLSX 输入")
        data = inspect_csv(path, args)
    elif fmt == "xlsx":
        data = inspect_xlsx(path, args)
    elif fmt == "xls":
        raise ConversionError(
            "不能直接读取旧 .xls；先用 LibreOffice 转 XLSX："
            "soffice --headless --convert-to xlsx <input.xls>"
        )
    elif fmt == "ods":
        raise ConversionError(
            "不能直接读取 ODS；先用 LibreOffice 转 XLSX："
            "soffice --headless --convert-to xlsx <input.ods>"
        )
    else:
        raise ConversionError(f"不支持的格式: {fmt}")

    if args.json:
        print(json.dumps(data, ensure_ascii=False, indent=2))
    else:
        print_inspection(data)
    return EXIT_OK


# ---------------------------------------------------------------------------
# 子命令：to-csv
# ---------------------------------------------------------------------------


def command_to_csv(args: argparse.Namespace) -> int:
    source = args.input
    fmt = detect_input_format(source)
    if fmt == "xls":
        raise ConversionError(
            "不能直接读取旧 .xls；先用 LibreOffice 转 XLSX："
            "soffice --headless --convert-to xlsx <input.xls>"
        )
    if fmt == "ods":
        raise ConversionError(
            "不能直接读取 ODS；先用 LibreOffice 转 XLSX："
            "soffice --headless --convert-to xlsx <input.ods>"
        )
    if fmt != "xlsx":
        raise ConversionError(
            "to-csv 需要 XLSX/XLSM 输入；CSV/TSV 可直接用 to-md 或 to-jsonl"
        )
    if source.suffix.lower() == ".xlsm":
        logger.warning("XLSM: 宏不会执行或保留，只导出单元格值")

    out_dir = args.output or source.with_name(f"{source.stem}_csv")
    if out_dir.exists() and not out_dir.is_dir():
        raise ConversionError(f"输出必须是目录: {out_dir}")

    workbook = load_xlsx(source, read_only=not args.fill_merged, data_only=True)
    try:
        sheets = select_sheets(workbook, args.sheet)
        for ws in sheets:
            if ws.sheet_state != "visible":
                logger.warning("sheet %s 是 %s，仍会导出", ws.title, ws.sheet_state)
        suffix = ".tsv" if args.delimiter == "\t" else ".csv"
        plans = plan_sheet_outputs(sheets, out_dir, source.stem, suffix)
        preflight([path for _, path in plans], args.force, source, args.dry_run)

        if args.dry_run:
            for ws, path in plans:
                logger.info("would write %s (%s)", path, ws.title)
                emit_output(path)
            return EXIT_OK

        out_dir.mkdir(parents=True, exist_ok=True)
        line_ending = "\r\n" if args.line_ending == "crlf" else "\n"
        for ws, path in plans:
            if args.fill_merged:
                filled = fill_merged_cells(ws)
                if filled:
                    logger.info("sheet %s: filled %d merged cell(s)", ws.title, filled)
            write_csv_file(
                path,
                iter_sheet_rows(ws, args.keep_blank_rows),
                encoding=args.output_encoding,
                delimiter=args.delimiter,
                line_ending=line_ending,
                guard_formulas=args.guard_formulas,
            )
            emit_output(path)
            logger.info("wrote %s", path)
        logger.info("done: %d file(s)", len(plans))
    finally:
        workbook.close()
    return EXIT_OK


# ---------------------------------------------------------------------------
# 子命令：to-xlsx
# ---------------------------------------------------------------------------


def make_text_cell(ws: Any, value: str) -> Any:
    cell_module = importlib.import_module("openpyxl.cell")
    cell = cell_module.WriteOnlyCell(ws, value=value)
    cell.data_type = "s"
    cell.number_format = "@"
    return cell


def make_cell(ws: Any, value: Any, kind: str) -> Any:
    cell_module = importlib.import_module("openpyxl.cell")
    cell = cell_module.WriteOnlyCell(ws, value=value)
    if kind == "text":
        cell.data_type = "s"
        cell.number_format = "@"
    elif kind == "date":
        cell.number_format = "yyyy-mm-dd"
    elif kind == "datetime":
        cell.number_format = "yyyy-mm-dd hh:mm:ss"
    return cell


def write_xlsx_from_csv(
    source: Path,
    info: CsvInfo,
    schema: dict[str, str],
    sheet_name: str,
    output: Path,
    expected_rows: int,
) -> int:
    openpyxl = require_openpyxl()
    output.parent.mkdir(parents=True, exist_ok=True)
    tmp = output.with_name(output.name + ".tmp")
    workbook = openpyxl.Workbook(write_only=True)
    ws = workbook.create_sheet(sheet_name)
    written = 0
    try:
        with open_csv_rows(source, info) as rows:
            header = next(rows, None)
            if header is None:
                raise ConversionError("CSV 为空，缺少表头")
            for value in header:
                if len(value) > EXCEL_MAX_CELL_CHARS:
                    raise ConversionError(
                        f"表头 {value[:30]!r} 超过 Excel 单元格上限 "
                        f"{EXCEL_MAX_CELL_CHARS} 字符"
                    )
            ws.append([make_text_cell(ws, value) for value in header])
            for row_no, row in enumerate(rows, start=2):
                check_row_width(row, len(header), row_no)
                cells = []
                for column, text in zip(header, row):
                    kind = schema.get(column, "text")
                    if kind == "text" and len(text) > EXCEL_MAX_CELL_CHARS:
                        raise ConversionError(
                            f"第 {row_no} 行 {column!r} 超过 Excel 单元格上限 "
                            f"{EXCEL_MAX_CELL_CHARS} 字符"
                        )
                    value = parse_value(text, kind, row_no, column)
                    cells.append(make_cell(ws, value, kind))
                ws.append(cells)
                written += 1
        workbook.save(tmp)
        os.replace(tmp, output)
    finally:
        try:
            workbook.close()
        except Exception:
            logger.debug("关闭 write-only workbook 失败", exc_info=True)
        best_effort_unlink(tmp)

    if written != expected_rows:
        logger.warning(
            "校验期间 %d 行，写入时 %d 行；文件可能在转换过程中被修改",
            expected_rows,
            written,
        )
    return written


def command_to_xlsx(args: argparse.Namespace) -> int:
    source = args.input
    fmt = detect_input_format(source)
    if fmt == "xls":
        raise ConversionError(
            "不能直接读取旧 .xls；先用 LibreOffice 转 XLSX："
            "soffice --headless --convert-to xlsx <input.xls>"
        )
    if fmt == "ods":
        raise ConversionError(
            "不能直接读取 ODS；先用 LibreOffice 转 XLSX："
            "soffice --headless --convert-to xlsx <input.ods>"
        )
    if fmt != "csv":
        raise ConversionError("to-xlsx 需要 CSV/TSV 输入；XLSX 可直接用 to-csv")

    default_delimiter = "\t" if source.suffix.lower() == ".tsv" else ","
    info = csv_info(source, args.input_encoding, args.delimiter, default_delimiter)
    schema = load_schema(args.schema)
    sheet_name = validate_sheet_name(args.sheet_name)
    header, expected_rows = validate_csv_rows(
        source, info, schema, EXCEL_MAX_CELL_CHARS
    )
    if len(header) > EXCEL_MAX_COLUMNS:
        raise ConversionError(
            f"表头有 {len(header)} 列，超过 Excel 上限 {EXCEL_MAX_COLUMNS} 列"
        )
    if expected_rows + 1 > EXCEL_MAX_ROWS:
        raise ConversionError(
            f"数据有 {expected_rows} 行，加上表头超过 Excel 上限 {EXCEL_MAX_ROWS} 行"
        )

    output = args.output or source.with_suffix(".xlsx")
    preflight([output], args.force, source, args.dry_run)
    if args.dry_run:
        logger.info("would write %s (%d data rows)", output, expected_rows)
        emit_output(output)
        return EXIT_OK

    written = write_xlsx_from_csv(
        source,
        info,
        schema,
        sheet_name,
        output,
        expected_rows,
    )
    emit_output(output)
    logger.info("wrote %s (%d data rows)", output, written)
    return EXIT_OK


# ---------------------------------------------------------------------------
# 子命令：to-md
# ---------------------------------------------------------------------------


def md_cell(value: str) -> str:
    return (
        value.replace("\\", "\\\\")
        .replace("|", "\\|")
        .replace("\r\n", "<br>")
        .replace("\n", "<br>")
        .replace("\r", "<br>")
    )


def markdown_table(
    header: Sequence[str],
    rows: Sequence[Sequence[str]],
    max_cols: int,
) -> tuple[list[str], bool]:
    width = max([len(header), *(len(row) for row in rows)])
    if width == 0:
        return ["_空表_"], False
    truncated_cols = width > max_cols
    width = min(width, max_cols)

    def pad(row: Sequence[str]) -> list[str]:
        return (list(row) + [""] * width)[:width]

    lines = [
        "| " + " | ".join(md_cell(value) for value in pad(header)) + " |",
        "| " + " | ".join(["---"] * width) + " |",
    ]
    for row in rows:
        lines.append("| " + " | ".join(md_cell(value) for value in pad(row)) + " |")
    return lines, truncated_cols


def markdown_notes(
    truncated_rows: bool, truncated_cols: bool, args: argparse.Namespace
) -> list[str]:
    notes = []
    if truncated_rows:
        notes.append(f"仅显示前 {args.max_rows} 行")
    if truncated_cols:
        notes.append(f"仅显示前 {args.max_cols} 列")
    return notes


def markdown_from_csv(source: Path, info: CsvInfo, args: argparse.Namespace) -> str:
    with open_csv_rows(source, info) as rows:
        header = next(rows, None)
        if header is None:
            raise ConversionError("CSV 为空，缺少表头")
        data: list[list[str]] = []
        truncated_rows = False
        for row_no, row in enumerate(rows, start=2):
            check_row_width(row, len(header), row_no)
            if not args.keep_blank_rows and all(value == "" for value in row):
                continue
            if len(data) >= args.max_rows:
                truncated_rows = True
                break
            data.append([cell_text(value) for value in row])

    lines, truncated_cols = markdown_table(
        [cell_text(value) for value in header],
        data,
        args.max_cols,
    )
    notes = markdown_notes(truncated_rows, truncated_cols, args)
    if notes:
        lines.extend(["", "_" + "；".join(notes) + "_"])
    return "\n".join(lines) + "\n"


def markdown_from_xlsx(source: Path, args: argparse.Namespace) -> str:
    workbook = load_xlsx(source, read_only=True, data_only=True)
    try:
        sheets = select_sheets(workbook, args.sheet)
        sections: list[str] = []
        for ws in sheets:
            if ws.sheet_state != "visible":
                logger.warning("sheet %s 是 %s，仍会导出", ws.title, ws.sheet_state)
            rows: list[list[str]] = []
            truncated_rows = False
            for row in iter_sheet_rows(ws, args.keep_blank_rows):
                if len(rows) >= args.max_rows + 1:
                    truncated_rows = True
                    break
                rows.append([cell_text(value) for value in row])

            section = [f"## {ws.title}", ""]
            if not rows:
                section.append("_空表_")
                sections.append("\n".join(section))
                continue

            header, data = rows[0], rows[1:]
            lines, truncated_cols = markdown_table(header, data, args.max_cols)
            section.extend(lines)
            notes = markdown_notes(truncated_rows, truncated_cols, args)
            if notes:
                section.extend(["", "_" + "；".join(notes) + "_"])
            sections.append("\n".join(section))
        return "\n\n".join(sections) + "\n"
    finally:
        workbook.close()


def command_to_md(args: argparse.Namespace) -> int:
    source = args.input
    fmt = detect_input_format(source)
    if fmt == "csv":
        if args.sheet:
            raise ConversionError("--sheet 只用于 XLSX 输入")
        default_delimiter = "\t" if source.suffix.lower() == ".tsv" else ","
        info = csv_info(source, args.input_encoding, args.delimiter, default_delimiter)
        content = markdown_from_csv(source, info, args)
    elif fmt == "xlsx":
        content = markdown_from_xlsx(source, args)
    elif fmt == "xls":
        raise ConversionError(
            "不能直接读取旧 .xls；先用 LibreOffice 转 XLSX："
            "soffice --headless --convert-to xlsx <input.xls>"
        )
    elif fmt == "ods":
        raise ConversionError(
            "不能直接读取 ODS；先用 LibreOffice 转 XLSX："
            "soffice --headless --convert-to xlsx <input.ods>"
        )
    else:
        raise ConversionError(f"不支持的格式: {fmt}")

    output = args.output or source.with_suffix(".md")
    preflight([output], args.force, source, args.dry_run)
    if args.dry_run:
        logger.info("would write %s", output)
        emit_output(output)
        return EXIT_OK

    write_text_file(output, content)
    emit_output(output)
    logger.info("wrote %s", output)
    return EXIT_OK


# ---------------------------------------------------------------------------
# 子命令：to-jsonl
# ---------------------------------------------------------------------------


def write_jsonl_from_csv(
    source: Path,
    info: CsvInfo,
    schema: dict[str, str],
    output: Path,
) -> int:
    output.parent.mkdir(parents=True, exist_ok=True)
    tmp = output.with_name(output.name + ".tmp")
    written = 0
    try:
        with open_csv_rows(source, info) as rows:
            header = next(rows, None)
            if header is None:
                raise ConversionError("CSV 为空，缺少表头")
            with tmp.open("w", encoding="utf-8", newline="\n") as handle:
                for row_no, row in enumerate(rows, start=2):
                    check_row_width(row, len(header), row_no)
                    item = {
                        column: json_value(
                            parse_value(
                                text,
                                schema.get(column, "text"),
                                row_no,
                                column,
                            )
                        )
                        for column, text in zip(header, row)
                    }
                    handle.write(
                        json.dumps(
                            item,
                            ensure_ascii=False,
                            allow_nan=False,
                            separators=(",", ":"),
                        )
                        + "\n"
                    )
                    written += 1
        os.replace(tmp, output)
    finally:
        best_effort_unlink(tmp)
    return written


def command_to_jsonl(args: argparse.Namespace) -> int:
    source = args.input
    fmt = detect_input_format(source)
    if fmt == "xls":
        raise ConversionError(
            "不能直接读取旧 .xls；先用 LibreOffice 转 XLSX："
            "soffice --headless --convert-to xlsx <input.xls>"
        )
    if fmt == "ods":
        raise ConversionError(
            "不能直接读取 ODS；先用 LibreOffice 转 XLSX："
            "soffice --headless --convert-to xlsx <input.ods>"
        )
    if fmt != "csv":
        raise ConversionError("to-jsonl 需要 CSV/TSV 输入；XLSX 可先 to-csv 再转换")

    default_delimiter = "\t" if source.suffix.lower() == ".tsv" else ","
    info = csv_info(source, args.input_encoding, args.delimiter, default_delimiter)
    schema = load_schema(args.schema)
    _, expected_rows = validate_csv_rows(source, info, schema)

    output = args.output or source.with_suffix(".jsonl")
    preflight([output], args.force, source, args.dry_run)
    if args.dry_run:
        logger.info("would write %s (%d rows)", output, expected_rows)
        emit_output(output)
        return EXIT_OK

    written = write_jsonl_from_csv(source, info, schema, output)
    emit_output(output)
    logger.info("wrote %s (%d rows)", output, written)
    return EXIT_OK


# ---------------------------------------------------------------------------
# 参数解析
# ---------------------------------------------------------------------------


def add_logging_options(parser: argparse.ArgumentParser) -> None:
    group = parser.add_mutually_exclusive_group()
    group.add_argument("-q", "--quiet", action="store_true", help="只输出错误")
    group.add_argument("-v", "--verbose", action="store_true", help="输出调试信息")


def add_write_options(parser: argparse.ArgumentParser) -> None:
    parser.add_argument("-f", "--force", action="store_true", help="覆盖已存在的输出")
    parser.add_argument("--dry-run", action="store_true", help="只打印计划，不写文件")


def add_input_encoding(parser: argparse.ArgumentParser) -> None:
    parser.add_argument(
        "--input-encoding",
        type=encoding_arg,
        default=None,
        metavar="ENC",
        help="CSV 输入编码；默认自动探测（utf-8-sig / utf-16 / utf-8 / gb18030）",
    )


def add_input_delimiter(parser: argparse.ArgumentParser) -> None:
    parser.add_argument(
        "-d",
        "--delimiter",
        type=delimiter_arg,
        default=None,
        metavar="CHAR",
        help="CSV 输入分隔符；默认自动探测，可写 \\t",
    )


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="table_convert.py",
        description="CSV/Excel 表格转换：XLSX ↔ CSV/TSV、Markdown、JSONL。",
        epilog=EXAMPLES,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument("--version", action="version", version=f"%(prog)s {VERSION}")

    sub = parser.add_subparsers(dest="command", metavar="COMMAND", required=True)

    inspect_parser = sub.add_parser(
        "inspect",
        help="查看文件结构、编码、分隔符、sheet 与样例行",
        description="查看 CSV/XLSX 的结构、编码、分隔符、sheet、合并单元格与公式样本。",
    )
    inspect_parser.add_argument("input", type=Path)
    inspect_parser.add_argument("--json", action="store_true", help="输出 JSON")
    inspect_parser.add_argument(
        "--quick",
        action="store_true",
        help="只读模式：只看 sheet 与样例行，不报合并/公式/隐藏行列",
    )
    inspect_parser.add_argument(
        "--sample-rows",
        type=positive_int,
        default=5,
        metavar="N",
        help="样例行数，默认 5",
    )
    inspect_parser.add_argument(
        "--scan-rows",
        type=non_negative_int,
        default=200,
        metavar="N",
        help="公式扫描行数，默认 200；0 表示全部",
    )
    inspect_parser.add_argument(
        "--sheet",
        action="append",
        metavar="NAME",
        help="只看指定 sheet，可重复；默认全部",
    )
    add_input_encoding(inspect_parser)
    add_input_delimiter(inspect_parser)
    add_logging_options(inspect_parser)
    inspect_parser.set_defaults(handler=command_inspect)

    to_csv_parser = sub.add_parser(
        "to-csv",
        help="XLSX/XLSM → 每个 sheet 一个 CSV/TSV",
        description=(
            "把 XLSX/XLSM 的每个 sheet 导出为 CSV/TSV；默认导出全部 sheet。"
            "公式导出缓存值；缓存缺失时为空，先用 inspect 检查。"
        ),
    )
    to_csv_parser.add_argument("input", type=Path)
    to_csv_parser.add_argument(
        "-o",
        "--output",
        type=Path,
        default=None,
        metavar="DIR",
        help="输出目录；默认 <input>_csv/",
    )
    to_csv_parser.add_argument(
        "--sheet",
        action="append",
        metavar="NAME",
        help="只导出指定 sheet，可重复；默认全部",
    )
    to_csv_parser.add_argument(
        "--fill-merged",
        action="store_true",
        help="把每个合并区的所有单元格填成左上角值（普通模式，内存占用更高）",
    )
    to_csv_parser.add_argument(
        "--keep-blank-rows",
        action="store_true",
        help="保留全空行；默认丢弃",
    )
    to_csv_parser.add_argument(
        "--guard-formulas",
        action="store_true",
        help="对以 = + - @ 等开头的文本前置 '，仅用于电子表格消费；会改变数据",
    )
    to_csv_parser.add_argument(
        "--output-encoding",
        type=encoding_arg,
        default="utf-8-sig",
        metavar="ENC",
        help="CSV 输出编码，默认 utf-8-sig（带 BOM，便于 Excel/WPS）",
    )
    to_csv_parser.add_argument(
        "-d",
        "--delimiter",
        type=delimiter_arg,
        default=",",
        metavar="CHAR",
        help="输出分隔符，默认逗号；用 \\t 输出 TSV",
    )
    to_csv_parser.add_argument(
        "--line-ending",
        choices=["crlf", "lf"],
        default="crlf",
        help="输出换行，默认 crlf；程序链路可用 lf",
    )
    add_write_options(to_csv_parser)
    add_logging_options(to_csv_parser)
    to_csv_parser.set_defaults(handler=command_to_csv)

    to_xlsx_parser = sub.add_parser(
        "to-xlsx",
        help="CSV/TSV → XLSX（默认全文本，可用 schema）",
        description=(
            "把 CSV/TSV 写成 XLSX。没有 --schema 时全部按文本写入，"
            "保留前导零与长 ID；提供 schema 时按列类型转换。默认第一行为表头。"
        ),
    )
    to_xlsx_parser.add_argument("input", type=Path)
    to_xlsx_parser.add_argument(
        "-o",
        "--output",
        type=Path,
        default=None,
        metavar="FILE",
        help="输出 XLSX；默认 <input>.xlsx",
    )
    to_xlsx_parser.add_argument(
        "--schema",
        type=Path,
        default=None,
        metavar="FILE",
        help='列类型 JSON，例如 {"编码":"text","日期":"datetime","金额":"float"}',
    )
    to_xlsx_parser.add_argument(
        "--sheet-name",
        default="Sheet1",
        metavar="NAME",
        help="工作表名，默认 Sheet1",
    )
    add_input_encoding(to_xlsx_parser)
    add_input_delimiter(to_xlsx_parser)
    add_write_options(to_xlsx_parser)
    add_logging_options(to_xlsx_parser)
    to_xlsx_parser.set_defaults(handler=command_to_xlsx)

    to_md_parser = sub.add_parser(
        "to-md",
        help="XLSX/CSV → Markdown 表格",
        description="把 XLSX 或 CSV 转成 Markdown 表格；默认第一行为表头，超出行数/列数会截断并标注。",
    )
    to_md_parser.add_argument("input", type=Path)
    to_md_parser.add_argument(
        "-o",
        "--output",
        type=Path,
        default=None,
        metavar="FILE",
        help="输出 Markdown；默认 <input>.md",
    )
    to_md_parser.add_argument(
        "--sheet",
        action="append",
        metavar="NAME",
        help="只导出指定 XLSX sheet，可重复；默认全部",
    )
    to_md_parser.add_argument(
        "--keep-blank-rows",
        action="store_true",
        help="保留全空行；默认丢弃",
    )
    to_md_parser.add_argument(
        "--max-rows",
        type=positive_int,
        default=200,
        metavar="N",
        help="每个 sheet 最多数据行，默认 200",
    )
    to_md_parser.add_argument(
        "--max-cols",
        type=positive_int,
        default=40,
        metavar="N",
        help="最多列数，默认 40",
    )
    add_input_encoding(to_md_parser)
    add_input_delimiter(to_md_parser)
    add_write_options(to_md_parser)
    add_logging_options(to_md_parser)
    to_md_parser.set_defaults(handler=command_to_md)

    to_jsonl_parser = sub.add_parser(
        "to-jsonl",
        help="CSV/TSV → JSONL",
        description="把 CSV/TSV 每行转成一个 JSON 对象；默认第一行为表头，所有值为字符串，可用 schema 指定类型。",
    )
    to_jsonl_parser.add_argument("input", type=Path)
    to_jsonl_parser.add_argument(
        "-o",
        "--output",
        type=Path,
        default=None,
        metavar="FILE",
        help="输出 JSONL；默认 <input>.jsonl",
    )
    to_jsonl_parser.add_argument(
        "--schema",
        type=Path,
        default=None,
        metavar="FILE",
        help='列类型 JSON，例如 {"序号":"int","日期":"date","金额":"float"}',
    )
    add_input_encoding(to_jsonl_parser)
    add_input_delimiter(to_jsonl_parser)
    add_write_options(to_jsonl_parser)
    add_logging_options(to_jsonl_parser)
    to_jsonl_parser.set_defaults(handler=command_to_jsonl)

    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    setup_logging(args)
    handler = getattr(args, "handler", None)
    if handler is None:
        parser.print_help(sys.stderr)
        return EXIT_USAGE
    try:
        return int(handler(args))
    except ConversionError as exc:
        logger.error("%s", exc)
        return EXIT_ERROR
    except KeyboardInterrupt:
        logger.error("已中断")
        return 130
    except BrokenPipeError:
        return EXIT_ERROR
    except Exception:
        logger.exception("未预期的错误")
        return EXIT_ERROR


if __name__ == "__main__":
    sys.exit(main())
