"""check_domains.py - 批量查询域名可用性（RDAP，零第三方依赖）。

用法:
    python check_domains.py domains.txt
    python check_domains.py domains.txt -o result.csv --concurrency 8
    python check_domains.py domains.txt -o result.json --proxy http://127.0.0.1:PORT
    python check_domains.py - -o result.csv < domains.txt

判定:
    RDAP 404 -> 可注册；RDAP 200 -> 已注册；其他响应/超时 -> 未知。
"""

from __future__ import annotations

import argparse
import csv
import json
import logging
import re
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

LOGGER = logging.getLogger("check_domains")

BOOTSTRAP_URL = "https://data.iana.org/rdap/dns.json"
USER_AGENT = "domain-availability-check/1.0"
MAX_WORKERS = 32
MAX_BODY_BYTES = 2_000_000
LABEL_RE = re.compile(r"^(?!-)[a-z0-9-]{1,63}(?<!-)$")
RESULT_FIELDS = (
    "domain",
    "status",
    "http_status",
    "detail",
    "registrar",
    "checked_at",
    "error",
)


def utc_now_iso() -> str:
    """返回 UTC ISO 时间；保留 timezone.utc 以兼容 Python 3.10。"""
    return datetime.now(timezone.utc).isoformat(timespec="seconds")  # noqa: UP017


class UserError(Exception):
    """输入或参数不合法，需要用户修正后重跑。"""


@dataclass
class Result:
    domain: str
    status: str = "unknown"
    http_status: int | None = None
    detail: str = ""
    registrar: str = ""
    checked_at: str = ""
    error: str = ""


class Http:
    """按线程复用 opener，避免代理连接在并发下互相干扰。"""

    def __init__(self, proxy: str | None) -> None:
        self._proxy = proxy
        self._local = threading.local()

    def opener(self) -> urllib.request.OpenerDirector:
        opener = getattr(self._local, "opener", None)
        if opener is None:
            handlers: list[urllib.request.BaseHandler] = []
            if self._proxy:
                handlers.append(
                    urllib.request.ProxyHandler(
                        {"http": self._proxy, "https": self._proxy}
                    )
                )
            opener = urllib.request.build_opener(*handlers)
            self._local.opener = opener
        return opener


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        prog="check_domains.py",
        description="批量查询域名可用性（RDAP），输出 CSV 或 JSON。",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog=(
            "示例:\n"
            "  python check_domains.py domains.txt\n"
            "  python check_domains.py domains.txt -o result.csv --concurrency 8\n"
            "  python check_domains.py domains.txt -o result.json --proxy http://127.0.0.1:PORT\n"
            "  python check_domains.py - -o result.csv < domains.txt\n"
            "\n"
            "输出字段: domain, status, http_status, detail, registrar, checked_at, error\n"
            "退出码: 0 完成（未知项也写入结果），1 运行失败，2 输入/参数错误。"
        ),
    )
    parser.add_argument("input", help="域名列表文件，每行一个；用 - 从 stdin 读取")
    parser.add_argument(
        "-o",
        "--output",
        type=Path,
        default=Path("domains_checked.csv"),
        help="输出文件，默认 domains_checked.csv；扩展名 .csv/.json 决定格式",
    )
    parser.add_argument(
        "--concurrency",
        type=int,
        default=8,
        help=f"并发数，默认 8，范围 1–{MAX_WORKERS}",
    )
    parser.add_argument(
        "--timeout", type=float, default=10.0, help="单请求超时秒数，默认 10"
    )
    parser.add_argument("--retries", type=int, default=2, help="失败重试次数，默认 2")
    parser.add_argument(
        "--proxy",
        default=None,
        help="HTTP(S) 代理，例如 http://127.0.0.1:PORT；默认直连",
    )
    parser.add_argument(
        "--bootstrap-cache",
        type=Path,
        default=None,
        help="IANA RDAP 引导表缓存文件；不传则每次重新获取",
    )
    parser.add_argument(
        "--limit", type=int, default=None, help="只查前 N 个域名，便于试跑"
    )
    parser.add_argument("-v", "--verbose", action="store_true", help="输出调试日志")
    return parser.parse_args(argv)


def normalize_domain(value: str) -> str:
    """把 URL/大小写/尾部点归一化为 ASCII 域名。"""
    raw = value.strip().lower().rstrip(".")
    if not raw:
        raise ValueError("空域名")
    if "://" in raw:
        raw = urllib.parse.urlsplit(raw).hostname or ""
    raw = raw.split("/", 1)[0].split("@", 1)[0]
    try:
        ascii_domain = raw.encode("idna").decode("ascii")
    except UnicodeError as exc:
        raise ValueError(f"无法转换为 punycode: {raw!r}") from exc
    labels = ascii_domain.split(".")
    if len(labels) < 2 or any(not LABEL_RE.match(label) for label in labels):
        raise ValueError(f"不是合法域名: {value!r}")
    return ascii_domain


def read_domains(source: str) -> list[str]:
    if source == "-":
        lines = sys.stdin.read().splitlines()
    else:
        path = Path(source)
        if not path.is_file():
            raise UserError(f"输入文件不存在: {path}")
        lines = path.read_text(encoding="utf-8-sig").splitlines()

    domains: list[str] = []
    seen: set[str] = set()
    for line_number, line in enumerate(lines, start=1):
        token = line.strip()
        if not token or token.startswith("#"):
            continue
        try:
            domain = normalize_domain(token)
        except ValueError as exc:
            raise UserError(f"第 {line_number} 行: {exc}") from exc
        if domain not in seen:
            seen.add(domain)
            domains.append(domain)
    if not domains:
        raise UserError("没有可查询的域名")
    return domains


def parse_bootstrap(payload: Any) -> dict[str, str]:
    endpoints: dict[str, str] = {}
    services = payload.get("services") if isinstance(payload, dict) else None
    if not isinstance(services, list):
        raise TypeError("IANA 引导表缺少 services")
    for service in services:
        if not isinstance(service, list) or len(service) < 2:
            continue
        tlds, urls = service[0], service[1]
        if not isinstance(tlds, list) or not isinstance(urls, list) or not urls:
            continue
        base = str(urls[0]).rstrip("/")
        for tld in tlds:
            endpoints[str(tld).lower()] = base
    if not endpoints:
        raise ValueError("IANA 引导表没有可用 TLD")
    return endpoints


def load_bootstrap(
    cache_path: Path | None, timeout: float, proxy: str | None
) -> dict[str, str]:
    if cache_path is not None and cache_path.is_file():
        try:
            payload = json.loads(cache_path.read_text(encoding="utf-8"))
            endpoints = parse_bootstrap(payload)
            LOGGER.info("使用缓存的 IANA 引导表: %s", cache_path)
            return endpoints
        except (OSError, TypeError, ValueError) as exc:
            LOGGER.warning("引导表缓存不可用，重新获取: %s", exc)

    request = urllib.request.Request(
        BOOTSTRAP_URL,
        headers={"Accept": "application/json", "User-Agent": USER_AGENT},
    )
    handlers = (
        [urllib.request.ProxyHandler({"http": proxy, "https": proxy})] if proxy else []
    )
    opener = urllib.request.build_opener(*handlers)
    with opener.open(request, timeout=timeout) as response:
        payload = json.loads(response.read().decode("utf-8"))
    endpoints = parse_bootstrap(payload)
    if cache_path is not None:
        cache_path.parent.mkdir(parents=True, exist_ok=True)
        cache_path.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    LOGGER.info("已获取 IANA 引导表: %d 个 TLD", len(endpoints))
    return endpoints


def _entity_name(entity: dict[str, Any]) -> str:
    vcard = entity.get("vcardArray")
    if not isinstance(vcard, list) or len(vcard) < 2 or not isinstance(vcard[1], list):
        return ""
    for item in vcard[1]:
        if isinstance(item, list) and len(item) >= 4 and item[0] == "fn":
            return str(item[3])
    return ""


def extract_registrar(data: dict[str, Any]) -> str:
    entities = data.get("entities")
    if not isinstance(entities, list):
        return ""
    for entity in entities:
        if not isinstance(entity, dict):
            continue
        roles = entity.get("roles")
        if isinstance(roles, list) and "registrar" in roles:
            name = _entity_name(entity)
            if name:
                return name
    return ""


def _retry_after(exc: urllib.error.HTTPError) -> float:
    value = exc.headers.get("Retry-After") if exc.headers else None
    if not value:
        return 0.0
    try:
        return min(max(float(value), 0.0), 60.0)
    except ValueError:
        return 0.0


def query_domain(
    domain: str,
    base_url: str,
    http: Http,
    timeout: float,
    retries: int,
) -> Result:
    checked_at = utc_now_iso()
    url = f"{base_url.rstrip('/')}/domain/{urllib.parse.quote(domain)}"
    last_error = ""

    for attempt in range(retries + 1):
        request = urllib.request.Request(
            url,
            headers={"Accept": "application/rdap+json", "User-Agent": USER_AGENT},
        )
        try:
            with http.opener().open(request, timeout=timeout) as response:
                raw = response.read(MAX_BODY_BYTES)
                status = response.status
            data = json.loads(raw.decode("utf-8"))
            if not isinstance(data, dict):
                raise TypeError("RDAP 响应不是 JSON 对象")
            statuses = data.get("status")
            detail = ", ".join(map(str, statuses)) if isinstance(statuses, list) else ""
            return Result(
                domain=domain,
                status="registered",
                http_status=status,
                detail=detail,
                registrar=extract_registrar(data),
                checked_at=checked_at,
            )
        except urllib.error.HTTPError as exc:
            status = exc.code
            last_error = f"HTTP {status}"
            if status == 404:
                exc.close()
                return Result(
                    domain=domain,
                    status="available",
                    http_status=status,
                    detail="not found",
                    checked_at=checked_at,
                )
            retry_after = _retry_after(exc)
            exc.close()
            if status != 429 and not 500 <= status < 600:
                return Result(
                    domain=domain,
                    status="unknown",
                    http_status=status,
                    checked_at=checked_at,
                    error=last_error,
                )
            if attempt < retries:
                time.sleep(max(min(2**attempt, 8), retry_after))
                continue
        except (
            urllib.error.URLError,
            TimeoutError,
            json.JSONDecodeError,
            TypeError,
            ValueError,
            OSError,
        ) as exc:
            last_error = f"{type(exc).__name__}: {exc}"
            if attempt < retries:
                time.sleep(min(2**attempt, 8))
                continue

    return Result(
        domain=domain,
        status="unknown",
        checked_at=checked_at,
        error=last_error or "未知错误",
    )


def write_results(path: Path, results: list[Result]) -> None:
    if path.suffix.lower() == ".json":
        path.write_text(
            json.dumps(
                [asdict(result) for result in results], ensure_ascii=False, indent=2
            )
            + "\n",
            encoding="utf-8",
        )
        return

    with path.open("w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=RESULT_FIELDS)
        writer.writeheader()
        for result in results:
            writer.writerow(asdict(result))


def run(args: argparse.Namespace) -> int:
    if not 1 <= args.concurrency <= MAX_WORKERS:
        raise UserError(f"--concurrency 必须在 1–{MAX_WORKERS} 之间")
    if args.timeout <= 0:
        raise UserError("--timeout 必须大于 0")
    if args.retries < 0:
        raise UserError("--retries 不能为负数")
    if args.limit is not None and args.limit < 1:
        raise UserError("--limit 必须大于 0")

    output = args.output
    if output.suffix.lower() not in {".csv", ".json"}:
        raise UserError("输出文件扩展名必须是 .csv 或 .json")

    domains = read_domains(args.input)
    if args.limit is not None:
        domains = domains[: args.limit]

    started = time.perf_counter()
    LOGGER.info(
        "开始查询 %d 个域名（并发 %d，超时 %.1fs，重试 %d）",
        len(domains),
        args.concurrency,
        args.timeout,
        args.retries,
    )
    endpoints = load_bootstrap(args.bootstrap_cache, args.timeout, args.proxy)
    http = Http(args.proxy)

    results: list[Result | None] = [None] * len(domains)
    with ThreadPoolExecutor(max_workers=args.concurrency) as pool:
        future_to_index = {}
        for index, domain in enumerate(domains):
            tld = domain.rsplit(".", 1)[-1]
            base_url = endpoints.get(tld)
            if base_url is None:
                results[index] = Result(
                    domain=domain,
                    status="unknown",
                    checked_at=utc_now_iso(),
                    error=f"该 TLD 没有 RDAP 服务: .{tld}",
                )
                continue
            future = pool.submit(
                query_domain,
                domain,
                base_url,
                http,
                args.timeout,
                args.retries,
            )
            future_to_index[future] = index

        total = len(future_to_index)
        for done, future in enumerate(as_completed(future_to_index), start=1):
            index = future_to_index[future]
            # 单条失败不终止整批，记录后继续。
            try:
                results[index] = future.result()
            except Exception as exc:  # noqa: BLE001
                results[index] = Result(
                    domain=domains[index],
                    status="unknown",
                    checked_at=utc_now_iso(),
                    error=f"{type(exc).__name__}: {exc}",
                )
            if done % max(1, total // 10) == 0 or done == total:
                LOGGER.info("进度 %d/%d", done, total)

    ordered = [result for result in results if result is not None]
    output.parent.mkdir(parents=True, exist_ok=True)
    write_results(output, ordered)

    counts: dict[str, int] = {}
    for result in ordered:
        counts[result.status] = counts.get(result.status, 0) + 1
    elapsed = time.perf_counter() - started
    LOGGER.info(
        "完成: %d 个，%s，用时 %.1fs，输出 %s",
        len(ordered),
        counts,
        elapsed,
        output,
    )
    print(output)
    return 0


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    logging.basicConfig(
        level=logging.DEBUG if args.verbose else logging.INFO,
        format="%(asctime)s [%(levelname)s] %(message)s",
        datefmt="%H:%M:%S",
        stream=sys.stderr,
    )
    try:
        return run(args)
    except UserError as exc:
        LOGGER.error("%s", exc)
        return 2
    except KeyboardInterrupt:
        LOGGER.error("已中断")
        return 130
    except Exception:  # 顶层兜底，保留 traceback
        LOGGER.exception("运行失败")
        return 1


if __name__ == "__main__":
    sys.exit(main())
