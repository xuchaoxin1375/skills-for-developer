"""Orchestrate reliable, isolated browser fetches for protected web pages.

This module adds process isolation, proxy safety, engine fallback, content
validation, and normalized diagnostics around a layered engine set:

- level 0 ``static``: stdlib HTTP, no third-party dependency;
- level 1 ``playwright``: plain rendering through Playwright or Patchright;
- level 2 ``scrapling``: Patchright-based rendering with Cloudflare solving;
- level 3 ``cloak-cdp``: optional CloakBrowser fingerprint base driven through Scrapling;
- explicit ``nodriver``: direct-CDP control plane on system Chrome, no solver;
- explicit ``chrome-late``: let the page load first, then attach and read.

``auto`` tries only the engines that are actually installed, so a missing
enhancement package downgrades the run instead of failing it. The order is not
purely by layer number: ``static`` is always tried first (it costs nothing), and
when ``scrapling`` is installed the browser leg starts there -- layer 1 is a
subset of what scrapling can do, so trying it first only adds a browser
round-trip that a challenge page will not survive anyway. Layer 1 is kept as the
last fallback. ``cloak-cdp`` is no longer part of ``auto``: it is less commonly
useful than scrapling and its dependency is not recommended by default; select
it explicitly when its fingerprint base is actually needed. Layer numbers
describe capability, not stealth. ``nodriver`` runs only when the caller
explicitly selects it, or in ``auto`` with ``--headful`` because its headless
mode is substantially weaker. ``chrome-late`` is a different axis rather than a
higher tier: it changes *when* the debugger attaches, so it stays out of the
automatic ladder unless the caller asks for it. It is intentionally optimized
for reliable single-page jobs; callers that need a continuous batch should reuse
a session manager instead.
"""

from __future__ import annotations

import argparse
import asyncio
import gzip
import hashlib
import html as html_module
import importlib.metadata
import importlib.util
import json
import logging
import os
import re
import shutil
import signal
import socket
import subprocess
import sys
import tempfile
import threading
import time
import zlib
from collections.abc import Awaitable, Callable, Iterable, Iterator, Mapping, Sequence
from contextlib import contextmanager
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any, cast
from urllib.error import HTTPError, URLError
from urllib.parse import unquote, urlparse, urlsplit, urlunsplit
from urllib.request import ProxyHandler, Request, build_opener

from akamai import (
    AkamaiSignal,
    detect_akamai,
    solve_akamai_page,
)
from chrome_late import (
    DEFAULT_RENDER_TIMEOUT_MS,
    DEFAULT_SETTLE_MS,
    STATE_BLOCKED,
    STATE_ERROR,
    ChromeLateError,
    OwnedBrowserProcess,
    RenderSignal,
    build_launch_args,
    find_system_browser,
    pick_rendered_page,
    proxy_server_value,
    resolve_browser_brand,
    soft_error_phrase,
    sweep_stale_profiles,
    wait_for_page_ready,
    wait_for_rendered_page,
)

DEFAULT_TIMEOUT_MS = 300_000
SCRAPLING_EXECUTABLE_ENV = "SCRAPLING_EXECUTABLE_PATH"
_SCRAPLING_ENV_EXECUTABLE_SINCE = (0, 5, 2)
_SCRAPLING_ENV_LOCK = threading.Lock()
WALL_TIMEOUT_HELP = (
    "每个引擎的硬超时；默认 timeout + challenge wait + 90000，"
    "显式传入时不得小于 timeout 与 challenge wait 之和。"
)
MIN_SOLVER_TIMEOUT_MS = 60_000
CHALLENGE_POLL_INTERVAL_SEC = 1.0
CHALLENGE_LOG_EVERY_SEC = 15.0
CHALLENGE_SETTLE_MS = 1_500
PROXY_REGISTRY_PATH = Path.home() / ".config" / "proxy-resources.json"
BLOCK_HINTS = (
    "access denied",
    "attention required",
    "error 1020",
    "error 1015",
    "sorry, you have been blocked",
    "cf-error-details",
)
# 终局封禁: 这是出口/IP 或 WAF 规则直接拒绝, 没有挑战窗口。
# 换引擎、换解释器、换指纹、--headful 都不会改变结果, 只能换出口。
# "attention required" / "cf-error-details" 单独出现时仍可能是可解挑战, 不能算终局。
TERMINAL_BLOCK_HINTS = (
    "error 1020",
    "error 1015",
    "sorry, you have been blocked",
    "you have been blocked",
)
# 站点自己吐的错误外壳: HTTP 200, 内容是站点框架 + 一句通用错误文案。
# 命中说明状态码正常但没有正文, 按内容缺失处理(升档或换路线), 不要当成成功。
# 词表与 chrome-late 共用一份(chrome_late.SOFT_ERROR_PHRASES), 渲染等待也按它识别错误态。
# 浏览器自己的网络错误页: 说明请求根本没送达站点, 不能当成"页面内容为空"。
BROWSER_ERROR_MARKERS = (
    "err_name_not_resolved",
    "err_connection_refused",
    "err_connection_reset",
    "err_internet_disconnected",
    "err_address_unreachable",
    "err_tunnel_connection_failed",
    "this site can't be reached",
    "无法访问此网站",
)
# 部分站点(WAF)对可疑请求回 403，却仍下发完整正文；这类响应正文侧没有任何拦截信号。
# 只有调用方显式断言过正文、且正文达到正常页面量级时才按可用内容接受，
# 以免把 404/401/429/5xx，或品牌化的小体积拦截页当成正文。
SOFT_STATUS_CODES = frozenset({403})
SOFT_STATUS_MIN_BYTES = 20_000
# Akamai 求解器开启时，至少要留出"挑战自己跑完 + 本地兜底"的时间。
MIN_AKAMAI_TIMEOUT_MS = 60_000
# 服务端明确声明资源不存在时，换更高层引擎只会重复请求同一不可用资源，
# 不能把 404/410 当挑战页升档；挑战特征命中时仍按拦截页处理。
TERMINAL_STATUS_CODES = frozenset({404, 410})

# 页面"加载完成"的判定条件，决定取源码与关闭窗口的时机(层 1/2/3；层 0 无浏览器，忽略)。
WAIT_UNTIL_CHOICES = ("commit", "domcontentloaded", "load", "networkidle")
DEFAULT_WAIT_UNTIL = "load"

# 层 1 的底层 API。Patchright 优先是既有行为；显式指定便于原版 Playwright 与
# Patchright 做同目标 A/B。注意: Scrapling 0.5 内部固定使用 Patchright，本选项
# 只影响层 1 和 browser_session。
PLAYWRIGHT_API_CHOICES = ("auto", "playwright", "patchright")
DEFAULT_PLAYWRIGHT_API = "auto"

# 层 0 的 TLS/HTTP2 客户端伪装(需 curl_cffi)。默认写具体版本而不是 "chrome" 这类滚动别名:
# 别名指向的 Chrome 版本会随 curl_cffi 升级漂移(实测 JA4 第三段不同: chrome vs chrome124)，
# 固定版本才能复现与对照。
DEFAULT_IMPERSONATE_TARGET = "chrome124"

# ---- 引擎能力分层 ----
# 层 0 零第三方依赖，层 1 只需 playwright/patchright，层 2 起才需要 scrapling。
# auto 只升档到"已安装"的引擎，缺件记 unavailable 而不算失败。
CAP_HTTP = "http"
CAP_RENDER = "render"
CAP_SOLVE = "solve-challenge"
CAP_CDP = "cdp"
CAP_DIRECT_CDP = "direct-cdp"
# 晚接入: 不是更高的能力档位，而是改变挑战窗口内是否暴露痕迹的那一维
CAP_LATE_CDP = "late-cdp"

# 尝试结果分类:调用方据此区分"该装依赖"与"该换路线"。
KIND_OK = "ok"
KIND_UNAVAILABLE = "unavailable"
KIND_BLOCKED = "blocked"
KIND_EMPTY = "blocked_or_empty"
KIND_RUNTIME = "runtime_error"

# worker 把引擎缺件写成 EngineUnavailableError，父进程按此标记回判分类。
UNAVAILABLE_ERROR_MARKER = "EngineUnavailableError"

__all__ = [
    "ENGINES",
    "ENGINE_CHOICES",
    "PLAYWRIGHT_API_CHOICES",
    "EngineAvailability",
    "EngineSpec",
    "EngineUnavailableError",
    "FetchAttempt",
    "FetchError",
    "FetchFailed",
    "FetchOptions",
    "FetchOutcome",
    "FetchResult",
    "ProxyUnavailableError",
    "available_engines",
    "curl_cffi_available",
    "curl_cffi_impersonate_targets",
    "default_impersonate_target",
    "engine_availability",
    "engine_order",
    "fetch_page",
    "fetch_with_chrome_late",
    "fetch_with_static",
    "playwright_api_name",
    "reset_availability_cache",
    "resolve_playwright_api",
    "save_page",
    "validate_identity_headers",
    "validate_impersonate",
]


class FetchError(RuntimeError):
    """Base exception for reusable fetch API failures."""

    pass


class ProxyUnavailableError(FetchError):
    """Indicate that a required proxy could not be discovered or reached."""

    pass


class EngineUnavailableError(FetchError):
    """Indicate that an engine's own dependencies are missing in this environment."""

    pass


@dataclass
class FetchResult:
    """Represent one engine's normalized page response and rendered HTML."""

    engine: str
    url: str
    final_url: str | None
    status: int | None
    html: str
    elapsed_sec: float
    title: str | None = None
    block_reasons: list[str] = field(default_factory=list)
    notes: list[str] = field(default_factory=list)
    versions: dict[str, str] = field(default_factory=dict)


@dataclass(frozen=True)
class FetchOptions:
    """Configure one isolated page-fetch operation without CLI-specific state."""

    url: str
    proxy: str | None = None
    discover_proxy: bool = False
    engine: str = "auto"
    skip_static: bool = False
    timeout_ms: int = DEFAULT_TIMEOUT_MS
    wall_timeout_ms: int | None = None
    retries: int = 1
    retry_delay: float = 2.0
    headful: bool = False
    playwright_api: str = DEFAULT_PLAYWRIGHT_API
    wait_selector: str | None = None
    wait_until: str = DEFAULT_WAIT_UNTIL
    expected_texts: tuple[str, ...] = ()
    post_wait_ms: int = 1000
    challenge_wait_ms: int = 0
    settle_ms: int = DEFAULT_SETTLE_MS
    render_timeout_ms: int = DEFAULT_RENDER_TIMEOUT_MS
    render_min_ms: int = 0
    min_bytes: int = 300
    locale: str | None = None
    timezone: str | None = None
    user_agent: str | None = None
    referer: str | None = None
    geoip: bool = False
    humanize: bool = False
    hide_canvas: bool = False
    real_chrome: bool = False
    profile_dir: str | Path | None = None
    executable_path: str | Path | None = None
    browser_brand: str | None = None
    network_idle: bool = False
    impersonate: str | None = None
    screenshot: str | Path | None = None
    save_cookies: str | Path | None = None
    save_snapshot: str | Path | None = None
    allow_direct: bool = False
    solve_akamai: bool = False
    cdp_url: str | None = None
    cdp_navigate: bool = False


@dataclass
class FetchAttempt:
    """Describe one engine attempt, including rejection or runtime failure details."""

    engine: str
    ok: bool
    elapsed_sec: float
    status: int | None = None
    reasons: tuple[str, ...] = ()
    error: str | None = None
    kind: str = KIND_OK
    rejected_html: str | None = field(default=None, repr=False)
    notes: tuple[str, ...] = ()

    def as_metadata(self) -> dict[str, Any]:
        """Return a JSON-serializable summary without embedding rejected HTML."""

        metadata: dict[str, Any] = {
            "engine": self.engine,
            "ok": self.ok,
            "kind": self.kind,
            "elapsed_sec": self.elapsed_sec,
        }
        if self.status is not None:
            metadata["status"] = self.status
        if self.reasons:
            metadata["reasons"] = list(self.reasons)
        if self.notes:
            metadata["notes"] = list(self.notes)
        if self.error:
            metadata["error"] = self.error
        return metadata


@dataclass
class FetchOutcome:
    """Return the accepted result, attempt history, and effective proxy."""

    result: FetchResult
    attempts: tuple[FetchAttempt, ...]
    proxy: str | None


class FetchFailed(FetchError):
    """Report that every configured engine failed or returned invalid content."""

    def __init__(self, url: str, attempts: tuple[FetchAttempt, ...]) -> None:
        """Attach the target URL and structured engine attempts to the failure."""

        super().__init__(f"所有引擎均无法获取有效页面: {url}")
        self.url = url
        self.attempts = attempts

    @property
    def unavailable_engines(self) -> tuple[str, ...]:
        """Name the engines that could not even start for missing dependencies."""

        return tuple(item.engine for item in self.attempts if item.kind == KIND_UNAVAILABLE)

    @property
    def blocked_engines(self) -> tuple[str, ...]:
        """Name the engines that ran but were rejected as challenge or empty pages."""

        return tuple(
            item.engine for item in self.attempts if item.kind in (KIND_BLOCKED, KIND_EMPTY)
        )

    @property
    def terminal_block(self) -> bool:
        """Report whether the site refused this exit outright (no challenge window)."""

        return any(
            is_terminal_block(item.reasons)
            for item in self.attempts
        )

    def describe(self) -> str:
        """Summarize the failure for logs and calling agents."""

        if self.attempts and len(self.unavailable_engines) == len(self.attempts):
            missing = sorted({item.error for item in self.attempts if item.error})
            detail = "；".join(item for item in missing if item)
            return (
                f"没有可用引擎(缺件: {detail or '见 attempts.json'})；"
                "若依赖装在别的 Python 环境，请改用该环境的解释器运行"
                "(如 conda run -n <env> --no-capture-output python ...)，"
                "或用 check_environment.py --list-envs 查看哪个环境具备所需层"
            )
        if self.terminal_block:
            return (
                "已尝试引擎都返回同一个终局封禁页(you have been blocked / Error 1020)；"
                "这是出口/IP 层拒绝，没有挑战窗口：换引擎、换解释器、换指纹或 --headful 都不会改变结果，"
                "只能换 --proxy/出口后重试。诊断见 attempts.json"
            )
        if self.attempts and len(self.blocked_engines) == len(self.attempts):
            return (
                "所有已尝试引擎都返回挑战页或空内容；请换出口、换求解引擎或改用有头人工验证"
                + self.late_attach_hint()
                + self.browser_brand_hint()
            )
        return (
            f"所有引擎均无法获取有效页面(尝试 {len(self.attempts)} 个)"
            + self.late_attach_hint()
            + self.browser_brand_hint()
        )

    def browser_brand_hint(self) -> str:
        """Point at a client-brand swap when the edge refused the request outright.

        An edge block has no challenge window, so neither a solver nor a
        different engine helps. It can still be brand-specific: the same exit
        and the same protocol were refused for Chrome and allowed for Edge.
        """

        for attempt in self.attempts:
            if "akamai_edge_block" in " ".join(attempt.reasons):
                return (
                    "；边缘封禁没有挑战窗口，换引擎与换指纹都无效，"
                    "但它可能按客户端品牌判负(实测同一出口 Chrome 被拒、Edge 放行):"
                    "可试 --engine chrome-late --browser-brand edge "
                    "或 --executable-path <Edge 路径>，确实无效再换出口"
                )
        return ""

    def late_attach_hint(self) -> str:
        """Suggest the late-attach route when the failure looks like a WAF block."""

        for attempt in self.attempts:
            reasons = " ".join(attempt.reasons)
            if any(
                marker in reasons
                for marker in (
                    "site_error_shell",
                    "akamai_challenge",
                    "akamai_bot_page",
                    "access denied",
                    "empty",
                )
            ):
                return (
                    "；若同一页面在普通浏览器里能正常打开，可试 --engine chrome-late"
                    "(晚接入: 先让站点的挑战跑完, 再接入调试器读取已渲染 DOM)"
                )
        return ""


def setup_logging(verbose: bool) -> None:
    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format="[%(asctime)s] %(levelname)s: %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )


def parse_proxy_endpoint(proxy: str) -> tuple[str, int]:
    parsed = urlparse(proxy)
    if parsed.scheme not in {"http", "https", "socks5", "socks5h"}:
        raise ValueError("代理协议必须为 http、https、socks5 或 socks5h。")
    if not parsed.hostname or not parsed.port:
        raise ValueError("代理格式不完整；请使用 scheme://[user:pass@]host:port。")
    return parsed.hostname, int(parsed.port)


def redact_proxy(proxy: str | None) -> str | None:
    if not proxy:
        return proxy
    parsed = urlsplit(proxy)
    if parsed.username is None:
        return proxy
    host = parsed.hostname or ""
    if ":" in host and not host.startswith("["):
        host = f"[{host}]"
    if parsed.port:
        host = f"{host}:{parsed.port}"
    return urlunsplit(
        (parsed.scheme, f"***:***@{host}", parsed.path, parsed.query, parsed.fragment)
    )


def wait_for_proxy(proxy: str | None, attempts: int = 3, delay: float = 1.0) -> bool:
    if not proxy:
        return True
    host, port = parse_proxy_endpoint(proxy)
    for attempt in range(1, attempts + 1):
        try:
            with socket.create_connection((host, port), timeout=3):
                logging.info("代理端口可连通: %s:%s", host, port)
                return True
        except OSError as exc:
            logging.warning("代理连通性检查失败 %s/%s: %s", attempt, attempts, exc)
            if attempt < attempts:
                time.sleep(delay)
    return False


def registry_proxy_candidates() -> tuple[str, ...]:
    """Return proxy URLs from the machine-local registry, default entry first.

    The registry lives outside this repo (one file per machine); an absent or
    unparsable registry simply yields no candidates instead of guessing ports.
    """

    try:
        data = json.loads(PROXY_REGISTRY_PATH.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return ()
    if not isinstance(data, dict) or not isinstance(data.get("proxies"), list):
        return ()
    ordered: list[str] = []
    default = data.get("default")
    if isinstance(default, str):
        for entry in data["proxies"]:
            if (
                isinstance(entry, dict)
                and entry.get("name") == default
                and isinstance(entry.get("url"), str)
                and entry["url"]
            ):
                ordered.append(entry["url"])
    for entry in data["proxies"]:
        if isinstance(entry, dict) and isinstance(entry.get("url"), str) and entry["url"]:
            if entry["url"] not in ordered:
                ordered.append(entry["url"])
    return tuple(ordered)


def discover_local_proxy(
    candidates: tuple[str, ...] | None = None, timeout: float = 0.75
) -> str | None:
    if candidates is None:
        candidates = registry_proxy_candidates()
    for candidate in candidates:
        host, port = parse_proxy_endpoint(candidate)
        try:
            with socket.create_connection((host, port), timeout=timeout):
                logging.info("发现本地代理候选: %s", candidate)
                return candidate
        except OSError:
            continue
    return None


def extract_title(page_html: str) -> str | None:
    match = re.search(r"<title\b[^>]*>(.*?)</title>", page_html, re.I | re.S)
    if not match:
        return None
    title = re.sub(r"\s+", " ", html_module.unescape(match.group(1))).strip()
    return title or None


def is_sitemap_url(url: str) -> bool:
    return "sitemap" in urlparse(url).path.lower()


def block_reasons(page_html: str, status: int | None = None) -> list[str]:
    """Detect challenge and block pages without rejecting normal Cloudflare assets."""

    sample = page_html[:500_000].lower()
    reasons = [f"hint:{hint}" for hint in BLOCK_HINTS if hint in sample]
    title = (extract_title(page_html) or "").lower()
    if "just a moment" in title and "/cdn-cgi/challenge-platform" in sample:
        reasons.append("cloudflare_interstitial")
    if "cf-chl-" in sample and "/cdn-cgi/challenge-platform" in sample:
        reasons.append("cloudflare_challenge_markers")
    if "challenges.cloudflare.com" in sample and "noindex,nofollow" in sample:
        reasons.append("cloudflare_interstitial")
    # Akamai Bot Manager 有两类页面, 处置方式相反:
    # - 挑战页(SEC-CPT 容器 / SBSD 脚本 / "Powered and protected by"): 站点还没放行,
    #   挑战跑完会自己重载正文, 别当成终局;
    # - 边缘封禁(403 "Access Denied" + "Reference #18.…"): 第一个请求就被拒, 没有挑战窗口,
    #   换引擎与换指纹都无效, 只能换出口。
    akamai: AkamaiSignal = detect_akamai(page_html, status=status)
    if akamai.kind in ("sec_cpt", "sbsd"):
        reasons.append("akamai_challenge")
    elif akamai.kind == "edge_block":
        reasons.append("akamai_edge_block")
    # 站点自己吐的错误外壳: HTTP 200 + 站点框架 + 一句错误文案。
    # 判定要求"可见文字很少"且"抱怨出现在正文开头", 排障文章提到同样说法不算。
    if soft_error_phrase(page_html):
        reasons.append("site_error_shell")
    # 浏览器自身的网络错误页: 压根没拿到站点响应, 更谈不上内容。
    if any(marker in sample for marker in BROWSER_ERROR_MARKERS):
        reasons.append("browser_error_page")
    return sorted(set(reasons))


def is_terminal_block(reasons: Sequence[str]) -> bool:
    """Tell whether rejection reasons point to an exit/IP block, not a solvable challenge."""

    sample = " ".join(reasons).lower()
    return any(hint in sample for hint in TERMINAL_BLOCK_HINTS)


def log_manual_verification_hint(wait_ms: int, *, headful: bool) -> None:
    """Tell the operator what to do when a headful run may hit a challenge."""

    if not headful:
        return
    if wait_ms > 0:
        logging.info(
            "有头模式: 若窗口中出现人机验证，请在窗口内完成；脚本会在 %.0f 秒内轮询页面，"
            "验证通过后立即保存并关闭窗口。",
            wait_ms / 1000,
        )
    else:
        logging.info(
            "有头模式: 若窗口中出现人机验证，请完成它；当前 --challenge-wait-ms 为 0，"
            "脚本不会等待，建议设为 300000 给人工留出时间。"
        )


def wait_for_manual_verification(
    read_html: Callable[[], str],
    wait_ms: int,
    *,
    label: str = "页面",
    headful: bool = False,
) -> tuple[bool, float]:
    """Poll a page until block markers clear or the wait budget runs out.

    Returns ``(cleared, waited_sec)``。有头模式下会打印人工指引与进度，
    这样操作者知道窗口在等他点验证，而不是以为脚本卡住了。
    """

    started = time.monotonic()
    budget = max(0, int(wait_ms)) / 1000
    if budget <= 0:
        return (not block_reasons(read_html()), 0.0)
    next_log = 0.0
    while True:
        elapsed = time.monotonic() - started
        if not block_reasons(read_html()):
            if elapsed >= CHALLENGE_POLL_INTERVAL_SEC:
                logging.info("验证已通过(等待 %.0f 秒)，继续抓取。", elapsed)
            return True, elapsed
        if elapsed >= budget:
            logging.warning("%s 在 %.0f 秒内未通过验证，按当前页面继续。", label, budget)
            return False, elapsed
        if elapsed >= next_log:
            next_log = elapsed + CHALLENGE_LOG_EVERY_SEC
            logging.info(
                "%s 仍在等待验证: 已等 %.0f/%.0f 秒%s",
                label,
                elapsed,
                budget,
                "，请在有头窗口内完成人机验证"
                if headful
                else "，无头模式请改用 --headful 人工验证或层 2/3 求解",
            )
        time.sleep(CHALLENGE_POLL_INTERVAL_SEC)


async def wait_for_manual_verification_async(
    read_html: Callable[[], Awaitable[str]],
    wait_ms: int,
    *,
    label: str = "页面",
    headful: bool = False,
) -> tuple[bool, float]:
    """Async twin of :func:`wait_for_manual_verification` for CDP sessions."""

    started = time.monotonic()
    budget = max(0, int(wait_ms)) / 1000
    if budget <= 0:
        return (not block_reasons(await read_html()), 0.0)
    next_log = 0.0
    while True:
        elapsed = time.monotonic() - started
        if not block_reasons(await read_html()):
            if elapsed >= CHALLENGE_POLL_INTERVAL_SEC:
                logging.info("验证已通过(等待 %.0f 秒)，继续抓取。", elapsed)
            return True, elapsed
        if elapsed >= budget:
            logging.warning("%s 在 %.0f 秒内未通过验证，按当前页面继续。", label, budget)
            return False, elapsed
        if elapsed >= next_log:
            next_log = elapsed + CHALLENGE_LOG_EVERY_SEC
            logging.info(
                "%s 仍在等待验证: 已等 %.0f/%.0f 秒%s",
                label,
                elapsed,
                budget,
                "，请在有头窗口内完成人机验证"
                if headful
                else "，无头模式请改用 --headful 人工验证或层 2/3 求解",
            )
        await asyncio.sleep(CHALLENGE_POLL_INTERVAL_SEC)


def atomic_write_text(path: Path, content: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(
        "w", encoding="utf-8", delete=False, dir=str(path.parent), suffix=".tmp"
    ) as handle:
        handle.write(content)
        temporary = handle.name
    os.replace(temporary, path)


def atomic_write_bytes(path: Path, payload: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(
        "wb", delete=False, dir=str(path.parent), suffix=".tmp"
    ) as handle:
        handle.write(payload)
        temporary = handle.name
    os.replace(temporary, path)


def write_cookie_jar(
    path: Path, cookies: Iterable[Mapping[str, Any]], user_agent: str | None = None
) -> int:
    """Write browser cookies as a Netscape jar that a later HTTP client can reuse."""
    lines = [
        "# Netscape HTTP Cookie File",
        "# 由 resilient-browser-fetch 导出，可能含登录会话 cookie；用完请删除。",
    ]
    if user_agent:
        lines.append(f"# User-Agent: {user_agent}")
    written = 0
    for cookie in cookies:
        name = str(cookie.get("name") or "")
        domain = str(cookie.get("domain") or "")
        if not name or not domain:
            continue
        expires = cookie.get("expires")
        expiry = (
            int(expires) if isinstance(expires, (int, float)) and expires and expires > 0 else 0
        )
        prefix = "#HttpOnly_" if cookie.get("httpOnly") else ""
        lines.append(
            "\t".join(
                [
                    f"{prefix}{domain}",
                    "TRUE" if domain.startswith(".") else "FALSE",
                    str(cookie.get("path") or "/"),
                    "TRUE" if cookie.get("secure") else "FALSE",
                    str(expiry),
                    name,
                    str(cookie.get("value") or ""),
                ]
            )
        )
        written += 1
    atomic_write_text(path, "\n".join(lines) + "\n")
    return written


def response_user_agent(response: Any) -> str | None:
    """Read the User-Agent the engine actually sent, when the response exposes it."""
    headers = getattr(response, "request_headers", None)
    if not isinstance(headers, Mapping):
        return None
    for key, value in headers.items():
        if str(key).lower() == "user-agent":
            return str(value)
    return None


def export_cookies(
    config: dict[str, Any], cookies: Any, user_agent: str | None = None
) -> None:
    """Write the browser cookie jar when the caller asked for it."""
    target = config.get("save_cookies")
    if not target:
        return
    entries = [dict(item) for item in (cookies or ()) if isinstance(item, Mapping)]
    if not entries:
        logging.warning("未导出 cookie: 该引擎没有返回 cookie。")
        return
    path = Path(str(target))
    written = write_cookie_jar(path, entries, user_agent=user_agent)
    logging.info("已导出 %d 个 cookie 到 %s (含会话 cookie)", written, path)


def result_from_response(
    engine: str, config: dict[str, Any], response: Any, started: float
) -> FetchResult:
    """Normalize one engine response and export cookies when requested."""
    result = response_to_result(engine, config["url"], response, started)
    export_cookies(config, getattr(response, "cookies", None), response_user_agent(response))
    return result


def capture_page_snapshot(page: Any, target: Path) -> int:
    """Capture the live page with its loaded resources as an MHTML snapshot."""
    session = page.context.new_cdp_session(page)
    try:
        data = session.send("Page.captureSnapshot", {"format": "mhtml"})
    finally:
        session.detach()
    text = str((data or {}).get("data") or "")
    if not text:
        raise FetchError("Page.captureSnapshot 返回空快照。")
    payload = text.encode("utf-8")
    atomic_write_bytes(target, payload)
    return len(payload)


async def capture_page_snapshot_async(page: Any, target: Path) -> int:
    """Capture an MHTML snapshot from an async Playwright page."""
    session = await page.context.new_cdp_session(page)
    try:
        data = await session.send("Page.captureSnapshot", {"format": "mhtml"})
    finally:
        await session.detach()
    text = str((data or {}).get("data") or "")
    if not text:
        raise FetchError("Page.captureSnapshot 返回空快照。")
    payload = text.encode("utf-8")
    atomic_write_bytes(target, payload)
    return len(payload)


def package_versions() -> dict[str, str]:
    versions: dict[str, str] = {}
    for package in (
        "scrapling",
        "cloakbrowser",
        "playwright",
        "patchright",
        "nodriver",
        "curl_cffi",
    ):
        try:
            versions[package] = importlib.metadata.version(package)
        except importlib.metadata.PackageNotFoundError:
            continue
    return versions


def extract_html(response: Any) -> str:
    for attr in ("html_content", "text", "html", "content", "body"):
        value = getattr(response, attr, None)
        if value is None:
            continue
        if callable(value):
            try:
                value = value()
            except TypeError:
                continue
        if isinstance(value, bytes):
            return value.decode("utf-8", errors="replace")
        if isinstance(value, str):
            return value
    rendered = str(response)
    if rendered:
        return rendered
    raise FetchError("无法从 Scrapling Response 对象提取 HTML。")


def integer_attr(obj: Any, *names: str) -> int | None:
    for name in names:
        value = getattr(obj, name, None)
        if callable(value):
            try:
                value = value()
            except TypeError:
                continue
        if isinstance(value, int):
            return value
    return None


def string_attr(obj: Any, *names: str) -> str | None:
    for name in names:
        value = getattr(obj, name, None)
        if callable(value):
            try:
                value = value()
            except TypeError:
                continue
        if value:
            return str(value)
    return None


def response_to_result(engine: str, url: str, response: Any, started: float) -> FetchResult:
    page_html = extract_html(response)
    status = integer_attr(response, "status", "status_code")
    return FetchResult(
        engine=engine,
        url=url,
        final_url=string_attr(response, "url"),
        status=status,
        html=page_html,
        elapsed_sec=round(time.perf_counter() - started, 3),
        title=extract_title(page_html),
        block_reasons=block_reasons(page_html, status),
        versions=package_versions(),
    )


# ---- 层 0:stdlib HTTP(零第三方依赖)----
STATIC_USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
)
STATIC_HEADERS = {
    "User-Agent": STATIC_USER_AGENT,
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Encoding": "gzip, deflate",
    "Connection": "close",
}


def decode_static_body(
    payload: bytes, content_type: str | None, content_encoding: str | None
) -> str:
    """Decode a static body from transport headers, then sniffed, then fallback charsets."""

    encoding = (content_encoding or "").strip().lower()
    if encoding == "gzip":
        payload = gzip.decompress(payload)
    elif encoding == "deflate":
        try:
            payload = zlib.decompress(payload)
        except zlib.error:
            payload = zlib.decompress(payload, -zlib.MAX_WBITS)

    candidates: list[str] = []
    if content_type:
        declared = re.search(r"charset=[\"']?([\w\-]+)", content_type, re.I)
        if declared:
            candidates.append(declared.group(1))
    sniffed = re.search(rb"charset=[\"']?([\w\-]+)", payload[:2048], re.I)
    if sniffed:
        candidates.append(sniffed.group(1).decode("ascii", errors="replace"))
    candidates.extend(("utf-8", "gb18030"))

    for candidate in candidates:
        try:
            return payload.decode(candidate)
        except (LookupError, UnicodeDecodeError):
            continue
    return payload.decode("utf-8", errors="replace")


def static_proxy_map(proxy: str | None) -> dict[str, str]:
    """Map one proxy URL onto urllib's per-scheme proxy dictionary."""

    return {"http": proxy, "https": proxy} if proxy else {}


def curl_cffi_get(config: dict[str, Any], target: str) -> Any:
    """Perform one curl_cffi request with the requested TLS/HTTP2 fingerprint.

    只覆盖调用方显式指定的头: UA 交给 impersonate 目标决定, 避免 TLS 说 Chrome136、UA 说
    Chrome124 的自相矛盾; Referer 仅在给出时附加。
    """

    from curl_cffi import requests as curl_requests

    headers: dict[str, str] = {}
    if config.get("user_agent"):
        headers["User-Agent"] = str(config["user_agent"])
    if config.get("locale"):
        headers["Accept-Language"] = str(config["locale"])
    if config.get("referer"):
        headers["Referer"] = str(config["referer"])
    proxy = config.get("proxy")
    return curl_requests.get(
        config["url"],
        headers=headers or None,
        proxies={"http": proxy, "https": proxy} if proxy else None,
        timeout=max(config["timeout_ms"] / 1000, 1.0),
        # curl_cffi 的 stubs 把 impersonate 收窄为字面量联合；目标在构造选项时已校验。
        impersonate=cast(Any, target),
    )


def fetch_with_static_curl_cffi(config: dict[str, Any], started: float) -> FetchResult:
    """Fetch through curl_cffi when the caller asked for TLS disguise or the proxy scheme needs it."""

    if not curl_cffi_available():
        raise EngineUnavailableError(
            "static 引擎需要 curl_cffi 才能做 TLS/HTTP2 伪装或走该代理；"
            "请安装 curl_cffi，或改用 http(s) 代理并去掉 --impersonate。"
        )
    target = config.get("impersonate") or default_impersonate_target()
    last_error: Exception | None = None
    for attempt in range(1, config["retries"] + 1):
        try:
            response = curl_cffi_get(config, target)
        except Exception as exc:
            # 经代理的 TLS 握手偶发 "OPENSSL_internal:invalid library" 一类瞬时失败(实测)，
            # 与 stdlib 路径一样按 retries 重试，避免把可恢复的握手失败报成引擎故障。
            last_error = exc
            if attempt < config["retries"]:
                logging.warning(
                    "static(curl_cffi) 抓取失败 %s/%s: %s", attempt, config["retries"], exc
                )
                time.sleep(config["retry_delay"])
            continue
        page_html = response.text
        logging.info("static 走 curl_cffi: impersonate=%s", target)
        return FetchResult(
            engine="static",
            url=config["url"],
            final_url=str(response.url),
            status=int(response.status_code),
            html=page_html,
            elapsed_sec=round(time.perf_counter() - started, 3),
            title=extract_title(page_html),
            block_reasons=block_reasons(page_html, int(response.status_code)),
            notes=[f"impersonate:{target}"],
            versions=package_versions(),
        )
    raise FetchError(
        f"static(curl_cffi, impersonate={target}) 抓取失败({config['retries']} 次尝试): {last_error}"
    )


def static_request(
    opener: Any, url: str, headers: dict[str, str], timeout: float
) -> tuple[int, str, bytes, str | None, str | None]:
    """Perform one stdlib request, returning transport details instead of raising on 4xx/5xx."""

    request = Request(url, headers=headers)
    try:
        with opener.open(request, timeout=timeout) as response:
            return (
                int(getattr(response, "status", 200) or 200),
                response.geturl(),
                response.read(),
                response.headers.get("Content-Type"),
                response.headers.get("Content-Encoding"),
            )
    except HTTPError as exc:
        # 4xx/5xx 按"拿到了内容"返回，交给内容校验判定是拦截还是正常错误页。
        with exc:
            return (
                int(exc.code),
                exc.geturl(),
                exc.read() or b"",
                exc.headers.get("Content-Type") if exc.headers else None,
                exc.headers.get("Content-Encoding") if exc.headers else None,
            )


def fetch_with_static(config: dict[str, Any]) -> FetchResult:
    """Fetch the page over HTTP only; never launches a browser."""

    if config.get("save_snapshot") or config.get("save_cookies"):
        logging.warning("层 0 没有浏览器，--save-snapshot 与 --save-cookies 不产生文件。")
    proxy = config.get("proxy")
    scheme = urlparse(proxy).scheme.lower() if proxy else ""
    started = time.perf_counter()
    if config.get("impersonate"):
        if not curl_cffi_available():
            raise EngineUnavailableError(
                "static 引擎的 --impersonate 需要 curl_cffi；请安装 curl_cffi(推荐)，"
                "或去掉该参数改用浏览器引擎。"
            )
        return fetch_with_static_curl_cffi(config, started)
    if scheme in {"socks5", "socks5h"} or (scheme and scheme not in {"http", "https"}):
        if not curl_cffi_available():
            raise EngineUnavailableError(
                f"static 引擎不支持 {scheme or '该'} 代理且未安装 curl_cffi；"
                "请安装 curl_cffi，或改用 http(s) 代理，或升档到浏览器引擎。"
            )
        return fetch_with_static_curl_cffi(config, started)

    headers = dict(STATIC_HEADERS)
    if config.get("user_agent"):
        headers["User-Agent"] = str(config["user_agent"])
    if config.get("locale"):
        headers["Accept-Language"] = str(config["locale"])
    if config.get("referer"):
        headers["Referer"] = str(config["referer"])
    opener = build_opener(ProxyHandler(static_proxy_map(proxy)))
    timeout = max(config["timeout_ms"] / 1000, 1.0)
    last_error: Exception | None = None
    for attempt in range(1, config["retries"] + 1):
        try:
            status, final_url, body, content_type, content_encoding = static_request(
                opener, config["url"], headers, timeout
            )
        except (URLError, OSError, ValueError) as exc:
            last_error = exc
            if attempt < config["retries"]:
                logging.warning("static 抓取失败 %s/%s: %s", attempt, config["retries"], exc)
                time.sleep(config["retry_delay"])
            continue
        page_html = decode_static_body(body, content_type, content_encoding)
        return FetchResult(
            engine="static",
            url=config["url"],
            final_url=final_url,
            status=status,
            html=page_html,
            elapsed_sec=round(time.perf_counter() - started, 3),
            title=extract_title(page_html),
            block_reasons=block_reasons(page_html, status),
            versions=package_versions(),
        )
    raise FetchError(f"static 抓取失败({config['retries']} 次尝试): {last_error}")


# ---- 层 1:playwright/patchright 渲染(无挑战求解)----
def load_playwright_factory(api: str = DEFAULT_PLAYWRIGHT_API) -> Any:
    """Import the requested sync API, defaulting to Patchright when installed."""

    name = resolve_playwright_api(api)
    if name is None:
        requested = f"{api} " if api != "auto" else ""
        raise EngineUnavailableError(
            f"未安装 {requested}playwright/patchright；请安装后运行 "
            "`playwright install chromium`，或用 --real-chrome/--executable-path "
            "指向系统浏览器。"
        )
    module = importlib.import_module(f"{name}.sync_api")
    factory = getattr(module, "sync_playwright", None)
    if factory is None:
        raise EngineUnavailableError(f"{name}.sync_api 缺少 sync_playwright。")
    return factory


def playwright_launch_kwargs(config: dict[str, Any]) -> dict[str, Any]:
    """Translate normalized config into Chromium launch options."""

    kwargs: dict[str, Any] = {"headless": not config["headful"]}
    proxy = config.get("proxy")
    if proxy:
        parsed = urlparse(proxy)
        server = f"{parsed.scheme}://{parsed.hostname or ''}"
        if parsed.port:
            server = f"{server}:{parsed.port}"
        credentials = bool(parsed.username)
        if credentials and parsed.scheme.lower().startswith("socks"):
            raise FetchError("playwright 不支持带凭据的 socks 代理；请改用 http 代理或层 2/3。")
        entry: dict[str, Any] = {"server": server}
        if credentials:
            entry["username"] = unquote(parsed.username or "")
            entry["password"] = unquote(parsed.password or "")
        kwargs["proxy"] = entry
    if config.get("executable_path"):
        kwargs["executable_path"] = config["executable_path"]
    else:
        # 品牌偏好用 Playwright 的 channel 表达(它自己解析安装位置);
        # --real-chrome 是"用系统 Chrome"的快捷方式, 显式品牌优先于它。
        brand = resolve_browser_brand(config.get("browser_brand"))
        if brand == "edge":
            kwargs["channel"] = "msedge"
        elif brand == "chrome":
            kwargs["channel"] = "chrome"
        elif config.get("real_chrome"):
            kwargs["channel"] = "chrome"
    return kwargs


def render_with_playwright(config: dict[str, Any]) -> tuple[str, int | None, str, list[str]]:
    """Open the URL in a plain browser context and return (html, status, final_url, notes)."""

    api = str(config.get("playwright_api") or DEFAULT_PLAYWRIGHT_API)
    factory = load_playwright_factory() if api == DEFAULT_PLAYWRIGHT_API else load_playwright_factory(api)
    timeout_ms = int(config["timeout_ms"])
    launch_kwargs = playwright_launch_kwargs(config)
    context_kwargs: dict[str, Any] = {}
    if config.get("locale"):
        context_kwargs["locale"] = config["locale"]
    if config.get("timezone"):
        context_kwargs["timezone_id"] = config["timezone"]
    if config.get("user_agent"):
        context_kwargs["user_agent"] = str(config["user_agent"])
    profile_dir = Path(config["profile_dir"]) / "playwright" if config.get("profile_dir") else None
    screenshot = Path(config["screenshot"]) if config.get("screenshot") else None
    if screenshot:
        screenshot.parent.mkdir(parents=True, exist_ok=True)

    with factory() as playwright:
        browser = None
        notes: list[str] = []
        if profile_dir:
            profile_dir.mkdir(parents=True, exist_ok=True)
            context = playwright.chromium.launch_persistent_context(
                str(profile_dir), **launch_kwargs, **context_kwargs
            )
        else:
            browser = playwright.chromium.launch(**launch_kwargs)
            context = browser.new_context(**context_kwargs)
        try:
            page = context.new_page()
            wait_until = config.get("wait_until") or DEFAULT_WAIT_UNTIL
            goto_kwargs: dict[str, Any] = {"timeout": timeout_ms, "wait_until": wait_until}
            if config.get("referer"):
                goto_kwargs["referer"] = str(config["referer"])
            response = page.goto(config["url"], **goto_kwargs)
            if config.get("network_idle") and wait_until != "networkidle":
                page.wait_for_load_state("networkidle", timeout=timeout_ms)
            # Akamai 求解(可选): 先让挑战页自己跑, 不行再本地解 SEC-CPT 的工作量证明。
            # 放在 wait-selector/取源码之前, 否则会在挑战页上把选择器等超时。
            if config.get("solve_akamai"):
                solved = solve_akamai_page(
                    page,
                    target_url=config["url"],
                    timeout_ms=timeout_ms,
                    status=response.status if response is not None else None,
                    headers=dict(response.headers) if response is not None else None,
                )
                notes.append(f"akamai:{solved.outcome}")
                if solved.detail:
                    notes.append(f"akamai_detail:{solved.detail}")
                for step in solved.steps:
                    notes.append(f"akamai_step:{step}")
                if solved.outcome == "solved":
                    page.wait_for_timeout(CHALLENGE_SETTLE_MS)
            # 层 1 没有求解器，但有人: 有头模式先给人时间过验证，再等选择器/截图/取源码，
            # 否则 --wait-selector 会先在挑战页上超时，人工验证永远等不到。
            manual_wait_ms = int(config.get("challenge_wait_ms") or 0)
            if config.get("headful") and manual_wait_ms > 0:
                cleared, _waited = wait_for_manual_verification(
                    lambda: page.content(),
                    manual_wait_ms,
                    label=config["url"],
                    headful=True,
                )
                if cleared:
                    # 验证后页面通常还会再跳一次，给它一点稳定时间。
                    page.wait_for_timeout(CHALLENGE_SETTLE_MS)
            if config.get("wait_selector"):
                page.wait_for_selector(
                    config["wait_selector"], state="visible", timeout=timeout_ms
                )
            if config.get("post_wait_ms"):
                page.wait_for_timeout(int(config["post_wait_ms"]))
            if screenshot:
                page.screenshot(path=str(screenshot), full_page=True)
            page_html = page.content()
            final_url = page.url
            status = response.status if response is not None else None
            if config.get("save_cookies"):
                browser_ua = page.evaluate("navigator.userAgent")
                export_cookies(
                    config,
                    context.cookies(),
                    str(browser_ua) if browser_ua else None,
                )
            if config.get("save_snapshot"):
                snapshot_target = Path(str(config["save_snapshot"]))
                written = capture_page_snapshot(page, snapshot_target)
                logging.info("已保存页面快照 %s (%d 字节)", snapshot_target, written)
        finally:
            try:
                context.close()
            finally:
                if browser is not None:
                    browser.close()
    return page_html, status, final_url, notes


def browser_brand_of(executable: str | Path | None) -> str:
    """Name the browser family behind an executable path.

    The brand matters to WAFs: an edge rule can refuse one client brand from
    one exit and let another through, so the notes must not call Edge "Chrome".
    """

    if not executable:
        return "unknown"
    name = Path(str(executable)).name.lower()
    if "edge" in name:
        return "edge"
    if "chromium" in name:
        return "chromium"
    if "chrome" in name:
        return "chrome"
    return "other"


def system_browser_channel(
    executable: str | Path | None, default: str = "system-chrome"
) -> str:
    """Label the system browser an engine actually launched."""

    if not executable:
        return default
    return f"system-{browser_brand_of(executable)}"


def browser_executable_for_config(config: dict[str, Any]) -> str | None:
    """Resolve the browser binary an engine should launch.

    An explicit path wins. A named brand is resolved **strictly**: if that brand
    is not installed this raises instead of quietly launching another browser,
    because naming a brand is a request to change the client identity. ``None``
    means "no preference": each engine then keeps its own default.
    """

    explicit = config.get("executable_path")
    if explicit:
        return str(explicit)
    brand = resolve_browser_brand(config.get("browser_brand"))
    if brand == "auto":
        return None
    found = find_system_browser(brand=brand)
    if not found:
        raise FetchError(
            f"未找到 {brand} 浏览器(--browser-brand {brand})；"
            f"请先安装它，或用 --executable-path 指定可执行文件路径。"
        )
    return found


def scrapling_version() -> str | None:
    """Return the installed Scrapling version, or ``None`` when unavailable."""

    try:
        return importlib.metadata.version("scrapling")
    except importlib.metadata.PackageNotFoundError:
        return None


def scrapling_uses_env_executable() -> bool:
    """Report whether Scrapling reads ``SCRAPLING_EXECUTABLE_PATH``.

    Scrapling 0.5.2 removed the per-session ``executable_path`` argument and
    reads the process environment while constructing the session instead.
    Earlier releases still take the explicit keyword.
    """

    version = scrapling_version()
    if version is None:
        # The caller will fail with its normal missing-package message; choosing
        # the current API here avoids passing a keyword newer releases ignore.
        return True
    parts = tuple(int(part) for part in re.findall(r"\d+", version)[:3])
    return parts >= _SCRAPLING_ENV_EXECUTABLE_SINCE


@contextmanager
def scrapling_executable(path: str | Path | None) -> Iterator[None]:
    """Expose one browser binary to Scrapling while a session is constructed.

    The environment variable is process-wide, so a lock covers the short
    construct/start window and the previous value is restored afterwards.
    """

    if not path:
        yield
        return
    with _SCRAPLING_ENV_LOCK:
        previous = os.environ.get(SCRAPLING_EXECUTABLE_ENV)
        os.environ[SCRAPLING_EXECUTABLE_ENV] = str(path)
        try:
            yield
        finally:
            if previous is None:
                os.environ.pop(SCRAPLING_EXECUTABLE_ENV, None)
            else:
                os.environ[SCRAPLING_EXECUTABLE_ENV] = previous


def scrapling_env_executable(config: dict[str, Any]) -> str | None:
    """Resolve the browser path for the 0.5.2+ environment-variable API."""

    if not scrapling_uses_env_executable():
        return None
    return browser_executable_for_config(config)


def browser_channel_for_config(config: dict[str, Any], default: str = "chromium") -> str:
    """Describe which browser binary a Playwright-based engine is likely to launch."""

    executable = config.get("executable_path")
    if executable:
        return f"custom-{browser_brand_of(executable)}"
    # 品牌偏好落到 Playwright 的 channel(msedge/chrome), 由它自己解析安装位置。
    brand = resolve_browser_brand(config.get("browser_brand"))
    if brand != "auto":
        return f"system-{brand}"
    if config.get("real_chrome"):
        return "system-chrome"
    return default


def append_identity_notes(
    result: FetchResult,
    *,
    control_plane: str,
    browser_channel: str,
    headful: bool,
    playwright_api: str | None = None,
) -> None:
    """Attach machine-readable control-plane and browser identity to a result."""

    notes = [
        f"control_plane:{control_plane}",
        f"browser_channel:{browser_channel}",
        f"headless:{str(not headful).lower()}",
    ]
    if playwright_api:
        notes.append(f"playwright_api:{playwright_api}")
    for note in notes:
        if note not in result.notes:
            result.notes.append(note)


def fetch_with_playwright(config: dict[str, Any]) -> FetchResult:
    """Render with a plain browser: fast, dependency-light, no challenge solving."""

    started = time.perf_counter()
    try:
        page_html, status, final_url, notes = render_with_playwright(config)
    except (EngineUnavailableError, FetchError):
        raise
    except Exception as exc:
        message = str(exc)
        if "Executable doesn't exist" in message or "playwright install" in message:
            raise EngineUnavailableError(
                f"未找到浏览器二进制；请运行 `playwright install chromium`，"
                f"或用 --real-chrome/--executable-path 指定系统浏览器。原始信息: {message}"
            ) from exc
        raise FetchError(f"playwright 渲染失败: {message}") from exc
    result = FetchResult(
        engine="playwright",
        url=config["url"],
        final_url=final_url,
        status=status,
        html=page_html,
        elapsed_sec=round(time.perf_counter() - started, 3),
        title=extract_title(page_html),
        block_reasons=block_reasons(page_html),
        versions=package_versions(),
    )
    result.notes.extend(notes)
    api = (
        resolve_playwright_api(str(config.get("playwright_api") or DEFAULT_PLAYWRIGHT_API))
        or str(config.get("playwright_api") or DEFAULT_PLAYWRIGHT_API)
    )
    append_identity_notes(
        result,
        control_plane=api,
        browser_channel=browser_channel_for_config(config),
        headful=bool(config.get("headful")),
        playwright_api=api,
    )
    return result


def scrapling_wait_kwargs(wait_until: str) -> dict[str, Any]:
    """Map the normalized wait condition onto Scrapling's own loading options.

    Scrapling 没有 `wait_until`: `networkidle` 用它的 `network_idle` 表达; `commit` 与
    `domcontentloaded` 都用 `load_dom=False` 近似, 即不等页面脚本执行完再取源码.
    """

    if wait_until == "networkidle":
        return {"network_idle": True, "load_dom": True}
    if wait_until in {"commit", "domcontentloaded"}:
        return {"network_idle": False, "load_dom": False}
    return {"network_idle": False, "load_dom": True}


def scrapling_kwargs(config: dict[str, Any], *, cdp_url: str | None = None) -> dict[str, Any]:
    """Translate normalized worker configuration into Scrapling session options."""

    kwargs: dict[str, Any] = {
        "solve_cloudflare": True,
        "timeout": config["timeout_ms"],
        "retries": config["retries"],
        "retry_delay": config["retry_delay"],
        "disable_resources": False,
        **scrapling_wait_kwargs(config.get("wait_until") or DEFAULT_WAIT_UNTIL),
    }
    if config.get("network_idle"):
        kwargs["network_idle"] = True
    if config.get("user_agent"):
        kwargs["useragent"] = str(config["user_agent"])
    referer = config.get("referer")
    if referer:
        # 实测 extra_headers 的 Referer 会覆盖 google_search 带来的 Google referer。
        kwargs["extra_headers"] = {"Referer": str(referer)}
    elif referer == "":
        # 显式不发 Referer: 必须关掉 google_search, 否则会静默带上 Google referer。
        kwargs["google_search"] = False
    if config.get("wait_selector"):
        kwargs["wait_selector"] = config["wait_selector"]
        kwargs["wait_selector_state"] = "visible"
    if config.get("post_wait_ms"):
        kwargs["wait"] = config["post_wait_ms"]

    screenshot = config.get("screenshot")
    snapshot = config.get("save_snapshot")
    challenge_wait_ms = config.get("challenge_wait_ms", 0)
    headful = bool(config.get("headful"))
    solve_akamai = bool(config.get("solve_akamai"))
    if screenshot or challenge_wait_ms or snapshot or solve_akamai:
        # 与调用方共享同一个列表: page_action 跑完之后, 求解结果才能回填到 notes。
        akamai_notes: list[str] = config.setdefault("akamai_notes", [])

        def record_akamai(solved: Any) -> None:
            akamai_notes.append(f"akamai:{solved.outcome}")
            if solved.detail:
                akamai_notes.append(f"akamai_detail:{solved.detail}")
            for step in solved.steps:
                akamai_notes.append(f"akamai_step:{step}")
            logging.info(
                "Akamai 求解: %s(%s)%s",
                solved.outcome,
                solved.detail or "-",
                f" 步骤: {', '.join(solved.steps)}" if solved.steps else "",
            )

        if cdp_url:

            async def after_solver_async(page: Any) -> None:
                if solve_akamai:
                    logging.warning(
                        "cdp_url 走的是 Scrapling 异步路径, Akamai 求解器只支持同步页面, 本次不求解。"
                    )
                await wait_for_manual_verification_async(
                    lambda: page.content(),
                    challenge_wait_ms,
                    label=config["url"],
                    headful=headful,
                )
                if screenshot:
                    await page.screenshot(path=screenshot, full_page=True)
                if snapshot:
                    written = await capture_page_snapshot_async(page, Path(str(snapshot)))
                    logging.info("已保存页面快照 %s (%d 字节)", snapshot, written)

            kwargs["page_action"] = after_solver_async
        else:

            def after_solver_sync(page: Any) -> None:
                if solve_akamai:
                    record_akamai(
                        solve_akamai_page(
                            page,
                            target_url=config["url"],
                            timeout_ms=int(config.get("timeout_ms") or DEFAULT_TIMEOUT_MS),
                        )
                    )
                wait_for_manual_verification(
                    lambda: page.content(),
                    challenge_wait_ms,
                    label=config["url"],
                    headful=headful,
                )
                if screenshot:
                    page.screenshot(path=screenshot, full_page=True)
                if snapshot:
                    written = capture_page_snapshot(page, Path(str(snapshot)))
                    logging.info("已保存页面快照 %s (%d 字节)", snapshot, written)

            kwargs["page_action"] = after_solver_sync

    if cdp_url:
        kwargs["cdp_url"] = cdp_url
        return kwargs

    kwargs.update(
        {
            "headless": not config["headful"],
            "block_webrtc": bool(config.get("proxy")),
            "hide_canvas": config["hide_canvas"],
            "real_chrome": config["real_chrome"],
        }
    )
    for source, target in (
        ("proxy", "proxy"),
        ("locale", "locale"),
        ("timezone", "timezone_id"),
    ):
        if config.get(source):
            kwargs[target] = config[source]
    # 0.4.x 用每会话 executable_path；0.5.2 起改为构造时读取环境变量，
    # 不能再把这个关键字传进去，否则会被静默忽略。
    if not scrapling_uses_env_executable():
        brand_executable = browser_executable_for_config(config)
        if brand_executable:
            kwargs["executable_path"] = brand_executable
    if config.get("profile_dir"):
        kwargs["user_data_dir"] = str(Path(config["profile_dir"]) / "scrapling")
    return kwargs


def fetch_with_scrapling(config: dict[str, Any]) -> FetchResult:
    try:
        from scrapling.fetchers import StealthyFetcher
    except Exception as exc:
        raise EngineUnavailableError(
            "未安装 scrapling[fetchers]；请安装 requirements-stealth.txt 并运行 `scrapling install`。"
        ) from exc
    started = time.perf_counter()
    logging.info("使用 Scrapling Python API，代理=%s", redact_proxy(config.get("proxy")))
    kwargs = scrapling_kwargs(config)
    with scrapling_executable(scrapling_env_executable(config)):
        response = StealthyFetcher.fetch(config["url"], **kwargs)
    result = result_from_response("scrapling", config, response, started)
    for note in config.get("akamai_notes", []):
        if note not in result.notes:
            result.notes.append(note)
    # Scrapling 0.5 的 StealthyFetcher 内部使用 Patchright；升级到 0.6+ 时重新核对。
    append_identity_notes(
        result,
        control_plane="patchright",
        browser_channel=browser_channel_for_config(config),
        headful=bool(config.get("headful")),
        playwright_api="patchright",
    )
    return result


def free_local_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def read_cdp_websocket(port: int, timeout_sec: float = 30.0) -> str:
    """Read a local Chromium CDP endpoint while explicitly bypassing external proxies."""

    endpoint = f"http://127.0.0.1:{port}/json/version"
    opener = build_opener(ProxyHandler({}))
    deadline = time.monotonic() + timeout_sec
    last_error: Exception | None = None
    while time.monotonic() < deadline:
        try:
            with opener.open(endpoint, timeout=2) as response:
                payload = json.loads(response.read().decode("utf-8"))
            websocket = payload.get("webSocketDebuggerUrl")
            if isinstance(websocket, str) and websocket.startswith(("ws://", "wss://")):
                return websocket
        except Exception as exc:
            last_error = exc
            time.sleep(0.25)
    raise FetchError(f"CloakBrowser CDP 端点未就绪: {last_error}")


async def fetch_with_cloak_cdp_async(config: dict[str, Any]) -> FetchResult:
    try:
        from cloakbrowser import launch_async, launch_persistent_context_async
        from scrapling.fetchers import StealthyFetcher
    except Exception as exc:
        raise EngineUnavailableError(
            "层 3 不可用:需要层 2 的 scrapling[fetchers] 与 cloakbrowser；"
            "请安装 requirements-cloak.txt 并运行 `python -m cloakbrowser install`。"
        ) from exc

    started = time.perf_counter()
    port = free_local_port()
    launch_kwargs: dict[str, Any] = {
        "headless": not config["headful"],
        "proxy": config.get("proxy"),
        "args": [
            f"--remote-debugging-port={port}",
            "--remote-debugging-address=127.0.0.1",
        ],
        "geoip": config["geoip"],
        "humanize": config["humanize"],
    }
    if config.get("locale"):
        launch_kwargs["locale"] = config["locale"]
    if config.get("timezone"):
        launch_kwargs["timezone"] = config["timezone"]

    logging.info("启动 CloakBrowser 并通过本机 CDP 交给 Scrapling。")
    if config.get("profile_dir"):
        browser = await launch_persistent_context_async(
            str(Path(config["profile_dir"]) / "cloak"), **launch_kwargs
        )
    else:
        browser = await launch_async(**launch_kwargs)
    try:
        websocket = await asyncio.to_thread(read_cdp_websocket, port)
        response = await StealthyFetcher.async_fetch(
            config["url"], **scrapling_kwargs(config, cdp_url=websocket)
        )
        result = result_from_response("cloak-cdp", config, response, started)
        # CloakBrowser 只换引擎/指纹底座；驱动仍是 Scrapling 0.5 的 Patchright CDP。
        append_identity_notes(
            result,
            control_plane="patchright-over-cdp",
            browser_channel="cloak-chromium",
            headful=bool(config.get("headful")),
            playwright_api="patchright",
        )
        return result
    finally:
        try:
            await asyncio.wait_for(browser.close(), timeout=15)
        except Exception as exc:
            logging.warning("CloakBrowser 关闭阶段异常: %s", exc)


def fetch_with_cloak_cdp(config: dict[str, Any]) -> FetchResult:
    return asyncio.run(fetch_with_cloak_cdp_async(config))


# ---- 直接 CDP:nodriver(显式选择；auto 仅有头时作为后备)----
def nodriver_launch_kwargs(config: dict[str, Any]) -> dict[str, Any]:
    """Translate normalized config into nodriver launch options."""

    browser_args: list[str] = []
    if config.get("user_agent"):
        browser_args.append(f"--user-agent={config['user_agent']}")
    if config.get("locale"):
        browser_args.append(f"--lang={config['locale']}")
    kwargs: dict[str, Any] = {
        "headless": not bool(config.get("headful")),
        "browser_args": browser_args or None,
    }
    brand_executable = browser_executable_for_config(config)
    if brand_executable:
        kwargs["browser_executable_path"] = brand_executable
    if config.get("profile_dir"):
        kwargs["user_data_dir"] = str(Path(str(config["profile_dir"])) / "nodriver")
    return kwargs


async def wait_for_nodriver_ready(tab: Any, wait_until: str, timeout_ms: int) -> None:
    """Wait for the requested document readiness without enabling Runtime/Network domains."""

    if wait_until == "commit":
        return
    wanted = {"interactive", "complete"} if wait_until == "domcontentloaded" else {"complete"}
    deadline = time.monotonic() + timeout_ms / 1000
    while time.monotonic() < deadline:
        try:
            state = await tab.evaluate("document.readyState")
        except Exception as exc:
            raise FetchError(f"nodriver 读取 document.readyState 失败: {exc}") from exc
        if str(state) in wanted:
            return
        await asyncio.sleep(0.1)
    logging.warning("nodriver 等待 document.readyState=%s 超时，按当前页面继续。", wanted)


async def wait_for_nodriver_challenge(tab: Any, budget_ms: int) -> None:
    """Give a headed user time to clear a challenge without enabling extra CDP domains."""

    if budget_ms <= 0:
        return
    deadline = time.monotonic() + budget_ms / 1000
    last_log = 0.0
    while time.monotonic() < deadline:
        html = await tab.get_content()
        if not block_reasons(html):
            return
        now = time.monotonic()
        if now - last_log >= CHALLENGE_LOG_EVERY_SEC:
            logging.info("nodriver 仍在等待人工验证，剩余约 %d 秒。", int(deadline - now))
            last_log = now
        await asyncio.sleep(CHALLENGE_POLL_INTERVAL_SEC)


async def capture_nodriver_snapshot(tab: Any, uc: Any, target: Path) -> int:
    """Capture an MHTML snapshot through the already-attached CDP session."""

    # nodriver 的 CDP 命令使用 format_；返回值是序列化字符串，不是对象。
    snapshot = await tab.send(uc.cdp.page.capture_snapshot(format_="mhtml"))
    data = snapshot if isinstance(snapshot, str) else getattr(snapshot, "data", None)
    if data is None and isinstance(snapshot, Mapping):
        data = snapshot.get("data")
    if not data:
        raise FetchError("nodriver Page.captureSnapshot 返回空快照。")
    payload = str(data).encode("utf-8")
    atomic_write_bytes(target, payload)
    return len(payload)


def nodriver_cookie_records(cookies: Any) -> list[dict[str, Any]]:
    """Normalize nodriver CDP cookies for the shared Netscape jar writer."""

    records: list[dict[str, Any]] = []
    for cookie in cookies or ():
        records.append(
            {
                "name": getattr(cookie, "name", None),
                "value": getattr(cookie, "value", None),
                "domain": getattr(cookie, "domain", None),
                "path": getattr(cookie, "path", None),
                "expires": getattr(cookie, "expires", None),
                "secure": bool(getattr(cookie, "secure", False)),
                "httpOnly": bool(getattr(cookie, "http_only", False)),
            }
        )
    return records


async def fetch_with_nodriver_async(config: dict[str, Any]) -> FetchResult:
    """Render through nodriver's direct CDP control plane on system Chrome."""

    started = time.perf_counter()
    try:
        import nodriver as uc
    except Exception as exc:
        raise EngineUnavailableError(
            "未安装 nodriver；请先评估 AGPL-3.0，再安装 requirements-nodriver.txt。"
        ) from exc

    logging.info(
        "启动 nodriver(直接 CDP): headless=%s, proxy=%s",
        not bool(config.get("headful")),
        redact_proxy(config.get("proxy")),
    )
    browser = await uc.start(**nodriver_launch_kwargs(config))
    try:
        proxy = config.get("proxy")
        if proxy:
            # create_context 需要新建一个 window 作为宿主；headless 下 new_window=False
            # 且没有现存窗口时，Chrome 会报 "no browser is open"。
            tab = await browser.create_context(
                url=config["url"],
                proxy_server=str(proxy),
                new_window=True,
            )
        else:
            tab = await browser.get(config["url"])

        await wait_for_nodriver_ready(
            tab,
            str(config.get("wait_until") or DEFAULT_WAIT_UNTIL),
            int(config["timeout_ms"]),
        )
        if config.get("locale"):
            await tab.send(
                uc.cdp.emulation.set_locale_override(locale=str(config["locale"]))
            )
        if config.get("timezone"):
            await tab.send(
                uc.cdp.emulation.set_timezone_override(timezone_id=str(config["timezone"]))
            )
        if config.get("wait_selector"):
            try:
                await tab.select(
                    str(config["wait_selector"]),
                    timeout=int(config["timeout_ms"]) / 1000,
                )
            except Exception as exc:
                raise FetchError(f"nodriver 等待选择器失败: {exc}") from exc
        if config.get("post_wait_ms"):
            await asyncio.sleep(int(config["post_wait_ms"]) / 1000)
        if config.get("headful") and config.get("challenge_wait_ms"):
            await wait_for_nodriver_challenge(tab, int(config["challenge_wait_ms"]))
        if config.get("screenshot"):
            screenshot = Path(str(config["screenshot"]))
            screenshot.parent.mkdir(parents=True, exist_ok=True)
            await tab.save_screenshot(str(screenshot), format="png", full_page=True)
        if config.get("save_snapshot"):
            written = await capture_nodriver_snapshot(
                tab, uc, Path(str(config["save_snapshot"]))
            )
            logging.info("已保存页面快照 %s (%d 字节)", config["save_snapshot"], written)

        page_html = await tab.get_content()
        final_url = str(getattr(tab.target, "url", None) or config["url"])
        result = FetchResult(
            engine="nodriver",
            url=config["url"],
            final_url=final_url,
            status=None,
            html=page_html,
            elapsed_sec=round(time.perf_counter() - started, 3),
            title=extract_title(page_html),
            block_reasons=block_reasons(page_html),
            versions=package_versions(),
        )
        nodriver_executable = browser_executable_for_config(config)
        append_identity_notes(
            result,
            control_plane="direct-cdp",
            browser_channel=system_browser_channel(nodriver_executable),
            headful=bool(config.get("headful")),
        )
        if nodriver_executable:
            result.notes.append(f"browser_path:{nodriver_executable}")
        if config.get("save_cookies"):
            cookies = await browser.cookies.get_all()
            user_agent = await tab.evaluate("navigator.userAgent")
            export_cookies(
                config,
                nodriver_cookie_records(cookies),
                str(user_agent) if user_agent else config.get("user_agent"),
            )
        return result
    finally:
        try:
            browser.stop()
        except Exception as exc:  # pragma: no cover - 关闭失败不应遮蔽抓取结果
            logging.warning("nodriver 关闭阶段异常: %s", exc)


def fetch_with_nodriver(config: dict[str, Any]) -> FetchResult:
    """Run the async nodriver engine in the synchronous worker process."""

    try:
        import nodriver as uc
    except Exception as exc:
        raise EngineUnavailableError(
            "未安装 nodriver；请先评估 AGPL-3.0，再安装 requirements-nodriver.txt。"
        ) from exc
    return uc.loop().run_until_complete(fetch_with_nodriver_async(config))


@contextmanager
def local_cdp_env() -> Iterator[None]:
    """让连本地调试端口的请求绕过全局代理。

    整机走代理的环境常设 ``HTTP_PROXY`` / ``HTTPS_PROXY``。Playwright 的
    ``connect_over_cdp`` 会用这些变量去请求 ``127.0.0.1`` 上的调试端口, 于是本地
    请求被送去代理, 拿到 400 “This does not look like a DevTools server”。
    这里临时给 ``NO_PROXY`` 补上本地地址, 退出时还原。
    """

    keys = ("NO_PROXY", "no_proxy")
    saved = {key: os.environ.get(key) for key in keys}
    local = "127.0.0.1,localhost"
    for key in keys:
        current = os.environ.get(key, "")
        os.environ[key] = f"{current},{local}" if current else local
    try:
        yield
    finally:
        for key, value in saved.items():
            if value is None:
                os.environ.pop(key, None)
            else:
                os.environ[key] = value


def _navigation_status(page: Any) -> int | None:
    """Read the HTTP status of the tab's main document from the navigation timing.

    An attached tab was loaded by the browser itself, so there is no response
    object to ask; the navigation entry keeps the status code.
    """

    try:
        value = page.evaluate(
            "() => performance.getEntriesByType('navigation')[0]?.responseStatus ?? null"
        )
    except Exception:
        return None
    return int(value) if isinstance(value, int) and value > 0 else None


def fetch_with_cdp_attach(config: dict[str, Any]) -> FetchResult:
    """Attach to a browser the user already started and read a rendered page.

    Why this route exists: some sites only let *that* browser through — its
    profile, its cookies, its clearance and its network path (VPN, proxy rules)
    are part of the allow decision. A self-launched browser starts with none of
    them, so it gets refused while the user's own window works.

    The browser is **not ours**: we attach, read, and disconnect. We never close
    it, never navigate it unless the caller asked for it, and never touch its
    profile directory.
    """

    cdp_url = str(config.get("cdp_url") or "").strip()
    if not cdp_url:
        raise FetchError(
            "cdp-attach 需要 --cdp-url；请用带 --remote-debugging-port 启动浏览器后传入它的地址。"
        )
    url = str(config["url"])
    started = time.perf_counter()
    api = str(config.get("playwright_api") or DEFAULT_PLAYWRIGHT_API)
    factory = load_playwright_factory(api if api != DEFAULT_PLAYWRIGHT_API else "playwright")
    notes: list[str] = [f"cdp_endpoint:{cdp_url}"]
    render: RenderSignal | None = None
    html = ""
    title: str | None = None
    final_url = url
    with local_cdp_env(), factory() as driver:
        connected = driver.chromium.connect_over_cdp(cdp_url)
        try:
            pages = [page for context in connected.contexts for page in context.pages]
            logging.info("接管浏览器 %s: 可见标签 %d 个", cdp_url, len(pages))
            page = pick_rendered_page(pages, url)
            if page is None:
                if not config.get("cdp_navigate"):
                    opened = ", ".join(str(item.url)[:80] for item in pages[:5])
                    raise FetchError(
                        "cdp-attach: 接管到的浏览器里没有目标页标签"
                        f"(已打开: {opened or '无'})。"
                        "请先在那个浏览器里打开目标 URL(让站点自己放行),"
                        "或加 --cdp-navigate 让它去导航——注意导航会在挑战窗口里带上调试会话。"
                    )
                candidates = [
                    item
                    for item in pages
                    if str(getattr(item, "url", "")).startswith(("http://", "https://"))
                ]
                if not candidates:
                    raise FetchError("cdp-attach: 接管到的浏览器里没有可导航的标签页。")
                page = candidates[0]
                logging.info("cdp-attach: 用 --cdp-navigate 导航 %s -> %s", page.url, url)
                page.goto(url, wait_until="domcontentloaded", timeout=int(config["timeout_ms"]))
            notes.append(f"attached_tab:{str(page.url)[:200]}")
            status = _navigation_status(page)
            render = wait_for_rendered_page(
                page,
                budget_ms=int(config.get("render_timeout_ms") or DEFAULT_RENDER_TIMEOUT_MS),
                expect_texts=tuple(config.get("expect_texts") or ()),
                min_wait_ms=int(config.get("render_min_ms") or 0),
            )
            html = render.html
            title = render.title
            final_url = str(page.url)
            if config.get("screenshot"):
                page.screenshot(path=config["screenshot"], full_page=False)
            if config.get("save_cookies"):
                cookies = [cookie for context in connected.contexts for cookie in context.cookies()]
                write_cookie_jar(config["save_cookies"], cookies)
        finally:
            # 只断开连接, 不关用户的浏览器: 它不是我们启动的。
            try:
                connected.close()
            except Exception:
                pass
    reasons = list(block_reasons(html))
    if render is not None and render.state == STATE_ERROR:
        reasons.append("site_error_shell")
    result = FetchResult(
        engine="cdp-attach",
        url=url,
        final_url=final_url,
        status=status,
        html=html,
        elapsed_sec=round(time.perf_counter() - started, 3),
        title=title,
        block_reasons=reasons,
        versions=package_versions(),
    )
    append_identity_notes(
        result,
        control_plane="cdp-attach",
        browser_channel="user-session",
        headful=True,
    )
    result.notes.extend(notes)
    result.notes.append("browser_owned:false")
    return result


def fetch_with_chrome_late(config: dict[str, Any]) -> FetchResult:
    """Load the page first, then attach once and read the rendered DOM.

    The browser is launched by this engine and is reclaimed on every exit path:
    the process tree it started is terminated and its temporary profile removed.
    """

    started = time.perf_counter()
    url = config["url"]
    brand = resolve_browser_brand(config.get("browser_brand"))
    executable = find_system_browser(
        config.get("executable_path"), brand=config.get("browser_brand")
    )
    if not executable:
        raise EngineUnavailableError(
            "chrome-late 不可用:未找到系统 Chrome/Chromium/Edge"
            + (f"(--browser-brand {brand} 指定的 {brand} 未安装)" if brand != "auto" else "")
            + "；请安装浏览器、用 --executable-path 指定路径，或用 --browser-brand 换品牌。"
        )
    if os.name != "nt" and not (os.environ.get("DISPLAY") or os.environ.get("WAYLAND_DISPLAY")):
        raise EngineUnavailableError(
            "chrome-late 需要有头环境(Linux 需 DISPLAY 或 Xvfb)；无显示环境请改用其他引擎。"
        )
    try:
        proxy = proxy_server_value(config.get("proxy"))
    except ChromeLateError as exc:
        raise FetchError(str(exc)) from exc

    port = free_local_port()
    profile_dir = Path(tempfile.mkdtemp(prefix="chrome-late-"))
    browser = None
    akamai_notes: list[str] = []
    launched_at = time.perf_counter()
    render: RenderSignal | None = None
    try:
        stale = sweep_stale_profiles()
        if stale:
            logging.info("清理上一轮遗留的浏览器 profile: %s", ", ".join(stale))
        args = build_launch_args(
            executable=executable,
            port=port,
            user_data_dir=str(profile_dir),
            url=url,
            proxy=proxy,
        )
        logging.info(
            "启动系统浏览器并等待站点挑战跑完(不接调试器)，之后晚接入读取: %s (brand=%s)",
            executable,
            brand,
        )
        browser = OwnedBrowserProcess.launch(args)
        signal_info = wait_for_page_ready(
            port,
            target_url=url,
            min_settle_ms=int(config.get("settle_ms") or DEFAULT_SETTLE_MS),
            max_wait_ms=int(config["timeout_ms"]),
        )
        if signal_info.state == STATE_BLOCKED:
            logging.info(
                "页面标题已表明请求被拒(%s)，提前结束等待。", signal_info.title
            )
        elif not signal_info.ready:
            logging.info(
                "等待到可用标题(等 %d ms)，仍按晚接入读取已渲染内容。", signal_info.waited_ms
            )
        factory = load_playwright_factory(config["playwright_api"])
        with local_cdp_env(), factory() as driver:
            connected = driver.chromium.connect_over_cdp(f"http://127.0.0.1:{port}")
            try:
                pages = [page for context in connected.contexts for page in context.pages]
                if not pages:
                    raise FetchError("chrome-late: 晚接入后没有可用页面。")
                page = pick_rendered_page(pages, url)
                if page is None:
                    opened = ", ".join(str(item.url) for item in pages[:5])
                    raise FetchError(
                        f"chrome-late: 晚接入后找不到目标页面(已打开的标签: {opened})。"
                    )
                # 晚接入之后页面仍是挑战页时, 才有"本地解 PoW"这条路可走:
                # 挑战窗口已经过去, 这时再提交答案不会暴露更多痕迹。
                if config.get("solve_akamai"):
                    solved = solve_akamai_page(
                        page,
                        target_url=url,
                        timeout_ms=int(config.get("timeout_ms") or DEFAULT_TIMEOUT_MS),
                    )
                    akamai_notes.append(f"akamai:{solved.outcome}")
                    if solved.detail:
                        akamai_notes.append(f"akamai_detail:{solved.detail}")
                    for step in solved.steps:
                        akamai_notes.append(f"akamai_step:{step}")
                    logging.info(
                        "Akamai 求解: %s(%s)", solved.outcome, solved.detail or "-"
                    )
                render = wait_for_rendered_page(
                    page,
                    budget_ms=int(
                        config.get("render_timeout_ms") or DEFAULT_RENDER_TIMEOUT_MS
                    ),
                    expect_texts=tuple(config.get("expect_texts") or ()),
                    min_wait_ms=int(config.get("render_min_ms") or 0),
                )
                html = render.html
                title = render.title
                final_url = page.url
                if config.get("screenshot"):
                    page.screenshot(path=config["screenshot"], full_page=False)
                if config.get("save_cookies"):
                    cookies = [cookie for context in connected.contexts for cookie in context.cookies()]
                    write_cookie_jar(config["save_cookies"], cookies)
            finally:
                connected.close()
    finally:
        if browser is not None:
            browser.close()
        shutil.rmtree(profile_dir, ignore_errors=True)

    reasons = list(block_reasons(html))
    if render is not None and render.state == STATE_ERROR:
        reasons.append("site_error_shell")
    result = FetchResult(
        engine="chrome-late",
        url=url,
        final_url=final_url,
        status=None,
        html=html,
        elapsed_sec=time.perf_counter() - started,
        title=title,
        block_reasons=reasons,
    )
    result.notes.extend(
        [
            "control_plane:late-cdp-attach",
            f"browser_channel:{system_browser_channel(executable)}({Path(executable).name})",
            f"browser_path:{executable}",
            "headless:false",
            f"settle_ms:{int(config.get('settle_ms') or DEFAULT_SETTLE_MS)}",
            f"ready:{str(signal_info.ready).lower()}",
            f"pre_attach_state:{signal_info.state}",
            f"final_state:{render.state if render else 'unknown'}",
            f"ready_state:{render.ready_state if render else ''}",
            f"render_html_bytes:{len(html.encode('utf-8', errors='replace')) if render else 0}",
            f"render_text_chars:{render.text_chars if render else 0}",
            f"attach_delay_ms:{int((time.perf_counter() - launched_at) * 1000)}",
            f"render_wait_ms:{render.waited_ms if render else 0}",
        ]
    )
    result.notes.extend(akamai_notes)
    return result


def scrapling_cli_extract_command() -> str:
    """Return the CLI subcommand matching the installed Scrapling release."""

    return "fetch" if scrapling_uses_env_executable() else "stealthy-fetch"


def fetch_with_scrapling_cli(config: dict[str, Any], worker_dir: Path) -> FetchResult:
    executable = shutil.which("scrapling")
    if not executable:
        raise EngineUnavailableError("未找到 scrapling CLI；该引擎仅用于排障。")
    started = time.perf_counter()
    output = worker_dir / "cli.html"
    command = [
        executable,
        "extract",
        scrapling_cli_extract_command(),
        "--solve-cloudflare",
        "--timeout",
        str(config["timeout_ms"]),
    ]
    command.append("--no-headless" if config["headful"] else "--headless")
    if config.get("proxy"):
        command.extend(["--proxy", config["proxy"]])
    if config.get("wait_selector"):
        command.extend(["--wait-selector", config["wait_selector"]])
    if config.get("locale"):
        command.extend(["--locale", config["locale"]])
    if config["real_chrome"]:
        command.append("--real-chrome")
    env = os.environ.copy()
    if config.get("executable_path"):
        if scrapling_uses_env_executable():
            env[SCRAPLING_EXECUTABLE_ENV] = str(config["executable_path"])
        else:
            command.extend(["--executable-path", str(config["executable_path"])])
    command.extend([config["url"], str(output)])
    process = subprocess.run(
        command,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=config["timeout_ms"] / 1000 + 45,
        env=env,
    )
    if process.returncode != 0:
        sanitized = process.stdout.replace(
            config.get("proxy") or "\0", redact_proxy(config.get("proxy")) or ""
        )
        raise FetchError(f"Scrapling CLI exit={process.returncode}: {sanitized[-4000:]}")
    if not output.exists():
        raise FetchError("Scrapling CLI 未生成输出文件。")
    page_html = output.read_text(encoding="utf-8", errors="replace")
    return FetchResult(
        engine="scrapling-cli",
        url=config["url"],
        final_url=None,
        status=None,
        html=page_html,
        elapsed_sec=round(time.perf_counter() - started, 3),
        title=extract_title(page_html),
        block_reasons=block_reasons(page_html),
        versions=package_versions(),
    )


def write_worker_result(worker_dir: Path, result: FetchResult) -> None:
    atomic_write_text(worker_dir / "page.html", result.html)
    metadata = asdict(result)
    metadata.pop("html")
    atomic_write_text(
        worker_dir / "result.json", json.dumps(metadata, ensure_ascii=False, indent=2)
    )


def run_engine(
    engine: str, config: dict[str, Any], worker_dir: Path
) -> FetchResult:
    """Dispatch one engine by name inside its isolated worker process."""

    if engine == "static":
        return fetch_with_static(config)
    if engine == "playwright":
        return fetch_with_playwright(config)
    if engine == "scrapling":
        return fetch_with_scrapling(config)
    if engine == "cloak-cdp":
        return fetch_with_cloak_cdp(config)
    if engine == "nodriver":
        return fetch_with_nodriver(config)
    if engine == "chrome-late":
        return fetch_with_chrome_late(config)
    if engine == "cdp-attach":
        return fetch_with_cdp_attach(config)
    if engine == "scrapling-cli":
        return fetch_with_scrapling_cli(config, worker_dir)
    raise FetchError(f"未知引擎: {engine}")


def worker_main(engine: str, config_path: Path, worker_dir: Path) -> int:
    worker_dir.mkdir(parents=True, exist_ok=True)
    config = json.loads(config_path.read_text(encoding="utf-8"))
    try:
        result = run_engine(engine, config, worker_dir)
        write_worker_result(worker_dir, result)
        return 0
    except Exception as exc:
        atomic_write_text(
            worker_dir / "error.json",
            json.dumps(
                {"engine": engine, "error": f"{type(exc).__name__}: {exc}"},
                ensure_ascii=False,
                indent=2,
            ),
        )
        logging.exception("%s 失败", engine)
        return 1


def terminate_process_tree(process: subprocess.Popen[str]) -> None:
    """Terminate a timed-out worker and every browser process it spawned."""

    if process.poll() is not None:
        return
    if os.name == "nt":
        subprocess.run(
            ["taskkill", "/PID", str(process.pid), "/T", "/F"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            check=False,
        )
        return
    try:
        os.killpg(process.pid, signal.SIGTERM)
        process.wait(timeout=5)
    except (ProcessLookupError, subprocess.TimeoutExpired):
        try:
            os.killpg(process.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass


def run_isolated_engine(engine: str, config: dict[str, Any], wall_timeout_ms: int) -> FetchResult:
    """Run one engine in a subprocess so its hard timeout is enforceable."""

    with tempfile.TemporaryDirectory(prefix=f"resilient-fetch-{engine}-") as temporary:
        worker_dir = Path(temporary)
        config_path = worker_dir / "config.json"
        atomic_write_text(config_path, json.dumps(config, ensure_ascii=False))
        command = [
            sys.executable,
            str(Path(__file__).resolve()),
            "--worker-engine",
            engine,
            "--worker-config",
            str(config_path),
            "--worker-dir",
            str(worker_dir),
        ]
        popen_kwargs: dict[str, Any] = {
            "stdout": subprocess.PIPE,
            "stderr": subprocess.STDOUT,
            "text": True,
            "encoding": "utf-8",
            "errors": "replace",
        }
        if os.name == "nt":
            popen_kwargs["creationflags"] = subprocess.CREATE_NEW_PROCESS_GROUP
        else:
            popen_kwargs["start_new_session"] = True
        process = subprocess.Popen(command, **popen_kwargs)
        try:
            stdout, _ = process.communicate(timeout=wall_timeout_ms / 1000)
        except subprocess.TimeoutExpired as exc:
            terminate_process_tree(process)
            raise FetchError(
                f"{engine} 超过硬超时 {wall_timeout_ms}ms，已终止浏览器进程树。"
            ) from exc

        result_path = worker_dir / "result.json"
        if process.returncode != 0 or not result_path.exists():
            error_path = worker_dir / "error.json"
            error = "worker 未返回错误详情"
            if error_path.exists():
                error = json.loads(error_path.read_text(encoding="utf-8")).get("error", error)
            sanitized = stdout.replace(
                config.get("proxy") or "\0", redact_proxy(config.get("proxy")) or ""
            )
            if sanitized.strip():
                logging.debug("%s worker 输出:\n%s", engine, sanitized[-6000:])
            raise FetchError(f"{engine}: {error}")

        metadata = json.loads(result_path.read_text(encoding="utf-8"))
        page_html = (worker_dir / "page.html").read_text(encoding="utf-8", errors="replace")
        return FetchResult(html=page_html, **metadata)


def save_success(
    result: FetchResult,
    out: Path,
    attempts: list[dict[str, Any]],
    proxy: str | None = None,
) -> None:
    atomic_write_text(out, result.html)
    encoded = result.html.encode("utf-8", errors="replace")
    metadata = asdict(result)
    metadata.pop("html")
    metadata.update(
        {
            "saved_to": str(out.resolve()),
            "bytes_utf8": len(encoded),
            "sha256": hashlib.sha256(encoded).hexdigest(),
            # 实际出口（含 --discover-proxy 自己发现的）：调用方要能核对走的是直连还是代理。
            "proxy": proxy,
            "attempts": attempts,
        }
    )
    atomic_write_text(
        out.with_suffix(out.suffix + ".meta.json"),
        json.dumps(metadata, ensure_ascii=False, indent=2),
    )


@dataclass(frozen=True)
class EngineAvailability:
    """Describe whether one engine can run in the current interpreter environment."""

    ok: bool
    detail: str
    missing: tuple[str, ...] = ()

    def reason(self) -> str:
        """Render a human-readable explanation including missing dependencies."""

        if self.missing:
            return f"{self.detail}(缺失: {', '.join(self.missing)})"
        return self.detail


@dataclass(frozen=True)
class EngineSpec:
    """Declare one engine's capability level and its dependency probe."""

    name: str
    level: int
    capabilities: frozenset[str]
    requires: tuple[str, ...]
    probe: Callable[[], EngineAvailability]
    in_auto: bool = True
    # auto 的尝试顺序与能力层号分开: nodriver 能力上仍是渲染层，但作为控制面
    # 备用应排在其他引擎之后。未填写时按 level * 10 兼容旧定义。
    order: int = 0
    auto_requires_headful: bool = False


def curl_cffi_available() -> bool:
    """Report whether the recommended layer-0 enhancement (socks proxy and TLS disguise) is installed."""

    return importlib.util.find_spec("curl_cffi") is not None


def curl_cffi_impersonate_targets() -> tuple[str, ...]:
    """Return the impersonate targets this curl_cffi offers, or empty when unavailable."""

    if not curl_cffi_available():
        return ()
    try:
        from curl_cffi import requests as curl_requests
    except Exception:
        return ()
    try:
        return tuple(sorted(item.value for item in curl_requests.BrowserType))
    except Exception:
        return ()


def default_impersonate_target() -> str:
    """Prefer the documented target, else the newest chrome profile this curl_cffi offers."""

    targets = curl_cffi_impersonate_targets()
    if not targets or DEFAULT_IMPERSONATE_TARGET in targets:
        return DEFAULT_IMPERSONATE_TARGET
    chrome = [name for name in targets if re.fullmatch(r"chrome\d+", name)]
    if not chrome:
        return DEFAULT_IMPERSONATE_TARGET
    return max(chrome, key=lambda name: int(name.removeprefix("chrome")))


def validate_impersonate(target: str | None) -> None:
    """Reject a TLS-disguise request this interpreter cannot honour."""

    if not target:
        return
    if not curl_cffi_available():
        raise ValueError(
            f"--impersonate {target} 需要 curl_cffi(层 0 的 TLS/HTTP2 伪装)；"
            "请安装 curl_cffi(推荐)，或去掉该参数改用浏览器引擎。"
        )
    known = curl_cffi_impersonate_targets()
    if known and target not in known:
        preview = ", ".join(known[:6])
        raise ValueError(
            f"未知 impersonate 目标: {target}；本机 curl_cffi 可用目标示例: {preview} …"
        )


def validate_identity_headers(user_agent: str | None, referer: str | None) -> None:
    """Reject identity header values that are malformed or could inject extra headers."""

    if user_agent is not None and (not user_agent.strip() or "\n" in user_agent or "\r" in user_agent):
        raise ValueError("user_agent 不能为空或包含换行符。")
    if referer:
        parsed = urlparse(referer)
        if parsed.scheme not in {"http", "https"} or not parsed.netloc:
            raise ValueError("referer 必须是完整的 http(s) URL；要显式不发 Referer 请传空串。")


def probe_static() -> EngineAvailability:
    """Report the stdlib HTTP engine, which works without any third-party package."""

    optional = (
        ""
        if curl_cffi_available()
        else "；未安装 curl_cffi(推荐: socks5 代理与 --impersonate 的 TLS/HTTP2 伪装不可用)"
    )
    return EngineAvailability(True, f"stdlib HTTP 直连可用{optional}")


def playwright_api_name() -> str | None:
    """Return the stealth-flavoured fork when present, else plain Playwright."""

    for name in ("patchright", "playwright"):
        if importlib.util.find_spec(name) is not None:
            return name
    return None


def resolve_playwright_api(requested: str = DEFAULT_PLAYWRIGHT_API) -> str | None:
    """Resolve the layer-1 API, honouring an explicit Playwright/Patchright choice."""

    if requested not in PLAYWRIGHT_API_CHOICES:
        raise ValueError(
            f"未知 playwright_api: {requested} (可选: {', '.join(PLAYWRIGHT_API_CHOICES)})"
        )
    if requested == "auto":
        return playwright_api_name()
    return requested if importlib.util.find_spec(requested) is not None else None


def probe_playwright() -> EngineAvailability:
    """Report the rendering engine and the API that ``auto`` would resolve to."""

    if playwright_api_name() is None:
        return EngineAvailability(False, "未安装 playwright/patchright", ("playwright", "patchright"))
    installed = [
        name for name in ("patchright", "playwright") if importlib.util.find_spec(name) is not None
    ]
    versions = package_versions()
    detail = ", ".join(f"{name} {versions.get(name, '?')}" for name in installed)
    resolved = resolve_playwright_api()
    return EngineAvailability(True, f"{detail}；auto 解析为 {resolved}(仅渲染，不求解挑战)")


def probe_cdp_attach() -> EngineAvailability:
    """Report the attach engine, which drives a browser the user already started."""

    if playwright_api_name() is None:
        return EngineAvailability(False, "未安装 playwright/patchright", ("playwright", "patchright"))
    versions = package_versions()
    detail = ", ".join(
        f"{name} {versions.get(name, '?')}"
        for name in ("patchright", "playwright")
        if importlib.util.find_spec(name) is not None
    )
    return EngineAvailability(True, f"{detail}；可接管已开着的浏览器(需 --cdp-url)")


def probe_scrapling() -> EngineAvailability:
    """Report the anti-detect engine that solves Cloudflare/Turnstile challenges."""

    if importlib.util.find_spec("scrapling") is None:
        return EngineAvailability(False, "未安装 scrapling", ("scrapling[fetchers]",))
    try:
        from scrapling.fetchers import StealthyFetcher  # noqa: F401
    except Exception as exc:
        return EngineAvailability(False, f"StealthyFetcher 不可导入: {exc}", ("scrapling[fetchers]",))
    return EngineAvailability(True, "StealthyFetcher 可导入")


def probe_cloak_cdp() -> EngineAvailability:
    """Report the CloakBrowser fingerprint base, which still needs layer 2 to drive pages."""

    layer_two = probe_scrapling()
    if not layer_two.ok:
        return EngineAvailability(False, f"层 2 未就绪: {layer_two.detail}", ("scrapling[fetchers]",))
    if importlib.util.find_spec("cloakbrowser") is None:
        return EngineAvailability(False, "未安装 cloakbrowser", ("cloakbrowser",))
    return EngineAvailability(True, "cloakbrowser + StealthyFetcher 就绪")


def probe_nodriver() -> EngineAvailability:
    """Report the optional direct-CDP engine and its system-Chrome requirement."""

    if importlib.util.find_spec("nodriver") is None:
        return EngineAvailability(
            False,
            "未安装 nodriver(可选，AGPL-3.0；直接 CDP，不下载浏览器)",
            ("nodriver",),
        )
    detail = "nodriver 已安装(直接 CDP，复用系统 Chrome；建议 --headful)"
    return EngineAvailability(True, detail)


def probe_scrapling_cli() -> EngineAvailability:
    """Report the CLI entry point, which only exists for PATH/安装排障."""

    executable = shutil.which("scrapling")
    if not executable:
        return EngineAvailability(False, "未在 PATH 找到 scrapling CLI", ("scrapling 命令",))
    return EngineAvailability(True, executable)


def probe_chrome_late() -> EngineAvailability:
    """Report whether the late-attach engine can run on this machine."""

    executable = find_system_browser()
    if not executable:
        return EngineAvailability(False, "未找到系统 Chrome/Chromium/Edge", ("系统浏览器",))
    if os.name != "nt" and not (os.environ.get("DISPLAY") or os.environ.get("WAYLAND_DISPLAY")):
        return EngineAvailability(False, "无显示环境(需 DISPLAY 或 Xvfb)", ("显示环境",))
    if resolve_playwright_api(DEFAULT_PLAYWRIGHT_API) is None:
        return EngineAvailability(
            False, "未安装 playwright/patchright(晚接入需要它连接 CDP)", ("playwright|patchright",)
        )
    return EngineAvailability(True, f"系统浏览器 {Path(executable).name} + 晚接入可用")


ENGINES: dict[str, EngineSpec] = {
    spec.name: spec
    for spec in (
        EngineSpec("static", 0, frozenset({CAP_HTTP}), (), probe_static),
        EngineSpec(
            "playwright",
            1,
            frozenset({CAP_HTTP, CAP_RENDER}),
            ("playwright|patchright",),
            probe_playwright,
        ),
        EngineSpec(
            "scrapling", 2, frozenset({CAP_RENDER, CAP_SOLVE}), ("scrapling[fetchers]",), probe_scrapling
        ),
        EngineSpec(
            "cloak-cdp",
            3,
            frozenset({CAP_RENDER, CAP_SOLVE, CAP_CDP}),
            ("cloakbrowser",),
            probe_cloak_cdp,
            in_auto=False,
        ),
        EngineSpec(
            "nodriver",
            1,
            frozenset({CAP_HTTP, CAP_RENDER, CAP_DIRECT_CDP}),
            ("nodriver",),
            probe_nodriver,
            order=40,
            auto_requires_headful=True,
        ),
        EngineSpec(
            "scrapling-cli",
            3,
            frozenset({CAP_RENDER, CAP_SOLVE}),
            ("scrapling 命令",),
            probe_scrapling_cli,
            in_auto=False,
        ),
        EngineSpec(
            "chrome-late",
            1,
            frozenset({CAP_HTTP, CAP_RENDER, CAP_DIRECT_CDP, CAP_LATE_CDP}),
            ("playwright|patchright", "系统 Chrome/Chromium/Edge"),
            probe_chrome_late,
            in_auto=False,
        ),
        EngineSpec(
            "cdp-attach",
            1,
            frozenset({CAP_HTTP, CAP_RENDER, CAP_CDP}),
            ("playwright|patchright",),
            probe_cdp_attach,
            in_auto=False,
        ),
    )
}

ENGINE_CHOICES = (
    "auto",
    "static",
    "playwright",
    "scrapling",
    "cloak-cdp",
    "nodriver",
    "chrome-late",
    "cdp-attach",
    "scrapling-cli",
)
WORKER_ENGINE_CHOICES = tuple(name for name in ENGINE_CHOICES if name != "auto")

_AVAILABILITY_CACHE: dict[str, EngineAvailability] = {}


def engine_availability(name: str) -> EngineAvailability:
    """Probe one engine once per process; probing never raises."""

    if name not in ENGINES:
        raise ValueError(f"未知引擎: {name}")
    cached = _AVAILABILITY_CACHE.get(name)
    if cached is None:
        try:
            cached = ENGINES[name].probe()
        except Exception as exc:  # 探测失败按不可用处理，不中断升档
            cached = EngineAvailability(False, f"探测失败: {exc}", ())
        _AVAILABILITY_CACHE[name] = cached
    return cached


def reset_availability_cache() -> None:
    """Forget cached probe results (tests and long-lived callers)."""

    _AVAILABILITY_CACHE.clear()


def engine_capabilities(selected: str) -> frozenset[str]:
    """Return the capability union an explicit engine or an ``auto`` run can reach."""

    if selected != "auto":
        return ENGINES[selected].capabilities
    reachable = [name for name in available_engines() if ENGINES[name].in_auto]
    if not reachable:  # 无可用引擎时按全部声明能力校验，保持旧告警口径
        reachable = [spec.name for spec in ENGINES.values() if spec.in_auto]
    capabilities: set[str] = set()
    for name in reachable:
        capabilities |= ENGINES[name].capabilities
    return frozenset(capabilities)


def engine_order(selected: str, *, headful: bool = False, skip_static: bool = False) -> list[str]:
    """List engines to try: explicit selection stays strict, ``auto`` upgrades by order.

    ``auto`` 的顺序不是单纯按层号从低到高，而是按"能不能白跑一趟"排：

    - ``static`` 永远排最前：零成本的 HTTP 尝试，成了就不用开浏览器。
      ``skip_static=True`` 时跳过它（``render=always`` 要求 DOM 已执行 JS，
      先用 static 只会拿到未水合的壳）。
    - 装了带挑战求解的引擎（``scrapling``）时，浏览器段直接从求解引擎起步。
      纯渲染层（playwright）是求解引擎的子集能力，遇到挑战页必然过不去，
      先试它只会多花一次浏览器往返。纯渲染引擎不删掉，留在后面当求解引擎真出
      问题时的兜底。
    - ``cloak-cdp`` 现在默认不参与 auto：它不是常用层，依赖也不再默认推荐。
      需要时用 ``--engine cloak-cdp`` 显式指定。
    - 没有求解引擎时维持原样：按层号从低到高逐级尝试。
    """

    if selected != "auto":
        return [selected]
    usable = [
        name
        for name in available_engines()
        if ENGINES[name].in_auto
        and (headful or not ENGINES[name].auto_requires_headful)
        and not (skip_static and name == "static")
    ]
    static_first = [name for name in usable if name == "static"]
    browsers = [name for name in usable if name != "static"]
    if any(CAP_SOLVE in ENGINES[name].capabilities for name in browsers):
        browsers = [
            name for name in browsers if CAP_SOLVE in ENGINES[name].capabilities
        ] + [
            name for name in browsers if CAP_SOLVE not in ENGINES[name].capabilities
        ]
    return static_first + browsers


def available_engines() -> tuple[str, ...]:
    """List installed engines from the lowest capability order up."""

    return tuple(
        spec.name
        for spec in sorted(
            ENGINES.values(), key=lambda item: (item.order or item.level * 10, item.name)
        )
        if engine_availability(spec.name).ok
    )


def attempt_kind(reasons: Sequence[str], error: str | None) -> str:
    """Classify a failed attempt so callers can tell missing deps from real blocks."""

    if error is not None:
        return KIND_UNAVAILABLE if UNAVAILABLE_ERROR_MARKER in error else KIND_RUNTIME
    blockers = [reason for reason in reasons if not reason.startswith("content_too_short")]
    return KIND_BLOCKED if blockers else KIND_EMPTY


def auto_stop_reason(result: FetchResult) -> str | None:
    """Explain why auto should stop instead of trying another engine.

    - ``terminal_block``: the exit is refused outright; another engine cannot change it.
    - ``terminal_status``: 404/410 is a resource-level answer; another engine cannot change it.
    """

    if is_terminal_block(result.block_reasons):
        return "terminal_block"
    if result.status in TERMINAL_STATUS_CODES and not result.block_reasons:
        return "terminal_status"
    return None


def stops_auto_escalation(result: FetchResult) -> bool:
    """Tell whether a server response makes further engine upgrades pointless.

    404/410 是资源级结论；终局封禁是出口级结论。两者都不该继续换引擎。
    正文若仍带可解挑战特征，说明状态码可能来自拦截层，仍应继续升档。
    """

    return auto_stop_reason(result) is not None


def accepts_by_content(result: FetchResult, byte_count: int, expected_texts: list[str]) -> bool:
    """Tell whether a 4xx response may be accepted because its body is verified content.

    站点用 403 拒绝可疑请求却仍下发完整正文时，正文侧不会有任何拦截信号；这时只有调用方
    自己断言过正文、且正文达到正常页面量级，才把状态码当作告警而不是失败。
    """

    return (
        result.status in SOFT_STATUS_CODES
        and bool(expected_texts)
        and byte_count >= SOFT_STATUS_MIN_BYTES
        and extract_title(result.html) is not None
    )


def validation_reasons(result: FetchResult, min_bytes: int, expected_texts: list[str]) -> list[str]:
    reasons = list(result.block_reasons)
    byte_count = len(result.html.encode("utf-8", errors="replace"))
    if byte_count < min_bytes:
        reasons.append(f"content_too_short:{byte_count}")
    for expected in expected_texts:
        if expected not in result.html:
            reasons.append(f"missing_expected_text:{expected}")
    if result.status is None or result.status < 400:
        return reasons
    if not reasons and accepts_by_content(result, byte_count, expected_texts):
        note = f"http_status:{result.status}:accepted_by_content"
        if note not in result.notes:
            result.notes.append(note)
        logging.warning(
            "HTTP %s 但正文通过内容校验(%s 字节，期望文本全部命中): 站点可能对可疑请求回错误状态码"
            "却仍下发正文，按可用内容接受，不再为此升档；状态码保留在 meta 的 status/notes。"
            "这类正文可能尚未水合(样式/懒加载图片未就绪)，需要完整客户端渲染时显式指定更高层引擎。",
            result.status,
            byte_count,
        )
        return []
    return [*reasons, f"http_status:{result.status}"]


def validate_options(options: FetchOptions) -> None:
    parsed = urlparse(options.url.strip())
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        raise ValueError("url 必须是完整的 HTTP(S) URL。")
    if options.engine not in ENGINE_CHOICES:
        raise ValueError(f"未知 engine: {options.engine} (可选: {', '.join(ENGINE_CHOICES)})")
    if options.skip_static and options.engine == "static":
        raise ValueError("--skip-static 不能与显式 --engine static 同用；要不跑 static 请改用 auto 或浏览器引擎。")
    if options.wait_until not in WAIT_UNTIL_CHOICES:
        raise ValueError(
            f"未知 wait_until: {options.wait_until} (可选: {', '.join(WAIT_UNTIL_CHOICES)})"
        )
    if options.playwright_api not in PLAYWRIGHT_API_CHOICES:
        raise ValueError(
            f"未知 playwright_api: {options.playwright_api} "
            f"(可选: {', '.join(PLAYWRIGHT_API_CHOICES)})"
        )
    if options.playwright_api != DEFAULT_PLAYWRIGHT_API:
        if options.engine in {"auto", "playwright"}:
            if resolve_playwright_api(options.playwright_api) is None:
                raise ValueError(
                    f"未安装 {options.playwright_api}；请先安装该包，"
                    "或把 --playwright-api 改回 auto。"
                )
        elif options.engine != "static":
            logging.warning(
                "--playwright-api 只作用于层 1(playwright/auto)；%s 忽略该参数。",
                options.engine,
            )
    validate_impersonate(options.impersonate)
    validate_identity_headers(options.user_agent, options.referer)
    if options.impersonate and options.engine not in {"auto", "static"}:
        logging.warning(
            "--impersonate 只作用于层 0(static)；%s 由浏览器自己完成 TLS 指纹，已忽略该参数。",
            options.engine,
        )
    capabilities = engine_capabilities(
        "cdp-attach" if options.cdp_url else options.engine
    )
    if CAP_SOLVE in capabilities:
        if options.timeout_ms < MIN_SOLVER_TIMEOUT_MS:
            raise ValueError(
                f"启用 Cloudflare 求解时 timeout_ms 不得低于 {MIN_SOLVER_TIMEOUT_MS}。"
            )
    elif options.timeout_ms < 1_000:
        raise ValueError("timeout_ms 至少为 1000。")
    if options.solve_akamai:
        if options.engine in {"static", "nodriver", "scrapling-cli"}:
            logging.warning(
                "--solve-akamai 只在层 1/2/3(playwright/scrapling/cloak-cdp)与 chrome-late 生效; %s 不支持。",
                options.engine,
            )
        if options.timeout_ms < MIN_AKAMAI_TIMEOUT_MS:
            raise ValueError(
                f"启用 Akamai 求解时 timeout_ms 不得低于 {MIN_AKAMAI_TIMEOUT_MS}"
                "(挑战页自身要等满最短时长, 之后才轮到本地兜底)。"
            )
    if options.cdp_url:
        if options.engine not in {"auto", "cdp-attach"}:
            raise ValueError(
                f"--cdp-url 与 --engine {options.engine} 冲突；"
                "接管已开着的浏览器时用 --engine cdp-attach 或 --engine auto。"
            )
        if options.cdp_navigate:
            logging.warning(
                "--cdp-navigate 会让接管的浏览器在挑战窗口里带着调试会话去导航，"
                "Akamai 一类站点可能因此判负；默认只读取你已经打开的标签。"
            )
    if options.engine == "static":
        if options.headful:
            raise ValueError("static 引擎不启动浏览器，--headful 无意义；请改用 playwright 及以上层。")
        skipped = [
            flag
            for flag, enabled in (
                ("--real-chrome", options.real_chrome),
                ("--geoip", options.geoip),
                ("--humanize", options.humanize),
                ("--hide-canvas", options.hide_canvas),
                ("--network-idle", options.network_idle),
                ("--wait-until", options.wait_until != DEFAULT_WAIT_UNTIL),
                ("--screenshot", bool(options.screenshot)),
            )
            if enabled
        ]
        if skipped:
            logging.warning("static 引擎忽略浏览器专属参数: %s", ", ".join(skipped))
    if options.engine == "nodriver":
        ignored = [
            flag
            for flag, enabled in (
                ("--real-chrome", options.real_chrome),
                ("--geoip", options.geoip),
                ("--humanize", options.humanize),
                ("--hide-canvas", options.hide_canvas),
                ("--network-idle", options.network_idle),
            )
            if enabled
        ]
        if ignored:
            logging.warning("nodriver 忽略不支持的参数: %s", ", ".join(ignored))
        if options.referer is not None:
            logging.warning("nodriver 不支持 --referer/--no-referer；已忽略该参数。")
        if options.wait_until == "networkidle":
            logging.warning("nodriver 不支持 networkidle；按 load 等待，避免额外启用 Network 域。")
        if not options.headful:
            logging.warning("nodriver 无头模式通常明显弱于有头；反检测场景建议加 --headful。")
    if options.retries not in range(1, 4):
        raise ValueError("retries 必须在 1 到 3 之间。")
    if options.retry_delay < 0:
        raise ValueError("retry_delay 不得为负数。")
    if options.post_wait_ms < 0 or options.challenge_wait_ms < 0 or options.min_bytes < 1:
        raise ValueError("等待时间与 min_bytes 必须为非负/正整数。")
    minimum_wall_timeout = options.timeout_ms + options.challenge_wait_ms
    if options.wall_timeout_ms is not None and options.wall_timeout_ms < minimum_wall_timeout:
        raise ValueError("wall_timeout_ms 不得小于 timeout_ms 与 challenge_wait_ms 之和。")


def resolve_proxy(options: FetchOptions) -> str | None:
    proxy = options.proxy.strip() if options.proxy else None
    if not proxy and options.discover_proxy:
        proxy = discover_local_proxy()
        if not proxy:
            raise ProxyUnavailableError(
                "未发现可用本地代理 (已按本机登记候选探测)。"
                "请用 --proxy 指定代理 URL，或设置 SCRAPE_PROXY，或先登记可用代理后重试。"
            )
    if not proxy:
        return None
    try:
        reachable = wait_for_proxy(proxy)
    except ValueError as exc:
        raise ProxyUnavailableError(str(exc)) from exc
    if reachable:
        return proxy
    if options.allow_direct:
        logging.warning("代理不可用，按 allow_direct 改为直连。")
        return None
    raise ProxyUnavailableError("代理不可用，且未允许直连。")


def build_worker_config(options: FetchOptions, proxy: str | None) -> dict[str, Any]:
    return {
        "url": options.url.strip(),
        "proxy": proxy,
        "timeout_ms": options.timeout_ms,
        "retries": options.retries,
        "retry_delay": options.retry_delay,
        "headful": options.headful,
        "playwright_api": options.playwright_api,
        "wait_selector": options.wait_selector,
        "wait_until": options.wait_until,
        "post_wait_ms": options.post_wait_ms,
        "challenge_wait_ms": options.challenge_wait_ms,
        "settle_ms": options.settle_ms,
        "render_timeout_ms": options.render_timeout_ms,
        "render_min_ms": options.render_min_ms,
        "expect_texts": list(options.expected_texts),
        "locale": options.locale,
        "timezone": options.timezone,
        "user_agent": options.user_agent,
        "referer": options.referer,
        "geoip": options.geoip,
        "humanize": options.humanize,
        "hide_canvas": options.hide_canvas,
        "impersonate": options.impersonate,
        "real_chrome": options.real_chrome,
        "profile_dir": str(Path(options.profile_dir).expanduser().resolve())
        if options.profile_dir
        else None,
        "executable_path": str(Path(options.executable_path).expanduser().resolve())
        if options.executable_path
        else None,
        "browser_brand": options.browser_brand,
        "network_idle": options.network_idle,
        "screenshot": str(Path(options.screenshot).expanduser().resolve())
        if options.screenshot
        else None,
        "save_cookies": str(Path(options.save_cookies).expanduser().resolve())
        if options.save_cookies
        else None,
        "save_snapshot": str(Path(options.save_snapshot).expanduser().resolve())
        if options.save_snapshot
        else None,
        "solve_akamai": options.solve_akamai,
        "cdp_url": options.cdp_url,
        "cdp_navigate": options.cdp_navigate,
    }


def fetch_page(options: FetchOptions) -> FetchOutcome:
    """Fetch one page without writing HTML, metadata, or diagnostics to output files.

    Engines run sequentially in isolated subprocesses. A response is accepted only
    after transport status, challenge markers, size, and caller expectations pass.
    """
    validate_options(options)
    url = options.url.strip()
    if is_sitemap_url(url):
        logging.warning(
            "正在直接访问 sitemap。批量任务应先在同一浏览器会话访问站点首页并通过验证，"
            "再复用该窗口请求 sitemap。"
        )
    if options.profile_dir:
        logging.info(
            "持久 profile 适合跨进程复用，但可能持续增长并占用较多磁盘；"
            "连续批量任务优先复用同一浏览器窗口。"
        )

    proxy = resolve_proxy(options)
    config = build_worker_config(options, proxy)
    wall_timeout_ms = (
        options.wall_timeout_ms or options.timeout_ms + options.challenge_wait_ms + 90_000
    )
    attempts: list[FetchAttempt] = []
    # 给了 --cdp-url 就只走接管路线: 自建浏览器拿不到用户会话里的放行凭据。
    selected_engine = "cdp-attach" if options.cdp_url else options.engine
    order = (
        ["cdp-attach"]
        if options.cdp_url
        else engine_order(
            selected_engine, headful=options.headful, skip_static=options.skip_static
        )
    )
    if options.skip_static and selected_engine == "auto":
        logging.info("按 --skip-static 跳过 static 层，直接从浏览器层起步。")
    if not order and options.skip_static:
        raise ValueError(
            "--skip-static 跳过了 static，但本机没有已安装的浏览器引擎"
            "（playwright/scrapling）；请先安装所需层，或去掉 --skip-static。"
        )
    skipped = (
        [
            name
            for name, spec in sorted(
                ENGINES.items(), key=lambda item: (item[1].order or item[1].level * 10, item[0])
            )
            if spec.in_auto
            and name not in order
            and not (options.skip_static and name == "static")
        ]
        if selected_engine == "auto"
        else []
    )
    if options.headful:
        log_manual_verification_hint(options.challenge_wait_ms, headful=True)
    if skipped:
        def skipped_reason(name: str) -> str:
            spec = ENGINES[name]
            availability = engine_availability(name)
            if spec.auto_requires_headful and not options.headful and availability.ok:
                return "需 --headful 才加入 auto"
            return availability.reason()

        logging.info(
            "缺件或未启用，已跳过: %s",
            ", ".join(f"{name}({skipped_reason(name)})" for name in skipped),
        )
        if any(
            engine_availability(name).ok is False
            for name in skipped
            if not (ENGINES[name].auto_requires_headful and not options.headful)
        ):
            logging.info(
                "依赖可能装在别的 Python 环境: 请改用该环境的解释器运行本脚本，"
                "或用 check_environment.py --list-envs 查看哪个环境具备所需层。"
            )
    if not order:
        for name in skipped:
            spec = ENGINES[name]
            if spec.auto_requires_headful and not options.headful:
                continue
            availability = engine_availability(name)
            attempts.append(
                FetchAttempt(
                    engine=name,
                    ok=False,
                    elapsed_sec=0.0,
                    kind=KIND_UNAVAILABLE,
                    error=f"引擎不可用: {availability.reason()}",
                )
            )
        if not attempts:
            for name in skipped:
                spec = ENGINES[name]
                if spec.auto_requires_headful and not options.headful:
                    availability = engine_availability(name)
                    attempts.append(
                        FetchAttempt(
                            engine=name,
                            ok=False,
                            elapsed_sec=0.0,
                            kind=KIND_UNAVAILABLE,
                            error=(
                                f"{name} 仅在 --headful 时加入 auto"
                                if availability.ok
                                else f"引擎不可用: {availability.reason()}"
                            ),
                        )
                    )
        raise FetchFailed(url, tuple(attempts))

    for engine in order:
        started = time.perf_counter()
        availability = engine_availability(engine)
        if not availability.ok:
            attempts.append(
                FetchAttempt(
                    engine=engine,
                    ok=False,
                    elapsed_sec=0.0,
                    kind=KIND_UNAVAILABLE,
                    error=f"引擎不可用: {availability.reason()}",
                )
            )
            logging.warning("跳过 %s: %s", engine, availability.reason())
            continue
        try:
            logging.info("开始引擎: %s", engine)
            result = run_isolated_engine(engine, config, wall_timeout_ms)
            reasons = validation_reasons(result, options.min_bytes, list(options.expected_texts))
            attempt = FetchAttempt(
                engine=engine,
                ok=not reasons,
                status=result.status,
                elapsed_sec=result.elapsed_sec,
                reasons=tuple(reasons),
                kind=KIND_OK if not reasons else attempt_kind(reasons, None),
                rejected_html=result.html if reasons else None,
                notes=tuple(result.notes),
            )
            attempts.append(attempt)
            if reasons:
                stop_reason = auto_stop_reason(result) if options.engine == "auto" else None
                if stop_reason == "terminal_block":
                    logging.warning(
                        "检测到终局封禁(you have been blocked / Error 1020)；auto 停止升档："
                        "这是出口/IP 层拒绝，换引擎、换指纹或 --headful 都不会改变结果，"
                        "只能换 --proxy/出口后重试。"
                    )
                    break
                if stop_reason == "terminal_status":
                    logging.warning(
                        "站点返回 HTTP %s；auto 停止升档，避免用更高层引擎重复请求同一不可用资源。"
                        "如需确认是否为站点可见性问题，可在同一会话中用对照页或公开接口核对，"
                        "不要为单个 404/410 另起浏览器。",
                        result.status,
                    )
                    break
                continue
            return FetchOutcome(result=result, attempts=tuple(attempts), proxy=proxy)
        except Exception as exc:
            message = str(exc)
            attempts.append(
                FetchAttempt(
                    engine=engine,
                    ok=False,
                    elapsed_sec=round(time.perf_counter() - started, 3),
                    error=message,
                    kind=attempt_kind((), message),
                )
            )
            logging.warning("%s 失败: %s", engine, exc)

    raise FetchFailed(url, tuple(attempts))


def write_attempt_diagnostics(attempts: tuple[FetchAttempt, ...], out: Path) -> None:
    for attempt in attempts:
        if not attempt.rejected_html:
            continue
        diagnostic = out.with_suffix(out.suffix + f".{attempt.engine}.blocked.html")
        atomic_write_text(diagnostic, attempt.rejected_html)
        logging.warning(
            "%s 未通过内容验证: %s；诊断文件: %s",
            attempt.engine,
            ", ".join(attempt.reasons),
            diagnostic,
        )


def save_page(options: FetchOptions, out: str | Path) -> FetchOutcome:
    """Fetch one page and atomically save HTML, metadata, and failure diagnostics."""
    output = Path(out).expanduser().resolve()
    try:
        outcome = fetch_page(options)
    except FetchFailed as exc:
        write_attempt_diagnostics(exc.attempts, output)
        attempts_path = output.with_suffix(output.suffix + ".attempts.json")
        atomic_write_text(
            attempts_path,
            json.dumps(
                {
                    "url": exc.url,
                    "schema_version": 2,
                    "summary": exc.describe(),
                    "attempts": [attempt.as_metadata() for attempt in exc.attempts],
                },
                ensure_ascii=False,
                indent=2,
            ),
        )
        logging.error("所有引擎均失败:%s；尝试记录: %s", exc.describe(), attempts_path)
        raise

    write_attempt_diagnostics(outcome.attempts, output)
    save_success(
        outcome.result,
        output,
        [attempt.as_metadata() for attempt in outcome.attempts],
        outcome.proxy,
    )
    notes = f" | notes={','.join(outcome.result.notes)}" if outcome.result.notes else ""
    logging.info(
        "成功保存: %s | engine=%s | status=%s | bytes=%s | elapsed=%ss | proxy=%s%s",
        output,
        outcome.result.engine,
        outcome.result.status,
        len(outcome.result.html.encode("utf-8", errors="replace")),
        outcome.result.elapsed_sec,
        outcome.proxy or "direct",
        notes,
    )
    return outcome


CLI_DESCRIPTION = """\
按能力分层抓取页面并保存渲染后 HTML。

引擎阶梯: static -> scrapling -> playwright（cloak-cdp 仅显式指定）
  static       裸 HTTP(可用 curl_cffi 做 TLS 伪装)
  playwright   层 1: Playwright/Patchright 驱动, 只渲染不求解
  scrapling    层 2: Patchright + 挑战求解（auto 的求解起点）
  cloak-cdp    层 3: CloakBrowser 直连 CDP, 可选；不参与 auto，需 --engine cloak-cdp
  nodriver     层 1 备用: 系统 Chrome 直接 CDP, 仅 --headful 时可用
  chrome-late  晚接入: 先让站点的挑战跑完再接入读已渲染 DOM, 只能显式指定
"""

CLI_EPILOG = """\
以下命令在本 skill 目录下执行(路径按实际位置调整):

常用组合:
  # 1) 普通页面: 自动升档, 断言目标标题
  python scripts/resilient_fetch.py --url "<URL>" --out page.html --expect-text "<标题片段>"

  # 2) 挑战站点: 晚接入引擎(先让挑战跑完, 再接入读取)
  python scripts/resilient_fetch.py --url "<URL>" --out page.html --engine chrome-late --proxy "<proxy>" --expect-text "<标题片段>"

  # 3) 客户端渲染的应用: 等渲染稳定, 并给出最短等待
  python scripts/resilient_fetch.py --url "<URL>" --out page.html --engine chrome-late --render-timeout-ms 40000 --render-min-ms 10000

  # 4) 走本机登记的代理逐个探测(未指定 --proxy 时)
  python scripts/resilient_fetch.py --url "<URL>" --out page.html --discover-proxy

  # 5) 排查用: 保留被拒的原文与尝试记录
  python scripts/resilient_fetch.py --url "<URL>" --out page.html --engine chrome-late --verbose
  # 失败时会留下 page.html.attempts.json 与 page.html.<engine>.blocked.html

配合 htmlmini 提取正文:
  python scripts/resilient_fetch.py --url "<URL>" --out page.html --engine chrome-late
  python ../htmlmini/src/cli.js page.html --mode ui

环境变量:
  SCRAPE_PROXY  等价 --proxy
  HTTP_PROXY / HTTPS_PROXY / NO_PROXY  未指定 --proxy 时跟随

退出码: 0 成功; 1 抓取失败(原因与诊断文件路径见 stderr)
"""

CLI_BRIEF = """\
按能力分层抓取页面并保存渲染后 HTML。

用法:
  python scripts/resilient_fetch.py --url "<URL>" --out page.html [选项]

引擎阶梯: static -> scrapling -> playwright（cloak-cdp 仅显式）
  chrome-late  晚接入: 先让站点的挑战跑完再接入读已渲染 DOM, 只能显式指定
  nodriver     层 1 备用: 系统 Chrome 直接 CDP, 仅 --headful 时可用

常用选项:
  --url <地址>            目标 URL(必填)
  --out <文件>            输出路径(默认 page.html)
  --engine <名称>         钉住引擎: auto | static | playwright | scrapling | cloak-cdp
                           | nodriver | chrome-late | scrapling-cli
  --skip-static           auto 跳过 static，要求 DOM 已执行 JS 时用
  --proxy <地址>          代理; 也可 --discover-proxy 按本机登记逐个探测
  --expect-text <文本>    断言正文含该文本(可重复); 抓具体资源时务必给
  --render-timeout-ms <毫秒>  chrome-late 接入后等渲染稳定的上限(默认 15000)
  --settle-ms <毫秒>      chrome-late 的最小静默窗口(默认 5000)
  --headful               弹出浏览器窗口(需 nodriver 或人工验证)
  --verbose               详细日志

完整选项表、取值说明与更多组合:
  python scripts/resilient_fetch.py --help full

退出码: 0 成功; 1 抓取失败(原因与诊断文件路径见 stderr)
"""


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description=CLI_DESCRIPTION,
        epilog=CLI_EPILOG,
        formatter_class=argparse.RawDescriptionHelpFormatter,
        add_help=False,
    )
    # 默认给短版(一屏看完), "--help full" 给完整选项表。
    parser.add_argument(
        "-h",
        "--help",
        nargs="?",
        const="brief",
        choices=("brief", "full"),
        metavar="{brief,full}",
        help="显示帮助: 默认短版(用法与常用选项), --help full 给完整选项表。",
    )
    parser.add_argument("--url", help="目标 HTTP(S) URL。")
    parser.add_argument(
        "-o", "--out", default="page.html", help="成功页面的输出路径。"
    )
    parser.add_argument(
        "-p",
        "--proxy",
        default=os.getenv("SCRAPE_PROXY"),
        help="代理 URL；也可设置 SCRAPE_PROXY。",
    )
    parser.add_argument(
        "--discover-proxy",
        action="store_true",
        help="未指定代理时按本机登记文件 (~/.config/proxy-resources.json) 中的候选依次探测。",
    )
    parser.add_argument(
        "-e",
        "--engine",
        choices=ENGINE_CHOICES,
        default="auto",
        help=(
            "auto 按可用引擎顺序尝试: static → 有 scrapling 则从求解层起步、playwright 兜底，"
            "无求解引擎时才是 static → playwright；"
            "cloak-cdp 仅显式指定时使用（不参与 auto）；"
            "nodriver 仅在 --headful 时加入 auto，或显式 --engine nodriver。"
            "chrome-late 先让页面自然加载再接入调试器(需 --settle-ms 调整窗口)，"
            "只能显式指定。显式指定某个引擎时缺件会直接失败。"
        ),
    )
    parser.add_argument(
        "--skip-static",
        action="store_true",
        help=(
            "auto 模式跳过 static 层，直接从浏览器层起步。"
            "render=always 这类要求 DOM 已执行 JS 的场景用，避免先拿到未水合的空壳。"
        ),
    )
    parser.add_argument(
        "--playwright-api",
        choices=PLAYWRIGHT_API_CHOICES,
        default=DEFAULT_PLAYWRIGHT_API,
        help=(
            "层 1 使用哪个 API: auto(Patchright 优先) | playwright | patchright。"
            "仅影响层 1/auto 中的 playwright 引擎；Scrapling/Cloak 内部固定为 Patchright。"
        ),
    )
    parser.add_argument(
        "--timeout-ms",
        type=int,
        default=DEFAULT_TIMEOUT_MS,
        help="每个引擎的操作超时，默认 300000；层 0/1 可用更小值。",
    )
    parser.add_argument(
        "--wall-timeout-ms",
        type=int,
        help=WALL_TIMEOUT_HELP,
    )
    parser.add_argument(
        "--retries",
        type=int,
        choices=range(1, 4),
        default=1,
        help="导航或代理错误重试次数；不限制 Scrapling 内部 Cloudflare 求解轮次。",
    )
    parser.add_argument("--retry-delay", type=float, default=2.0)
    parser.add_argument(
        "--headful", action="store_true", help="使用有头模式；Linux 服务器需 DISPLAY/Xvfb。"
    )
    parser.add_argument("--wait-selector", help="验证通过后必须出现的 CSS 选择器。")
    parser.add_argument(
        "--wait-until",
        choices=WAIT_UNTIL_CHOICES,
        default=DEFAULT_WAIT_UNTIL,
        help=(
            "判定页面加载完成并取源码的条件(层 1/2/3, 层 0 忽略): commit | domcontentloaded | "
            "load | networkidle，默认 load；长连接/轮询站点用完 networkidle 可能一直不空闲时，"
            "改用 load 或 domcontentloaded 配合 --post-wait-ms/--wait-selector。"
        ),
    )
    parser.add_argument(
        "--expect-text", action="append", default=[], help="成功 HTML 必须包含的文本，可重复。"
    )
    parser.add_argument("--post-wait-ms", type=int, default=1000, help="内容加载后额外等待时间。")
    parser.add_argument(
        "--challenge-wait-ms",
        type=int,
        default=0,
        help="求解器返回后若仍为挑战页，继续等待；有头模式下可用于人工接管。",
    )
    parser.add_argument(
        "--settle-ms",
        type=int,
        default=DEFAULT_SETTLE_MS,
        help=(
            "chrome-late 的最小静默窗口:这段时间内不接调试器。"
            "默认 5000;真正的就绪信号是标题变成真实标题"
            "(挑战页通常没有标题, 标题出现即说明挑战跑完、正文已就位)。"
        ),
    )
    parser.add_argument(
        "--render-timeout-ms",
        type=int,
        default=DEFAULT_RENDER_TIMEOUT_MS,
        help=(
            "chrome-late 接入后等待渲染完成的上限:等 document.readyState "
            "变成 complete 且 DOM 体积不再增长再读正文。默认 15000。"
        ),
    )
    parser.add_argument(
        "--render-min-ms",
        type=int,
        default=0,
        help=(
            "chrome-late 接入后至少等这么久才认渲染完成。客户端渲染的应用"
            "常先停在稳定的小壳上, 用这个下限避免提前读走空壳。"
        ),
    )
    parser.add_argument("--min-bytes", type=int, default=300)
    parser.add_argument("--locale", help="BCP 47 locale，例如 en-US。")
    parser.add_argument("--timezone", help="IANA 时区，例如 America/New_York。")
    parser.add_argument(
        "--geoip",
        action="store_true",
        help="CloakBrowser 按代理出口推导地区；需要 cloakbrowser[geoip]，且仅 --engine cloak-cdp 时生效。",
    )
    parser.add_argument("--humanize", action="store_true", help="CloakBrowser 使用人类化输入行为（仅 --engine cloak-cdp）。")
    parser.add_argument("--hide-canvas", action="store_true")
    parser.add_argument(
        "--real-chrome", action="store_true", help="层 1/2 使用系统 Chrome 而非安装的浏览器。"
    )
    parser.add_argument(
        "--profile-dir",
        help="持久配置根目录，用于复用 cookie/localStorage；按引擎分子目录(playwright/scrapling/cloak)。",
    )
    parser.add_argument(
        "--executable-path", help="自定义 Chromium/Chrome 绝对路径(层 1/2 可用)。"
    )
    parser.add_argument(
        "-b",
        "--browser-brand",
        choices=("auto", "chrome", "edge", "chromium"),
        help=(
            "系统浏览器品牌偏好(chrome-late 的浏览器发现、层 1 的 channel、层 2 与 nodriver 的可执行文件):"
            "auto(默认,Chrome→Edge→Chromium)、chrome、edge、chromium。"
            "边缘封禁可能按客户端品牌判负(实测同一出口 Chrome 被拒、Edge 放行),"
            "被边缘封时可试 --browser-brand edge;也可用环境变量 RESILIENT_BROWSER。"
        ),
    )
    parser.add_argument(
        "--network-idle", action="store_true", help="等待 networkidle；长连接页面可能不适用。"
    )
    parser.add_argument(
        "--impersonate",
        help=(
            "层 0(static) 用 curl_cffi 做 TLS/HTTP2 客户端伪装(需安装 curl_cffi):"
            "如 chrome124、chrome136、safari184；可过部分站点的 TLS/客户端指纹检查，"
            "但不解 JS 挑战。浏览器层自带指纹，会告警忽略。"
        ),
    )
    parser.add_argument(
        "--user-agent",
        help=(
            "覆盖各层默认 User-Agent。默认: 层 0 用固定 Chrome/124 串、层 1 用浏览器真实 UA"
            "(无头会带 HeadlessChrome 标记)、层 2/3 由 Scrapling 生成；与 --impersonate 同用时"
            "以本参数为准，否则层 0 让 impersonate 目标决定 UA，避免版本自相矛盾。"
        ),
    )
    referer_group = parser.add_mutually_exclusive_group()
    referer_group.add_argument(
        "--referer",
        help=(
            "发送指定 Referer(完整 http(s) URL)。层 0 加请求头、层 1 为导航带 referer、"
            "层 2/3 走 extra_headers 并覆盖 Scrapling 默认的 Google referer。"
        ),
    )
    referer_group.add_argument(
        "--no-referer",
        action="store_true",
        help="显式不发送 Referer；层 2/3 会同时关掉 Scrapling 默认的 Google referer。",
    )
    parser.add_argument("--screenshot", help="验证完成后保存全页截图。")
    parser.add_argument(
        "--save-cookies",
        help="保存浏览器 cookie (Netscape 格式，可能含会话 cookie) 供后续 HTTP 复用。",
    )
    parser.add_argument(
        "--save-snapshot",
        help="保存 MHTML 快照 (页面与已加载资源)，供受保护站点的离线内联使用。",
    )
    parser.add_argument(
        "--cdp-url",
        help=(
            "接管已开着的浏览器(如 --remote-debugging-port 启动的 Chrome/Edge),"
            "复用它自己的 profile、cookie 与放行凭据;只读取已渲染的 DOM,不会关闭它。"
            "给了这个参数就只用 cdp-attach 引擎。"
        ),
    )
    parser.add_argument(
        "--cdp-navigate",
        action="store_true",
        help=(
            "接管的浏览器里没有目标页时,让它导航到目标 URL。"
            "注意:导航期间调试会话在挑战窗口里,Akamai 一类站点可能因此判负,默认不导航。"
        ),
    )
    parser.add_argument(
        "--solve-akamai",
        action="store_true",
        help=(
            "启用 Akamai Bot Manager 求解(层 1/2/3 与 chrome-late): 挑战页先让页面自己跑, "
            "不行则本地解 SEC-CPT 的 SHA-256 工作量证明并从页面内提交。"
            "只处理挑战页; 边缘封禁(403 Access Denied / Reference #)与出口级封禁无解, 只能换出口。"
        ),
    )
    parser.add_argument("--allow-direct", action="store_true", help="代理不可达时允许直连。")
    parser.add_argument("--verbose", action="store_true")
    parser.add_argument(
        "--worker-engine",
        choices=WORKER_ENGINE_CHOICES,
        help=argparse.SUPPRESS,
    )
    parser.add_argument("--worker-config", help=argparse.SUPPRESS)
    parser.add_argument("--worker-dir", help=argparse.SUPPRESS)
    args = parser.parse_args(argv)
    if args.help:
        if args.help == "full":
            parser.print_help()
        else:
            print(CLI_BRIEF, end="")
        return 0
    setup_logging(args.verbose)

    if args.worker_engine:
        if not args.worker_config or not args.worker_dir:
            parser.error("worker 参数不完整。")
        return worker_main(args.worker_engine, Path(args.worker_config), Path(args.worker_dir))

    if not args.url:
        parser.error("必须提供 --url。")
    options = FetchOptions(
        url=args.url,
        proxy=args.proxy,
        discover_proxy=args.discover_proxy,
        engine=args.engine,
        skip_static=args.skip_static,
        timeout_ms=args.timeout_ms,
        wall_timeout_ms=args.wall_timeout_ms,
        retries=args.retries,
        retry_delay=args.retry_delay,
        headful=args.headful,
        playwright_api=args.playwright_api,
        wait_selector=args.wait_selector,
        wait_until=args.wait_until,
        expected_texts=tuple(args.expect_text),
        post_wait_ms=args.post_wait_ms,
        challenge_wait_ms=args.challenge_wait_ms,
        settle_ms=args.settle_ms,
        render_timeout_ms=args.render_timeout_ms,
        render_min_ms=args.render_min_ms,
        min_bytes=args.min_bytes,
        locale=args.locale,
        timezone=args.timezone,
        user_agent=args.user_agent,
        referer="" if args.no_referer else args.referer,
        geoip=args.geoip,
        humanize=args.humanize,
        hide_canvas=args.hide_canvas,
        real_chrome=args.real_chrome,
        profile_dir=args.profile_dir,
        executable_path=args.executable_path,
        browser_brand=args.browser_brand,
        network_idle=args.network_idle,
        impersonate=args.impersonate,
        screenshot=args.screenshot,
        save_cookies=args.save_cookies,
        save_snapshot=args.save_snapshot,
        allow_direct=args.allow_direct,
        solve_akamai=args.solve_akamai,
        cdp_url=args.cdp_url,
        cdp_navigate=args.cdp_navigate,
    )
    try:
        save_page(options, args.out)
    except ValueError as exc:
        parser.error(str(exc))
    except ProxyUnavailableError as exc:
        logging.error("%s", exc)
        return 2
    except FetchFailed:
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
