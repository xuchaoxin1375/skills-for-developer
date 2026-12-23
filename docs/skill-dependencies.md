# Skill 依赖声明与检查

各 skill 的外部依赖写在 `skills/<name>/dependencies.json`，供仓库脚本直接扫描；脚本不读 `SKILL.md` 正文猜依赖。

## 何时声明

- skill 的核心流程或随 skill 分发的脚本，需要某个运行时、命令、浏览器或环境变量才能运行时。
- 纯提示、规范或方法类 skill 没有固定外部依赖，不建文件。
- 目标项目自身的框架、数据库、测试栈不在 skill 依赖里声明；用 `resource-inventory/scripts/inventory.py --project <目录>` 查。
- `package.json` 仍负责 Node 包安装；`dependencies.json` 只回答“这台机器有没有可运行的前提”，两者可以同时存在。
- `config/recommended-skills.txt` 决定链接脚本要安装哪些包/命令；本文件只声明运行前提，两者职责不同，可以重叠（如 htmlmini）。

## 文件格式

最小示例：

```json
{
  "schemaVersion": 1,
  "requirements": [
    {
      "id": "python",
      "kind": "runtime",
      "name": "python",
      "minVersion": "3.9",
      "required": true,
      "hint": "预检脚本需要 Python 3.9+"
    },
    {
      "id": "renderer",
      "required": true,
      "alternatives": [
        { "kind": "command", "name": "mmdc" },
        { "kind": "browser" }
      ],
      "hint": "mmdc 或本机浏览器；都不可用时联网走 kroki"
    }
  ]
}
```

字段：

| 字段 | 规则 |
|---|---|
| `schemaVersion` | 固定 `1` |
| `requirements` | 非空数组，每项一个依赖或一组替代 |
| `id` | 必填，kebab-case，同一文件内唯一 |
| `required` | 可选，默认 `true`；`false` 表示可选能力，缺失只警告 |
| `kind` | `runtime` / `command` / `browser` / `env` / `network` |
| `name` | `runtime`、`command`、`env` 必填；`browser`、`network` 禁止 |
| `minVersion` | 仅 `runtime`/`command`，点分数字；版本无法解析时按未知处理 |
| `url` | 仅 `network`，记录参考地址，不联网探测 |
| `alternatives` | 数组，至少一个；满足任一项即可，选项内不能再嵌套 |
| `platforms` | 可选，数组；只在这些平台检查（`windows`/`linux`/`macos`），其他平台显示 `SKIP`，不安装、不启动 |
| `hint` | 缺失时给出的下一步，不写自动安装命令 |

`kind` 的含义：

| kind | 判据 |
|---|---|
| `runtime` | PATH 上的运行时（node/python/pnpm 等），有 `minVersion` 时比较版本 |
| `command` | PATH 上可执行命令，只查存在性 |
| `browser` | 任意一个可用 Chrome/Edge/Chromium |
| `env` | 环境变量非空 |
| `network` | 需要联网的能力；默认只报 `unknown`，不发起请求 |

## 检查

```bash
python -X utf8 scripts/check-skill-deps.py
python -X utf8 scripts/check-skill-deps.py --json
python -X utf8 scripts/check-skill-deps.py --skill mermaid-render-fix,htmlmini
python -X utf8 scripts/check-skill-deps.py --strict
```

检查复用 `skills/resource-inventory/scripts/inventory.py --json` 的运行时与浏览器结果，不重复检测规则；不安装依赖、不联网。`network` 项与无法解析的版本会报 `unknown`，需要联网或换环境判断时按 `network-access` / `resource-inventory` 处理。

按用户偏好检查整套环境用 `--profile minimal|standard|full`，`--list-profiles` 列出套餐；套餐定义在 `config/dependency-profiles.json`，不替代各 skill 的 `dependencies.json`。

退出码：`0` 必需依赖满足；`1` 有缺失或版本不符（`--strict` 下 `unknown` 与可选缺失也算）；`2` 声明或探测本身失败。`SKIP` 表示 `platforms` 不包含当前平台，不计失败，也不启动对应工具。

## 部署基线

新机部署时先装一组，覆盖大多数带运行时的 skill。它们不是每个 skill 的硬门槛，但缺了会退化到在线回退、人工路径或能力不全；命令按本机包管理器调整，不自动执行。

git、ripgrep 与 fd 是基础命令行工具的推荐项（`required: false`）：缺失只显示 `OPTIONAL`、不阻断部署，部署脚本会在结束时检测三者是否可用并提示安装命令。ffmpeg 属 `full` 套餐的必需项（`audio-stem-separation`）；Playwright 属 `standard` 套餐的推荐项，Scrapling 属 `full` 套餐的推荐项，browse 属 `opencode` 套餐的推荐项，推荐项缺失只警告。`opencode` 不是通用档位，只在检测到本机 OpenCode 或部署选中 opencode 时自动启用。

rust/cargo、go 等通用运行时只在 `resource-inventory` 的运行时报里扫描，不进入依赖套餐，部署时既不推荐也不计为缺失。

按偏好选套餐：

| 套餐 | 内容 | 适合 |
|---|---|---|
| `minimal` | Python、Node、浏览器、git、ripgrep、fd（git/ripgrep/fd 为推荐项，缺失只警告） | 想尽量少装，接受 npx/dlx/kroki 回退 |
| `standard`（默认） | `minimal` + pnpm、mmdc（全局）、PowerShell 7（仅 Windows）、Playwright（推荐项） | 日常使用；mmdc 直接可用，减少回退判断 |
| `full` | `standard` + uv、jq、ffmpeg、Scrapling（推荐项） | 想一次装齐常用全局 CLI、抓取与音频处理能力 |
| `opencode` | `standard` + browse（推荐项） | 检测到 OpenCode 或选中 opencode；让 agent 接管用户已登录的 Chrome/Edge |

套餐只覆盖依赖层：`full` 是“完整全局”依赖档，`opencode` 是按 harness 自动选择的扩展套餐，都不等于完整部署。[部署清单](../README.md)还包括 skill 链接安装、全局 AGENTS.md 合并与两级校验；只跑 `--profile full` 不会安装或链接 skill。用户只说“完整部署”时，先确认是“依赖装到 full”还是“按部署清单全流程”。检查命令本身只报告状态与安装命令，不执行安装。`full` 也不等于所有 skill 必需项的并集，部署后仍应运行一次不带 `--profile` 的 `check-skill-deps.py` 核对各 skill 的必需项。

**下载体积与耗时**：`standard` 与 `full` 同时安装 Playwright 与 Scrapling 时，两者各自下载自己 revision 的完整 Chromium 与 headless shell，缓存不会复用；Playwright 1.66 + Scrapling 0.5 实测两套合计约 1.4 GB，再加上 Linux 系统库、Node 与 Python 包，完整部署通常是分钟级。只需要浏览器自动化、截图或 E2E 时选 `standard`（或 OpenCode 的 `opencode`）即可；只有需要挑战页求解时才叠加 `full`。

```bash
python -X utf8 scripts/check-skill-deps.py --profile standard
python -X utf8 scripts/check-skill-deps.py --profile full --json
python -X utf8 scripts/check-skill-deps.py --list-profiles
```

偏好可设环境变量 `SKILLS_DEPS_PROFILE=full`（只留本机，不写进仓库）；未设置且不带 `--profile` 时仍按各 skill 的 `dependencies.json` 检查。

工具明细：

| 套餐 | 依赖 | 主要覆盖 | Windows | Linux / macOS |
|---|---|---|---|---|
| minimal | Python 3.10+ | resource-inventory、resilient-browser-fetch、mermaid-render-fix、network-access、opencode-provider-config | `winget install Python.Python.3.12` | `brew install python@3.12` / `sudo apt install python3` |
| minimal | Node.js 18+（含 npm/npx） | htmlmini | `winget install OpenJS.NodeJS.LTS` | `brew install node` / `sudo apt install nodejs` |
| minimal | Chrome / Edge / Chromium | browser-automation、mermaid-render-fix、frontend-qa | `winget install Google.Chrome`（或使用系统 Edge） | `brew install --cask google-chrome` / `sudo apt install chromium` |
| minimal | git（推荐） | skill-authoring-sync、仓库同步与变更检查 | `winget install Git.Git` | `brew install git` / `sudo apt install git` |
| minimal | ripgrep（推荐，命令 `rg`） | 代码与文档全文检索、agent 的 grep 检索 | `winget install BurntSushi.ripgrep.MSVC` | `brew install ripgrep` / `sudo apt install ripgrep` |
| minimal | fd（推荐，Debian/Ubuntu 命令为 `fdfind`） | 跨平台高性能文件/目录搜索，按名称批量定位文件 | `winget install sharkdp.fd` | `brew install fd` / `sudo apt install fd-find` |
| standard | pnpm（项目依赖管理器） | htmlmini 项目安装、mermaid-render-fix 的单次拉起 | `npm i -g pnpm` | 同左 |
| standard | mmdc（全局） | mermaid-render-fix 直接渲染，省去首次下载与回退判断 | `$env:PUPPETEER_SKIP_DOWNLOAD='true'; npm i -g @mermaid-js/mermaid-cli` | `PUPPETEER_SKIP_DOWNLOAD=true npm i -g @mermaid-js/mermaid-cli` |
| standard | PowerShell 7（仅 Windows） | shell-pitfalls、Windows 脚本示例 | `winget install Microsoft.PowerShell` | 不适用；非 Windows 不安装也不启动 pwsh |
| standard | Playwright（推荐，命令 `playwright`） | browser-automation、web-app-testing、ai-verified-delivery 的自动化、截图与 E2E | `python -m pip install playwright; python -m playwright install chromium` | `python3 -m pip install playwright && python3 -m playwright install chromium` |
| full | uv | resource-inventory、resilient-browser-fetch 的 Python 环境与引擎 | `winget install astral-sh.uv` | `brew install uv` / `curl -LsSf https://astral.sh/uv/install.sh -o uv-install.sh && sh uv-install.sh` |
| full | jq | opencode-provider-config 的手工 JSON 过滤 | `winget install jqlang.jq` | `brew install jq` / `sudo apt install jq` |
| full | ffmpeg | audio-stem-separation 的音频处理（必需）、image-processing 的备用路径 | `winget install Gyan.FFmpeg` | `brew install ffmpeg` / `sudo apt install ffmpeg` |
| full | Scrapling（推荐，命令 `scrapling`） | resilient-browser-fetch 的层 2 抓取与挑战页求解 | `uv tool install "scrapling[fetchers]"` 后用 `scrapling install` 装浏览器 | 同左（`uv tool install 'scrapling[fetchers]'`） |
| opencode | browse（推荐，命令 `browse`） | OpenCode 的真实浏览器接管（扩展 relay） | `irm https://opencode.ai/browse/install.ps1 \| iex` | `curl -fsSL https://opencode.ai/browse/install \| bash` |

安装后验证：

```bash
python -X utf8 scripts/check-skill-deps.py      # Windows
python3 -X utf8 scripts/check-skill-deps.py     # Linux / macOS
python -X utf8 scripts/check-skill-deps.py --profile opencode  # OpenCode 用户
```

期望全部 `OK`；`OPTIONAL` 只表示可选能力未装，不影响必需项。准备完整环境时再用 `--strict`。

### OpenCode browse（真实浏览器接管）

`browse` 是 OpenCode 的 MCP server 加 Chromium 扩展 relay，让 agent 在用户已登录的 Chrome/Edge 中打开专用标签页，复用现有登录态与扩展。它只属于 `opencode` 套餐：部署时检测到本机 OpenCode，或 `-Harness` / `--harness` 包含 `opencode`（或 `all`），会自动检查；两者都没有时不检查，也不建议安装。

安装与接入：

- 官方脚本：Windows `irm https://opencode.ai/browse/install.ps1 | iex`；macOS/Linux `curl -fsSL https://opencode.ai/browse/install | bash`。
- Node 22+ 可改用 `npx -y @opencode/browse install -a opencode`；它会把 `browse` 放到 `~/.local/bin` 并写入 OpenCode 的 MCP 配置，npm 镜像可用时可作为国内网络的替代路径。
- 安装后新开一个终端，让 `~/.local/bin` 进入 PATH；`browse install -a opencode` 可重复执行，用来补写或更新 OpenCode 的 MCP 配置，然后重启 OpenCode（或重载 MCP）让工具生效。
- 扩展仍需在 Chrome/Edge 安装一次；Chrome Web Store 不可达时按 `network-access` 选代理。Firefox 系可用 `browse install --firefox` 直接走 WebDriver BiDi，不需要扩展（beta）。
- 国内下载慢先按 `network-access` 选镜像、代理或 npm 源；`browse pair` 不替代 CLI 下载，只负责配对。

配对：

- 自动配对慢、扩展已安装但未连上，或在 SSH/无显示环境时，运行 `browse pair`；它打印 `XXXX-XXXX` 一次性码（10 分钟有效）并等待。打开扩展 **Options → advanced → Pairing code** 输入并 **Connect**。配对码不能替代扩展安装；商店页打不开时先按 `network-access` 走代理，或改用 Firefox beta。
- `browse pair --list` 查看已配对浏览器，`browse pair --revoke <browser>` 解除配对；`browse status` 查看 relay、扩展和 agent 接入状态。
- 配对成功后再让 agent 打开页面；已经在运行的 OpenCode 会话需要重启或重载 MCP 才会出现 browse 工具。

环境检查只判断 `browse` 是否在 PATH，配对状态和 MCP 接入用 `browse status` 与 OpenCode 的工具列表确认。

### 安装失败与降低试错

先读完整错误，按阶段处理；同一命令不要原样重跑。详细命令、Python 冲突处理与重试预算见 [依赖安装失败分诊](../skills/network-access/references/dependency-install-recovery.md)。

| 现象 | 判断 | 下一步 |
|---|---|---|
| `ResolutionImpossible` / `conflicting dependencies` | 依赖图冲突，不是镜像故障 | 在干净 venv 复现；放宽顶层 pin 或加 constraints 后重新解析；不用 `--no-deps` 绕过 |
| `No matching distribution` / `Could not find a version` | 当前索引、版本、Python 或平台没有可用分发 | 先确认是索引缺版本还是平台不匹配；索引缺版本回退官方源一次，平台不匹配则换解释器或换有 wheel 的版本；不用 `--ignore-requires-python` |
| `externally-managed-environment` | 系统 Python 受 PEP 668 保护 | 新建 venv；命令行工具用 `uv tool install` 或 pipx；不默认 `--break-system-packages` |
| `Failed building wheel` / 缺编译器或头文件 | 构建失败 | 先用 `--only-binary=:all:` 判断有没有 wheel；必须构建时补工具链，不关闭 TLS |
| timeout / connection reset / 5xx / 很慢 | 下载阶段 | 按 network-access 选路；同路线有限重试，镜像回退官方源一次；不清空缓存或整轮重装 |
| `pip check` 破损 / 导入失败 | 安装后环境 | 用目标解释器核对版本并重装目标包；不把退出码 0 当成功 |

效率上先跑前面的检查，只补缺失或版本不符的项，已 `OK` 的不重装；安装前做一次解析预演（`pip install --dry-run --report ...` 或 `uv pip compile`），每次只改一个变量；只有缓存损坏、哈希异常等证据才全量重装。

Python 的默认路径：项目已有声明就沿用（`requirements.txt` → pip、`uv.lock` → uv、`environment.yml`/`conda-meta` → conda）；没有声明时新建隔离环境：临时 CLI 优先 `uv tool`/pipx（已装时），否则 venv+pip；项目用 venv+pip 或 uv。不往系统 Python 装，也不为提速擅自迁移工具链。

需要换工具链、动系统 Python、冲突无解要降级或换替代包、安装新的全局工具或大下载时，先说明选项与取舍并由用户决定；建 venv、dry-run、加约束、官方源回退一次这类低风险动作可直接做。

国内下载按 `network-access` 选路：包索引镜像、代理、GitHub 文件加速和浏览器制品镜像分别核验，不能互相替代；镜像或代理登记只是线索，使用前用目标包固定版本做一次真实取回，失败只记当次事实，不写成永久默认。

安装影响与替代：

- 这些命令会联网下载并写入用户或系统目录，可能修改 PATH；Python/Node 安装包通常几十 MB，浏览器更大。先说明再执行，不静默安装。
- git、ripgrep、fd 属推荐项：缺失不阻断部署；git 用于跨机器同步与变更检查，rg/fd 缺失时可用 grep、Select-String 与 find、Get-ChildItem 替代。
- Scrapling 属 `full` 套餐的推荐项：缺失只警告；首次使用还要 `scrapling install` 下载浏览器，体积与耗时较大，按需装。Scrapling 0.5.x 的 `scrapling[fetchers]` 依赖 Patchright 而非 Playwright；`scrapling install` 安装 Patchright 对应 revision 的浏览器，与独立 Playwright 浏览器通常不共享，二者需分别安装。用 `uv tool install` 时 Scrapling 位于独立工具环境，需要导入它的脚本按 `check_environment.py --list-envs` 选择该解释器或另装进项目 venv。
- Playwright 属 `standard` 套餐的推荐项：缺失只警告；`playwright install chromium` 会下载浏览器，已有系统 Chrome/Edge 时也可先复用。
- browse 属 `opencode` 套餐的推荐项：缺失只警告，不影响非 OpenCode harness；它接管用户真实浏览器，扩展未安装或未配对时退回 Playwright 或人工截图。
- Linux 发行版的系统 Python 可能受 PEP 668 保护：`python -m pip install` 被拒时改用 venv、`uv tool install`、pipx 或发行版包管理器，不把 `--break-system-packages` 写进默认部署命令。
- pnpm 只用于项目依赖；全局命令（如 `mmdc`）按治理用 `npm i -g`，不推荐 `pnpm add -g`（全局 bin 常不在 PATH）。
- `standard` 与 `full` 默认全局安装 mmdc；`minimal` 不装，仍可用 `npx`/`pnpm dlx` 单次拉起。
- PowerShell 7 只在 Windows 套餐中检查和推荐；非 Windows 不启动 `pwsh`，相关依赖项显示 `SKIP`。
- 不装或装不上时的降级：Python 缺失先换 `py`/`python3`，Mermaid 渲染可直接走 kroki；Node 缺失时 htmlmini 仍可按 `web_fetch` 分流；浏览器缺失时按 browser-automation 的人工截图或 Playwright 缓存；pnpm 缺失时用 `npx`/`npm exec` 单次通路，或按 [Node.js 运行时与 pnpm 安装](../skills/nodejs-runtime-setup/SKILL.md) 安装（Node 25+ 已无 Corepack）。

按需安装、不放进基线的项：

- Playwright：`standard` 已作为推荐项列出；只做静态抓取、或项目内已有 playwright 时可跳过，优先复用系统 Chrome/Edge。
- Scrapling：`full` 已作为推荐项列出；只做静态正文抓取或已装进项目虚拟环境时无需全局安装，按 `resilient-browser-fetch` 的分层说明使用。
- browse：只在 `opencode` 套餐检查；非 OpenCode harness、只用隔离浏览器或无人值守 CI 时不需要，按 browser-automation 的接管条件使用。
- `mmdc`：已含在 `standard`/`full`；选 `minimal` 或临时任务时用 `pnpm dlx`/`npx` 单次拉起。
- `aria2c`：大文件多连接下载的可选加速器；单连接被镜像限速时收益明显，未限速、小文件与包管理器下载收益有限。不放进套餐，缺失时回退单连接 `curl`。安装示例：Windows `winget install aria2.aria2`，macOS `brew install aria2`，Debian/Ubuntu `sudo apt install aria2`；会联网写入用户或系统目录。
- `uv`/conda：`full` 含 uv；需要独立 Python 环境或引擎层时按 `resilient-browser-fetch` 的分层说明使用。
- 国内下载受阻时按 `network-access` 选镜像或代理，不把某次可达的源写成永久默认值；先确认失败在解析、可用性、下载还是构建，解析冲突和权限错误不会因换源消失。

## 维护

- 新增或修改依赖时同步更新 `dependencies.json` 与 `hint`，不要只改正文；正文与声明各写一次时，以 `dependencies.json` 为机器检查口径。
- 涉及联网安装的 `hint` 或正文要写清国内镜像/代理/离线回退与可用性核验，不把某次可达的源写成永久默认；候选发现与回退细节按 `network-access`。
- `scripts/check-skills.py` 会校验 JSON 结构与字段；格式错误计入错误，含 `package.json` 却缺声明时给出提醒。
- 检查失败不等于 skill 不可用：可选依赖缺失只警告；准备完整环境时才用 `--strict`。
- 链接脚本只负责 `package.json` 依赖安装和命令 shim；不读取本文件，也不自动安装。
