"""Offline regression tests for the bundled LOC counter.

Run: python -X utf8 skills/code-size-metrics/tests/test_count_loc.py -v
"""

from __future__ import annotations

import importlib.util
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock


def load_counter():
    path = Path(__file__).resolve().parents[1] / "scripts/count_loc.py"
    spec = importlib.util.spec_from_file_location("count_loc_test", path)
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


class CountLocTests(unittest.TestCase):
    def setUp(self) -> None:
        self.counter = load_counter()
        temp = tempfile.TemporaryDirectory(prefix="count-loc-test-")
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()
        self.write(
            self.root / "example.py",
            '"""Demo docstring."""\nx = 1\n\n',
        )
        self.write(self.root / "README.md", "# Demo\nText.\n\n")
        self.write(
            self.root / "package-lock.json",
            '{\n  "lockfileVersion": 3\n}\n',
        )

    @staticmethod
    def write(path: Path, text: str) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(text.encode("utf-8"))

    def test_scan_classifies_source_docs_and_locks(self) -> None:
        with mock.patch.object(self.counter, "list_git_files", return_value=None):
            result = self.counter.scan(self.root, depth=1)

        self.assertEqual(result.total.files, 3)
        self.assertEqual(result.total.total, 9)
        self.assertEqual(result.total.blank, 2)
        self.assertEqual(result.total.comment, 1)
        self.assertEqual(result.total.code, 6)
        self.assertEqual(result.by_category["源码"].code, 1)
        self.assertEqual(result.by_category["文档"].code, 2)
        self.assertEqual(result.by_category["锁文件"].code, 3)

    def test_language_detection_uses_category_and_lock_names(self) -> None:
        cases = {
            "src/App.tsx": ("TypeScript", "源码"),
            "README.md": ("Markdown", "文档"),
            "package-lock.json": ("锁文件", "锁文件"),
            "uv.lock": ("锁文件", "锁文件"),
            "LICENSE": ("纯文本", "文档"),
        }
        for name, expected in cases.items():
            with self.subTest(name=name):
                language = self.counter.language_for(Path(name))
                self.assertEqual((language.label, language.category), expected)

    def test_scan_exposes_per_file_records(self) -> None:
        with mock.patch.object(self.counter, "list_git_files", return_value=None):
            result = self.counter.scan(self.root, depth=1)

        records = {record.path: record for record in result.files}
        self.assertEqual(
            set(records), {"README.md", "example.py", "package-lock.json"}
        )
        example = records["example.py"]
        self.assertEqual((example.language, example.category), ("Python", "源码"))
        self.assertEqual(
            (example.total, example.blank, example.comment, example.code),
            (3, 1, 1, 1),
        )

    def test_json_report_contains_summary_and_optional_files(self) -> None:
        with mock.patch.object(self.counter, "list_git_files", return_value=None):
            result = self.counter.scan(self.root, depth=1)

        summary = json.loads(self.counter.build_json(result, by_file=False))
        self.assertEqual(
            summary["totals"],
            {"files": 3, "total": 9, "blank": 2, "comment": 1, "code": 6},
        )
        self.assertEqual(
            summary["by_category"]["源码"],
            {"files": 1, "total": 3, "blank": 1, "comment": 1, "code": 1},
        )
        self.assertEqual(summary["by_language"]["Python"]["code"], 1)
        self.assertNotIn("files", summary)

        full = json.loads(self.counter.build_json(result, by_file=True))
        by_path = {item["path"]: item for item in full["files"]}
        self.assertEqual(len(full["files"]), 3)
        self.assertEqual(by_path["example.py"]["language"], "Python")
        self.assertEqual(by_path["example.py"]["code"], 1)

    def test_by_file_requires_json_format(self) -> None:
        with self.assertLogs(self.counter.logger, level="ERROR") as logs:
            self.assertEqual(self.counter.main([str(self.root), "--by-file"]), 2)
        self.assertIn("--by-file", logs.output[0])

    def test_python_docstring_is_counted_as_comment(self) -> None:
        lines = ['"""Demo."""', "x = 1", "", "# note"]
        comment = self.counter.count_comment_lines(
            lines, self.counter.LANGUAGES["python"]
        )
        self.assertEqual(comment, 2)


if __name__ == "__main__":
    unittest.main()
