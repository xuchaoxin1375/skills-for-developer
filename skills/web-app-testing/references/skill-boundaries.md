## 测试相关 Skill 的职责与维护边界

本文件维护 AI 编程核心方法与测试/交付的职责归属，不定义另一套测试、阈值或门禁政策。调整接口或发现规则冲突时读取；普通任务只使用当前缺少的方法，不要求逐项加载本表。

### 唯一维护位置

| 决策或规则 | 维护位置 | 其他 Skill 如何使用 |
|---|---|---|
| 需求、方案与取舍的访谈 | 上游 `grilling`；用户入口 `grill-me` / `grill-with-docs` | 本地调用方只在有访谈需求时使用；已有规格先复用 |
| 业务概念、术语与 ADR 的记录方法 | 上游 `domain-modeling` | 主动澄清或写入时调用；本地可选记录结构见 [决策记录](../../swe-gov/references/decision-records.md) |
| 局部模块/接口、深度与可测试边界的设计 | 上游 `codebase-design` | 本地调用方仅补接口判断；已有项目术语不因方法词汇批量改名 |
| 测试驱动开发循环 | 已安装且可用的外部 `tdd` | 按需调用，不复制循环规则或自动安装；覆盖与集成证明仍按测试侧政策 |
| 改动差异的规范与规格分轴评审 | 上游 `code-review` | 复用范围与版本匹配的发现；默认覆盖合并基准到工作区，暂存区分与未跟踪内容由本地 [快照约定](../../ai-verified-delivery/references/diff-scope.md)补齐，不代替验收 |
| Web 测试覆盖层、用例设计、编写时机、数据环境、执行效率与测试维护 | [web-app-testing 正文](../SKILL.md)及其三个实施参考 | 按需引用方法，保留本领域的验收结果，不复制详细实施表 |
| 测试策略、运行器进度/耗时输出与套件劣化防线 | [测试策略与套件健康度](environment-and-maintenance.md#测试策略与套件健康度) | 项目启动与测试基础设施改动时读取；脚本实现细则按 scripting-best-practices |
| 测试层与开发侧/独立测试阶段的区分 | [覆盖与分层](coverage-and-layers.md#测试层测试阶段与责任) | 交付等级、独立验收与发布批准仍按 ai-verified-delivery；测试层选择按 web-app-testing |
| 长期应用架构、ADR、契约演进、运行目标与维护方法 | [swe-gov](../../swe-gov/SKILL.md)及其领域参考 | 提供产品约束与工程决策，测试负责验证，交付负责证据与完成判断 |
| 新建应用/替换核心技术时的技术选型、候选评估与方案确认 | [swe-gov 技术选型](../../swe-gov/references/tech-selection.md) | 轻量工具按 lightweight-app-builder；纯调研报告按 tech-learning-research；不重复测试与交付判断 |
| 交付等级、必需检查组合、DoR/DoD | [等级与门禁](../../ai-verified-delivery/references/levels-and-gates.md) | 按影响面定级；测试建议和局部清单不另定等级 |
| 交付状态、报告事实与授权边界 | [ai-verified-delivery 正文](../../ai-verified-delivery/SKILL.md) | 测试结果作为输入，不另定义总体完成状态 |
| 例外字段、风险接受与正式批准事实 | [交付例外与责任](../../ai-verified-delivery/references/spec-driven-delivery.md#例外与责任) | 运行/安全例外沿用项目权限与同一字段，不把原失败改成通过 |
| 验证入口契约、证据版本、零用例/跳过/重试判定 | [验证入口与模板](../../ai-verified-delivery/references/verify-and-templates.md) | 测试 CI 与专项 job 接入同一汇总政策 |
| 截图触发、取景优先级、采集、实际查看与视觉证据 | [视觉验收](../../ai-verified-delivery/references/visual-acceptance.md) | 设计、响应式、动效与 UI QA 提供判断内容，复用取景、证据与触发政策 |
| 浏览器发现、工具/运行器选型、自动化操作、截图工具及其进程托管 | [browser-automation](../../browser-automation/SKILL.md)及其参考与脚本 | 测试设计和 UI 诊断按需协作；单独浏览器任务不加载完整测试/验收流程；其他抓取工具需另验自身支持与回收能力 |
| 浏览器包/制品安装、国内下载代理与镜像选路 | [浏览器安装](../../network-access/references/browser-installation.md) | 安装与下载问题由 network-access 处理；可启动性由实际运行器验证 |
| 测试资源容量、并发预算、资源归属及异常回收政策 | [测试资源预算与回收](environment-and-maintenance.md#测试资源预算与回收) | 截图 guardian 是具体执行机制，不能替代整个测试环境或远程服务的资源管理 |
| UI 缺陷分类、诊断与专项验收方法 | [frontend-qa/catalog](../../frontend-qa/references/catalog.md) | 测试计划引用相关类别；不把完整 UI 扫描强加给每个后端任务 |
| UI 完成清单模板 | [UI DoD](../../frontend-qa/references/definition-of-done.md) | catalog 只链接模板；按适用范围纳入总体 DoD，不另判整个产品完成 |
| 界面设计与呈现规则 | [frontend-design](../../frontend-design/SKILL.md)及其领域路由 | 测试验证产品已确定的设计，不通过测试规范重选设计 |
| 轻量工具形态、打包/安装和 CLI/桌面专有基线 | [lightweight-app-builder](../../lightweight-app-builder/SKILL.md)及其 quality-gates | 本地 Web 按产品模型借用测试方法；仓库/许可/CI 按 repo-gov，长期架构按 swe-gov；不把轻量形态限制推广到普通服务端应用 |
| 仓库工作流、合并保护、依赖/密钥审计与构建供应链 | [repo-gov](../../repo-gov/SKILL.md)及其 CI 参考 | 请求仓库治理时使用；普通补测试不自动补社区文件或改分支政策 |
| Shell/Python/Node 脚本健壮性与风格 | [scripting-best-practices](../../scripting-best-practices/SKILL.md) | 编写相关测试/编排脚本时使用，不代替业务测试设计 |

保留简短的相同底线，例如“Mock 不证明真实持久化”，有助于局部阅读；可变的等级表、状态表、阈值、报告字段和详细实施矩阵只在归属位置维护。领域清单列出要验的结果，测试实施指引解释如何得到有效证据，两者不是重复测试要求。

### 选择入口与协作

| 用户主要问题 | 主入口 | 条件触发的协作 |
|---|---|---|
| 先问清方案，暂不实现 | grilling | 业务含义不清才加 domain-modeling；技术事实按需查明 |
| 完整应用只有业务流程文档（SOP）、非技术用户，需要把需求具体化 | [swe-gov 的业务需求具体化](../../swe-gov/references/business-requirements-discovery.md) | 访谈轮次借 grilling，术语借 domain-modeling，原型借 frontend-design，AC 借 ai-verified-delivery |
| 统一业务术语、关系或记录重要取舍 | domain-modeling | 模块设计与工程约束分别按需协作，不重启完整访谈 |
| 改进某个模块接口、减少薄包装或修改扩散 | codebase-design | 跨模块契约/兼容迁移才加 swe-gov；不默认改代码 |
| 检查 PR、分支或提交差异 | 上游 code-review | 默认含合并基准到工作区与未跟踪清单；暂存区分与未跟踪内容按本地快照约定另核；最终交付结论才进入交付侧 |
| 测什么、补回归、测试难维护、测试变慢/范围与耗时/并行策略 | web-app-testing | 有交付定级/验收需求才读交付政策；有 UI 专项才读 QA |
| 建立应用规范、架构/接口演进、存量项目体检/纠偏、运行与长期维护 | swe-gov | 工程约束交给测试验证；仓库配置和交付判断分别按需协作 |
| 功能是否完整、能否交付、证据是否足够 | ai-verified-delivery | Web 测试设计/环境缺口交给测试 skill，UI 专项交给 QA |
| 已有页面交互/布局/可访问性缺陷 | frontend-qa | 跨到真实 API、存储或业务回归时借用测试方法 |
| 浏览器装在哪、工具/运行器怎么选、浏览器自动化操作、拍截图、shot-quick 卡住或进程残留 | browser-automation | 需要测试覆盖、断言与回归维护才转 web-app-testing；页面缺陷判断交 frontend-qa，安装下载交 network-access |
| playwright install / scrapling install、国内浏览器下载慢或制品镜像配置 | network-access | 路径发现引用 browser-automation，Scrapling 的初始化及专用引擎按 resilient-browser-fetch 核对 |
| 新建或改版界面 | frontend-design | 设计完成后按风险验 UI；新增业务行为时规划对应测试 |
| 模糊的轻量小工具需求 | lightweight-app-builder | 先确定形态；仅对适用 Web/GUI 引用专项，不让 CLI 套 UI 全流程 |
| 建 CI、提交前治理 | repo-gov | 根据项目测试命令接入；有测试设计问题再读取测试方法 |

引用是按需读取，不是递归调用。进入协作 skill 时只补当前缺少的决策，不重新启动父流程；同一主问题不因多个 description 命中而叠加多套完整工作流。

表中的上游 skill 原样管理；这些边界约束本地调用方，不是对上游的改写或完整执行承诺。上游要求委派、工单工具或其他外部操作时先核对有效权限与资源；缺条件就说明偏离与未完成范围，不为兼容补丁污染上游。依赖缺失不自动安装。

浏览器工具按 URL、截图文件和资源收尾交付，自动化测试按场景、断言和回归用例交付。依用户所需结果选入口，不能只凭出现 Playwright 就同时启动所有测试相关 skill。

同一任务共用一份 AC/测试计划、一套项目检查入口与一份交付报告。多个 skill 可以引用同一次版本匹配的测试、截图和日志；已完成且仍有效的检查不重复执行。相关输入变化、失败未解决或影响面扩大时，依交付政策重验。

### 构建应用时的组合顺序

下表是按需路由，不是每个任务必须依次运行的流程；同一项目共用一份 AC、验证入口和证据，不另定等级或门禁。从零规划长期 Web 应用时，先由 `swe-gov` 定形态、边界与契约骨架，再按本表推进；轻量本地工具从 `lightweight-app-builder` 开始。已有项目做基线体检或规范化纠偏时，先由 [swe-gov 项目健康体检与纠偏](../../swe-gov/references/project-health-audit.md) 编排跨域检查，再按本表各领域执行；不从头重跑新建流程。

| 阶段 | 主入口 | 主要产出 | 边界 |
|---|---|---|---|
| 需求与业务含义 | grilling / domain-modeling / swe-gov 业务需求具体化（业务流程文档） | 已确认分支、术语、需求基线与必要决策记录 | 已有明确规格直接复用，不要求所有任务先访谈 |
| 模块与接口设计 | codebase-design | 接口契约、调用样例与验证边界 | 有设计疑问才用，不默认扫描全仓 |
| 形态、选型、打包 | lightweight-app-builder（轻量）/ swe-gov（长期应用） | 需求确认单、技术栈与选型记录、交付形态与安装方式 | 纯调研报告转 tech-learning-research；不在此定交付等级 |
| 界面与前端实现 | frontend-design（存量缺陷转 frontend-qa） | 目标用户与代表任务、信息架构、关键线框、状态清单、视觉令牌与组件基线；可用性验证与实现后的走查 | 需求阶段就开始，不等接口定完；页面结构不由 API schema 决定；可用性验证不等于功能测试或 UI 缺陷验收；CLI/纯后端不套用 |
| 后端设计与实现 | swe-gov 后端设计轨（数据/契约/鉴权/异步） | 数据模型、API 契约、权限矩阵、异步任务、错误/幂等、缓存/性能与测试入口 | 与前端共用契约冻结层；不替代测试、CI 与运维；局部接口设计转 codebase-design |
| 仓库、许可、提交、CI/供应链 | repo-gov | 仓库基线、分支/提交规则、CI 与依赖控制 | 不在此定业务测试覆盖；必需检查按交付矩阵 |
| 架构、契约、运行与维护 | swe-gov | ADR、模块边界、兼容迁移、可靠性与恢复 | 只对长期维护应用；不套一次性脚本 |
| 测试设计与回归 | web-app-testing | 测试层、用例、隔离环境与回归 | 不另定等级；开发侧通过不替代独立测试/验收 |
| 实现节奏与代码评审 | 可用的 tdd / code-review | 小步反馈与分轴评审发现 | 不重复测试计划；评审不替代验收，委派不自动获准 |
| 验证与交付 | ai-verified-delivery | 等级、必需检查、证据与交付状态 | 不替代实现、测试设计或正式验收 |
| 项目文档 | project-docs | README、契约参考、ADR、部署/Runbook、变更说明 | 文档内容与结构；仓库合规文件归 repo-gov；文档生命周期归 swe-gov |
| 运行与迭代 | swe-gov 运行可靠性与维护改进 | SLO/告警、发布观测、备份恢复、事故复盘、技术债与退役 | 有持续服务承诺才建立；不默认访问生产 |

安全与隐私、数据生命周期、产品度量、多语言/本地化、可观测性等横切检查点见 [项目启动检查](../../swe-gov/references/project-start.md#跨阶段检查点)；本表只列主要阶段。

常见组合：

- 轻量 CLI/桌面工具：形态未定才用 lightweight-app-builder；仓库治理、测试与交付按当前需求选择，不启动 swe-gov 全套治理。
- 长期 Web 服务：技术选型与跨模块工程约束用 swe-gov，测试与交付按各自职责；仅改局部接口或评审差异时直接走相应方法。
- 一次性脚本：优先脚本实施规范和本次必要检查，不建完整架构/发布体系。

以上组合不是按技术栈指定等级；每次变更仍按唯一等级矩阵的实际行为与影响面定级。方法可由模型按需调用，不代表自动运行全部流程；用户调用类型的上游入口不能从方法中强制启动。

冲突时按上表归属执行。lightweight-app-builder 的 QG1–QG5 是打包闸门，ai-verified-delivery 的 G0–G13 是交付检查点，二者可归并到同一报告但不互相替代。

### 冲突与维护

用户和项目明确约定优先。在同一范围出现冲突时，先核对上表归属位置和实际影响，修正引用方或过期模板；不能简单合并所有清单或取最严规则，造成范围无故扩张。领域检查不能削减当前必需验证，方法示例也不能增加未经确定的产品承诺。

修改规则先改归属文件，再检查调用它的入口、模板与 README 索引；只有职责改变才更新本表。CI 分组可按项目变化，但不能另建一套验收状态或“通过”政策。项目确需复制模板时记录来源与版本并按项目政策维护，skill 仓库内不保留同一模板的多份实体。

维护走查至少包含：纯后端补测试不启动 UI 全扫；UI 缺陷不强建数据库；CLI 交付不套 UI DoD；跨层功能共用计划和证据；必需集成失败不能由快速检查通过覆盖；同一截图按同一来源判定。静态引用正确只证明文件关系有效，不证明代理一定遵循路由。
