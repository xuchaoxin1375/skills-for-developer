"""在所有已配置的 OpenProvider 账号中只读定位目标域名与当前 NS。

读取 OpenProvider 账号 CSV（account,password[,endpoint]），逐个账号登录、
分页拉取域名列表，输出每个目标域名命中的账号、当前账号 NS 与 ns_group；
未在任何已配置账号中的域名标记为 not_in_configured_accounts。
"""

from __future__ import annotations

import argparse
import csv
import json
import sys
import time
import urllib.error
import urllib.request
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

DEFAULT_BASE = "https://api.openprovider.eu/v1"
ALLOWED_HOSTS = {"api.openprovider.eu", "api.sandbox.openprovider.nl"}
USER_AGENT = "openprovider-account-scan/1.0"
PAGE_SIZE = 100
DEFAULT_TIMEOUT = 30.0
OUTPUT_COLUMNS = [
    "domain",
    "found_account",
    "domain_id",
    "registrar_status",
    "account_nameservers",
    "ns_group",
    "note",
]


class InputError(ValueError):
    """输入文件或参数内容不合法。"""


class ScanError(RuntimeError):
    """单个账号的登录、请求或列表完整性失败。"""


@dataclass(frozen=True)
class Account:
    """OpenProvider 账号及其 API base URL。"""

    name: str
    password: str
    base: str


def log(message: str) -> None:
    """向 stderr 输出带时间戳的进度与汇总。"""
    stamp = datetime.now().strftime("%H:%M:%S")
    print(f"[{stamp}] {message}", file=sys.stderr, flush=True)


def normalize_base(endpoint: str) -> str:
    """把配置中的 endpoint 归一化为 https://<allowed-host>/v1。"""
    raw = (endpoint or "").strip()
    if not raw:
        return DEFAULT_BASE
    if "://" not in raw:
        raw = "https://" + raw
    parsed = urlsplit(raw)
    host = (parsed.hostname or "").lower()
    if parsed.scheme != "https" or host not in ALLOWED_HOSTS:
        raise InputError(
            "endpoint 仅支持 https://api.openprovider.eu 或 "
            "https://api.sandbox.openprovider.nl"
        )
    path = parsed.path.rstrip("/").removesuffix("/auth/login")
    if not path.endswith("/v1"):
        path = (path or "") + "/v1"
    return f"https://{parsed.netloc}{path}"


def load_accounts(path: Path) -> list[Account]:
    """读取账号 CSV，跳过空行与重复账号，保持首次出现顺序。"""
    if not path.is_file():
        raise InputError(f"accounts-csv 不存在或不是文件: {path}")
    accounts: list[Account] = []
    seen: set[str] = set()
    with path.open("r", encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        if not reader.fieldnames:
            raise InputError("accounts-csv 缺少表头")
        header = {
            str(name).strip().lower(): name
            for name in reader.fieldnames
            if name is not None
        }
        account_key = header.get("account")
        password_key = header.get("password")
        endpoint_key = header.get("endpoint")
        if account_key is None or password_key is None:
            raise InputError("accounts-csv 需要 account 与 password 列")
        for row in reader:
            name = str(row.get(account_key) or "").strip()
            password = str(row.get(password_key) or "").strip()
            if not name or not password or name in seen:
                continue
            seen.add(name)
            endpoint = str(row.get(endpoint_key) or "") if endpoint_key else ""
            accounts.append(Account(name=name, password=password, base=normalize_base(endpoint)))
    if not accounts:
        raise InputError("accounts-csv 中没有可用账号（account 与 password 均非空）")
    return accounts


def clean_domain(value: str) -> str:
    """规范化域名；空值或明显非法时返回空字符串。"""
    domain = value.strip().rstrip(".").lower()
    if not domain or "." not in domain or any(ch.isspace() for ch in domain):
        return ""
    return domain


def load_domains(path: Path) -> list[str]:
    """读取目标域名：纯文本每行一个，或带 domain/域名 列的 CSV。"""
    if not path.is_file():
        raise InputError(f"domains-file 不存在或不是文件: {path}")
    text = path.read_text(encoding="utf-8-sig")
    lines = [
        line
        for line in text.splitlines()
        if line.strip() and not line.lstrip().startswith("#")
    ]
    if not lines:
        raise InputError("domains-file 为空")
    first = lines[0]
    delimiter = "\t" if "\t" in first else ("," if "," in first else "")
    values: list[str] = []
    if delimiter:
        rows = list(csv.reader(lines, delimiter=delimiter))
        if not rows:
            raise InputError("domains-file 为空")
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
    if not domains:
        raise InputError("domains-file 未解析出有效域名")
    return domains


def request_json(
    method: str,
    url: str,
    *,
    timeout: float,
    payload: dict[str, Any] | None = None,
    token: str = "",
) -> Any:
    """发送 JSON 请求并解包 OpenProvider envelope；错误信息不包含凭据。"""
    headers = {"Accept": "application/json", "User-Agent": USER_AGENT}
    data: bytes | None = None
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        headers["Content-Type"] = "application/json"
    if token:
        headers["Authorization"] = f"Bearer {token}"
    request = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            body = response.read(2 * 1024 * 1024)
    except urllib.error.HTTPError as exc:
        description = ""
        try:
            raw = exc.read(4096)
            parsed = json.loads(raw.decode("utf-8"))
            if isinstance(parsed, dict):
                description = str(
                    parsed.get("desc") or parsed.get("message") or ""
                )[:160]
        except (OSError, UnicodeDecodeError, json.JSONDecodeError):
            description = ""
        message = f"HTTP {exc.code}"
        if description:
            message += f" {description}"
        raise ScanError(message) from exc
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        raise ScanError(f"网络错误: {type(exc).__name__}") from exc
    try:
        parsed = json.loads(body.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise ScanError("响应不是有效 JSON") from exc
    if not isinstance(parsed, dict):
        raise ScanError("响应格式异常")
    code = parsed.get("code")
    if isinstance(code, (int, float)) and int(code) != 0:
        description = str(parsed.get("desc") or "")[:160]
        raise ScanError(f"API code={int(code)} {description}".strip())
    return parsed.get("data") if "data" in parsed else parsed


def login(account: Account, timeout: float) -> str:
    """登录 OpenProvider 账号并返回 token（不写日志、不回显）。"""
    data = request_json(
        "POST",
        f"{account.base}/auth/login",
        timeout=timeout,
        payload={"username": account.name, "password": account.password},
    )
    if not isinstance(data, dict):
        raise ScanError("登录响应格式异常")
    token = data.get("token")
    if not isinstance(token, str) or not token.strip():
        raise ScanError("登录响应缺少 token")
    return token


def list_account_domains(
    account: Account,
    token: str,
    timeout: float,
) -> dict[str, dict[str, str]]:
    """分页拉取账号全部域名，按完整域名建立索引并核对唯一键数量。"""
    domains: dict[str, dict[str, str]] = {}
    offset = 0
    total: int | None = None
    while True:
        data = request_json(
            "GET",
            f"{account.base}/domains?limit={PAGE_SIZE}&offset={offset}",
            timeout=timeout,
            token=token,
        )
        if not isinstance(data, dict):
            raise ScanError("域名列表响应格式异常")
        results = data.get("results")
        if not isinstance(results, list):
            raise ScanError("域名列表响应缺少 results")
        if total is None:
            raw_total = data.get("total")
            if isinstance(raw_total, (int, float)):
                total = int(raw_total)
        if not results:
            break
        for item in results:
            if not isinstance(item, dict):
                continue
            raw_domain = item.get("domain")
            if not isinstance(raw_domain, dict):
                continue
            stem = str(raw_domain.get("name") or "").strip().lower()
            extension = str(raw_domain.get("extension") or "").strip().lower()
            if not stem or not extension:
                continue
            full_domain = f"{stem}.{extension}"
            nameservers: list[str] = []
            raw_ns = item.get("name_servers")
            if isinstance(raw_ns, list):
                for entry in raw_ns:
                    host = ""
                    if isinstance(entry, dict):
                        host = str(entry.get("name") or entry.get("host") or "")
                    elif isinstance(entry, str):
                        host = entry
                    host = host.strip().rstrip(".").lower()
                    if host:
                        nameservers.append(host)
            group_parts = [
                str(part)
                for part in (item.get("ns_template_name"), item.get("nsgroup_id"))
                if part not in (None, "")
            ]
            domains[full_domain] = {
                "domain_id": str(item.get("id") or ""),
                "status": str(item.get("status") or ""),
                "nameservers": ";".join(sorted(set(nameservers))),
                "ns_group": "/".join(group_parts),
            }
        offset += len(results)
        if total is not None and offset >= total:
            break
        if total is None and len(results) < PAGE_SIZE:
            break
    if total is not None and len(domains) != total:
        raise ScanError(
            f"域名列表完整性存疑: 唯一域名={len(domains)} total={total}"
        )
    return domains


def positive_float(text: str) -> float:
    """argparse 校验：正数秒数。"""
    try:
        value = float(text)
    except ValueError as exc:
        raise argparse.ArgumentTypeError("需要正数") from exc
    if value <= 0:
        raise argparse.ArgumentTypeError("需要大于 0 的数值")
    return value


def parse_args(argv: Sequence[str] | None = None) -> argparse.Namespace:
    """解析命令行参数并保留核心用例。"""
    parser = argparse.ArgumentParser(
        description=(
            "只读扫描已配置的 OpenProvider 账号，定位目标域名当前所在账号与 NS。"
        ),
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog=(
            "示例:\n"
            "  python -X utf8 openprovider_account_scan.py"
            " --accounts-csv /path/to/openprovider.csv"
            " --domains-file /path/to/affected.csv"
            " --output /path/to/account-scan.csv\n"
            "  python -X utf8 openprovider_account_scan.py"
            " --accounts-csv /path/to/openprovider.csv"
            " --domains-file /path/to/domains.txt"
            " --output /path/to/account-scan.csv --force\n"
            "\n退出码: 0 完成；1 部分或全部账号扫描失败（仍写出已扫描结果）；"
            "2 参数或输入错误。\n"
            "输出: 指定 --output 时写 UTF-8-SIG CSV（已存在需 --force），"
            "否则 CSV 写到 stdout；进度与汇总写 stderr。\n"
            "网络遵循 HTTPS_PROXY 等环境变量代理设置；凭据只从 accounts-csv 读取，"
            "不打印密码或 token。"
        ),
    )
    parser.add_argument(
        "--accounts-csv",
        default="",
        help="OpenProvider 账号 CSV，需含 account、password 列，可选 endpoint 列",
    )
    parser.add_argument(
        "--domains-file",
        default="",
        help="目标域名：纯文本每行一个，或带 domain/域名 列的 CSV",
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
        "--timeout",
        type=positive_float,
        default=DEFAULT_TIMEOUT,
        help=f"单次 HTTP 请求超时秒数（默认 {DEFAULT_TIMEOUT:g}）",
    )
    args = parser.parse_args(argv)
    if not args.accounts_csv:
        parser.error("必须提供 --accounts-csv")
    if not args.domains_file:
        parser.error("必须提供 --domains-file")
    return args


def write_rows(path: Path | None, rows: list[dict[str, str]]) -> None:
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
    """入口函数：登录各账号、分页扫描并输出目标域名命中情况。"""
    args = parse_args(argv)
    output_path = Path(args.output) if args.output else None
    if output_path is not None and output_path.exists() and not args.force:
        log(f"输出文件已存在: {output_path}（追加 --force 覆盖）")
        return 2
    try:
        accounts = load_accounts(Path(args.accounts_csv))
        targets = load_domains(Path(args.domains_file))
    except (InputError, OSError) as exc:
        log(f"读取输入失败: {exc}")
        return 2

    started = time.monotonic()
    log(f"开始扫描 OpenProvider 账号：账号={len(accounts)}，目标域名={len(targets)}")
    hits_by_domain: dict[str, list[dict[str, str]]] = {}
    account_errors: list[tuple[str, str]] = []
    account_sizes: list[str] = []
    for index, account in enumerate(accounts, start=1):
        log(f"扫描账号 {index}/{len(accounts)}: {account.name}")
        try:
            token = login(account, args.timeout)
            domains = list_account_domains(account, token, args.timeout)
        except (ScanError, InputError) as exc:
            account_errors.append((account.name, str(exc)))
            log(f"账号失败: {account.name}: {exc}")
            continue
        account_sizes.append(f"{account.name}={len(domains)}")
        for target in targets:
            hit = domains.get(target)
            if hit is None:
                continue
            hits_by_domain.setdefault(target, []).append(
                {
                    "domain": target,
                    "found_account": account.name,
                    "domain_id": hit["domain_id"],
                    "registrar_status": hit["status"],
                    "account_nameservers": hit["nameservers"],
                    "ns_group": hit["ns_group"],
                    "note": "found",
                }
            )

    rows: list[dict[str, str]] = []
    for target in targets:
        hits = hits_by_domain.get(target)
        if hits:
            rows.extend(hits)
        else:
            rows.append(
                {
                    "domain": target,
                    "found_account": "",
                    "domain_id": "",
                    "registrar_status": "",
                    "account_nameservers": "",
                    "ns_group": "",
                    "note": "not_in_configured_accounts",
                }
            )
    hit_targets = sum(1 for target in targets if target in hits_by_domain)
    missing_targets = len(targets) - hit_targets
    try:
        write_rows(output_path, rows)
    except OSError as exc:
        log(f"写入输出失败: {exc}")
        return 1
    log(
        f"汇总：账号成功={len(accounts) - len(account_errors)}/{len(accounts)}，"
        f"目标={len(targets)}，已配置账号命中={hit_targets}，"
        f"不在已配置账号={missing_targets}，耗时={time.monotonic() - started:.1f}s"
    )
    if output_path is not None:
        log(f"结果 CSV：{output_path}（{len(rows)} 行）")
    if account_errors:
        log("账号失败列表: " + "; ".join(f"{name}: {err}" for name, err in account_errors))
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
