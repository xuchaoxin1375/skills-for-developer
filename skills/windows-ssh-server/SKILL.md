---
name: windows-ssh-server
description: >
  把 Windows 主机（Windows 10 1809+、Windows 11、Server 2019+）配置成 SSH 服务端，以及排查已配置却连不上、
  密码怎么输都不对、免密不生效、sshd 起不来、22 端口被占用等问题；覆盖 in-box OpenSSH Server 安装、
  服务自启、防火墙、密码与公钥认证、管理员 authorized_keys 与 ACL、默认 shell、非默认端口、日志与登录排障，
  WSL 发行版内跑 sshd 的差异按需读 references。
  只把 Windows 当 SSH 客户端、端口转发与内网穿透方案设计不在本 skill。
---

# Windows 作为 SSH 服务端

## 适用范围

需要让一台 Windows 主机接受 SSH 登录时加载：首次安装 OpenSSH Server、开机自启、放行防火墙、选择密码或公钥认证、给管理员配免密、换默认 shell、换端口，或登录失败要定位原因。产出是一台可验收的服务端：服务在跑且自启、目标端口在监听、防火墙放行同一端口、认证方式对目标账号真实生效。

不在本 skill：

- 只把 Windows 当客户端连 Linux 或其他主机：按常规客户端做法即可，不需要安装服务端。
- 端口转发、隧道、内网穿透的方案选型：本 skill 只涉及让 sshd 能被连上。
- 下载、代理、镜像与安装失败的链路问题，按 [network-access](../network-access/SKILL.md) 分诊。
- PowerShell 执行细节（编码、引号、退出码）按 [shell-pitfalls](../shell-pitfalls/SKILL.md)；
  改这两个脚本或新增脚本前读 [scripting-best-practices](../scripting-best-practices/SKILL.md)。
- 本机已有哪些运行时、包管理器与浏览器，按 [resource-inventory](../resource-inventory/SKILL.md)。

## 最短执行路径

1. **只读体检**：先跑诊断脚本，一次拿到服务、端口、防火墙、配置与日志状态，不要逐项手工探测。

   ```powershell
   pwsh -NoProfile -File ./scripts/Test-WindowsSshServer.ps1
   ```

2. **部署或修配置**（管理员会话）：脚本幂等，重复执行安全；`-DefaultShell pwsh` 可省略表示不改。`sshd.exe` 还在但服务注册丢失或只剩残缺注册表键时，脚本会用现有二进制重建服务，保留配置与主机密钥。可选功能装不上时改走独立发行版：`-InstallSource msi -PackagePath <msi>`（下载通道与校验见[安装回退](references/install-fallbacks.md)）。

   ```powershell
   pwsh -NoProfile -File ./scripts/Install-WindowsSshServer.ps1 -Port 22 -DefaultShell pwsh
   ```

3. **配免密**（可选）：`-AddAuthorizedKey` 按目标账号是否属于管理员组自动选文件并收紧 ACL。

   ```powershell
   $key = Get-Content "$env:USERPROFILE\.ssh\id_ed25519.pub" -Raw
   pwsh -NoProfile -File ./scripts/Install-WindowsSshServer.ps1 -AddAuthorizedKey $key
   ```

4. **从另一台设备验收**：`ssh -vvv <user>@<host>` 看到认证通过并进入预期 shell；免密用
   `ssh -o BatchMode=yes <user>@<host> exit` 期望返回 0。

5. **失败**按下方决策表定位；服务端日志与前台调试细节见[排障](references/troubleshooting.md)。

两个脚本的职责：`Test-WindowsSshServer.ps1` 只读、任何权限可跑，用于体检和验收；
`Install-WindowsSshServer.ps1` 需要管理员，只做“确保”动作（缺什么补什么），不重写整份 `sshd_config`。
跳过脚本、手工配置时，按下面的事实逐项核对。

## 执行注意事项

- **提权不等于能收回输出**：`Install-WindowsSshServer.ps1` 与 `Uninstall-WindowsSshServer.ps1` 要求管理员；`Test-WindowsSshServer.ps1` 任何权限可跑，但可选功能、`sshd -t`/`-T`、防火墙和管理员公钥 ACL 在非管理员会话只显示 `Unknown`，`Fail 0` 不代表全部通过，完整验收要在管理员会话再跑一次。
- **UAC 提权进程是独立会话**：agent/OpenCode 里用 `Start-Process -Verb RunAs` 提权时，父会话的 PowerShell 变量、函数和进程内编码设置不保证继承，标准输出也不会自动回传。让提权脚本把日志与退出码写到临时目录再读取，不要只凭没有报错就判断成功。
- **重定向日志按实际编码读**：`Start-Process -RedirectStandardOutput` 写的是子进程自己的输出编码；中文 Windows 下未设编码的子进程通常按 GBK（936）写出，直接 `Get-Content -Encoding UTF8` 会读到 `U+FFFD` 乱码。让子进程在首次输出前设置 `[Console]::OutputEncoding = [System.Text.Encoding]::UTF8`（本目录三个脚本已内置）；临时 helper 没有设置时按 OEM/实际代码页读取或先按字节解码。详见 [shell-pitfalls 的提权与 Start-Process 重定向子进程编码](../shell-pitfalls/references/encoding-read.md#提权与-start-process-重定向子进程编码)。
- **安装成功不等于远程登录已验收**：脚本默认不添加授权公钥，且保持密码认证开启；未配公钥的账号只能密码登录，不要据此声称免密已验证。免密要从另一台设备用 `ssh -o BatchMode=yes` 实测，管理员公钥写错文件或 ACL 未收紧都会失败。
- **默认 shell 与配置备份**：`-DefaultShell keep` 不改注册表值，但会拒绝不存在的路径和 `current` 跳转目录；写入具体版本路径后，Scoop 等包管理器升级删除旧版本目录会导致登录像密码错误，升级后重跑诊断并按需修正。每次部署都会在 `%ProgramData%\ssh\` 留下 `sshd_config.bak-<时间戳>`，确认结果后按需清理；`sshd -t` 失败时脚本自动回滚到本次备份。

## Windows 上的位置与默认值

| 项目 | 位置或默认值 |
| --- | --- |
| 服务名 | `sshd`（显示名 `OpenSSH SSH Server`）；`ssh-agent` 默认 Disabled，只有客户端用密钥登录才需要 |
| 服务端二进制 | 可选功能在 `%SystemRoot%\System32\OpenSSH\`；MSI/zip 在 `%ProgramFiles%\OpenSSH\` |
| 配置文件 | `%ProgramData%\ssh\sshd_config`，首次启动服务时生成；改动后必须重启服务 |
| 主机密钥 | `%ProgramData%\ssh\ssh_host_*`，首次启动时生成 |
| 管理员公钥（仅当 `Match Group administrators` 生效时） | `%ProgramData%\ssh\administrators_authorized_keys`（ACL 需收紧） |
| 普通用户公钥；管理员 `Match` 被注释或缺失时管理员同样使用 | `%USERPROFILE%\.ssh\authorized_keys` |
| 默认 shell | 注册表 `HKLM:\SOFTWARE\OpenSSH` 值 `DefaultShell`；未设置时为 `cmd.exe` |
| 日志 | 默认写入事件日志 `OpenSSH/Operational`；`SyslogFacility LOCAL0` 才写文件到 `%ProgramData%\ssh\logs\`（10.x 有 `sshd.log` 与 `sshd-session.log` 两份） |
| 防火墙规则 | 安装时创建 `OpenSSH-Server-In-TCP`，端口写死在规则里；Win32-OpenSSH 手工步骤建的规则名是 `sshd`，脚本与诊断两者都兼容 |

## 会改变结论的 Windows 事实

- **认证只有 `password` 和 `publickey`**。`AuthenticationMethods` 只能组合这两者；没有 keyboard-interactive，也就没有 PAM、OTP、短信二次验证。
- **密码是 Windows 账户密码**，不是 PIN、指纹或 Windows Hello。Entra ID（Azure AD）账户不支持公钥认证；域账号的用户名格式见排障参考。
- **管理员公钥位置以生效的 `AuthorizedKeysFile` 为准，不能只看账号是否属于管理员组**。`Match Group administrators` 生效时管理员写 `%ProgramData%\ssh\administrators_authorized_keys`；该块被注释、缺失或全局 `AuthorizedKeysFile .ssh/authorized_keys` 生效时，管理员同样写 `%USERPROFILE%\.ssh\authorized_keys`。先用 `sshd -T -C "user=<账号>,host=<主机>,addr=<地址>"` 核对 `authorizedkeysfile`（或检查 `sshd_config` 及其 `Include`），写完用 `ssh -o BatchMode=yes` 验证；只按组硬编码常导致“密码能登、免密反复 `Permission denied`”。
- **追加指令要插到第一个 `Match` 之前**。默认配置末尾的 `Match` 块会吞掉其后所有行，把它们变成“只对管理员生效”。这正是“改完配置只有一半账号受影响”的根因。
- **`DefaultShell` 指向的 exe 必须存在，且不要落在包管理器的 `current` 跳转目录**（如 `...\scoop\apps\powershell\current\pwsh.exe`）。这两种情况客户端都表现为“密码怎么输都不对”，只有服务端日志写着 `not allowed because shell ... does not exist`；写具体版本路径或系统自带 `powershell.exe`，版本路径在包升级后失效，届时重跑部署脚本。诊断脚本会把当前跳转目录标为 Warn、把具体版本路径标为带提醒的 Pass；部署脚本在 `-DefaultShell keep` 时遇到这两种坏路径直接报错，要求显式选择 shell。
- **服务注册可能单独丢失**。半卸载或修复中断后，`sshd.exe` 与 `%ProgramData%\ssh` 还在、MSI 产品仍登记，但服务从 SCM 消失，`HKLM:\SYSTEM\CurrentControlSet\Services\sshd` 可能只剩 `DelayedAutostart`、`FailureActions` 之类的残缺值；`sc query sshd` 报 `1060`，启动记录常见事件 `7000`“系统找不到指定的路径”。部署脚本会清理残缺键并用现有二进制重新注册；不要急着重装覆盖数据。
- **照抄 Linux 的 `sshd_config` 会踩空**。Windows 版不支持 `StrictModes`、`PrintMotd`、`PrintLastLog`、`PidFile`、`AcceptEnv`、`PermitUserEnvironment`、`X11Forwarding`、`HostbasedAuthentication`、`KerberosAuthentication`、`KbdInteractiveAuthentication`、`PermitTunnel` 等指令；写进去可能启动失败或静默无效。用 `sshd -T` 看实际生效值，不要只看文件里写了什么。
- **`AllowUsers` / `DenyUsers` 的账号名必须小写**，域账号写成 `user?domain*` 形式，不是 Linux 的 `@` 写法。
- **改 `Port` 要同时改防火墙规则**，规则里的端口是固定值；只改 `sshd_config` 会得到“服务在监听但外部连不上”。
- **WSL2 的 `networkingMode=mirror` 会抢占 22 端口**，表现为 `Bind to port 22 on 0.0.0.0 failed: Permission denied`；改用其他端口或调整 WSL 网络模式的取舍见[端口与防火墙](references/port-and-firewall.md)。
- **解析 sshd 一律按服务 ImagePath**。`Get-Command sshd` 可能命中 PATH 上残留的另一套（例如待重启才移除的 in-box 文件），命令行验证与实际服务的二进制不是同一份时，结论全部失真。Scoop 等包管理器的 `shims\sshd.exe` 只是转发器，不能当服务二进制；`scoop which sshd` 返回包内真实路径，部署与诊断脚本在服务缺失时会沿它还原真实路径再比对。
- **in-box 服务端可能是“半新半旧”载荷**。同目录客户端已更新到 9.5、`sshd.exe` 仍是 7.7 时，服务启动会因缺少 `BN_init` 等旧符号失败（弹窗“无法找到入口”，服务日志 `7009` 超时等待）。先比版本，别调配置。
- **`Remove-WindowsCapability` 可能返回 `RestartNeeded=True`**，旧二进制在重启前仍留在 `System32\OpenSSH` 并占住 PATH。
- **`sshd -t` / `sshd -T` 需要管理员**。主机密钥仅 SYSTEM 与 Administrators 可读，非提权执行会得到 `no hostkeys available`，这不是配置错误。
- **10.x 的会话日志单独一份**：`sshd.log` 只记监听进程，认证与会话细节在 `sshd-session.log`。
- **`sshd -T` 才是生效配置**，服务启动时才读文件；改完不重启服务，`-T` 与客户端看到的都还是旧行为。

## 排障决策表

| 现象 | 先查 | 处置 |
| --- | --- | --- |
| 客户端超时或连接被拒 | 服务状态、端口监听、防火墙规则端口 | 服务未启动先启动；监听端口与规则端口不一致就统一到实际端口 |
| 连上后反复要密码、`Permission denied` | 服务端日志、`sshd -T` 的认证项 | 密码不是 PIN；确认 `PasswordAuthentication`、`AllowUsers` 未排除该账号；确认默认 shell 路径存在 |
| 免密不生效但密码能登 | 目标账号生效的 `AuthorizedKeysFile`（`sshd -T -C user=...`）与对应文件、该文件 ACL | 按生效路径写对应文件；使用 `administrators_authorized_keys` 时收紧 ACL |
| sshd 启动后立刻停止 | `sshd -t` 语法、服务事件日志、二进制版本 | 语法错误、端口被占用、主机密钥 ACL 异常；弹窗“无法找到入口 `BN_init`”说明 sshd 与同目录 ssh 版本不同代，换独立发行版 |
| 服务列表没有 `sshd`，或 `sc query sshd` 报 `1060`，系统日志事件 `7000`“系统找不到指定的路径” | `sshd.exe` 与 `%ProgramData%\ssh` 是否还在、服务注册表键是否残缺 | 管理员重跑部署脚本用现有二进制重新注册；仍失败再用原始 MSI 修复，见[排障](references/troubleshooting.md) |
| 服务端已 `Accepted key` 但客户端 `Permission denied` | 私钥是否带口令、是否用了 `BatchMode=yes` | 带口令私钥在 BatchMode 下无法提示输入，客户端会放弃签名；改用无口令密钥或 ssh-agent |
| 日志里看不到认证细节 | 是否只看了 `sshd.log` | 10.x 的会话日志在 `sshd-session.log`；也可临时开 `LogLevel DEBUG3` |
| 登录成功但立刻断开 | 注册表 `DefaultShell` 指向的 exe | 改成实际存在的 `powershell.exe` 或 `pwsh.exe` 绝对路径 |
| 只有管理员能登、普通用户一律拒绝 | 配置中 `Match` 块的位置 | 把全局指令移到第一个 `Match` 之前 |
| 域账号密码正确仍被拒 | 用户名格式与大小写 | 用 `host\user` 或 `user@host`；配置里用 `user?domain*` |

具体命令、日志字段与事件日志查询见[排障](references/troubleshooting.md)。

## 免密认证的正确做法

先确定目标账号生效的 `AuthorizedKeysFile`，再写入对应文件；不要仅按账号是否属于管理员组硬编码位置：

```powershell
sshd -T -C "user=<账号>,host=<主机>,addr=<地址>" | Select-String '^authorizedkeysfile '
```

| 生效配置 | 写入文件 | 附加要求 |
| --- | --- | --- |
| `Match Group administrators` 生效且 `AuthorizedKeysFile __PROGRAMDATA__/ssh/administrators_authorized_keys` | `%ProgramData%\ssh\administrators_authorized_keys` | `icacls /inheritance:r` 后只授予 Administrators 与 SYSTEM 完全控制 |
| 全局 `AuthorizedKeysFile .ssh/authorized_keys`，或管理员 `Match` 块被注释/缺失 | 目标账号的 `%USERPROFILE%\.ssh\authorized_keys` | 仅该用户与 SYSTEM/Administrators 可写 |
| 其他自定义路径（含 `Include` 子配置、`Match User` 等） | 按 `sshd -T -C` 或实际配置解析结果 | 按 sshd 的权限要求核对文件 |

用 `-AddAuthorizedKey` 时脚本优先按 `sshd -T -C` 解析生效路径并去重、按需设置 ACL；无法读取 `sshd -T -C` 时才退回按管理员组判断并告警。手工操作、权限修复脚本与常见失败形态见[公钥与 ACL](references/pubkey-acl.md)。

## 验收清单

- [ ] `Get-Service sshd` 为 Running，StartType 为 Automatic。
- [ ] 目标端口在 `Get-NetTCPConnection -State Listen` 中由 `sshd` 进程持有。
- [ ] 存在已启用的入站规则，且 `LocalPort` 等于实际端口。
- [ ] `sshd -t` 无输出；`sshd -T` 的 `port`、`passwordauthentication`、`pubkeyauthentication` 与预期一致。
- [ ] 另一台设备 `ssh -vvv <user>@<host>` 能完成认证并进入预期 shell。
- [ ] `sshd -T -C "user=<账号>,host=<主机>,addr=<地址>"` 的 `authorizedkeysfile` 与目标账号实际写入文件一致。
- [ ] 配了免密时，`ssh -o BatchMode=yes <user>@<host> exit` 返回 0。
- [ ] 事件日志 `OpenSSH/Operational` 能看到本次登录，或 `%ProgramData%\ssh\logs\` 下的日志有记录。
- [ ] 已记录回滚入口：`sshd_config` 备份路径、防火墙规则名、改过的注册表值。

## 按需读取

| 条件 | 入口 |
| --- | --- |
| 认证失败、密码总不对、服务起不来、要定位日志 | [排障](references/troubleshooting.md) |
| 配免密、管理员公钥、ACL 与权限修复 | [公钥与 ACL](references/pubkey-acl.md) |
| 改端口、防火墙规则同步、WSL 抢占 22 | [端口与防火墙](references/port-and-firewall.md) |
| 用 WSL 发行版当服务端，而不是原生 Windows | [WSL 内跑 sshd](references/wsl-sshd.md) |
| 可选功能装不上（无 Windows Update、内网、离线）或要卸载回滚 | [安装回退与卸载](references/install-fallbacks.md) |
| 要移除服务端 | `scripts/Uninstall-WindowsSshServer.ps1 -WhatIf` 预览；默认保留配置与主机密钥，`-PurgeData` 才清数据 |
| 跑 `Test-WindowsSshServer.ps1` 想先知道检查项与退出码含义 | 脚本自身 `Get-Help ./scripts/Test-WindowsSshServer.ps1 -Full` |

## 依据与维护

- [Get started with OpenSSH Server for Windows](https://learn.microsoft.com/en-us/windows-server/administration/openssh/openssh_install_firstuse)：可选功能名、安装后启动与防火墙核对。
- [OpenSSH Server configuration for Windows](https://learn.microsoft.com/en-us/windows-server/administration/openssh/openssh_server_configuration)：Windows 专有配置项、不支持的指令清单、`administrators_authorized_keys` 的 ACL 要求、默认 shell 注册表。
- [Key-Based Authentication in OpenSSH for Windows](https://learn.microsoft.com/en-us/windows-server/administration/openssh/openssh_keymanagement)：普通用户与管理员两条公钥路径、SID 形式的 ACL 写法。
- [Win32-OpenSSH Releases](https://github.com/PowerShell/Win32-OpenSSH/releases)：可选功能不可用时的独立发行版；注意区分稳定版与 `-Preview` 标签。
- [Install Win32 OpenSSH](https://github.com/PowerShell/Win32-OpenSSH/wiki/Install-Win32-OpenSSH)：独立发行版用 `install-sshd.ps1` 注册服务的原厂步骤、`powershell.exe -ExecutionPolicy Bypass -File` 执行方式、防火墙与自启设置。

2026-11-22 按上述文档与 Windows 10 19044 实测核对。维护时同步更新 README 索引行并跑仓库校验脚本。
