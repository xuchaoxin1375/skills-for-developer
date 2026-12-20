## OpenCode 更新失败排查

本文记录 `opencode upgrade`、`opencode update` 或界面更新提示后的失败排查，重点覆盖 npm 镜像同步滞后导致的 `ETARGET`。配置与插件恢复见 [OpenCode 本机配置丢失与恢复](opencode-config-recovery.md)；通用依赖安装失败按 [依赖安装失败分诊](../skills/network-access/references/dependency-install-recovery.md)处理。

### 症状与根因

- **提示有新版本但升级失败**：OpenCode 的更新检查看到的 `latest` 与当前 npm registry 实际可安装的版本可能不同步。
- **典型错误**：npm 安装方式下，`opencode upgrade` 会执行 `npm install --global @opencode/cli@<version>`，并受 `npm config get registry` 影响。国内常用的 `https://registry.npmmirror.com` 对刚发布的 `@opencode/cli` 及平台二进制包（如 `@opencode/cli-windows-x64`）同步有延迟，期间元数据仍停在上一版本。

  ```shell
  $ npm install --global @opencode/cli@2.6.6
  npm error code ETARGET
  npm error notarget No matching version found for @opencode/cli@2.6.6.
  ```

- 这不是权限、文件锁或安装损坏，无需卸载重装，也不要为此长期修改全局 `.npmrc`。

### 诊断

先做只读核对，比较当前源与官方源的版本：

```powershell
opencode --version
npm config get registry
npm view @opencode/cli version
npm view @opencode/cli version --registry=https://registry.npmjs.org
npm view @opencode/cli-windows-x64 version --registry=https://registry.npmjs.org
```

- 当前源版本落后于官方源，即为镜像尚未同步；同时核对平台二进制包，避免主包已同步但平台包缺失。
- npm 调试日志在 `npm config get cache` 下的 `_logs/*-debug-0.log`，可确认实际执行的命令、使用的 registry 与错误。
- OpenCode 更新检查日志在 `~/.local/share/opencode/log/opencode.log`，搜索 `update check` 或 `OpenCode update available` 可看到 `current` 与 `latest`。

### 处理

- **等待同步后重试**：首选且不改任何源配置。镜像通常在几分钟到几十分钟内补齐，稍后重新执行 `opencode upgrade`。
- **一次性走官方源**：确认官方源已有目标版本后，用一次命令覆盖 registry，不修改全局配置：

  ```powershell
  npm install --global @opencode/cli@<version> --registry=https://registry.npmjs.org
  ```

  也可以只让本次升级进程使用官方源：

  ```powershell
  $env:npm_config_registry = 'https://registry.npmjs.org'
  opencode upgrade
  ```

  升级完成后关闭该环境变量即可。官方源在国内可能较慢，且平台包解包后约数百 MB，仅在镜像确实缺版本时使用。

- **不要误判安装失败**：安装日志可能提示 `install-scripts` 中 `@opencode/cli` 的 `postinstall` 未被 `allowScripts` 覆盖；该警告不等于更新失败，以 `opencode --version` 与安装目录 `package.json` 的版本为准。
- **运行中的服务仍是旧进程**：磁盘上的 CLI 更新成功只影响之后新启动的进程。已打开的 TUI 与后台服务需要重启后才使用新版本：
  - 在外部终端执行 `opencode service restart`；或退出所有 OpenCode 窗口后重新打开。
  - 不要在由该服务托管当前会话时直接重启，否则会中断会话；先确认没有未完成的工作。
- **验证**：

  ```shell
  $ opencode --version
  opencode v2.6.6

  $ opencode api get /api/info
  {"version":"2.6.5",...}
  ```

  `--version` 已显示目标版本而 `/api/info` 仍为旧版本，表示旧后台服务进程尚未重启，不代表安装失败。

### 实测案例（2026-12-20）

- 2.6.5 更新到 2.6.6：OpenCode 更新检查与日志已提示 `latest=2.6.6`，07:28 UTC 执行升级触发 `npm install --global @opencode/cli@2.6.6`，报 `ETARGET`（`@opencode/cli@2.6.6` 不存在）。
- 2.6.6 于 07:25:43 UTC 发布；当时 `registry.npmmirror.com` 的 `@opencode/cli` 与 `@opencode/cli-windows-x64` 最新均为 2.6.5，官方源已是 2.6.6。发布后约 3 分钟即重试，早于镜像同步。
- 使用 `npm install --global @opencode/cli@2.6.6 --registry=https://registry.npmjs.org` 一次安装成功（约 4.5 秒）；`opencode --version` 显示 `v2.6.6`，而正在运行的后台服务 `/api/info` 仍报告 `2.6.5`，需重启服务后生效。
