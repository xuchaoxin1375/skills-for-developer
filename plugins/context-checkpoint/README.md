# context-checkpoint（OpenCode 插件）

给 OpenCode 模型提供 `context_checkpoint` 工具：在长任务的阶段边界提交模型自己写的检查点摘要，然后请求 OpenCode 原生压缩旧上下文；`compaction` 钩子使用这份摘要替代默认摘要生成。判断“何时该压缩、摘要写什么”由 `skills/context-checkpoint` 负责，本插件只做机械执行。

## 做什么

| 能力 | 行为 |
| --- | --- |
| 注册工具 | 向模型暴露 `context_checkpoint({ summary })`；`summary` 必填且去除首尾空白后不能为空 |
| 请求压缩 | 保存按 sessionID 隔离的待用摘要，调用 `ctx.session.compact({ sessionID })`；压缩在下一个 step boundary 生效 |
| 接管摘要 | 注册 `ctx.session.hook("compaction", ...)`，有待用摘要时设置 `event.result = { summary }`，跳过默认摘要模型调用 |
| 过期保护 | 待用摘要超过 `PENDING_TTL_MS`（10 分钟）后不会被后续压缩采用，避免旧摘要污染无关压缩 |
| 实例共享 | 待用摘要存于 `Symbol.for("opencode.plugin-registry.context-checkpoint.pending")` 对应的进程级 Map；热重载期间工具与钩子落在不同实例也能匹配 |
| 诊断日志 | 写 `<系统临时目录>/opencode/context-checkpoint.log`，记录 setup、工具排队、摘要应用或失败原因 |

工具调用示例：

```json
{ "summary": "## 检查点\n- 目标：完成鉴权迁移\n- 已完成：回调处理改造并通过测试\n- 关键决策：不兼容旧会话格式\n- 下一步：验证登录流程\n- 关键文件：<项目相对路径>\n- 风险：未验证刷新令牌过期" }
```

## 不做什么

- 不自动判断 token 阈值或任务阶段，也不自动注入提醒；由模型按 `skills/context-checkpoint` 的规则调用工具。
- 不创建新会话，不做 handoff、会话历史迁移或历史检索。
- 不关闭或替代内置自动压缩；未调用本工具时，OpenCode 仍按自身配置压缩，此时走默认摘要。
- 不保证跨进程重启保留待用摘要：待用表只在当前服务进程内有效；重启后压缩会退回内置摘要。

## 已知边界

- 依赖 OpenCode V2 插件接口 `ctx.tool.transform`、`ctx.session.compact`、`ctx.session.hook("compaction")`；接口不存在时 setup 会记录诊断并跳过工具注册。
- 若当前会话/提供商使用 provider 原生压缩（`settings.compaction.type = "native"`），本插件摘要钩子是否参与未验证；默认 summary 压缩模式下按 OpenCode 文档行为。
- 压缩保留的最近原文由 OpenCode `compaction.keep.tokens` 决定（默认约 15k token）；检查点只控制被摘要的旧上下文，不会删除最近原文。
- 与其他也注册 `compaction` 钩子的插件同时使用时，摘要写入顺序取决于宿主执行顺序；本插件不协调第三方上下文管理插件。
- DCP、Magic Context、opencode-handoff 等相关方案对比见 [`skills/context-checkpoint/references/alternatives.md`](../../skills/context-checkpoint/references/alternatives.md)。

## 分发与本机链接

真源在本仓库 `plugins/context-checkpoint/`；本机通过链接脚本建 Junction / symlink 到 `~/.config/opencode/plugins/context-checkpoint`，OpenCode 自动发现：

```sh
# Windows
powershell -ExecutionPolicy Bypass -File scripts\link-plugins.ps1 -Include context-checkpoint

# Linux / macOS
./scripts/link-plugins.sh --include context-checkpoint
```

装载失败是静默的，必须核对：

- 服务端日志 `~/.local/share/opencode/log/opencode.log` 出现 `loading plugin`，且插件 id 为 `context-checkpoint`；
- 诊断文件 `<系统临时目录>/opencode/context-checkpoint.log` 出现 `setup ... hasTool=true hasCompact=true hasHook=true`；
- 成功调用后出现 `checkpoint queued` 与 `summary applied` 行。

## 本地验证

```bash
node --test test/plugin.test.ts
```

测试覆盖：工具注册与摘要校验、请求压缩与钩子摘要应用、空摘要拒绝、compact 失败清理、热重载跨实例共享、过期摘要忽略、缺少 compaction 钩子时的内置摘要回退、缺少必要 API 时静默跳过。

版本号按日期时间打（`YYYY.MM.DD.HHmm`），唯一真源是 `package.json` 的 `version`：

```bash
npm run stamp
node scripts/stamp-version.mjs 2026.12.20.1105
```

## 实测记录

| 日期 | 环境 | 范围 | 结果 |
| --- | --- | --- | --- |
| 2026-12-20 | Node 24.21.0 | `node --test test/plugin.test.ts` | 通过（8 项） |
| 2026-12-20 | OpenCode 2.6.6 / Windows | 链接后的服务端装载检查 | 通过：服务端日志出现 `loading plugin`，诊断行 `setup hasTool=true hasCompact=true hasHook=true`，模型工具目录出现 `context_checkpoint` |
| 2026-12-20 | OpenCode 2.6.6 / Windows | 真实模型调用 `context_checkpoint` 与压缩完成事件 | 未执行（未消耗模型请求），待真实会话验证 |
