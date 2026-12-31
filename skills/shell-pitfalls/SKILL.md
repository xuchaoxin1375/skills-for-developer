---
name: shell-pitfalls
description: >
  Windows 与 POSIX 外壳（PowerShell 5.1/pwsh 7、bash/Git Bash，cmd.exe 仅回退）的执行与排障：
  选壳、编码、退出码、启动/profile、引号与路径、管道与输出。
  Windows 首次调用某个外壳前加载，含单行抓取、读取、解析与命令链；已加载规则直接复用，常规执行不预读诊断材料。
  需要按用户视角复验 Tab 补全、菜单、读屏，或模块安装/升级是否对用户生效时，按真实窗口的流程执行。
  仅用原生 read 查看文本无需加载；编写或扩展脚本、模块或 profile/rc 中的 shell 函数前读取 scripting-best-practices。
---

## 外壳选择与执行入口

- Windows 默认 PowerShell；需要 POSIX 工具、`.sh` 脚本或仓库里的 bash 脚本时用 Git Bash；cmd.exe 仅作最后回退。按任务与现有脚本选壳，不为单条命令来回切换，也不把两个壳的引号、路径和退出码规则混用。
- 普通文本读取优先用可靠的原生工具，不为加载本 skill 改用 shell。
- 编写或扩展可复用脚本、CLI 或 shell 函数时，先读 [scripting-best-practices](../scripting-best-practices/SKILL.md)；模块、profile/rc 内的函数同样适用。本 skill 负责执行与排障，编写与交付要求以该入口为准。
- 首次调用某个外壳前加载；复用本轮已确认的外壳、版本和启动方式。未知时将版本、必要命令可用性等本地检查合并到一次调用，不逐项探测，不无故嵌套 shell。
- 每次调用先应用所选外壳的编码设置，原生程序直接输出；需筛选或落盘时优先用程序自身选项。成功后检查实际内容与退出码，出现乱码、静默失败或交互异常才读对应参考。
- 接手看似已处理过的问题时，先查已有结论：仓库文档、`git log --grep` 与相关代码注释，按用户症状和机制词各查一次；命中即复用并核对适用条件，新结论写回文档或注释（含边界与未实测项）。

## PowerShell（Windows 默认）

每次新的 PowerShell 调用都在第一次输出前设置，不依赖上次调用或插件是否覆盖当前会话：

```powershell
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8
```

- Python 命令使用 `python -X utf8`，不依赖控制台代码页。钩子或包装脚本出现乱码时，追查实际写出内容的子进程；父 shell 已设 UTF-8 不能排除生产方编码不匹配，详见 [Python 与工具捕获编码](references/encoding-read.md#python-与工具捕获编码)。
- **`Start-Process -RedirectStandardOutput` 写的是子进程自己的输出编码**：UAC 提权或新建子进程不继承父会话的 UTF-8 设置，中文 Windows 下未设编码的子脚本通常写出 GBK。让子脚本在首次输出前固定 UTF-8，或按实际代码页读取日志（pwsh 7 可用 `-Encoding oem`）；不要把未确认编码的重定向日志直接按 `-Encoding UTF8` 读，详见[提权与 Start-Process 重定向子进程编码](references/encoding-read.md#提权与-start-process-重定向子进程编码)。
- 已验证编码守卫在当前会话注入时可省手写前缀；不要为省这两行专门跑插件诊断，手写幂等且安全。插件排障见[编码守卫确认](references/encoding-read.md#编码守卫插件确认注入是否生效)。
- 输出与宿主捕获是不同层，前缀不能保证所有工具链都保真；不静默修改系统代码页、全局 profile 或源文件编码。

## 文件读取与输出编码（agent 读文件前）

- 已知 UTF-8 文本用 `Get-Content -LiteralPath <路径> -Encoding UTF8 -ErrorAction Stop`，整份读取才加 `-Raw`；`cat`／`type` 只是别名，同样需要明确编码。其他编码按实际文件读取，需由5.1解析且含非ASCII的UTF-8脚本应带BOM。
- `Select-String` 自行读取文件时也有解码边界；文件编码不明时先按实际编码解码再匹配。零匹配或退出码0不证明解码正确。
- **不要默认将原生命令输出接 PowerShell 文本管道、重定向或变量赋值（`$x = & native`）**：变量赋值与管道一样会先解码成字符串；优先生产者自己筛选、自己写文件，随后用可靠工具读取。字节正确而显示乱时，不据此改源文件；不能把有损替换后的文本当完整原文。
- 用户要求工具展示原文时，内部读取、转义文本或最终回复重打都不能替代实际完整展示；大文件优先交文件，不把全文读入上下文再复写。
- 怀疑乱码时按[编码分层与校准](references/encoding-read.md)定位；ASCII JSON、字节通道、7.4+直接重定向例外与链式处理细节均在该参考，不在正常执行前通读。
- `.bat`/`.cmd` 由 cmd.exe 按当前控制台代码页解释，不按 UTF-8：中文 Windows（936）下含中文的 UTF-8 无 BOM `.bat` 会乱码，UTF-8 BOM 会让首行 `@echo` 变成未知命令。中文 `.bat` 用 GBK/ANSI + CRLF，或保持 ASCII 只调用 Python/Node 处理中文；`chcp 65001` 不是通用修复。细节见[编码读取排障](references/encoding-read.md#批处理文件源文件编码)。

## 启动与执行底线

- PowerShell 普通自动化优先已安装的 pwsh 7，在实际启动层跳过 profile；显式启动用 `-NoLogo -NoProfile`，无交互任务才加 `-NonInteractive`。复现 profile 集成时保留目标初始化，不统一强加跳过。
- 脚本变量名避开自动变量（`$home`、`$host`、`$pid`、`$input`、`$args`、`$error`、`$profile` 等）：名称不区分大小写，`$home` 与 `$HOME` 冲突，赋值时报 `Cannot overwrite variable ...`，脚本仍会继续执行后面的语句。
- 必需 cmdlet 操作用 `-ErrorAction Stop`；每个原生程序后立即检查 `$LASTEXITCODE`，失败则按契约退出，不让后一条成功命令掩盖失败。诊断与业务输出分流，不混入 `Format-*` 展示对象。
- **包装外部 CLI 时保留进度输出**：长耗时子进程的进度行是用户判断“在跑还是卡住”的唯一来源，不要用 `Out-Null` 把子进程的进度和 stdout 一起吞掉。用 `| Out-Host` 或逐行 `Write-Host` 转到终端，函数成功流只保留返回对象，结构化结果用文件参数承接；子进程本身没有进度输出时，由包装函数补开始计划、结束汇总与失败线索。
- 轮询 JSON API 或后台任务时先确认响应层级：单资源常包在 `data`／`item` 等字段，关键状态为空立即失败并打印实际结构；按明确终态字段退出，固定超时只作兜底。能从产品面板或事件流观察进度时不手写轮询。
- **重命令先控并发再跑。**全量测试、构建、批量处理常按核数起满 worker；执行前先看帮助或配置确认默认并行度来源，本机资源有限或同机有其他负载时用其上限选项封顶，先小范围验证再跑全体量；出现争抢超时或残留进程先降档再重试，不靠重试换取通过。
- 直接调用优先 `& $exe @argumentList`，不用 `Invoke-Expression` 拼接执行。路径、空参数、JSON 与多层引号不确定时离线核对 argv，不用外部收费请求试错。
- **带顶层调用的脚本不是函数库**：直接运行或点源会执行脚本尾部/顶层的真实动作（部署、写环境变量或 profile）。只测试或复用内部函数时，用 `[System.Management.Automation.Language.Parser]::ParseFile()` 取 `FunctionDefinitionAst`，逐个加载函数定义或走显式沙箱/干跑入口；不要为测试方便改默认参数，也不要把点源当成隔离加载。
- `.cmd` 包装会把命令行交给 cmd.exe 二次解析：npm 式 `@node "cli.js" %*` 收到未加引号的 `&`、`|`、`<` 时会被截断或当成重定向。cmd 里给参数加引号可避免；PowerShell 的变量参数不会自动带上引号，仍会被截断，改用 `.ps1` 包装、`--%` 或直接调用 Node。细节见[文件与程序调用](references/files-and-invocation.md#cmd-包装与命令行二次解析)。
- 多段命令、含中文或嵌套引号的复杂命令写成 `.ps1` 再用 `-File` 调用，不在 `-Command` 里拼引号链；行内只保留单条可读命令。
- **后台/常驻服务隐藏窗口并脱离调用会话**：从 agent 或自动化 shell 启动用户要使用的服务时，不得弹出可见的 `cmd`/`pwsh`/`node` 控制台窗口；Windows 优先使用项目自带的后台启动器、系统进程管理器或无窗口托管方式。`Start-Process -WindowStyle Hidden` 只隐藏窗口，不保证脱离工具 shell 的 Job Object，命令结束仍可能被系统回收；WMI/CIM `Win32_Process.Create` 可脱离 Job Object，但直接启动 `cmd.exe` 等控制台程序仍可能弹出可见控制台。VBS/WScript 已淘汰，不作为默认隐藏启动方案，仅在确有特殊原因且没有其他可行方式时使用并说明原因；常规非 VBS 做法是用 WMI/CIM `Win32_Process.Create` 配合 `Win32_ProcessStartup.ShowWindow = 0` 直接启动 Node 包装器（不经过 `cmd.exe`），由包装器以 `windowsHide: true` + 文件描述符重定向日志并等待子进程，随后核对进程树、窗口句柄与可见窗口（见[文件与程序调用](references/files-and-invocation.md#后台服务隐藏启动非-vbs)）。启动命令退出后必须在独立调用中复核进程仍存活、端口/健康/运行模式正常。临时测试进程不要占用或替换用户现有服务；非 Windows 使用系统服务管理器或独立会话等脱离方式并同样复核。
- **控制台窗口静止不等于进程卡住**：Windows 控制台在快速编辑（QuickEdit）模式下被点选后进入选择状态，进程被挂起直到按键或 Esc 退出，输出看起来完全停住。判为脚本死锁或超时前先确认窗口没有被选中；自动化脚本不等人工按键，进度落盘或读重定向文件，不靠点击窗口观察。
- 确切文件路径优先 `-LiteralPath`，脚本资源从 `$PSScriptRoot` 定位，写入核对编码、BOM与换行；不把 `>` 与不同版本的 `Set-Content` 当成跨平台等价写法。
- 删除 Junction 只删链接本身，不用 `-Recurse`；5.1 的 `Remove-Item` 可能抛 `NullReferenceException`，改用 `[IO.Directory]::Delete($path, $false)`（见[文件与程序调用](references/files-and-invocation.md#junction-的创建删除与实体迁移)）。递归操作先核对目标范围。执行策略异常先查来源和生效范围，不默认改全局策略。

## bash / Git Bash

- 启动方式决定读哪些 rc：`bash -lc` 是登录 shell，读 `/etc/profile` 与 `~/.bash_profile`（或 `~/.bash_login`、`~/.profile`）；`bash -c` 非登录非交互，只读 `$BASH_ENV`；`bash -ic` 才会读 `~/.bashrc`。需要补全、别名等交互配置时显式用 `-ic`，不假定 `-c` 已加载。
- 多段或含嵌套引号的命令写成 `.sh`，先 `bash -n` 查语法；临时排查加 `bash -x` 看实际执行。中文与引号密集的命令不塞进一层又一层 `-c` 字符串。
- 退出码：`$?` 只看上一条命令；管道默认只取最后一条的状态，需要任一段失败即失败时 `set -o pipefail`，逐段状态看 `PIPESTATUS`。`set -e` 在 `if` 条件、`&&`／`||` 左侧与部分命令替换位置不生效，不能把它当唯一错误处理。
- 路径：Git Bash 用 `/c/...` 表示盘符，交给原生 Windows 程序时 MSYS 会自动转换；不需要转换时用 `MSYS2_ARG_CONV_EXCL`（旧版 `MSYS_NO_PATHCONV=1`）按参数排除，显式转换用 `cygpath -w`／`-u`。PATH 分隔符在 MSYS 内是 `:`，与 PowerShell 的 `;` 不通用。
- `.sh` 保持 LF：CRLF 会让 shebang 变成 `/usr/bin/env: 'bash\r': No such file or directory`，heredoc 与函数定义也会带上 `\r`。
- Git 的 CRLF/LF 警告（`git add` 提示 `next time Git touches it`）不是脚本语法错误，属于仓库行尾策略；按 [repo-gov 的警告判读](../repo-gov/SKILL.md#crlflf-警告判读与修复) 处理，不要用改 `core.autocrlf` 或 `core.safecrlf=false` 代替修复。
- 编码：Git Bash 一般按 UTF-8 处理文本，但原生 Windows 程序写回控制台的输出仍受代码页影响；中文乱码先分清是文件、locale 还是控制台，再按[编码分层与校准](references/encoding-read.md)定位。Python 同样用 `-X utf8`。
- 需要 TTY 的程序（交互式解释器、分页器、读取终端尺寸的命令）在非终端环境可能直接失败；`winpty` 只解决交互输入，不能当作自动化通用补丁。
- rc、路径转换、TTY 与未实测边界见 [bash 与其他 POSIX 壳](references/bash-and-other-shells.md)。

## 交互式 shell 验证

按用户视角复验 Tab 补全、参数菜单与预测视图时，用独立窗口 + 注入按键 + 读屏，不用 `SendKeys` 抢焦点：另起一个保留 profile 的交互式 shell，由探针附加其控制台写按键并读屏，以提示符出现判断就绪，不与用户输入混用。pwsh/PSReadLine 与 Git Bash 的启动差异、Ctrl+C 例外、截图与清理见[交互式控制台验证](references/interactive-console-verification.md)；只关心候选集合时优先用补全引擎的非交互入口。

验证模块安装/升级、路径或启动期环境变量变更是否对用户生效时，同样用保留 profile 的真实窗口验收；`-NoProfile` 子进程、手动调用初始化函数或只检查文件存在只算组件级验证。PowerShell 模块搜索路径必须在进程启动前包含目标目录，profile/init 里再补路径不能替换已经加载的模块。

## 按需读取

| 条件 | 参考 |
| --- | --- |
| 中文乱码、零匹配、捕获／管道／重定向失真 | [编码读取排障](references/encoding-read.md)；先分层，必要时跑其中的校准脚本 |
| 中文 `.bat`/`.cmd` 乱码或首行报错 | [批处理文件源文件编码](references/encoding-read.md#批处理文件源文件编码) |
| 用户要求原文展示或帮助分页异常 | [原文输出](references/encoding-read.md#用户要求工具输出原文)、[帮助与分页器](references/encoding-read.md#交互式-help-乱码检查分页器) |
| PowerShell 启动、版本或 profile 集成问题 | [启动与版本差异](references/startup-and-version.md) |
| PowerShell 路径、引号、参数、进程等待或 Junction | [文件与程序调用](references/files-and-invocation.md) |
| PowerShell 静默失败、退出码或日志混入结果 | [错误与输出契约](references/errors-and-output.md) |
| bash/Git Bash 的 rc、路径转换、CRLF、TTY 与退出码细节 | [bash 与其他 POSIX 壳](references/bash-and-other-shells.md) |
| 验证 Tab 补全/菜单，或模块安装/升级是否对用户生效（pwsh 与 Git Bash、真实窗口、模拟按键、读屏、截图、与用户共存） | [交互式控制台验证](references/interactive-console-verification.md) |

## 验证与维护

核对实际内容、退出码与变更范围。**编码修复需用非 ASCII 样本核验实际工具链中有内容的标准输出与错误输出**；退出码或保存的提交内容正确不能替代输出验证，历史记录不代表当前宿主通过。

探针放临时或被忽略目录，常规成功执行不启动完整体检。涉及 skill 分发时运行仓库既有链接校验。

诊断与状态优先做成可重复运行的脚本或单行命令（写明只读/写入行为与前置条件），文档只给入口、预期输出和失败处理；能脚本化的部署步骤不写成手工清单，方便在其他设备照做。
