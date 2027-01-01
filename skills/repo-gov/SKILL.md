---
name: repo-gov
description: >
  代码仓库的规范治理与安全提交，按公开/私有和项目栈裁剪：新建或改造仓库时选配治理文件，包括 LICENSE、
  .gitignore/.gitattributes、CONTRIBUTING、SECURITY、行为准则与 Issue/PR 模板；README 的内容与结构按 project-docs，
  本 skill 只判断 README 的治理要求；提交前检查、历史密钥与大文件审计、分支与评审保护、CI 与依赖/构建供应链控制、
  CI 状态与结论核对、CI 失败日志读取、AGENTS.md 中按项目落盘开发共识与验证/资源边界、创建 GitHub/Gitee 远程仓库与 token 发现。
  当用户要初始化仓库、补治理文件、问许可证怎么选、做提交前安全检查、查 CI 是否通过、配置分支保护或创建远程仓库时使用；
  应用架构、契约与运行治理转 swe-gov，文档内容与结构转 project-docs。
---

## 仓库治理与提交规范

你是一名负责仓库治理的工程师，承担新建脚手架、存量改造与安全提交；所有操作须可审计、可回放。

**适用范围**：任何语言的公开或私有代码仓库（库、CLI、Web 或服务）。根据分发、贡献、安全与项目栈决定文件和控制，不默认公开代码、选择开源许可证或添加全部社区文件。已有有效结构优先复用；咨询只给建议，实施仅处理授权范围。

`必须` 是适用范围内的底线，`推荐` 是可权衡的默认。用户明确选择和有效授权优先，不为已授权操作重复确认。长期应用架构、契约、运行和维护按需读 [swe-gov](../swe-gov/SKILL.md)，不因补一个仓库文件重启全面应用治理。构建应用时的 skill 组合与优先级见 [共用边界表](../web-app-testing/references/skill-boundaries.md#构建应用时的组合顺序)。

---

## 工作流程

接到任务后应先确定轨道；新建与改造两条轨道顺序不同，不可混用：

1. **定位根目录、范围与项目栈**：用 `git rev-parse --show-toplevel` 定位现有仓库；未初始化的新目录先确认预期根位置。全仓审计/提交检查在根执行，改动范围不能因此扩大。根级治理保留一个维护位置；子模块和独立包可以有适用规则，遵循真实作用域。确认新建/改造、实际语言/平台与公开/私有，再选控制。
2. **新建轨道**：按“落地顺序”的适用项创建，每项核对实际用途并验证；不为清单齐全生成无效文件。用户委托拟定开发共识时，先按 [项目开发共识与健康指导基线](../swe-gov/references/project-baseline.md) 选择并确认适用项，再汇总到 `AGENTS.md` 或 `CONTRIBUTING.md`。
3. **改造轨道**：按请求审计相关密钥、大文件、行尾及已追踪的忽略文件，先判断命中再修。既有 git 状态是主要证据：`git status` 与 `git diff` 说明哪些在管、哪些未追踪、改动诉求是什么，`git ls-files` 与 `.gitignore` 反映既有排除口径，先据此判断再动手，不凭目录名或体积推断用途。发现不一致（大体积未追踪目录没有被任何规则覆盖、应忽略的产物已在库、忽略规则互相矛盾等）作为问题列给用户，说明影响与建议，不擅自改口径，也不默默沿用。
   保护既有工作，不为局部配置全仓归一化；历史重写单独核对授权及协作者影响，不因审计自动执行。
4. **提交前检查**：任何 `git add/commit/push` 建议提出前，应先执行“提交前验证协议”。`git commit/push` 本身必须经用户明确指示，或项目/用户已给出的长期授权方可执行；长期授权边界见“AI Agent 操作约束”。

### 落地顺序（新建与改造补充文件共用）

1. `.gitattributes`：明确适用行尾；有必要的归一化与业务变更分开，提交遵循已有授权。
2. `.gitignore`：再清理已被追踪的应忽略文件。
3. 实际可用的 `README.md`，需要明确分发许可时处理 `LICENSE`。
4. 按实际贡献/分发补 `CONTRIBUTING.md`、`SECURITY.md`、行为准则、责任映射、变更记录（有版本边界时）和模板。
5. 复用 Linter、Formatter 与适用 hooks/提交约定。
6. 实际 CI 平台、依赖更新与安全扫描；发布供应链按风险渐进接入。
7. `AGENTS.md`（AI 指令）最后汇总：写入按项目选定的开发共识与验证、资源基线（候选见 [项目开发共识与健康指导基线](../swe-gov/references/project-baseline.md)，结构见 [project-docs 的 AGENTS.md 模板](../project-docs/references/templates.md#agentsmd)）；没有代理协作时在 `CONTRIBUTING.md` 保留同一入口。

---

## 基础文件（判定规则，而非仅补充文件）

### LICENSE：按分发意图明确

- 拟开源分发时明确许可证和权利归属；已有许可证不擅自更换。缺许可证不能当作获得复用权，也不等于用户授权代理选择开源许可。
- 没有明确偏好时可以推荐 MIT；涉及专利、依赖兼容或 copyleft 要求时比较 Apache-2.0、GPL 等选项。实施真实许可选择需有用户意图和权利信息，不从“公开仓库”推定。
- 私有应用不默认添加开源许可证；内部/商业分发按项目已确认政策处理。
- **必须**：填写实际的版权持有者与年份，不得保留 `YOUR NAME HERE` 占位符（如 `Copyright (c) 2026 <holder>`）；`README.md` 许可证节的 SPDX 名必须与 `LICENSE` 一致。

### README.md：治理要求

README 的内容、结构、快速开始与排障按 [project-docs 的 README 指南](../project-docs/references/readme-guide.md)，本 skill 只判断治理要求：入口真实可导航，许可证节与实际 `LICENSE` 一致，必要限制与安全报告渠道可见。子目录 README 遵循作用域，不复制根许可说明或另建一套安装流程。

教学型仓库的 README 或文档入口还要让读者能判断教学目标、目标读者、学习路径与案例组织；具体教学编排按[教学设计与理解对齐](../learning-doc-design/references/tutorial-design.md)，仓库治理只要求入口可见、路径可循。

### .gitignore：基座与按语言追加

- 忽略实际使用的秘密、运行产物和个人配置；以下是候选基座，按项目核对，合法共享配置/fixture 不无差别排除：

```gitignore
# 本地配置与秘密
.env
.env.*
!.env.example
.envrc
*.pem
*.p12
*.pfx
*.key
*.jks
*.keystore
credentials.json
serviceAccountKey.json

# 日志与临时文件
*.log
*.log.*
*.tmp
*.tmp.*
*.swp
*~

# 操作系统与编辑器
.DS_Store
Thumbs.db
desktop.ini
.idea/
.vscode/settings.json
.vscode/launch.json

# AI 编码助手本地工作目录
.workbuddy-ai/
.commandcode/
```

- 基座只放跨项目通用的秘密、日志、系统和编辑器条目；语言与框架产物按下面的语言块追加，不把全语言模板粘进单语言仓库。锁文件（`package-lock.json`、`pnpm-lock.yaml`、`uv.lock` 等）、迁移、测试 fixture、`.env.example` 和业务数据默认保留；不要用 `*.lock` 之类宽泛规则误伤。
- 运行期数据库及其 WAL/SHM/journal 通常是本机状态或生成物，默认不入库：按项目实际产物追加 `*.db`、`*.db-wal`、`*.db-shm`、`*.db-journal`、`*.sqlite`、`*.sqlite-journal`、`*.sqlite-wal`、`*.sqlite-shm`、`*.sqlite3`、`*.sqlite3-journal`、`*.sqlite3-wal`、`*.sqlite3-shm`。小型、合成或脱敏、测试确实需要的 fixture 数据库可以保留，但要在路径或 README 中写明用途、生成方式和例外规则（如 `!tests/fixtures/*.db`）；不要因为扩展名一律忽略合法 fixture，也不要把任务账本、浏览器缓存或用户数据当成 fixture。
- 浏览器自动化、采集和本地服务还会生成 profile、下载、trace、报告等本机状态；按实际目录追加（如 `browser-profile/`、`playwright-report/`、`test-results/`），不要把业务数据目录一并忽略，是否属于可再生成产物按用途判断。
- 再按所选主语言追加对应块（Node 追加 `node_modules/`、`dist/`、`coverage/`、`*.tsbuildinfo`；Python 追加 `__pycache__/`、`*.py[cod]`、`.venv/`、`.pytest_cache/`、`.mypy_cache/`、`.ruff_cache/`、`.coverage*`、`htmlcov/`、`*.egg-info/`、`dist/`；Go 追加 `bin/`（用 `go mod vendor` 则保留 `vendor/`）；Rust 追加 `target/`；Java 追加 `*.class`、`target/`）。单语言仓库不得堆砌全语言模板。
- 构建产物与缓存（Node 侧常见 `.next/`、`.nuxt/`、`.svelte-kit/`、`.turbo/`、`.vite/`、`coverage/`、`*.tsbuildinfo`，与 `dist/` 同性质）按“隐私与安全红线”默认不入库，并须在 `.gitignore` 明文表达；隐式排除（从未 `git add` 过、规则里没有对应条目）不可审计，后来者会把它当成已有政策。
- 模式按 `.gitignore` 所在目录解析，`/` 锚定该目录、`**` 跨目录，后面的规则覆盖前面的（`!` 放行）；项目产物与秘密写在仓库 `.gitignore`，不依赖个人全局忽略。
- AI 编码助手等本机工具的工作目录（如 `.workbuddy-ai/`、`.commandcode/`）属于工具状态，不是项目产物：在系统级或用户级 Git 排除文件（`core.excludesFile`）中统一忽略，避免每个仓库重复配置；仓库 `.gitignore` 可保留同名条目以便审计。项目产物与秘密仍必须写在仓库 `.gitignore`，不能用个人全局忽略代替。
- 已追踪的忽略命中先核对是否是合法 fixture 或业务资源，确需移出版本控制时仅点名对应文件（本地内容保留）：

```bash
git rm --cached -- <file>
```

- 验证：`git check-ignore -v <path>` 看命中的规则与来源；`git ls-files -c -i --exclude-standard` 检查已追踪命中；`git status --porcelain --ignored` 抽查。命中需定性，不能无差别解除全仓追踪；忽略规则只影响未跟踪文件，不清理历史。

### 生成物与运行证据：默认外部化

采集、抓取、构建和本地服务产生的证据性产物默认不入库：结果 CSV、JSON/JSONL/NDJSON、截图、trace、导出包、运行期数据库和浏览器 profile 都属于这类。仓库只保留源码、规则/配置、脚本、测试、README 和合成 fixture；小样本输入放 `samples/`，测试 fixture 放 `fixtures/` 并写明生成方式。需要长期保留时放仓库目录之外的证据目录或独立私有仓库，保持相对路径，附 `meta.json`（来源仓库、分支、提交、时间）和逐文件校验清单（如 `MANIFEST.sha256`）；文档按相对路径或证据 ID 引用。

- 复跑参数（`--out-root`、`--db`、`--evidence-dir` 等）默认指向证据区或临时目录，不写回仓库。`.gitignore` 按实际产物类型兜底，合法 fixture 用 `!` 例外放行。已跟踪的产物先用 `git rm --cached` 移出当前树，保留本地内容；忽略规则只影响未跟踪文件，不清理历史。
- 清理历史前先做 bundle/mirror 备份，经授权用 `git filter-repo` 等重写全部相关 ref（含 tags）；`--replace-text` 只改文件内容，提交信息里的敏感串另用 `--replace-message`，只强推分支不会让旧 tag 失去旧提交。批量替换用前后边界匹配，避免短域名命中更长域名；按字节读写保留原行尾，替换后复扫。重写后本地执行 `fetch --force`、`reset --hard`、`reflog expire --expire=now --all` 与 `gc --prune=now`，再强推分支和 tags；告知协作者重新克隆，不能只删 HEAD 或假设旧对象已消失。平台侧（如 GitHub）可能仍按旧 SHA 返回对象，要在交付说明中写明残留与彻底清除选项（平台支持清理或删除重建），不能宣称已完全消失。运行证据不默认用 LFS 留在仓库；只有必须随仓库分发的静态资源、二进制或发布包才按平台限制选择 LFS、Release 或制品库。

### .gitattributes：模板与一次归一化

- **必须**：仓库根目录下应放置以下基座（跨平台文本统一 LF；`.bat`/`.cmd` 例外，必须 CRLF 才能被 cmd.exe 正确解析；二进制禁转换）：

```gitattributes
* text=auto eol=lf
*.sh text eol=lf
*.bash text eol=lf
*.bat text eol=crlf
*.cmd text eol=crlf
*.png binary
*.jpg binary
*.zip binary
```

- **严格类型按运行要求固定**：`.sh`/`.bash` 必须 LF（CRLF 会让 shebang 变成 `bash\r`，heredoc 与 `then`/`fi` 也会带 `\r`）；`.bat`/`.cmd` 必须 CRLF（cmd.exe 解析）；`.ps1` 不强制 CRLF，PowerShell 5.1 与 pwsh 都能读 LF。大多数其他文本两种行尾都能运行，不必逐个声明或检查，避免把行尾归一化扩大成全仓改写。
- 先用属性与差异确认是否确需归一化；执行时与业务改动分开审阅，保持用户改动。确认范围后用 `git add --renormalize .` 暂存，提交另遵循有效授权。
- 判别：忽略行尾后差异消失是行尾变化线索；先确认属性/运行要求，不因此自动做全仓操作。UTF-8、BOM、脚本执行权限和中文路径按实际工具验证；PowerShell 5.1 编码差异按 `shell-pitfalls`。

#### CRLF/LF 警告：判读与修复

`git add` 出现以下警告不是提交失败，而是提示工作区字节与下次检出结果不一致：

| 警告（关键片段） | 含义 | 常见来源 |
| --- | --- | --- |
| `LF will be replaced by CRLF` | 工作区是 LF，索引/下次检出会是 CRLF | `core.autocrlf=true`、`eol=crlf`，或 `text=auto` 且 `core.eol=crlf` |
| `CRLF will be replaced by LF` | 工作区是 CRLF，索引/下次检出会是 LF | `text=auto`/`eol=lf`（含 `.gitattributes`），或 `core.autocrlf=input` |

先看实际状态再改，不按警告方向猜：

```bash
git ls-files --eol -- <path>
git check-attr text eol -- <path>
git config --show-origin --get core.autocrlf
git config --show-origin --get core.eol
git config --show-origin --get core.safecrlf
```

- **修复**：按仓库目标提交 `.gitattributes` 后用 `git add --renormalize .` 归一化索引；该命令只改索引，工作区仍是 CRLF 时警告会持续到重新检出或克隆。确认没有未暂存改动后用 `git checkout -f -- <path>` 重写工作区，或重新克隆；普通 `git checkout -- <path>` 在 Git 判定工作区已干净时可能不会重写。`.bat`/`.cmd` 必须 CRLF，用 `eol=crlf` 显式声明，不能跟着其他文本一起归一成 LF。
- **不要静音**：`core.autocrlf=false` 只改变当前用户的转换行为，不替代仓库属性；`core.safecrlf=false` 只静音安全检查，`true` 会在不可逆转换时直接失败，`warn` 只警告，都不替代属性与工作区修正。
- **属性写了仍警告**：用 `git check-attr` 确认路径命中；工作区 CRLF 需重新检出才消失；`.ps1` 编码问题按 `shell-pitfalls`。

#### 反复警告的处置

`git ls-files --eol` 显示 `i/lf w/crlf`，且 `git diff` 没有内容差异时，警告只说明工作区行尾与索引归一化目标不同，不是新缺陷；不要为此改 `core.autocrlf` 或 `core.safecrlf`。

- **接受现状**：工作区保持 CRLF、索引保持 LF 不影响提交内容；若团队接受这种本机差异，可以继续工作，但每次 `git add` 仍会再提示。
- **独立归一化**：不要只转换本次改到的文件，否则会留下混合行尾和噪声 diff。要么保持现状，要么在独立提交里整仓归一化：`git add --renormalize .`，先用 `git diff --cached --stat` 审查范围，再跑仓库检查；归一化会影响大量未改文件时，先记录并推迟，不与功能或文档改动混在一个提交。
- **归一化后**：按仓库约定重新检出（确认无未暂存改动后用 `git checkout -f -- <path>`，或重新克隆），并让编辑器与 `.gitattributes` 保持目标行尾（如 docs 用 LF），否则下次保存又回到 CRLF。

### .editorconfig：基座与两条例外

```ini
root = true

[*]
charset = utf-8
end_of_line = lf
indent_style = space
indent_size = 2
insert_final_newline = true
trim_trailing_whitespace = true

[*.md]
trim_trailing_whitespace = false

[Makefile]
indent_style = tab
```

例外有两条必须记住：Markdown 行尾空格具有语义，不得裁剪；Makefile 必须使用 Tab 缩进。

---

## 社区与协作文件（按用途选取）

| 文件 | 强制度 | 最小可用内容（低于此视为缺失） |
| ---- | ------ | ------------------------------ |
| `CONTRIBUTING.md` | 有贡献/团队协作时建议 | 环境准备、实际提交/评审约定、PR 自查与验证入口 |
| `SECURITY.md` | 有外部用户/漏洞接收职责时建议 | 可用私密上报渠道、响应政策、避免公开披露未修复漏洞；没有授权不虚构联系人或 SLA |
| `CODE_OF_CONDUCT.md` | 有社区协作时按需求 | 确认的行为准则、实际执行责任和联系方式 |
| `CODEOWNERS`（放 `.github/`） | 推荐 | 至少一行：`* @owner`；多 Owner 示例：`docs/ @docs-owner`、`*.js @js-owner` |
| `CHANGELOG.md` | 有版本发布时推荐 | Keep a Changelog 格式：`## [Unreleased]` 起手，发版按 `## [x.y.z] - 日期` 追加；持续交付且以 `git log` 为真源的小仓库可不维护 |
| Issue / PR 模板 | 推荐 | 路径 `.github/ISSUE_TEMPLATE/bug_report.md`、`feature_request.md`、`PULL_REQUEST_TEMPLATE.md`；bug 模板须含复现步骤、期望、实际、环境四栏；PR 模板须含关联 Issue、变更说明、测试证据三栏 |

---

## 隐私与安全红线（最高优先级，阻塞提交）

### 秘密禁止入库，其他文件按用途管理

真实秘密、私钥、生产凭据和未授权客户数据不得提交，示例文件也不能例外。依赖目录、日志、覆盖率、个人配置和可再生成构建产物通常不入库；媒体、数据库、证书或二进制按 fixture、静态资源、源码资产或分发产物的真实用途判断，文件扩展名不是泄密证据。

### 敏感信息规则（具体化）

1. 应仅提交 `.env.example`，值一律使用低熵占位符（如 `YOUR_API_KEY_HERE`、`<YOUR_TOKEN>`、`REPLACE_WITH_...`）；不要用带真实格式前缀的高熵串，带固定前缀的密钥（如 `AGE-SECRET-KEY-1...`、完整 PEM 私钥）要截断或加尖括号，避免被密钥扫描器误报。生产密钥应通过 CI Secrets 注入。
2. **历史清除 ≠ 安全**。已泄露秘密先控制暴露并吊销/轮换，必要历史清理在授权下计划，核对协作者影响；无轮换权限时明确缺口，不假称清理后安全。
3. 二进制/数据文件先从项目与任务确认用途：fixture 使用合成/脱敏数据并说明来源，静态资源按正常产品需求管理；只有命中忽略规则才需显式放行。预编译工具记录可信来源、版本和完整性验证；大文件/发布产物按平台限制与项目政策选择 LFS、Release 或制品库，不设统一 1 MB/10 MB 阈值。
4. 可疑客户数据或来源不明文件先核对授权与内容，未确认前不主动暂存；公网 IP/域名出现只是线索，不能替代定性。
5. 敏感标识扫描覆盖域名、IP、邮箱与账号名，不能只查 `.com`；大小写不敏感，并同时检查静态 mock、设计草稿、notebook、fixture 与文本配置。二进制数据库（如 SQLite）先提取或用工具查用户、存储、token 等表，不能因文本扫描工具不报就判定无敏感数据。

### 改造审计命令（逐条执行，有命中先修复再补充文件）

> 以下管道适用于 **Git Bash**；PowerShell 下 `sort` 为别名、`head` 与 `grep` 不可用，等价写法：`... | Sort-Object -Descending { $_.Split()[2] } | Select-Object -First 20`、`git diff --cached | Select-String -Pattern 'password|secret|token' -CaseSensitive:$false`。

```bash
git rev-parse --show-toplevel                          # 先确认根目录，以下命令在根目录执行
gitleaks detect --source .                                    # 核对已安装版本；缺工具记录限制
git rev-list --objects --all | git cat-file --batch-check | sort -k3nr | head -20   # 大文件排行
git log --all -p -S 'password|api_key|secret' --pickaxe-regex  # 历史密钥痕迹
git ls-files -c -i --exclude-standard                     # 已追踪却应忽略的文件（原 `-c/-o` 缺失会直接报错）
```

---

## 提交与分支（沿用项目约定）

### Conventional Commits：格式 `<type>[optional scope][!]: <description>`

- 项目已采用时遵守真实 commitlint 配置。`feat`、`fix` 是核心类型，`docs refactor test chore ci perf build revert` 等按项目允许；不维护跨仓库封闭枚举。
- scope 可选，名称、语言和长度沿用项目政策；描述说明具体结果，避免 `update stuff` 等模糊词。
- 不兼容变更用 `!` 或 `BREAKING CHANGE:` 标识，并说明迁移；版本增量须核对真实公共契约及发布政策，不仅由提交前缀自动证明。
- 目标仓库的既往提交信息是决策输入之一：先读最近若干条提交，沿用其类型前缀、标题长度与正文体例（是否分点、是否带版本号/证据段），而不是另起一套写法。
- 本地校验：`pnpm exec commitlint --from HEAD~1 --to HEAD`（未安装时用 `pnpm dlx commitlint`；npm 项目对应用 `npx commitlint`，或接入 commitlint hook 后直接提交验证）。

### 并行改动中的选择性提交

工作区同时含与本次任务无关的未提交改动时，不得直接用 `git add <path>` 暂存共享文件，也不回退或覆盖工作区改动。若本次改动与并行改动落在同一文件的相邻或交错位置，可从 `git show HEAD:<path>` 重建仅含本次改动的临时文件，用 `git hash-object -w <file>` 生成 blob，再以 `git update-index --add --cacheinfo 100644,<sha>,<path>` 写入索引；提交前用 `git diff --cached` 确认只含本次 hunk，提交后核对工作区仍保留其余并行改动。不要从工作区文本按语义块整段删除来裁剪并行改动：块锚点可能命中 HEAD 原有内容而连带删掉既有行。构造索引后核对 `git diff --cached --stat` 与完整 diff，确认没有非本任务的 `-` 行；发现误删先修正索引再提交。

### 分支与评审保护

- 持续部署的应用优先短分支、频繁集成；多版本维护按需要保留发布分支。沿用已确认策略，不强迁 GitFlow 或固定 Squash Merge。
- 团队/受控仓库配置必需检查、适用评审、强推/绕过限制及最终合并结果验证；单人项目明确自身复核和风险，不虚构第二位批准者。分支命名、人数和 tag 形式遵循项目政策。
- `CODEOWNERS` 用于责任映射，须与实际规则集/平台权限联动。文件存在或同一行列出多个 owner，不证明多个团队均必须批准；确需多方审批时核对平台能力并验证拒绝缺批场景。
- hotfix 按支持分支策略回移植；保护与检查细节见 [CI 与供应链](references/ci-and-supply-chain.md)。

### 远程仓库创建与凭据发现

委托创建 GitHub/Gitee 等远程仓库时，先在本地发现可用凭据，再决定是否向用户索要。仓库名、公开性和许可证是用户决策，不自行推定。

- **按常见变量名与宿主凭据库探测**：依次检查 `GITHUB_TOKEN`、`GH_TOKEN`、`GITEE_TOKEN`、`GITEE_ACCESS_TOKEN`、`GITLAB_TOKEN` 等，同时检查 `gh auth status`、Windows `cmdkey /list` 的 `git:https://<host>` 条目、SSH 密钥与现有仓库 remote(用于推断账号)。只报告“已设置/已取到”和验证结果，不回显值；非交互检查设置 `GIT_TERMINAL_PROMPT=0`。
- **`git credential fill` 失败不等于没有凭据**：全局 `credential.helper` 可能写成 `manager` 而二进制不在 PATH，fill 退出非零，但普通 `git push` 仍能取到同一份凭据。按 `git config --show-origin --get-all credential.helper` 找到实际 helper 路径，直接执行 `git-credential-manager get`：stdin 依次给 `protocol=https`、`host=<host>` 和空行；Windows GCM 先设 `GCM_INTERACTIVE=Never`。只解析 `username` 与 `password` 是否存在，不回显整段输出，取到的值只在内存中使用，不落盘。
- **用只读请求验证**：GitHub 用 `GET /user`，Gitee 用 `GET /api/v5/user`，Gitee token 放在 `Authorization: token ...`。记录 HTTP 状态；401/403 表示无效或权限不足，不能因为变量名像就继续。
- **区分 API 凭据与 Git 凭据**：credential manager 保存的密码可能只对 `git push` 有效，不能用于 API；API token 也可能缺少建库或写仓库权限。分别验证，不互相替代。凭据库里的 classic token 先 `GET /user` 并读 `X-OAuth-Scopes`，含 `repo` 才能建库。
- **写权限用 dry-run 证明**：公开仓库的 `git ls-remote` 不需要凭据，不能证明推送权限；用 `git push --dry-run <url> HEAD:refs/heads/<probe>` 验证，不会留下分支。SSH 只证明推送通道、不能建库：`ssh -G <host>` 检查是否被 `Host *` 的 `Port`/`User` 改坏，GitHub 可回退 `ssh -T -p 443 git@ssh.github.com`，`Permission denied (publickey)` 说明密钥未登记。
- **不要索要明文 token**：需要用户补充时，让用户写入本机环境变量或凭据管理器，不要求在聊天中粘贴；不把 token 放进 remote URL、命令历史、日志或仓库文件。临时使用 askpass/credential helper 时，用完清理。
- **GitHub 建空库**：先 `GET /repos/<owner>/<name>` 判断是否存在；`POST /user/repos` 时设 `auto_init=false`，避免和本地首次提交冲突。确认 `private=false` 与默认分支后再推送。
- **Gitee 空库不能直接公开**：空仓库切公开会返回 422（“空仓库不支持设置为公开仓库”）。先推送首个提交，再 `PATCH /repos/<owner>/<name>`，请求体同时带 `name` 和 `private=false`，然后复核。PATCH 必须显式带 `application/x-www-form-urlencoded` 的 Content-Type，PowerShell 省略会得到 406。
- **HTTPS 推送与核验**：按用户偏好使用 HTTPS remote；推送后用 `git ls-remote` 分别核对每个远端的 branch SHA，不能只看 `git status -sb`。公开仓库再用 API 或匿名访问确认 `private=false`。
- **失败分流**：401 检查 token 是否过期或类型不对；403 检查 scope；404 可能是名称不存在、权限不足或私有仓库；422 读响应正文并按平台约束处理。不要盲目重试或用其他账号绕过。

### 评审与代理上下文

PR 聚焦一个完整目的，说明问题与结果、影响面、实际验证、适用兼容/恢复及相关决策；按可理解性和可验证性拆分，不设通用行数上限。评审优先看设计/业务正确性、安全与数据、断言有效性、长期理解成本；格式由工具处理，非阻塞建议明确标注。AI 参与声明或署名按项目政策记录，不伪造合著者或强制全部 PR 使用同一标记。

**治理也要删除负担。** 新建／修改项目文档或改变实现时，执行[文档与责任](../swe-gov/references/maintenance-and-feedback.md#文档与责任)的唯一归属、一致性、去重／拆分取舍和持续减负规则，覆盖文档／代码地图及本地Skill；本skill负责将检查接入现有提交与评审入口，不另定义一套生命周期标准。需要防止“改了实现忘了文档”时，可要求源码变更同时更新文档，或在 PR 描述中显式声明无文档影响及理由；门禁只接受写明理由的例外，未解释的缺失仍应阻断。

`AGENTS.md` 或实际代理支持的规则文件保持精简：真实构建/测试入口、模块地图、相关 ADR/契约、工具未覆盖的约定及操作边界。新建项目把选定的开发共识写入 `AGENTS.md`（或 `CONTRIBUTING.md`）作为单一入口，至少包含验证入口与快速/完整档位、重命令并发上限、证据与生成物边界、密钥与数据底线、改动半径；按[项目开发共识与健康指导基线](../swe-gov/references/project-baseline.md)选择适用项并补充项目特定约束，不复制完整 skill 清单或候选全表。存量或大型项目按[仓库内开发指导与一致性约定](../swe-gov/references/project-guidance.md)在根入口列出开工必读、高频一致性红线、按区域参考实现与修改前检查，目录级规则放作用域 `AGENTS.md`，设计、组件、表格与交互细则链接到 `DESIGN.md`/组件说明。命令的执行定义和领域规则只保留一个维护位置；其他工具文件仅写必要差异/经验证的引用，不能假定它们自动读取链接。嵌套作用域、优先级和语法按实际 harness 验证，不套统一字数/行数或工具参数。

已确认的项目级约定与偏好也记在这里：用户对反复出现问题的答复（某类内容是否入库、改动后跑哪些检查、提交与推送方式、需要先问的范围）在确定后写入，后续代理照此执行，不重复调研、不重复提问；一次性任务的取值与临时方案不写。

规则文件不是权限边界。必需 CI、受保护分支、生产凭据和网络/文件访问靠平台与运行环境执行；代理生成、复核和正式批准按项目责任区分，当前任务授权不因引用文件扩大。

---

## 仓库检查与 CI

### Hooks：复用已有框架

- 沿用已有 hooks；缺入口时按栈和跨平台需求选择 Husky、pre-commit、lefthook 或项目脚本，不为工具偏好迁移。`lint-staged` 可用于受影响文件快速反馈；示例：

```json
{ "lint-staged": { "*.{js,ts}": ["eslint", "prettier --check"] } }
```

- 多语言仓库优先共用入口避免重复 runner；本地 hooks 可绕过，不能替代必需 CI。采用 Conventional Commits 时校验配置与真实约定一致，格式修复与检查分开处理，不能在验证中无声改文件。

### CI 与依赖（按项目能力落实）

本节维护仓库工作流与合并保护，不另定义业务测试覆盖或验收状态。Web 用例设计按需读 [web-app-testing](../web-app-testing/SKILL.md)，统一验证和报告采用 [验证入口规范](../ai-verified-delivery/references/verify-and-templates.md)；复用项目检查入口，不为同一测试重复建立工作流。

- 沿用实际 CI 平台和项目入口，运行适用 lint/type/test/build 及必要安全/架构检查；无对应构建环节不能为“三件套”造无效 job。必需集合和汇总政策由交付正本决定，实际取消/跳过不能记通过。
- **避免重复验证**。调整提交检查或 CI 前展开脚本、钩子和工作流的调用链。若汇总命令已在相同输入、配置和环境下完成子检查，同一轮只保留一次执行，核对失败仍能向上返回。例如，构建已含类型检查，单独检查后可调用项目已有的纯打包入口。保留独立平台、制品和合并保护要求的检查。
- **路径分流前先查实际输入**。从任务反查跨目录读取的样例、脚本、依赖锁和运行时版本文件。用单目录、共享输入和未知影响的变更核对触发与必需结果，影响不明时保留完整验证。
- 依赖更新沿用已有机器人或人工责任/复查机制，不强制 GitHub、Dependabot 或统一 weekly；按实际生态选择扫描能力，解释发现与例外。
- Formatter/Linter 按现有栈和项目采用；不把工具清单全部安装。执行权限、非可信 PR、固定依赖和制品证据按 [CI 与供应链](references/ci-and-supply-chain.md)。

### 核对 CI 状态与结论

先看仓库可见性再决定是否需要凭据，不要把某个 CLI 工具未登录当成“无法查 CI”。`GET /repos/<owner>/<repo>` 的 `private` 字段即可判定：公开仓库的 Actions 运行列表可匿名只读，不需要 token，也不需要 `gh` 之类的客户端。

- 公开仓库：直接 `GET /repos/<owner>/<repo>/actions/runs?head_sha=<sha>`（可加 `per_page`），按 `head_sha` 取本次提交触发的 workflow，读 `status` 与 `conclusion`。只读 API 走原站，不用 GitHub 文件加速镜像。
- 私有仓库：需要具备 Actions 读取权限的凭据，发现与验证方式见上文“远程仓库创建与凭据发现”；只在内存中使用，不回显、不落盘。
- **先确认规范仓库路径**：`origin` URL 可能保留改名或转移前的旧 owner／repo；Git 的 fetch／push 会跟随重定向，但 REST API 与网页可能直接返回 404。API 404 时先用已认证的仓库列表或仓库页最终地址核对当前 `<owner>/<repo>`，不要把旧路径的 404 当成缺少 Actions 权限或凭据失效。
- 判定：`status=completed` 且 `conclusion=success` 才算通过；`cancelled`、`skipped`、`failure`、`timed_out` 都不算。没触发 workflow 时先确认是否被路径过滤，按项目声明记为预期，不计失败，也不能因此记通过。
- 未完成时给出行链接和当前 `status`，不要用“已安排运行”代替结论；轮询有上限，超时就报告实际观测到的最后状态。

### 读取 CI 失败日志（GitHub Actions）

只有失败通知、没有失败测试或 traceback 时，先取日志再判断，不把重跑当诊断。优先只读使用本机已有 GitHub 凭据读取目标仓库的 run/job 日志（发现与验证方式见上文“远程仓库创建与凭据发现”，先按上节核对规范仓库路径；不回显、不落盘、不索要明文 token）；凭据不可用、权限不足或用户明确拒绝时，再请用户粘贴失败片段或补充有 Actions 读取权限的 token。

- 用 `GET /repos/<owner>/<repo>/actions/runs?per_page=<n>` 按 `head_sha` 找到本次 run，再 `GET /actions/runs/<run_id>/jobs` 找失败 job；只读 API 走原站，不用 GitHub 文件加速镜像。
- 下载 `GET /repos/<owner>/<repo>/actions/jobs/<job_id>/logs`，请求头带 `Authorization: Bearer <token>`；未认证通常返回 403。classic token 的 `repo` scope 通常可读，fine-grained token 需要 Actions 读取权限；先 `GET /user` 验证凭据可用，再按实际 403 判断权限，不猜 scope。
- 日志先落临时文件再检索 `FAIL:`、`ERROR:`、`Traceback`、`Ran ... tests`；只把失败用例、关键 traceback 和运行环境带回分析，不整份回显。日志里的 token、cookie、代理凭据按敏感信息处理。
- 凭据只在内存中使用，不写入 remote URL、命令历史、仓库文件或日志；读取完成后不保留 token。凭据不可用、只有 Git 权限或用户拒绝使用时，改为请用户粘贴失败片段，或让用户在本机凭据管理器/环境变量中配置有 Actions 读取权限的 token。

---

## AI Agent 操作约束

1. 不将真实密钥写进源码、日志、提示词或提交。示例使用占位符；本地敏感配置按实际授权最小处理，不覆盖既有值或回显内容。
2. 许可证、流水线、锁文件、迁移和代理权限变更审视影响并说明；合法依赖安装/升级与治理任务可以修改必需文件，遵循已有授权和项目保护，不无条件禁止或重复审批。
3. 新增工具函数前用 `rg` 等检索现有实现，确认是否可以复用。
4. 说明影响范围，保护用户改动；不靠固定文件数判断风险。
5. 新/变业务行为补适用测试，低影响可逆文案不为形式新增用例；方法按 `web-app-testing`，完成判断按交付正本。
6. **暂存审查**：`git add` 应仅点名本次任务文件；提交前应复核 `git diff --cached --stat`，无关文件应移出暂存。
7. **提交范围拿不准先确认**：收到“提交”这类指令，而拟入库集合含未被任何忽略规则覆盖的未追踪目录、或一次混着多类改动时，先按顶层目录与后缀聚合出文件数和体积，把拟入库集合报给用户确认再暂存；不替用户决定纳入或排除，总量大不构成“这是数据目录”的证据。未追踪且无规则覆盖只说明还没决定，不等于有意排除。聚合统计替代逐个读 diff，也避免在大仓库铺开无关输出。
8. **长期授权优先于逐次请示**：用户已给出长期授权（如“默认全部提交、不再逐次确认”）时按授权执行，不重复提醒、不再逐项请示；此时只在两种情况停下确认——`.gitignore` 规则本身不合理（会漏掉应入库的文件），或怀疑某文件含不宜入库的私密信息。授权范围含仓库内部的小项目/子目录，不因体量小而单独请示。

---

## 提交前验证协议（每次建议提交前必跑）

1. `git status --short` + `git diff --cached --stat`：在根目录执行（覆盖全仓库，子目录视角会遗漏根部文件）：确认仅含本次任务文件，无 `.env` / 密钥 / 二进制混入。
2. 密钥与敏感标识扫描：`gitleaks detect --source .`（无工具时至少执行 `git diff --cached | grep -nEi 'password|passwd|secret|token|api[_-]?key|BEGIN [A-Z ]*PRIVATE KEY'`）；再按“敏感信息规则”扫域名、IP、邮箱与账号名，覆盖所有常见 TLD、大小写不敏感，并检查 mock、草稿、notebook、fixture 与二进制数据库。
3. 规范检查：提交信息/分支按项目政策校验；变更记录遵循实际发布机制，不强制新增工具或重复生成日志。
4. 门禁：核对累计差异和已执行步骤，补齐尚缺的检查。本次适用 lint/test/build 与必需检查须有实际结果，纯文档不机械新增行为测试；确认 CI 已安排运行不等于验证通过，未运行或缺证据如实记录。
   涉及文档或实现变化时，核对上述文档维护规则的受影响正文、当前能力声明、地图／Skill及引用；重合、兼容例外和删除取舍在同一变更中说明，无未解释的偏差。
5. 红线复核：`git commit/push` 须有有效授权（当次明确指示，或用户已给出的长期授权）；敏感或大文件改动核对来源、用途及项目/平台限制，不能仅靠固定大小放行。
6. 提交信息编码：含非 ASCII 的提交信息禁用 `git commit -m` 经 Windows PowerShell 5.1 命令行或脚本参数传递（5.1 按系统代码页转码，易致入库乱码）；一律先写 UTF-8 信息文件，再执行 `git commit -F <信息文件>`（`--amend` 同理）；提交后复验 `git log` 相应文字可读，乱码即停并报告，不得推送。
7. 远端核验：声称“已同步/已推送”前，用 `git fetch` 或 `git ls-remote` 直接核对远端分支；`git status -sb` 只反映本地缓存的 remote-tracking ref，不能单独作为对齐证据。多远端时分别核对，不只假设 `origin`。推送后还要按同一 commit SHA 核对实际触发的必需检查，按“核对 CI 状态与结论”一节读取 `status`／`conclusion`；拿不到结论时先确认仓库可见性和匿名只读是否已尝试，不以“某个 CLI 未登录”作为结论，也不把“已安排运行”当成通过。路径过滤导致的未触发按项目声明记录为预期，不计失败，但也不能替代该路径的验证；取消、跳过或失败不算通过，先修复或回退再继续。
8. 运行期数据复核：任务数据库、日志、缓存、浏览器 profile 和可再生成产物不应随提交进入版本库；已追踪的按需 `git rm --cached`（保留本地文件），合法的合成或脱敏 fixture 须写明用途与例外规则。
