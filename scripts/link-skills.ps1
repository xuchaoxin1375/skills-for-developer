#Requires -Version 5.1
<#
.SYNOPSIS
  [Windows 专用] 将本仓库 skills/ 下的每个 skill 通过 Junction 链接到选中的 harness skills 目录。
  默认 agents；用 -Harness 选择，all 只处理本机检测到的 harness。Linux/macOS 请用 scripts/link-skills.sh（symlink）。

.DESCRIPTION
  唯一真源: <repo>/skills/<name>/ (内含 SKILL.md)。
  Harness 侧只放 Junction, 不存实体:
    - OpenCode : $env:USERPROFILE\.config\opencode\skills
    - Codex    : $env:USERPROFILE\.codex\skills
    - Claude   : $env:USERPROFILE\.claude\skills
    - Agents 通用: $env:DSH_AGENTS_HOME\skills (默认 $env:USERPROFILE\.agents\skills)
    - DeepSeek Harness (dsh): $env:DSH_HOME\skills (默认 $env:USERPROFILE\.dsh\skills)
    - WorkBuddy: $env:WORKBUDDY_CONFIG_DIR\skills (默认国际版 $env:USERPROFILE\.workbuddy-ai\skills,
      国内版 $env:USERPROFILE\.workbuddy\skills; 只认自身配置目录, 不读 ~/.agents)

  第三方 skill 登记在 config/third-party-skills.txt, 实体不入本仓库,
  由 scripts/third-party-skills.py 安装到 $env:THIRD_PARTY_SKILLS_HOME
  (默认 $env:USERPROFILE\.local\share\skills-for-developer\third-party),
  并只在选中的 harness 目录建链接。

  幂等, 可反复执行。只管理仓库中存在的 skill 名, 并顺手清理指向本仓库
  但目标已不存在的悬空链接 (重命名/删除 skill 的残留);
  不会动 harness 自带内容 (如 Codex 的 .system/、AGENTS.md)。

  -Harness all 只处理本机检测到的 harness (命令可用, 或配置目录里有 skills 以外的条目;
  已存在但只有 skills 的配置目录不视为已安装), 未检测到的跳过并提示。
  需要强制六套目录时显式列出 harness 名单, 或 -Harness all -IncludeUninstalled。

.PARAMETER RepoRoot
  仓库根目录, 默认自动推导为脚本所在目录的上级。

.PARAMETER Include
  只处理指定的 skill 名 (默认处理 skills/ 下全部含 SKILL.md 的目录)。

.PARAMETER Harness
  目标 harness 列表, 逗号分隔: opencode/codex/claude/agents/dsh/workbuddy/all。
  默认 agents, 只链接到 $env:DSH_AGENTS_HOME\skills (默认 $env:USERPROFILE\.agents\skills);
  all 只处理本机检测到的 harness, 未检测到的跳过并提示;
  强制六套目录用显式名单或配合 -IncludeUninstalled。

.PARAMETER IncludeUninstalled
  与 -Harness all 配合时包含全部六套目录 (包括本机未检测到的 harness);
  未检测到的目录会按选中目标创建/校验。

.PARAMETER Unlink
  移除本仓库创建的 Junction (仅移除指向本仓库的链接, 实体目录不动)。

.PARAMETER VerifyOnly
  只检查链接状态与推荐/第三方 skill 状态, 不做任何修改;
  悬空链接 (目标已不存在) 也计为异常。
  全局 AGENTS.md 由 scripts\deploy.ps1 负责, 本脚本不再校验。
  有异常时以非零退出码返回。

.PARAMETER Plan
  只打印部署计划, 不修改链接、配置或依赖。

.PARAMETER ApplyRecommendedCli
  直接应用仓库推荐的 opencode cli.json (config/opencode/cli.json),
  不询问。原文件先备份为同目录 cli.json.bak-<时间戳>。
  选中 opencode 或本机检测到 OpenCode 时处理; 跳过的判定会明确提示。

.PARAMETER SkipRecommendedCli
  跳过推荐 cli.json 的询问与应用。

.PARAMETER ApplyRecommendedSkills
  直接安装推荐 skill (config/recommended-skills.txt) 的依赖，不询问。

.PARAMETER SkipRecommendedSkills
  跳过推荐 skill 的依赖与命令安装（含 VerifyOnly 中的对应检查)。

.PARAMETER ApplyThirdPartySkills
  安装/更新 config/third-party-skills.txt 中登记的第三方 skill，不询问。

.PARAMETER SkipThirdPartySkills
  跳过第三方 skill 的安装与校验。

.PARAMETER SyncThirdPartySkills
  同步第三方 skill：安装缺失，并在名单 ref 变化时更新；保留 preserve 文件。

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\link-skills.ps1 -ApplyRecommendedCli

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\link-skills.ps1
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\link-skills.ps1 -Plan
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\link-skills.ps1 -VerifyOnly
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\link-skills.ps1 -Include doc-rewrite-review,htmlmini
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\link-skills.ps1 -Harness opencode
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\link-skills.ps1 -Harness all
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\link-skills.ps1 -Harness all -IncludeUninstalled
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\link-skills.ps1 -SyncThirdPartySkills
#>
[CmdletBinding(SupportsShouldProcess = $true)]
param(
  [string]$RepoRoot = '',
  [string[]]$Include,
  [string[]]$Harness = @('agents'),
  [switch]$Unlink,
  [switch]$VerifyOnly,
  [switch]$Plan,
  [switch]$Quiet,
  [switch]$ApplyRecommendedCli,
  [switch]$SkipRecommendedCli,
  [switch]$ApplyRecommendedSkills,
  [switch]$SkipRecommendedSkills,
  [switch]$ApplyThirdPartySkills,
  [switch]$SkipThirdPartySkills,
  [switch]$SyncThirdPartySkills,
  [switch]$IncludeUninstalled
)

$ErrorActionPreference = 'Stop'

# 默认 UTF-8：5.1 控制台默认 GBK，尽早设置，确保检测与提示里的中文可读。
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

. (Join-Path $PSScriptRoot 'harness-common.ps1')

# -Quiet 只隐藏逐项成功/进度行，警告、失败和最终汇总照常输出。
function Write-Step([string]$Message) { if (-not $Quiet) { Write-Host $Message } }

function Test-FileEqual([string]$Left, [string]$Right) {
  # 不用 Get-FileHash: 部分 5.1 环境的 PSModulePath 被其他版本污染, 自动加载会失败
  $a = [System.IO.File]::ReadAllBytes($Left)
  $b = [System.IO.File]::ReadAllBytes($Right)
  if ($a.Length -ne $b.Length) { return $false }
  for ($i = 0; $i -lt $a.Length; $i++) { if ($a[$i] -ne $b[$i]) { return $false } }
  return $true
}

# -File 调用时逗号分隔值会作为单个字符串传入；统一拆成名字数组。
if ($Include) {
  $Include = @($Include | ForEach-Object { $_ -split ',' } | ForEach-Object { $_.Trim() } | Where-Object { $_ })
}

# 默认只链接 Agents 通用目录；-Harness all 只处理本机检测到的 harness。
if (-not $Harness -or $Harness.Count -eq 0) { $Harness = @('agents') }
$Harness = @($Harness | ForEach-Object { $_ -split ',' } | ForEach-Object { $_.Trim().ToLowerInvariant() } | Where-Object { $_ })
$validHarnesses = @(Get-HarnessNames)
$unknownHarnesses = @($Harness | Where-Object { $validHarnesses -notcontains $_ -and $_ -ne 'all' })
if ($unknownHarnesses.Count -gt 0) {
  Write-Error "未知 harness: $($unknownHarnesses -join ', ')（可选: opencode, codex, claude, agents, dsh, workbuddy, all）" -ErrorAction Continue
  exit 2
}
if ($Harness -contains 'all') {
  if ($Harness.Count -gt 1) {
    Write-Error '-Harness all 不能与其他 harness 组合' -ErrorAction Continue
    exit 2
  }
  if ($IncludeUninstalled) {
    $Harness = $validHarnesses
  } else {
    $detected = @(Get-DetectedHarnesses)
    if ($detected.Count -eq 0) {
      Write-Error '未检测到已安装的 harness；请显式指定 -Harness <名单>（如 -Harness opencode），或加 -IncludeUninstalled 处理全部六套目录。' -ErrorAction Continue
      exit 1
    }
    $skipped = @($validHarnesses | Where-Object { $detected -notcontains $_ })
    if ($skipped.Count -gt 0) {
      Write-Host "未检测到 harness，已跳过: $($skipped -join ',')（强制全量用 -IncludeUninstalled 或显式名单）"
    }
    $Harness = @($detected)
  }
}
$Harness = @($Harness | Select-Object -Unique)

function Test-OpenCodeSelected { return $Harness -contains 'opencode' }

if ([string]::IsNullOrWhiteSpace($RepoRoot)) {
  $base = $PSScriptRoot
  if ([string]::IsNullOrWhiteSpace($base)) { $base = Split-Path -Parent $MyInvocation.MyCommand.Path }
  $RepoRoot = (Resolve-Path (Join-Path $base '..')).Path
}

$skillsDir = Join-Path $RepoRoot 'skills'
if (-not (Test-Path $skillsDir -PathType Container)) {
  Write-Error "skills 目录不存在: $skillsDir"
  exit 1
}

# 未初始化的 git 子模块：只用于把“缺少 SKILL.md”提示得可操作。
$uninitializedSubmodules = @()
$gitCommand = Get-Command git -ErrorAction SilentlyContinue
if ($gitCommand) {
  $insideWorkTree = & git -C $RepoRoot rev-parse --is-inside-work-tree 2>$null
  if ($LASTEXITCODE -eq 0 -and $insideWorkTree -eq 'true') {
    $submoduleStatus = @(& git -C $RepoRoot submodule status 2>$null)
    if ($LASTEXITCODE -eq 0) {
      foreach ($line in $submoduleStatus) {
        if ($line -match '^-') {
          $parts = $line.Substring(1).Split(' ', [System.StringSplitOptions]::RemoveEmptyEntries)
          if ($parts.Count -ge 2) { $uninitializedSubmodules += $parts[1].Replace('\', '/') }
        }
      }
    }
  }
}

$targets = @()
$targetHarness = @{}
foreach ($h in $Harness) {
  $dir = Get-HarnessDir $h
  $targets += $dir
  $targetHarness[$dir] = $h
}

$skills = Get-ChildItem -Path $skillsDir -Directory | Where-Object {
  Test-Path (Join-Path $_.FullName 'SKILL.md') -PathType Leaf
}
if ($Include -and $Include.Count -gt 0) {
  $skills = $skills | Where-Object { $Include -contains $_.Name }
}
$upstreamSelected = $false
$upstreamConfigFile = Join-Path $RepoRoot 'config\upstream-skills.json'
if (-not $SkipThirdPartySkills -and -not $Unlink -and (Test-Path -LiteralPath $upstreamConfigFile -PathType Leaf)) {
  $upstreamConfigData = Get-Content -LiteralPath $upstreamConfigFile -Raw -Encoding UTF8 | ConvertFrom-Json
  foreach ($repository in $upstreamConfigData.repositories) {
    foreach ($name in $repository.skills.PSObject.Properties.Name) {
      if (-not $Include -or $Include -contains $name) { $upstreamSelected = $true }
    }
  }
}
if ((-not $skills -or $skills.Count -eq 0) -and -not $upstreamSelected) {
  Write-Error '没有可处理的 skill (skills/ 下需要有含 SKILL.md 的子目录)。'
  exit 1
}
$skills = @($skills | Where-Object { $null -ne $_ })

foreach ($s in (Get-ChildItem -Path $skillsDir -Directory)) {
  if (-not (Test-Path (Join-Path $s.FullName 'SKILL.md') -PathType Leaf)) {
    if ($uninitializedSubmodules -contains "skills/$($s.Name)") {
      Write-Warning "跳过 $($s.Name): git submodule 未初始化 (运行 git submodule update --init --depth 1, 或 scripts\deploy.ps1 自动处理)"
    } else {
      Write-Warning "跳过 $($s.Name): 缺少 SKILL.md"
    }
  }
}

function Get-LinkTarget([string]$Path) {
  $item = Get-Item -LiteralPath $Path -Force -ErrorAction SilentlyContinue
  if ($null -eq $item) { return $null }
  # Junction / Symlink 都会带 LinkType; 普通目录则 LinkType 为空
  if ([string]::IsNullOrEmpty($item.LinkType)) { return $null }
  return $item.Target
}

function Remove-LinkOnly([string]$Path) {
  # 只删链接本体，不碰目标内容。
  # Windows PowerShell 5.1.26100 的 Remove-Item 对 Junction 抛 NullReferenceException，
  # 对带 LinkType 的路径改用 .NET 删除：非递归删除只移除重解析点。
  $item = Get-Item -LiteralPath $Path -Force -ErrorAction SilentlyContinue
  if ($null -ne $item -and -not [string]::IsNullOrEmpty($item.LinkType)) {
    try { [System.IO.Directory]::Delete($Path, $false) }
    catch { [System.IO.File]::Delete($Path) }
    return
  }
  Remove-Item -LiteralPath $Path -Force
}

function Remove-StaleRepoLinks([string]$TargetDir) {
  # 清理指向本仓库 skills\ 但目标已不存在的 Junction/Symlink:
  # skill 重命名或删除后, 旧链接不在“仓库现有 skill”名单里, 正常循环不会碰到。
  # 只处理指向本仓库 skills\ 的链接, 不动指向别处的内容与实体目录。
  # VerifyOnly 下只报告并计为异常; -Include 时只清理名单内的名字。
  if (-not (Test-Path -LiteralPath $TargetDir -PathType Container)) { return }
  $skillsRoot = (Resolve-Path -LiteralPath $skillsDir).Path.TrimEnd('\')
  foreach ($entry in (Get-ChildItem -LiteralPath $TargetDir -Force -ErrorAction SilentlyContinue)) {
    $targets = Get-LinkTarget $entry.FullName
    if ($null -eq $targets) { continue }
    $owned = $false
    $alive = $false
    foreach ($t in @($targets)) {
      if ([string]::IsNullOrWhiteSpace($t)) { continue }
      $clean = $t.TrimEnd('\')
      if (-not [System.IO.Path]::IsPathRooted($clean)) {
        $clean = [System.IO.Path]::GetFullPath((Join-Path $TargetDir $clean))
      }
      if ($clean -ieq $skillsRoot -or $clean.StartsWith($skillsRoot + '\', [StringComparison]::OrdinalIgnoreCase)) {
        $owned = $true
        if (Test-Path -LiteralPath $t) { $alive = $true }
      }
    }
    if (-not $owned -or $alive) { continue }
    if ($Include -and $Include.Count -gt 0 -and -not ($Include -contains $entry.Name)) { continue }
    if ($VerifyOnly) {
      Write-Warning "  [$($entry.Name)] 悬空链接 (目标已不存在), 重跑链接脚本清理"
      $script:failures++
      continue
    }
    if ($PSCmdlet.ShouldProcess($entry.FullName, '清理悬空链接')) {
      Remove-LinkOnly $entry.FullName
      Write-Step "  [$($entry.Name)] 悬空链接已清理 (目标不存在)"
    }
  }
}

$failures = 0

# -Plan 只预览，不创建目录、不改链接。
if (-not $Plan) {
foreach ($targetDir in $targets) {
  Write-Step "== $targetDir =="
  if (-not (Test-Path $targetDir -PathType Container)) {
    if ($Unlink) {
      Write-Step "  目录不存在，跳过 (Unlink 不创建): $targetDir"
      continue
    }
    if ($VerifyOnly) {
      Write-Warning "  缺失目录 (VerifyOnly, 不创建): $targetDir"
      $failures++
      continue
    }
    if ($PSCmdlet.ShouldProcess($targetDir, '创建 harness skills 目录')) {
      New-Item -ItemType Directory -Force -Path $targetDir | Out-Null
      Write-Step '  创建目录'
    }
  }

  foreach ($skill in $skills) {
    $link = Join-Path $targetDir $skill.Name
    $dest = $skill.FullName
    $label = "  [$($skill.Name)]"

    if ($Unlink) {
      $cur = Get-LinkTarget $link
      if ($null -eq $cur) {
        Write-Step "$label 无链接, 跳过"
        continue
      }
      # 只有指向本仓库的才删, 防止误删用户手工链到别处的内容
      if ($cur -contains $dest -or $cur -eq $dest) {
        if ($VerifyOnly) {
          Write-Step "$label 将被移除 (VerifyOnly)"
          continue
        }
        if ($PSCmdlet.ShouldProcess($link, "移除 Junction -> $dest")) {
          Remove-LinkOnly $link
          Write-Step "$label 已移除"
        }
      } else {
        Write-Warning "$label 是指向别处的链接 ($cur), 不动"
      }
      continue
    }

    if (-not (Test-Path -LiteralPath $link)) {
      if ($VerifyOnly) {
        Write-Warning "$label 缺失 (期望 -> $dest)"
        $failures++
        continue
      }
      if ($PSCmdlet.ShouldProcess($link, "创建 Junction -> $dest")) {
        New-Item -ItemType Junction -Path $link -Target $dest | Out-Null
        Write-Step "$label 已创建 -> $dest"
      }
      continue
    }

    $cur = Get-LinkTarget $link
    if ($null -ne $cur -and ($cur -eq $dest -or $cur -contains $dest)) {
      Write-Step "$label OK"
      # 顺手验证 SKILL.md 可读
      if (-not (Test-Path (Join-Path $link 'SKILL.md') -PathType Leaf)) {
        Write-Warning "$label 链接存在但 SKILL.md 不可读"
        $failures++
      }
      continue
    }

    if ($null -ne $cur) {
      # 是链接但指错地方
      if ($VerifyOnly) {
        Write-Warning "$label 指向错误: $cur (期望 $dest)"
        $failures++
        continue
      }
      if ($PSCmdlet.ShouldProcess($link, "纠正链接 $cur -> $dest")) {
        Remove-LinkOnly $link
        New-Item -ItemType Junction -Path $link -Target $dest | Out-Null
        Write-Step "$label 已纠正 -> $dest"
      }
      continue
    }

    # 走到这里: link 路径上是实体目录/文件, 备份到 skills 目录之外的
    # ~/.skills-migration-backup/<时间戳>/<harness>/ 下, 避免备份留在原地被 harness 误扫为重复 skill
    if ($VerifyOnly) {
      Write-Warning "$label 是实体目录/文件, 需备份后替换为 Junction"
      $failures++
      continue
    }
    $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
    $harness = $targetHarness[$targetDir]
    if ([string]::IsNullOrWhiteSpace($harness)) { $harness = 'other' }
    $backup = Join-Path (Join-Path (Join-Path (Join-Path $env:USERPROFILE '.skills-migration-backup') $stamp) $harness) $skill.Name
    if ($PSCmdlet.ShouldProcess($link, "备份实体到 $backup 并创建 Junction -> $dest")) {
      New-Item -ItemType Directory -Force -Path (Split-Path $backup -Parent) | Out-Null
      if (Test-Path -LiteralPath $backup) { Remove-Item -LiteralPath $backup -Recurse -Force }
      Move-Item -LiteralPath $link -Destination $backup -Force
      New-Item -ItemType Junction -Path $link -Target $dest | Out-Null
      Write-Step "$label 实体已备份到 $backup, 链接已创建"
    }
  }

  Remove-StaleRepoLinks $targetDir
}
}

# --- 推荐 skill（需依赖/命令安装，名单见 config/recommended-skills.txt） ---

function Get-RecommendedSkills {
  # 返回推荐名单与 -Include 交集后的 skill 名数组；
  # 名单中有但仓库无目录的不返回（由 check-skills.py 报错）。
  $listFile = Join-Path $RepoRoot 'config\recommended-skills.txt'
  if (-not (Test-Path -LiteralPath $listFile -PathType Leaf)) { return @() }
  $out = @()
  foreach ($raw in (Get-Content -LiteralPath $listFile -Encoding UTF8)) {
    $name = ($raw -split '#', 2)[0].Trim()
    if ([string]::IsNullOrWhiteSpace($name)) { continue }
    if ($Include -and $Include.Count -gt 0 -and -not ($Include -contains $name)) { continue }
    if (Test-Path (Join-Path $skillsDir $name) -PathType Container) { $out += $name }
  }
  return $out
}

function Get-SkillCommands([string]$Skill) {
  # 有 CLI 入口的 skill 在此登记命令；每个条目包含 Name 与 Entry。
  # 一个 skill 可以登记多个命令，安装/移除/校验都会逐个处理。
  switch ($Skill) {
    'htmlmini' {
      return @([pscustomobject]@{ Name = 'htmlmini'; Entry = (Join-Path $skillsDir 'htmlmini\src\cli.js') })
    }
    'opencode-session-data' {
      return @(
        [pscustomobject]@{ Name = 'session-search'; Entry = (Join-Path $skillsDir 'opencode-session-data\scripts\session-search.js') },
        [pscustomobject]@{ Name = 'session-prune'; Entry = (Join-Path $skillsDir 'opencode-session-data\scripts\session-prune.js') }
      )
    }
  }
  return @()
}

function Install-RecommendedSkillDeps([string]$Skill) {
  # 含 package.json 则跑包管理器安装（优先 pnpm）；返回是否成功
  $dir = Join-Path $skillsDir $Skill
  if (-not (Test-Path (Join-Path $dir 'package.json') -PathType Leaf)) { return $true }
  Write-Host "  [$Skill] 安装依赖…"
  $pm = $null
  if (Get-Command pnpm -ErrorAction SilentlyContinue) { $pm = 'pnpm' }
  elseif (Get-Command npm -ErrorAction SilentlyContinue) { $pm = 'npm' }
  if ($null -eq $pm) {
    Write-Warning "  [$Skill] 未找到 pnpm/npm，跳过依赖安装"
    return $false
  }
  try {
    Push-Location -LiteralPath $dir
    & $pm install
    if ($LASTEXITCODE -ne 0) { throw "$pm install 退出码 $LASTEXITCODE" }
    return $true
  } catch {
    Write-Warning "  [$Skill] 依赖安装失败，跳过：$_"
    return $false
  } finally {
    Pop-Location
  }
}

function Get-CommandBinDir {
  return (Join-Path $env:USERPROFILE '.local\bin')
}

function Test-ShimOwned([string]$Path, [string]$Entry) {
  # 包装内容含真源入口路径才算本仓库安装，避免误删他人同名命令
  if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) { return $false }
  $raw = Get-Content -LiteralPath $Path -Raw -Encoding UTF8 -ErrorAction SilentlyContinue
  return [bool]($raw -and $raw.Contains($Entry))
}

function Test-PsShimUsable {
  # .ps1 包装只在持久执行策略允许本地脚本时安装：
  # PowerShell 会优先选 .ps1，策略禁止时命令在 PowerShell 里直接失败。
  # 只看持久作用域，不看 Process（安装时可能带 -ExecutionPolicy Bypass）。
  foreach ($scope in @('MachinePolicy', 'UserPolicy', 'CurrentUser', 'LocalMachine')) {
    $policy = Get-ExecutionPolicy -Scope $scope -ErrorAction SilentlyContinue
    if ($null -ne $policy -and $policy -ne 'Undefined') {
      return ($policy -eq 'RemoteSigned' -or $policy -eq 'Unrestricted' -or $policy -eq 'Bypass')
    }
  }
  return $false
}

function New-PsShimBody([string]$Command, [string]$Entry) {
  # PowerShell 包装：参数不经 cmd.exe 二次解析，含 & 的 URL 与含 < > | 的参数保持原样。
  # 输出按 UTF-8 解码（5.1 默认 OEM 代码页），结束后恢复会话编码。
  $safeEntry = $Entry.Replace("'", "''")
  $safeCommand = $Command.Replace("'", "''")
  return @"
`$ErrorActionPreference = 'Stop'
`$cli = '$safeEntry'
`$node = Get-Command node -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not `$node) { [Console]::Error.WriteLine('${safeCommand}: node not found in PATH'); exit 127 }
`$prevOut = `$OutputEncoding
`$prevConsole = [Console]::OutputEncoding
try {
  try { `$OutputEncoding = New-Object System.Text.UTF8Encoding(`$false) } catch { }
  try { [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding(`$false) } catch { }
  if (`$MyInvocation.ExpectingInput) { `$input | & `$node.Path `$cli @args } else { & `$node.Path `$cli @args }
  `$code = `$LASTEXITCODE
} finally {
  try { `$OutputEncoding = `$prevOut } catch { }
  try { [Console]::OutputEncoding = `$prevConsole } catch { }
}
exit `$code
"@
}

function Test-CommandReady([string]$Command) {
  # 命令就绪: 当前进程能找到, 或 bin 目录已在用户 PATH (新开终端生效, 本次进程未必继承)
  if (Get-Command $Command -ErrorAction SilentlyContinue) { return $true }
  $binDir = (Get-CommandBinDir).TrimEnd('\')
  $userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
  if ([string]::IsNullOrEmpty($userPath)) { return $false }
  return [bool](($userPath -split ';') | Where-Object { $_ -ne '' -and $_.TrimEnd('\') -ieq $binDir })
}

function Ensure-BinInUserPath([string]$BinDir) {
  # 用户 PATH 缺该目录则追加（用户级，无需管理员；新开终端生效）
  $cur = [Environment]::GetEnvironmentVariable('Path', 'User')
  if ([string]::IsNullOrEmpty($cur)) { $cur = '' }
  $hit = ($cur -split ';') | Where-Object { $_.TrimEnd('\') -ieq $BinDir.TrimEnd('\') -and $_ -ne '' }
  if ($hit) { return }
  if ($PSCmdlet.ShouldProcess('用户 PATH', "追加 $BinDir")) {
    [Environment]::SetEnvironmentVariable('Path', ($cur.TrimEnd(';') + ';' + $BinDir), 'User')
    if (($env:Path -split ';') -notcontains $BinDir) { $env:Path += ';' + $BinDir }
    Write-Host "  已把 $BinDir 加入用户 PATH（新开终端生效）。"
  }
}

function Install-SkillCommand([string]$Skill) {
  # 默认把 CLI 装成 <binDir>\<cmd>.cmd + <cmd>.ps1 包装（幂等）；入口路径含非 ASCII 时跳过
  #（cmd 对 shim 编码敏感，报出来比写坏 shim 好）
  # PowerShell 优先选 .ps1：参数不经 cmd.exe 二次解析，含 & 的 URL 不会被截断。
  $commands = @(Get-SkillCommands $Skill)
  if ($commands.Count -eq 0) { return }
  $binDir = Get-CommandBinDir
  New-Item -ItemType Directory -Force -Path $binDir | Out-Null
  $withPs1 = Test-PsShimUsable
  $installedAny = $false

  foreach ($command in $commands) {
    $cmd = $command.Name
    $entry = $command.Entry
    if ([string]::IsNullOrWhiteSpace($cmd) -or [string]::IsNullOrWhiteSpace($entry)) { continue }
    if (-not (Test-Path -LiteralPath $entry -PathType Leaf)) {
      Write-Warning "  [$Skill] 入口不存在，跳过命令安装: $entry"
      continue
    }
    if ($entry -match '[^\x00-\x7F]') {
      Write-Warning "  [$Skill] 入口路径含非 ASCII，跳过命令安装: $entry"
      continue
    }
    $installedAny = $true
    $shim = Join-Path $binDir "$cmd.cmd"
    $shimPs1 = Join-Path $binDir "$cmd.ps1"
    $needCmd = -not (Test-ShimOwned $shim $entry)
    $needPs1 = $withPs1 -and -not (Test-ShimOwned $shimPs1 $entry)
    if (-not $needCmd -and -not $needPs1) {
      Write-Host "  [$Skill] 命令已就绪: $shim"
      continue
    }
    if ($PSCmdlet.ShouldProcess($shim, "安装 $cmd 命令")) {
      $written = @()
      if ($needCmd) {
        Set-Content -LiteralPath $shim -Value "@node `"$entry`" %*" -Encoding ASCII
        $written += '.cmd'
      }
      if ($needPs1) {
        Set-Content -LiteralPath $shimPs1 -Value (New-PsShimBody $cmd $entry) -Encoding ASCII
        $written += '.ps1'
      }
      Write-Host "  [$Skill] 命令已安装: $shim ($($written -join ' + '))"
    }
  }
  if ($installedAny -and -not $withPs1) {
    Write-Host "  [$Skill] 执行策略不允许本地 .ps1，跳过 PowerShell 包装；PowerShell 中含 & 的参数仍走 .cmd，可改用 --% 或直接调用 node"
  }
  Ensure-BinInUserPath $binDir
}

function Remove-SkillCommand([string]$Skill) {
  # 只删本仓库安装的包装（内容含真源入口路径），不动他人命令
  $binDir = Get-CommandBinDir
  foreach ($command in @(Get-SkillCommands $Skill)) {
    $cmd = $command.Name
    $entry = $command.Entry
    if ([string]::IsNullOrWhiteSpace($cmd)) { continue }
    $removed = @()
    foreach ($path in @((Join-Path $binDir "$cmd.cmd"), (Join-Path $binDir "$cmd.ps1"))) {
      if (-not (Test-ShimOwned $path $entry)) { continue }
      if ($PSCmdlet.ShouldProcess($path, "移除 $cmd 命令")) {
        Remove-Item -LiteralPath $path -Force
        $removed += $path
      }
    }
    if ($removed.Count -gt 0) {
      Write-Host "  [$Skill] 命令已移除: $($removed -join ', ')"
    } else {
      Write-Host "  [$Skill] 命令不存在或非本仓库安装，不动: $cmd"
    }
  }
}

# --- 第三方 skill（名单见 config/third-party-skills.txt；实体不入本仓库） ---

function Get-ThirdPartySkillNames {
  # 返回名单与 -Include 交集后的名称；实体由 third-party-skills.py 管理。
  $listFile = Join-Path $RepoRoot 'config\third-party-skills.txt'
  if (-not (Test-Path -LiteralPath $listFile -PathType Leaf)) { return @() }
  $out = @()
  foreach ($raw in (Get-Content -LiteralPath $listFile -Encoding UTF8)) {
    $line = ($raw -split '#', 2)[0].Trim()
    if ([string]::IsNullOrWhiteSpace($line)) { continue }
    $name = ($line -split '\|')[0].Trim()
    if ([string]::IsNullOrWhiteSpace($name)) { continue }
    if ($Include -and $Include.Count -gt 0 -and -not ($Include -contains $name)) { continue }
    $out += $name
  }
  return $out
}

function Get-PythonCommand {
  foreach ($exe in @('python', 'python3')) {
    $cmd = Get-Command $exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($null -ne $cmd) { return $cmd.Source }
  }
  return $null
}

function Get-ThirdPartyArgs([string]$Action, [string[]]$Names) {
  $script = Join-Path $RepoRoot 'scripts\third-party-skills.py'
  $pyArgs = @('-X', 'utf8', $script, $Action, '--harness', ($Harness -join ','))
  foreach ($n in @($Names)) {
    if (-not [string]::IsNullOrWhiteSpace($n)) { $pyArgs += @('--name', $n) }
  }
  return $pyArgs
}

function Get-PlanLinkCounts {
  $create = 0; $replace = 0; $ok = 0; $missingDirs = 0
  foreach ($targetDir in $targets) {
    if (-not (Test-Path -LiteralPath $targetDir -PathType Container)) { $missingDirs++ }
    foreach ($skill in @($skills)) {
      $link = Join-Path $targetDir $skill.Name
      $dest = $skill.FullName
      if (-not (Test-Path -LiteralPath $link)) { $create++; continue }
      $cur = Get-LinkTarget $link
      if ($null -ne $cur -and ($cur -eq $dest -or $cur -contains $dest)) { $ok++ }
      else { $replace++ }
    }
  }
  return [pscustomobject]@{ Create = $create; Replace = $replace; Ok = $ok; MissingDirs = $missingDirs }
}

function Get-PlanCliState {
  $repoCli = Join-Path (Join-Path (Join-Path $RepoRoot 'config') 'opencode') 'cli.json'
  if (-not (Test-Path -LiteralPath $repoCli -PathType Leaf)) { return 'absent' }
  $dstCli = Join-Path (Join-Path $env:USERPROFILE '.config\opencode') 'cli.json'
  if (-not (Test-Path -LiteralPath $dstCli -PathType Leaf)) { return 'missing' }
  if (Test-FileEqual $repoCli $dstCli) { return 'same' }
  return 'different'
}

function Get-PlanRecState([string]$Skill) {
  $dir = Join-Path $skillsDir $Skill
  $needDeps = (Test-Path (Join-Path $dir 'package.json') -PathType Leaf) -and `
    -not (Test-Path (Join-Path $dir 'node_modules') -PathType Container)
  $needCmd = $false
  $withPs1 = Test-PsShimUsable
  foreach ($command in @(Get-SkillCommands $Skill)) {
    $cmd = $command.Name
    $entry = $command.Entry
    if ([string]::IsNullOrWhiteSpace($cmd) -or [string]::IsNullOrWhiteSpace($entry)) { continue }
    $shim = Join-Path (Get-CommandBinDir) "$cmd.cmd"
    $shimPs1 = Join-Path (Get-CommandBinDir) "$cmd.ps1"
    $shimOk = (Test-ShimOwned $shim $entry) -and ((Test-ShimOwned $shimPs1 $entry) -or -not $withPs1)
    $onPath = Test-CommandReady $cmd
    if (-not ($shimOk -and $onPath)) { $needCmd = $true }
  }
  return [pscustomobject]@{ Skill = $Skill; NeedDeps = $needDeps; NeedCmd = $needCmd }
}

function Get-ThirdPartyField([string]$Name, [string]$Field) {
  $listFile = Join-Path $RepoRoot 'config\third-party-skills.txt'
  if (-not (Test-Path -LiteralPath $listFile -PathType Leaf)) { return '' }
  foreach ($raw in (Get-Content -LiteralPath $listFile -Encoding UTF8)) {
    $line = ($raw -split '#', 2)[0].Trim()
    if ([string]::IsNullOrWhiteSpace($line)) { continue }
    $parts = $line -split '\|'
    if ($parts.Count -lt 6) { continue }
    if ($parts[0].Trim() -ne $Name) { continue }
    switch ($Field) {
      'repo' { return $parts[1].Trim() }
      'kind' { return $parts[2].Trim() }
      'ref' { return $parts[3].Trim() }
    }
  }
  return ''
}

function Get-PlanTpState([string]$Name) {
  $tpHome = if (-not [string]::IsNullOrWhiteSpace($env:THIRD_PARTY_SKILLS_HOME)) {
    $env:THIRD_PARTY_SKILLS_HOME
  } else {
    Join-Path $env:USERPROFILE '.local\share\skills-for-developer\third-party'
  }
  if (Test-Path (Join-Path $tpHome $Name) -PathType Container) { return '已安装' }
  return '未安装'
}

function Test-OpenCodeCliRelevant {
  return (Test-OpenCodeSelected) -or (Test-HarnessPresent 'opencode')
}

function Show-DeployPlan {
  $counts = Get-PlanLinkCounts
  Write-Host '== 部署计划（只预览，不修改）=='
  Write-Host "  harness: $($Harness -join ',')（all 只含已检测项；-IncludeUninstalled 强制六套）"
  Write-Host "  链接: $(@($skills).Count) 个 skill -> $($targets.Count) 个目录；新建 $($counts.Create)，修正/替换 $($counts.Replace)，已就绪 $($counts.Ok)；缺目录 $($counts.MissingDirs)"
  if (Test-OpenCodeCliRelevant) {
    switch (Get-PlanCliState) {
      'same' { Write-Host '  cli.json: 已是最新（跳过）' }
      'missing' { Write-Host '  cli.json: 目标不存在（交互默认应用，-ApplyRecommendedCli 可直接应用）' }
      'different' { Write-Host '  cli.json: 与真源不同（交互默认保留，覆盖前备份）' }
      'absent' { Write-Host '  cli.json: 仓库没有推荐文件（跳过）' }
    }
  } else {
    Write-Host '  cli.json: 未选择 opencode，且未检测到 OpenCode（跳过）'
  }
  foreach ($s in @(Get-RecommendedSkills)) {
    $st = Get-PlanRecState $s
    $state = @()
    if ($st.NeedDeps) { $state += '依赖未安装' }
    if ($st.NeedCmd) { $state += '命令未安装' }
    if ($state.Count -eq 0) { $state = @('已就绪') }
    Write-Host "  推荐 skill [$s]: $($state -join ' ')"
  }
  foreach ($n in @(Get-ThirdPartySkillNames)) {
    $repo = Get-ThirdPartyField $n 'repo'
    $ref = Get-ThirdPartyField $n 'ref'
    Write-Host "  第三方 [$n]: $(Get-PlanTpState $n) 来源 $repo@$ref（默认不装）"
  }
  if (Test-Path (Join-Path $RepoRoot 'config\upstream-skills.json') -PathType Leaf) {
    Write-Host '  上游 clone 链接: 由 link-upstream-skills.py 检查/修正'
  }
  Write-Host '  本脚本未自动处理（scripts/deploy.ps1 会串起来）: 全局 AGENTS.md 合并、OpenCode 插件链接、依赖套餐检查'
}

function Show-DeploySummary {
  Write-Host '== 完成 =='
  Write-Host "- skill 链接: 已处理 $(@($skills).Count) 个 -> $($targets.Count) 个目录（$($Harness -join ',')）"
  if (-not (Test-OpenCodeCliRelevant)) {
    Write-Host '- cli.json: 未选择 opencode，且未检测到 OpenCode（跳过）'
  } elseif ($SkipRecommendedCli) {
    Write-Host '- cli.json: 已跳过（-SkipRecommendedCli）'
  } else {
    switch (Get-PlanCliState) {
      'same' { Write-Host '- cli.json: 已就绪' }
      'absent' { Write-Host '- cli.json: 仓库没有推荐文件' }
      default { Write-Host '- cli.json: 未应用（可重跑并确认，或用 -ApplyRecommendedCli）' }
    }
  }
  if ($SkipRecommendedSkills) {
    Write-Host '- 推荐 skill: 已跳过（-SkipRecommendedSkills）'
  } else {
    foreach ($s in @(Get-RecommendedSkills)) {
      $st = Get-PlanRecState $s
      $state = @()
      if ($st.NeedDeps) { $state += '依赖未安装' }
      if ($st.NeedCmd) { $state += '命令未安装' }
      if ($state.Count -eq 0) { Write-Host "- 推荐 skill [$s]: 已就绪" }
      else { Write-Host "- 推荐 skill [$s]: $($state -join ' ')" }
    }
  }
  if ($SkipThirdPartySkills) {
    Write-Host '- 第三方 skill: 已跳过（-SkipThirdPartySkills）'
  } else {
    foreach ($n in @(Get-ThirdPartySkillNames)) {
      Write-Host "- 第三方 [$n]: $(Get-PlanTpState $n)"
    }
  }
  Write-Host '- 本脚本未处理（scripts/deploy.ps1 会串起来）: 全局 AGENTS.md 合并、OpenCode 插件链接、依赖套餐检查'
  Write-Host '  依赖检查: python -X utf8 scripts/check-skill-deps.py --profile standard'
}

if ($Plan) {
  Show-DeployPlan
  exit 0
}

if (-not $Unlink -and -not $VerifyOnly) {
  # 推荐 cli.json: 选中 opencode 或检测到 OpenCode 且缺失/与真源不一致时,
  # 交互终端下询问是否应用; 非交互环境默认跳过 (用 -ApplyRecommendedCli 显式应用)。
  if (-not (Test-OpenCodeCliRelevant)) {
    Write-Host '已跳过推荐 cli.json（未选择 opencode，且未检测到 OpenCode）。'
  } else {
    if (-not (Test-OpenCodeSelected)) {
      Write-Host '检测到 OpenCode（本次未选择 opencode 的 skill 链接），检查推荐 cli.json。'
    }
    $repoCli = Join-Path (Join-Path (Join-Path $RepoRoot 'config') 'opencode') 'cli.json'
    if (Test-Path -LiteralPath $repoCli -PathType Leaf) {
      $dstDir = Join-Path $env:USERPROFILE '.config\opencode'
      $dstCli = Join-Path $dstDir 'cli.json'
      $inSync = (Test-Path -LiteralPath $dstCli -PathType Leaf) -and (Test-FileEqual $repoCli $dstCli)
      if ($inSync) {
        Write-Host '推荐 cli.json 已是最新。'
      } elseif ($SkipRecommendedCli) {
        Write-Host '已跳过推荐 cli.json (-SkipRecommendedCli)。'
      } else {
        $doApply = $false
        if ($ApplyRecommendedCli) {
          $doApply = $true
        } elseif ([Environment]::UserInteractive -and -not [Console]::IsInputRedirected) {
          if (-not (Test-Path -LiteralPath $dstCli -PathType Leaf)) {
            $ans = Read-Host '推荐 cli.json 不存在, 是否应用? [Y/n]'
            $doApply = $ans -match '^([yY]([eE][sS])?)?$'
          } else {
            $ans = Read-Host '推荐 cli.json 与当前配置不同 (覆盖前备份), 是否应用? [y/N]'
            $doApply = $ans -match '^(y|Y|yes|YES)$'
          }
        } else {
          Write-Host '非交互环境, 跳过推荐 cli.json (用 -ApplyRecommendedCli 应用)。'
        }
        if ($doApply -and $PSCmdlet.ShouldProcess($dstCli, '应用推荐 cli.json')) {
          New-Item -ItemType Directory -Force -Path $dstDir | Out-Null
          if (Test-Path -LiteralPath $dstCli -PathType Leaf) {
            $bak = "$dstCli.bak-$(Get-Date -Format 'yyyyMMdd-HHmmss')"
            Copy-Item -LiteralPath $dstCli -Destination $bak -Force
            Write-Host "原 cli.json 已备份到 $bak"
          }
          Copy-Item -LiteralPath $repoCli -Destination $dstCli -Force
          Write-Host '推荐 cli.json 已应用。'
        }
      }
    }
  }

  # 推荐 skill（需依赖/命令）：只对未就绪项询问，依赖与命令合并确认；
  # 非交互默认跳过依赖，命令仍默认安装
  $recSkills = @(Get-RecommendedSkills)
  if ($recSkills.Count -gt 0) {
    if ($SkipRecommendedSkills) {
      Write-Host "已跳过推荐 skill 部署（-SkipRecommendedSkills）：$($recSkills -join ', ')"
    } else {
      $recPlan = @()
      $needAny = $false
      $needDepsAny = $false
      $actions = @()
      foreach ($s in $recSkills) {
        $st = Get-PlanRecState $s
        $recPlan += [pscustomobject]@{ Skill = $s; State = $st }
        if ($st.NeedDeps -or $st.NeedCmd) {
          $needAny = $true
          if ($st.NeedDeps) {
            $needDepsAny = $true
            if ($actions -notcontains '依赖') { $actions += '依赖' }
          }
          if ($st.NeedCmd -and $actions -notcontains '命令') { $actions += '命令' }
        }
      }
      if (-not $needAny) {
        Write-Host "推荐 skill 已就绪：$($recSkills -join ', ')"
      } else {
        $hint = if ($needDepsAny) { '（依赖安装会联网）' } else { '' }
        Write-Host "== 推荐 skill（需依赖/命令）：$($recSkills -join ', ') =="
        $mode = 'skip'
        if ($ApplyRecommendedSkills) {
          $mode = 'all'
        } elseif ([Environment]::UserInteractive -and -not [Console]::IsInputRedirected) {
          $ans = Read-Host "安装/创建推荐 skill 的$($actions -join '+')$hint？[Y/n]"
          if ($ans -match '^([yY]([eE][sS])?)?$') { $mode = 'all' }
        } else {
          Write-Host '非交互环境，跳过依赖安装（用 -ApplyRecommendedSkills 执行）；命令仍默认安装。'
          $mode = 'cmd'
        }
        if ($mode -eq 'skip') {
          Write-Host '已跳过推荐 skill（依赖与命令均未改动）。'
        } else {
          foreach ($item in $recPlan) {
            $s = $item.Skill
            $st = $item.State
            if ($mode -eq 'all' -and $st.NeedDeps) {
              if (-not (Install-RecommendedSkillDeps $s)) {
                Write-Warning "  [$s] 依赖安装未完成，命令照常安装"
              }
            }
            if ($st.NeedCmd) {
              Install-SkillCommand $s
            }
          }
        }
      }
    }
  }

  # 第三方 skill：实体不入库，交互默认 No；非交互默认跳过。
  $tpNames = @(Get-ThirdPartySkillNames)
  if ($tpNames.Count -gt 0) {
    if ($SkipThirdPartySkills) {
      Write-Host "已跳过第三方 skill（-SkipThirdPartySkills）：$($tpNames -join ', ')"
    } elseif ($SyncThirdPartySkills) {
      Write-Host "== 第三方 skill 同步：$($tpNames -join ', ') =="
      $py = Get-PythonCommand
      if ($null -eq $py) {
        Write-Warning '未找到 Python，跳过第三方 skill 同步（需要 Python 3.6+）。'
      } else {
        $tpArgs = @(Get-ThirdPartyArgs 'sync' $tpNames)
        & $py @tpArgs
        if ($LASTEXITCODE -ne 0) { Write-Warning "第三方 skill 同步失败（退出码 $LASTEXITCODE）。" }
      }
    } else {
      $doTp = $false
      if ($ApplyThirdPartySkills) {
        $doTp = $true
      } elseif ([Environment]::UserInteractive -and -not [Console]::IsInputRedirected) {
        $tpDetail = @()
        foreach ($n in $tpNames) {
          $repo = Get-ThirdPartyField $n 'repo'
          $ref = Get-ThirdPartyField $n 'ref'
          $tpDetail += "$n（$(Get-PlanTpState $n)，$repo@$ref）"
        }
        $ans = Read-Host "是否安装/更新第三方 skill（$($tpDetail -join ', ')；来自上游，默认 No）？[y/N]"
        $doTp = $ans -match '^(y|Y|yes|YES)$'
      } else {
        Write-Host '非交互环境，跳过第三方 skill（用 -ApplyThirdPartySkills 或 -SyncThirdPartySkills）。'
      }
      if ($doTp) {
        Write-Host "== 第三方 skill：$($tpNames -join ', ') =="
        $py = Get-PythonCommand
        if ($null -eq $py) {
          Write-Warning '未找到 Python，跳过第三方 skill 安装（需要 Python 3.6+）。'
        } else {
          $tpArgs = @(Get-ThirdPartyArgs 'install' $tpNames)
          & $py @tpArgs
          if ($LASTEXITCODE -ne 0) { Write-Warning "第三方 skill 安装失败（退出码 $LASTEXITCODE）。" }
        }
      }
    }
  }
}

if ($Unlink) {
  # --unlink 时同步移除本仓库安装的命令；依赖目录（node_modules）保留
  if ($VerifyOnly) {
    foreach ($s in @(Get-RecommendedSkills)) { Write-Host "  [$s] 命令将被移除 (VerifyOnly)" }
  } else {
    foreach ($s in @(Get-RecommendedSkills)) { Remove-SkillCommand $s }
    Write-Host '注：推荐 skill 的依赖目录（如 node_modules）已保留，按需手工删除。'
  }
  if (@(Get-ThirdPartySkillNames).Count -gt 0) {
    Write-Host '注：第三方 skill 不在 -Unlink 范围；卸载用 python -X utf8 scripts/third-party-skills.py uninstall --name <name>'
  }
}

if ($VerifyOnly) {
  if (-not $SkipRecommendedSkills) {
    foreach ($s in @(Get-RecommendedSkills)) {
      if ((Test-Path (Join-Path $skillsDir "$s\package.json") -PathType Leaf) -and `
          -not (Test-Path (Join-Path $skillsDir "$s\node_modules") -PathType Container)) {
        Write-Warning "推荐 skill [$s] 依赖未安装（缺 node_modules，用 -ApplyRecommendedSkills 部署）"
        $failures++
      }
      foreach ($command in @(Get-SkillCommands $s)) {
        $cmd = $command.Name
        $entry = $command.Entry
        if ([string]::IsNullOrWhiteSpace($cmd)) { continue }
        $shim = Join-Path (Get-CommandBinDir) "$cmd.cmd"
        $shimPs1 = Join-Path (Get-CommandBinDir) "$cmd.ps1"
        $shimOk = (Test-ShimOwned $shim $entry) -and ((Test-ShimOwned $shimPs1 $entry) -or -not (Test-PsShimUsable))
        $onPath = Test-CommandReady $cmd
        if ($shimOk -and $onPath) {
          Write-Step "推荐 skill [$s] 命令 OK：$cmd"
        } else {
          Write-Warning "推荐 skill [$s] 命令缺失（期望 $shim 可用，重跑链接脚本安装）"
          $failures++
        }
      }
    }
  }

  if (-not $SkipThirdPartySkills) {
    $tpNames = @(Get-ThirdPartySkillNames)
    if ($tpNames.Count -gt 0) {
      $py = Get-PythonCommand
      if ($null -eq $py) {
        Write-Host '未找到 Python，跳过第三方 skill 校验。'
      } else {
        $tpArgs = @(Get-ThirdPartyArgs 'verify' $tpNames)
        & $py @tpArgs
        if ($LASTEXITCODE -ne 0) {
          Write-Warning '第三方 skill 校验失败（运行 -SyncThirdPartySkills，或用 status 查看细节）。'
          $failures++
        }
      }
    }
  }
}

if (-not $Unlink -and -not $SkipThirdPartySkills) {
  $upstreamConfig = Join-Path $RepoRoot 'config\upstream-skills.json'
  if (Test-Path -LiteralPath $upstreamConfig -PathType Leaf) {
    $py = Get-PythonCommand
    if ($null -eq $py) {
      Write-Warning 'Python missing; upstream clone links were NOT checked.'
      $failures++
    } elseif ($VerifyOnly -or $PSCmdlet.ShouldProcess($upstreamConfig, 'Link selected upstream skills (no network)')) {
      $upstreamArgs = @('-X', 'utf8', (Join-Path $RepoRoot 'scripts\link-upstream-skills.py'), '--repo-root', $RepoRoot, '--harness', ($Harness -join ','))
      if ($VerifyOnly) { $upstreamArgs += '--verify-only' }
      foreach ($name in @($Include)) {
        if (-not [string]::IsNullOrWhiteSpace($name)) { $upstreamArgs += @('--include', $name) }
      }
      & $py @upstreamArgs
      if ($LASTEXITCODE -ne 0) {
        Write-Warning 'Upstream clone link check failed; see docs/upstream-skills.md.'
        $failures++
        if (-not $VerifyOnly) { exit 1 }
      }
    }
  }
}

if ($VerifyOnly) {
  if ($failures -gt 0) {
    Write-Warning "校验发现 $failures 处异常, 见上。"
    exit 1
  }
  Write-Host '全部链接正常。'
}

if (-not $VerifyOnly -and -not $Unlink) {
  # 推荐工具：只检测并提示，不自动安装；缺失不阻断部署
  $basicTools = @(
    @{ Label = 'git'; Commands = @('git'); Install = 'winget install Git.Git' }
    @{ Label = 'ripgrep（rg）'; Commands = @('rg'); Install = 'winget install BurntSushi.ripgrep.MSVC' }
    @{ Label = 'fd'; Commands = @('fd', 'fdfind'); Install = 'winget install sharkdp.fd' }
    @{ Label = 'Scrapling'; Commands = @('scrapling'); Install = 'uv tool install "scrapling[fetchers]"（再运行 scrapling install）' }
    @{ Label = 'Playwright'; Commands = @('playwright'); Install = 'python -m pip install playwright; python -m playwright install chromium' }
  )
  foreach ($tool in $basicTools) {
    $located = $null
    foreach ($command in $tool.Commands) {
      $found = Get-Command $command -ErrorAction SilentlyContinue | Select-Object -First 1
      if ($found) {
        $located = $found
        break
      }
    }
    if ($located) {
      Write-Step "推荐工具 $($tool.Label) 可用：$($located.Source)"
    } else {
      Write-Step "建议安装 $($tool.Label)（推荐，缺失不阻断）：$($tool.Install)"
    }
  }
  Show-DeploySummary
}
