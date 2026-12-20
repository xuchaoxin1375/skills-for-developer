# 相关上下文管理方案对比

用于需要比较本 skill 之外的方案、判断当前 harness 不支持 `context_checkpoint` 时怎么回退，或用户明确询问 DCP / Magic Context / handoff 等替代方案时参考。

核查时点：2026-12-20；本机 OpenCode 2.6.6。除本仓库 `context-checkpoint` 插件做过单元测试与装载验证外，第三方插件及真实模型压缩链路未在本机逐一实测；版本、许可和行为以各自上游当前文档为准。

## 选型结论

- **同一长任务内主动管理上下文**：默认用本仓库 `context-checkpoint` skill + OpenCode 插件（阶段检查点 + 原生压缩）。
- **需要把相关但很重的阶段交给干净的新会话**：用 `opencode-handoff`；不相关任务的新会话仍由用户自行决定，不纳入本 skill 默认动作。
- **想在同一会话里让模型按需做选择性压缩/清理**：看 DCP；**想长期维持一个会话并跨会话积累记忆**：看 Magic Context。两者会与其他上下文管理插件冲突，不要同时接管。
- **其他 harness**：优先用其原生压缩入口，加本 skill 的检查点和回退流程；OpenAI Agents SDK 可在业务定义的阶段边界强制触发压缩。

## OpenCode 方案

| 方案 | 入口 / 安装 | 触发与工作机制 | 对上下文和 agent 工作的影响 | 适用与限制 |
| --- | --- | --- | --- | --- |
| OpenCode 原生 compaction | 内置；配置 `compaction.auto`、`buffer`、`keep.tokens`、`background`；TUI `/compact`；API `POST /api/session/{sessionID}/compact`；插件 API `ctx.session.compact` + `session.hook("compaction", ...)`；见 [Compaction](https://opencode.ai/docs/compaction/) | 接近窗口阈值自动触发，或用户/插件手动请求；把旧对话替换为结构化摘要，并保留最近约 `keep.tokens`（默认 15000）原文 | 同一会话延续；压缩有损，摘要包含目标、决策、文件、下一步等；阈值不理解任务阶段；会改变 prompt 前缀 | 所有方案的基础与兜底；本身不会让模型自主判断阶段，需要 skill + 工具或人工 `/compact` |
| 本仓库 `context-checkpoint` | `plugins/context-checkpoint/` + `skills/context-checkpoint`；OpenCode 插件链接后模型工具 `context_checkpoint(summary)` | 模型在阶段边界写自包含检查点并调用工具；插件调用 `ctx.session.compact`，`compaction` 钩子用检查点摘要替代默认摘要生成 | 同一会话内主动压缩；压缩内容由模型按当前任务挑选；最近 `keep.tokens` 原文仍保留；不改变既有自动压缩配置 | 默认可用于长/复杂任务；需要 OpenCode 插件；不自动监测 token，不创建新会话；provider 原生压缩模式下摘要钩子未验证；未做真实模型调用验收 |
| [DCP](https://github.com/Tarquinen/opencode-dynamic-context-pruning) | `@tarquinen/opencode-dcp` v3.2.2（AGPL-3.0-or-later）；`opencode plugin add @tarquinen/opencode-dcp@latest`；模型工具 `compress`、`/dcp-compress [focus]` | 模型根据任务完成情况选择压缩已关闭的片段/消息（range 或实验性 message 模式），只替换发给模型的内容，不改会话历史；另有重复工具输出去重、错误输入清理 | 同一会话内更细粒度地去掉旧工具输出与陈旧内容；压缩点之后 prompt cache 失效；模型看到的是摘要/占位，不是原始历史 | 适合长期同一会话、旧输出很多且由模型挑内容清理；README 说明开发放缓，新功能转向 Sleev；不要与其他上下文管理器叠加；未在本机实测 |
| [Magic Context](https://github.com/cortexkit/magic-context) | `@cortexkit/opencode-magic-context`（MIT）；`npx @cortexkit/magic-context@latest setup`；工具 `ctx_reduce`、`ctx_memory`、`ctx_search`、`ctx_expand`；命令 `/ctx-wrapup [messages_to_keep]` | 后台 historian 把旧原始历史压成分层摘要隔间；按重要度/年龄渲染；可关闭 agent 参与由后台自动处理；另有跨会话记忆与后台 dreamer 整理 | 同一会话可长期运行，尽量不打断流；缓存稳定设计比反复整段压缩更平滑；但有后台摘要模型调用和额外状态 | 适合长期项目会话与跨会话记忆；会接管并关闭内置压缩，需要配置 historian 模型，状态/配置面明显更大；与 DCP 互斥；README 记录测试过 OpenCode 2.6.5；未在本机实测 |
| [opencode-handoff](https://github.com/joshuadavidthomas/opencode-handoff) | `opencode-handoff` v0.7.0（MIT，要求 OpenCode v2.1.2+）；配置 `plugins: ["opencode-handoff"]`；`/handoff <goal>`、工具 `handoff_session`、`read_session`；见 [README](https://github.com/joshuadavidthomas/opencode-handoff/blob/main/README.md) | 分析会话并生成交接摘要与推荐文件，TUI 审核摘要/附件后创建新会话；新会话带旧 session ID 与 `read_session` 回查；也暴露 `handoff_session` 供模型调用 | 新会话上下文最干净：摘要 + 最多几个附件 + 阅读清单；旧会话保留；冷启动丢失 prompt cache，多一次摘要生成；摘要可能漏细节，靠审核框和 `read_session` 补 | 适合相关但旧细节很重的阶段切换；不擅长同一会话内微压缩；非 TUI 环境约 3 秒无人审核会直接开始新会话；未在本机实测 |
| [opencode-sessions](https://github.com/malhashemi/opencode-sessions) | `opencode-sessions`；模型工具 `session({ text, mode, agent })`，mode 为 `message` / `new` / `compact` / `fork` | 以工具驱动代理间交接、新建会话、带消息压缩和 fork；通过 `session.idle` 事件串联回合 | 同一会话 `compact` 或新建/分叉会话都可由模型触发；`compact` 后可带消息继续，但实现依赖事件时序 | 包依赖仍指向 OpenCode V1 SDK（`@opencode-ai/plugin ^0.15.18`），V2 兼容性需先验证；未在本机实测 |

DCP README 还推荐了其作者后续项目 **Sleev**（`sleev`，本地代理，声明支持 Claude Code、Codex、OpenCode、Pi、Hermes 等 harness）作为新建场景的替代入口；本机未验证。

## 其他 harness / 框架

| 方案 | 已讨论的机制 | 对当前方案的启示 |
| --- | --- | --- |
| Claude Code | `/compact [focus instructions]` 带重点压缩；`/rewind` 可 Summarize from here / up to here；`/autocompact` 调整阈值；`PreCompact` / `PostCompact` / `SessionStart(compact)` 等 hooks 保存和重新注入关键状态；见 [Context window](https://code.claude.com/docs/en/context-window) 与 [Hooks guide](https://code.claude.com/docs/en/hooks-guide) | 摘要可以给重点，压缩后主动注入关键约定；官方入口以用户触发或阈值触发为主，未文档化“模型调用压缩工具”。本 skill 在无 `context_checkpoint` 时回退到可见检查点 + 请用户执行 harness 压缩 |
| OpenAI Agents SDK | `OpenAIResponsesCompactionSession` 默认按阈值在每轮后自动压缩；可关闭自动触发并用 `run_compaction({"force": True})` 在业务定义的阶段边界、空闲时或每 N 轮强制检查点；见 [Sessions](https://openai.github.io/openai-agents-python/sessions/) | “应用/工作流定义阶段边界并强制压缩”是成熟模式；OpenCode 里对应 `ctx.session.compact` + 本 skill 的阶段判断 |
| Letta / MemGPT | 可自编辑 memory blocks，配合 sleep-time agent 在空闲时间后台整理/改写记忆；见 [Sleep-time compute](https://letta.com/blog/sleep-time-compute) | 长期记忆与后台整合是另一层能力；不能替代当前会话的窗口压缩，但适合跨会话/长期项目记忆 |
| Anthropic 平台 | 服务端 compaction（`compact_20260112`，阈值触发，最小约 50K token）、context editing（清理旧工具调用/thinking）、客户端 memory tool 文件记忆；见 [Context management](https://www.anthropic.com/news/context-management) | 按层处理：阈值压缩、工具结果清理、外置记忆；清理旧工具输出通常是低风险的第一步 |
| Anthropic context engineering 方法 | 长期任务三类手段：compaction（对话延续）、structured note-taking（阶段笔记）、sub-agent architectures（隔离大探索，只回传摘要）；见 [Effective context engineering for AI agents](https://www.anthropic.com/engineering/effective-context-engineering-for-agents) | 本 skill = 结构化检查点 + 压缩；长任务节流同时建议子代理隔离大阅读、文件化计划/大产物 |

## 使用边界

- 默认先走本 skill 的检查点路径；只有用户明确比较方案、需要换会话交接，或当前工具不可用且用户希望引入外部上下文管理器时，才读取并推荐本页替代方案。
- 不要把 DCP、Magic Context、本插件和内置自动压缩叠加成多套上下文接管者；选一个主要机制，并明确各自失败时的回退。
- 第三方插件的版本、许可、兼容性和卸载方式以各自上游说明为准；本页只是本会话调研时点的对比参考，不替代实际安装验证。
