---
name: csv-excel-conversion
description: >
  CSV/Excel 表格转换：xlsx/xls/CSV/TSV 互转、多工作表拆分与合并、表格转 Markdown/JSON/JSONL，
  以及编码与 BOM、分隔符、公式与合并单元格、日期和数字精度、大文件与转换验收。
  用于 xlsx 转 csv、csv 转 excel、拆 sheet、表格转 Markdown、导出后中文乱码或长数字变科学计数等问题；
  PDF/Word 提取转 MarkItDown，页面表格转卡片转 adaptive-responsive-guide，数据分析本身不在本 skill。
---

# CSV / Excel 表格转换

## 适用范围

输入是已经结构化的表格文件：CSV、TSV、XLSX、XLSM，以及通过 LibreOffice 处理的旧 XLS/ODS。输出可以是 CSV/TSV、XLSX、Markdown 表格、JSON/JSONL。

不在本 skill：

- PDF、Word、HTML 的正文或表格提取：正文提取归 `htmlmini`，Office/PDF 转 Markdown 用 MarkItDown；本 skill 只接收已经得到的表格。
- 页面表格在窄屏转卡片：归 `adaptive-responsive-guide`，那是界面适配，不是文件格式转换。
- 数据清洗、分析、建模与业务口径：转换只改变承载格式和显式声明的类型映射，不替用户决定字段含义。
- 特定领域的表格加工：域名派生按 `domain-derivation`，采集结果字段按 `product-crawl-workflow`；本 skill 提供通用转换与验收规则。

## 先定三件事

转换前先写清，避免“文件打开了但意思变了”：

| 问题 | 常见选项 | 影响 |
| --- | --- | --- |
| 消费端 | Excel/WPS、程序/数据库、人/LLM | 编码、换行、空值、类型、是否做公式注入防护 |
| 保真级别 | 值、结构、展示 | 是否保留多 sheet、公式、样式、合并单元格；展示层通常有损 |
| 输出粒度 | 一表一文件、单工作簿多 sheet、单表加 sheet 列 | 是否丢 sheet、如何命名、如何对账 |

常见方向的默认策略：

| 方向 | 默认做法 | 明确允许丢失 |
| --- | --- | --- |
| xlsx/xlsm → CSV | 每个 sheet 一个 CSV；UTF-8 BOM；导出缓存值 | 样式、图表、宏、公式文本、合并结构 |
| CSV → XLSX | 按显式列类型写入；没有 schema 时全文本 | 原始分隔符与引号风格 |
| 表格 → Markdown | 每个 sheet 一节；转义管道与换行；限制行数 | 合并单元格、样式、公式、图片 |
| 表格 → JSON/JSONL | 数组套对象；显式类型；大文件用 JSONL | 显示格式、sheet 结构（除非加字段） |
| XLS → XLSX | LibreOffice 先转 XLSX，再按上表处理 | 宏、部分格式与兼容特性 |

## 最短路径

1. **探测源文件**：编码与 BOM、分隔符、sheet 列表、有效范围、合并单元格、公式、隐藏行列、表头行、主键列。大文件用只读模式抽样（合并与公式需普通模式，见 recipes），不把整本工作簿载入内存。
2. **写映射**：哪些 sheet 输出、表头行、列类型（文本/整数/小数/日期/日期时间）、空值与空字符串、是否保留隐藏行、输出编码与换行。
3. **转换**：输出到新文件或新目录，源文件不动；批量时保留相对路径；写入用临时文件再原子替换，失败不覆盖旧产物。
4. **验收**：用另一个读取路径核对行数、列数、关键列摘要与抽样值；面向 Excel/WPS 时实际打开一次；记录跳过、截断和转换异常的项。

可直接照抄的探测、转换与对账代码见 [recipes](references/recipes.md)。

## 补列与改既有工作簿

给已有工作簿补列、按映射填值或改单元格时，先定输出形态：

- 出新表且样式不重要：pandas 读入、计算、写出新文件，源文件不动。
- 保留原表：pandas 读到的公式列是缓存值，不是公式；只负责算值，openpyxl 只写目标单元格。不要用 `df.to_excel` 覆盖原文件，它会用值重建工作表，公式、超链接、样式和列宽都会丢失。
- 需要保留公式缓存值、厂商扩展或宏：不要整本重写；只改目标单元格的 XML，或改后在 Excel/WPS 中重算并复核。
- 补列前确认口径：填对应值、填序号/排名，还是按顺序重排行；按列名不能可靠判断。
- 原地修改前备份；输出后核对源文件未被改动。

按映射补列的代码与校验见 [recipes](references/recipes.md#按映射补一列)。

## 配套 CLI

[`scripts/table_convert.py`](scripts/table_convert.py) 把常用路径做成子命令，适合重复执行；XLSX 读写需要 `openpyxl`。从仓库根目录运行：

```bash
python -X utf8 skills/csv-excel-conversion/scripts/table_convert.py --help
python -X utf8 skills/csv-excel-conversion/scripts/table_convert.py inspect input.xlsx
python -X utf8 skills/csv-excel-conversion/scripts/table_convert.py to-csv input.xlsx -o out
python -X utf8 skills/csv-excel-conversion/scripts/table_convert.py to-xlsx input.csv -o out.xlsx
python -X utf8 skills/csv-excel-conversion/scripts/table_convert.py to-md input.xlsx -o out.md
python -X utf8 skills/csv-excel-conversion/scripts/table_convert.py to-jsonl input.csv -o out.jsonl
```

没有安装 `openpyxl` 时，可用脚本头部的 PEP 723 声明让 uv 准备依赖：

```bash
uv run --script skills/csv-excel-conversion/scripts/table_convert.py to-csv input.xlsx -o out
```

| 子命令 | 作用 | 常用选项 |
| --- | --- | --- |
| `inspect` | 查看编码、分隔符、sheet、合并单元格、公式样本 | `--json`、`--quick`、`--sheet`、`--sample-rows`、`--scan-rows` |
| `to-csv` | XLSX/XLSM → 每个 sheet 一个 CSV/TSV | `-o DIR`、`--sheet`、`--fill-merged`、`--keep-blank-rows`、`--guard-formulas`、`--output-encoding`、`-d`、`--line-ending` |
| `to-xlsx` | CSV/TSV → XLSX；默认全文本，`--schema` 时按列类型 | `-o FILE`、`--schema`、`--sheet-name`、`--input-encoding`、`-d` |
| `to-md` | XLSX/CSV → Markdown 表格 | `-o FILE`、`--sheet`、`--max-rows`、`--max-cols`、`--keep-blank-rows` |
| `to-jsonl` | CSV/TSV → JSONL | `-o FILE`、`--schema`、`--input-encoding`、`-d` |

所有写入命令都支持 `-f/--force`（覆盖已存在输出）和 `--dry-run`（只打印计划）；默认不覆盖。`to-csv` 默认导出全部 sheet、UTF-8 BOM、CRLF；`to-xlsx` 在没有 schema 时把所有单元格写成文本，保留长 ID 和前导零。`to-csv --guard-formulas` 会给以 `= + - @` 等开头的文本前置 `'`，用于电子表格消费，代价是改变原始文本。

`--schema` 是列名到类型的 JSON 对象，类型可用 `text`、`int`、`float`、`date`、`datetime`、`bool`。把对象保存为文件后传给 `--schema`：

```json
{
  "序号": "int",
  "编码": "text",
  "日期": "datetime",
  "金额": "float",
  "备注": "text"
}
```

脚本按路径调用，不自动安装全局命令；如需全局入口，可另行包装。

## 工具选择

| 场景 | 默认 | 说明 |
| --- | --- | --- |
| XLSX/XLSM 与 CSV/TSV 互转，需要控制类型与结构 | Python `openpyxl` + 标准库 `csv`，或本 skill 的 `scripts/table_convert.py` | 跨平台、行为明确；大文件用 `read_only` / `write_only` |
| 已有 pandas 分析链路，或需要批量连接、过滤 | `pandas` | 显式设置 `dtype`、`encoding`、`keep_default_na`；ID 用 `dtype=str`，写 XLSX 前把 `pd.NA` 归一为 `None`；不要让它推断 ID 与日期 |
| 旧 `.xls`、ODS，或需要较高格式保真与公式重算 | LibreOffice headless | `openpyxl` 不支持 `.xls`；CSV 多 sheet 与公式重算要单独核对 |
| XLSX → Markdown 供人或 LLM 阅读 | MarkItDown | 只用于阅读，不承担往返转换；复杂合并与样式会降级 |
| Windows 小文件一次性处理 | PowerShell `Import-Csv` / `Export-Csv` | 编码随版本不同，按 `shell-pitfalls` 核对；不用于大文件或复杂类型 |
| 项目已是 Node/Java/Go | 对应生态的表格库 | 规则相同；重点验证公式缓存、日期、合并单元格与文本类型 |

**不默认**用 Excel COM、`xlwings` 或打开桌面 Excel 做批量转换：平台绑定、需要 Office、容易被弹窗和文件锁打断。只有必须让 Excel 自己重算公式或渲染时，才作为受控回退。

## 核心规则

### 编码、分隔符与换行

- 输入 CSV 不要默认 UTF-8：先看 BOM；带 BOM 时严格按 BOM 对应编码读取：UTF-8 → `utf-8-sig`、UTF-16 → `utf-16`、UTF-32 → `utf-32`（先判 UTF-32，`FF FE 00 00` 以 UTF-16LE BOM 开头）。BOM 与内容不符时直接报错，不回退 GB18030，也不用 `errors="replace"`。
- 没有 BOM 时按严格 `utf-8`、`gb18030` 依次尝试，并用抽样内容核对；失败就停下报告。回退到非 UTF-8 后记录实际编码并警告一次，建议另存 UTF-8；带 BOM 的 UTF-8 必须按 `utf-8-sig` 读，避免标准库 `csv` 把 BOM 留在首字段，导致首列表头变成 `\ufeff...`。
- 面向 Excel/WPS 的 CSV 输出用 `utf-8-sig`（带 BOM）；面向程序或数据库用 `utf-8`（不带 BOM）。同一批输出保持一致。
- Excel/WPS 用 CRLF，程序链路用 LF；`csv.writer` 的 `lineterminator` 显式设置，避免平台默认混入。
- 读取必须 `newline=""`，不要用 `readlines()` 后手工切分；分隔符、引号、字段内换行按 RFC 4180 处理。
- `csv.Sniffer`、`sep=` 首行和编码猜测都是启发式：至少核对前若干行列宽一致，再开始转换；不确定时让用户指定编码或分隔符。
- 输出文件名带源文件与 sheet 名；sheet 名中的 `\ / : * ? " < > |` 替换为 `_`，避免非法文件名和路径穿越。

### 值语义

- 长 ID、电话号码、邮编、银行卡号、带前导零的编号按文本处理；Excel 数值只有 15 位有效数字，超过会丢精度并可能显示科学计数。源文件已经是数值的，转换不能恢复已经丢失的位。
- pandas 读入 ID 时直接用 `dtype=str`；不要先让它推断再 `astype(str)`：数值型 ID 列中有空值会推成 `float64`，`astype(str)` 得到 `1.234e+17`，截前缀或做匹配会错。
- 日期时间用 ISO 8601（`YYYY-MM-DD` 或 `YYYY-MM-DDTHH:MM:SS`），不要用 `2026/12/13` 这类本地化格式做交换；Excel 序列日期和 1900 闰年问题只在读取时处理，不写进输出契约。
- 百分比、货币、千分位是显示格式：默认导出底层数值（如 `0.15`），需要“所见即所得”时显式按单元格格式渲染并说明。金额需要精确对账时保留文本或整数分，不用二进制浮点直接比相等。
- 空单元格、空字符串、NULL 是三种语义。CSV 没有原生 NULL，必须约定一个表示（空字段或 `\N`）并写进交付说明；JSON 用 `null` 保留区别。
- 公式默认导出缓存值；`data_only=True` 在文件从未被 Excel/WPS 保存过时可能得到 `None`。转换前统计公式单元格，缓存缺失时先重算或明确报错，不静默留空。
- 合并单元格只有左上角有值；需要扁平表时显式向下或向右填充并记录规则，不能把空白直接当成缺失值。

### 多 sheet 与结构

- 默认一个 sheet 一个输出文件；只导第一张表必须显式说明，不能静默发生。
- 隐藏行列与筛选状态：默认导出全部数据并报告隐藏/筛选状态；要“仅可见”时作为显式选项，并说明筛选结果无法从文件可靠还原。
- 表头默认第 1 行；多行表头、标题行、合计行、重复表头要显式指定或先清理，不靠猜测。
- 列按表头文字映射，不按列号硬编码；表头重复时加后缀并保留映射，缺失或多出的列要报错或记录。
- 保持源行序；需要排序时在转换前后单独做，不混进转换步骤。

### Markdown 与 JSON

- Markdown 表格只适合阅读与展示：转义 `|`、反斜杠与换行（换行用 `<br>` 或拆分），合并单元格无法表达，宽表或长表会不可读。大表优先给 CSV/JSON 附件，或截断并标注。
- JSON 默认“数组套对象”，每行一个对象；重复表头先去重或改名，否则后列会覆盖前列。类型按显式 schema 输出；日期用 ISO 字符串，金额和 `Decimal` 按字符串或整数分，避免 JSON 浮点误差。
- JSONL 一行一个对象，适合大文件和流式消费；写入 `ensure_ascii=False`，不要输出 `NaN` 或 `Infinity`（不是合法 JSON）。
- Markdown/JSON 不做往返承诺；需要往返时以 CSV/XLSX 为准，并做解析值对比。

### 安全与大文件

- 导出给电子表格用户的 CSV，对以 `= + - @`、Tab、CR 开头的文本做公式注入防护（如前置 `'`）；给程序消费的输出不要加前缀，规则要写进消费端契约。更稳妥的做法是输出 XLSX 文本单元格，而不是 CSV。
- 不可信工作簿：不执行宏；用 `defusedxml` 降低 XML 炸弹风险；限制解压和文件大小；不保留外部链接（`keep_links=False`）；不把单元格内容当 HTML 直接渲染。
- 大文件用流式路径：XLSX 读 `read_only=True` + `values_only=True`，写 `write_only=True`；CSV 逐行读写；JSON 用 JSONL。不要把整本工作簿或整份 CSV 读成一个大列表。
- 注意 Excel 上限：约 104 万行 × 16384 列，单元格文本 32767 字符；超限要拆分或明确失败。写入前清理 XML 非法控制字符，否则 `openpyxl` 会抛 `IllegalCharacterError`。

### 输出与失败处理

- 不覆盖源文件；输出已存在时先确认，批量任务写临时文件再原子替换。
- 失败时保留源文件和旧输出，删除或报告未完成的临时文件；不要留下半截 CSV/XLSX 让下游误读。
- 记录本次转换的输入、编码、分隔符、sheet 映射、行数、跳过项与异常；批量任务把日志写到输出目录。
- 缺失输入、空文件、空表分开记录；缺失默认失败，显式允许缺失时把文件名和影响行数写进日志与差额。

## 验收

- 逐 sheet 对账：源有效行/列数 = 输出行/列数 + 被跳过、截断或合并的计数（新增列单独计）；每个差额有原因。
- 关键列做摘要：行数、非空数、唯一值数、求和或校验和；ID 列抽查前导零和长度。
- 用独立读取路径复核：`openpyxl`/pandas 写的用 LibreOffice、Excel/WPS 或直接核对 XML；pandas 的 xlsx 引擎默认也是 openpyxl，不能互证。CSV 用标准库与目标应用各读一次。
- 面向 Excel/WPS 时实际打开输出，检查中文、日期、长数字、换行和列数；不要只看文件生成成功。
- 往返对比按解析值而不是字节：CSV → XLSX → CSV 的引号、换行和浮点表示可能变化。
- 记录未验证项：公式重算、宏、图表、外部链接、打印样式等不可能由 CSV 承载的内容。

完整对账代码与检查命令见 [recipes](references/recipes.md#验收与对账)。

## 自检

- [ ] 消费端、保真级别、输出粒度已经写清？
- [ ] 编码/BOM、分隔符、换行与空值口径明确，且用样本核对过？
- [ ] 多 sheet 没有被静默丢弃；公式缓存缺失、合并单元格、隐藏行列都有处理记录？
- [ ] 长 ID、前导零、日期、金额没有被自动类型推断改坏？
- [ ] 导出给电子表格的文本做了公式注入防护，或明确说明由消费端负责？
- [ ] 输出未覆盖源文件，失败没有留下半成品？
- [ ] 补列/改既有工作簿时，先确认新表还是改原表，且没有用 `to_excel` 覆盖原表？
- [ ] 映射列检查过键唯一、未匹配数和写后逐行结果？
- [ ] 空列/`Unnamed` 列在删除前确认过全空且无表头？
- [ ] 缺失输入、空文件、空表分别记录，没有被折成空表继续？
- [ ] 用独立读取路径和实际目标应用验收过，差额有解释？

## 按需参考

- [recipes](references/recipes.md)：探测、XLSX ↔ CSV、CSV → XLSX（全文本/显式类型）、按映射补列、XLSX → Markdown、CSV → JSONL、`.xls` 转换、编码与分隔符探测、大数据写法、验收对账。
- [pitfalls](references/pitfalls.md)：乱码、长数字、日期、公式缓存、openpyxl 保存丢缓存、pandas 空列与读写、合并单元格、多 sheet、CSV 注入、Excel 上限、LibreOffice 与 MarkItDown 边界等故障的症状、原因与处理。
