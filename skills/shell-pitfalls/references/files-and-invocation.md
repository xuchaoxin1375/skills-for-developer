## 文件路径、写入格式与程序参数

### 引号不取消路径通配符

当目录同时有 `item[1].txt` 和 `item1.txt` 时：

```powershell
Get-Content -Path 'item[1].txt'         # 通配符匹配 item1.txt
Get-Content -LiteralPath 'item[1].txt'  # 读取名称含方括号的文件
```

确切用户文件名使用支持 `-LiteralPath` 的读取、移动和删除命令；需要模式匹配时才使用 `-Path`。如果命令没有 `-LiteralPath`，按其接口处理，不随意套参数。批量文件操作不能把枚举结果拼成另一层 shell 命令再执行。

### 脚本目录、任务目录与 .NET 进程目录

脚本自己的资源用 `Join-Path $PSScriptRoot 'data/example.json'`。用户输入的相对路径按已确定的任务工作目录解释，不自动改成脚本目录。`$PSScriptRoot` 在普通交互命令中未必有脚本目录；不为了方便静默切换整个会话目录。

PowerShell location 与 `[Environment]::CurrentDirectory` 不保证同步。.NET 文件 API 使用完整文件系统路径，避免 PowerShell 中已切目录而 API 仍访问旧目录。存在的任务文件可用 `(Resolve-Path -LiteralPath $inputPath).ProviderPath`；新文件从明确的文件系统基目录用 `Join-Path` 组成路径。

### 路径分隔符优先用 `/`

Windows 下写路径默认用正斜杠：PowerShell 的 `-Path`/`-LiteralPath`、`Join-Path`、.NET 文件 API 和多数命令行工具都接受 `C:/repos/scripts/PS` 这样的写法，斜杠在 Linux、macOS 与配置文件里还能直接复用，反斜杠要多一层转义。

以下情况保留反斜杠，不做机械替换：

- UNC 与长路径前缀：`\\server\share`、`\\?\C:\...`。
- 注册表与 PowerShell provider 路径：`HKLM:\SOFTWARE\...`。
- 交给 `cmd.exe` 内建命令（`cd /d`、`dir /w`），或把 `/` 当作选项前缀的原生工具。
- 目标程序明确只接受反斜杠时，按它的接口处理。

改写既有脚本或文档里的分隔符前先确认这几类，避免把可用路径改坏。

### 明确写入编码、BOM 和换行

| 写法 | Windows PowerShell 5.1 | pwsh 7 |
|---|---|---|
| 字符串 `>` / `Out-File` 默认写入 | UTF-16LE，带 BOM | UTF-8 无 BOM |
| 新文件 `Set-Content` 未指定编码 | 系统 ANSI 编码 | UTF-8 无 BOM |
| `Export-Csv` 未指定编码 | ASCII，中文变 `?`（信息丢失） | UTF-8 无 BOM |
| `Set-Content -Encoding UTF8` | UTF-8 带 BOM | UTF-8 无 BOM |

表格针对文本写入；pwsh 7.4+ 的原生 stdout 直接重定向有字节保留行为，不把字符串示例推广到所有原生/二进制输出。

`[System.Text.Encoding]::UTF8` 不是"无 BOM"的别名：它带 BOM 前缀，`File.WriteAllText(..., [System.Text.Encoding]::UTF8)` 在 5.1 与 7 都写出 `EF BB BF`（2026-10-21 实测）；要无 BOM 一律用 `New-Object System.Text.UTF8Encoding($false)`。

跨 5.1/7 明确写 UTF-8 无 BOM、保持字符串自身换行的方式：

```powershell
# $targetPath 是已确定的完整文件系统路径，父目录已存在。
# $text 是要写入的完整文本；WriteAllText 会覆盖目标文件。
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($targetPath, $text, $utf8NoBom)
```

更新现有文件时按格式契约保留所需编码、BOM 和换行；不为修显示乱码改写原文件。用原始字节/前导标记检查实际编码，不只用屏幕显示判断。需由 5.1 解析的非 ASCII `.ps1` 则按正文使用 UTF-8 BOM，不能套用无 BOM 示例。

读后写必须两端显式指定编码；不用 `>` 结果当原始 stdout（5.1 为 UTF-16LE；7.4+ 原生重定向保留原始字节）。写后用 `Format-Hex` 或前导字节核验，不只看显示。

### 交给 Linux shell 的文本必须用 LF

把 here-string、模板或变量拼成的脚本经 `ssh` 下发时，换行符跟着源文件走：`.psm1`/`.ps1` 保存为 CRLF 时，here-string 原样带出 CRLF。远端 bash 与 zsh 都不把 CR 当空白字符，`then`、`fi`、`}` 这些标记会退化成普通词，典型报错是 `syntax error: unexpected end of file`、`parse error near ...`，位置往往落在脚本末尾，看起来像最后一行写错。

2026-10-28 实测：7 台目标机（4 台 bash、3 台 zsh 登录）同一份下发命令全部失败；把生成的字节原样交 `bash -n` / `zsh -n` 复现出与线上一致的报错，去掉 CR 后两者都通过。

组装完显式归一，不依赖编辑器或 `.gitattributes` 的 eol 设置：

```powershell
# $remoteCmd 是要交给远端 shell 的整段文本
$remoteCmd = ($remoteCmd -replace "`r`n", "`n") -replace "`r", ''
```

验证时把**将要下发的真实字节**写到文件后交 `bash -n` / `zsh -n`，不要先做换行归一化再验证——那正好把缺陷洗掉。

### 参数数组与旧式原生命令传递

直接调用优先把程序和参数分开：

```powershell
$argumentList = @('--input', $inputPath, '--label', 'two words')
& $exe @argumentList
$nativeExit = $LASTEXITCODE
```

不使用 `Invoke-Expression` 重新解释拼接命令。参数数组减少自行拼接，但不是所有版本的 argv 保真保证：5.1 旧式传递可能丢空字符串、移除内嵌引号；7.3+ 还受 `$PSNativeCommandArgumentPassing` 与目标程序/包装器影响。`-EncodedCommand` 只解决 PowerShell 命令文本的跨层传输，不修复对原生程序的 argv 传递。

遇到必须传空值、JSON 或复杂引号的协议，优先使用目标明确支持的配置文件、响应文件或结构化 stdin；也可选择经过验证的调用层。不能假定任意 CLI 支持这些接口。验证目标实际收到的参数，覆盖空值、空格、引号和路径，不把 PowerShell 变量中的字符串正确当目标已收到正确。

把整段脚本作为**单个参数**交给远端 shell（`ssh host '...'`）时，这条风险最直接：5.1 实测会把参数里的双引号全部移除（argv 中剩余 0 个，7.5.4 完整保留），远端于是报引号未闭合。这类场景改用单引号书写脚本，或改走 `bash -s` 的标准输入、base64 传输，不让引号穿过命令行；路径类参数靠参数校验保证不含空白后，也不必再加引号。

### `.cmd` 包装与命令行二次解析

npm 式包装把参数原样拼进命令行：

```bat
@node "C:\...\cli.js" %*
```

调用方没给参数加引号时，`&`、`|`、`<`、`>` 会被 cmd.exe 当成命令分隔符或重定向。典型症状是 URL 只截到第一个 `&`，后半段被当成新命令：

```text
htmlmini https://example.com/p?origin=&originId=
'originId' 不是内部或外部命令，也不是可运行的程序
```

- cmd.exe：给整个 URL 加双引号，引号会随 `%*` 传进包装。
- PowerShell：变量里的字符串不会因为含 `&` 而自动加引号，`.cmd` 包装仍会截断；改用 `--%` 停止解析、`cmd /c '...'`，或直接调用 `node <cli.js>`。
- 本仓库 `scripts/link-skills.ps1` 为每个命令同时生成 `.ps1` 包装，PowerShell 优先选 `.ps1`，参数不再经过 cmd.exe。执行策略禁止本地脚本时只装 `.cmd`，此时按上一条绕过。

验证记录：2026-11-21，pwsh 7.7 与 Windows PowerShell 5.1 都优先解析 `.ps1`；`.ps1` 包装下 `a&b` 完整到达 Node，`.cmd` 在 PowerShell 下截断。5.1 的 `.ps1` 包装接管道输入时，PowerShell 仍按 ASCII 编码写入子进程 stdin（与 `.cmd` 默认一致），非 ASCII 内容会变成 `?`；需要时改用文件参数或 pwsh 7。

### ForEach-Object -Parallel 的 runspace 边界

`-Parallel` 把每一项放进独立 runspace，除显式传入的变量与文本外都拿不到。2026-10-28 在 pwsh 7.5.4 逐项实测：

- **模块内自定义函数不可见**：并行脚本块里调用同一模块的函数直接 `CommandNotFound`，`Start-ThreadJob` 同样不可见。把单项逻辑写成自包含脚本块，顺序与并发复用同一份，避免两套实现漂移。
- **`$using:` 不接受 scriptblock 对象**：报 "A ForEach-Object -Parallel using variable cannot be a script block"。传代码就传 `.ToString()` 文本，在 runspace 内 `[scriptblock]::Create($using:text)` 还原。
- **`$using:` 传的是快照**：`$using:stopwatch` 在 runspace 里恒为传入时的读数，计时、进度计数这类活状态必须在 runspace 内新建。
- **`Write-Host` 会转发到主控制台**，也能被 `6>&1` 捕获成 `InformationRecord`；逐项进度用它，结果对象照旧走成功流，两者不互相污染。**这条只在 `ForEach-Object -Parallel` 成立**：`Start-ThreadJob` 与 `Start-Job` 的 runspace 没有交互宿主，`Write-Host` 要等到 `Receive-Job` 才一次性出现，作业方式下的进度行必须由调用方打印。
- **要同时兼容 5.1 与 7 就别依赖 `-Parallel`**：它只在 7 有。作业池在两边都能跑——优先 `Start-ThreadJob`（7 自带，5.1 需装 `ThreadJob` 模块），缺装退回 `Start-Job` 进程级作业；`-ThrottleLimit 1` 时直接顺序调用，省掉作业启动开销。

### Start-Process 不是 argv 数组接口

`Start-Process -ArgumentList @('a', 'two words')` 会把数组拼成命令行，`two words` 可能成为两个参数。需要它的异步、窗口或重定向功能时，按目标解析规则构造并验证命令行；不依赖一套通用引号替换覆盖所有 EXE、`.cmd` 与 shell。仅需同步执行时可优先直接调用。

同步检查退出码用 `-Wait -PassThru` 返回的进程对象之 `.ExitCode`，不读旧的 `$LASTEXITCODE`。后台程序不立刻判业务成功；就绪与输出结果仍按任务契约检查。

### 跨层引号与插值

- 外层 pwsh 的双引号会展开 `$变量`、反引号转义、`$( )`。`python -c "..."` 里若含 `$`
 （如 `$PSVersionTable` 或要透传给内层的 `$`），外层必须用**单引号**包裹整段 python 代码。
- 症状实例：`-Command "$PSVersionTable.PSVersion"` 被外层展开成
  `System.Management...PSVersion` 当命令执行而报错——错的不是内层，是外层先吃了 `$`。
- 多段命令、含中文或嵌套引号的命令不要在 `-Command` 里拼：写成 `.ps1` 文件再用 `-File` 调用，`-File` 之后的参数直传给脚本，引号层只剩一层，多行 here-string 也一并消失。
- `[CmdletBinding()]param()` 前不能有任何可执行语句。调试探针 `Write-Output` 插错位置
  会直接报 `Unexpected attribute 'CmdletBinding'` / `Unexpected token 'param'`。
  探针只能插在 `param()` 块**之后**。

### 把脚本正文交给解释器：别把 here-string 当 stdin

`python -c "..."` 的代码在参数里，能正常执行；`python - ...` 里的 `-` 表示**从标准输入读程序**，而 here-string 只是被当成一个命令行参数，不会进入 stdin。解释器于是在等一个永远不来的 EOF：命令不返回、不报错、CPU 空闲，看起来就像死循环。

```powershell
# 卡住：- 指 stdin，@"..."@ 只是参数
python -X utf8 - $dir @"
print("hi")
"@

# 可行：代码走 -c，参数照常跟在后面
python -X utf8 -c 'print("hi")' $dir
```

判据：命令长时间无输出且无退出码，先怀疑"进程在等 stdin"，不要先去改逻辑。想显式喂 stdin 时注意 PowerShell 没有 `<` 输入重定向（报 `The '<' operator is reserved for future use`），要么走管道，要么换临时文件。

正文超过几行，或含非 ASCII、引号、`$` 时，直接写成脚本文件再执行，让引号层与 stdin 层一起消失：

```powershell
python -X utf8 C:/path/to/task.py $dir 参数
```

### 别拿自动变量当普通变量

`$home`、`$profile`、`$host`、`$pid`、`$input`、`$args`、`$error`、`$psitem` 由 PowerShell 提供，多数只读；赋值当场失败，脚本在第一个配置块就中断：

```powershell
$home = [ordered]@{ a = 'https://example.com' }   # Cannot overwrite variable HOME because it is read-only or constant.
$pages = [ordered]@{ a = 'https://example.com' }  # 用业务含义命名，避开自动变量
```

命名哈希表、集合与循环变量时避开这些名字。报错指向赋值语句本身，不要在别处找原因。

### 别名与命令冲突

| 想用的 cmd 写法 | pwsh 下实际发生 | 改用 |
|---|---|---|
| `fc /b a b` | `fc` = `Format-Custom`，报位置参数错误 | `fc.exe /b a b` |
| `where powershell` | `where` = `Where-Object`，无输出 | `where.exe` / `Get-Command` |
| `dir /s /b` | 参数错误 | `Get-ChildItem -Recurse` |
| `mkdir -p a/b/c` | 位置参数错误 | `New-Item -ItemType Directory -Force` 或逐级建 |

### Junction 的创建、删除与实体迁移

- 建 Junction：`New-Item -ItemType Junction -Path <link> -Target <dest>`（Win 无需管理员）。
- **删 Junction 只删链接本体**：Windows PowerShell 5.1.26100 的 `Remove-Item` 对 Junction 会抛 `NullReferenceException`，
  改用 `[System.IO.Directory]::Delete($link, $false)`（非递归删除只移除重解析点），`Remove-Item` 只作后备。
  绝不加 `-Recurse`（加了会删目标目录内容）。Linux 对应：`rm <symlink>` 不加 `-r`，路径尾不加 `/`。
- 实体占住了链接位置时：先 `Move-Item` 到备份目录（必须移出 skills 目录，
  否则 harness 会误扫成重复 skill），再建链接。
- **写入目录前确认是否为 Junction/符号链接**：桌面或用户目录下的配置目录可能是指向另一仓库或位置的 Junction；写入前用 `Get-Item -LiteralPath <路径> | Select-Object LinkType,Target` 或目录列表的 `LinkType`/`Target` 核对，避免把文件写进未预期的仓库或造成双仓库改动。需要保留用户入口路径时只做绝对化与 `..` 归一化，不用 `Resolve-Path`/`Path.resolve()` 改写展示和记录路径（它们会跟随链接指向真实目标）；删除链接仍只删链接本体。

### 后台服务隐藏启动（非 VBS）

VBS/WScript 已淘汰，不作为默认隐藏启动方案；仅在目标环境确有特殊原因且没有其他无窗口、脱离调用会话的手段时使用，并写明原因。Windows 上可用的非 VBS 组合（Windows 11、pwsh 7、Node 24.21.0 实测，Windows PowerShell 5.1 未实测）：

- 包装器 `hidden-spawn.mjs` 用 `windowsHide: true` 和文件描述符重定向日志，并保持等待子进程；不要经过 `cmd.exe`、`wscript.exe`：

```js
import { spawn } from "node:child_process";
import fs from "node:fs";

const [cwd, outLog, errLog, command, ...args] = process.argv.slice(2);
const out = fs.openSync(outLog, "a");
const err = fs.openSync(errLog, "a");
const child = spawn(command, args, {
  cwd,
  stdio: ["ignore", out, err],
  windowsHide: true,
});
child.once("error", (error) => {
  fs.writeSync(err, `${error.stack || error}\n`);
  process.exit(1);
});
child.once("exit", (code, signal) => process.exit(signal ? 1 : (code ?? 1)));
```

- 用 WMI/CIM 以 `ShowWindow = 0` 直接创建 Node 启动器；参数替换成占位路径与实际入口：

```powershell
$node = (Get-Command node).Source
$startup = New-CimInstance -ClassName Win32_ProcessStartup -Namespace root/cimv2 -ClientOnly -Property @{ ShowWindow = [uint16]0 }
$cmd = '"' + $node + '" "<temp-dir>\hidden-spawn.mjs" "<repo-root>" "<repo-root>\data\server.out.log" "<repo-root>\data\server.err.log" "' + $node + '" "<entry-script>" <args...>'
$r = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Namespace root/cimv2 -Arguments @{ CommandLine = $cmd; ProcessStartupInformation = $startup }
```

- 创建返回 `ReturnValue=0` 只说明启动器已创建；随后在独立调用中核对目标进程 `MainWindowHandle=0`、父进程链无 `cmd.exe`/`wscript.exe`、日志有启动输出、端口/健康/运行模式正常。包装器若在 `spawn` 事件就立即 `process.exit(0)`，实测子进程未产出日志；应保持等待子进程 `exit` 后退出。

### 验证记录

2026-10-11，在 Windows PowerShell 5.1 与 pwsh 7.5.3 的隔离子进程中复现：

- `-Path` 的方括号匹配到了另一个文件，`-LiteralPath` 读取精确文件。
- 从另一个工作目录执行脚本时，`$PSScriptRoot` 与 `(Get-Location).Path` 不同。
- 5.1 字符串 `>` 文件以 `FF FE` 开头，`-Encoding UTF8` 文件以 `EF BB BF` 开头；pwsh 对应文本文件无 BOM。明确 `UTF8Encoding($false)` 的 .NET 写入在两者均无 BOM，文本完整。
- 2026-10-21：`File.WriteAllText(..., [Text.Encoding]::UTF8)` 在 5.1 与 7 都写出 `EF BB BF`（`GetPreamble()` 均 3 字节）；`Export-Csv` 未指定编码时 5.1 把中文写成 `??`（ASCII，信息丢失），7 写 UTF-8 无 BOM。
- 使用 Python argv 记录器：两者直接调用均保留带空格参数；5.1 丢掉空参数和内嵌引号，pwsh 的本次调用保留。两者 `Start-Process -ArgumentList` 数组的带空格项都被拆为两个参数。
- 2026-10-28：`.psm1` 以 CRLF 保存时，here-string 拼出的远端命令带 CR，bash 与 zsh 都拒绝解析（`unexpected end of file` / `parse error near`）；同一份字节交 `bash -n`、`zsh -n` 可复现，去 CR 后通过。同一环境用 argv 记录器对比：5.1.26100 把参数内的双引号全部移除，7.5.4 完整保留。
- 2026-10-30：`python -X utf8 - "$dir" @"..."@` 在 pwsh 7 下挂住不返回（`-` 读 stdin，here-string 只作参数）；改用 `-c` 或脚本文件后正常。同环境 `$home = [ordered]@{...}` 报 `Cannot overwrite variable HOME because it is read-only or constant`，`< NUL` 报 `The '<' operator is reserved for future use`。
- 2026-11-21：Windows PowerShell 5.1.26100.9711 对 Junction 执行 `Remove-Item`（带不带 `-Force`）都抛 `NullReferenceException`，链接与目标都不变；`[System.IO.Directory]::Delete($link, $false)` 与 `(Get-Item $link).Delete()` 都能只删链接，目标目录内容完好，悬空 Junction 同样可删。

以上验证本机版本及目标程序，不证明所有包装器、PowerShell 7 小版本或第三方 CLI 有相同参数行为。需要兼容 5.1 的代码也不能直接照抄 `&&`/`||` 等新版本语法。
