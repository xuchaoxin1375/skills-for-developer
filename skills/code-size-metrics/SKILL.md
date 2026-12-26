---
name: code-size-metrics
description: >
  仓库代码规模统计与报告：先定范围与行口径，再统计物理行、空行、注释行与代码/内容行，
  按源码、文档、配置、数据、锁文件分类，给出语言与目录分布，并用 tokei、scc、cloc
  或自带脚本交叉核对、解释差异。用于“这个仓库有多少行代码”、代码量/LOC 报告、语言占比、
  仓库规模快照，以及多个统计工具结果不一致等请求；也覆盖先探测本机包管理器、代理/镜像
  与下载速度，再在官方 Releases/官网、包管理器和自带脚本之间选择。
  不用 LOC 做质量或健康评分（转 swe-gov）；单文件行数、构建体积、复杂度与覆盖率不在本 skill。
---

# 代码规模统计（Code Size Metrics）

你按“可复现的仓库快照”做统计，不把一个行数当成唯一真值。先定范围和口径，再选工具；结果差异要能解释。

## 适用范围

- 回答“这个仓库有多少行代码”“代码量多大”“源码和文档各多少”。
- 生成 LOC/代码量报告，比较语言占比、目录分布、注释与空行比例。
- 在 `tokei`、`scc`、`cloc` 之间选型，或解释多个工具的结果为什么不一致。
- 为交接、尽调、README、发布说明提供仓库规模快照。

不适用：

- 用行数给代码质量、健康度、个人绩效打分；`swe-gov` 明确反对把 LOC 当健康分数。
- 复杂度、覆盖率、依赖体积、构建产物大小、性能；按对应 skill 处理。
- 单文件行数、格式化、代码评审；单文件/模块规模控制与拆分判断转 `swe-gov`。

## 先定口径

同一仓库可以有多个“正确”的行数。报告必须写明：

| 维度 | 要写清的内容 | 常见选择 |
|---|---|---|
| 范围 | 统计哪些文件 | git 跟踪 + 未忽略新文件；指定子目录；是否含 vendor、生成物、锁文件、子模块 |
| 快照 | 什么时候、哪个版本 | 日期、分支、commit、工作区是否 dirty |
| 行口径 | 一行怎么算 | 物理行；空行；注释行；代码/内容行 = 物理行 - 空行 - 注释行（估算） |
| 分类 | 哪些算“代码” | 源码 / 文档 / 配置 / 数据 / 锁文件 / 其他 |
| 工具 | 谁算的 | 工具名、版本、完整命令、原始输出位置 |

默认建议：

- 源码与文档分开报；Markdown、纯文本不混进“源码行”。
- 锁文件单列；`package-lock.json`、`pnpm-lock.yaml`、`uv.lock` 等不是业务代码。
- 生成物、vendor、构建产物、压缩文件默认排除，并在报告里列出排除规则。
- 注释行是估算值：不同工具对 docstring、块注释、行内注释的处理不同。

## 工具选择

| 场景 | 首选 | 说明 |
|---|---|---|
| 快速语言统计 / 默认 | `tokei` | 快；支持嵌入语言；Markdown 非空行计为 comments、code 为 0；默认尊重 `.gitignore`；会统计锁文件 |
| 复杂度、COCOMO、CI、生成/压缩识别 | `scc` | 复杂度与 JSON/CSV 输出；默认排除常见锁文件；提供 `--gen`、`--min`、`--no-gen`、`--no-min-gen`；大文件有默认上限 |
| 经典口径、diff、逐文件 | `cloc` | 历史久；`--diff` 可比较两个版本；`--by-file`；忽略规则和语言表按版本 `--help` 核对 |
| 无工具，或要按源码/文档/配置/数据/锁分类 | 本 skill 的 `count_loc.py` | 仅标准库；目录聚合；注释为估算；输出 text/markdown/json，JSON 可附逐文件明细；适合仓库快照与机器对账、中文报告 |

项目里已有统计脚本时先复用并核对口径；通用能力回写本 skill，项目脚本只保留项目特有的排除项与分类映射，避免两份完整实现长期漂移。

### 安装与选择

先检查是否已装，不重复安装：

```bash
tokei --version
scc --version
cloc --version
```

先探测，再选择；不按“是否自带”排优先级：

| 探测结果 | 选择 |
|---|---|
| `tokei`/`scc`/`cloc` 已安装且版本可接受 | 直接用，零下载 |
| 包管理器已配置可信代理/镜像，且实际能下载 | 先用它；Windows 上 Scoop/Chocolatey 配好镜像或代理时，不必让 winget 排在前面 |
| 官方预编译资产直连或经代理可达，校验完整 | 用 GitHub Releases、项目官网或官方镜像 |
| 只有源码工具链 | `cargo install tokei` 或 `go install scc` |
| 以上都不可用 | 自带 `count_loc.py`；没有 Python 时用系统行数工具做粗略物理行 |

判断依据是实际可达性与下载速度、版本、校验和、权限和可复现性，不是“官方/自带/第三方”的标签。版本是否可接受看目标语言与输出格式，旧版能覆盖就不必为了最新版重装；优先用户级安装，避免为了统计工具申请管理员权限。先做一次有界下载或安装测试，超时就换通道，不反复重试。不要因为 winget 是系统自带就死等；也不要用未校验的第三方镜像替代官方源。

下表是官方预编译资产清单，是否优先用取决于探测结果，不是固定顺序。

| 工具 | 官方预编译来源 | 校验 | 无资产或平台不匹配 |
|---|---|---|---|
| `scc` | GitHub Releases 的 `scc_<OS>_<arch>.tar.gz/.zip`；官方镜像 `ghcr.io/boyter/scc` | `checksums.txt` | 包管理器、`go install`、自带脚本 |
| `cloc` | GitHub Releases 的 `cloc-<ver>.pl` / Windows `.exe`；官网 SourceForge 仍是 1.64 旧版 | 无官方 checksums | 包管理器、自带脚本 |
| `tokei` | GitHub Releases；旧版有 `tokei-<target>.tar.gz` / `.exe`，v14、v15 未附资产（2026-12-07 核查） | 无统一 checksums | 包管理器、`cargo install tokei`、改用 `scc`/`cloc`、自带脚本 |

`scc` 的下载、校验与安装示例（Linux x86_64；适合 GitHub 直连或已走代理的场景）：

```bash
mkdir -p ~/.local/bin
curl -LO https://github.com/boyter/scc/releases/latest/download/scc_Linux_x86_64.tar.gz
curl -LO https://github.com/boyter/scc/releases/latest/download/checksums.txt
sha256sum -c checksums.txt --ignore-missing
tar -xzf scc_Linux_x86_64.tar.gz
install -m 0755 scc ~/.local/bin/scc
```

如果 GitHub 直连慢，先看已配置镜像的包管理器；不要对同一个 URL 反复重试。

macOS 用 `shasum -a 256` 对照 `checksums.txt`；Windows 用 `Invoke-WebRequest` 下载、`Get-FileHash -Algorithm SHA256` 对照、`Expand-Archive` 解压。`cloc` 的资产名含版本号，从 Releases 页面复制链接；没有校验文件时记录来源、版本与下载日期，不编造哈希。

包管理器按“已配置且能正常下载”选择；Windows 不要求 Scoop，也不默认 winget：

- Windows：先探测 `winget`、`scoop`、`choco`，哪个已配置代理/镜像且能下载就用哪个。`winget install XAMPPRocky.Tokei`、`winget install BenBoyter.scc`、`winget install AlDanial.Cloc`；`scoop install tokei scc cloc`；`choco install tokei scc cloc`。winget 自带但下载慢时，直接换后面两种或官方资产，不反复重试。
- macOS：`brew install tokei scc cloc`；已配置代理/镜像的 brew 通常比直连 GitHub 稳。
- Debian/Ubuntu：`apt install tokei cloc`；`scc` 用 Releases。
- Fedora：`dnf install tokei cloc`；`scc` 用 Releases 或 COPR。
- Arch：`pacman -S tokei cloc`；`scc` 用 AUR 或 Releases。
- Alpine：`apk add tokei cloc`；`scc` 用 Releases。
- FreeBSD：`pkg install tokei scc cloc`。

发行版包名与版本以本机仓库为准；Debian/Ubuntu 的 tokei 源码包名是 `rust-tokei`，二进制包名是 `tokei`。包管理器版本可能落后，报告记录 `--version`。

源码工具链：`cargo install tokei`（Rust）、`go install github.com/boyter/scc/v4@latest`（Go 1.25+）；`cloc` 是 Perl 脚本，通常不需要编译。

零外部工具：有 Python 3.9+ 时用 `python -X utf8 <skill>/scripts/count_loc.py .`；连 Python 也没有时，用 `git ls-files` 配合系统 `wc -l` 或 PowerShell `Measure-Object -Line` 只统计物理行，并在报告标注“未扣空行和注释、可能少算无结尾换行的最后一行”。这只是兜底，不用于正式对账。

## 工作流程

1. **预检范围**
   - 运行 `git status --short` 与 `git rev-parse --show-toplevel`，确认是否包含未提交改动。
   - 记录分支、commit、日期；工作区 dirty 时明确“快照包含未提交改动”。
   - 工作区 dirty 且可能被并行编辑时，先记录候选文件数；运行前后核对文件清单，有变化就复制候选文件到临时快照并整组重跑，不把不同时刻的结果直接对账。
   - 决定排除项：生成物、vendor、构建产物、锁文件、采集或运行期数据。排除规则要能复现。

2. **跑主工具并保存原始结果**
   - bash / zsh：

     ```bash
     tokei --sort code --output json . > loc-tokei.json
     ```

   - PowerShell 5.1：显式写 UTF-8，避免默认 UTF-16 让 JSON 解析失败。

     ```powershell
     tokei --sort code --output json . | Out-File -Encoding utf8 loc-tokei.json
     ```

   - `scc` 自带输出文件参数，两个平台通用：

     ```bash
     scc --format json --sort code -o loc-scc.json .
     ```

   - 需要分类或中文报告时：

     ```bash
     python -X utf8 <skill>/scripts/count_loc.py . --format markdown --top 20 --output loc-report.md
     ```

   - 需要机器对账或逐文件明细时：

     ```bash
     python -X utf8 <skill>/scripts/count_loc.py . --format json --by-file --output loc-count.json
     ```

   - 原始 JSON 放临时目录或被 git 忽略的目录，不提交。
   - 记录 `tokei --version`、`scc --version` 或 `cloc --version`。

3. **交叉核对**
   - 至少两个来源：一个外部工具加自带脚本，或 `tokei` 加 `scc`。
   - 先对总数，再对语言行，再对文件数；不要只对“代码行”一个数。
   - 有 JSON 输出时直接按语言汇总与逐文件明细对账（如 `count_loc.py` 与 `scc --by-file`），避免手工抄表。
   - 差异按下一节逐项归因；无法归因的标为未知，不硬凑。

4. **写报告**
   - 所有数字来自同一次快照；报告生成后不再手改数字。
   - 结构见“报告内容”。

5. **复核**
   - 加法检查：物理行 = 空行 + 注释行 + 代码/内容行。
   - 文件数检查：候选文件 = 纳入统计 + 跳过；跳过原因列出。
   - 重跑主命令，确认可复现；有差异时说明是代码变化还是口径变化。

## 对账：常见差异来源

| 差异源 | 典型表现 | 处理 |
|---|---|---|
| 文档 | `tokei` 把 Markdown 非空行计入 comments（code 为 0）；`scc` 把 Markdown 计入 code | 报告单列“文档”，不把文档行混入源码；需要统一口径时用自带脚本 |
| Python docstring / 块注释 | `tokei` 可能把 docstring 当 code；`scc` 与自带脚本的注释行数可能相差数千 | 固定一种口径；报告注明“注释为估算”，不追求跨工具完全一致 |
| 锁文件 | `scc` 默认排除常见锁文件；`tokei` 默认计入 | 锁文件单列；比较总数前先减去锁文件 |
| 点文件 / 隐藏文件 | `scc` 4.1.0 实测不统计仓库根点文件（如 `.gitignore`、`.editorconfig`）；`count_loc.py` 会计入 | 对账前把点文件单列，或从一侧总数中扣除 |
| 歧义扩展名 | `.ts` 同时可能是 TypeScript 与 Qt 翻译文件，`scc` 按内容识别时可能记到非预期语言 | 用 `--by-file` 逐文件核对扩展名与内容，并合并回真实语言 |
| 空白 / 注释归类 | 不同工具对空白行与整行注释的判定不同，blank/comment/code 分配有差异但物理总行数不变 | 以物理总行数和文件数为对账锚点；报告固定主工具口径，注释注明估算 |
| 嵌入语言 | `tokei` 默认把 HTML/Markdown 中的 CSS/JS/代码块拆成 children，Total 可能大于物理行；`-C/--compact` 隐藏 children，但也不计嵌入代码 | 要物理行用 `-C` 或自带脚本；要全部代码保留默认并说明重复计数 |
| 生成 / 压缩 | `scc` 提供 `--gen`、`--min`、`--no-gen`、`--no-min-gen`；默认是否排除随版本 | 先列出排除规则；不要静默排除 |
| 忽略规则 | `tokei` 与 `scc` 默认尊重 `.gitignore`；`scc` 可用 `--count-ignore` 反向包含；`cloc` 的规则按版本核对 | 明确是 git 清单还是目录遍历；报告写清排除项 |
| 大文件 / 二进制 / 编码 | `scc` 有默认大文件上限；自带脚本跳过二进制与非 UTF-8 | 记录跳过数量与原因；不要把跳过当成 0 行 |
| 版本 | 语言表、注释规则、默认排除项随版本变化 | 记录版本；用同一版本复跑 |

## 报告内容

报告至少包含：

- 元数据：仓库或子目录、分支、commit、日期、工作区是否 dirty、工具与版本、原始命令。
- 结论：物理总行数；源码、文档、配置/数据、锁文件各多少。
- 总览表：文件数、总行数、空行、注释行（估算）、代码/内容行、跳过明细。
- 分类表：源码、文档、配置、数据、锁文件、其他；文件数、总行数、代码/内容行、占比。
- 语言表：语言、类别、文件数、总行数、注释行、代码/内容行。
- 目录表：按代码/内容行排序的 Top N，标明聚合深度。
- 口径与边界：注释估算、嵌入语言、锁文件、生成物、跳过项。
- 复现：完整命令与原始输出位置。

## 自检

- [ ] 范围、快照、工具版本、完整命令都写了？
- [ ] 物理行 = 空行 + 注释行 + 代码/内容行？
- [ ] 源码、文档、配置、数据、锁文件没有混在一起？
- [ ] 锁文件、生成物、vendor 的处理写清了？
- [ ] 至少两个来源交叉核对，差异有解释？
- [ ] 没有把 LOC 当质量分数或跨仓库直接排名？
- [ ] 原始 JSON 没有提交？

## 验证协议

- 先用一个小样本（一个 Python 文件、一个 Markdown、一个锁文件）跑主工具与自带脚本，确认分类和注释口径。
- 大仓库先限制输出条数；原始 JSON 落盘，报告只保留摘要。
- 交付前重跑主命令；数字变化时先看 `git status` 和文件数，不直接改报告。
- 改动配套脚本后运行 `python -X utf8 <skill>/tests/test_count_loc.py -v`；测试只覆盖分类与注释口径，真实仓库仍需交叉核对。

## 参考

- [工具参数与差异速查](references/tool-notes.md)：安装、JSON 结构、常用参数与更多对账案例。
- 配套脚本 `scripts/count_loc.py`：仅标准库，默认以当前目录为根；按源码/文档/配置/数据/锁文件分类，输出 text、markdown 或 json（`--by-file` 附逐文件明细）。
