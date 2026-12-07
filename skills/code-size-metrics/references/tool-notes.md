# 工具参数与差异速查

本文件补充 `SKILL.md` 的工具细节。语言表、默认排除项和注释规则会随版本变化；执行前用 `--help` 与 `--version` 核对。

## 安装与版本

- Windows：`scoop install tokei scc`；`cloc` 按 `scoop search cloc` 或 `choco search cloc` 的可用包安装。
- macOS：`brew install tokei scc cloc`。
- 有 Rust 工具链：`cargo install tokei scc`；`cloc` 另装。
- Debian/Ubuntu：`apt install cloc`；`tokei`、`scc` 用 release 或 `cargo install`。
- 统一核对：`tokei --version`、`scc --version`、`cloc --version`。

下载失败、镜像和代理选路转 `network-access`；不把安装失败当成“仓库没有代码”。

## tokei

常用命令：

```bash
tokei --sort code .
tokei --sort code --output json . > loc-tokei.json
tokei --compact .
tokei --files .
tokei --exclude 'vendor/*' .
tokei --no-ignore .
tokei --hidden .
tokei -t Markdown .
```

行为要点：

- Markdown 的非空行计入 `comments`，`code` 为 0；不要把 `tokei` 的 code 当成“全部文本行”。
- 默认把 HTML、Markdown 等宿主文件中的 CSS、JavaScript、代码块拆成 `children`；`Total` 会包含这些嵌入行，可能大于物理行。
- `-C/--compact` 隐藏 `children`，同时 `Total` 不再计入嵌入代码；需要“物理行”口径时用它，但要知道嵌入代码会从代码行里消失。
- 默认尊重 `.gitignore`；`--no-ignore` 会连忽略文件一起统计，`--hidden` 才统计隐藏文件。
- JSON 顶层是各语言，另有一个 `Total`；解析时用 `Total`，不要把各语言与 `Total` 相加。
- 逐文件明细在 `reports`，通常配合 `--files`；`children` 的值是 `{name, stats}` 列表。
- 不识别生成/压缩文件；需要时先用 `scc --gen/--min` 或项目规则过滤。

## scc

常用命令：

```bash
scc .
scc --format json --sort code -o loc-scc.json .
scc --by-file --format json .
scc --no-cocomo --no-complexity .
scc --gen --min .
scc --no-gen --no-min-gen .
scc --count-ignore .
scc --exclude-dir vendor,dist .
scc --exclude-file package-lock.json .
scc --no-large .
scc --include-symlinks .
scc --no-duplicates .
```

行为要点：

- 默认排除常见锁文件；4.1.0 的默认名单是 `package-lock.json`、`Cargo.lock`、`yarn.lock`、`pubspec.lock`、`Podfile.lock`、`pnpm-lock.yaml`，其他版本以 `--help` 为准。
- 默认有大文件上限（4.1.0 为 1,000,000 字节或 40,000 行）；超过上限的文件会被移除，`--no-large` 可关闭，或调 `--large-byte-count`、`--large-line-count`。
- 默认尊重 `.gitignore`；`--no-gitignore` 关闭，`--count-ignore` 反向包含被忽略文件。
- `--gen` 识别生成文件，`--no-gen` 排除；`--min` 识别压缩文件，`--no-min` 排除；`--min-gen`/`--no-min-gen` 合并两类。
- `--by-file` 才会输出逐文件明细；JSON 是语言数组，`Lines = Code + Comment + Blank`，`Count` 是文件数。
- `--no-complexity` 可显著加速；只要行数时优先加上。
- `--format json2`、`--report` 等输出随版本变化；需要时先看 `--help`。

## cloc

常用命令：

```bash
cloc .
cloc --json --by-file --out=loc-cloc.json .
cloc --diff old/ new/
cloc --exclude-dir=vendor,dist,node_modules .
cloc --exclude-ext=min.js,map .
cloc --exclude-list-file=exclude.txt .
```

行为要点：

- JSON 顶层有 `header`、`SUM` 和各语言；`SUM.blank`、`SUM.comment`、`SUM.code`、`SUM.nFiles` 可直接对账。
- `--diff` 用于比较两个版本的新增、删除、修改；`--by-file` 用于定位大文件。
- `cloc` 的忽略规则、Git 支持和语言表按版本差异较大；不要假定它自动读取 `.gitignore`，用 `--exclude-dir`、`--exclude-list-file` 显式排除并实测。
- 速度通常慢于 `tokei`/`scc`；大仓库先限定子目录或排除 vendor。

## JSON 对账

```bash
# tokei：只取 Total
jq '.Total | {code, comments, blanks}' loc-tokei.json

# scc：数组，按语言汇总
jq 'map({name: .Name, code: .Code, comment: .Comment, blank: .Blank, files: .Count})' loc-scc.json

# cloc：直接取 SUM
jq '.SUM' loc-cloc.json
```

没有 `jq` 时用 Python 标准库 `json` 解析，不手工抄表。

## 最小对照例

fixture 省略空行，便于看清分类差异：

```text
loc-fixture/
  example.py          # """Demo.""" 与 x = 1 两行
  README.md           # # Demo 与 Text. 两行
  package-lock.json   # 三行 JSON
```

| 工具 | 物理行 | 空行 | 注释行 | 代码/内容行 | 文件数 |
|---|---:|---:|---:|---:|---:|
| `tokei` | 7 | 0 | 2 | 5 | 3 |
| `scc` | 4 | 0 | 1 | 3 | 2 |
| `count_loc.py` | 7 | 0 | 1 | 6 | 3 |

差异原因：

- `tokei` 把 Python docstring 当 code，把 Markdown 非空行当 comments，并统计 `package-lock.json`。
- `scc` 把 Python docstring 当 comment，把 Markdown 当 code，默认排除 `package-lock.json`。
- `count_loc.py` 把 docstring 当 comment，把 Markdown 归入文档、锁文件单列；代码/内容行包含文档与锁文件内容。
- 三个结果都符合各自定义；报告必须写明用的是哪一种，不能只报一个“正确行数”。

嵌入语言再补一例：一个含 7 行 PowerShell 代码块的 Markdown 文件，`tokei` 默认会把宿主行与嵌入行分开并让 Total 包含两者；`-C` 后 Total 只保留宿主语言自身的行数，嵌入代码不再计入。需要“物理行”还是“全部代码行”，先选口径再跑。

## 对账检查单

- 是否排除锁文件？看 `--exclude-file` 或自带脚本的分类。
- 是否读取 `.gitignore`？看 `--no-ignore`/`--no-gitignore`/`--count-ignore`。
- Markdown、纯文本算 code、comments 还是文档？
- Python docstring、块注释算 code 还是 comment？
- 是否拆分嵌入语言？Total 是否因此大于物理行？
- 是否跳过生成、压缩、大文件、二进制、非 UTF-8、符号链接？
- 是否包含隐藏文件、未跟踪文件、子模块？
- 工具版本是否一致？报告是否附了原始命令？
