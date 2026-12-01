# WorkBuddy 适配（国际版 / 国内版）

本文维护 **WorkBuddy** 这一个 harness 的目录映射、部署方式与已知差异。skill 实体、链接方式与通用分发规则以 README 的 Harness 映射与[仓库治理](skill-governance.md)为准；本文只写 WorkBuddy 特有的部分。

## 结论：哪些能共用公共位置

| 内容 | 能否共用 | 依据 |
| --- | --- | --- |
| 项目级 `AGENTS.md` | 能 | 项目上下文按 `CODEBUDDY.md` → `.codebuddy/CODEBUDDY.md` → `AGENTS.md` 顺序取，仓库根的 `AGENTS.md` 直接生效，无需适配 |
| 用户级 skill 目录（`~/.agents/skills`） | 不能 | 用户级 skill 根只有 `<配置目录>/skills`，另有 `<配置目录>/connectors/skills` 与安装包内置目录；没有 `~/.agents` 根 |
| 用户级全局 `AGENTS.md` | 不能 | 全局记忆走 `<配置目录>/memory/<uid>_memory.md`，个人档案走 `<配置目录>/<uid>-personal/`（`SOUL.md`、`IDENTITY.md`、`USER.md`）；没有公共 `AGENTS.md` 入口 |
| 第三方 skill 实体 | 实体可共用，链接需单独建 | 实体在 `~/.local/share/skills-for-developer/third-party`，与 harness 无关 |

因此 WorkBuddy **必须按自身目录适配**，「只链 `~/.agents/skills`」不足以覆盖。

WorkBuddy 自带「从其他 agent 导入」扫描（读 `~/.codex`、`~/.claude`、`~/.agents` 等目录），但它是把实体**复制**进自己的 skills 目录，会破坏真源唯一，不作为分发手段。

## 配置目录（国际版 / 国内版）

配置目录由安装包 `product.json` 的 `dataFolderName` 决定：

| 版本 | productName | 配置目录 | skills 目录 |
| --- | --- | --- | --- |
| 国际版 | `WorkBuddy AI` | `~/.workbuddy-ai` | `~/.workbuddy-ai/skills` |
| 国内版 | `WorkBuddy` | `~/.workbuddy` | `~/.workbuddy/skills` |

解析顺序：`WORKBUDDY_CONFIG_DIR` → 已存在的 `~/.workbuddy-ai` → 已存在的 `~/.workbuddy` → `~/.workbuddy-ai`。链接脚本按同一顺序取目录，多实例（`WORKBUDDY_INSTANCE_NUMBER`）不自动枚举，需用环境变量显式指定。

## 部署

```powershell
# Windows（Junction）
powershell -ExecutionPolicy Bypass -File scripts\link-skills.ps1 -Harness workbuddy
powershell -ExecutionPolicy Bypass -File scripts\link-skills.ps1 -Harness workbuddy -VerifyOnly
```

```bash
# Linux/macOS（symlink）
./scripts/link-skills.sh --harness workbuddy
./scripts/link-skills.sh --harness workbuddy --verify-only
```

- `-Harness all` / `--harness all` 现覆盖六套目录（含 WorkBuddy）。
- 第三方 skill 沿用同一 harness 名单：`python -X utf8 scripts/third-party-skills.py install --harness workbuddy`。
- 结构校验：`python -X utf8 scripts/check-skills.py --harness workbuddy`。
- 只链不改：WorkBuddy 的 `skills/` 下除链接外还有自身的迁移标记文件（`.disable_to_model_invocation_migration.json` 等），链接脚本不动它们。

## 生效与验收

1. skill 清单在**会话启动时**扫描；新增、删除或改名后要重开会话才反映。改已有 `SKILL.md` 的正文通常不必重启（正文按需读取），但描述变化要等下一次会话。
2. 验收顺序：`-VerifyOnly -Harness workbuddy` 全绿 → 新会话能列出并触发一个具体 skill → 触发后读到的正文路径落在真源仓库内。
3. 链接与可读性通过只证明分发正确，不证明模型一定自动选中；用户调用型 skill 仍需实际交互验收。

## 元数据与调用差异

- `SKILL.md` 必须有 YAML frontmatter 的 `name`、`description`；`name` 非字符串（如纯数字）会退回按目录名推断。
- 可识别字段：`allowed-tools`、`disable`、`disable-model-invocation`、`user-invocable`。
- WorkBuddy 还会把每个 skill 的调用开关另存到自身配置（`disableModelInvocation` / `userInvocable`），以本机配置为准；仓库侧只维护 frontmatter 默认值。
- 插件/连接器带入的 skill 与用户级 skill 同名时的优先级**未验证**；本仓库现有 skill 名与内置插件不重名。

## 已知限制

- 用户级全局规则没有公共入口：`config/global-AGENTS.md` 目前只分发到 OpenCode / ZCode。WorkBuddy 侧能否用 `<配置目录>/AGENTS.md` 共享全局规则**未验证**，不要假定可用。
- 全量链接会把 50+ 个 skill 的名称与描述带进每次会话；只需要一部分时用 `--include` 收敛。
- 国内版目录名按代码默认值 `.workbuddy` 推断；本机只实测了国际版（`WorkBuddy AI` 5.11.7，`dataFolderName = .workbuddy-ai`）。
