# skills-for-developer

自有 skills 的唯一真源仓库（跨平台：Windows + Linux 共用）。自有实体在 `skills/`，上游实体独立管理；各 agent harness 侧通过链接引用，不存适配副本（Windows 用 **Junction**，Linux 用 **symlink**）。

## 远端与镜像

本仓库同步托管在 GitHub 与 Gitee；GitHub 可以同时配置直连 remote 和加速 fetch remote：

| 远端 | 地址 | 角色 |
| --- | --- | --- |
| `github` | <https://github.com/xuchaoxin1375/skills-for-developer> | GitHub 直连；推送首选 |
| `gitee` | <https://gitee.com/xuchaoxin1375/skills-for-developer> | 镜像；推送 |
| `origin` | fetch 可带加速前缀（如 `https://gh-proxy.com/https://github.com/xuchaoxin1375/skills-for-developer.git`），push 必须指向 GitHub 原站 | 加速拉取；**不向加速前缀推送** |

换机器后先运行 `git remote -v`，同时看 fetch 与 push 两列；缺少 `gitee` 时用 `git remote add gitee https://gitee.com/xuchaoxin1375/skills-for-developer.git` 补上，缺少 GitHub 直连时用 `git remote add github https://github.com/xuchaoxin1375/skills-for-developer.git` 补上。加速前缀（如 `gh-proxy.com`）只用于公开资源的只读拉取；若 `origin` 的 push 列仍指向加速前缀，先改成原站再推送：

```bash
git remote set-url --push origin https://github.com/xuchaoxin1375/skills-for-developer.git
git remote -v
```

推送只走 `github`（或已改成原站 pushurl 的 `origin`）与 `gitee`；每次推送后用 `git ls-remote gitee main` 与本地 `HEAD` 核对，不能只凭 `git status -sb` 判断已同步。

## 日常 AI 编程先看这里

不必记全仓目录，也不必每次跑完全部流程。按当前问题选一个主入口，其他方法只补缺少的判断：

| 当前问题 | 主入口 | 不要顺带启动 |
|---|---|---|
| 想法还不清楚，先把方案问透 | 上游 `grill-me` → `grilling` | 讨论并留术语/决策时选 `grill-with-docs`；已有规格先复用 |
| 业务术语、状态或关系说不清 | 上游 `domain-modeling` | 只读术语表不启动建模，不批量改名 |
| 模块接口难用、薄包装太多、修改扩散 | 上游 `codebase-design` | 本地调用方不因此扩成全仓治理 |
| 从零规划 Web 应用，纠结技术选型/前后端分离/项目骨架 | [swe-gov](skills/swe-gov/SKILL.md) | 不同时启动全套治理；需求访谈、模块设计、仓库配置、测试与交付按需协作；轻量工具转 lightweight-app-builder |
| 新建或改版用户界面，纠结布局、状态、交互链路、视觉与可访问性 | [frontend-design](skills/frontend-design/SKILL.md) | 先接需求链与用户任务，定信息架构（对象、分类、标签、查找路径）与页面清单，写设计规格与关键交互链路；新建／整体改版先做全局壳、导航和跨页流程；给旧系统加功能先区分用户任务与旧载体约束；存量 UI 缺陷转 frontend-qa；响应式、动效、后台控制台按需协作；不要等接口定完再画页面 |
| 要做可运行原型，不确定用静态 HTML 还是项目前端框架 | [frontend-design](skills/frontend-design/SKILL.md) 的[原型实现方式选择](skills/frontend-design/references/prototype-implementation.md) | 一次性设计验证用独立静态 HTML；会演进或项目已有前端栈时复用现有栈与组件；别用原生写完复杂原型再用框架重写；称呼用网页前端稿/原型稿，用户说 HTML 稿含义不明时先确认；透明/模糊/动画原型要检测系统效果偏好并用文案说明回退，避免误判方案或实现；材质术语与选型见玻璃、模糊与半透明材质参考 |
| 页面要加代码查看/编辑、diff 或在线运行，纠结选 Monaco 还是 CodeMirror | [web-code-editor-selection](skills/web-code-editor-selection/SKILL.md) | 先分读/写/跑三层再选组件，只读展示不上编辑器；有移动端就排除 Monaco；体积与集成红线在本 skill，只读排版与配色仍归 frontend-design 的 code-display；不要为"以后可能要 IDE"预留能力 |
| 设计后端数据模型、API、鉴权、异步任务或缓存 | [swe-gov](skills/swe-gov/SKILL.md) 的 [backend-design](skills/swe-gov/references/backend-design.md) | 先定边界/数据模型/契约；测试、CI 与运维按需协作；不要从数据库表直接生成接口 |
| 明确要求测试驱动实现 | 上游 `tdd` | 不因引用而安装整套上游流程 |
| 需要测试覆盖、真实集成与回归 | [web-app-testing](skills/web-app-testing/SKILL.md) | 不另建验收等级或重复计划 |
| 难 bug 或性能回归需要定位 | 上游 `diagnosing-bugs` | 不凭猜测直接改实现 |
| 评审改动差异 | 上游 `code-review` | 默认覆盖合并基准到工作区并列出未跟踪文件；暂存/未暂存区分与未跟踪内容按本地快照约定另核；评审不等于验收 |
| 判断是否真的做完、证据是否足够 | [ai-verified-delivery](skills/ai-verified-delivery/SKILL.md) | 首次使用与继承约束也要有 AC 和真实走查；不重跑版本与范围匹配的评审/测试 |

跨模块工程约束和长期运行用 `swe-gov`，仓库配置用 `repo-gov`，项目配套文档用 `project-docs`，通用技术文档用 `general-doc-writing`；前端、网络与环境问题仍按下方领域索引选取。详细职责只在 [共用边界表](skills/web-app-testing/references/skill-boundaries.md)维护。

### 项目生命周期参考

从想法到上线后的阶段地图与横切检查点：

- [项目启动检查](skills/swe-gov/references/project-start.md)：分档、需求与用户任务、选型、形态、界面设计轨、walking skeleton、agent 入口与 AGENTS.md 路由、开写判据。
- [项目开发共识与健康指导基线](skills/swe-gov/references/project-baseline.md)：新建或早期项目由代理按档位/形态从验证、资源、仓库、数据、界面、文档与 AI 协作候选中选用健康实践，形成单一入口的开发共识；健康体检覆盖本机资源预算与重命令并发。
- [仓库内开发指导与一致性约定](skills/swe-gov/references/project-guidance.md)：存量或大型项目把根 `AGENTS.md` 做成开工必读入口，登记高频一致性红线、按钮/图标/表格/交互偏好与参考实现、可执行检查，并给出从现有代码提炼指导与陌生代理走查的流程。
- [用户任务与功能取舍](skills/swe-gov/references/user-task-design.md)：从不同任务场景和代表任务反推功能，走通操作链，设计误删/中断/部分成功的恢复，确认耗时/批量任务的控制语义（暂停/继续、停止、取消、强制停止、继续剩余、重试、重新开始），区分分内分外与优先级。
- [业务流程需求具体化](skills/swe-gov/references/business-requirements-discovery.md)：只有 SOP/口述/现有表格时，还原流程、角色、数据、规则与 AC；含首次使用与旧约束甄别。
- [后端设计轨](skills/swe-gov/references/backend-design.md)：边界/数据模型、API 契约、鉴权/租户、异步任务、缓存/性能、迁移与测试。
- [原型实现方式选择](skills/frontend-design/references/prototype-implementation.md)：按生命周期、项目既有栈、交互复杂度选择静态 HTML 原型或项目现有前端栈；原型稿称呼与“HTML 稿”含义确认；系统视觉效果/动效偏好检测、预览强制展示与回退模拟说明。
- [玻璃、模糊与半透明材质参考](skills/frontend-design/references/glass-materials.md)：区分高斯模糊、毛玻璃、Glassmorphism、Windows 7 Aero、Windows Acrylic/Mica 与 Apple Liquid Glass 的机制、视觉特征、适用层（悬浮功能层 vs 内容）、Web 实现与可读性/性能/回退边界；选型先看层再看材质；二级菜单/锚定浮层毛玻璃可与批量浮条统一为同一个毛玻璃定义（不按菜单分档），由共享预设基础样式统一管理、禁止各菜单自写模糊；可读性以用户验收为最终依据，agent/skill 只做初步检查与风险提示，用户验收后要求再透明一些/更实一些时在唯一预设整体调整全部表面；含「使用与设计规范速查」、毛玻璃与 Glassmorphism 性能比较及排查清单（成本模型、同参数对比、大面板/多浮层/嵌套/动画背景等坑）、可复用 Glassmorphism 共享预设（渐变/高光/亮边/柔影参数、深色适配、嵌套菜单 portal 出玻璃祖先避免 `backdrop-filter` 嵌套失效、三组回退与验证要点）以及分类整理的混淆点与验收坑。
- [Web 模糊效果展示页设计与实现](skills/frontend-design/references/blur-material-showcase.md)：用同一背景、同一场景尺寸与同一菜单锚点做控制变量的材质对照实验台；覆盖内容叙事、背景下拉与全局变量、原生 radio 单选组选中调参（舞台点击委托选样、无全场景透明遮罩，菜单与背景元素可逐元素命中，示意菜单标注不可操作）、可配置填充色与按合成表面估算并自动补可读性底板的 WCAG 逐角色保留色相校正（禁用文字同样可读）、普通文字 / 警告色 / 弱化色三组文字颜色手动覆盖（取色器、语义预设、恢复自动、原色不校正）、默认关闭的文字描边（宽度、黑白对比 / 色相互补自动配对、手动描边色、外侧描边）、`⋯` 更多颜色经典色板气泡（共用经典 24 色 + 角色侧重 8 色，悬停或点击展开、键盘可达）、纸感自定义下拉（背景 / 列数与 A/B 材质；select-only combobox + listbox 浮层，悬停约 140ms 展开、移出约 240ms 收起、点击固定、键盘与触屏可达、Esc 只关最内层）、调参说明收进 InfoHint 气泡、两叠手风琴面板、单行吸顶工具条的贴合与缩放加固、CSS 预览与谱系代码、T0/T1/T2 回退、Chromium 背景根与折射绘制边界及验证清单；附[Web 模糊效果对照原型](skills/frontend-design/assets/examples/blur-material-showcase/index.html)（独立静态 HTML，同一工作台按常用顺序对照六种材质，含原生 radio 选择、纸感自定义下拉（背景 / 列数，悬停展开）、背景变量、可配置填充色与默认开启的自动对比底板、三组文字颜色手动覆盖、文字描边（黑白对比 / 色相互补 / 手动描边色）、更多颜色经典色板气泡、InfoHint 说明气泡、两叠手风琴、T0 回退、CSS 预览与缩放贴合）。
- [用户中心设计与可用性验证](skills/frontend-design/references/user-centered-design.md)：需求链、全局原型优先、目标用户约束、AI 稿任务化评估、3–5 人可用性测试。
- [问题优先的功能与交互设计](skills/frontend-design/references/problem-first-design.md)：用户问题→可执行动作矩阵、备用动作、二次失败、缺口判定与验收；不只画顺利路径。
- [设计规格](skills/frontend-design/references/design-spec.md)：页面清单、主体区、关键交互链路、组件映射、状态矩阵与验收模板。
- [动作与 IA 审计](skills/frontend-design/references/action-ia-audit.md)：代表工作流、动作清单、频率/风险/路径步数、保留/合并/搬移/收纳/删除论证，筛选回显/单一状态源与计数口径，以及 IA、排版与美观取舍记录。
- [组合框（combobox）](skills/frontend-design/references/combobox.md)：选择模型、可编辑/只读、异步候选、键盘与 ARIA、弹层、校验与验收。
- [数据列表](skills/frontend-design/references/list-density.md)：列表长度上限、分页/搜索/滚动选型、概览 Top N、选择器跨页保留与验收。
- [Tailwind 设计系统](skills/frontend-design/references/tailwind-design-system.md)：Tailwind v4 令牌桥接、组件变体、目录边界与可维护性门禁。
- [UI 组件库选型](skills/frontend-design/references/component-library-selection.md)：先查项目已有组件、专用入口（代码块展示、日期时间、编辑器、表格等）再决定；headless 原语、源码归属型集合（shadcn/ui 等）、完整 UI 框架与自研的分层与默认推荐；基础交互控件不手写，采用前评估、适配层接入、许可与退出条件、反模式。
- [产品度量与埋点](skills/swe-gov/references/product-measurement.md)：指标树、事件口径、隐私、上线后复盘。
- [工程侧合规检查表](skills/swe-gov/references/compliance-checklist.md)：适用义务、数据地图、删除/导出、第三方与 AI 数据。
- [国际化与本地化](skills/frontend-design/references/i18n.md)：locale、文案长度、格式、RTL、翻译流程。
- [构建应用时的组合顺序](skills/web-app-testing/references/skill-boundaries.md#构建应用时的组合顺序)：各阶段主入口与边界。

这些页面同时供人类阅读；它们是路由与检查表，具体规则仍以各归属 skill 为准。

### 用户调用与模型调用

上表方法保持**模型可调用，也可由用户显式指定**；`grill-me`、`grill-with-docs` 保留上游的**用户调用入口**配置。调用类型不授予写入、费用或发布权限。元数据与 harness 差异见 [调用规则](skills/skill-authoring-sync/references/writing-for-agents.md#harness-调用差异)。

Matt 的 `to-spec`、`to-tickets`、`implement-spec` 等**用户调用流程入口**不由本仓库自动安装或替你启动；方法引用不能绕过显式调用意图。需要这类流程时再单独评估，不能因为入口没安装就强制装整包。

这八个 Matt skill（含 `tdd`）统一采用独立 clone + 精选链接，**上游原样管理，不再维护本地同名适配版或零散 CLI 安装**。选择、安装与更新见 [上游 skill](docs/upstream-skills.md)，来源版本及目录由 `config/upstream-skills.json` 维护；重合处只调整自有 skill。

## Skill 目录（检索入口）

真源布局：`skills/<skill-name>/`（一个目录一个 skill，必须包含 `SKILL.md`，可带自有的 `references/`、`scripts/` 等）；`scripts/` 放链接脚本，`docs/` 放协作说明，`.workspaces/` 放本地评估产物（git 忽略，不提交）。

仓库校验：`python scripts/check-skills.py` 检查结构/索引/路径红线；`python scripts/check-links.py` 检查 Markdown 相对链接与锚点；`python scripts/check-skill-deps.py` 按各 skill 的 `dependencies.json` 检查本机依赖，声明格式见 [skill 依赖声明](docs/skill-dependencies.md)。

提交前自检：`bash scripts/install-hooks.sh`（Windows：`powershell -File scripts/install-hooks.ps1`）启用 `.githooks/pre-commit`，每次提交自动跑结构检查与链接检查；`git commit --no-verify` 可临时跳过。

| Skill 目录                             | 一句话说明                                                                                                                                                                                                                                                                                  | 关键词 / 何时用                                                                                                                                                                                               |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `skills/doc-rewrite-review` | 文档实质改写、审校、多源合并与讨论整理；保留输入中的有效原意、修复理解/结构/事实缺口，按最终顺序检查主线、示例、外链与引用，清除当前读者不需要的演变史与过程流水；教学编排转 learning-doc-design，通用技术文档新写转 general-doc-writing，合并门禁不用于局部修改 | 改写、改进、完善、优化、补全、精简、审校、润色、规范化、结构重整、多源合并、去重取优、目录重整、讨论整理、概念解释、示例输出、验收口径、旧引用处理、原件处置、遗留重构叙事清理、站外入口直达、链接就地可点 |
| `skills/general-doc-writing` | 通用技术文档写作：技术方案、设计说明、需求说明、备忘录、说明文、评审材料等；不属于教学、项目配套、调研报告或笔记归档的文档从零写作；通用底线引用技术文档写作基线，已有文本改写转 doc-rewrite-review | 通用技术文档、技术方案、设计说明、需求说明、备忘录、说明文、评审材料、从零写作、文档类型判断、通用写作基线 |
| `skills/learning-doc-design` | 学习文档、教材、教程、课程与解释型指南的设计：读者起点、能力目标、教学主线、概念依赖、案例实验、练习与理解检查；内容放置按共享教学参考执行，不复制排版或改写流程 | 教程编写、教材、课程设计、学习路径、读者背景、初学者卡点、概念依赖、教学主线、案例导入、先猜后跑、练习设计、理解检查、迁移与诊断、状态变化、状态表、同尺度快照、反操作、撤销、移出、恢复边界、概念放置、范围记号、占位符、术语层次、[教学依据](skills/learning-doc-design/references/learning-design-foundations.md)、逆向设计、认知负荷、[Diátaxis](skills/learning-doc-design/references/diataxis-cases.md) |
| `skills/project-docs` | 按产物职责与实际发布部署需求规划、编写和验收项目文档，覆盖 README、项目介绍与首屏文案（含应用商店页与速览块）、产品与技术白皮书、契约、安装与卸载、调用、排障与恢复；只写当前价值、使用与设计取舍，不写遗留/重构/迁移史与过程流水；从现有项目抽取独立子项目/组件或公开仓库时主文档只写自身，去除原宿主项目、迁移史与内部消费细节（可选应用案例/采用方/合作方板块）；关键站外入口在步骤处就地直达；AGENTS.md 开工必读、一致性红线与参考实现导航模板；新增功能模块的设计说明/ADR 配 Mermaid 机制图论证关键路径；项目学习文档的编排与跨篇衔接采用 learning-doc-design 的共享正本，不重复教学清单 | 写 README、补文档、文档缺口、快速开始、项目介绍、软件介绍、项目简介、官网首屏、文档首页、首屏文案、应用商店页、商店列表、速览块、决策页、价值主张、产品白皮书、技术白皮书、解决方案白皮书、选型材料、采购材料、执行摘要、证据表、论证框架、SCQA、购买委员会、证据分级、项目学习文档、共享教学参考、跨篇衔接、读者背景、CHANGELOG、ADR、Runbook、AGENTS.md、部署文档、安装退出、卸载、停用、删除入口、CLI/API/SDK/配置参考、文档一致性、默认值漂移、状态自查、故障排查、旧文档清理、兼容文档、旧版页面、失效链接、站外入口直达、权限申请入口、凭据入口、开工必读、高频一致性、参考实现索引、开发指导、交互偏好、独立子项目、组件公开化、开源化、主文档外部读者、去除原项目、迁移史、内部消费细节、应用案例、采用方、合作方、设计说明、机制图、Mermaid、时序图、流程图、状态图 |
| `skills/scripting-best-practices`    | Shell（含 PowerShell/pwsh）/ Python / Node 脚本、CLI 与可复用 shell 函数的编写、审查与重构规范：默认跨平台与 Python/Node 优先、shell/PowerShell 按需确认、快速失败、输入校验、`--help` 与退出码、长选项为主并给常用短选项、选择与输出命名分离、未知名称/缺省契约、生成物清单与遍历、批量覆盖/下发的幂等与预检、日志与运行记录默认归入专门目录、长耗时操作的进度与提示、耗时/批量任务控制语义确认、分页/全量读取的稳定排序与完整性核对、UTF-8 与跨平台换行、多脚本交付、功能衍伸面与完成定义（启用、状态、停用、卸载、兼容层取舍、文档验收）；语言细则按需读 `references/`（原 opencode） | 写脚本、shell 函数、PowerShell 模块函数、profile/rc 函数、参数联动补全、Get-Help、审脚本、重构`.ps1` / `.psm1` / `.sh` / `.bash` / `.py` / `.mjs` / `.js`、Node CLI、跨平台选型、Python/Node 优先、shell 按需、双份脚本收敛、排查脚本健壮性、UTF-8 编码默认、批量下发、覆盖写入、预检门禁、强制覆盖、幂等判定、长选项、短选项、--help、退出码、多脚本交付、进度提示、暂停、停止、取消、强制停止、继续剩余、重试、重新开始、长时间无输出、部署脚本无响应、分页完整性、稳定排序、全量导出、同值跨页、唯一键核对、功能衍伸面、完成定义、依赖检查、启用状态、停用、卸载、回落、状态查询、CLI 参数语义、输出命名、短名、清单、遍历、日志目录、运行记录目录、专门目录、迁移改造、原设计审查、兼容层取舍、旧别名、弃用入口 |
| `skills/resilient-browser-fetch`     | 稳健网页采集：抓取需渲染页面、Cloudflare/Turnstile/Akamai 挑战页、拦截页与人工验证；内置 webfetch 失败、403、超时或空壳也先加载分流；按能力分层选 HTTP、Playwright/Patchright、Scrapling、指纹底座或有头浏览器，缺件降级；含会话复用、HTML 快照、浏览器依赖与图形环境排障；选路走 network-access（原 codex） | 反爬、Cloudflare、Turnstile、Akamai、SEC-CPT、SBSD、边缘封禁、Reference #、webfetch 失败、Unable to fetch、抓取、采集、挑战页、挑战窗口、404/410、会话复用、同站探针、HTML 快照、保存网页、图片保留 URL、离线存档、Scrapling 环境安装、Playwright、Patchright、CloakBrowser、nodriver、chrome-late、晚接入、接入时机、cdp-attach、接管浏览器、复用真实浏览器会话、软错误页、批量晚接入、控制面、真实浏览器会话复用、扩展 relay、浏览器 MCP、真实浏览器扩展、同类方案对比、DrissionPage、浏览器回收、AGPL、不做首跳选路 |
| `skills/htmlmini`                    | 网页核心骨架提取：URL／本地快照的摘要与取数，不整份读HTML；常规静态提取走短路径，复用快照，复杂渲染与排障按需读取；普通网页正文优先于内置web_fetch，webfetch 失败/403/超时/空壳也先加载换提取路线，缺失再回退；选择器契约回原始DOM核对，写改页面归frontend-design/frontend-qa，批量采集归resilient-browser-fetch | HTML、网页、摘要、取数、表格、榜单、快照复用、轻量提取、渲染分流、web_fetch、webfetch 失败、无法抓取、采集侦查 |
| `skills/product-crawl-workflow`      | 公开电商商品采集工作流与决策层：站点分诊、实体层级与身份、发现与判型分离、入口产出率、获取方式、浅层优先的字段选源、基础字段与进阶字段分层、描述分块与截图核验、采集深度与规模估算、采集框架选型与同条件对照、难度分级与停止条件；实现细节转 resilient-browser-fetch/htmlmini/browser-automation，业务口径按项目数据标准 | 电商采集、商品爬取、站点分析、网址发现、sitemap、sitemap index、gzip sitemap、命名子图、部分枚举、HTML站点地图、分类分页、全量列表、型号零件、实体层级、身份去重、发现与判型分离、产出率、入口重叠、重复率、部分枚举、客户端差异、浅层取数、详情补全、JSON-LD、嵌入JSON、字段选源、基础字段、进阶字段、属性组、付费配置、additions、描述状态、描述分块、占位图、截图核验、availability、采集深度、规模估算、效率、抓取难度、覆盖率、停止条件、框架选型、Scrapy、Scrapling、Crawlee、同条件对照 |
| `skills/search-index-audit` | Google / Bing 收录查询与批量盘点：单站核对、`site:` 批量查询（真实浏览器会话、断点续跑）、零收录与降级结果辨析、收录率与异常收录结构判读，结果输出 CSV；两个引擎共用流程与字段，引擎差异在 `scripts/engines/` 下分别维护；权威覆盖率分别转 Search Console / Bing Webmaster Tools | Google 收录、Bing 收录、收录量、收录率、site: 查询、批量收录、索引情况、收录结构异常、分页页被收录、商品页不收录、www 与非 www、Search Console、GSC、Bing Webmaster Tools、收录对照表、CSV、验证码中断续跑、Bing 降级、无关站点 |
| `skills/domain-availability-check` | 域名可用性批量查询：RDAP 权威判据（404 可注册、200 已注册）、自带零依赖 RDAP 批查脚本、WHOIS 43/第三方 WHOIS 批量页与注册商 API 回退、并发限流与代理线路、缓存续跑与结果复测；不查注册人信息与 DNS 解析 | 域名可用性、能不能注册、可注册、已注册、批量查域名、批量 WHOIS、RDAP、IANA bootstrap、WHOIS 43、WHOIS 代理、West.cn、404、429、限流、并发、代理、缓存续跑、结果复测、临时网页查询 |
| `skills/domain-derivation` | 域名派生与候选生成：按公共后缀列表定位可注册主体、后缀池分配与随机/均衡取舍、直接拼接或连字符、重复词尾与超长标签过滤、结果去重、xlsx/csv 另存与合并对照表；可注册性查询转 `domain-availability-check` | 域名派生、候选域名、加后缀、后缀池、品牌域名变体、批量生成域名、词尾叠字、重复域名、xlsx 批量加工、合并对照表 |
| `skills/domain-dns-troubleshooting` | 域名站点不可访问、`robots.txt` 打不开、NS 被重置、域名内部转移后失效、Cloudflare zone 显示 active 但公网解析不对的排查：批量公网 NS 审计与账号定位脚本（`ns_audit.py`、`openprovider_account_scan.py`）、注册局权威/RDAP、注册商内部转移与默认 NS 组、CF 激活缓存、本地/代理/DoH DNS 缓存与传播延迟（`dns_cache_lag`）、NS 恢复后验收、源站地域拦截与默认 UA 拦截、JS 挑战与拨测代理 502 误判；纯可用性查询归 `domain-availability-check`，代理选路归 `network-access`，浏览器 JS 挑战复核归 `resilient-browser-fetch` | 域名访问不了、站点打不开、robots.txt 打不开、解析失败、NS 被重置、NS 不对、批量 NS 审计、域名不在账号、内部转移、OpenProvider、Cloudflare active 但打不开、CF 520、DNS 缓存、传播延迟、DoH 缓存、代理 DNS、恢复后验收、JS 挑战、拨测误判、any_http、http_200 |
| `skills/csv-excel-conversion` | CSV/Excel 表格转换与补列：xlsx/xls/CSV/TSV 互转、多工作表拆分与合并、按映射补列/改既有工作簿、表格转 Markdown/JSON/JSONL，覆盖编码/BOM、分隔符、公式缓存、合并单元格、日期与长数字精度、大文件、CSV 注入与验收；自带 `table_convert.py` CLI（inspect/to-csv/to-xlsx/to-md/to-jsonl）；PDF/Word 提取转 MarkItDown，页面表格转卡片转 adaptive-responsive-guide | CSV 转 Excel、Excel 转 CSV、xlsx 转 csv、csv 转 xlsx、拆 sheet、合并 sheet、多工作表、表格转 Markdown、表格转 JSON、JSONL、编码、BOM、乱码、分隔符、GBK、UTF-8-SIG、长数字、科学计数、前导零、日期序列、公式缓存、合并单元格、CSV 注入、大文件、Excel 上限、table_convert、补列、改既有工作簿、写回原表 |
| `skills/image-processing` | 图片格式转换与压缩：批量转 WebP/AVIF/JPEG/PNG、等比缩放、清 EXIF/GPS、体积守卫与验收，覆盖图库归档、Web 静态资源、截图/文档；自带 `imgtool.py` CLI（inspect/compress）与 ffmpeg 备用路径，含质量分档、透明/动图/CMYK/假后缀与 MIME 坑；图片生成与视觉方向转 distinctive-design-director，截图验收转 frontend-qa，响应式 srcset 转 adaptive-responsive-guide | 图片压缩、图片格式转换、批量转 webp、webp、avif、jpeg、png、照片压缩、图库归档、节省空间、EXIF、GPS、ICC、透明图、动图、截图优化、批量缩放、imgtool、Pillow、ffmpeg、质量分档、假后缀、MIME |
| `skills/skill-authoring-sync` | 自定义 skill 真源、分发与跨机同步；核对/排查已有 skill 的真源、分发、同步与变更状态；第三方保持上游原样，现成 CLI 或独立 clone 精选链接，不保存同名适配版；调用方式与安装来源分开核对 | 新建/修改/安装/同步/核对 skill、真源、分发、排查、变更状态、上游原样、clone、精选链接、用户调用、模型调用、AGENTS.md 写作 |
| `skills/repo-gov`                     | 公开/私有仓库治理与安全提交：按用途选配治理文件（LICENSE、.gitignore/.gitattributes、CONTRIBUTING、SECURITY、行为准则与模板），README 内容与结构按 project-docs，新建项目把选定的开发共识与验证/资源边界落盘 AGENTS.md 或 CONTRIBUTING，存量/大型项目根入口列出开工必读、高频一致性与参考实现；提交前检查、密钥/大文件审计、生成物与采集证据外部化、历史重写、分支与评审保护、CI 与依赖/构建供应链控制、CI 状态与结论核对、CI 失败日志读取、GitHub/Gitee 远程仓库创建与 token 发现；应用架构转 swe-gov，文档内容转 project-docs | 初始化仓库、新建仓库、项目开发共识落盘、开发指导基线、开发指导入口、参考实现索引、远程仓库、GitHub、Gitee、token、凭据、LICENSE、许可证选择、SECURITY、CONTRIBUTING、.gitignore 基座、.gitattributes、CRLF、行尾警告、反复警告、行尾归一化、core.autocrlf、git add --renormalize、git check-ignore、cmd.exe、提交检查、CI、CI 状态、CI 结论、CI 是否通过、工作流结论、actions runs、CI 失败日志、Actions 日志、失败报告、日志读取、分支保护、供应链、审计密钥、README 治理、采集产物、证据外部化、运行证据不入库、filter-repo、历史重写、repo-gov、仓库治理 |
| `skills/swe-gov` | Web 应用与长期应用的工程治理：新建或早期项目开发共识与健康指导基线（按档位/形态选用并落盘单一入口）、存量或大型项目仓库内开发指导与一致性约定（根入口开工必读、高频红线、按钮/图标/表格与悬停交互偏好、参考实现与可执行检查）、从零规划的形态/选型/契约骨架、立项询问是否采用规格驱动，业务流程文档/SOP 转应用需求基线、非技术需求澄清、初步产品需求的用户任务、操作链与功能取舍，以及存量项目健康体检（含本机资源预算、重命令并发上限、开发反馈成本与开发指导一致性）、规范化缺口与纠偏路线图；覆盖跨模块约束、数据/状态归属、契约兼容、运行恢复、耗时/批量任务控制语义确认、产品度量、合规检查与维护、单文件/模块规模控制与超大文件拆分；局部接口设计归 codebase-design，术语/ADR 记录归 domain-modeling，差异评审归 code-review | 工程治理、新建 Web 应用、新建项目开发共识、开发指导、健康指导、最佳实践基线、仓库内开发指导、开发指导规范、一致性约定、开工必读、高频一致性、参考实现、图标体系、按钮体系、共享表格、悬停展开、交互偏好、重命令并发上限、资源预算、测试卡顿、CPU 跑满、立项询问是否采用规格驱动、规格驱动采用、业务流程需求、业务流程文档、SOP、需求具体化、非技术需求、需求基线、流程还原、权限矩阵、数据字典、验收基线、用户任务、操作链、功能取舍、误删、撤销、非目标、优先级、存量项目体检、健康检查、规范化、缺口检查、纠偏、整改路线图、技术选型、方案确认、候选评估、前后端分离、渲染方式、部署单元、项目骨架、共享契约、状态归属、兼容迁移、异步任务、SLO、恢复、暂停、停止、取消、强制停止、继续剩余、重试、重新开始、后端设计、数据模型、API 契约、鉴权、租户、缓存、幂等、产品度量、埋点、事件口径、合规检查、数据地图、技术债、文档生命周期、文档一致性、门禁设计、单文件规模、模块规模、文件行数阈值、超大文件拆分、代码规模控制 |
| `skills/tech-learning-research` | 话题系统讲解、调研与选型：先定产物、读者和成功判据，复用材料、按缺口取证再成文，按需核实工作机制；含指定模型/产品调研或对比报告、AI 协作适配与证据核验，详略与证据状态独立，核心缺证不确定推荐，可分离缺口交限定范围结果；保留报告交付确认；教学设计与编排归 learning-doc-design，检索执行归 agentic-web-search，模型评测口径归 llm-model-selection | 调研、调研报告、技术文章、笔记、方案比较、选型、指定模型调研、模型对比报告、AI 协作适配、AI 编码效率、做法盘点、工作机制、材料复用、证据缺口、限定范围、报告交付、research、comparison |
| `skills/markdown-style` | 通用排版正本：纯排版只改形式，写作/改写可复用规则而不套内容零改动门槛；外链与本地可导航地址统一用可点击 Markdown 链接，URL 模板/API 路径保留内联代码，链接标题写目的地或动作；行内代码按位置处理管道符（正文不转义、表格优先数字实体），并优先英文、保留原样引用，教材编号按出版与交叉引用需要例外保留；区分可复制命令与终端记录，图示按需选用与验证，不公开空候选清单；skill指令内容按仓库写作规范 | 排版、规范化、按规范整理、风格迁移、格式复用、加粗、标题、教材编号、交叉引用、列表、表格、代码块、行内代码、管道符处理、HTML 实体、表格单元格、复制命令、终端记录、Mermaid、图示选择、状态表、状态快照、本地链接、外链、可点击链接、内联代码链接、URL 模板、操作入口直达 |
| `skills/lightweight-app-builder`     | 模糊小工具需求落成轻量跨平台可交付程序：分诊代决策、用户任务链与功能取舍、形态判定、Python/TS 默认选型、复杂度预算与 AI 接手效率、打包签名分发、耗时/批量任务控制语义确认，六步流程；编译型按单文件/性能等硬约束例外，安装入口优先跨平台方式，与 repo-gov/swe-gov/ai-verified-delivery 分层组合，已有脚本的编写与重构规范转 scripting-best-practices | 做个工具、写脚本、小软件、CLI、桌面应用、立项询问规格驱动、用户任务、操作链、功能取舍、撤销、恢复、暂停、停止、取消、强制停止、继续剩余、重试、重新开始、优先级、技术选型、复杂度预算、AI 接手效率、跨平台选型、Python/TS 优先、Vue 3、安装入口按需、打包分发、轻量应用构建 |
| `skills/frontend-design`             | Web/桌面小工具界面设计：设计规格与设计稿、原型实现方式、交互链路、信息架构（IA）、对象模型、分类与标签、导航与查找路径、布局栅格、渐进式披露、轻量表单优先页内弹窗/抽屉（覆盖式/推开式）、UI 组件库/headless 原语/成熟库 vs 手写控件选型（先查专用入口，不默认造轮子）、行与条目快捷操作气泡、工具栏锚定气泡三段式与可选页签面板、组合框（可搜索/可输入）、项目 DESIGN.md 组件与参考实现索引、唯一图标/按钮/表格标准与悬停展开交互偏好、表格/类表格列表与既有组件复用、表格独立滚动视口（页面级分页表可选受控表内纵横滚动）、玻璃与模糊材质选型（浮条与二级菜单/锚定浮层可统一为同一毛玻璃定义、共享预设统一管理、可读性以用户验收为准、毛玻璃／半透明／Acrylic／Mica／Liquid Glass 与回退验证）、响应式、克制动效、耗时/批量任务控制语义确认、延迟状态与同源视觉验收（先复述理解并确认再改；滚动/吸顶后实际查看并排 sticky 对齐、同顶同高、边缘贴合无漏光，用户反馈先对频同一构建与状态）、DevTools 可检查性（语义 DOM、无全区域透明遮罩、事件委托与 elementFromPoint 验收）、可用性铁律，以及 React/Vue + Tailwind v4 设计系统落地；新建/改版/美化网页、组件、表单、表格/列表、仪表盘、落地页，或原型选静态 HTML 还是项目栈、做网页稿/原型稿，或增量新增/修改表格、类表格列表、导入预览、选择器、复用现有组件时使用，覆盖生成与交付验收两种模式；源码/配置片段展示也适用；后台控制台与表格/控制台列表同时加载 admin-console-design 并执行参考实现门禁；动效转 web-animation-guide，存量缺陷与 CI 门禁转 frontend-qa，响应式/窄屏转 adaptive-responsive-guide | 信息架构、IA、对象模型、分类体系、导航结构、标签、查找路径、卡片分类、树测试、可查找性、设计规格、设计稿、原型稿、网页前端稿、原型实现方式、原型选型、静态 HTML 原型、原型和框架选择、HTML 稿确认、交互链路、入口出口、状态矩阵、界面丑、布局乱、美化、适配手机、加载动画、文字/图标难辨、对比度、页面可读性、新建改版、交付验收、可用性、可用性测试、用户研究、用户群体、UX、国际化、i18n、本地化、RTL、locale、代码高亮、行号、源码片段、长行、favicon、页面图标、React、Vue、Tailwind、设计系统、组件变体、组件库选型、UI 组件库、shadcn/ui、headless 原语、造轮子、手写控件、代码块展示、组合框、combobox、可搜索选择、可维护性、页内弹窗、抽屉、覆盖式抽屉、推开式抽屉、分栏详情、减少页面跳转、新建批次弹窗、布局栅格、渐进式披露、列表密度、分页、搜索、长列表、Top N、查看全部、跨页选择、克制动效、玻璃材质、毛玻璃、玻璃拟态、Glassmorphism、毛玻璃性能对比、高斯模糊、纯半透明、背景模糊、背景滤镜、backdrop-filter、Aero、Acrylic、Mica、Liquid Glass、折射、减少透明、暂停、停止、取消、强制停止、继续剩余、重试、重新开始、可用性铁律、仪表盘、落地页、机制图、时序图、流程图、状态图、CI 门禁、参考实现索引、图标体系、按钮体系、悬停展开、点击固定、交互偏好、表格复用、弹窗子表、导入预览、参考实现、表格独立滚动视口、常驻滚动条、锚定气泡、三段式气泡、页签分组、行与条目快捷操作气泡、快捷操作气泡、悬停气泡、操作气泡、adaptive-responsive-guide、admin-console-design、动作审计、工作流审计、筛选回显、筛选联动、单一状态源、嵌入内容保活、iframe 重载、局部重绘、筛选保活、取舍论证、二级菜单毛玻璃、锚定浮层毛玻璃、衍生功能菜单、DevTools、开发者工具、检查元素、可检查性、透明遮罩、事件委托、elementFromPoint、source map、吸顶对齐、并排吸顶、漏光、滚动后状态、延迟状态、理解复述、同源验收、用户说没改进 |
| `skills/web-chart-design` | Web 图表设计与实现：图表选型、监控/趋势页信息层级、窗口/采样/桶宽语义与单触发器弹层选择（分组预设 + 手输）、每系列独立轴与分图/合图/柱状、ECharts 缩放/实时更新、响应式标签、可访问性与性能验收；含 React 双场景参考稿；通用页面设计转 frontend-design，存量 UI 缺陷转 frontend-qa，动画技术转 web-animation-guide | 图表、可视化、ECharts、Chart.js、Recharts、趋势图、监控图、时间轴、采样间隔、点数、图例、分图、合图、多轴、独立轴、柱状、dataZoom、实时刷新、图表卡顿、移动端图表、窗口手输、桶宽手输、桶宽预设、单位切换 |
| `skills/web-code-editor-selection` | Web 端代码阅读与编辑组件选型：先分「读/写/跑」三层判断该用静态高亮还是编辑器，在 Monaco／CodeMirror 6／Ace／Shiki／Prism 之间给唯一主选与回退，覆盖体积预算、移动端可用性、LSP 接入、diff 审阅、沙箱执行与懒加载集成；只读排版与配色归 frontend-design 的 code-display，整体技术栈归 swe-gov | 代码编辑器选型、webui 代码查看、代码编辑、代码高亮、Monaco、CodeMirror、Ace、Shiki、Prism、体积预算、首屏过大、移动端编辑器、LSP、diff、在线运行、沙箱、懒加载、按需加载 |
| `skills/settings-panel-design` | 设置页/设置面板的 VS Code 式标准：分类树、搜索与筛选、单节内容、设置项行、即时保存/失败回滚重试/恢复默认、已修改筛选、空/无结果与窄屏分类选择器；含观察记录、截图存档、可运行静态原型与 React 适配层；通用页面与令牌归 frontend-design，后台控制台外壳转 admin-console-design，窄屏实现转 adaptive-responsive-guide，存量缺陷转 frontend-qa | 设置页、设置面板、偏好设置、设置工作台、配置页、设置分类树、设置搜索、设置筛选、已修改、仅已修改、恢复默认、即时保存、保存失败回滚、重试保存、设置项、设置导航、VS Code 设置、观察截图、设置原型 |
| `skills/date-time-picker-design` | 日期时间选择器设计与 React/Vue 选型：单值/范围/预约三类交互模型及内嵌日历、紧凑筛选、滚轮、仅时间、月季年粒度变体，成熟组件对比（含 shadcn/ui、HeroUI 与 Element Plus、Naive UI、Ant Design Vue、VueDatePicker、VCalendar、Vant），清除动作、键盘焦点、时区、校验与窄屏验收；附九份可切换 HTML 稿（每稿内可切复刻稿/React 真实组件/Vue 真实组件，标注来源库）、按库代码示例，含零依赖原生输入兜底；通用表单与视觉系统归 frontend-design，窄屏实现细节归 adaptive-responsive-guide | 日期时间选择器、日期-时间选择器、日期选择器、时间选择器、时间控件、DateTimePicker、RangePicker、日期范围、起止时间、预约时段、排班、订会议室、内嵌日历、仅时间、滚轮选择、月季年粒度、原生输入、datetime-local、Ant Design、MUI X、Mantine、shadcn/ui、HeroUI、react-datepicker、DayPicker、React Aria、Vue 日期选择器、Element Plus、Naive UI、Ant Design Vue、VueDatePicker、VCalendar、Vant |
| `skills/frontend-qa`              | 存量 UI 缺陷诊断与视觉验收(Web 页面与桌面 GUI 窗口)：按项目入口开工必读与一致性约定检查，Playwright 用户流程、关键态视觉判断、对比度与可读性、溢出/CLS、渲染可见性与资源就绪检查及 DoD CI 门禁；覆盖桌面 GUI 窗口(Tkinter、Qt、WinForms、WPF 等)的按钮文字裁切/遮挡、控件挤压、日志/滚动区消失、最小尺寸与高 DPI 布局回归，含真实入口窗口截图、ImageGrab/PrintWindow 取舍、控件请求/实际尺寸几何断言与焦点提示识别；含构建更新后旧客户端白屏与懒加载 chunk 404/动态导入失败诊断；浏览器截图工具和浏览器操作复用 browser-automation，桌面窗口不套用浏览器工具；测试用例与回归体系转 web-app-testing，构建体积/分块警告转 frontend-build-performance | 布局溢出、弹窗关闭、焦点回归、对比度、页面可读性、项目入口、开发指导、参考实现绕过、交互偏好、悬停展开、UI 截图验收、Agent 视觉理解、Playwright 流程验收、axe、DoD、CI 拦截、构建更新白屏、旧标签页空白、chunk 404、动态导入失败、预加载失败、ErrorBoundary、渲染可见性、滚动揭示内容不可见、入场动画隐藏、内容不显示、图片404、资源4xx、桌面窗口、桌面 GUI、窗口截图、Tkinter、Qt、WinForms、WPF、按钮文字被遮挡、按钮文字裁切、控件挤压、日志区不显示、最小尺寸布局、高DPI缩放、控件几何断言、焦点框 |
| `skills/frontend-build-performance` | 前端构建体积与首屏性能：chunk/500 kB 警告、首屏 JS、路由/交互懒加载、代码分割、gzip/brotli、阈值决策与真实浏览器前后对照；UI 视觉验收归 frontend-qa，测试体系归 web-app-testing，浏览器操作归 browser-automation | 构建超过500kB、chunk过大、bundle太大、首屏慢、Vite、Rolldown、懒加载、拆包、代码分割、gzip、brotli、压缩、性能预算、LCP、点击到内容、阈值调高、首屏接口慢、接口并发、同步阻塞、事件循环、Promise.all |
| `skills/browser-automation` | 本地浏览器与工具预检、路径定位、浏览器操作方案及测试运行器决策；指导交互、等待、下载与会话所有权，区分新建实例、接管已登录会话与托管浏览器，给出只读发现和含总期限/进程树回收的托管截图，保留旧 QA 截图 CLI 委托 | Chrome/Edge/Chromium、浏览器在哪、安装路径、Scoop、便携浏览器、普通浏览器与 Playwright、Puppeteer、Selenium、MCP、工具/框架选型、浏览器自动化、CDP、远程浏览器、接管已登录会话、扩展 relay、真实浏览器扩展、OpenCode browse、browse pair、browse 配对、浏览器归属、shot-quick、shot_scroll、截图卡住、进程残留、资源回收 |
| `skills/browser-design-observation` | 用真实浏览器观察需登录或真实交互才可见的线上界面并转成设计依据：接入扩展 relay/browse，定位隐藏弹窗与微小触发区，处理 Canvas/虚拟表格与坐标探测，记录状态与交互语义，按红框/马赛克区分对齐、可自建与忽略项，清理标签与付费墙止损；工具用法按 browse，会话与通用操作按 browser-automation，设计落地按 frontend-design | 参考在线表格、在线表格表头筛选器、WPS 筛选面板、观察已登录页面、用浏览器插件看设计、看竞品界面、browser design reference、隐藏弹窗、Canvas 应用、截图拆解、交互状态梳理、设计参考观察 |
| `skills/web-app-testing` | Web 测试覆盖、断言、真实 API/存储与浏览器回归、隔离、执行效率与 CI 维护：测试策略与套件健康度、进度/耗时输出、串行与并行对照、防劣化；可用的 tdd 管开发循环，code-review 管差异评审，ai-verified-delivery 管最终证据；共用计划不叠加流程 | 测什么、何时写测试、单元/组件/集成/E2E、Playwright、真实集成、Mock 边界、测试隔离、不稳定测试、测试提速、测试变慢、测试劣化、测试套件健康度、测试范围、进度输出、耗时统计、串行与并行对照、CI |
| `skills/arena-preview`               | arena.ai 项目包预览：解压指纹、后台运行、主题与核心文件分析、一屏预览报告；展示截图用于验收时转共用协议                                                                                                                                                                                     | 预览项目包、arena 交付、解压运行、主题分析、跑起来看看                                                                                                                                                        |
| `skills/distinctive-design-director` | 有辨识度的视觉方向与品味主导的点评打磨：外部种子发散、设计简报收敛、只看成品评审、删减去模板味；落地实现转 frontend-design，存量缺陷与验收转 frontend-qa；对比度与截图行为复用共用规范 | 设计灵感、审美方向、视觉风格、情绪板、视觉发散、界面点评、去模板化、去除AI味、design inspiration、UI critique |
| `skills/shell-pitfalls`         | 外壳执行与排障（PowerShell 5.1/pwsh 7、bash/Git Bash，cmd.exe 仅回退）：选壳、编码、退出码、启动/profile、引号与路径、管道输出；含提权/Start-Process 重定向子进程编码、按用户视角模拟按键复验 Tab 补全、读屏，以及模块安装/升级是否对用户生效；首次调用前加载，常规执行复用规则，原生 read 无需加载；编写脚本或 shell 函数前转 scripting-best-practices | PowerShell、bash、Git Bash、cmd、首次调用、合并预检、UTF-8、退出码、NoProfile、管道、中文乱码、BOM、引号、Junction、Start-Process重定向、UAC提权编码、提权子进程乱码、交互验证、Tab补全、按键注入、读屏、模块安装验收、升级生效、PSModulePath、真实窗口、共存干扰、ConPTY、MSYS、CRLF、winpty |
| `skills/agentic-web-search` | 联网搜索与证据核验：轻量入口，按主张覆盖而非按维度凑搜索，依据新线索或缺口迭代；网页正文提取优先htmlmini，内置webfetch失败/403/超时/空壳时加载network-access换路取证；保留次数、费用与限流边界；渠道鉴权失败或额度耗尽先问用户禁用或重配，不自行降级；复杂协议按需读，报告范围与交付归tech-learning-research | 联网搜索、轻量查询、证据覆盖、材料复用、独立来源、官方核验、费用授权、预算、429、多跳、迭代、交叉验证、webfetch 失败、Unable to fetch、渠道失效、凭据失效、额度耗尽 |
| `skills/harness-web-check`          | 模型在agent harness中的联网工具配置、实际下发与正确调用验收：区分配置/可见性/后端搜索/模型行为，分别核实工具入口、执行位置与底层搜索供应商；区分模型订阅、平台托管搜索与供应商原生工具，复用已有支持证据；先本地校验，不以收费请求试错；OpenCode优先、流程通用，按授权最小修复与复测；配置仅作本机案例，含换设备核对与免费账号/API key 代办边界；检索质量与网络选路分别归邻近skill | 搜索工具没配置好、联网工具检查、模型不调用搜索、假称已搜索、工具下发、模型/渠道切换后联网失效、搜索冒烟测试、harness搜索验收、设备本地配置、代办注册、API key 创建、托管搜索与CLI渠道归属 |
| `skills/web-animation-guide`         | Web动画技术实现：选型、示例、退出布局保持、叠层退出与延迟交接、中间帧验证、打断清理、兼容、性能与减弱动效；读取项目令牌，截图取景与查看复用共用协议；反馈目的与设计预算归 frontend-design，响应式布局归 adaptive-responsive-guide | web动画、WAAPI、滚动驱动、View Transitions、GSAP、reduced-motion、动效卡顿、叠层退出、退出后打开下一层、延迟动作、焦点交接 |
| `skills/adaptive-responsive-guide`   | 响应式专项：视口/容器阈值、流体排版、Flex/Grid、响应式图片、窄屏操作区收纳（精细 Priority+ 与按位置简化两档）、表格转卡片（自动响应式、共享视图切换或断点默认+手动覆盖、卡片简洁/详细显示与详情面板）、溢出与滚动、触控目标、深色与 reduced-motion 布局、范围化验收；纯视觉方向、存量深查、动效技术与页面整体设计分别归邻近 skill | 自适应、响应式、适配指南、媒体查询、容器查询、clamp、dvh/svh、按钮放不下、窄屏溢出、横向滚动、触控目标、操作区收纳、收纳优先级、Priority+、从右收起、表格转卡片、移动端卡片、视图切换、断点默认、手动覆盖、极窄视口、工具栏宽度分档、更多操作弹窗、卡片简洁详细、卡片详情面板、推开式抽屉、底部弹窗 |
| `skills/sticky-position`             | CSS`position: sticky` 粘性定位实现规范：三句心智模型、七种场景标准写法、六类失效根因排查、相邻吸顶栏无缝贴合与缩放细缝加固（共享高度变量、保留内部留白、2px 重叠底、双列遮挡）、并排吸顶入口对齐（共用 `top` 变量、同高、遮挡底吃满列间距与对侧左缘贴齐不漏光、真实粘住态两两量测与缩放验证）、横向滚动容器内表头吸顶（单轴滚动容器与回退）、常驻条互不遮挡（吸底表尾/批量条/滚动条/吸顶工具栏按实际矩形动态收口与视口预算）、sticky/fixed 选型、兼容降级与无障碍上线清单                                                                                                                                                     | 吸顶、吸底、吸附、置顶导航、表头冻结、粘性侧栏、分组标题顶走、层叠卡片、抽屉切侧栏、sticky 不生效/粘不住、滚动到某处停住、scroll-padding、overflow 劫持、单轴滚动容器、横向滚动表头、相邻吸顶栏、并排吸顶、常驻条互不遮挡、吸底表尾避让、滚动条收口、吸顶工具栏避让、吸顶不对齐、同顶同高、漏光、露底、吸顶细缝、缩放错位、真粘住态、诊断脚本、is-stuck 哨兵                              |
| `skills/ai-verified-delivery` | 规格/任务到最终证据的追踪、规划分层与执行账本、项目级规格驱动采用与补充引入触发、测试代码与门禁修改归属、风险等级与交付状态；新增功能模块实现前有设计说明和机制图，论证关键决策、替代方案、失败/回滚；复用已有 spec/工单与有效评审，不重建同义流程；维护共用视觉证据政策（含整页主要区域覆盖、渲染可见性与资源就绪），局部设计、访谈、测试和差异评审各归邻近方法 | 是否做完、证据不足、SDD、立项是否采用 spec、规格驱动采用、补采用、测试变更追踪、规划分层、执行账本、验收条件、交付定级、verify、DoD、RTM、视觉验收、整页覆盖、渲染可见性、资源就绪、发布恢复、设计说明、机制图、新功能模块、替代方案、失败回滚 |
| `skills/admin-console-design`        | 后台控制台设计与实现：默认沿用整体主题与页面结构，表格基础配置含表头排序与字段分隔线/可拖动列宽（基础表/紧凑表/表格式选择器与摘要同样默认复用共享表头/排序/列宽原语，仅固定只读摘要或固定顺序过程表等说明理由后关闭；无排序语义列保持普通表头不渲染假按钮），按需补列宽/列顺序（表头整格拖动 + 显示选项顺序列表）与列宽自适应（默认列宽/最适合列宽概念、显示选项每列/全部最适合、双击列宽分隔线自适应当前列、隐藏列/卡片/加载禁用说明）、撤销、导入校验与验收案例；附 CF 列表实况基线、共享吸底分页表尾 `TableFooter`（基础表起分页即复用，范围统计/每页条数/分页器 + 可选横向滚动条槽位）、多列分页表可选表格独立滚动视口（常驻纵横槽、横向槽随吸底表尾、纵向槽按表尾/批量条动态收口、视口高度预算）、表格搜索筛选排序形态与三档筛选标准套餐（普通标准默认 Excel 轻量版、双入口高标准 CF 完整版 + Excel 分层 AND/统一摘要/组件映射、仅 CF 完整版；明确字段/操作符/值条件行、草稿/应用、chips、窄屏两行布局与两风格共存边界；硬约束筛选回显/计数/单一状态源与反平铺空间控制：列表外入口筛选后表内显示可移除 chips、筛选后/全部计数与清除，同维度唯一状态源不得重复同字段 AND，即使仅 1–2 个字段也不把筛选摊开成工具栏/表头常驻下拉排，默认渐进披露、常驻只留轻量搜索/单一按需触发/生效 chips）、行操作列与快捷操作气泡（悬停/聚焦/操作按钮）、工具栏锚定气泡三段式与页签参考模式（筛选/显示选项）、表格选择作用域与跨页当前筛选结果（工具栏“选择范围”菜单、本页/筛选内/外计数、只读选择快照、精确选择与按需超限原因）、当前标签页选择持久化（版本化 sessionStorage 仅存稳定 ID、批量校验裁剪、失败保留重试）、批量浮条自适应收纳（宽容器行内动作、空间不足收进浮条内“更多”菜单）与窄屏紧凑摘要/按需动作菜单、二级菜单/锚定浮层毛玻璃（可与浮条统一单一定义；可读性以用户验收为准；共享预设）、表格/卡片视图切换、卡片简洁/详细密度与详情面板（宽屏推开式抽屉/窄屏模态底部弹窗）、工具栏按容器宽度分档与更多操作弹窗、表格组件复用与选型、功能目录、源码、依赖边界与快照，内部长任务控制语义确认、默认继承设计并接业务，标明参考缺口；项目根入口与 DESIGN.md 登记共享表格参考实现、交互偏好与例外，既有页面/弹窗内增量新增或修改表格、类表格列表、导入预览、选择器同样适用，动手前先读项目现有实现并以最接近的高质量参考实现为模板复用共享原语，禁止近似表格与一次性样式，交付前逐项量测表头、列宽与单元格内容边界；对比度与截图复用共用规范 | 后台面板、管理后台、admin、console、dashboard、侧栏折叠悬停、导航分组、路径路由、表头型数据呈现、ARIA table、表格加载模型、列表密度、长列表收敛、分页、吸底表尾、TableFooter、表格独立滚动视口、常驻滚动条、滚动条避让、概览 Top N、表格搜索、筛选、排序、faceted filter、Excel 表头筛选、表格组件、组件复用、表格复用、弹窗子表、导入预览、参考实现、单元格截断、TanStack Table、完整数据网格、列表编辑批量、暂停、停止、取消、强制停止、继续剩余、重试、重新开始、列顺序、表头拖动、列宽自适应、最适合列宽、默认列宽、双击列宽分隔线、局部更新、设置页、向导、行操作列、行快捷操作气泡、悬停气泡、操作气泡、气泡菜单、锚定气泡、三段式气泡、页签分组、Cloudflare-inspired、筛选器共存、筛选标准套餐、双入口筛选、Excel 轻量版、仅 CF 完整版、筛选回显、筛选联动、单一状态源、筛选后计数、清除全部筛选、反平铺、渐进披露、空间控制、选择范围、跨页选择、当前筛选结果、选择作用域、仅选当前筛选结果、动作上限气泡、卡片显示模式、简洁详细、卡片详情面板、推开式抽屉、工具栏分档、更多操作弹窗、当前标签页选择持久化、sessionStorage 选择恢复、批量浮条自适应收纳、浮条更多菜单、批量模式、复选框显隐、手机端批量浮条、紧凑摘要、按需动作菜单、表头排序基础、基础列宽、共享表头复用、非排序列假按钮、项目入口登记、参考实现登记、交互偏好、悬停展开、二级菜单毛玻璃、锚定浮层毛玻璃 |
| `skills/table-design` | 共享表格套件（table-kit-*）与四档表格规范的精简操作规则：档位选择、共享原语复用、精确列宽与填充列、选择作用域与批量模式、复选框显隐、批量浮条自适应收纳、吸底避让、筛选单一状态源、浮层回退、卡片视图、语义令牌与宿主边界；完整规范与验收以 admin-console-design 为准，不含通用页面设计或后端 | 表格设计、table-kit、table-kit-ui、四档预设、基础表、查找表、操作表、工作台表、表格组件复用、精确列宽、填充列、选择作用域、批量模式、复选框显隐、批量浮条、自适应收纳、更多菜单、筛选单一状态源、吸底表尾、浮层回焦、卡片视图、语义令牌、表格评审 |
| `skills/npm-publishing` | npm 包公开发布与持续发布：免费渠道与 scope 选择、包级 README/LICENSE 与元数据、公开 README 面向外部读者（去除原宿主项目、迁移史与内部消费细节，可选应用案例板块）、pnpm workspace 打包与依赖顺序、2FA/OTP 与 staged publishing、GitHub Actions Trusted Publishing/OIDC 与 provenance、自动审核等待、发布后干净消费者验证、本地 vendored tarball 缓存刷新；仓库治理与 CI 通用控制归 repo-gov | npm 发布、npm publish、首次发布、公开发布、scope、组织名不可用、无作用域包、package.json 元数据、包级 README、LICENSE、workspace:*、pnpm pack、tarball、2FA、OTP、EOTP、staged publishing、npm stage、自动审核、Validating、Trusted Publishing、OIDC、provenance、attestations、发布工作流、GitHub Actions 发布、vendored tarball、pnpm 缓存、公开 README、外部读者、去除原项目、迁移史、应用案例、发布后验证 |
| `skills/skill-patcher`               | 存量 skill 实战补丁：把真实漏验、误判或执行失败修成增量条目；一般写作审查按编写入口，内容与语言复用仓库规范                                                                                                                                                                                 | 实战复盘、修补 skill、真实逃逸、补丁措辞审查、去污染、项目无关性、脱离上下文可读、补丁自洽 |
| `skills/reference-to-skill`          | 一份或多份资料（文档/规范/报告）提炼成 skill：贡献比较、证据分类、目标审查、冲突裁决、规则落点与验证；支持建议、新建和改进，含是否值得沉淀的判断；本地提炼聚焦能力本身，不默认保留来源与指纹                                                                                                                                                       | 多文档提炼、单份资料转 skill、提取精华、参考资料转 skill、是否值得做成 skill、给 agent 的指南、对比报告完善 skill、规则整合、reference to skill                                                                                                                      |
| `skills/llm-model-selection`         | 大模型资讯与选型服务：一手公告→定价页→独立评测三层核验，区分「已发布/可用」、厂商自报与独立复测、跨基准版本比分；覆盖指定模型深度调研/对比报告（尤其新发布模型），先填来源矩阵与渠道覆盖表（官方模型与定价页、模型级/编程 agent/领域任务/偏好 Elo 独立评测、系统卡、二手线索）再列思考强度/effort 档位表（默认档、各档分数、每任务成本、耗时、缺失档位）；选型先定任务形态/使用方式/成本口径/约束，再分模型级与 agent 级证据取数，问性价比给帕累托前沿而非单一名次；含 effort 档位、per-task 成本、开放权重、场景映射、输出模板；覆盖 Artificial Analysis、ModelDial、Terminal-Bench、SWE-bench、Arena/Elo 类榜单的口径与取不到时的替代路径；接入供应商归 opencode-provider-config，Codex 目录归 codex-model-config，单个事实核验归 agentic-web-search，成文交付归 tech-learning-research | 最新模型资讯、最近有什么新模型、新版本怎么样、模型发布、模型动态、指定模型调研、模型调研报告、模型对比、新发布模型、模型选型参考、选型、模型选型、哪个模型好、值不值得用、性价比、最划算、帕累托前沿、per-task 成本、每任务成本、榜单怎么读、Artificial Analysis、AA 榜单、ModelDial、Terminal-Bench、SWE-bench、Coding Agent Index、Intelligence Index、Arena、LMArena、Elo 榜、arena.ai、effort 档位、思考强度、推理档位、思考档位、档位对比、开放权重、自托管、评估报告解读、benchmark 判读、Cloudflare 封禁 |
| `skills/code-comments`              | 代码与配置注释编写、精简和审查：接口契约、实现意图、配置决策、工具指令、跨文件关联及维护条件；附Python docstring与Nginx示例 | 注释最佳实践、补充注释、清理冗余注释、过时注释、文档字符串、docstring、TODO、noqa、检查豁免、配置注释 |
| `skills/codex-model-config`          | Codex 接第三方/自定义模型：建 profile、写模型目录、窗口档位与工具字段；排查 web_search 不下发、模型不调用搜索与工具行为异常（独立仓库，submodule 引用） | 接模型、自定义模型、第三方模型、model_providers、models.json、context window、profile、codex config、web_search 不生效、模型不调用搜索、搜索工具不下发、standalone web.run |
| `skills/network-access`              | 外链抓取、下载与Git远端操作前选路：内置webfetch失败/403/超时/空壳时也先加载判定路线与失败类型；普通网页稳定可直连，国内Google／OpenAI与已知不稳站点优先代理，小页面直连约3–5秒仍无有效响应时考虑改路；GitHub按资源类型选已核验镜像／加速、代理或稳定直连，镜像失效时按资源类型更换并复测，私有资源不交公共加速、推送走原站；按需读登记与同站观测，失败分流、包／浏览器下载、大文件多连接与依赖安装分诊下沉参考；本机源/镜像配置体检默认离线，`--probe` 才有界探测；mihomo／Clash 客户端可做多实例枚举、只读配置与节点/分组体检（`--delay` 才出网） | 网络选路、稳定直连、慢直连、3–5秒、代理、GitHub、镜像加速、镜像可用性、镜像失效、更换镜像、镜像健康检查、代理可用性、Google、OpenAI、webfetch 失败、Unable to fetch、超时、403、5xx、429、Git、git clone、git fetch、git pull、git push、推送走原站、依赖下载、大文件下载、多连接下载、aria2c、依赖冲突、pip安装失败、包管理器失败、scoop安装失败、uv、conda、pipx、工具链选型、wheel、PEP668、浏览器制品、本机镜像配置、网络体检、npm registry、pip 索引、部署前网络检查、mihomo、Clash、Clash Verge、多实例、listeners、节点池、代理分组、订阅到期、external-controller、节点延迟、代理体检 |
| `skills/opencode-provider-config`    | 第三方/官方 API key 型 AI API（含 Google AI Studio）接入 OpenCode V2 及已有模型参数补全/审查：拉目录、核实模型规格与已知渠道差异，映射输入输出模态、工具、思考等级/预算与 variants、上下文/输入/输出上限；思考档位按上游公开完整集合配置，缩减依据见 references/model-parameters.md；多源脚本仅作线索，不猜填未知规格；写 providers、选 Responses/Messages 协议、持久化密钥与服务端代理（`HTTP_PROXY`/`NO_PROXY`、状态检查/设置/移除、走代理不生效排查，脚本 opencode_proxy.py），按运行模式做一次性代理覆盖（`--standalone`/`serve`/`--server`），分开目录校验与按授权真实验证；搜索工具调用验收归 `harness-web-check`；细节见 references/ 下的 model-parameters、service-env、protocols、official-providers | 接入 opencode、自定义供应商、provider、中转站、NewAPI、第三方模型、模型参数、capabilities、模态、工具调用、reasoning、思考等级、effort、budget、variants、上下文窗口、limit、/v1/models、model_info.py、opencode_proxy.py、models.dev、baseURL、service set env、Responses、Messages、协议切换、走代理、HTTP_PROXY、HTTPS_PROXY、NO_PROXY、代理不生效、代理状态检查、移除代理、`--standalone`、`--server`、`serve`、私有服务、一次性代理覆盖、不走代理、HPPTS_PROXY、地区限制、Google AI Studio、Gemini 免费档、GEMINI_API_KEY |
| `skills/opencode-session-data`       | OpenCode 本地会话历史查询、清理与迁移：跨工作目录列出或检索会话（标题与正文），按目录/项目/时间过滤，定位来源目录与子会话；`session-prune` 按时间预览/删除/归档，`session-search` 检索；含 `/api/session`、WebUI 与只读 SQL；配置与插件不在范围内 | 历史会话、全部会话、跨项目搜索、会话在哪个目录、opencode.db、session_v2、session_message、导出会话、迁移会话、清理会话、保留策略、session-prune、WebUI 会话列表 |
| `skills/context-checkpoint` | 长任务与复杂任务的上下文自主管理：项目开发或多阶段任务开场加载（不立即压缩），在可验证阶段完成、阶段结果已提交或验收通过且继续下一阶段时，主动写自包含检查点并压缩旧上下文，避免不知不觉接近窗口上限；含触发信号、检查点结构、OpenCode `context_checkpoint` 工具调用、压缩后继续、无工具回退与长任务节流；`references/alternatives.md` 汇总本会话讨论的 DCP、Magic Context、opencode-handoff、Claude Code、OpenAI Agents SDK 等方案对比；不相关任务的新会话切换由用户决定 | 上下文管理、项目开发开场、多阶段任务、阶段结果提交、验收通过后继续、上下文快满、主动压缩上下文、compact、checkpoint、context compaction、长任务上下文、复杂任务、阶段边界、检查点摘要、上下文太重、context window、压缩后继续、方案对比、handoff、DCP、Magic Context |
| `skills/mermaid-render-fix`          | Mermaid 渲染失败诊断与修复：提块复现 Parse error、修节点引号与转义、mmdc/kroki 复验回写；含规范化/兼容性体检（按最低目标版本选写法，象限图与架构图非 ASCII 文案引号、缺箭头、坐标越界、版本下限）；语法正本走 markdown-style | mermaid 渲染失败、Parse error、got SQS、图挂了、节点方括号、修图、复验、检查 mermaid、规范化 mermaid、兼容性、象限图报错、架构图报错、Lexical error、Unrecognized text |
| `skills/user-profile`                | 个人高频默认值：非平凡任务先复述理解并等用户确认再动手；视觉反馈先确认双方看同一最新构建/同一视口滚动状态，复现并标注证据、对齐“指的是哪一处”后再改，用户说没改进即停止微调重新对齐；常驻服务交付验证（用户实际入口重启、页面走查，临时端口不算）；本地开发免密优先（默认回环免密，强制密码时提供仅回环绕过）；新功能模块设计先行（设计说明 + Mermaid 机制图，确认后实现）；界面线框与原型实现按项目需要选择（一次性用独立静态 HTML，演进型或已有前端栈复用项目栈）；多 agent 并发与用户并行编辑；搜索渠道顺位（Tavily 通用首选 → harness 内置搜索 → anysearch 垂直备用 → 供应商托管搜索兜底），含多通道按任务分工、可用性判定与回退边界、失效渠道先问后禁用；配置只作本机案例，托管搜索不静默切换，行为约束不冒充配置硬禁用；含日志与记录专门目录、Windows shell、路径、Git 远程 HTTPS 优先（SSH 为候选）、远程仓库凭据发现、仓库与证据边界（采集/运行产物不入库、证据外置）和自建工具版本偏好；Node 项目包管理器（优先 pnpm、缺 pnpm 先推荐安装、不默认改用 npm），安装前先读 packageManager/engines/锁文件；新增脚本或模块/profile/rc 中的 shell 函数前读取脚本规范，以及 skill 使用反馈（低效时提修补建议、用户确认后再改）、方向不明时先询问进展方向不长时间无谓猜测（用户要求探索时除外）和决策提问优先给选择题（A/B/C…），由全局 AGENTS.md 在会话动手前加载；领域细则与跨任务授权各归其入口 | 常驻偏好、个人默认值、user-profile、全局偏好、动手前加载、理解复述门、先复述再动手、确认理解、视觉反馈、同源对频、标注截图、旧构建、用户说没改进、常驻服务验证、实际入口、8765、重启验证、页面走查、临时端口、新功能模块设计先行、设计说明、机制图、Mermaid、时序图、流程图、状态图、界面线框、原型实现、静态 HTML 原型、原型稿、搜索渠道、渠道顺位、多通道分工、回退边界、Tavily 通用搜索、harness 内置搜索、anysearch 垂直备用、托管搜索兜底、设备本地配置、Windows shell、路径、Git 远程 HTTPS 优先、SSH 候选、远程仓库凭据、采集产物、证据外置、运行产物不入库、仓库边界、日志记录目录、专门目录、日期版本、skill 使用反馈、修补建议、选择题、需求确认、多 agent 并发、并行编辑、保留并行改动、Node 项目依赖、pnpm 优先、packageManager、engines、锁文件、缺 pnpm、不默认 npm、本地开发免密、强制密码、仅回环绕过、减少无效猜测、积极询问进展方向、探索例外 |
| `skills/note-blog-archivist`         | 经验结论沉淀到本地笔记/博客仓库：定位笔记总目录、复用现有文档最小追加或按目录规则新建，省去手动归类；仅接单份已定稿内容，原始讨论先经 doc-rewrite-review 综合                                                                                                                                                                                                                   | 存笔记、记一笔、沉淀经验、放到博客、经验库、归档笔记、笔记分类、并进现有笔记 |
| `skills/resource-inventory`          | 本机资源体检与复用：一次聚合系统版本与架构、CPU/GPU/内存/磁盘、当前会话环境、运行时版本、Python 解释器与引擎层、浏览器候选、代理环境变量/登记/实际入口、源/镜像配置（pip/uv、npm/pnpm/yarn、conda、git、浏览器制品）、项目已有测试与包管理工具及已装证据；基础环境与运行时由本脚本探测，领域检测仍属各域 skill，避免重复安装和环境误判 | 本机有什么、环境探测、资源全景、系统版本、CPU、GPU、CUDA、内存、磁盘、Apple Silicon、WSL、容器、避免重复安装、Python 环境在哪、浏览器在哪、代理入口、镜像配置、npm registry、pip 索引、部署前网络体检、测试栈、换机器排查 |
| `skills/nodejs-runtime-setup`        | Node.js 运行时与 pnpm 安装，以及项目安装依赖前的包管理器确认（packageManager/engines/锁文件、npm vs pnpm）：按单版本、多版本、团队锁版本选默认方案（官方安装器/winget、fnm、nvm-windows、Volta），区分二进制镜像、registry 与独立下载，给失败模式与回退；覆盖 PATH 冲突、符号链接权限、Corepack 移除后的 pnpm 安装与 EPERM；依赖镜像选路归 network-access | 安装 Node、装 Node.js、node 版本、切换 Node 版本、fnm、nvm-windows、nvm、Volta、pnpm 安装、pnpm 缺失、项目依赖安装、包管理器确认、packageManager、engines、锁文件、npm vs pnpm、corepack 不存在、Node 26、Windows 装 Node、国内镜像装 Node、PATH 多个 node、符号链接 1314、npm EPERM |
| `skills/python-runtime-setup` | Python 运行时与 uv 环境：全局 uv 工具 + 全局缓存 + 每项目解释器/venv/锁文件分层；覆盖 uv 是否全局可用、安装/PATH/多份来源、uv.lock/uv sync/uv run、--locked/--frozen、缓存复用与清理、uv tool/uvx、PEP 723 与 CI，以及 ruff/pyright/mypy/pytest 的项目内与全局安装、国内源配置；镜像/下载失败归 network-access，脚本编写归 scripting-best-practices | 安装 Python、安装 uv、uv 全局、uv 不在 PATH、python -m uv、多个 uv、uv.lock、uv sync、uv run、--locked、--frozen、uv python pin、uv tool、uvx、PEP 723、依赖复用、uv 缓存、硬链接、venv、conda、PEP 668、Python 版本切换、CI uv、安装 ruff、安装 pyright、mypy、uv add --dev、uv tool install、国内镜像、UV_DEFAULT_INDEX、pipx |
| `skills/windows-ssh-server` | 把 Windows 配成 SSH 服务端并排障：可选功能与 Win32-OpenSSH 两条安装路线、服务自启与注册丢失重建、防火墙端口同步、密码/公钥认证、按 `AuthorizedKeysFile` 生效值（含 `Match` 块与 `Include`）核对管理员/用户公钥路径、`administrators_authorized_keys` 与 ACL、`Match` 块作用域、默认 shell 注册表与跳转路径、非默认端口与 WSL 抢 22、`sshd.log`/`sshd-session.log` 定位；含 UAC 提权执行、非管理员 Unknown 解读与重定向日志编码注意事项；附幂等部署、只读诊断与卸载脚本；仅作客户端、端口转发方案归邻近能力 | Windows 当 SSH 服务端、sshd、OpenSSH Server、可选功能、ADDLOCAL=Server、administrators_authorized_keys、icacls、免密登录 Windows、AuthorizedKeysFile、sshd -T -C、Match Group administrators、Match 块被注释、DefaultShell、pwsh、改端口 22022、WSL 占用 22、BN_init、no hostkeys、sshd-session.log、连不上、密码总是不对、事件日志为空、服务未注册、sc query 1060、服务注册丢失、卸载 sshd、PurgeData、UAC提权、非管理员Unknown、提权日志乱码 |
| `skills/cross-platform-binary-deploy` | 跨平台 CLI 二进制部署：按 OS/架构映射 release 资产、校验 SHA-256、安全解压、原子替换、PATH、版本固定与回滚；先判断何时改用包管理器，下载选路归 network-access | 二进制部署、release 资产、跨平台安装、GitHub Release、固定版本、SHA-256、校验、解压、原子替换、PATH、升级、卸载、回滚、无包管理器、包管理器版本旧 |
| `skills/audio-stem-separation` | 歌曲人声/伴奏分离与精剪：先按源带宽、硬件与用途选 A/B/C 套餐（试听/标准/高质量），再走对应流程；Demucs 两轨/多轨模型选型与现状核对（BS-RoFormer/SCNet 等按公开 SDR 与本机 A/B 选）、离线模型仓库绕过 HuggingFace、ffmpeg 静音裁剪与伴唱/衬腔段精剪（cut 改时间轴 / mute 保留对轨）、Apple Silicon MPS/MLX 与 CPU/CUDA 耗时取舍、分离前的源品质核验（频谱悬崖、假无损、有效带宽）；三平台安装与依赖坑见 references | 提取伴奏、去人声、人声分离、BGM、karaoke、卡拉OK、Demucs、htdemucs、BS-RoFormer、RoFormer、SCNet、SDR、模型选型、套餐、试听档、标准档、高质量档、MLX、MPS、剪掉空白、静音裁剪、伴唱、衬腔、Vocalise、Vocable、背景人声、人声精剪、时间轴、cut map、对轨、ffmpeg 中置相消、真无损、假无损、320k、码率虚标、频谱、带宽、音频概念、LUFS、dBTP、SDR、实时倍率 |
| `skills/code-size-metrics` | 仓库代码规模统计与报告：先定范围与行口径（物理行/空行/注释行/代码内容行，源码/文档/配置/数据/锁文件），再用 tokei、scc、cloc 或自带脚本统计语言与目录分布，交叉核对并解释差异；含先探测本机包管理器/代理/镜像与下载速度、官方 Releases/官网下载、包管理器选择、报告模板与复现命令，不用 LOC 给质量打分 | 统计代码行数、代码量、代码规模、LOC、多少行代码、行数报告、语言占比、目录分布、tokei、scc、cloc、注释行、空行、物理行、锁文件、生成代码、交叉核对、安装方式、GitHub Releases、官网下载、winget、brew、apt、cargo、没有包管理器、下载速度、代理、镜像、Scoop、包管理器选择 |

> 约定：`SKILL.md` 头部的 `description` 是 agent 侧的触发依据；上表是给人看的检索入口，两处语义保持一致，改 skill 时同步更新。

## 插件目录（检索入口）

真源布局：`plugins/<plugin-name>/`（一个目录一个插件，**入口必须是包根目录的 `index.ts`**）；
`scripts/link-plugins.ps1`（Windows，Junction）/ `scripts/link-plugins.sh`（Linux，symlink）
链接到 `~/.config/opencode/plugins/<name>`，OpenCode 自动发现该目录下的插件包。
装载规则（入口文件、发现路径、静默失败）、验证方法与"插件 vs skill"分工见
[插件制品](docs/plugins.md)。

| 插件目录                             | 一句话说明                                                                                                                                                                                                                        | 关键词 / 何时用                                                                                                                        |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `plugins/opencode-session-search`    | OpenCode TUI 插件：`/session-search` 打开跨项目会话检索，标题与正文来自 `session-search` CLI，选中后直接跳转，不提交提示词、不调用模型；CLI 不可用时退化为服务端标题检索 | 会话检索、历史会话、跨项目搜索、TUI 插件、/session-search、session-search、正文搜索、跳转会话、无模型 |
| `plugins/powershell-encoding-guard` | 把 `skills/shell-pitfalls` 的机械步骤前置到 OpenCode 的 shell 钩子：Windows + PowerShell 自动前置编码语句与 `PYTHONUTF8=1`；原生命令输出经文本层时只写诊断日志、**默认不改写工具输出**（追加提示需显式开 `appendNote`）；判断类规则仍由 skill 负责；自带诊断通道，确认当前会话是否被覆盖 | PowerShell 编码、乱码、shell 钩子、OpenCode 插件、编码前置、原生命令管道、PYTHONUTF8、native 输出落盘、诊断通道、location 路由、热重载、重复装载 |
| `plugins/context-checkpoint` | 给 OpenCode 模型提供 `context_checkpoint(summary)` 工具：在长任务阶段边界保存模型自写检查点摘要并请求原生会话压缩，`compaction` 钩子用该摘要替代默认摘要生成；带 TTL 与热重载共享、诊断日志；何时调用和摘要规范由 `skills/context-checkpoint` 维护，不自动换会话 | 上下文检查点、context_checkpoint、主动压缩上下文、OpenCode 插件、compaction hook、检查点摘要、阶段边界、长任务上下文、上下文快满、context window |

## 维护文档

- [仓库维护入口](AGENTS.md)：供代理读取的短入口。
- [全局 AGENTS.md 真源](config/global-AGENTS.md)：会话入口、跨任务协作与授权底线；个人工具默认由 `user-profile` 维护，领域细则留在对应 skill。新机恢复与本机合并见下文，链接脚本不覆盖各 harness 的 AGENTS.md。
- [WSL 复用 Windows 侧 OpenCode 配置](docs/wsl-opencode-reuse.md)：完整配置（含模型配置）在 WSL 侧的复用范围、方式选型、密钥红线与验证（复用后默认不测活）；skill 分发仍走链接脚本。
- [OpenCode 本机配置丢失与恢复](docs/opencode-config-recovery.md)：`cli.json`、`plugins/`、`AGENTS.md` 被环境重置或误删后的真源对照、备份位置、恢复命令与验证；按缺失范围最小恢复，禁止删除或重建整个配置目录；避免把最小默认 `cli.json` 写回仓库。
- [OpenCode 更新失败排查](docs/opencode-update-troubleshooting.md)：`opencode upgrade` 等更新失败时的 npm 镜像同步滞后诊断、`ETARGET` 处理、一次性官方源安装、运行中服务仍为旧进程的验证与重启边界；含 2.6.6 发布当天的实测案例。
- [Skill 仓库治理](docs/skill-governance.md)：规则归属、职责划分、变更流程与分级验证。
- [Skill 依赖声明与部署基线](docs/skill-dependencies.md)：`dependencies.json` 格式、检查命令与新机推荐依赖。
- [第三方 skill 推荐名单](config/third-party-skills.txt)：上游仓库、固定版本、升级保留文件；实体不入本仓库，部署时询问，按需同步。
- [独立 clone 的上游 skill](docs/upstream-skills.md)：Matt 方法/入口与 Scrapling 采集库 skill 的原样管理、精选链接、新机恢复与更新；不与 CLI 或旧安装器重复接管。
- [插件制品（OpenCode 插件）](docs/plugins.md)：插件真源布局、链接分发、装载规则（入口文件/发现路径/静默失败/全局键占用/location 路由）、通用验证清单与 skill 分工。
- [WorkBuddy 适配](docs/workbuddy.md)：能共用与不能共用的公共位置、国际版/国内版配置目录、部署与验收、元数据与调用差异、已知限制。
- [Skill 内容与语言规范](docs/skill-content-guidelines.md)：约束强度、正文与参考落点、指令措辞、术语、例子和写作复核。
- 变更历史：直接看 `git log`；本仓库不维护独立 CHANGELOG，提交信息按 Conventional Commits 记录目的与影响。
- [Skill 编写、提炼与维护协作](docs/skill-authoring-workflow.md)：`reference-to-skill`、社区版 `skill-creator`、`skill-patcher` 与 `skill-authoring-sync` 的职责、引用方式和维护取舍，含社区版/系统版区分与验证边界。
- [Skill 触发评测](skills/skill-authoring-sync/references/trigger-eval.md)：正负例取样、子代理判定 prompt、判据、记录格式与案例库；改 description 时使用。
- [Skill 行为冒烟场景](tests/smoke-scenarios.md)：高频 skill 的任务原话、期望行为与上次通过日期；查规则是否被采纳，与触发评测分工。
- [Skill 编写参考（格式、元描述与多 skill 冲突）](docs/skill-authoring-reference.md)：公开规范与客户端实现汇总、description 写法与触发评测入口、职责矩阵与冲突处置、保存位置、跨平台与评测指标；非规范正本。
- [skill-up 行为评测试点](docs/skill-up-pilot.md)：范围、用例、验收与决策规则；未纳入默认流程。
- [核心方法与测试的职责边界](skills/web-app-testing/references/skill-boundaries.md)：需求、建模、模块设计、开发循环、代码评审、测试与交付各自的维护位置；按需组合，复用计划与有效证据。
- [测试层、测试阶段与责任](skills/web-app-testing/references/coverage-and-layers.md#测试层测试阶段与责任)：区分测试层、开发侧验证与独立测试阶段；单元/组件/CI 通过不等于系统、验收或准出结论，独立复核也不等于独立测试。
- [测试资源预算与回收](skills/web-app-testing/references/environment-and-maintenance.md#测试资源预算与回收)：测试与验收先设容量、并发及期限，登记资源归属，验明异常回收再重试；web-app-testing、ai-verified-delivery与frontend-qa共用。
- [共用截图与视觉验收协议](skills/ai-verified-delivery/references/visual-acceptance.md)：截图触发、取景优先级、采集、实际查看与证据的唯一维护位置；相关 skill 引用，不各自维护完整截图规则。
- [桌面窗口截图与几何验收](skills/frontend-qa/references/desktop-window-qa.md)：桌面 GUI(Tkinter/Qt/WinForms/WPF 等)的真实入口窗口截图、ImageGrab/PrintWindow 取舍、DPI/遮挡注意、控件请求/实际尺寸断言与最小尺寸回归；浏览器页面截图仍用共用截图协议。
- [浏览器安装与国内网络](skills/network-access/references/browser-installation.md)：Playwright/Scrapling 的包源、浏览器制品、系统依赖与启动验证；国内下载代理、镜像回退及缓存复用的共用入口。
- [依赖安装失败分诊](skills/network-access/references/dependency-install-recovery.md)：Python/Node 依赖冲突、无匹配 wheel、PEP 668、构建失败与镜像慢/超时的分阶段处理；包管理器失败时改走上游 Release 制品，重试预算与验证。
- [代理客户端配置与节点体检](skills/network-access/references/mihomo-inspection.md)：mihomo/Clash 系的 profile、节点池、分组选中与默认链路怎么读；三层对象、只读 API、出口轮换策略的场景取舍与常见陷阱。
- [普通浏览器截图与 Playwright](skills/browser-automation/references/screenshot-workflow.md#普通浏览器与-playwright-的区别)：人工截图、自动化、测试运行器与资源托管的分工，已安装 Chrome/Edge 的复用及 CDP 会话边界。
- [查找已安装的浏览器](skills/browser-automation/references/browser-discovery.md)：只读列候选与显式自动选择，覆盖 Windows 注册表/Scoop、macOS 应用包及 Linux 常用目录，区分原生文件、包装器与沙箱安装。
- [浏览器工具与框架决策](skills/browser-automation/references/tool-and-framework-choice.md)：检查现有浏览器工具，选择控制库及测试运行器；含浏览器归属三态、接管已登录会话与真实浏览器 MCP/代码化回归的效率取舍，自动化操作指导由 browser-automation 维护，测试设计沿用 web-app-testing。

## Harness 映射（Win / Linux 路径同构，只是家目录写法不同）

`deploy` 不传 `--harness` / `-Harness` 时：交互终端下检测本机已安装 harness（命令可用，或配置目录里有 `skills` 以外的条目；仅含 `skills` 的目录不算），列出已检测/未检测项并询问部署目标；非交互环境列出检测结果后退出，要求显式指定，不擅自创建未检测目录。显式传 `--harness` 跳过询问。`--harness all` 只处理本机检测到的 harness，未检测到的跳过并提示；强制六套目录用显式名单（如 `--harness opencode,codex,claude,agents,dsh,workbuddy`）或 `--harness all --include-uninstalled`。未选择的目录不会创建、修正或清理。

`link-skills.ps1` / `link-skills.sh` 单独调用时仍默认只处理 **Agents 通用** 目录（`~/.agents/skills`，Agent Skills 开放目录约定，Pi 等标准兼容 harness 共用）；`deploy` 默认入口是检测后询问。未选择 `opencode` 时，`deploy` 自动跳过 OpenCode 插件与全局 `AGENTS.md`；但检测到或选中 OpenCode 时仍会交互询问是否应用仓库基础 `cli.json`。

WorkBuddy 不读 `~/.agents/skills`，只扫自身配置目录下的 `skills/`；检测到其配置目录时交互询问默认包含，未检测到时可显式 `--harness workbuddy`；版本差异与验收见 [WorkBuddy 适配](docs/workbuddy.md)。

| Harness          | Windows skills 目录                                                   | Linux skills 目录                        | 说明                                                             |
| ---------------- | --------------------------------------------------------------------- | ---------------------------------------- | ---------------------------------------------------------------- |
| Agents 通用      | `%DSH_AGENTS_HOME%/skills`（默认 `%USERPROFILE%/.agents/skills`） | `${DSH_AGENTS_HOME:-~/.agents}/skills` | **默认目标**；Pi 等标准兼容 harness 共用；第三方实体由 `third-party-skills.py` 管理 |
| OpenCode         | `%USERPROFILE%/.config/opencode/skills`                             | `~/.config/opencode/skills`            | `--harness opencode` 时链接；同时处理插件、`AGENTS.md` 与 `cli.json` |
| Codex            | `%USERPROFILE%/.codex/skills`                                       | `~/.codex/skills`                      | `--harness codex` 时链接；自带的`.system/`、`AGENTS.md` 等原样保留 |
| Claude           | `%USERPROFILE%/.claude/skills`                                      | `~/.claude/skills`                     | `--harness claude` 时链接                                         |
| DeepSeek Harness | `%DSH_HOME%/skills`（默认 `%USERPROFILE%/.dsh/skills`）           | `${DSH_HOME:-~/.dsh}/skills`           | `--harness dsh` 时链接；dsh 原生用户级（rank 高于通用位置）       |
| WorkBuddy        | `%WORKBUDDY_CONFIG_DIR%/skills`（国际版默认 `%USERPROFILE%/.workbuddy-ai/skills`，国内版 `%USERPROFILE%/.workbuddy/skills`） | `${WORKBUDDY_CONFIG_DIR:-~/.workbuddy-ai}/skills` | `--harness workbuddy` 时链接；只扫自身配置目录，**不读 `~/.agents`**；`deploy -Harness workbuddy` 同时把全局规则投放为 `<配置目录>/CODEBUDDY.md`；改完需重开会话生效，见 [WorkBuddy 适配](docs/workbuddy.md) |
| ZCode            | `%USERPROFILE%/.zcode/skills`（优先），回退 `%USERPROFILE%/.agents/skills` | `~/.zcode/skills`（优先），回退 `~/.agents/skills` | 只读取不建链，复用 Agents 通用行的链接；个别 skill 只想在 ZCode 内覆盖时放 `~/.zcode/skills`；全局 AGENTS.md 优先 symlink 到 OpenCode 副本，无 symlink 权限时跳过、不保留副本（见「全局 AGENTS.md 同步与合并」） |

## 链接方式：Junction（Win）/ symlink（Linux）

- skill 都是目录。Windows 用 Junction（无需管理员权限，`New-Item -ItemType Junction`）；Linux 用 symlink（`ln -s`，无权限要求）。
- 对读取方透明：Node / Python 的常规文件读取会直接穿透。
- 链接目标是**本机绝对路径**，两台机器的仓库路径可以不同（如 Win 下 `C:/repos/...`、Linux 下 `~/repos/...`）。同步靠 git 传实体，每台机器 clone 后跑一遍自己平台的链接脚本即可。**不要把链接本体提交到 git**。

## 常用操作

Windows（PowerShell）：

```powershell
# 一键部署（交互：检测已安装 harness 并询问目标；含子模块检查与依赖检查, 末尾打印效率复盘）
powershell -ExecutionPolicy Bypass -File scripts/deploy.ps1
# 非交互环境必须显式指定 harness
powershell -ExecutionPolicy Bypass -File scripts/deploy.ps1 -Harness agents
# 指定 harness（OpenCode 会同时处理插件、AGENTS.md 与 cli.json）
powershell -ExecutionPolicy Bypass -File scripts/deploy.ps1 -Harness opencode
powershell -ExecutionPolicy Bypass -File scripts/deploy.ps1 -Harness opencode,codex
# 本机检测到的全部 harness（强制六套加 -IncludeUninstalled）
powershell -ExecutionPolicy Bypass -File scripts/deploy.ps1 -Harness all
powershell -ExecutionPolicy Bypass -File scripts/deploy.ps1 -Harness all -IncludeUninstalled
powershell -ExecutionPolicy Bypass -File scripts/deploy.ps1 -Harness agents -Plan
powershell -ExecutionPolicy Bypass -File scripts/deploy.ps1 -Harness agents -VerifyOnly
powershell -ExecutionPolicy Bypass -File scripts/deploy.ps1 -Harness agents -SkipSubmodules

# 默认只链 Agents 通用目录（幂等）
powershell -ExecutionPolicy Bypass -File scripts/link-skills.ps1
# 本机检测到的全部 harness（加 -IncludeUninstalled 强制六套；首次迁移 / 新增 skill / 换机器后恢复）
powershell -ExecutionPolicy Bypass -File scripts/link-skills.ps1 -Harness all
powershell -ExecutionPolicy Bypass -File scripts/link-skills.ps1 -Harness all -IncludeUninstalled
powershell -ExecutionPolicy Bypass -File scripts/link-skills.ps1 -Harness opencode,codex

# 只预览部署计划, 不修改
powershell -ExecutionPolicy Bypass -File scripts/link-skills.ps1 -Plan

# 只检查, 不修改
powershell -ExecutionPolicy Bypass -File scripts/link-skills.ps1 -VerifyOnly

# 只处理部分 skill
powershell -ExecutionPolicy Bypass -File scripts/link-skills.ps1 -Include doc-rewrite-review,htmlmini

# 推荐 skill（依赖显式安装 / 依赖与命令都不装）
powershell -ExecutionPolicy Bypass -File scripts/link-skills.ps1 -ApplyRecommendedSkills
powershell -ExecutionPolicy Bypass -File scripts/link-skills.ps1 -SkipRecommendedSkills

# 第三方 skill（默认询问 No；显式安装 / 跳过 / 同步版本）
powershell -ExecutionPolicy Bypass -File scripts/link-skills.ps1 -ApplyThirdPartySkills
powershell -ExecutionPolicy Bypass -File scripts/link-skills.ps1 -SkipThirdPartySkills
powershell -ExecutionPolicy Bypass -File scripts/link-skills.ps1 -SyncThirdPartySkills

# 移除选中 harness 中本仓库创建的链接 (实体不受影响)
powershell -ExecutionPolicy Bypass -File scripts/link-skills.ps1 -Unlink
powershell -ExecutionPolicy Bypass -File scripts/link-skills.ps1 -Harness all -Unlink

# 插件链接 (Junction 到 ~/.config\opencode\plugins\<name>)
powershell -ExecutionPolicy Bypass -File scripts/link-plugins.ps1
powershell -ExecutionPolicy Bypass -File scripts/link-plugins.ps1 -VerifyOnly
powershell -ExecutionPolicy Bypass -File scripts/link-plugins.ps1 -Unlink
```

Linux：

```bash
# 一键部署（交互：检测已安装 harness 并询问目标；含子模块与依赖检查）
./scripts/deploy.sh
# 非交互环境必须显式指定 harness
./scripts/deploy.sh --harness agents
# 指定 harness（OpenCode 会同时处理插件、AGENTS.md 与 cli.json）
./scripts/deploy.sh --harness opencode
./scripts/deploy.sh --harness opencode,codex
# 本机检测到的全部 harness（强制六套加 --include-uninstalled）
./scripts/deploy.sh --harness all
./scripts/deploy.sh --harness all --include-uninstalled
./scripts/deploy.sh --harness agents --plan
./scripts/deploy.sh --harness agents --verify-only
./scripts/deploy.sh --harness agents --skip-submodules

# 先把仓库同步过去（以 remote 为准，两边推拉即可；路径不必与 Windows 一致）
# codex-model-config 是 submodule；zip/打包分发不含其内容，需要时用 --recurse-submodules
git clone --recurse-submodules <remote-url> ~/repos/skills-for-developer
cd ~/repos/skills-for-developer

# 已 clone 但没拉子模块时，部署脚本会自动初始化；也可手动执行
git submodule update --init --depth 1

# 默认只链 Agents 通用目录（幂等）
./scripts/link-skills.sh
# 本机检测到的全部 harness（加 --include-uninstalled 强制六套；首次迁移 / 新增 skill / 换机器后恢复）
./scripts/link-skills.sh --harness all
./scripts/link-skills.sh --harness all --include-uninstalled
./scripts/link-skills.sh --harness opencode,codex

# 只预览部署计划，不修改
./scripts/link-skills.sh --plan

# 只检查 / 只处理部分 / 移除（都只作用于选中的 harness）
./scripts/link-skills.sh --verify-only
./scripts/link-skills.sh --include doc-rewrite-review,htmlmini
./scripts/link-skills.sh --unlink

# 推荐 skill（需依赖/命令，名单见 config/recommended-skills.txt）：
# 依赖交互询问（缺省 Yes），非交互默认跳过；命令默认装成直接可调用
# （Linux ~/.local/bin，Windows %USERPROFILE%\.local\bin：.cmd + .ps1 包装并补用户 PATH）
./scripts/link-skills.sh --apply-recommended-skills  # 显式安装依赖（代理执行同一次带上）
./scripts/link-skills.sh --skip-recommended-skills   # 依赖与命令都不装（含 verify 中的对应检查）

# 第三方 skill（名单见 config/third-party-skills.txt，默认询问 No）：
./scripts/link-skills.sh --apply-third-party-skills  # 显式安装，不询问
./scripts/link-skills.sh --skip-third-party-skills   # 跳过安装与校验
./scripts/link-skills.sh --sync-third-party-skills   # 安装缺失并更新到名单版本

# 插件链接（symlink 到 ~/.config/opencode/plugins/<name>）
./scripts/link-plugins.sh
./scripts/link-plugins.sh --verify-only
./scripts/link-plugins.sh --unlink
```

链接脚本会顺手清理**指向本仓库、但目标已不存在的悬空链接**（skill 重命名或删除后的残留）；
`--verify-only` 会把它计为异常并给出重跑提示。指向别处的链接与 harness 自带内容不动；
`--include` 时只清理名单内的名字。`check-skills.py` 也会把本仓库的悬空链接报为 ERROR。

## 第三方 skill 推荐

`skills/` 只存本仓库自定义的真源；第三方 skill 不复制进来，统一登记在
`config/third-party-skills.txt`。每条记录为
`name | repo | kind | ref | preserve | description`，当前登记 `anysearch` v4.0.0。

- 部署时交互询问，**默认 No**（第三方上游代码，安装前可先看名单与仓库）；非交互环境默认跳过。
  显式安装用 `-ApplyThirdPartySkills` / `--apply-third-party-skills`；链接跟随本次选中的 harness，
  单独运行 Python 工具时用 `--harness agents|opencode|codex|claude|dsh|workbuddy|all`（默认 `agents`，`uninstall` 默认 `all`；`all` 只处理本机检测到的 harness，加 `--include-uninstalled` 才为六套）。
- 实体只放一份：第三方共享根目录 `$THIRD_PARTY_SKILLS_HOME/<name>`
  （默认 `~/.local/share/skills-for-developer/third-party/<name>`）；选中的 harness 目录用
  Junction/symlink 指向它，避免 Key 与 `runtime.conf` 出现多份副本。
  默认不放在仓库内，避免 `git clean -xdf` 误删第三方实体与 `.env`；如确需仓库内共享根，可把
  `THIRD_PARTY_SKILLS_HOME` 指向仓库内的 `third-party/`（`.gitignore` 已预留），安装器按同一路径管理。
- 升级由名单 `ref` 驱动。改 `ref` 后运行 `-SyncThirdPartySkills` / `--sync-third-party-skills`，
  或 `python -X utf8 scripts/third-party-skills.py sync`。`preserve` 列出的文件
  （如 anysearch 的 `.env`、`runtime.conf`）在升级时保留。安装器下载 GitHub archive 并解压，
  不执行 `git clone`；上游 submodule/LFS 不会自动获取，这类第三方需单独评估。
- 安装器只接受 HTTPS GitHub archive，拒绝路径穿越与符号链接，并在发现 `SHA256SUMS.txt`
  时校验其中列出的文件。
- 卸载：`python -X utf8 scripts/third-party-skills.py uninstall --name anysearch`
  （实体移入 `~/.third-party-skills-backup/`，不直接删除）。
- 查看状态：`python -X utf8 scripts/third-party-skills.py status`；
  校验已装条目与本机链接：`... verify`。
- 短命令：`python -X utf8 scripts/anysearch-cli.py --install` 把 `anysearch` / `ws` 装到
  `~/.local/bin`（只做入口解析与基础搜索简写，不改第三方实体）；`--status` 查看入口与凭据，
  `--uninstall` 只删本包装。

## 部署清单（新机 / 首次 / 代理执行）

部署 = 子模块检查 + 推荐基线依赖 + 选中 harness 的 skill 链接 + （选中 OpenCode 时）插件与全局 AGENTS.md + 两级校验。`deploy` 不传 harness 时在交互终端检测已安装 harness 并询问目标，非交互环境要求显式传 `-Harness` / `--harness`；`link-skills` 单独调用默认只处理 `agents`。`-Harness` / `--harness` 选 `opencode`、`codex`、`claude`、`agents`、`dsh`、`workbuddy` 或 `all`；`all` 只处理本机检测到的 harness，强制六套用显式名单或 `--include-uninstalled`。按下列顺序一次跑完，避免来回补步；各步细则见对应小节，此处只给顺序与开关。

先跑 `--plan` / `-Plan` 可预览链接新建与替换数量、cli.json、推荐 skill 和第三方状态，不修改任何文件（不传 harness 时交互终端仍会先询问目标）。交互模式只对未就绪项提问：cli.json 缺失默认应用、已存在差异默认保留；推荐依赖默认安装；第三方 skill 默认不装。完成后会打印已处理与未处理的摘要。

优先用一键脚本 `scripts/deploy.ps1`（Windows）/ `scripts/deploy.sh`（Linux）串起下面各步（子模块检查、skill 链接、插件链接、全局 AGENTS.md、依赖检查），并在末尾打印各阶段耗时与效率复盘；分步命令只在排障或只做单步时使用。一键脚本同样支持 `-Plan` / `--plan`、`-VerifyOnly` / `--verify-only`、`-Quiet` / `--quiet`、`-SkipSubmodules` / `--skip-submodules` 与 `-Harness` / `--harness`。未选择 `opencode` 时插件与全局规则同步跳过（检测到或选中 OpenCode 时仍会询问 cli.json）；未选择 `opencode`/`workbuddy` 时全局规则同步跳过。

`codex-model-config` 是 git submodule：一键脚本默认检测并初始化（失败只警告，不阻塞其他 skill）；zip/部分包不含子模块内容时该 skill 会被跳过。只要 skill 链接、不处理 OpenCode 专属步骤的轻量环境（如 arena 沙箱）可用：

```bash
./scripts/deploy.sh --harness agents --skip-dep-check
```

只链 OpenCode 或需要恢复 OpenCode 本机配置时，必须显式选择 `opencode`，否则插件与 `AGENTS.md` 会被跳过（若本机已检测到 OpenCode，`cli.json` 仍会单独询问）：

```bash
./scripts/deploy.sh --harness opencode
```

链接只对支持原生 skill 发现/扫描的 harness 有意义；链接存在、`--verify-only` 通过都不等于当前会话已发现或触发 skill。没有 Skill 工具或列表接口的环境（如部分沙箱）直接按路径读取 `skills/<name>/SKILL.md`，`references/`、`scripts/` 同样按相对路径读取；需要把技能放进工作区时，复制或链接到工作区可读目录，并在任务说明中给出路径。原生发现是否生效以宿主暴露的 skill 列表/调用结果为准，不能从链接推断。

1. **推荐基线依赖（强烈建议）**：按 `minimal` / `standard` / `full` 选套餐（默认 `standard`，含全局 mmdc；PowerShell 7 仅 Windows）；`full` 再补 uv、jq 与 Scrapling（推荐项）。检测到本机 OpenCode 或选中 opencode 时部署脚本改用 `opencode` 套餐，额外检查 `browse`（真实浏览器接管，推荐项）；两者都没有时不检查、也不建议安装。它们覆盖 resource-inventory、htmlmini、mermaid-render-fix、browser-automation、network-access 等，缺了会退化到在线回退、人工路径或能力不全。基础命令行工具 git、ripgrep、fd 与 Playwright、Scrapling、browse 为推荐项（缺失只警告），部署脚本结束时会检测并提示安装命令，不阻断部署。检查命令、browse 安装与配对明细见 [依赖套餐](docs/skill-dependencies.md#部署基线)。
2. **链接安装（检测到或选中 OpenCode 时首跑即定 cli.json）**：命令见「常用操作」；`deploy` 不传 harness 时交互选择，`link-skills` 单独调用默认只处理 `agents`。交互终端只对未就绪项询问：检测到或选中 `opencode` 时询问推荐 `cli.json`（缺失默认应用，已有差异默认保留）；非交互环境（代理执行、CI）没有询问环节，默认跳过，若要应用推荐配置必须在**同一次**执行带开关，否则得二次补步：
   ```bash
   ./scripts/link-skills.sh --harness opencode --apply-recommended-cli   # 应用推荐 TUI 配置
   ./scripts/link-skills.sh --harness opencode --skip-recommended-cli    # 保持本机 TUI 配置
   ```
   Windows 对应 `scripts\link-skills.ps1 -Harness opencode -ApplyRecommendedCli` / `-SkipRecommendedCli`。
   推荐 skill（`config/recommended-skills.txt`）同次一并处理：
   只对未就绪项询问，一次确认是否安装依赖（`pnpm install`）并创建命令，缺省 Yes；
   非交互默认跳过依赖（同一次带 `--apply-recommended-skills` 显式安装），命令仍装成
   直接可调用（Linux `~/.local/bin`，Windows `%USERPROFILE%\.local\bin` 并补用户 PATH；
   Windows 同时生成 `.cmd` 与 `.ps1` 包装，PowerShell 优先用 `.ps1`，参数不经 cmd.exe 二次解析），
   用 `--skip-recommended-skills` 两者都不装。
   第三方 skill（`config/third-party-skills.txt`，当前为 anysearch）交互询问**默认 No**；
   非交互用 `--apply-third-party-skills` 安装，或用 `--sync-third-party-skills` 同步名单版本；实体共享，链接只建到选中的 harness。
   插件（`plugins/`）只在选中 `opencode` 时由一键脚本处理；分步执行时跑 `scripts/link-plugins.sh`（Windows `scripts\link-plugins.ps1`），链到 `~/.config/opencode/plugins/`；只对 OpenCode 生效，不进 skills 目录。
3. **全局规则恢复/合并（选中 OpenCode / WorkBuddy 时）**：见「全局 AGENTS.md 同步与合并」——OpenCode 的 `AGENTS.md`、WorkBuddy 的 `CODEBUDDY.md` 缺才复制，不一致只提示；未检测到 OpenCode（命令不在 PATH 且无现有配置）时只提示，不计失败；ZCode 仅在 `~/.zcode` 存在时尝试 symlink 到 OpenCode 副本，失败跳过（不复制）。`cli.json`、插件链接或 AGENTS.md 被环境重置/误删时，按 [OpenCode 本机配置丢失与恢复](docs/opencode-config-recovery.md) 处理；恢复时必须带 `--harness opencode`，并显式带 `--apply-recommended-cli` / `-ApplyRecommendedCli`。
4. **结构校验**：`python3 scripts/check-skills.py --harness <选中名单>`，frontmatter、README 索引、红线路径、第三方名单与选中 harness 的安装数全过；默认只查 `agents`，`--harness all` 只查本机检测到的 harness（加 `--include-uninstalled` 才查六套），只看仓库侧用 `--no-harness`。见「结构校验」。
5. **链接校验**：`./scripts/link-skills.sh --verify-only --harness <选中名单>`（Windows `-VerifyOnly -Harness ...`），须回显「全部链接正常」；该命令只校验选中 harness 的链接与推荐/第三方 skill，不校验全局 AGENTS.md（选中 `opencode` 时由 `deploy.sh --verify-only` / `deploy.ps1 -VerifyOnly` 负责）。插件另跑 `scripts/link-plugins.sh --verify-only`（Windows `scripts\link-plugins.ps1 -VerifyOnly`），仅在选中 `opencode` 时需要。
6. **服务端计数对照（选中 OpenCode 时）**：`opencode reload` 后拉 `skill.list` 落盘计数，真源须全部在列，片段见「结构校验」末尾。

### 部署后效率复盘（可选反馈）

部署完成或校验通过后，用约 1 分钟复盘本轮部署，避免流程劣化被当成正常：

- **记录耗时**：`deploy.ps1` / `deploy.sh` 末尾会按阶段打印耗时；与上一轮或本机预期对比，某步明显变慢时先查网络、包管理器缓存、PATH 与磁盘，而不是重复全量重跑。
- **记录二次补步**：是否出现"本可一次执行、却因缺开关或缺步骤又跑一遍"（cli.json、推荐依赖、AGENTS.md、插件）。出现即说明指南或脚本仍有缺口。
- **可选反馈**：把耗时、二次补步与难读的输出反馈给仓库维护者（提 issue 或直接告知）；不反馈不影响部署，反馈用于优化本指南与脚本。
- **改动前后对比**：调整部署脚本或指南后，先用 `-Plan` / `--plan` 与 `-VerifyOnly` / `--verify-only` 记一次基线，再改；避免把劣化当成正常。

WSL（Windows 子系统）首次部署除上述步骤外，还要复用 Windows 侧的完整配置（含模型配置），见 [WSL 复用 Windows 侧 OpenCode 配置](docs/wsl-opencode-reuse.md)。

## 推荐的 OpenCode TUI 设置

真源：`config/opencode/cli.json`（图片预览、侧栏、tabs、主题等本机备份）。
选中 `opencode` 或本机检测到 OpenCode 时都会检查；交互终端下若目标缺失或不一致会询问是否应用
（缺失默认 Yes，已有差异默认 No；覆盖前原文件备份为同目录 `cli.json.bak-<时间戳>`）；
非交互环境默认跳过并提示显式开关：

```powershell
powershell -ExecutionPolicy Bypass -File scripts/link-skills.ps1 -Harness opencode -ApplyRecommendedCli
powershell -ExecutionPolicy Bypass -File scripts/link-skills.ps1 -Harness opencode -SkipRecommendedCli
```

```bash
./scripts/link-skills.sh --harness opencode --apply-recommended-cli
./scripts/link-skills.sh --harness opencode --skip-recommended-cli
```

`opencode.json`（供应商）与密钥（`service.json`/`auth.json`）不在此列，
按需走 `opencode-provider-config` 与 `opencode auth import` 另行处理。
桌面端与 WebUI 的界面设置保存在各自客户端（应用数据 / 浏览器 `localStorage`），
无法通过 `cli.json` 或仓库配置同步；详见 [OpenCode 本机配置丢失与恢复](docs/opencode-config-recovery.md)。

本机偏好改动后如何回写真源、哪些项只留本机，见 `skills/skill-authoring-sync/SKILL.md` 的「同步 harness 配置偏好（本机 → 真源）」；本页只维护分发命令。

## 结构校验（frontmatter/索引/红线/安装数）

链接脚本只查 `SKILL.md` 存在与链接指向，不校验内容；
`description` 顶格续行曾导致服务端静默丢弃 skill 而链接校验全绿。
改 skill 后跑一遍零依赖的 `scripts/check-skills.py`（Windows/Linux 通用）：

```powershell
# 默认检查 agents；其他 harness 用 --harness，all 只检查本机检测到的 harness
python3 scripts/check-skills.py
python3 scripts/check-skills.py --harness opencode
python3 scripts/check-skills.py --harness all
python3 scripts/check-skills.py --harness all --include-uninstalled

# 只查仓库侧（含 CI，不碰 harness）
python3 scripts/check-skills.py --no-harness

# 只查部分 skill / 警告也视为失败
python3 scripts/check-skills.py --include doc-rewrite-review,htmlmini
python3 scripts/check-skills.py --strict
```

```bash
python3 scripts/check-skills.py
python3 scripts/check-skills.py --harness opencode
python3 scripts/check-skills.py --no-harness
```

依赖检查（可选，需 Python）：`python3 scripts/check-skill-deps.py` 按各 skill 的 `dependencies.json` 检查本机运行时、命令与浏览器；`--json` 供代理读取，`--strict` 用于准备完整环境。声明格式与新机基线见 [Skill 依赖声明与部署基线](docs/skill-dependencies.md)。

通过后再跑链接校验与服务端计数对照（`skill.list` 应含全部真源数 + 兼容源/内置）。JSON 较长，先落盘再解析，避免管道截断半截输出；两段计数命令都在仓库根目录执行，整段贴进同一次调用一次跑完（每次独立调用都有服务调度与快照开销，拆散跑更慢）。`reload` 后等约 5 秒再 `list`——重扫是异步的，紧跟查询可能读到中间态；若 `missing` 非 `none`，隔几秒重查一次，仍非 `none` 才算异常：

```powershell
powershell -ExecutionPolicy Bypass -File scripts/link-skills.ps1 -VerifyOnly -Harness opencode
opencode reload
opencode api skill.list > $env:TEMP\skills.json
python3 -c "import json,os;ids={s['id'] for s in json.load(open(os.environ['TEMP']+'/skills.json'))['data']};src={d for d in os.listdir('skills') if os.path.isfile('skills/'+d+'/SKILL.md')};print('server:',len(ids),'| in-source:',len(src&ids),'/',len(src),'| missing:',sorted(src-ids) or 'none')"
```

```bash
./scripts/link-skills.sh --verify-only --harness opencode
opencode reload
sleep 5   # 等重扫落定，紧跟查询可能读到中间态
f="${TMPDIR:-/tmp}/opencode-skills.json"
opencode api skill.list > "$f"
python3 -c "import json,sys,os;ids={s['id'] for s in json.load(open(sys.argv[1]))['data']};src={d for d in os.listdir('skills') if os.path.isfile('skills/'+d+'/SKILL.md')};print('server:',len(ids),'| in-source:',len(src&ids),'/',len(src),'| missing:',sorted(src-ids) or 'none')" "$f"
```

`missing` 必须为 `none`、`in-source` 为满额；`server` 大于真源数属正常（含兼容源与内置 skill）。

## 全局 AGENTS.md同步与合并

> 重点任务,部署此仓库既包括普通skill部署安装,也包括全局agents.md的合并.

真源：`config/global-AGENTS.md`（以它为基准；各 harness 副本按真源维护，内容不一致只警告，不自动覆盖）。OpenCode 落 `~/.config/opencode/AGENTS.md`；WorkBuddy 落 `<WorkBuddy 配置目录>/CODEBUDDY.md`（用户级指令文件基名是 `CODEBUDDY`，不是 `AGENTS.md`，详见 [WorkBuddy 适配](docs/workbuddy.md)），选中 `workbuddy` 时由部署脚本复制。ZCode 的用户级指令文件只认 `~/.zcode/AGENTS.md`，不回退 `~/.agents`，因此优先把该路径做成指向 OpenCode 副本的 symlink，不再保存第二份副本：`~/.zcode` 不存在时跳过（未安装/未使用）；symlink 创建失败（常见于 Windows 权限）时也跳过 ZCode 全局规则同步，不落回副本、不计失败。已有普通文件与 OpenCode 副本一致时，部署脚本会替换为 symlink；内容不同则保留本机文件并跳过，由人决定是否合并。链接脚本不碰各 harness 的 `AGENTS.md`，其 `-VerifyOnly`/`--verify-only` 也不再校验；一键部署脚本在选中 `opencode` 时负责 OpenCode 副本与 ZCode 链接。`deploy.ps1 -VerifyOnly -Harness opencode` / `deploy.sh --verify-only --harness opencode` 在检测到 OpenCode 时对副本缺失计异常，未检测到 OpenCode 时只提示；内容不一致警告并给差异方向（**真源独有 N 行**表示本机副本缺内容，**仅本机独有 M 行**属允许的本机定制）；ZCode 链接只提示、不阻断。ZCode 后续若支持公共 `AGENTS.md`，改为直接共享并移除专用链接。

Windows（PowerShell）：

```powershell
$src = Join-Path (git rev-parse --show-toplevel) 'config\global-AGENTS.md'
$opencode = Join-Path $env:USERPROFILE '.config\opencode\AGENTS.md'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8
if (-not (Test-Path -LiteralPath $opencode)) {
  New-Item -ItemType Directory -Force -Path (Split-Path $opencode) | Out-Null
  Copy-Item -LiteralPath $src -Destination $opencode
  "$opencode restored"
} elseif ([System.Linq.Enumerable]::SequenceEqual([byte[]][System.IO.File]::ReadAllBytes($src), [byte[]][System.IO.File]::ReadAllBytes($opencode))) {
  "$opencode already in sync"
} else {
  "$opencode differs from the source (local customization allowed); merge shared entries manually, will not overwrite"
}
# ZCode: 仅在 ~/.zcode 存在且尚未有 AGENTS.md 时尝试 symlink；失败不落回副本
$zcodeDir = Join-Path $env:USERPROFILE '.zcode'
$zcode = Join-Path $zcodeDir 'AGENTS.md'
if ((Test-Path -LiteralPath $zcodeDir -PathType Container) -and -not (Test-Path -LiteralPath $zcode)) {
  try { New-Item -ItemType SymbolicLink -Path $zcode -Target $opencode -ErrorAction Stop | Out-Null; "$zcode linked" }
  catch { "ZCode AGENTS.md link unavailable; skipped (no copy fallback)" }
}
```

Linux：

```bash
src="$(git rev-parse --show-toplevel)/config/global-AGENTS.md"
opencode="$HOME/.config/opencode/AGENTS.md"
if [ ! -f "$opencode" ]; then mkdir -p "$(dirname "$opencode")"; cp "$src" "$opencode"; echo "$opencode restored";
elif cmp -s "$src" "$opencode"; then echo "$opencode already in sync";
else echo "$opencode differs from the source (local customization allowed); merge shared entries manually, will not overwrite"; fi
# ZCode: 仅在 ~/.zcode 存在且尚未有 AGENTS.md 时尝试 symlink；失败不落回副本
if [ -d "$HOME/.zcode" ] && [ ! -e "$HOME/.zcode/AGENTS.md" ] && [ ! -L "$HOME/.zcode/AGENTS.md" ]; then
  ln -s "$opencode" "$HOME/.zcode/AGENTS.md" && echo "ZCode AGENTS.md linked" || echo "ZCode AGENTS.md link unavailable; skipped (no copy fallback)"
fi
```

## 日常工作流

1. 改 skill: 直接改仓库里的 `skills/<name>/`，改完即对**本机已链接的 harness** 生效, 无需重新链接；跨机器用 `git push/pull` 同步，声称已对齐前按 `skill-authoring-sync` 的「跨机器同步与对齐判定」直接核对远端，不以 `git status -sb` 代替。
2. 新增 skill: 在 `skills/` 下新建目录 + `SKILL.md`, 然后在**每台机器**上运行一次该平台的链接脚本。
3. 删除 skill: 先在要清理的 harness 上运行 `-Unlink` / `--unlink`（或手工删除这些 harness 下的对应链接），再删仓库目录。注意删除链接只删链接不删实体：Win 用 `Remove-Item <junction>`（不要加 `-Recurse`），Linux 用 `rm <symlink>`（不要加 `-r`，且路径末尾不要加 `/`）。
4. 原位置的实体在首次替换为链接时会自动备份到 `~/.skills-migration-backup/<时间戳>/<harness>/<name>`（Win 下即 `%USERPROFILE%/.skills-migration-backup/...`），备份移出 skills 目录是为了避免被 harness 误扫为重复 skill，确认无误后可手工删除备份。
5. 跑 skill-creator 评估时，过程产物（`outputs/`、`benchmark.json`、`review.html` 等 `*-workspace/` 目录）统一放仓库根 `.workspaces/<skill-name>-workspace/`（已在 `.gitignore` 忽略，本地独占）；**禁止**放入 `skills/` 下（链接脚本会对无 `SKILL.md` 目录告警，且过程产物不许进入真源同步）。留到 skill 稳定作回归基线，过时后整目录删除。

## 开源许可

MIT（见 `LICENSE`），可自由使用、修改、分发，保留版权声明即可。
