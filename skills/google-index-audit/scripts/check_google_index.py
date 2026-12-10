#!/usr/bin/env python3
"""check_google_index.py - 批量核对域名在 Google 的收录情况（site: 查询）。

用法:
    python -X utf8 check_google_index.py -i domains.txt -o index.csv
    python -X utf8 check_google_index.py -d example.com -d example.org -o index.csv
    python -X utf8 check_google_index.py -i domains.txt -o index.csv --resume
    python -X utf8 check_google_index.py -i domains.txt -o index.csv --pages 3 --max-urls 100
    python -X utf8 check_google_index.py -i domains.txt -o index.csv --limit 10 --dry-run

依赖本机 `browse` CLI 与已连接的浏览器（`browse status` 显示 connected）。每个域名打开
一个临时标签页查询，查完关闭；结果逐行追加写入 CSV，中断后加 `--resume` 续跑。

限制:
    - `site:` 返回的是 Google 的近似值，结果会被裁剪（通常最多几百条），不是精确收录量。
    - 高频查询会触发验证码；脚本遇到验证码立即停止，人工解决后加 `--resume` 继续。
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
from collections.abc import Sequence
from datetime import datetime
from pathlib import Path
from typing import Any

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

STATUS_OK = "indexed"
STATUS_NONE = "no_results"
STATUS_CAPTCHA = "captcha"
STATUS_CONSENT = "consent"
STATUS_FORBIDDEN = "forbidden"
STATUS_ERROR = "error"

JS_TEMPLATE = r"""
const domain = __DOMAIN__;
const maxPages = __PAGES__;
const maxUrls = __MAX_URLS__;
const autoSolve = __AUTO_SOLVE__;
const query = "https://www.google.com/search?q=" + encodeURIComponent("site:" + domain) + "&num=100&hl=en";
const readPage = () => page.evaluate((host) => {
  const bare = host.replace(/^www\./, "");
  const text = document.body ? document.body.innerText.slice(0, 6000) : "";
  const href = location.href;
  const statsEl = document.querySelector("#result-stats");
  const found = [];
  const seen = new Set();
  for (const a of Array.from(document.querySelectorAll('#search a[href^="http"]'))) {
    let u;
    try { u = new URL(a.href); } catch (e) { continue; }
    const h = u.hostname.replace(/^www\./, "");
    if (h !== bare && !h.endsWith("." + bare)) continue;
    u.hash = "";
    const s = u.toString();
    if (!seen.has(s)) { seen.add(s); found.push(s); }
  }
  return {
    href: href,
    title: document.title,
    stats: statsEl ? statsEl.innerText.trim() : null,
    urls: found,
    hasNext: !!document.querySelector("#pnnext"),
    noResults: /did not match any documents|ne correspondant à votre requête|no results found/i.test(text),
    consent: /consent\.google\.com|before you continue to google/i.test(href + " " + text),
    forbidden: /403\. That|does not have permission to get URL/i.test(text),
    blocked: href.includes("/sorry/") || /unusual traffic|not a robot|systems have detected/i.test(text),
  };
}, domain);

const waitForResults = async (ms) => {
  const deadline = Date.now() + ms;
  let last = await readPage();
  while (Date.now() < deadline) {
    if (!last.blocked && !last.consent && !last.forbidden) return last;
    await page.waitForTimeout(1200);
    last = await readPage();
  }
  return last;
};

const solveCaptcha = async () => {
  try {
    const frame = page.frameLocator('iframe[src*="recaptcha"]');
    for (const sel of ["#recaptcha-anchor", ".recaptcha-checkbox-border", ".recaptcha-checkbox"]) {
      const loc = frame.locator(sel).first();
      if (await loc.count()) {
        await loc.click({ timeout: 4000 });
        return true;
      }
    }
  } catch (e) {
    return false;
  }
  return false;
};

await page.goto(query, { waitUntil: "domcontentloaded", timeout: __NAV_TIMEOUT__ });
await page.waitForTimeout(900);

let first = await readPage();
if (first.blocked && autoSolve) {
  const clicked = await solveCaptcha();
  if (clicked) first = await waitForResults(15000);
}
if (first.blocked || first.consent || first.forbidden) {
  return { blocked: first.blocked, consent: first.consent, forbidden: first.forbidden, url: first.href, title: first.title, keepOpen: true };
}

const urls = [];
const seenUrls = new Set();
let stats = first.stats;
const noResults = first.noResults;
let hasMore = first.hasNext;
let pages = 0;

for (let p = 0; p < maxPages; p++) {
  const data = p === 0 ? first : await readPage();
  if (data.blocked || data.consent || data.forbidden) break;
  pages += 1;
  for (const u of data.urls) {
    if (!seenUrls.has(u) && urls.length < maxUrls) { seenUrls.add(u); urls.push(u); }
  }
  hasMore = data.hasNext;
  if (!data.hasNext || urls.length >= maxUrls) break;
  if (p === maxPages - 1) break;
  const next = await page.$("#pnnext");
  if (!next) break;
  await next.click();
  await page.waitForLoadState("domcontentloaded").catch(() => {});
  await page.waitForTimeout(900);
}

if (__CLOSE_TAB__) await page.close();
return { stats, urls, hasMore, noResults, pages, blocked: false, consent: false };
"""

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
    """只把拿到结论的行算作已完成；error/captcha/consent 会在续跑时重查。"""
    if not csv_path.exists():
        return set()
    finished = {STATUS_OK} if retry_empty else {STATUS_OK, STATUS_NONE}
    with csv_path.open("r", encoding="utf-8-sig", newline="") as handle:
        return {
            row["domain"]
            for row in csv.DictReader(handle)
            if row.get("domain") and row.get("status") in finished
        }


def parse_approx(text: str | None) -> int | None:
    if not text:
        return None
    cleaned = text.replace("\u00a0", " ").replace("\u202f", " ")
    match = re.search(r"(\d[\d\s.,]*)", cleaned)
    if not match:
        return None
    digits = re.sub(r"[^\d.]", "", match.group(1))
    if "." in digits:
        head, _, tail = digits.partition(".")
        digits = head if len(tail) != 3 else head + tail
    try:
        return int(digits) if digits else None
    except ValueError:
        return None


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


def classify(payload: dict[str, Any]) -> tuple[str, str]:
    if payload.get("consent"):
        return STATUS_CONSENT, "Google 同意页拦截，需在浏览器中处理一次"
    if payload.get("forbidden"):
        return STATUS_FORBIDDEN, "Google 返回 403，当前出口或会话被临时封禁，等待冷却后再试"
    if payload.get("blocked"):
        return STATUS_CAPTCHA, "触发验证码或流量异常页"
    if payload.get("stats") is None and payload.get("noResults"):
        return STATUS_NONE, "Google 未返回任何结果"
    if payload.get("stats") is None:
        return STATUS_ERROR, "未找到结果统计区域，页面结构可能变化"
    if parse_approx(payload.get("stats")) == 0:
        return STATUS_NONE, "结果统计为 0"
    return STATUS_OK, ""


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
             elapsed: float, limit_urls: int, with_urls: bool) -> dict[str, Any]:
    stats = (payload or {}).get("stats")
    urls = (payload or {}).get("urls") or []
    row = {
        "domain": domain,
        "status": status,
        "indexed_text": (stats or "").strip(),
        "indexed_approx": parse_approx(stats) if stats else "",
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


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="check_google_index.py",
        description="批量核对域名在 Google 的收录情况（site: 查询），结果写入 CSV。",
        epilog=(
            "示例:\n"
            "  python check_google_index.py -i domains.txt -o index.csv\n"
            "  python check_google_index.py -i domains.txt -o index.csv --resume --min-delay 5\n"
            "  python check_google_index.py -d example.com -o index.csv --pages 3\n"
            "  python check_google_index.py -i domains.txt -o index.csv --limit 5 --dry-run\n"
            "\n"
            "退出码: 0 正常完成；1 参数或依赖错误；2 被验证码/403/canary 拦下，已保留进度。"
        ),
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument("-i", "--input", action="append", default=[], metavar="FILE",
                        help="域名清单文件，一行一个（可重复；# 开头为注释）")
    parser.add_argument("-d", "--domain", action="append", default=[], metavar="DOMAIN",
                        help="直接指定域名（可重复），与 --input 合并")
    parser.add_argument("-o", "--output", default="google-index.csv", metavar="CSV",
                        help="输出 CSV 路径（默认 google-index.csv，追加写入）")
    parser.add_argument("--resume", action="store_true",
                        help="跳过 CSV 中已存在的域名，用于中断后续跑")
    parser.add_argument("--limit", type=int, default=0, metavar="N",
                        help="本次最多查询 N 个域名（默认 0 = 不限）")
    parser.add_argument("--pages", type=int, default=1, metavar="N",
                        help="每个域名最多抓取 N 页结果（默认 1）")
    parser.add_argument("--max-urls", type=int, default=30, metavar="N",
                        help="每个域名最多记录 N 条 URL（仅在 --with-urls 时生效，默认 30）")
    parser.add_argument("--with-urls", action="store_true",
                        help="在 CSV 里额外写入 sample_urls 列（默认不写，列更少、文件更小）")
    parser.add_argument("--min-delay", type=float, default=4.0, metavar="SEC",
                        help="两次查询之间的最小间隔秒数（默认 4）")
    parser.add_argument("--max-delay", type=float, default=9.0, metavar="SEC",
                        help="两次查询之间的最大间隔秒数（默认 9）")
    parser.add_argument("--timeout-ms", type=int, default=45000, metavar="MS",
                        help="单次浏览器脚本超时毫秒（默认 45000）")
    parser.add_argument("--browse", default="", metavar="PATH",
                        help="browse CLI 路径（默认从 PATH 查找）")
    parser.add_argument("--browser", default="", metavar="ID",
                        help="在指定浏览器里跑（browse status 里的 id，如 edge-this-computer-2）")
    parser.add_argument("--canary", default="wikipedia.org", metavar="DOMAIN",
                        help="开跑前用该域名探测会话是否可用（默认 wikipedia.org）")
    parser.add_argument("--no-canary", action="store_true",
                        help="跳过 canary 检查（被软封时可能把 0 结果误写成收录量）")
    parser.add_argument("--retries", type=int, default=1, metavar="N",
                        help="失败或 0 结果时在同一轮内重试 N 次（默认 1）")
    parser.add_argument("--no-confirm-empty", action="store_true",
                        help="0 结果不重试，直接记 no_results")
    parser.add_argument("--retry-empty", action="store_true",
                        help="续跑时把 no_results 也当待查，重新确认（怀疑软封时用）")
    parser.add_argument("--dry-run", action="store_true",
                        help="只列出待查询域名，不启动浏览器")
    parser.add_argument("--no-delay", action="store_true",
                        help="跳过查询间隔（仅调试用，容易触发验证码）")
    parser.add_argument("--no-auto-solve", action="store_true",
                        help="不自动点 reCAPTCHA 勾选框；默认会先尝试一次，失败再停下")
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    args = build_parser().parse_args(argv)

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

    min_delay = max(0.0, min(args.min_delay, args.max_delay))
    max_delay = max(min_delay, args.max_delay)
    subprocess_timeout = max(60, args.timeout_ms // 1000 + 30)

    log(f"开始查询 {len(pending)} 个域名 → {output}（每域最多 {args.pages} 页，间隔 {min_delay:g}-{max_delay:g}s）")
    started = time.time()
    counts = {STATUS_OK: 0, STATUS_NONE: 0, STATUS_ERROR: 0, STATUS_CAPTCHA: 0, STATUS_CONSENT: 0, STATUS_FORBIDDEN: 0}
    temp_dir = Path(tempfile.mkdtemp(prefix="gindex-"))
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
            JS_TEMPLATE.replace("__DOMAIN__", json.dumps(domain))
            .replace("__PAGES__", str(max(1, args.pages)))
            .replace("__MAX_URLS__", str(max(1, args.max_urls)))
            .replace("__NAV_TIMEOUT__", str(args.timeout_ms))
            .replace("__AUTO_SOLVE__", "false" if args.no_auto_solve else "true")
            .replace("__CLOSE_TAB__", "false" if fixed_tab else "true"),
            encoding="utf-8",
        )
        tick = time.time()
        try:
            data = run_browse(browse, script, args.timeout_ms, subprocess_timeout, fixed_tab)
            state, detail = classify(data)
        except (RuntimeError, subprocess.TimeoutExpired, OSError) as exc:
            data, state, detail = None, STATUS_ERROR, str(exc)[:200]
        return data, state, detail, time.time() - tick

    try:
        if not args.no_canary:
            log(f"canary：先确认会话可用（site:{args.canary}）")
            data, state, detail, _ = query(args.canary, 0)
            canary_approx = parse_approx((data or {}).get("stats"))
            if state != STATUS_OK or canary_approx == 0:
                log(f"canary 未通过：{state} {(data or {}).get('stats') or detail}")
                log("会话可能被软封（返回 0 结果）或直接封禁；换浏览器或等冷却，加 --no-canary 可跳过本检查")
                return 2
            log(f"canary 通过（{canary_approx} 条）")

        for index, domain in enumerate(pending, start=1):
            attempts = max(1, args.retries + 1)
            payload: dict[str, Any] | None = None
            status, note, elapsed = STATUS_ERROR, "", 0.0
            for attempt in range(attempts):
                payload, status, note, elapsed = query(domain, index * 10 + attempt)
                retryable = status == STATUS_ERROR or (
                    status == STATUS_NONE and not args.no_confirm_empty
                )
                if not retryable or attempt == attempts - 1:
                    break
                log(f"  {domain} 首次结果 {status}，{2 + attempt * 2}s 后重试")
                time.sleep(2 + attempt * 2)
            row = make_row(domain, payload, status, note, elapsed, args.max_urls, args.with_urls)
            write_row(output, row, fields)
            counts[status] = counts.get(status, 0) + 1
            attempt_note = "" if attempt == 0 else f" [重试 {attempt} 次]"
            log(f"{index}/{len(pending)} {domain} → {status}"
                f" {row['indexed_text'] or '-'} ({elapsed:.1f}s){attempt_note}")

            if status in (STATUS_CAPTCHA, STATUS_CONSENT, STATUS_FORBIDDEN):
                tab_hint = ""
                if payload and payload.get("_tab"):
                    tab_hint = f"（验证页保留在标签页 {payload['_tab']}）"
                log(f"已停止{tab_hint}：浏览器里处理验证/同意，或等冷却后再加 --resume 续跑")
                exit_code = 2
                break
            if index < len(pending) and not args.no_delay and max_delay > 0:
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
    log("完成："
        f"indexed={counts.get(STATUS_OK, 0)} "
        f"no_results={counts.get(STATUS_NONE, 0)} "
        f"error={counts.get(STATUS_ERROR, 0)} "
        f"captcha={counts.get(STATUS_CAPTCHA, 0)} "
        f"consent={counts.get(STATUS_CONSENT, 0)} "
        f"forbidden={counts.get(STATUS_FORBIDDEN, 0)} "
        f"总耗时 {elapsed_total / 60:.1f} 分钟 → {output}")
    return exit_code


if __name__ == "__main__":
    raise SystemExit(main())
