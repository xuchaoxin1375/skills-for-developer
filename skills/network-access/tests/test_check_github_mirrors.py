"""check_github_mirrors.py 的离线回归测试：归一化、内容判定与超时处理。

pytest 风格；也可直接运行 `python -X utf8 tests/test_check_github_mirrors.py`，不依赖第三方包与外部网络。
"""

from __future__ import annotations

import importlib.util
import subprocess
from pathlib import Path
from typing import Any
from unittest import mock

HERE = Path(__file__).resolve()
SCRIPT = HERE.parent.parent / "scripts" / "check_github_mirrors.py"


def load_module() -> Any:
    spec = importlib.util.spec_from_file_location("check_github_mirrors_under_test", SCRIPT)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


module = load_module()


def test_normalize_prefix() -> None:
    assert module.normalize_prefix("gh-proxy.com") == "https://gh-proxy.com/"
    assert module.normalize_prefix("http://example.com/") == "http://example.com/"
    try:
        module.normalize_prefix("https://example.com/path")
    except ValueError:
        pass
    else:
        raise AssertionError("带路径的前缀应被拒绝")


def test_classify_rejects_html_and_checks_zip_magic() -> None:
    ok, note = module.classify("text", {"ok": True, "bytes": 6, "sample": b"<html>"})
    assert not ok and "HTML" in note
    ok, _ = module.classify("zip", {"ok": True, "bytes": 4, "sample": b"PK\x03\x04"})
    assert ok
    ok, note = module.classify("text", {"ok": False, "timeout": True})
    assert not ok and "超时" in note


def test_check_git_timeout_calls_process_tree_termination() -> None:
    class FakeProcess:
        pid = 12345
        stdout = None
        stderr = None
        returncode = None

        def __init__(self) -> None:
            self.calls = 0

        def poll(self) -> None:
            return None

        def communicate(self, timeout: float | None = None) -> tuple[str, str]:
            self.calls += 1
            if self.calls == 1:
                raise subprocess.TimeoutExpired(cmd="git", timeout=timeout)
            return ("", "")

        def kill(self) -> None:
            pass

    fake = FakeProcess()
    terminated = []
    with (
        mock.patch.object(module.shutil, "which", return_value="git"),
        mock.patch.object(module.subprocess, "Popen", return_value=fake),
        mock.patch.object(module, "terminate_process_tree", side_effect=lambda proc: terminated.append(proc)),
    ):
        result = module.check_git("https://mirror.invalid/", 2)
    assert result == {"ok": False, "error": "git 超时（不可判定，换其他候选或路线）", "timeout": True}
    assert terminated == [fake]
    assert fake.calls == 2


def test_check_git_success_counts_refs() -> None:
    class FakeProcess:
        pid = 12345
        stdout = None
        stderr = None
        returncode = 0

        def communicate(self, timeout: float | None = None) -> tuple[str, str]:
            return ("abc\tHEAD\n", "")

        def poll(self) -> int:
            return 0

        def kill(self) -> None:
            pass

    fake = FakeProcess()
    with (
        mock.patch.object(module.shutil, "which", return_value="git"),
        mock.patch.object(module.subprocess, "Popen", return_value=fake),
    ):
        result = module.check_git("https://mirror.invalid/", 2)
    assert result["ok"] is True and result["refs"] == 1


def main() -> int:
    tests = [(name, obj) for name, obj in sorted(globals().items()) if name.startswith("test_") and callable(obj)]
    failures = 0
    for name, func in tests:
        try:
            func()
        except AssertionError as error:
            failures += 1
            print(f"FAIL {name}: {error}")
        else:
            print(f"ok   {name}")
    print(f"\n{len(tests) - failures}/{len(tests)} passed")
    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
