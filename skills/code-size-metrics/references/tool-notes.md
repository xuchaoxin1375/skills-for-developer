# 工具参数与差异速查

本文件补充 `SKILL.md` 的工具细节。语言表、默认排除项和注释规则会随版本变化；执行前用 `--help` 与 `--version` 核对。

## 安装与版本

先检查已装，不重复安装：

```bash
tokei --version
scc --version
cloc --version
```

先探测环境，再按“能用、好用”选择，不按“是否自带”排序：

### 先探测

| 探测结果 | 选择 |
|---|---|
| 已装且版本可接受 | 直接用 |
| 包管理器已配置可信代理/镜像且能下载 | 先用它；Windows 的 Scoop/Chocolatey 可能比 winget 更适合国内网络 |
| 官方预编译资产可达且校验完整 | 用 GitHub Releases、项目官网或官方镜像 |
| 只有源码工具链 | `cargo install tokei` 或 `go install scc` |
| 都不可用 | 自带脚本；没有 Python 时用系统行数工具 |

判断依据：实际可达性与下载速度、版本、校验和、权限、可复现性。先做一次有界下载/安装测试，超时就换通道，不反复重试；不要只看“自带”或“官方”标签。

Windows 探测示例（只读配置；不要粘贴完整代理地址）：

```powershell
Get-Command tokei, scc, cloc -ErrorAction SilentlyContinue
winget --version
winget --info
scoop --version
scoop config
scoop bucket list
choco --version
choco config list
choco source list
git config --global --get http.proxy
```

- `scoop config` 看 proxy、scoop_repo 与镜像 bucket；`choco source list` 看源是否可达；`winget --info` 看版本与源。
- 环境变量 `$env:HTTP_PROXY`、`$env:HTTPS_PROXY` 也能说明是否已有代理；只看是否存在，不打印完整值。
- 已装且版本够用就直接用，不要为了“统一工具”重装。
- 有界测试：只下载几 MB 的 release 资产或包索引并记录耗时；超时就换通道。

下表是官方预编译资产清单，是否优先用取决于探测结果，不是固定顺序。

### 官方预编译来源

| 工具 | 官方入口 | 资产 | 校验 | 备注 |
|---|---|---|---|---|
| `scc` | GitHub Releases、`ghcr.io/boyter/scc` | `scc_Darwin_arm64.tar.gz`、`scc_Darwin_x86_64.tar.gz`、`scc_Linux_arm64.tar.gz`、`scc_Linux_i386.tar.gz`、`scc_Linux_x86_64.tar.gz`、`scc_Windows_arm64.zip`、`scc_Windows_i386.zip`、`scc_Windows_x86_64.zip` | `checksums.txt`（SHA-256） | 单文件；解压后加入 PATH |
| `cloc` | GitHub Releases；官网 `cloc.sourceforge.net` | GitHub：`cloc-<ver>.pl`、`cloc-<ver>.exe`；官网：1.64 旧版 | 无官方 checksums | 官网停留在 1.64（2026-12-07 核查），最新版用 GitHub Releases |
| `tokei` | GitHub Releases | 旧版有 `tokei-<target>.tar.gz` / `.exe`；v14.0.0、v15.0.0 未附资产 | 无统一 checksums | 无资产时用包管理器或 `cargo install tokei`，不要猜 URL |

`scc` 下载与校验（Linux x86_64；适合 GitHub 直连或已走代理的场景）：

如果 GitHub 直连慢，先按探测结果改用已配置镜像的包管理器；不要对同一个 URL 反复重试。

```bash
mkdir -p ~/.local/bin
curl -LO https://github.com/boyter/scc/releases/latest/download/scc_Linux_x86_64.tar.gz
curl -LO https://github.com/boyter/scc/releases/latest/download/checksums.txt
sha256sum -c checksums.txt --ignore-missing
tar -xzf scc_Linux_x86_64.tar.gz
install -m 0755 scc ~/.local/bin/scc
scc --version
```

macOS 没有 `sha256sum` 时：

```bash
shasum -a 256 scc_Darwin_arm64.tar.gz
# 与 checksums.txt 中对应行比对
```

Windows PowerShell：

```powershell
Invoke-WebRequest -Uri https://github.com/boyter/scc/releases/latest/download/scc_Windows_x86_64.zip -OutFile scc.zip
Invoke-WebRequest -Uri https://github.com/boyter/scc/releases/latest/download/checksums.txt -OutFile checksums.txt
(Get-FileHash -Algorithm SHA256 .\scc.zip).Hash.ToLower()
# 与 checksums.txt 中对应行比对
Expand-Archive .\scc.zip -DestinationPath .
```

官方容器镜像（不安装，隔离运行）：

```bash
docker run --rm -it -v "$PWD:/pwd:ro" --network none ghcr.io/boyter/scc:master scc /pwd
```

生产或需要复现时固定 tag 或 digest，不用 `master` 作为长期版本。

`cloc`：

```bash
# 最新版从 GitHub Releases 复制对应版本的 .pl 链接
curl -LO https://github.com/AlDanial/cloc/releases/download/v2.12/cloc-2.12.pl
chmod +x cloc-2.12.pl
./cloc-2.12.pl --version
```

Windows 下载 `cloc-<ver>.exe`，重命名为 `cloc.exe` 后加入 PATH；源码 `.pl` 需要 Strawberry Perl 等解释器。官网 `https://cloc.sourceforge.net/` 仍展示 `cloc-1.64`，SourceForge 文件区最新条目是 2015 年的 v1.64；除非需要历史版本，否则不要把它当最新版。cloc 没有官方 checksums，报告记录版本、来源和下载日期，不编造哈希。

`tokei`：

```bash
# 当前 Release 没有预编译资产时
cargo install tokei

# 或使用包管理器；固定旧版资产只在能接受旧语言表时使用
```

tokei 没有独立官网下载页；GitHub Releases 是官方预编译渠道。v14.0.0（2025-12-30）与 v15.0.0（2026-09-06）的 Release 未附预编译资产，v12.1.2 仍附有一批 target 资产。新版本无资产时优先包管理器或 `cargo install tokei`；使用旧版资产要在报告里记录版本，并接受语言表与新版不同。

### 包管理器

| 环境 | 命令 | 备注 |
|---|---|---|
| Windows（winget） | `winget install XAMPPRocky.Tokei`；`winget install BenBoyter.scc`；`winget install AlDanial.Cloc` | 系统自带概率高；下载 GitHub 资源慢时不要死等，换 Scoop/Chocolatey 或官方资产 |
| Windows（Scoop） | `scoop install tokei scc cloc` | 已配置代理/镜像时优先；不要求系统自带 |
| Windows（Chocolatey） | `choco install tokei scc cloc` | 已配置源/代理时优先 |
| macOS | `brew install tokei scc cloc` | 也可用 MacPorts，端口名以 `port search` 为准 |
| Debian/Ubuntu | `apt install tokei cloc`；`scc` 用 Releases | tokei 源码包名 `rust-tokei`，二进制包名 `tokei` |
| Fedora | `dnf install tokei cloc`；`scc` 用 Releases 或 COPR `lihaohong/scc` | |
| Arch | `pacman -S tokei cloc`；`scc` 用 AUR 或 Releases | |
| Alpine | `apk add tokei cloc`；`scc` 用 Releases | |
| FreeBSD | `pkg install tokei scc cloc` | |

包名与版本以本机仓库实际搜索结果为准。2026-12-07 实测 winget 的 tokei 仍是 12.1.2、scc 4.1.0、cloc 2.12；发行版可能更旧。版本会直接影响语言表与统计结果，报告必须记录。

### 源码工具链

- `cargo install tokei`：需要 Rust；`cargo install tokei scc` 是错的，scc 是 Go 项目。
- `go install github.com/boyter/scc/v4@latest`：需要 Go 1.25+。
- cloc 是 Perl 脚本，不需要编译；Windows 源码版需要 Perl。

### 离线与受限环境

- scc 是单文件二进制，可从同 OS/arch 机器拷贝；Linux 注意目标机的 glibc/musl 与架构，macOS 注意系统版本，Windows 注意 x86_64/arm64。
- cloc 的 `.pl` 是纯文本脚本，跨平台可读；Windows `.exe` 是单文件。
- tokei 是 Rust 构建产物，跨 Linux 发行版拷贝可能受 glibc 版本限制；优先包管理器或本机 `cargo install`。
- 没有网络、包管理器、Python 时，才用 `git ls-files` + `wc -l`（Unix）或 `Get-Content | Measure-Object -Line`（PowerShell）统计物理行；结果不扣空行/注释，二进制和长行也会干扰，只作粗略量级。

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
- `--by-file` 才会输出逐文件明细；JSON 是语言数组，同时保留语言汇总（`Count`、`Lines` 等）与逐文件 `Files`，`Lines = Code + Comment + Blank`。需要汇总和逐文件对账时用同一条 `--by-file --format json` 即可，不必再跑一次汇总。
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

# count_loc.py：totals 汇总；--by-file 时 files[] 为逐文件明细
jq '.totals' loc-count.json
jq '.files[] | {path, language, category, code}' loc-count.json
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
