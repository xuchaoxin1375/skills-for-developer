---
name: htmlmini
description: >
  网页与 HTML 核心骨架提取：总结、分析、审查页面，或从 URL／本地快照取表格、榜单、分数与规格时先提取，不整份读取原始 HTML。
  常规静态提取走短路径，复杂渲染与排障按需读参考；普通网页正文默认优先于内置 web_fetch，webfetch 返回 Unable to fetch、403、超时或只拿到空壳时也先加载本 skill 换提取路线，缺失再回退。
  写采集规则前可侦查结构，但选择器与字段契约须回原始或渲染 DOM 核对。
  Also for English requests to summarize, review, or extract data from a page or HTML.
  写改页面与设计评审归 frontend-design／frontend-qa；批量采集、反爬与渲染调度归 resilient-browser-fetch；不处理 office/PDF 转换。
---

## 网页核心骨架提取

把 HTML 压成正文或界面骨架，避免将 CSS、脚本与样板灌入上下文。常规成功路径只需本文件，不预读浏览器引擎与故障案例。

## 最短执行路径

1. **复用输入**：已有新鲜原文或快照就本地提取，不为换工具重新抓取。只有 URL 时按 [network-access](../network-access/SKILL.md)选路；稳定直连无需代理，已知直连不稳的站点或慢直连按其规则改路。
2. **按目标选模式**：文章／博客／文档默认 `markdown`；营销／产品／定价／面板用 `ui`，缺长正文再补 `markdown`；表格层级和表单结构用 `html`。常用形态见下文“基础用法”，非常用参数才查工具 schema 或 `htmlmini --help`。
3. **一次抓取、按需复用**：需要多视图时保存 HTML 后本地切换模式，结果用工具自身 `--output` 落盘，不接 PowerShell 文本管道。检查内容是否覆盖目标字段，而不只看状态200。
4. **据提取结果回答**：正文有效就直接使用，不为形式回读整份原始 HTML。空壳、字段缺失或挑战页才进入[渲染与排障](references/rendering-and-troubleshooting.md)；缺失无法补齐就声明，不能编造数据。

### 取数预算与停止条件

先定义目标字段，再决定等多久；字段出现即停，预算耗尽即止。不要等"页面加载完毕"。

| 目标数据在哪 | 等待策略 | 预算 | 停止条件 |
|---|---|---|---|
| 静态 HTML 正文 / 表格 / FAQ | 抓完即停 | 2–5s | 目标字段出现 |
| SSR 流式 / 晚水合文本 | `domcontentloaded` + settle | 5–10s | 目标出现或 settle 到 |
| JS 图表数值 / 标签 | 等目标选择器/文本，不等 networkidle | 20–30s | 目标出现或预算耗尽 |
| 只在交互图 / 付费 API | 不渲染，换源或标注缺口 | — | 立即停 |
| 必须整页渲染 | 单页封顶 | 120–180s | 成功，或连续两次失败换源 |

停止规则：

- 目标字段出现即停；"加载完毕"不是停止条件。
- 同一方法连续两次失败，换源或降级，不第三次。
- 拿不到全表时降级到摘要 top-N、单模型页、文章相对变化，并标注缺口。
- 渲染前先查模型页 / 文章 / 对比页有没有现成数字；渲染产物落盘复用。

## 使用边界

- **与 `web_fetch` 的分层**：普通网页正文抓取默认先用 htmlmini，不先调用内置 `webfetch`；`webfetch` 只是下位兜底，仅在 htmlmini 不可用、用户指定、需要原始响应/非 HTML，或 htmlmini 换路后仍失败时使用（国内网络与 Cloudflare/IP 限制场景下 `webfetch` 失败率高，不作为默认网页抓取入口）。htmlmini 是内容提取层（抓取 + 去样板 + 多视图）；同一页面任务不必先抓一遍再转交；不为一次简单读取自动安装依赖。
- **挑战与拦截页换路**：确认 Cloudflare 挑战/拦截（`cf-mitigated: challenge`、本地化 `Just a moment...` / `请稍候…` 等）时，不在同一路径反复重试，也不据此写成来源不可用。若 harness 有配对好的真实浏览器 MCP/扩展（如 browse），优先用该真实浏览器只读打开目标页并提取正文；否则按 [resilient-browser-fetch](../resilient-browser-fetch/SKILL.md) 阶梯处理（已安装 scrapling 时先走求解引擎，或 `--python-bin auto`，必要时有头人工验证）。`--render=always` 只执行 JS，不负责求解挑战。失败页需记录实际路线、引擎与结果后再声明未取得正文。
- **客户端渲染页与只读打开**：静态提取只剩应用壳时，优先用 `--render=always`；若本机渲染通路缺可用代理或引擎、或渲染失败，而 harness 有已连接的真实浏览器 MCP/扩展（如 browse），直接只读打开目标页并提取正文。单次阅读不为找数据去逆向整包脚本或试调站内接口；显示数据已够回答就停。
- **托管提取备选**：已配置 Tavily 时，`tvly extract "<url>" --json` 可直接取回 Markdown（默认 `--format markdown`，支持 JS 渲染页面，一次最多 20 个 URL），适合本机提取不可用或不便的公开页面；URL 会交给第三方并按账户额度／套餐计费，登录态、内网和带会话参数的链接不上传，细节见[辅助读取渠道](references/aux-readers.md)。
- **选路不等于强制代理**：htmlmini 可能继承环境代理，不读取本机登记。需要绕过显式代理时用 `--proxy direct`（或 `--noproxy`），它同时跳过渲染通路的本地代理发现；仅省略参数时渲染子脚本才会在本机登记中取候选。确需代理时才显式传入，不要将省略参数等同于直连。
- **渲染通路的出口是它自己选的**：未显式传 `--proxy` 而进入渲染时，渲染子脚本会读本机登记并取第一个能建立 TCP 连接的候选（见日志 `render script discovers its own`；`--quiet` 下用 `--verbose` 重跑确认）。端口连通不代表该出口能过站点风控，命中 403 时不要据此判定站点不可达——站点对出口敏感时显式指定 `--proxy`，渲染仍失败就先确认日志里实际使用的出口。
- **SVG 与图标默认不保留**：`<svg>` 元素与 `data:image/svg+xml` 图片视为非正文，默认删除；`<img>` 有 `alt` 时保留 `alt` 文本。图表、信息图或需要矢量结构时用 `--keep-svg`（作用于 markdown/json/html 等结构模式；`text` 模式仍按纯文本删除）。`--extractor passthrough` 与 `--save-html` 是显式原样路径，不受影响。
- **本地提取不额外按次收费**：可按实际缺口补提取，但不因免费重复联网或穷举模式；第三方 reader 和托管服务另受费用授权约束。
- **骨架不是采集契约**：清洗产物不保留完整 `class`／`id`／`data-*`。理解与摘要可直接据骨架回答；写选择器、核对内嵌状态或接口字段时，定点回原始或渲染 DOM 验证，不整份读脚本。
- **覆盖度决定结论**：论坛、列表与榜单核对总数、分页或选中子集，不能把首屏缺席当作无数据。图表精确数字缺失就报告，不凭截图或不相关实体的首个分数填值。
- **浏览器分工**：本工具负责读懂页面，渲染与挑战处理归 [resilient-browser-fetch](../resilient-browser-fetch/SKILL.md)。先区分网络失败、权限、限流、可解挑战与终局封禁，不一见403／5xx就加渲染开关；`you have been blocked`／Error 1020 是出口级拒绝，换引擎无用，只能换出口。harness 有配对真实浏览器 MCP/扩展时，优先复用该已放行会话读取公开页面。

## 调用入口

### 基础用法

默认值就是常用路径，按目标选一行即可，不必先查 `--help`：

```shell
htmlmini "<URL>"                         # 文章、博客、文档：默认 Markdown 正文
htmlmini page.html                       # 本地快照，不联网
htmlmini page.html -u                    # 面板、仪表盘、表单：组件清单
htmlmini "<URL>" -j                      # JSON：title / used / stats 等
htmlmini "<URL>" --render=always         # 静态 200 但正文靠 JS 水合
htmlmini "<URL>" --save-html page.html   # 抓一次，后续换模式复用
```

来源可以是 `http(s)` URL、本地 `.html` 文件或 `-` (stdin)；省略来源时读 stdin。模式短选项：`-m` markdown、`-s` skeleton、`-t` text、`-j` json、`-T` title、`-u` ui。只有渲染引擎、代理、断言、超时等非常用参数才查 `htmlmini --help` (短版一屏) 或 `htmlmini --help full`。

Agent 与批量调用默认在命令末尾加 `--quiet`：成功时 stderr 零输出、stdout 载荷不变。用户要看进度、或本次需要阶段耗时与渲染链路时改用 `--verbose`；需要保留现场就加 `--log`（默认落系统临时目录，保留最近 20 份，失败时错误里带路径）。人在终端看进度时不必加。

- CLI：上面的命令；命令缺失时可直接调用本 skill 的 `src/cli.js`，缺依赖则回退可用工具或说明后再安装。
- MCP：仅调用实际暴露的文件、URL或HTML提取工具，参数以当前 schema 为准，不猜工具名。
- 排查实际提取引擎时使用 JSON 输出中的 `used`；非 HTML 输入在各模式下原样透传。

## 按需深入

| 条件 | 入口 |
| --- | --- |
| 渲染、挑战、解释器／浏览器选择或结果异常 | [渲染与排障](references/rendering-and-troubleshooting.md)的对应症状，不通读所有引擎 |
| 按页面类型、字段与快照复用查实例 | [使用案例](references/usage-cases.md) |
| 需要第三方 reader 或归档辅助 | [辅助读取渠道](references/aux-readers.md)，使用前确认授权 |
| 工具安装、架构与接口说明 | [README](README.md)；参数与默认值仍以工具帮助为准 |

## 自检与验证

- [ ] 是否先提取且覆盖目标字段，未整份读取原始HTML？
- [ ] 是否默认先调用 htmlmini、未先把内置 `webfetch` 当默认抓取入口？
- [ ] 遇到 Cloudflare 等挑战时，是否优先尝试配对真实浏览器 MCP/扩展或 scrapling/有头阶梯，并区分“未取得正文”与“来源不可用”，没有停在 `--render` 单一路径？
- [ ] 客户端渲染应用壳或渲染路径不可用时，是否先复用已连接的配对真实浏览器只读打开，未为单次阅读逆向站点接口？
- [ ] 是否先定义目标字段、静态命中即停，未为全量数据盲目渲染？
- [ ] 常见提取是否直接走基础用法，未先查 `--help`？
- [ ] agent / 批量调用是否加了 `--quiet`，没有把进度日志灌进上下文？
- [ ] 模式与页面类型是否相符，已有正文和多视图是否复用而非重抓？
- [ ] 是否区分实际路线与省略代理参数，静态成功后未启动无关诊断？
- [ ] 渲染失败时是否已确认日志里实际使用的出口（`--quiet` 下用 `--verbose` 重跑或读 `--log` 存档），并把「默认出口被拒」「可解挑战」与「终局封禁」分开？
- [ ] 终局封禁（`you have been blocked`／1020）是否直接换出口，没有继续换引擎/解释器/headful？
- [ ] 列表覆盖、原始契约与无法核验的字段是否如实处理？

维护时运行仓库结构、链接与分发校验；改变可执行参数时另核工具帮助与实际行为。仅调整入口与参考组织，不代表浏览器路径或端到端性能已经复验。
