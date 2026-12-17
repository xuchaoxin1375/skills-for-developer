# shellcheck shell=bash
# Shared harness path and detection helpers for link-skills.sh and deploy.sh.
# Sourced by those scripts; relies on HOME and optional DSH_AGENTS_HOME / DSH_HOME /
# WORKBUDDY_CONFIG_DIR. Detection intentionally ignores a config directory that only
# contains "skills" (e.g. left by an earlier --harness all run), except for the generic
# agents directory itself.

harness_names() {
  printf '%s\n' opencode codex claude agents dsh workbuddy
}

workbuddy_home() {
  # WorkBuddy 只扫描自身配置目录下的 skills；国际版 .workbuddy-ai、国内版 .workbuddy。
  if [[ -n "${WORKBUDDY_CONFIG_DIR:-}" ]]; then
    printf '%s\n' "$WORKBUDDY_CONFIG_DIR"
  elif [[ -d "$HOME/.workbuddy-ai" ]]; then
    printf '%s\n' "$HOME/.workbuddy-ai"
  elif [[ -d "$HOME/.workbuddy" ]]; then
    printf '%s\n' "$HOME/.workbuddy"
  else
    printf '%s\n' "$HOME/.workbuddy-ai"
  fi
}

harness_dir() {
  case "$1" in
  opencode) printf '%s\n' "$HOME/.config/opencode/skills" ;;
  codex) printf '%s\n' "$HOME/.codex/skills" ;;
  claude) printf '%s\n' "$HOME/.claude/skills" ;;
  agents) printf '%s\n' "${DSH_AGENTS_HOME:-$HOME/.agents}/skills" ;;
  dsh) printf '%s\n' "${DSH_HOME:-$HOME/.dsh}/skills" ;;
  workbuddy) printf '%s\n' "$(workbuddy_home)/skills" ;;
  *) return 1 ;;
  esac
}

dir_has_non_skills_entry() {
  local dir="$1" entry name
  [[ -d "$dir" ]] || return 1
  for entry in "$dir"/* "$dir"/.*; do
    [[ -e "$entry" || -L "$entry" ]] || continue
    name="${entry##*/}"
    case "$name" in
    . | .. | skills) continue ;;
    esac
    return 0
  done
  return 1
}

harness_present() {
  case "$1" in
  opencode)
    command -v opencode >/dev/null 2>&1 && return 0
    dir_has_non_skills_entry "$HOME/.config/opencode"
    ;;
  codex)
    command -v codex >/dev/null 2>&1 && return 0
    dir_has_non_skills_entry "$HOME/.codex"
    ;;
  claude)
    command -v claude >/dev/null 2>&1 && return 0
    dir_has_non_skills_entry "$HOME/.claude"
    ;;
  agents)
    [[ -n "${DSH_AGENTS_HOME:-}" || -d "$HOME/.agents" ]]
    ;;
  dsh)
    command -v dsh >/dev/null 2>&1 && return 0
    [[ -n "${DSH_HOME:-}" ]] && return 0
    dir_has_non_skills_entry "$HOME/.dsh"
    ;;
  workbuddy)
    [[ -n "${WORKBUDDY_CONFIG_DIR:-}" ]] && return 0
    dir_has_non_skills_entry "$HOME/.workbuddy-ai" || dir_has_non_skills_entry "$HOME/.workbuddy"
    ;;
  *)
    return 1
    ;;
  esac
}

detected_harnesses() {
  # 输出逗号分隔的已检测 harness 列表（无输出为空）。
  local h first=1
  while IFS= read -r h; do
    if harness_present "$h"; then
      [[ $first -eq 1 ]] || printf ','
      printf '%s' "$h"
      first=0
    fi
  done < <(harness_names)
  printf '\n'
}
