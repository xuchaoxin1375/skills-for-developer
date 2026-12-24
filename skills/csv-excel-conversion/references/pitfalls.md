# 转换故障与边界

先按症状定位，再决定改读取、改写入还是改输出契约。代码见 [recipes](recipes.md)。

| 症状 | 常见原因 | 处理 |
| --- | --- | --- |
| 中文变 `?`、乱码或零匹配 | 把 GBK/ANSI 当 UTF-8，或 PowerShell 5.1 `Export-Csv` 默认 ASCII | 先探测编码；面向 Excel/WPS 输出 `utf-8-sig`；PowerShell 编码按 `shell-pitfalls` |
| 首列表头多了 `\ufeff`，按列名匹配失败 | 带 BOM 的 UTF-8 被按 `utf-8` 读取；标准库 `csv` 会把 BOM 留在首字段 | 用 `utf-8-sig` 读；面向 Excel 输出 BOM，程序链路输出无 BOM |
| 长 ID 变 `1.23E+17`、尾数变 0 | Excel 数值只有 15 位有效数字 | 按文本写入并设 `@` 格式；源文件已是数值的无法恢复，交付时说明 |
| 截前 5 位得到 `1.234`，合并键对不上 | 数值型 ID 列中有空值，pandas 把整列推成 float；`astype(str)` 得到科学计数法 | 读入时 `dtype=str`；不要事后 `astype(str)` 修 ID；匹配键单独派生 |
| `00123` 变成 `123` | 自动数值推断或 Excel 常规格式 | 显式列 schema；XLSX 文本单元格；CSV 读入时保留字符串 |
| 日期变成 `45234` 或差一天 | 读到 Excel 序列值；1900 闰年兼容；日期格式为 General | 用 `cell.is_date` / `value` 判断；统一输出 ISO 8601；不要自己复刻 1900 规则 |
| 百分比 `15%` 变成 `0.15` 或反过来 | 底层值 vs 显示格式混淆 | 交换默认导出底层值；需要显示值时显式按 `number_format` 渲染并注明 |
| 金额小数对不上 | 二进制浮点与四舍五入 | 精确对账用文本或整数分；不要用 `float` 相等比较 |
| 公式列全是空 | `data_only=True` 但没有缓存值 | 先在 Excel/WPS 保存一次，或用 LibreOffice/Excel 重算；统计缺失并报错，不静默留空 |
| `openpyxl` 保存后公式列读出来是空 | 保存只写公式文本，不保留缓存结果；`data_only=True` 读到 `None` | 需要缓存值时不要整本重写；见“公式与缓存值” |
| 公式显示成 `=SUM(...)` | 没开 `data_only`，或写入时把文本当公式 | 读取值用 `data_only=True`；CSV 写入 XLSX 时强制文本类型 |
| 合并单元格只有第一格有值 | XLSX 合并区只存左上角 | 需要扁平表时显式填充并记录；Markdown 无法表达合并 |
| 只导出了第一张 sheet | 工具默认只导活动表 | 默认一表一文件；工具若只导首表，必须显式说明或遍历所有 sheet |
| 缺一个输入文件，流程仍成功但少一批记录 | 读取函数把缺失文件返回空 DataFrame | 缺失默认失败；显式允许缺失时记录文件名和影响行数；空表与缺失分开 |
| 末尾多出很多空行/空列 | 维度被格式或残留单元格撑大 | 导出时跳过全空行；空 sheet 单独标注；不要只信 `max_row` |
| pandas 多出 `Unnamed: 0`，列数对不上 | 左侧有空列或表头从 B 列开始，pandas 仍从 A 列读 | 核对表头和有效区域；只删除全空且无表头的列 |
| 隐藏行/筛选后的行也导出了 | 文件里保存的是全量数据 | 默认导出全量并报告隐藏/筛选状态；“仅可见”需显式选项 |
| 表头错位、后一列覆盖前一列 | 重复表头、或多行表头只取了一行 | 先检测重复并改名；多行表头显式合并；不要用 `DictReader` 直接吃重复表头 |
| 列数忽多忽少 | 分隔符猜错、字段内有换行、引号不配对 | 用 `csv.reader` 解析后核对列宽；`newline=""`；`sep=` 首行跳过 |
| 打开 CSV 全是同一列 | 用了分号/制表符但按逗号读 | 用 `Sniffer` + 列宽复核；不确定时让用户指定 |
| Excel 提示“文件已损坏” | 写入了 XML 非法控制字符、超长单元格或非法 sheet 名 | 清理 `ILLEGAL_CHARACTERS_RE`；限制 32767 字符；sheet 名替换 `\ / : * ? " < > |` |
| 写 XLSX 报 `Cannot convert <NA> to Excel` | pandas 可空类型 `pd.NA` 不能写成单元格 | 写前 `df.astype(object).where(df.notna(), None)`；`NaN`/`NaT` 会写空，`pd.NA` 不会 |
| 写入时报文件被占用 | 输出文件正在 Excel/WPS 中打开 | 关闭目标文件；写临时文件后替换；给出明确提示 |
| `.xls` 直接报错 | `openpyxl` 不支持旧二进制格式 | 先用 LibreOffice 转 XLSX，或只读值用 `xlrd`，再进入通用流程 |
| LibreOffice 转换卡住/失败 | 桌面实例占用用户配置，或路径/过滤器不匹配 | 关闭桌面实例，或加独立 `-env:UserInstallation`；先小样本验证 |
| Markdown 表格错列、竖线断开 | 单元格含 `|`、换行或合并单元格 | 转义 `|` 和反斜杠，换行转 `<br>`；合并单元格另作说明 |
| JSON 后列覆盖前列 | 表头重复，`DictReader` 或 `dict(zip(...))` 覆盖 | 先检测重复表头并改名，再构造对象 |
| JSON 出现 `NaN` | Python 默认允许非标准 JSON 常量 | `allow_nan=False`；把缺失值转成 `null` |
| 大文件内存爆掉 | 整本工作簿/整份 CSV 读入列表 | XLSX 用 `read_only`/`write_only`；CSV 逐行；大 JSON 用 JSONL |

## 编码与 BOM

- UTF-8 BOM 是 `EF BB BF`。面向 Excel/WPS 的 CSV 通常需要 BOM 才能正确识别中文；面向程序或数据库时 BOM 可能变成字段的一部分，默认不加。
- 带 BOM 的 UTF-8 必须用 `utf-8-sig` 读取；用 `utf-8` + 标准库 `csv` 时首字段会保留 `\ufeff`，按列名 `rename`/选列会失败。不要依赖 pandas 或某个工具自动剥 BOM。
- UTF-16 有 BOM 时用 `utf-16` 读取；不要手工去掉前两个字节再按 UTF-8 解码。
- UTF-32 BOM 为 `FF FE 00 00`（LE）或 `00 00 FE FF`（BE）；UTF-32LE 的前两字节像 UTF-16LE，必须先判 UTF-32 再判 UTF-16，否则会按 UTF-16 解出夹着 NUL 的错文。
- BOM 与内容不符（如带 UTF-8 BOM 却不是合法 UTF-8）时直接报错，不回退 GB18030，也不要用 `errors="replace"` 掩盖。
- 没有 BOM 的中文 CSV 常见是 GBK/GB18030。严格试 UTF-8 失败后再试 GB18030，并用前几行内容核对；不要用 `errors="replace"` 静默继续。
- 回退到 GB18030/UTF-16/UTF-32 后记录实际编码并警告一次，建议另存 UTF-8；编码候选不要写成 `utf-8`/`gbk`/`gb2312`：GB2312 是 GBK 的子集，排在 GBK 后不会多救回文件；需要覆盖生僻字和四字节字符时用 GB18030。
- Windows PowerShell 5.1 的 `Export-Csv` 未指定编码时可能写 ASCII，中文变 `?`；7 的 `UTF8` 又不带 BOM。跨版本脚本显式指定编码，细节见 `shell-pitfalls`。

## 长数字与前导零

Excel 的数值精度是 15 位有效数字。18 位订单号、身份证号、银行卡号一旦以数值进入 Excel，尾数会变成 0，且无法从文件恢复。

- CSV 读入时保持字符串；写 XLSX 时用文本单元格和 `@` 格式。
- 不要用 `pandas` 的默认类型推断处理 ID 列；显式 `dtype=str`，并注意 `keep_default_na` 会把某些字符串当缺失值。
- `astype(str)` 不是格式转换：一列里只要出现空值，pandas 可能把整列推成 `float64`，`astype(str)` 后 18 位订单号变成 `1.2345678901234568e+17`；再截前缀或做匹配会直接错。读入时用 `dtype=str`，缺失值单独处理。
- 源 XLSX 已经是数值的，转换只能保留已经丢失的值；交付时明确说明，不要声称“已完整转换”。
- 电话号码、邮编、带前导零的编号同理；需要计算时另存数值列，不要覆盖原始文本列。

## 日期与时间

- Excel 日期是序列值，显示格式决定它看起来像日期还是数字。`openpyxl` 对带日期格式的单元格通常返回 `datetime`；格式为 General 时可能返回数字。
- Excel 的 1900 日期系统包含虚构的 1900-02-29；不要自己写序列转换，交给库处理。
- Excel 不保存时区。跨时区数据要在业务层约定时区，输出 ISO 8601 并带偏移，或明确说明是本地时间。
- 日期和日期时间是两种类型：`2026-12-13` 与 `2026-12-13T00:00:00` 含义不同，按列语义选择，不要一律截断时间。
- CSV 里不要输出 `2026/12/13`、`13/12/2026` 这类依赖 locale 的格式；用 ISO 8601。

## 公式与缓存值

`load_workbook(..., data_only=True)` 返回的是文件里保存的缓存值，不是重新计算的结果。文件如果由程序生成、从未在 Excel/WPS 中打开保存，公式单元格通常没有缓存值，读出来是 `None`。

处理顺序：

- 先以 `data_only=False` 统计公式单元格数量与位置。
- 需要值且缓存缺失时，让源文件在 Excel/WPS 中保存一次，或用 LibreOffice 重算并核对函数兼容性。
- 无法重算时，明确报错或把公式文本单独导出到 `formula` 列，不要用空值冒充结果。
- 写入 XLSX 时，字符串以 `=` 开头会被当成公式；来自 CSV 的备注、URL 参数等必须强制文本类型。
- `openpyxl` 重写工作簿只保留公式文本，不保留缓存结果；保存后 `data_only=True` 读到 `None`。Excel/WPS 打开会重算，脚本和下游导入却会看到空值。需要缓存值时不要整本重写：只改目标单元格的 XML，或改后在 Excel/WPS 中保存一次；`wb.calculation.fullCalcOnLoad = True` 只保证打开时重算，不补缓存。

## 合并单元格

合并区只有左上角单元格保存值，其余位置是空。不同消费端的期望不同：

- 数据表/数据库导入：通常需要向下或向右填充，并在日志里记录填充范围。
- 展示/阅读：保留左上角值，其余留空，并说明合并范围。
- Markdown：无法表达合并；只能填充、拆分或用文字说明。
- 不要把合并产生的空白直接当缺失值做统计，否则非空率会偏低。

## 多 sheet、隐藏行列与筛选

- 默认一个 sheet 一个输出文件；只导活动表是工具行为，不是数据事实，必须在交付说明里写清。
- 隐藏行、隐藏列和自动筛选不会从文件里消失；默认导出全量并报告状态。要“仅可见”时，作为显式选项，并说明筛选条件可能无法从文件可靠还原。
- sheet 可能处于 `hidden` 或 `veryHidden`；`veryHidden` 在普通界面看不到，但仍可能包含数据。遍历 `wb.worksheets` 并输出 `sheet_state`。
- 空 sheet、隐藏 sheet、图表 sheet 要有明确处理：跳过并记录，或输出空文件，不要静默丢失。

## CSV 注入与不可信工作簿

导出给电子表格用户的 CSV，单元格以 `=`、`+`、`-`、`@`、Tab 或 CR 开头时，可能被 Excel/WPS 当公式执行。处理方式：

- 面向电子表格：前置 `'` 或空格，或改用 XLSX 文本单元格；在交付说明里写清做了哪种处理。
- 面向程序/数据库：不要加前缀，否则数据被污染；由消费端负责不把字段当公式。
- CSV 引号不能阻止公式执行；`"=1+1"` 仍然是公式。

不可信文件：

- 不执行宏；`.xlsm` 转 CSV/Markdown 会丢宏，这是格式限制。
- 用 `defusedxml` 降低 XML 炸弹风险（`pip install defusedxml`，openpyxl 检测到后会自动使用）；限制文件大小和解压后大小。
- `load_workbook(..., keep_links=False)` 丢弃外部链接，避免把不可信外部引用带进输出；不要把单元格内容当 HTML 直接渲染。
- sheet 名来自文件，写文件名前做白名单替换，防止路径穿越和非法字符。

## 大文件与平台限制

- XLSX 是 ZIP + XML，不能原地追加行；读取用 `read_only=True`，写入用 `write_only=True`，或者用 LibreOffice/数据库做外部排序与分批。
- Excel 上限约 1,048,576 行 × 16,384 列；单元格文本 32,767 字符。超出时拆分文件或明确失败。
- XML 非法控制字符（如 `\x00`）会让 `openpyxl` 抛 `IllegalCharacterError`；写入前清理并记录替换数量。
- 大 CSV 用流式读写；`pandas` 用 `chunksize`，不要先 `read_csv` 全量再 `to_excel`。
- Windows 上输出文件被 Excel/WPS 打开时会锁定；写临时文件再替换，失败时保留旧文件并提示关闭目标程序。

## 工具边界

- `openpyxl` 只处理 XLSX/XLSM/XLTX/XLTM，不读 `.xls`；`.xls` 先用 LibreOffice 转 XLSX，或只读值用 `xlrd`（2.x 只支持 `.xls`，不支持 `.xlsx`）。
- LibreOffice 的 CSV 导出默认只导当前/第一张表；多 sheet 用逐表处理或宏，并核对过滤器参数，不要假设一次命令能导全部。
- MarkItDown 面向文本分析和索引，输出“通常可读”，不保证高保真；复杂表格、合并单元格、样式和图片可能降级，不要用它做往返转换。
- pandas 方便但不是转换的默认答案：默认类型推断会改坏 ID、日期和空值；纯格式转换优先用显式读写库。
- PowerShell `Import-Csv`/`Export-Csv` 适合小文件；编码、分隔符和空值行为随版本不同，跨平台批处理不要依赖它。

## pandas 读写

pandas 的默认推断和缺失值表示最容易在转换前把值改坏。固定动作：

- ID 列读入时 `dtype=str`；不要先推断再 `astype(str)`。数值型 ID 列中有空值会把整列推成 float，`astype(str)` 得到 `1.234e+17`，再截前缀或匹配会错。
- 文本列需要保留 `NA`/`null` 原文时 `keep_default_na=False`，真正的缺失用 `na_values` 显式列出；否则这些字符串会被当成空值。
- `openpyxl` 能写 `NaN`/`NaT`，但不能写 `pd.NA`（`ValueError: Cannot convert <NA> to Excel`）；写 XLSX 前 `df = df.astype(object).where(df.notna(), None)`。
- pandas 主版本升级可能改变字符串与缺失值行为；项目锁主版本，或全部显式 `dtype`，不要把 `astype(str)` 的结果当契约。
- 工作表左侧有空列、表头从 B 列开始时，`read_excel` 可能补出 `Unnamed: 0` 等列；先核对表头和有效区域，只删除全空且无表头的列，不要盲删所有 `Unnamed`。

## 验收误判

- 文件生成成功不等于内容正确；必须用独立读取路径比较解析值。
- 不要比较字节：CSV 的引号、换行、BOM 和浮点表示都可能变化，但数据没变。
- 不要只比行数：列错位、字段截断、类型变化都可能行数相同。
- 不要用同一个写入库读回来自证；pandas 的 xlsx 引擎默认也是 openpyxl，`openpyxl` 写的文件要用 LibreOffice、Excel/WPS 或直接核对 XML 复核。
- 记录未验证项：公式重算、宏、图表、外部链接、打印样式、合并结构等 CSV 无法承载的内容。
