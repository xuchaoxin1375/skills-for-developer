#!/usr/bin/env python3
"""check_index.py - 批量核对域名在搜索引擎的收录情况（site: 查询）。

用法:
    python -X utf8 check_index.py --engine google -i domains.txt -o google.csv
    python -X utf8 check_index.py --engine bing -i domains.txt -o bing.csv
    python -X utf8 check_index.py --engine bing -d example.com -o index.csv
    python -X utf8 check_index.py --engine google -i domains.txt -o index.csv --resume
    python -X utf8 check_index.py --engine bing -i domains.txt -o index.csv --limit 5 --dry-run

依赖本机 `browse` CLI 与已连接的浏览器（`browse status` 显示 connected）。每个域名打开
一个临时标签页查询，查完关闭；结果逐行追加写入 CSV，中断后加 `--resume` 续跑。

引擎差异（查询 URL、统计解析、零结果形态、风控）在 scripts/engines/ 下各自维护，
共用域名读取、CSV 写入、续跑、重试、间隔与收尾自检。
"""

from __future__ import annotations

import argparse
import csv
import json
import random
import re
import shutil
import subprocess
import sys
import tempfile
import time
from collections import Counter
from collections.abc import Sequence
from datetime import datetime
from pathlib import Path
from typing import Any

from engines import bing, google
from engines.common import STATUS_ERROR, STATUS_NONE, STATUS_OK

CSV_FIELDS = [
    "domain",
    "status",
    "indexed_text",
    "indexed_approx",
    "urls_captured",
    "has_more",
    "checked_at",
    "elapsed_s",
    "note",
]

URL_FIELD = "sample_urls"
ENGINES = {module.NAME: module for module in (google, bing)}


def log(message: str) -> None:
    print(f"[{datetime.now():%H:%M:%S}] {message}", file=sys.stderr, flush=True)


def normalize_domain(raw: str) -> str | None:
    value = raw.strip().lower()
    if not value or value.startswith("#"):
        return None
    value = re.sub(r"^[a-z]+://", "", value)
    value = value.split("/", 1)[0].split("?", 1)[0].split("#", 1)[0]
    value = value.split("@")[-1].split(":", 1)[0]
    value = value.strip(".")
    value = value.removeprefix("www.")
    if not re.fullmatch(r"[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+", value):
        return None
    return value


def load_domains(paths: Sequence[Path], inline: Sequence[str]) -> list[str]:
    raw: list[str] = []
    for path in paths:
        text = path.read_text(encoding="utf-8-sig")
        raw.extend(text.splitlines())
    raw.extend(inline)
    ordered: list[str] = []
    seen: set[str] = set()
    for item in raw:
        domain = normalize_domain(item)
        if domain and domain not in seen:
            seen.add(domain)
            ordered.append(domain)
    return ordered


def done_domains(csv_path: Path, retry_empty: bool = False) -> set[str]:
    """只把拿到结论的行算作已完成；error/fallback/captcha 会在续跑时重查。"""
    if not csv_path.exists():
        return set()
    finished = {STATUS_OK} if retry_empty else {STATUS_OK, STATUS_NONE}
    with csv_path.open("r", encoding="utf-8-sig", newline="") as handle:
        return {
            row["domain"]
            for row in csv.DictReader(handle)
            if row.get("domain") and row.get("status") in finished
        }


def _run_kwargs(timeout: int) -> dict[str, Any]:
    kwargs: dict[str, Any] = {
        "capture_output": True,
        "text": True,
        "encoding": "utf-8",
        "errors": "replace",
        "timeout": timeout,
    }
    if sys.platform == "win32":
        kwargs["creationflags"] = subprocess.CREATE_NO_WINDOW  # type: ignore[attr-defined]
    return kwargs


def run_browse(browse: str, script: Path, timeout_ms: int, subprocess_timeout: int,
               tab: str | None = None) -> dict[str, Any]:
    command = [browse, "execute", "--file", str(script), "--timeoutMs", str(timeout_ms)]
    if tab:
        command += ["--tab", tab]
    completed = subprocess.run(command, check=False, **_run_kwargs(subprocess_timeout))
    tab_id = ""
    for line in completed.stdout.splitlines():
        line = line.strip()
        if line.startswith("tab:"):
            tab_id = line.split(":", 1)[1].strip()
            continue
        if not line.startswith("{"):
            continue
        try:
            payload = json.loads(line)
        except json.JSONDecodeError:
            continue
        if isinstance(payload, dict):
            if tab_id:
                payload["_tab"] = tab_id
            return payload
    detail = (completed.stderr or completed.stdout or "").strip().splitlines()
    raise RuntimeError(detail[-1] if detail else f"browse exit {completed.returncode}")


def create_tab(browse: str, browser: str) -> str:
    completed = subprocess.run(
        [browse, "tabs", "new", "--browser", browser, "--url", "about:blank"],
        check=False, **_run_kwargs(60),
    )
    output = completed.stdout + "\n" + completed.stderr
    for line in output.splitlines():
        line = line.strip()
        if not line.startswith("{"):
            continue
        try:
            data = json.loads(line)
        except json.JSONDecodeError:
            continue
        if isinstance(data, dict) and "tab" in data:
            return str(data["tab"])
    match = re.search(r'"tab"\s*:\s*(\d+)|tab:\s*(\d+)', output)
    if not match:
        detail = (completed.stderr or completed.stdout or "").strip().splitlines()
        raise RuntimeError(detail[-1] if detail else "无法创建标签页")
    return match.group(1) or match.group(2)


def close_tab(browse: str, tab: str) -> None:
    subprocess.run([browse, "tabs", "close", "--tab", tab], check=False, **_run_kwargs(30))


def csv_fields(with_urls: bool) -> list[str]:
    if with_urls:
        return CSV_FIELDS[:-3] + [URL_FIELD] + CSV_FIELDS[-3:]
    return list(CSV_FIELDS)


def check_schema(csv_path: Path, fields: list[str]) -> bool:
    """已有 CSV 的列顺序必须与本次一致，否则追加会错列。"""
    if not csv_path.exists() or csv_path.stat().st_size == 0:
        return True
    with csv_path.open("r", encoding="utf-8-sig", newline="") as handle:
        existing = next(csv.reader(handle), [])
    if existing == fields:
        return True
    log(f"已有 CSV 的列与本次不一致：{existing} != {fields}")
    log("换一个 --output，或删除旧文件后重跑（--with-urls 会改变列结构）")
    return False


def write_row(csv_path: Path, row: dict[str, Any], fields: list[str]) -> None:
    new_file = not csv_path.exists() or csv_path.stat().st_size == 0
    csv_path.parent.mkdir(parents=True, exist_ok=True)
    with csv_path.open("a", encoding="utf-8-sig", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=fields, quoting=csv.QUOTE_MINIMAL, extrasaction="ignore")
        if new_file:
            writer.writeheader()
        writer.writerow(row)


def make_row(domain: str, payload: dict[str, Any] | None, status: str, note: str,
             elapsed: float, limit_urls: int, with_urls: bool,
             parse_approx: Any) -> dict[str, Any]:
    stats = (payload or {}).get("stats")
    urls = (payload or {}).get("urls") or []
    approx: int | str = ""
    if status == STATUS_NONE:
        approx = 0
    elif status == STATUS_OK and stats:
        parsed = parse_approx(stats)
        approx = parsed if parsed is not None else ""
    row = {
        "domain": domain,
        "status": status,
        "indexed_text": (stats or "").strip(),
        "indexed_approx": approx,
        "urls_captured": len(urls),
        "has_more": str(bool((payload or {}).get("hasMore"))).lower() if status == STATUS_OK else "",
        "checked_at": datetime.now().isoformat(timespec="seconds"),
        "elapsed_s": f"{elapsed:.1f}",
        "note": note,
    }
    if with_urls:
        row[URL_FIELD] = " | ".join(urls[:limit_urls])
    return row


def output_health(csv_path: Path) -> tuple[int, int]:
    """返回（唯一域名数，终态行缺收录值的数量）。"""
    if not csv_path.exists():
        return 0, 0
    latest: dict[str, dict[str, str]] = {}
    with csv_path.open("r", encoding="utf-8-sig", newline="") as handle:
        for row in csv.DictReader(handle):
            domain = row.get("domain")
            if not domain:
                continue
            prev = latest.get(domain)
            if prev is None or row.get("checked_at", "") >= prev.get("checked_at", ""):
                latest[domain] = row
    missing = sum(
        1
        for row in latest.values()
        if row.get("status") in (STATUS_OK, STATUS_NONE) and not (row.get("indexed_approx") or "").strip()
    )
    return len(latest), missing


def latest_status_counts(csv_path: Path, domains: Sequence[str]) -> Counter[str]:
    """按每个域名最新一行统计状态，避免把重试行重复计数。"""
    if not csv_path.exists():
        return Counter()
    latest: dict[str, dict[str, str]] = {}
    with csv_path.open("r", encoding="utf-8-sig", newline="") as handle:
        for row in csv.DictReader(handle):
            domain = row.get("domain")
            if not domain:
                continue
            prev = latest.get(domain)
            if prev is None or row.get("checked_at", "") >= prev.get("checked_at", ""):
                latest[domain] = row
    return Counter(latest[d]["status"] for d in domains if d in latest)


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="check_index.py",
        description="批量核对域名在搜索引擎的收录情况（site: 查询），结果写入 CSV。",
        epilog=(
            "示例:\n"
            "  python check_index.py --engine google -i domains.txt -o google.csv\n"
            "  python check_index.py --engine bing -i domains.txt -o bing.csv\n"
            "  python check_index.py --engine bing -d example.com -o index.csv --pages 3\n"
            "  python check_index.py --engine google -i domains.txt -o index.csv --limit 5 --dry-run\n"
            "\n"
            "退出码: 0 正常完成；1 参数或依赖错误；2 被人机验证/403/canary 拦下，已保留进度。"
        ),
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument("--engine", required=True, choices=tuple(ENGINES),
                        help="查询哪个搜索引擎（google / bing）")
    parser.add_argument("-i", "--input", action="append", default=[], metavar="FILE",
                        help="域名清单文件，一行一个（可重复；# 开头为注释）")
    parser.add_argument("-d", "--domain", action="append", default=[], metavar="DOMAIN",
                        help="直接指定域名（可重复），与 --input 合并")
    parser.add_argument("-o", "--output", default="index.csv", metavar="CSV",
                        help="输出 CSV 路径（默认 index.csv，追加写入）")
    parser.add_argument("--resume", action="store_true",
                        help="跳过 CSV 中已有结论的域名，用于中断后续跑")
    parser.add_argument("--limit", type=int, default=0, metavar="N",
                        help="本次最多查询 N 个域名（默认 0 = 不限）")
    parser.add_argument("--pages", type=int, default=1, metavar="N",
                        help="每个域名最多抓取 N 页结果（默认 1）")
    parser.add_argument("--max-urls", type=int, default=30, metavar="N",
                        help="每个域名最多记录 N 条 URL（仅在 --with-urls 时生效，默认 30）")
    parser.add_argument("--with-urls", action="store_true",
                        help="在 CSV 里额外写入 sample_urls 列（默认不写，列更少、文件更小）")
    parser.add_argument("--min-delay", type=float, default=None, metavar="SEC",
                        help="两次查询之间的最小间隔秒数（默认按引擎：Google 4，Bing 3）")
    parser.add_argument("--max-delay", type=float, default=None, metavar="SEC",
                        help="两次查询之间的最大间隔秒数（默认按引擎：Google 9，Bing 6）")
    parser.add_argument("--timeout-ms", type=int, default=45000, metavar="MS",
                        help="单次浏览器脚本超时毫秒（默认 45000）")
    parser.add_argument("--browse", default="", metavar="PATH",
                        help="browse CLI 路径（默认从 PATH 查找）")
    parser.add_argument("--browser", default="", metavar="ID",
                        help="在指定浏览器里跑（browse status 里的 id，如 edge-this-computer-2）")
    parser.add_argument("--canary", default="", metavar="DOMAIN",
                        help="开跑前用该域名探测会话是否可用（默认按引擎：wikipedia.org）")
    parser.add_argument("--no-canary", action="store_true",
                        help="跳过 canary 检查（会话被降级时可能把无关结果写成收录）")
    parser.add_argument("--retries", type=int, default=1, metavar="N",
                        help="第二轮复核次数；超时/JS 错误仍即时重试 N 次（默认 1）")
    parser.add_argument("--second-pass-wait", type=float, default=30.0, metavar="SEC",
                        help="第一轮结束到第二轮的额外等待秒数（默认 30）")
    parser.add_argument("--no-second-pass", action="store_true",
                        help="关闭第二轮；0 结果/降级只保留第一轮结论")
    parser.add_argument("--no-confirm-empty", action="store_true",
                        help="0 结果不进第二轮，直接记 no_results")
    parser.add_argument("--retry-empty", action="store_true",
                        help="续跑时把 no_results 也当待查，重新确认（怀疑降级时用）")
    parser.add_argument("--dry-run", action="store_true",
                        help="只列出待查询域名，不启动浏览器")
    parser.add_argument("--no-delay", action="store_true",
                        help="跳过查询间隔（仅调试用，容易触发验证）")
    parser.add_argument("--no-auto-solve", action="store_true",
                        help="仅 Google：不自动点 reCAPTCHA 勾选框")
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    engine = ENGINES[args.engine]

    inputs = [Path(item) for item in args.input]
    for path in inputs:
        if not path.exists():
            log(f"输入文件不存在: {path}")
            return 1
    domains = load_domains(inputs, args.domain)
    if not domains:
        log("没有可查询的域名；用 -i/--input 或 -d/--domain 提供")
        return 1

    output = Path(args.output)
    if args.resume:
        completed = done_domains(output, args.retry_empty)
        pending = [item for item in domains if item not in completed]
        log(f"续跑：已完成 {len(domains) - len(pending)} 个，待查 {len(pending)} 个")
    else:
        pending = list(domains)
    if args.limit > 0:
        pending = pending[: args.limit]
    if not pending:
        log("没有待查询域名")
        return 0

    if args.dry_run:
        for item in pending:
            print(item)
        log(f"dry-run：共 {len(pending)} 个域名待查询")
        return 0

    browse = args.browse or shutil.which("browse") or ""
    if not browse:
        log("未找到 browse CLI；先安装并连接浏览器（browse status 应显示 connected）")
        return 1

    fields = csv_fields(args.with_urls)
    if not check_schema(output, fields):
        return 1

    min_delay = max(0.0, args.min_delay if args.min_delay is not None else engine.MIN_DELAY)
    max_delay = max(min_delay, args.max_delay if args.max_delay is not None else engine.MAX_DELAY)
    subprocess_timeout = max(60, args.timeout_ms // 1000 + 30)
    canary = args.canary or engine.DEFAULT_CANARY

    log(f"开始查询 {len(pending)} 个域名（{engine.NAME}）→ {output}"
        f"（每域最多 {args.pages} 页，间隔 {min_delay:g}-{max_delay:g}s）")
    started = time.time()
    temp_dir = Path(tempfile.mkdtemp(prefix=f"{engine.NAME}-index-"))
    exit_code = 0
    fixed_tab: str | None = None
    if args.browser:
        try:
            fixed_tab = create_tab(browse, args.browser)
            log(f"使用浏览器 {args.browser}，标签页 {fixed_tab}")
        except (RuntimeError, OSError, subprocess.TimeoutExpired) as exc:
            log(f"无法在 {args.browser} 打开标签页：{exc}")
            shutil.rmtree(temp_dir, ignore_errors=True)
            return 1

    def query(domain: str, seq: int) -> tuple[dict[str, Any] | None, str, str, float]:
        script = temp_dir / f"{seq:04d}.js"
        script.write_text(
            engine.build_script(
                domain=domain,
                pages=max(1, args.pages),
                max_urls=max(1, args.max_urls),
                nav_timeout=args.timeout_ms,
                close_tab=fixed_tab is None,
                auto_solve=not args.no_auto_solve,
            ),
            encoding="utf-8",
        )
        tick = time.time()
        try:
            data = run_browse(browse, script, args.timeout_ms, subprocess_timeout, fixed_tab)
            state, detail = engine.classify(data)
        except (RuntimeError, subprocess.TimeoutExpired, OSError) as exc:
            data, state, detail = None, STATUS_ERROR, str(exc)[:200]
        return data, state, detail, time.time() - tick

    def reset_tab() -> None:
        """标签页 busy/导航异常时重建，避免后续查询连续秒错。"""
        nonlocal fixed_tab
        if not fixed_tab:
            return
        close_tab(browse, fixed_tab)
        fixed_tab = None
        if args.browser:
            try:
                fixed_tab = create_tab(browse, args.browser)
                log(f"标签页已重建：{fixed_tab}")
            except (RuntimeError, OSError, subprocess.TimeoutExpired) as exc:
                log(f"标签页重建失败，后续每次开新标签页：{exc}")

    def run_query(domain: str, seq: int, max_attempts: int,
                  retry_statuses: frozenset[str]) -> tuple[dict[str, Any] | None, str, str, float]:
        """执行查询；只对 retry_statuses 中的状态在同一轮内重试。"""
        payload: dict[str, Any] | None = None
        status, note, elapsed = STATUS_ERROR, "", 0.0
        first_empty: tuple[dict[str, Any] | None, str, str, float] | None = None
        for attempt in range(max(1, max_attempts)):
            payload, status, note, elapsed = query(domain, seq * 10 + attempt)
            if status == STATUS_NONE and first_empty is None:
                first_empty = (payload, status, note, elapsed)
            if status not in retry_statuses or attempt == max_attempts - 1:
                break
            if status == STATUS_ERROR:
                reset_tab()
            log(f"  {domain} 结果 {status}，{2 + attempt * 2}s 后重试")
            time.sleep(2 + attempt * 2)
        if engine.KEEP_EMPTY_ON_ERROR and first_empty and status == STATUS_ERROR:
            payload, status, note, elapsed = first_empty
            note = f"{note}（复核页面异常，保留首次 0 结果）" if note else "复核页面异常，保留首次 0 结果"
        return payload, status, note, elapsed

    try:
        if not args.no_canary:
            log(f"canary：先确认会话可用（site:{canary}）")
            data, state, detail, _ = query(canary, 0)
            canary_approx = engine.parse_approx((data or {}).get("stats"))
            if state != STATUS_OK or not canary_approx:
                log(f"canary 未通过：{state} {(data or {}).get('stats') or detail}")
                log("会话可能被降级（返回无关站点）或直接封禁；换浏览器或等冷却，加 --no-canary 可跳过本检查")
                return 2
            log(f"canary 通过（{canary_approx} 条）")

        deferred: list[tuple[str, str]] = []
        first_attempts = max(1, args.retries + 1)
        for index, domain in enumerate(pending, start=1):
            payload, status, note, elapsed = run_query(
                domain, index, first_attempts, engine.IMMEDIATE_RETRY_STATUSES
            )
            row = make_row(domain, payload, status, note, elapsed, args.max_urls, args.with_urls,
                           engine.parse_approx)
            write_row(output, row, fields)
            log(f"{index}/{len(pending)} {domain} → {status}"
                f" {row['indexed_text'] or '-'} ({elapsed:.1f}s)")

            if (status in engine.DEFERRED_RETRY_STATUSES
                    and not (status == STATUS_NONE and args.no_confirm_empty)
                    and args.retries > 0
                    and not args.no_second_pass):
                deferred.append((domain, status))

            if status in engine.STOP_STATUSES:
                tab_hint = ""
                if payload and payload.get("_tab"):
                    tab_hint = f"（验证页保留在标签页 {payload['_tab']}）"
                log(f"已停止{tab_hint}：浏览器里处理验证，或等冷却后再加 --resume 续跑")
                exit_code = 2
                break
            if index < len(pending) and not args.no_delay and max_delay > 0:
                time.sleep(random.uniform(min_delay, max_delay))

        if deferred and not args.no_second_pass and exit_code == 0:
            wait = max(0.0, args.second_pass_wait)
            log(f"第一轮结束：{len(deferred)} 个 0 结果/降级待复核，等待 {wait:g}s 后第二轮")
            if wait:
                time.sleep(wait)
            for sindex, (domain, original_status) in enumerate(deferred, start=1):
                payload, status, note, elapsed = run_query(
                    domain, 100000 + sindex, max(1, args.retries),
                    engine.IMMEDIATE_RETRY_STATUSES | engine.DEFERRED_RETRY_STATUSES,
                )
                if original_status == STATUS_NONE and status == STATUS_ERROR:
                    log(f"第二轮 {sindex}/{len(deferred)} {domain} → 复核异常，保留首次 0 结果")
                    continue
                row = make_row(domain, payload, status, note, elapsed, args.max_urls, args.with_urls,
                               engine.parse_approx)
                write_row(output, row, fields)
                log(f"第二轮 {sindex}/{len(deferred)} {domain} → {status}"
                    f" {row['indexed_text'] or '-'} ({elapsed:.1f}s)")

                if status in engine.STOP_STATUSES:
                    tab_hint = ""
                    if payload and payload.get("_tab"):
                        tab_hint = f"（验证页保留在标签页 {payload['_tab']}）"
                    log(f"第二轮已停止{tab_hint}：浏览器里处理验证，或等冷却后再加 --resume 续跑")
                    exit_code = 2
                    break
                if sindex < len(deferred) and not args.no_delay and max_delay > 0:
                    time.sleep(random.uniform(min_delay, max_delay))
    except KeyboardInterrupt:
        log("已中断；加 --resume 续跑")
        exit_code = 130
    finally:
        shutil.rmtree(temp_dir, ignore_errors=True)
        if fixed_tab:
            close_tab(browse, fixed_tab)

    elapsed_total = time.time() - started
    unique, missing = output_health(output)
    log(f"校验：CSV 唯一域名 {unique} 个，终态缺收录值 {missing} 个")
    final_counts = latest_status_counts(output, domains)
    summary = " ".join(f"{status}={final_counts.get(status, 0)}" for status in engine.STATUSES)
    log(f"完成：{summary} 总耗时 {elapsed_total / 60:.1f} 分钟 → {output}")
    return exit_code


if __name__ == "__main__":
    raise SystemExit(main())
