# 转换配方与命令

以下手工配方用于解释、定制和排障；重复执行优先用 [scripts/table_convert.py](../scripts/table_convert.py)，`--help` 是参数契约。

以下示例默认 Python 3.10+。`openpyxl` 不是本 skill 的硬依赖；需要处理 XLSX 而本机没有时，先在隔离环境安装：

```bash
python -m venv .venv
# Windows
.venv\Scripts\python -m pip install openpyxl
# Linux/macOS
.venv/bin/python -m pip install openpyxl
```

不想安装时，可用 LibreOffice 或 PowerShell 的替代路径，但多 sheet、类型、编码与验收仍需自行核对。安装只影响当前环境，不自动写入全局。

示例默认替换同名输出；批量运行前先确认目标或加存在性检查，源文件始终不动。

## 探测工作簿

结构信息（合并单元格、隐藏行列、公式）要在普通模式读取；只读模式没有 `merged_cells`。大文件先用只读模式看 sheet 与维度，再决定是否抽样普通模式。

```python
from openpyxl import load_workbook


def quick_sheets(path):
    wb = load_workbook(path, read_only=True)
    try:
        for ws in wb.worksheets:
            print(f"{ws.title}: rows={ws.max_row} cols={ws.max_column}")
    finally:
        wb.close()


def inspect_workbook(path, formula_scan_rows=200):
    wb = load_workbook(path, read_only=False, data_only=False)
    try:
        for ws in wb.worksheets:
            print(f"[{ws.title}] state={ws.sheet_state} rows={ws.max_row} cols={ws.max_column}")
            print("merged:", ", ".join(str(r) for r in ws.merged_cells.ranges) or "-")
            hidden_rows = [str(r) for r, d in ws.row_dimensions.items() if d.hidden]
            hidden_cols = [str(c) for c, d in ws.column_dimensions.items() if d.hidden]
            print("hidden rows:", ", ".join(hidden_rows[:10]) or "-")
            print("hidden cols:", ", ".join(hidden_cols[:10]) or "-")

            formulas = []
            limit = min(ws.max_row or 0, formula_scan_rows)
            for row in ws.iter_rows(min_row=1, max_row=limit):
                for cell in row:
                    if cell.data_type == "f":
                        formulas.append(cell.coordinate)
            print("formula sample:", ", ".join(formulas[:10]) or "-")
    finally:
        wb.close()


quick_sheets("input.xlsx")
inspect_workbook("input.xlsx")
```

检查要点：

- `max_row` / `max_column` 可能被格式或残留值撑大；真正导出前看前几行和最后几行，别只信维度。
- 公式单元格 `data_type == "f"`；再以 `data_only=True` 打开，值为 `None` 说明没有缓存结果。
- 合并范围只保留左上角值；隐藏行列要在输出说明里报告。
- 多行表头、标题行、合计行和空行要人工确认，脚本不猜。

## XLSX → 每个 sheet 一个 CSV

默认 UTF-8 BOM、丢弃全空行、保留其余行序与列序。需要保留空行时把 `keep_blank_rows` 设为 `True`。

```python
import csv
from datetime import date, datetime, time
from pathlib import Path

from openpyxl import load_workbook


def cell_text(value):
    if value is None:
        return ""
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, datetime):
        return value.isoformat(sep="T")
    if isinstance(value, (date, time)):
        return value.isoformat()
    return str(value)


def safe_sheet_name(name):
    return "".join("_" if ch in r'\/:*?"<>|' else ch for ch in name).strip() or "sheet"


def xlsx_to_csv(src, out_dir, keep_blank_rows=False, delimiter=",", lineterminator="\r\n"):
    src = Path(src)
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    wb = load_workbook(src, read_only=True, data_only=True)
    try:
        for ws in wb.worksheets:
            out = out_dir / f"{src.stem}_{safe_sheet_name(ws.title)}.csv"
            with out.open("w", encoding="utf-8-sig", newline="") as f:
                writer = csv.writer(f, delimiter=delimiter, lineterminator=lineterminator)
                for row in ws.iter_rows(values_only=True):
                    if not keep_blank_rows and all(v is None for v in row):
                        continue
                    writer.writerow([cell_text(v) for v in row])
    finally:
        wb.close()


xlsx_to_csv("input.xlsx", "out")
```

说明：

- TSV 把 `delimiter` 改为 `"\t"`；字段内的 Tab 必须转义或改用 CSV。
- 面向程序链路时把 `lineterminator` 改为 `"\n"`，并按消费端决定是否保留 BOM。
- 空 sheet 会得到 0 字节 CSV；交付时在清单里注明“空表”，不要当成导出失败。
- 公式没有缓存值时输出空字段；先用探测步骤统计，再决定重算还是报错。
- 需要把合并单元格填平时，用普通模式遍历 `ws.merged_cells.ranges`，显式填充后再导出，并在日志里记录填充规则。
- 只导某些列时，按表头建立列索引白名单，不要用固定列号。

## CSV → XLSX：全文本保真模式

适合导入后主要查看或再次导出、且包含长 ID、前导零、电话号码的表格。所有单元格写成文本并设 `@` 格式，Excel 不会把 `00123` 变成 `123`，也不会把以 `=` 开头的备注当公式执行。

```python
import csv
from pathlib import Path

from openpyxl import Workbook


def force_text(cell):
    cell.data_type = "s"
    cell.number_format = "@"
    return cell


def csv_to_xlsx_text(src, out, encoding="utf-8-sig", sheet_name="Sheet1"):
    src = Path(src)
    out = Path(out)
    tmp = out.with_name(out.name + ".tmp")

    with src.open("r", encoding=encoding, newline="") as f:
        reader = csv.reader(f)
        header = next(reader)
        rows = []
        for row_no, row in enumerate(reader, start=2):
            if len(row) != len(header):
                raise ValueError(f"第 {row_no} 行有 {len(row)} 列，表头是 {len(header)} 列")
            rows.append(row)

    wb = Workbook()
    ws = wb.active
    ws.title = sheet_name
    ws.append(header)
    for cell in ws[1]:
        force_text(cell)

    for row in rows:
        ws.append(row)
        for cell in ws[ws.max_row]:
            force_text(cell)

    wb.save(tmp)
    tmp.replace(out)


csv_to_xlsx_text("input.csv", "out.xlsx")
```

全文本模式的代价是数字列在 Excel 里不能直接求和；需要计算时用下一节的显式类型模式。大文件把 `rows` 列表改为边读边写，或使用 `write_only=True`。

## CSV → XLSX：显式类型模式

只有确认了列语义才做类型转换。没有出现在 `SCHEMA` 里的列默认按文本处理，避免自动推断把 ID 或日期改坏。

```python
import csv
from datetime import date, datetime
from pathlib import Path

from openpyxl import Workbook


def parse_value(text, kind, row_no, column):
    if kind == "text":
        return text
    if text == "":
        return None
    try:
        if kind == "int":
            return int(text)
        if kind == "float":
            return float(text)
        if kind == "date":
            return date.fromisoformat(text)
        if kind == "datetime":
            return datetime.fromisoformat(text)
    except ValueError as exc:
        raise ValueError(f"第 {row_no} 行 {column!r} 无法按 {kind} 解析: {text!r}") from exc
    raise ValueError(f"未知类型 {kind!r}")


def csv_to_xlsx_typed(src, out, schema, encoding="utf-8-sig", sheet_name="Sheet1"):
    src = Path(src)
    out = Path(out)
    tmp = out.with_name(out.name + ".tmp")

    with src.open("r", encoding=encoding, newline="") as f:
        reader = csv.reader(f)
        header = next(reader)
        if len(header) != len(set(header)):
            raise ValueError(f"表头重复，先改名: {header}")
        missing = [name for name in schema if name not in header]
        if missing:
            raise ValueError(f"表头缺少映射列: {missing}")

        rows = []
        for row_no, row in enumerate(reader, start=2):
            if len(row) != len(header):
                raise ValueError(f"第 {row_no} 行有 {len(row)} 列，表头是 {len(header)} 列")
            values = [
                parse_value(text, schema.get(name, "text"), row_no, name)
                for name, text in zip(header, row)
            ]
            rows.append(values)

    wb = Workbook()
    ws = wb.active
    ws.title = sheet_name
    ws.append(header)
    for cell in ws[1]:
        cell.data_type = "s"
        cell.number_format = "@"

    for row in rows:
        ws.append(row)
        for name, cell in zip(header, ws[ws.max_row]):
            kind = schema.get(name, "text")
            if kind == "text":
                cell.data_type = "s"
                cell.number_format = "@"
            elif kind == "date":
                cell.number_format = "yyyy-mm-dd"
            elif kind == "datetime":
                cell.number_format = "yyyy-mm-dd hh:mm:ss"

    wb.save(tmp)
    tmp.replace(out)


SCHEMA = {
    "序号": "int",
    "编码": "text",
    "日期": "datetime",
    "金额": "float",
    "备注": "text",
}
csv_to_xlsx_typed("input.csv", "out.xlsx", SCHEMA)
```

注意：

- 金额用 `float` 只适合展示或允许微小误差的场景；需要精确对账时保留文本或以整数分存储，Excel 本身也不是精确十进制。
- 布尔、百分比、货币、时区需要额外约定；不要依赖 `float`/`datetime` 的默认推断。
- 解析失败要带行号和列名；不要跳过坏行后继续生成“看起来成功”的文件。

## 按映射补一列

给已有工作簿补列时，先确认输出形态：新表可以丢样式；保留原表时只写目标单元格，不要用 `to_excel` 覆盖。空列要填对应值、序号/排名还是按顺序重排行，也要先确认，不能只凭列名猜。

先检查键唯一和映射完整性，再选择写入方式：

```python
import pandas as pd

df = pd.read_excel("input.xlsx", sheet_name="Sheet1", dtype=str)

# 左侧空列可能被读成 Unnamed: 0；只删全空且无表头的列
empty = [
    c for c in df.columns
    if str(c).startswith("Unnamed") and df[c].isna().all()
]
df = df.drop(columns=empty)

if df["原键列"].duplicated().any():
    raise ValueError("映射键重复")
lookup = df.set_index("原键列")["目标值列"]
if lookup.isna().any():
    raise ValueError("目标值存在空值")

df["新列"] = df["顺序列"].map(lookup)
if df["新列"].isna().any():
    raise ValueError("存在未匹配的键")

df.to_excel("out.xlsx", index=False)  # 新表：不保留原表样式
```

保留原表时不要用 `to_excel` 覆盖原文件；用 openpyxl 只写目标单元格（沿用上面的 `lookup`）：

```python
from openpyxl import load_workbook

wb = load_workbook("input.xlsx")
ws = wb.active
for row in range(2, ws.max_row + 1):
    key = ws.cell(row, 5).value      # 顺序列
    if key not in lookup:
        raise KeyError(f"第 {row} 行键未映射: {key!r}")
    ws.cell(row, 6).value = lookup[key]
wb.calculation.fullCalcOnLoad = True  # Excel/WPS 打开时重算；不补缓存
wb.save("out.xlsx")  # 与上面的新表二选一
```

说明：

- `df.to_excel` 从值重建工作簿，不保留公式、超链接、样式和列宽；只适合新表。只写目标列时用 `load_workbook` 打开原文件，保存时其他单元格不会被值替换。
- `openpyxl` 保存会丢公式缓存值，见 [pitfalls](pitfalls.md#公式与缓存值)；需要缓存值时只改目标单元格的 XML，或改后在 Excel/WPS 中保存一次。
- 写后逐行核对目标列与键映射，确认无空值、无重复、源文件未被改动。
- 示例按第 2 行到 `max_row` 遍历；有尾部空行时先确定实际数据末行，避免把空行当未映射键。
- 键比较按业务约定处理空白、大小写和格式；大小写不敏感的键先归一化再映射。

## XLSX → Markdown

用于人或 LLM 阅读，不作为数据交换格式。默认每个 sheet 一节、最多 200 行和 40 列，超出会截断并标注。

```python
from datetime import date, datetime, time
from pathlib import Path

from openpyxl import load_workbook


def cell_text(value):
    if value is None:
        return ""
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, datetime):
        return value.isoformat(sep="T")
    if isinstance(value, (date, time)):
        return value.isoformat()
    return str(value)


def md_cell(value):
    return (
        value.replace("\\", "\\\\")
        .replace("|", "\\|")
        .replace("\r\n", "<br>")
        .replace("\n", "<br>")
        .replace("\r", "<br>")
    )


def xlsx_to_markdown(src, out, max_rows=200, max_cols=40):
    lines = []
    wb = load_workbook(src, read_only=True, data_only=True)
    try:
        for ws in wb.worksheets:
            lines.append(f"## {ws.title}")
            lines.append("")

            rows = []
            truncated_rows = False
            for row in ws.iter_rows(values_only=True):
                if all(v is None for v in row):
                    continue
                if len(rows) >= max_rows:
                    truncated_rows = True
                    break
                rows.append([cell_text(v) for v in row])

            if not rows:
                lines.append("_空表_")
                lines.append("")
                continue

            width = max(len(r) for r in rows)
            truncated_cols = width > max_cols
            width = min(width, max_cols)
            padded = [(r + [""] * width)[:width] for r in rows]

            lines.append("| " + " | ".join(md_cell(v) for v in padded[0]) + " |")
            lines.append("| " + " | ".join(["---"] * width) + " |")
            for row in padded[1:]:
                lines.append("| " + " | ".join(md_cell(v) for v in row) + " |")

            notes = []
            if truncated_rows:
                notes.append(f"仅显示前 {max_rows} 行")
            if truncated_cols:
                notes.append(f"仅显示前 {max_cols} 列")
            if notes:
                lines.append("")
                lines.append("_" + "；".join(notes) + "_")
            lines.append("")
    finally:
        wb.close()

    Path(out).write_text("\n".join(lines), encoding="utf-8")


xlsx_to_markdown("input.xlsx", "out.md")
```

Markdown 表格无法表达合并单元格；需要保留合并语义时，改成“值 + 合并范围”的说明，或改用 HTML/原文件。

MarkItDown 的现成路线（安装时至少带 `xlsx` extra，按官方 README 与 `markitdown --help` 核对）：

```bash
markitdown input.xlsx -o out.md
```

它适合快速阅读和索引；输出是给文本分析用的，不保证高保真，也不要用它做往返转换。

## 表格 → JSON / JSONL

JSON 数组适合小文件；JSONL 一行一个对象，适合大文件和流式消费。默认所有值都是字符串，类型要按 schema 显式转换。

```python
import csv
import json
from pathlib import Path


def csv_to_jsonl(src, out, encoding="utf-8-sig"):
    with Path(src).open("r", encoding=encoding, newline="") as f:
        reader = csv.reader(f)
        header = next(reader)
        if len(header) != len(set(header)):
            raise ValueError(f"表头重复，先改名: {header}")

        with Path(out).open("w", encoding="utf-8", newline="\n") as target:
            for row_no, row in enumerate(reader, start=2):
                if len(row) != len(header):
                    raise ValueError(f"第 {row_no} 行有 {len(row)} 列，表头是 {len(header)} 列")
                item = dict(zip(header, row))
                target.write(json.dumps(item, ensure_ascii=False, allow_nan=False) + "\n")


csv_to_jsonl("input.csv", "out.jsonl")
```

数组版本把 `target.write(...)` 换成收集列表后 `json.dump(items, f, ensure_ascii=False, indent=2, allow_nan=False)`；大文件不要用数组。

类型处理：

- 数字、布尔、`null` 在写入前显式转换；不要把空字符串自动当 `null`。
- 日期时间转 ISO 字符串；`Decimal` 转字符串或整数分，`json` 默认不能序列化 `Decimal`。
- 重复表头不能靠 `DictReader`，它会让后列覆盖前列；先检测并改名。
- `NaN`/`Infinity` 不是合法 JSON；`allow_nan=False` 会让它失败，而不是写出坏文件。

## 旧 XLS 与 ODS

`openpyxl` 只处理 XLSX/XLSM/XLTX/XLTM，不读旧 `.xls`。先用 LibreOffice 转成 XLSX：

```bash
soffice --headless --convert-to xlsx --outdir <out_dir> <input.xls>
```

Windows 找不到 `soffice` 时用安装目录的 `program/soffice.exe`，macOS 用应用包内的 `MacOS/soffice`。路径按本机实际位置替换：

```powershell
& "<LibreOffice>/program/soffice.exe" --headless --convert-to xlsx --outdir <out_dir> <input.xls>
```

注意：

- 桌面 LibreOffice 正在运行时可能因用户配置锁失败；加独立 profile 或先关闭它：
  `soffice -env:UserInstallation=file:///<temp-profile> --headless ...`
- `.xls` 的公式、宏、合并单元格在转换后可能降级；转换后用 `inspect_workbook` 再核对一次。
- ODS 同样用 LibreOffice 转 XLSX；不要假设 `openpyxl` 能直接读。

## 编码与分隔符探测

编码和分隔符都是启发式，必须用列宽和抽样内容复核。

```python
import codecs
import csv
from pathlib import Path


def detect_encoding(path, sample_size=65536):
    raw = Path(path).read_bytes()[:sample_size]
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
    raise ValueError("无法判断编码；请显式指定")


def sniff_delimiter(path, encoding, sample_size=65536):
    with Path(path).open("r", encoding=encoding, newline="") as f:
        first = f.readline()
        if first.lower().startswith("sep="):
            return first.strip()[4:], True
        sample = first + f.read(sample_size)
    try:
        dialect = csv.Sniffer().sniff(sample, delimiters=",;\t|")
        return dialect.delimiter, False
    except csv.Error:
        return ",", False


path = Path("input.csv")
encoding = detect_encoding(path)
delimiter, skip_first = sniff_delimiter(path, encoding)
print("encoding:", encoding, "delimiter:", repr(delimiter), "skip sep= line:", skip_first)

with path.open("r", encoding=encoding, newline="") as f:
    if skip_first:
        next(f)
    reader = csv.reader(f, delimiter=delimiter)
    rows = []
    for i, row in enumerate(reader):
        rows.append(row)
        if i >= 99:
            break
    widths = {len(row) for row in rows}
    if len(widths) > 1:
        raise ValueError(f"前 100 行列宽不一致: {sorted(widths)}；不要继续猜分隔符")
```

要点：

- 有 BOM 时按对应编码读取：UTF-8 BOM 用 `utf-8-sig`（BOM 会被去掉），UTF-16 用 `utf-16`，UTF-32 用 `utf-32`；先判 UTF-32 再判 UTF-16，`FF FE 00 00` 会被 `FF FE` 前缀误判成 UTF-16。BOM 与正文不符时直接报错，不要回退 GB18030。
- 没有 BOM 时先严格试 UTF-8，再试 GB18030；GB18030 覆盖 GBK/GB2312，但两种编码都能解码时仍要看内容是否正常。回退到非 UTF-8 时记录实际编码并警告一次，建议另存 UTF-8。
- Excel/WPS 的“CSV（逗号分隔）”在中文 Windows 上常是 ANSI/GBK；“CSV UTF-8”才带 BOM。
- `sep=;` 是 Excel 的区域设置写法，读取时跳过；写 CSV 时不要把 `sep=` 当数据行。
- 字段内有换行时不能按行数判断列宽，必须用 `csv.reader` 解析后的行。

## 大文件

XLSX 是压缩的 XML，不能像 CSV 一样在文件末尾追加行；大文件按“读流 → 新写一个文件”的方式处理。

读取：

```python
from openpyxl import load_workbook

wb = load_workbook("input.xlsx", read_only=True, data_only=True)
try:
    for ws in wb.worksheets:
        for row in ws.iter_rows(values_only=True):
            ...
finally:
    wb.close()
```

写入时用 `write_only=True`，并且不要在写入过程中访问单元格：

```python
from openpyxl import Workbook
from openpyxl.cell import WriteOnlyCell

wb = Workbook(write_only=True)
ws = wb.create_sheet("Sheet1")
for row in rows:
    cells = []
    for value in row:
        cell = WriteOnlyCell(ws, value=value)
        cells.append(cell)
    ws.append(cells)
wb.save("out.xlsx")
```

更细的规则：

- 不要用 `ws.max_row` 预分配大列表；边迭代边写，内存占用与单行相关。
- CSV 用 `csv.reader` / `csv.writer` 逐行处理，不要 `readlines()` 或 `list(reader)` 后再写。
- pandas 可以用 `chunksize` 分块读写；但先确认 `dtype`、`encoding`、`keep_default_na` 和日期解析策略。
- 超过 Excel 行列上限、单元格 32767 字符或含 XML 非法控制字符时，明确拆分或失败，不静默截断。

## 验收与对账

用独立的读取路径比较解析值，不比较字节。下面的 `cell_text` 必须与转换端保持同一实现；否则日期和空值的表示不同，会产生假差异。

```python
import csv
import hashlib
import json
from datetime import date, datetime, time
from pathlib import Path

from openpyxl import load_workbook


def cell_text(value):
    if value is None:
        return ""
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, datetime):
        return value.isoformat(sep="T")
    if isinstance(value, (date, time)):
        return value.isoformat()
    return str(value)


def normalized_xlsx(path):
    wb = load_workbook(path, read_only=True, data_only=True)
    try:
        for ws in wb.worksheets:
            for row in ws.iter_rows(values_only=True):
                if all(v is None for v in row):
                    continue
                yield [cell_text(v) for v in row]
    finally:
        wb.close()


def normalized_csv(path, encoding="utf-8-sig"):
    with Path(path).open("r", encoding=encoding, newline="") as f:
        for row in csv.reader(f):
            yield row


def digest(rows):
    h = hashlib.sha256()
    count = 0
    for row in rows:
        count += 1
        h.update(json.dumps(row, ensure_ascii=False).encode("utf-8"))
    return count, h.hexdigest()


source = list(normalized_xlsx("input.xlsx"))
output = list(normalized_csv("out/input_Sheet1.csv"))
print("rows:", len(source), len(output))
print("digest:", digest(source), digest(output))
print("match:", digest(source) == digest(output))
print("BOM:", Path("out/input_Sheet1.csv").read_bytes()[:3] == b"\xef\xbb\xbf")
```

补充检查：

- 多 sheet 逐个对账；不要只比第一个文件。
- 对关键列做非空数、唯一值数、求和或校验和；ID 列抽查长度和前导零。
- 面向 Excel/WPS 的文件实际打开一次，检查中文、日期、长数字、换行和总列数。
- 记录被跳过或截断的 sheet、空行、列、公式缓存缺失和合并单元格填充规则。
- 往返转换（CSV → XLSX → CSV）比较解析值；引号、换行和浮点表示变化不算数据错误。
