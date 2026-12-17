# Shared harness path and detection helpers for link-skills.ps1 and deploy.ps1.
# Dot-sourced by those scripts; relies on $env:USERPROFILE and optional DSH_AGENTS_HOME /
# DSH_HOME / WORKBUDDY_CONFIG_DIR. Detection intentionally ignores a config directory
# that only contains "skills" (e.g. left by an earlier -Harness all run), except for the
# generic agents directory itself.

function Get-HarnessNames {
  return @('opencode', 'codex', 'claude', 'agents', 'dsh', 'workbuddy')
}

function Get-WorkbuddyHome {
  if (-not [string]::IsNullOrWhiteSpace($env:WORKBUDDY_CONFIG_DIR)) { return $env:WORKBUDDY_CONFIG_DIR }
  $intl = Join-Path $env:USERPROFILE '.workbuddy-ai'
  $domestic = Join-Path $env:USERPROFILE '.workbuddy'
  if (Test-Path -LiteralPath $intl -PathType Container) { return $intl }
  if (Test-Path -LiteralPath $domestic -PathType Container) { return $domestic }
  return $intl
}

function Get-HarnessDir([string]$Name) {
  $agentsHome = if (-not [string]::IsNullOrWhiteSpace($env:DSH_AGENTS_HOME)) {
    $env:DSH_AGENTS_HOME
  } else {
    Join-Path $env:USERPROFILE '.agents'
  }
  $dshHome = if (-not [string]::IsNullOrWhiteSpace($env:DSH_HOME)) {
    $env:DSH_HOME
  } else {
    Join-Path $env:USERPROFILE '.dsh'
  }
  switch ($Name) {
    'opencode' { return (Join-Path $env:USERPROFILE '.config\opencode\skills') }
    'codex' { return (Join-Path $env:USERPROFILE '.codex\skills') }
    'claude' { return (Join-Path $env:USERPROFILE '.claude\skills') }
    'agents' { return (Join-Path $agentsHome 'skills') }
    'dsh' { return (Join-Path $dshHome 'skills') }
    'workbuddy' { return (Join-Path (Get-WorkbuddyHome) 'skills') }
    default { return $null }
  }
}

function Test-DirHasNonSkillsEntry([string]$Dir) {
  if (-not (Test-Path -LiteralPath $Dir -PathType Container)) { return $false }
  foreach ($item in (Get-ChildItem -LiteralPath $Dir -Force -ErrorAction SilentlyContinue)) {
    if ($item.Name -ne 'skills') { return $true }
  }
  return $false
}

function Test-HarnessPresent([string]$Name) {
  switch ($Name) {
    'opencode' {
      if (Get-Command opencode -ErrorAction SilentlyContinue) { return $true }
      return (Test-DirHasNonSkillsEntry (Join-Path $env:USERPROFILE '.config\opencode'))
    }
    'codex' {
      if (Get-Command codex -ErrorAction SilentlyContinue) { return $true }
      return (Test-DirHasNonSkillsEntry (Join-Path $env:USERPROFILE '.codex'))
    }
    'claude' {
      if (Get-Command claude -ErrorAction SilentlyContinue) { return $true }
      return (Test-DirHasNonSkillsEntry (Join-Path $env:USERPROFILE '.claude'))
    }
    'agents' {
      return (-not [string]::IsNullOrWhiteSpace($env:DSH_AGENTS_HOME)) -or
        (Test-Path -LiteralPath (Join-Path $env:USERPROFILE '.agents') -PathType Container)
    }
    'dsh' {
      if (Get-Command dsh -ErrorAction SilentlyContinue) { return $true }
      if (-not [string]::IsNullOrWhiteSpace($env:DSH_HOME)) { return $true }
      return (Test-DirHasNonSkillsEntry (Join-Path $env:USERPROFILE '.dsh'))
    }
    'workbuddy' {
      if (-not [string]::IsNullOrWhiteSpace($env:WORKBUDDY_CONFIG_DIR)) { return $true }
      return (Test-DirHasNonSkillsEntry (Join-Path $env:USERPROFILE '.workbuddy-ai')) -or
        (Test-DirHasNonSkillsEntry (Join-Path $env:USERPROFILE '.workbuddy'))
    }
    default { return $false }
  }
  return $false
}

function Get-DetectedHarnesses {
  $found = @()
  foreach ($name in (Get-HarnessNames)) {
    if (Test-HarnessPresent $name) { $found += $name }
  }
  return @($found)
}
