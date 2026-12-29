# 公钥与 ACL

Windows 常见两个公钥文件位置，但**选哪个由目标账号生效的 `AuthorizedKeysFile` 决定，不能只看账号是否属于本机管理员组**。先确认生效路径，再写文件，最后核对 ACL 与 `BatchMode` 登录。

## 判断生效路径

在管理员会话中按目标账号求值（`sshd -T` 需要读取主机密钥）：

```powershell
sshd -T -C "user=<账号>,host=<主机>,addr=<地址>" | Select-String '^authorizedkeysfile '
```

- 输出 `__PROGRAMDATA__/ssh/administrators_authorized_keys` 或等价绝对路径：sshd 使用管理员公钥文件。
- 输出 `.ssh/authorized_keys`：sshd 使用目标账号配置文件目录下的用户公钥文件；**管理员账号也一样**。
- 输出含 `%h`、`%u`、`%%` 或自定义路径：按输出展开并核对目标目录。
- `sshd -T` 不可用时直接检查 `%ProgramData%\ssh\sshd_config` 及 `Include` 子配置中的 `AuthorizedKeysFile` 与生效的 `Match` 块。`Match Group administrators` 段可能是注释状态或缺失，不能假设默认模板一定启用管理员文件。

```powershell
Get-LocalGroupMember -SID S-1-5-32-544 | Select-Object Name, ObjectClass
```

`S-1-5-32-544` 是本机 Administrators 组的固定 SID，不受系统语言影响；用组名匹配在非英文系统上会失败。域账号可能以 `DOMAIN\user` 形式出现，按名称尾部比较用户名。组归属只用于在 `sshd -T -C` 不可用时兜底，不能替代生效配置。

## 常见生效结果

| 生效配置 | 写入文件 | ACL 要求 |
| --- | --- | --- |
| `Match Group administrators` 生效，`AuthorizedKeysFile` 指向 `administrators_authorized_keys` | `%ProgramData%\ssh\administrators_authorized_keys` | 关闭继承后只保留 Administrators 与 SYSTEM 完全控制 |
| 全局 `AuthorizedKeysFile .ssh/authorized_keys`，或管理员 `Match` 块被注释/缺失 | 目标账号配置文件目录下的 `.ssh\authorized_keys`（含管理员账号） | 仅该用户与 SYSTEM/Administrators 可写 |
| 其他 `Match` 条件或 `Include` 子配置改写的路径 | 按解析出的实际路径 | 按 sshd 的文件权限要求核对 |

管理员文件是全局一份，不是每个管理员一份；多个管理员都使用它时，公钥追加到同一文件。为其他账号写用户公钥时，要写那个账号配置文件目录下的 `.ssh\authorized_keys`，不要拿当前管理员自己的 `%USERPROFILE%`。

## 设置管理员公钥

仅在生效路径为管理员公钥文件时使用：

```powershell
$keyFile = "$env:ProgramData\ssh\administrators_authorized_keys"
New-Item -ItemType File -Path $keyFile -Force | Out-Null
Add-Content -Path $keyFile -Value '<ssh-ed25519 AAAA... user@client>' -Encoding utf8
icacls.exe $keyFile /inheritance:r /grant '*S-1-5-32-544:F' /grant 'SYSTEM:F'
Restart-Service sshd
```

## 设置用户公钥

生效路径为 `.ssh/authorized_keys` 时（包括管理员 `Match` 块被注释的情况）：

```powershell
$keyFile = "$env:USERPROFILE\.ssh\authorized_keys"  # 目标账号自己的配置文件目录
New-Item -ItemType Directory -Path (Split-Path -Parent $keyFile) -Force | Out-Null
Add-Content -Path $keyFile -Value '<ssh-ed25519 AAAA... user@client>' -Encoding utf8
Restart-Service sshd
```

`/grant` 用带 `*` 前缀的 SID 而不是组名，避免本地化组名不一致。已经在英文系统上操作也可以用 `Administrators`。

等价的 PowerShell ACL 写法（不需要本地化名称，也不依赖 `icacls` 输出解析）：

```powershell
$acl = New-Object System.Security.AccessControl.FileSecurity
$acl.SetAccessRuleProtection($true, $false)
$acl.AddAccessRule((New-Object System.Security.AccessControl.FileSystemAccessRule('S-1-5-32-544','FullControl','Allow')))
$acl.AddAccessRule((New-Object System.Security.AccessControl.FileSystemAccessRule('S-1-5-18','FullControl','Allow')))
Set-Acl -Path $keyFile -AclObject $acl
```

`S-1-5-18` 是 SYSTEM。权限过宽时 sshd 拒绝使用该文件，日志表现为公钥认证被忽略。

## 写入公钥的内容要求

- 一行一个公钥，行内是 `类型 数据 [注释]`；整份文件不写 BOM。
- 用 `Get-Content -Raw` 读客户端 `.pub` 后原样写入，不要把它当 PowerShell 对象再格式化。
- 重复追加不会“更保险”，同一公钥只需一行；重复行不影响认证，但会让文件难以维护。
- 用 `scp` 上传时目标必须是完整路径，`~` 在远端不一定展开到预期目录。

## 验证

```powershell
sshd -T -C "user=<账号>,host=<主机>,addr=<地址>" | Select-String '^authorizedkeysfile '
Get-Acl "<实际生效的授权文件>" | Format-List
ssh -o BatchMode=yes <user>@<host> exit; $LASTEXITCODE
```

`sshd -T -C` 输出 `__PROGRAMDATA__/ssh/administrators_authorized_keys` 说明 `Match Group administrators` 生效；输出 `.ssh/authorized_keys` 说明管理员也使用用户目录文件。不要只跑不带 `-C` 的 `sshd -T` 就推断某个账号的路径。

`Test-WindowsSshServer.ps1` 在管理员会话下还会检查管理员公钥文件是否为空，以及 ACL 是否禁用继承、只含 Administrators 与 SYSTEM 完全控制；不合规时给出收紧命令。

## 权限修复脚本

Win32-OpenSSH 的 MSI/zip 发行版自带 `FixHostFilePermissions.ps1` 与 `FixUserFilePermissions.ps1`，用于把主机密钥和用户目录权限修回预期值。可选功能（in-box）版本不提供这两个脚本，权限问题按上面的 `icacls` 与 `Set-Acl` 手工处理。

## 常见失败对照

| 现象 | 原因 |
| --- | --- |
| 管理员写进了 `administrators_authorized_keys` 仍要密码，日志也没有公钥被拒绝记录 | `sshd_config` 中 `Match Group administrators` 被注释或未生效，sshd 实际读取管理员用户目录的 `.ssh/authorized_keys`；按 `sshd -T -C` 结果改写，并在日志为空时先查生效配置 |
| 管理员写进 `~/.ssh/authorized_keys` 仍要密码 | `Match Group administrators` 生效，归属走管理员文件，写错位置 |
| `administrators_authorized_keys` 里有 key 但不生效 | ACL 继承了普通用户可写权限，sshd 拒绝使用 |
| 普通用户免密正常，管理员不正常 | 只处理了其中一份文件，未按生效配置核对两套路径 |
| 所有账号免密失效 | 全局指令被追加到 `Match` 块之后，或 `AuthorizedKeysFile` 被改成绝对路径 |
| 换机器后免密失效 | 客户端私钥是新生成的，公钥需重新上传；主机密钥变化另会触发 known_hosts 告警 |
| 服务端日志显示 `Accepted key`，客户端仍 `Permission denied` | 私钥带口令且客户端用了 `BatchMode=yes`：服务端已认可公钥，客户端无法签名后主动断开 |
