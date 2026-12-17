"""Shared harness path and detection helpers for Python scripts.

Detection matches scripts/harness-common.sh and scripts/harness-common.ps1:
a harness counts as present when its command is on PATH or its config directory has an
entry other than "skills" (so a directory left by an earlier full-deploy does not count).
The generic agents directory itself (or DSH_HOME / WORKBUDDY_CONFIG_DIR overrides) counts
when it exists or is configured.
"""

from __future__ import annotations

import os
import shutil
from pathlib import Path
from typing import Mapping

HARNESS_NAMES = ("opencode", "codex", "claude", "agents", "dsh", "workbuddy")


def dir_has_non_skills_entry(directory: Path) -> bool:
    try:
        if not directory.is_dir():
            return False
        return any(entry.name != "skills" for entry in directory.iterdir())
    except OSError:
        return False


def _workbuddy_home(home: Path, env: Mapping[str, str]) -> Path:
    override = env.get("WORKBUDDY_CONFIG_DIR")
    if override:
        return Path(override)
    intl = home / ".workbuddy-ai"
    domestic = home / ".workbuddy"
    if intl.is_dir():
        return intl
    if domestic.is_dir():
        return domestic
    return intl


def harness_target_dirs(
    home: Path | None = None, env: Mapping[str, str] | None = None
) -> list[tuple[str, Path]]:
    env = os.environ if env is None else env
    home = Path.home() if home is None else home
    agents_home = Path(env.get("DSH_AGENTS_HOME") or (home / ".agents"))
    dsh_home = Path(env.get("DSH_HOME") or (home / ".dsh"))
    return [
        ("opencode", home / ".config" / "opencode" / "skills"),
        ("codex", home / ".codex" / "skills"),
        ("claude", home / ".claude" / "skills"),
        ("agents", agents_home / "skills"),
        ("dsh", dsh_home / "skills"),
        ("workbuddy", _workbuddy_home(home, env) / "skills"),
    ]


def _command_exists(name: str, env: Mapping[str, str]) -> bool:
    return shutil.which(name, path=env.get("PATH")) is not None


def detect_installed_harnesses(
    home: Path | None = None, env: Mapping[str, str] | None = None
) -> list[str]:
    env = os.environ if env is None else env
    home = Path.home() if home is None else home
    present = {
        "opencode": _command_exists("opencode", env)
        or dir_has_non_skills_entry(home / ".config" / "opencode"),
        "codex": _command_exists("codex", env)
        or dir_has_non_skills_entry(home / ".codex"),
        "claude": _command_exists("claude", env)
        or dir_has_non_skills_entry(home / ".claude"),
        "agents": bool(env.get("DSH_AGENTS_HOME")) or (home / ".agents").is_dir(),
        "dsh": _command_exists("dsh", env)
        or bool(env.get("DSH_HOME"))
        or dir_has_non_skills_entry(home / ".dsh"),
        "workbuddy": bool(env.get("WORKBUDDY_CONFIG_DIR"))
        or dir_has_non_skills_entry(home / ".workbuddy-ai")
        or dir_has_non_skills_entry(home / ".workbuddy"),
    }
    return [name for name in HARNESS_NAMES if present[name]]
