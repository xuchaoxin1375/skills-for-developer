# 登录与服务排障

Windows 上 sshd 的失败大多不在网络，而在账号解析、默认 shell、公钥位置和配置块作用域。按“客户端日志 → 服务端日志 → 生效配置 → 端口与防火墙”的顺序收敛，比反复重装快。

## 日志在哪

默认只写事件日志，不落文件：

```powershell
Get-WinEvent -LogName 'OpenSSH/Operational' -MaxEvents 20 |
    Select-Object TimeCreated, Id, LevelDisplayName, Message | Format-List
```

事件查看器里的路径是 `Applications and Services Logs > OpenSSH > Admin / Operational / Debug`。

`Get-WinEvent` 返回“没有匹配事件”时不能据此判断没有失败认证：日志通道可能没有记录或当前级别未写入。此时先用 `sshd -T -C "user=<账号>,host=<主机>,addr=<地址>"` 核对生效配置，再对照目标授权文件、ACL 与客户端 `ssh -vvv` 的服务端认证方法；必要时临时开启 `DEBUG3` 或前台 `sshd -ddd` 复现。

需要可 grep 的文件日志时，在 `%ProgramData%\ssh\sshd_config` 的全局区（第一个 `Match` 之前）设置：

```sshd
SyslogFacility LOCAL0
LogLevel DEBUG3
```

重启服务后写入 `%ProgramData%\ssh\logs\`。10.x 起日志分两份：`sshd.log` 只记监听进程，认证与会话细节在 `sshd-session.log`；只 grep 前者会看不到任何一次登录。`DEBUG3` 只用于排障，定位完改回 `INFO`：日志会记录每次认证尝试的细节。

文件日志没有轮转，`sshd-session.log` 会持续增长。确认过排障结论后按需归档或清空（先停服务再清，避免句柄占用）：

```powershell
Stop-Service sshd
Move-Item "$env:ProgramData\ssh\logs\sshd-session.log" "$env:ProgramData\ssh\logs\sshd-session.$(Get-Date -f yyyyMMdd).log"
Start-Service sshd
```

长期保留审计记录时改为定期归档，而不是一直开 `DEBUG3`：`INFO` 已经记录 `Accepted`/`Failed` 与来源地址。

## 前台抓实时错误

事件日志不够用时，停掉服务、前台运行 sshd，再让客户端连一次：

```powershell
Stop-Service sshd
& "$env:SystemRoot\System32\OpenSSH\sshd.exe" -ddd
# 另开一个客户端会话重试，然后 Ctrl+C 退出前台进程
Start-Service sshd
```

`-ddd` 是调试级别；`-d` 只处理一次连接就退出。前台跑完必须把服务启回来，否则下次重启前一直不可用。

## 客户端日志怎么读

```powershell
ssh -vvv <user>@<host>
```

| 客户端输出 | 含义 |
| --- | --- |
| `Connection refused` | TCP 到达但没有监听：服务没起、端口不对，或被本地策略拦 |
| `Connection timed out` | 报文没到达：防火墙规则、网段、路由 |
| `Authentications that can continue: publickey,password` | 认证列表正常，问题在凭据或账号 |
| `Authentications that can continue: publickey` | 服务端关了密码认证 |
| `Permission denied (publickey,password)` | 连接已到服务端，被认证拒绝，转看服务端日志 |
| `Permission denied (publickey)` | 只提示公钥：公钥文件位置、ACL 或密钥算法不被接受 |
| `no matching host key type found` | 客户端过旧，不接受服务端的算法 |

## 服务端日志关键行

| 日志片段 | 原因与处置 |
| --- | --- |
| `not allowed because shell <path> does not exist` | `DefaultShell` 指向的 exe 不存在；改注册表或改回 `cmd.exe` |
| `Failed password for invalid user <name>` | 用户名解析失败：大小写、域前缀、账号不存在 |
| `Failed password for <name>` + 密码确实正确 | 密码是账户密码而非 PIN；账号禁用、过期、空密码同样落在这里 |
| `Bind to port <n> ... failed: Permission denied` | 端口被占用（多为 WSL 或另一份 sshd），换端口或停占用方 |
| `User <name> not allowed because shell <path> does not exist` | `DefaultShell` 指向的 exe 不存在或经过包管理器的 `current` 跳转目录；改成具体版本路径或系统 `powershell.exe` |
| `Accepted key ... found at ...` 之后客户端立刻断开 | 私钥带口令而客户端用 `BatchMode=yes`，无法提示输入口令；用无口令密钥或装载到 ssh-agent |
| `Accepted publickey for <name>` | 公钥认证成功；此后的问题在 shell 启动而非认证 |
| `Connection closed by authenticating user` | 客户端主动放弃：算法协商失败或多次认证失败 |
| `fatal: Timeout before authentication` | 客户端连上但不完成认证，常见于代理或端口探测 |

## 生效配置与账号状态

```powershell
sshd -t        # 语法检查，无输出即通过；需管理员，否则报 no hostkeys available
sshd -T | Select-String '^(port|passwordauthentication|pubkeyauthentication|authorizedkeysfile|allowusers|denyusers|allowgroups|denygroups|authenticationmethods|permitrootlogin|subsystem) '
sshd -T -C "user=<账号>,host=<主机>,addr=<地址>" | Select-String '^authorizedkeysfile '
Get-LocalUser <name> | Format-List Name, Enabled, PasswordExpired, PasswordRequired, LastLogon
```

`sshd -t` / `sshd -T` 都要读主机密钥，而主机密钥只授权给 SYSTEM 与 Administrators。普通会话执行会得到 `no hostkeys available -- exiting.`，这不代表配置有错，换管理员会话复核即可。

`sshd -T` 输出的是解析后的生效值，比读文件可靠；但它同样要求服务重启才反映新文件。`authorizedkeysfile` 可能受 `Match Group administrators`/`Match User` 影响，判断某个账号实际写哪个文件要用带 `-C` 的账号级求值，不要只看不带 `-C` 的全局输出或只按管理员组推断。

## 别名与直连 IP 不一致

客户端 `~/.ssh/config` 的 `Host` 块可以改 `HostName`、`Port`、`IdentityFile`、`ProxyJump` 等；`ssh <别名>` 与 `ssh <用户>@<IP>` 可能走不同端口或目标。排查前用 `ssh -G` 对比解析后的生效值：

```powershell
ssh -G <别名> | Select-String '^(hostname|user|port|proxyjump) '
ssh -G <用户>@<IP> | Select-String '^(hostname|user|port|proxyjump) '
```

脚本或函数显式传 `-p 22` 会覆盖客户端配置中的端口；别名能连而 IP 超时时先核对这一点。

## 端口与占用

```powershell
Get-NetTCPConnection -State Listen | Where-Object LocalPort -in 22,22022 |
    Select-Object LocalAddress, LocalPort, OwningProcess
netstat -ano | findstr ':22'
```

监听存在但外部连不上，问题在防火墙规则端口与实际端口不一致，见[端口与防火墙](port-and-firewall.md)。

## 逐步最小化验证

1. 服务端自测：在本机 `ssh <user>@localhost`，绕过防火墙与网段问题。
2. 自测通过、外部失败：查防火墙规则端口与网段限制。
3. 自测也失败：`sshd -T` 看认证配置，再看服务端日志的拒绝原因。
4. 密码能过、公钥不过：按[公钥与 ACL](pubkey-acl.md) 核对文件位置与权限。

## 服务启动失败

先在服务事件日志里看具体错误，再看二进制本身：

```powershell
Get-WinEvent -FilterHashtable @{ LogName = 'System'; StartTime = (Get-Date).AddMinutes(-15) } |
    Where-Object Message -match 'sshd|OpenSSH' | Select-Object TimeCreated, Id, Message | Format-List
(Get-CimInstance Win32_Service -Filter "Name='sshd'").PathName    # 服务实际加载的二进制
```

| 事件 | 含义 |
| --- | --- |
| `7009` + `7000`「服务没有及时响应启动或控制请求」 | 进程启动后立即退出，真正的错误在前一步 |
| 弹窗「无法找到入口：无法定位程序输入点 `BN_init`」 | sshd 与同目录 crypto 库/客户端不同代，多为 in-box 半新半旧载荷；换独立发行版 |
| 无事件、`sc query` 显示 STOPPED | 二进制路径不存在或权限不足；核对服务 ImagePath |

判定版本是否混装：

```powershell
$dir = Split-Path (Get-CimInstance Win32_Service -Filter "Name='sshd'").PathName.Trim('"')
Get-ChildItem $dir -Filter 'ssh*.exe' |
    Select-Object Name, @{n = 'Version'; e = { $_.VersionInfo.ProductVersion }}
```

`sshd.exe` 与 `ssh.exe` 跨大版本（例如 7.7 对 9.5）就属于混装，调配置没有意义。

## 服务未注册或注册损坏

典型现场是二进制、`%ProgramData%\ssh`（主机密钥与配置）甚至 MSI 产品登记都还在，但服务本身不见了。半卸载、修复中断或手工删服务后都可能如此。先确认状态：

```powershell
Get-Service sshd -ErrorAction SilentlyContinue
sc.exe query sshd
Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Services\sshd' -ErrorAction SilentlyContinue
Get-ChildItem 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall',
    'HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall' -ErrorAction SilentlyContinue |
    ForEach-Object {
        $p = Get-ItemProperty $_.PSPath -ErrorAction SilentlyContinue
        if ($p.DisplayName -match '^OpenSSH') {
            [pscustomobject]@{
                ProductCode     = $_.PSChildName
                DisplayName     = $p.DisplayName
                DisplayVersion  = $p.DisplayVersion
                UninstallString = $p.UninstallString
            }
        }
    }
```

- `sc.exe query sshd` 返回 `1060`（指定的服务未安装），但 `sshd.exe` 与 `%ProgramData%\ssh` 仍在：服务注册丢失。
- `Services\sshd` 键存在却只有 `DelayedAutostart`、`FailureActions` 等值，没有 `ImagePath` 与 `Start`：残缺键，SCM 不把它当服务；系统日志常见 `7000`“系统找不到指定的路径”，或先前启动失败留下的 `7009`。
- 卸载注册表里仍有 `DisplayName=OpenSSH`：MSI 产品仍登记，不需要先卸载，重建服务后配置与主机指纹继续沿用。

恢复顺序：

- 管理员会话重跑 `Install-WindowsSshServer.ps1`（参数按现有部署，如 `-Port 22 -DefaultShell pwsh`）。脚本发现 `sshd.exe` 在而服务不存在时，会清理残缺键并重建服务：目录里有 `install-sshd.ps1` 就运行原厂脚本，否则按 MSI 的 `ServiceInstall` 配置注册（显示名 `OpenSSH SSH Server`、Automatic、服务权限与失败重启）。`%ProgramData%\ssh` 与主机密钥不动。
- 希望由 MSI 维护服务定义时，可用原始安装包或能取到同版本包的安装源修复：`msiexec /fa "<ProductCode>" /qn`。`ProductCode` 是上面卸载注册表项的子键名（形如 `{GUID}`）；找不到安装源时不要用 `/fa` 猜路径，回到上一条。
- 重建后重跑 `Test-WindowsSshServer.ps1`，应不再报“服务不存在”。管理员会话可同时核对 `sshd -t`/`-T`、防火墙与公钥 ACL；非管理员会话下这些项是 `Unknown`，不能当作通过。若启动仍失败，按上一节查 `sshd -t` 与事件 `7000` 的具体原因（端口占用、配置错误或二进制混装）。
- 在 agent/OpenCode 中经 UAC 提权恢复时，提升进程是独立会话，父会话的输出编码不会继承；让提权 helper 把日志与退出码落盘后再读取。本目录脚本已在首次输出前固定 UTF-8；自定义包装若没有固定编码，中文 Windows 下的重定向日志通常是 GBK，不要直接按 `-Encoding UTF8` 读取，详见 [SKILL.md 执行注意事项](../SKILL.md#执行注意事项)。

不要急着删除 `%ProgramData%\ssh`：删掉后主机指纹会重新生成，已记录旧指纹的客户端会告警，授权公钥也需重新配置。

## 二进制来源被抢占

`Get-Command sshd` 返回的路径可能不是服务在用的那一份：卸载 in-box 版本后若提示 `RestartNeeded=True`，旧文件在重启前仍留在 `System32\OpenSSH` 并排在 PATH 前面。表现是命令行验证全部正常、服务却起着另一份二进制，或者反过来。

统一按服务 ImagePath 判定，不要按 PATH：

```powershell
(Get-CimInstance Win32_Service -Filter "Name='sshd'").PathName
& (Get-CimInstance Win32_Service -Filter "Name='sshd'").PathName.Trim('"') -V   # 不可用时看文件版本
```

两套并存时先重启，把待移除的那套清掉，再核对 PATH 顺序。

## 常见误配清单

- 全局指令写在 `Match` 块之后，实际只对管理员生效。
- `AllowUsers` 写了 `Cxxu` 这类大写账号名，规则不匹配。
- 同时存在可选功能版与 Scoop/Win32-OpenSSH 版 `sshd`，PATH 命中的是另一份，配置也读另一份 `sshd_config`。
- 改完 `sshd_config` 没重启服务，`sshd -T` 与客户端都还是旧行为。
- 不核对生效的 `AuthorizedKeysFile`，只按管理员组把公钥写死到 `administrators_authorized_keys` 或 `~/.ssh/authorized_keys`；管理员 `Match` 块可能是注释状态。
- `DefaultShell` 仍指向包管理器 `current` 跳转目录，或指向升级后已删除的版本目录；用 `Install-WindowsSshServer.ps1 -DefaultShell pwsh` 重设为真实路径。
- 在 Windows 配置里抄了 `StrictModes no`、`PrintMotd no` 之类不存在的指令，以为能解决权限问题。
