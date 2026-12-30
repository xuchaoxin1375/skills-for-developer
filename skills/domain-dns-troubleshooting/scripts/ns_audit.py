# /// script
# requires-python = ">=3.10"
# dependencies = ["dnspython>=2.4"]
# ///
"""并发审计多个域名的公网 NS 委派，并对比期望 NS（如 Cloudflare zone 分配）。

读取 Cloudflare zone 目录缓存库、期望 NS 表、部署主表或域名清单，并发查询
1.1.1.1 与 8.8.8.8 的 NS 记录，按 ok、openprovider_default_ns、ns_mismatch、
dns_cache_lag、nxdomain、no_answer、servfail、timeout、error 分类；可选查询
RDAP 补充 last changed 等时间，便于识别批量内部转移；--rdap 时若递归 DNS 仍为
旧 NS 而 RDAP nameservers 已匹配期望 NS，则改标为 dns_cache_lag（传播中）。
"""

from __future__ import annotations

import argparse
import csv
import json
import re
import sqlite3
import sys
import time
import urllib.error
import urllib.request
from collections import Counter
from collections.abc import Sequence
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Any

try:
    import dns.exception
    import dns.resolver
except ModuleNotFoundError as exc:  # pragma: no cover - 依赖缺失的明确提示
    sys.stderr.write(
        "缺少依赖 dnspython：请用 `uv run <script>` 运行，或先安装 dnspython。\n"
    )
    raise SystemExit(2) from exc

DEFAULT_RESOLVERS = ("1.1.1.1", "8.8.8.8")
RDAP_URL = "https://rdap.org/domain/{domain}"
USER_AGENT = "ns-audit/1.0"
DOMAIN_RE = re.compile(r"^[a-z0-9][a-z0-9._-]*\.[a-z0-9.-]+$")
OP_NS_RE = re.compile(r"^ns\d+\.openprovider\.(nl|be|eu)$")
DEFAULT_WORKERS = 40
DEFAULT_TIMEOUT = 4.0
OUTPUT_COLUMNS = [
    "domain",
    "category",
    "public_ns",
    "dns_server",
    "expected_ns",
    "expected_source",
    "expected_conflict",
    "sources",
    "zone_status",
    "zone_account",
    "rdap_last_changed",
    "rdap_registered",
    "rdap_nameservers",
    "rdap_error",
    "detail",
]


@dataclass
class Candidate:
    """一个待审计域名及其来源、期望 NS 元数据。"""

    domain: str
    expected_ns: list[str] = field(default_factory=list)
    expected_source: str = ""
    expected_conflict: bool = False
    zone_status: str = ""
    zone_account: str = ""
    sources: set[str] = field(default_factory=set)


def log(message: str) -> None:
    """向 stderr 输出带时间戳的进度与错误，不污染 CSV 输出。"""
    stamp = datetime.now().strftime("%H:%M:%S")
    print(f"[{stamp}] {message}", file=sys.stderr, flush=True)


def normalize_host(value: str) -> str:
    """域名或 NS 主机名统一为小写并去掉末尾点。"""
    return value.strip().rstrip(".").lower()


def clean_domain(value: str) -> str:
    """规范化域名；明显不是域名时返回空字符串。"""
    domain = normalize_host(value)
    if not domain or not DOMAIN_RE.match(domain):
        return ""
    return domain


def split_ns_text(value: str) -> list[str]:
    """拆分以分号、逗号或空白分隔的 NS 列表。"""
    hosts: list[str] = []
    for part in re.split(r"[;,\s]+", value.strip()):
        host = normalize_host(part)
        if host and DOMAIN_RE.match(host):
            hosts.append(host)
    return hosts


def ensure_candidate(candidates: dict[str, Candidate], domain: str) -> Candidate:
    """按需创建候选域名记录，保持插入顺序。"""
    candidate = candidates.get(domain)
    if candidate is None:
        candidate = Candidate(domain=domain)
        candidates[domain] = candidate
    return candidate


def merge_expected(candidate: Candidate, nameservers: Sequence[str], source: str) -> bool:
    """合并期望 NS；优先保留先写入的来源，返回是否与已有期望冲突。"""
    cleaned = sorted({normalize_host(item) for item in nameservers if item.strip()})
    if not cleaned:
        return False
    if not candidate.expected_ns:
        candidate.expected_ns = cleaned
        candidate.expected_source = source
        return False
    if set(cleaned) != set(candidate.expected_ns):
        candidate.expected_conflict = True
        return True
    return False


def load_zones_db(path: Path) -> tuple[dict[str, dict[str, Any]], set[str]]:
    """从 SQLite 的 Cloudflare zone 目录缓存与拨测站点表读取域名与期望 NS。"""
    if not path.is_file():
        raise ValueError(f"zones-db 不存在或不是文件: {path}")
    uri = path.resolve().as_uri() + "?mode=ro"
    connection = sqlite3.connect(uri, uri=True)
    try:
        tables = {
            row[0]
            for row in connection.execute(
                "select name from sqlite_master where type='table'"
            )
        }
        if "zone_directory_accounts" not in tables:
            raise ValueError("zones-db 缺少 zone_directory_accounts 表")
        zones: dict[str, dict[str, Any]] = {}

        def walk(node: Any) -> None:
            if isinstance(node, dict):
                name = node.get("name")
                if (
                    isinstance(name, str)
                    and ("name_servers" in node or "status" in node)
                ):
                    domain = clean_domain(name)
                    if domain:
                        nameservers: list[str] = []
                        raw_ns = node.get("name_servers")
                        if isinstance(raw_ns, list):
                            for item in raw_ns:
                                host = ""
                                if isinstance(item, str):
                                    host = item
                                elif isinstance(item, dict):
                                    raw_host = item.get("host") or item.get("name")
                                    if isinstance(raw_host, str):
                                        host = raw_host
                                host = normalize_host(host)
                                if host:
                                    nameservers.append(host)
                        zones[domain] = {
                            "nameservers": sorted(set(nameservers)),
                            "status": str(node.get("status") or ""),
                            "account": "",
                        }
                else:
                    for value in node.values():
                        walk(value)
            elif isinstance(node, list):
                for item in node:
                    walk(item)

        for account, zones_json in connection.execute(
            "select account, zones_json from zone_directory_accounts"
        ):
            try:
                payload = json.loads(zones_json or "[]")
            except (TypeError, json.JSONDecodeError):
                continue
            before = set(zones)
            walk(payload)
            for domain in set(zones) - before:
                zones[domain]["account"] = str(account or "")

        probe_hosts: set[str] = set()
        if "site_probe_sites" in tables:
            columns = [
                row[1]
                for row in connection.execute("pragma table_info(site_probe_sites)")
            ]
            if "host" in columns:
                for (host,) in connection.execute("select host from site_probe_sites"):
                    domain = clean_domain(str(host or ""))
                    if domain:
                        probe_hosts.add(domain)
        return zones, probe_hosts
    finally:
        connection.close()


def load_expected_csv(path: Path) -> dict[str, list[str]]:
    """读取期望 NS 表：至少包含 domain 列，以及 nameserver1/2 或 nameservers 列。"""
    if not path.is_file():
        raise ValueError(f"expected-csv 不存在或不是文件: {path}")
    records: dict[str, list[str]] = {}
    with path.open("r", encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        if not reader.fieldnames:
            raise ValueError("expected-csv 缺少表头")
        header = {
            str(name).strip().lower(): name
            for name in reader.fieldnames
            if name is not None
        }
        domain_key = next(
            (header[key] for key in ("domain", "域名") if key in header), None
        )
        if domain_key is None:
            raise ValueError("expected-csv 缺少 domain 列")
        ns_keys = [
            header[key]
            for key in (
                "nameservers",
                "expected_ns",
                "nameserver1",
                "nameserver2",
                "ns1",
                "ns2",
            )
            if key in header
        ]
        for row in reader:
            domain = clean_domain(str(row.get(domain_key) or ""))
            if not domain:
                continue
            nameservers: list[str] = []
            for key in ns_keys:
                nameservers.extend(split_ns_text(str(row.get(key) or "")))
            records[domain] = sorted(set(nameservers))
    return records


def load_table_conf(path: Path) -> list[str]:
    """读取制表符分隔的部署主表，返回第一列中的域名。"""
    if not path.is_file():
        raise ValueError(f"table-conf 不存在或不是文件: {path}")
    domains: list[str] = []
    for line in path.read_text(encoding="utf-8").splitlines():
        if not line.strip():
            continue
        first = line.split("\t", 1)[0].strip()
        domain = clean_domain(first)
        if domain:
            domains.append(domain)
    return domains


def load_domains_file(path: Path) -> list[str]:
    """读取域名清单：支持纯文本每行一个域名，或带 domain/域名 列的 CSV。"""
    if not path.is_file():
        raise ValueError(f"domains-file 不存在或不是文件: {path}")
    text = path.read_text(encoding="utf-8-sig")
    lines = [
        line
        for line in text.splitlines()
        if line.strip() and not line.lstrip().startswith("#")
    ]
    if not lines:
        return []
    first = lines[0]
    delimiter = "\t" if "\t" in first else ("," if "," in first else "")
    values: list[str] = []
    if delimiter:
        rows = list(csv.reader(lines, delimiter=delimiter))
        if not rows:
            return []
        header = [cell.strip().lower() for cell in rows[0]]
        index = -1
        for name in ("domain", "域名"):
            if name in header:
                index = header.index(name)
                break
        if index >= 0:
            values = [row[index] for row in rows[1:] if len(row) > index]
        else:
            for row in rows:
                for cell in row:
                    if clean_domain(cell):
                        values.append(cell)
                        break
    else:
        values = [line.strip().split()[0] for line in lines]
    domains: list[str] = []
    seen: set[str] = set()
    for value in values:
        domain = clean_domain(value)
        if domain and domain not in seen:
            seen.add(domain)
            domains.append(domain)
    return domains


def query_ns(
    domain: str,
    resolvers: Sequence[str],
    timeout: float,
) -> tuple[str, list[str], str, str]:
    """按顺序查询各解析器的 NS 记录，返回状态、NS 列表、实际解析器与错误详情。"""
    last_status = "error"
    last_detail = ""
    for server in resolvers:
        resolver = dns.resolver.Resolver(configure=False)
        resolver.nameservers = [server]
        resolver.timeout = timeout
        resolver.lifetime = timeout * 2
        try:
            answer = resolver.resolve(domain, "NS", raise_on_no_answer=False)
            values = sorted(
                {
                    normalize_host(str(item))
                    for item in answer
                    if str(item).strip()
                }
            )
            if values:
                return "ok", values, server, ""
            return "no_answer", [], server, ""
        except dns.resolver.NXDOMAIN:
            return "nxdomain", [], server, ""
        except dns.resolver.NoNameservers as exc:
            last_status = "servfail" if "SERVFAIL" in str(exc).upper() else "error"
            last_detail = "NoNameservers"
        except dns.exception.Timeout:
            last_status = "timeout"
            last_detail = "timeout"
        except dns.exception.DNSException as exc:  # 单域名异常不中断整体扫描
            last_status = "error"
            last_detail = type(exc).__name__
    return last_status, [], "", last_detail


def is_openprovider_default(nameservers: Sequence[str]) -> bool:
    """判断公网 NS 集合是否全部为 OpenProvider 默认 NS。"""
    return bool(nameservers) and all(OP_NS_RE.match(host) for host in nameservers)


def classify(
    status: str,
    public_ns: Sequence[str],
    expected_ns: Sequence[str],
) -> str:
    """把 DNS 查询状态与期望 NS 映射为分类。"""
    if status != "ok":
        return status
    if is_openprovider_default(public_ns):
        return "openprovider_default_ns"
    if expected_ns and set(public_ns) != set(expected_ns):
        return "ns_mismatch"
    return "ok"


def refine_with_rdap(
    category: str,
    expected_ns: Sequence[str],
    rdap_nameservers: Sequence[str],
) -> str:
    """RDAP 已匹配期望 NS 时，把递归 DNS 未更新的旧 NS 结果归为传播延迟。"""
    if category not in ("openprovider_default_ns", "ns_mismatch"):
        return category
    if not expected_ns or not rdap_nameservers:
        return category
    if set(rdap_nameservers) == set(expected_ns):
        return "dns_cache_lag"
    return category


def rdap_url(domain: str) -> str:
    """优先直连 .com/.net 注册局 RDAP，其余 TLD 走 rdap.org 引导。"""
    if domain.endswith(".com"):
        return f"https://rdap.verisign.com/com/v1/domain/{domain}"
    if domain.endswith(".net"):
        return f"https://rdap.verisign.com/net/v1/domain/{domain}"
    return RDAP_URL.format(domain=domain)


def fetch_rdap(domain: str, timeout: float) -> tuple[dict[str, str], str]:
    """查询注册局 RDAP，提取关键事件与 nameserver；429/超时重试一次。"""
    url = rdap_url(domain)
    last_error = ""
    payload: Any = None
    for attempt in range(2):
        request = urllib.request.Request(
            url,
            headers={"Accept": "application/rdap+json", "User-Agent": USER_AGENT},
        )
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                raw = response.read(1024 * 1024)
            payload = json.loads(raw.decode("utf-8"))
            last_error = ""
            break
        except urllib.error.HTTPError as exc:
            last_error = f"HTTPError: HTTP {exc.code}"
            if exc.code != 429 and exc.code < 500:
                break
            if attempt == 0:
                time.sleep(1.5)
        except (
            urllib.error.URLError,
            TimeoutError,
            OSError,
            UnicodeDecodeError,
            json.JSONDecodeError,
            ValueError,
        ) as exc:  # 单域名 RDAP 失败只记录错误类型
            last_error = f"{type(exc).__name__}: {str(exc)[:100]}"
            if attempt == 0:
                time.sleep(1.5)
    if last_error or not isinstance(payload, dict):
        return {}, last_error or "响应格式异常"
    events: dict[str, str] = {}
    for event in payload.get("events") or []:
        if not isinstance(event, dict):
            continue
        action = str(event.get("eventAction") or "").strip().lower()
        date = str(event.get("eventDate") or "")
        if action in ("last changed", "registration", "expiration"):
            events[action] = date
    nameservers: list[str] = []
    for item in payload.get("nameservers") or []:
        if not isinstance(item, dict):
            continue
        raw_name = item.get("ldhName") or item.get("unicodeName")
        if isinstance(raw_name, str):
            host = normalize_host(raw_name)
            if host:
                nameservers.append(host)
    return {
        "last_changed": events.get("last changed", ""),
        "registered": events.get("registration", ""),
        "nameservers": ";".join(sorted(set(nameservers))),
    }, ""


def positive_int(text: str) -> int:
    """argparse 校验：正整数。"""
    try:
        value = int(text)
    except ValueError as exc:
        raise argparse.ArgumentTypeError("需要正整数") from exc
    if value < 1:
        raise argparse.ArgumentTypeError("需要大于 0 的整数")
    return value


def positive_float(text: str) -> float:
    """argparse 校验：正数超时秒数。"""
    try:
        value = float(text)
    except ValueError as exc:
        raise argparse.ArgumentTypeError("需要正数") from exc
    if value <= 0:
        raise argparse.ArgumentTypeError("需要大于 0 的数值")
    return value


def parse_args(argv: Sequence[str] | None = None) -> argparse.Namespace:
    """解析命令行参数并保留可照抄示例。"""
    parser = argparse.ArgumentParser(
        description=(
            "并发审计多个域名的公网 NS，对比期望 NS，分类并可选补充 RDAP 最近变更。"
        ),
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog=(
            "示例:\n"
            "  uv run ns_audit.py --zones-db /path/to/zones.sqlite"
            " --expected-csv /path/to/nameservers.csv --rdap"
            " --output /path/to/ns-audit.csv\n"
            "  python -X utf8 ns_audit.py --domains-file /path/to/domains.csv"
            " --output /path/to/ns-audit.csv --force\n"
            "\n退出码: 0 完成；1 运行失败；2 参数或输入错误。\n"
            "输出: 指定 --output 时写 UTF-8-SIG CSV（已存在需 --force），"
            "否则 CSV 写到 stdout；进度与汇总始终写 stderr。"
        ),
    )
    parser.add_argument(
        "--zones-db",
        default="",
        help=(
            "SQLite 文件，读取 zone_directory_accounts 的 zone 名称/name_servers/"
            "status，以及可选 site_probe_sites.host"
        ),
    )
    parser.add_argument(
        "--expected-csv",
        default="",
        help="期望 NS 表 CSV，需含 domain 列及 nameserver1/2、nameservers 或 expected_ns 列",
    )
    parser.add_argument(
        "--domains-file",
        default="",
        help="域名清单：纯文本每行一个域名，或带 domain/域名 列的 CSV",
    )
    parser.add_argument(
        "--table-conf",
        default="",
        help="制表符分隔的部署主表，取第一列域名",
    )
    parser.add_argument(
        "--output",
        default="",
        help="结果 CSV 路径；省略时输出到 stdout",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="允许覆盖已存在的 --output 文件",
    )
    parser.add_argument(
        "--workers",
        type=positive_int,
        default=DEFAULT_WORKERS,
        help=f"DNS 并发数（默认 {DEFAULT_WORKERS}）",
    )
    parser.add_argument(
        "--timeout",
        type=positive_float,
        default=DEFAULT_TIMEOUT,
        help=f"单次 DNS 查询超时秒数（默认 {DEFAULT_TIMEOUT:g}）",
    )
    parser.add_argument(
        "--rdap",
        action="store_true",
        help="对非 ok 域名查询 RDAP（rdap.org）补充 last changed 与注册时间",
    )
    return parser.parse_args(argv)


def write_rows(
    path: Path | None,
    rows: list[dict[str, str]],
) -> None:
    """把结果行写入 CSV；未指定路径时写 stdout。"""
    if path is None:
        writer = csv.DictWriter(
            sys.stdout, fieldnames=OUTPUT_COLUMNS, lineterminator="\n"
        )
        writer.writeheader()
        writer.writerows(rows)
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=OUTPUT_COLUMNS)
        writer.writeheader()
        writer.writerows(rows)


def main(argv: Sequence[str] | None = None) -> int:
    """入口函数：读取输入、并发审计、可选 RDAP，输出 CSV 与汇总。"""
    args = parse_args(argv)
    candidates: dict[str, Candidate] = {}
    try:
        if args.zones_db:
            zones, probes = load_zones_db(Path(args.zones_db))
            for domain, zone in zones.items():
                candidate = ensure_candidate(candidates, domain)
                candidate.sources.add("zones")
                candidate.zone_status = zone["status"]
                candidate.zone_account = zone["account"]
                merge_expected(candidate, zone["nameservers"], "zones")
            for domain in probes:
                candidate = ensure_candidate(candidates, domain)
                candidate.sources.add("probes")
        if args.expected_csv:
            expected = load_expected_csv(Path(args.expected_csv))
            for domain, nameservers in expected.items():
                candidate = ensure_candidate(candidates, domain)
                candidate.sources.add("expected_csv")
                merge_expected(candidate, nameservers, "expected_csv")
        if args.table_conf:
            for domain in load_table_conf(Path(args.table_conf)):
                ensure_candidate(candidates, domain).sources.add("table_conf")
        if args.domains_file:
            for domain in load_domains_file(Path(args.domains_file)):
                ensure_candidate(candidates, domain).sources.add("domains_file")
    except (OSError, ValueError, sqlite3.Error) as exc:
        log(f"读取输入失败: {exc}")
        return 2

    if not candidates:
        log("没有可审计的域名：请至少提供 --zones-db、--expected-csv、--domains-file 或 --table-conf 之一")
        return 2

    output_path = Path(args.output) if args.output else None
    if output_path is not None and output_path.exists() and not args.force:
        log(f"输出文件已存在: {output_path}（追加 --force 覆盖）")
        return 2

    items = list(candidates.values())
    expected_conflicts = sum(1 for item in items if item.expected_conflict)
    if expected_conflicts:
        log(f"期望 NS 来源冲突: {expected_conflicts} 个（保留先写入来源）")
    log(
        f"开始 NS 审计：域名={len(items)}，并发={args.workers}，"
        f"解析器={'/'.join(DEFAULT_RESOLVERS)}，超时={args.timeout:g}s"
    )
    started = time.monotonic()
    results: dict[str, tuple[str, list[str], str, str]] = {}
    with ThreadPoolExecutor(max_workers=args.workers) as pool:
        futures = {
            pool.submit(
                query_ns, candidate.domain, DEFAULT_RESOLVERS, args.timeout
            ): candidate.domain
            for candidate in items
        }
        for done, future in enumerate(as_completed(futures), start=1):
            domain = futures[future]
            results[domain] = future.result()
            if done % 400 == 0 or done == len(items):
                elapsed = time.monotonic() - started
                log(f"DNS 查询 {done}/{len(items)}（{elapsed:.1f}s）")

    timeouts = [
        domain
        for domain, (status, _, _, _) in results.items()
        if status == "timeout"
    ]
    if timeouts:
        log(f"复测超时域名 {len(timeouts)} 个…")
        time.sleep(1.0)
        retry_resolvers = tuple(reversed(DEFAULT_RESOLVERS))
        with ThreadPoolExecutor(
            max_workers=min(args.workers, max(1, len(timeouts)))
        ) as pool:
            futures = {
                pool.submit(
                    query_ns, domain, retry_resolvers, args.timeout
                ): domain
                for domain in timeouts
            }
            for future in as_completed(futures):
                domain = futures[future]
                results[domain] = future.result()

    rows: list[dict[str, str]] = []
    for candidate in items:
        status, public_ns, server, detail = results[candidate.domain]
        category = classify(status, public_ns, candidate.expected_ns)
        rows.append(
            {
                "domain": candidate.domain,
                "category": category,
                "public_ns": ";".join(public_ns),
                "dns_server": server,
                "expected_ns": ";".join(candidate.expected_ns),
                "expected_source": candidate.expected_source,
                "expected_conflict": "yes" if candidate.expected_conflict else "",
                "sources": ";".join(sorted(candidate.sources)),
                "zone_status": candidate.zone_status,
                "zone_account": candidate.zone_account,
                "rdap_last_changed": "",
                "rdap_registered": "",
                "rdap_nameservers": "",
                "rdap_error": "",
                "detail": detail,
            }
        )

    if args.rdap:
        problem_rows = [row for row in rows if row["category"] != "ok"]
        log(f"查询 RDAP：非 ok 域名={len(problem_rows)}")
        if problem_rows:
            rdap_workers = min(6, len(problem_rows))
            with ThreadPoolExecutor(max_workers=rdap_workers) as pool:
                futures = {
                    pool.submit(
                        fetch_rdap, row["domain"], max(10.0, args.timeout * 3)
                    ): row
                    for row in problem_rows
                }
                for future in as_completed(futures):
                    row = futures[future]
                    info, error = future.result()
                    row["rdap_last_changed"] = info.get("last_changed", "")
                    row["rdap_registered"] = info.get("registered", "")
                    row["rdap_nameservers"] = info.get("nameservers", "")
                    row["rdap_error"] = error
                    rdap_ns = split_ns_text(row["rdap_nameservers"])
                    row["category"] = refine_with_rdap(
                        row["category"],
                        split_ns_text(row["expected_ns"]),
                        rdap_ns,
                    )

    counts = Counter(row["category"] for row in rows)
    summary = "，".join(f"{key}={counts[key]}" for key in sorted(counts))
    log(f"汇总：{summary}；总耗时 {time.monotonic() - started:.1f}s")
    try:
        write_rows(output_path, rows)
    except OSError as exc:
        log(f"写入输出失败: {exc}")
        return 1
    if output_path is not None:
        log(f"结果 CSV：{output_path}（{len(rows)} 行）")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
