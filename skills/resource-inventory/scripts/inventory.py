#!/usr/bin/env python3
"""inventory.py - 汇总本机可用资源，供安装、选型或排障前先读一次报告。

用法:
    python inventory.py                  # 人类可读报告（默认不联网）
    python inventory.py --json           # 机器可读 JSON
    python inventory.py --project .      # 追加项目级资源探测（可重复）
    python inventory.py --only hardware  # 只看系统版本与硬件
    python inventory.py --only network   # 只看源/镜像与代理配置
    python inventory.py --probe-proxy    # 追加代理活体探测（会出网）
    python inventory.py --probe-network  # 追加源站可达性探测（会出网）

平台、硬件与运行时由本脚本探测；Python 环境见 resilient-browser-fetch 的
check_environment.py，浏览器见 browser-automation 的 browser_discovery.py，
代理与源/镜像配置见 network-access 的 probe_local_proxies.py、
check_network_env.py。领域规则不在这里重写。
"""

from __future__ import annotations

import argparse
import importlib
import json
import locale
import logging
import os
import platform
import re
import shutil
import subprocess
import sys
from collections.abc import Sequence
from datetime import datetime
from pathlib import Path
from typing import Any

logger = logging.getLogger("inventory")

SKILL_NAME = "resource-inventory"
DEFAULT_TIMEOUT = 30.0
SCAN_TIMEOUT = 120.0
PROBE_TIMEOUT = 60.0
PROJECT_TIMEOUT = 20.0
NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0) if os.name == "nt" else 0

# 运行时探测表：(报告名, 命令)。版本取命令输出的第一行，不解析具体格式。
# 性能基线（M5 / Python 3.15）：串行探测约 1.2s，全量报告约 1.8s；
# 8 并发可降到约 0.3s，但当前按“一次会话跑一次”保留串行，避免并发子进程的额外不确定性。
TOOL_SPECS: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("python", ("python", "--version")),
    ("python3", ("python3", "--version")),
    ("conda", ("conda", "--version")),
    ("uv", ("uv", "--version")),
    ("node", ("node", "--version")),
    ("npm", ("npm", "--version")),
    ("pnpm", ("pnpm", "--version")),
    ("yarn", ("yarn", "--version")),
    ("corepack", ("corepack", "--version")),
    ("bun", ("bun", "--version")),
    ("deno", ("deno", "--version")),
    ("pwsh", ("pwsh", "--version")),
    ("git", ("git", "--version")),
    ("rg", ("rg", "--version")),
    ("fd", ("fd", "--version")),
    ("scrapling", ("scrapling", "--version")),
    ("playwright", ("playwright", "--version")),
    ("browse", ("browse", "--version")),
    ("go", ("go", "version")),
    ("rustc", ("rustc", "--version")),
    ("cargo", ("cargo", "--version")),
    ("ffmpeg", ("ffmpeg", "-version")),
)

# 某些 CLI 不支持 --version（如 scrapling 0.4.7），用控制台脚本的 shebang 解释器读包元数据。
METADATA_VERSION_FALLBACKS: dict[str, str] = {"scrapling": "scrapling"}

# 项目级测试工具识别：package.json 依赖名 → 报告中的框架名。
TEST_DEPS: dict[str, str] = {
    "playwright": "playwright",
    "@playwright/test": "playwright",
    "vitest": "vitest",
    "jest": "jest",
    "cypress": "cypress",
    "mocha": "mocha",
    "ava": "ava",
    "pytest": "pytest",
}

# 项目级配置文件识别（相对项目根目录的 glob）。
TEST_CONFIG_GLOBS: tuple[str, ...] = (
    "playwright.config.*",
    "vitest.config.*",
    "jest.config.*",
    "cypress.config.*",
    "karma.conf.*",
    "pytest.ini",
    "tox.ini",
    "noxfile.py",
    "conftest.py",
    "pyproject.toml",
    "setup.cfg",
)

LOCKFILE_MANAGERS: dict[str, str] = {
    "pnpm-lock.yaml": "pnpm",
    "package-lock.json": "npm",
    "yarn.lock": "yarn",
    "bun.lockb": "bun",
    "bun.lock": "bun",
    "poetry.lock": "poetry",
    "uv.lock": "uv",
    "Pipfile.lock": "pipenv",
    "Cargo.lock": "cargo",
}

# 当前会话语境：说明"我现在在哪个环境里"，避免把全局工具当成项目环境里的。
ENV_HINTS: tuple[str, ...] = (
    "VIRTUAL_ENV",
    "CONDA_DEFAULT_ENV",
    "CONDA_PREFIX",
    "PLAYWRIGHT_BROWSERS_PATH",
    "HTMLMINI_PYTHON",
    "HTMLMINI_ENV_SCAN",
    "UV_PYTHON",
    "PIP_INDEX_URL",
    "PIP_EXTRA_INDEX_URL",
    "NPM_CONFIG_REGISTRY",
)

# 代理相关环境变量：会影响子进程抓取，和登记文件分开报告。
PROXY_VARS: tuple[str, ...] = ("HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY", "NO_PROXY")

# 项目内已安装证据：node_modules/.bin 下的测试与构建入口；不执行、不触发下载。
NODE_BIN_HINTS: tuple[str, ...] = (
    "playwright",
    "vitest",
    "jest",
    "cypress",
    "mocha",
    "ava",
    "tsc",
    "eslint",
    "vite",
)

# 项目内虚拟环境的解释器候选（Windows / POSIX 布局）。
VENV_PYTHON_CANDIDATES: tuple[str, ...] = (
    ".venv/Scripts/python.exe",
    ".venv/bin/python",
    "venv/Scripts/python.exe",
    "venv/bin/python",
)

# 项目虚拟环境里值得确认的包：装过就不必重复安装。
VENV_PROBE_PACKAGES: tuple[str, ...] = ("pytest", "playwright", "scrapling", "ruff", "mypy")


def mask_url(value: str) -> str:
    """隐藏 URL 里的账号口令，只保留主机与端口。"""
    return re.sub(r"(?<=//)[^/@\s]+@", "***@", value)


def get_env(name: str) -> str | None:
    """读取环境变量，兼容大小写（Windows 不区分，POSIX 常写大写）。"""
    if name in os.environ:
        return os.environ[name]
    lower = os.getenv(name.lower())
    if lower is not None:
        return lower
    upper = os.getenv(name.upper())
    return upper


def parse_only(value: str) -> set[str]:
    """校验 --only 的分组名（逗号分隔）。"""
    allowed = {"host", "hardware", "runtimes", "python-envs", "browsers", "proxies", "network", "projects"}
    names = {part.strip() for part in value.split(",") if part.strip()}
    unknown = names - allowed
    if unknown:
        raise argparse.ArgumentTypeError(f"未知分组: {', '.join(sorted(unknown))}；可选 {', '.join(sorted(allowed))}")
    if not names:
        raise argparse.ArgumentTypeError("--only 至少给一个分组")
    return names


def parse_args(argv: Sequence[str] | None = None) -> argparse.Namespace:
    """解析命令行参数（含 --help 与基本校验）。"""
    parser = argparse.ArgumentParser(
        description="汇总本机可用资源：平台与硬件、运行时、Python 环境与引擎层、浏览器、代理入口、项目已有工具。",
        epilog=(
            "示例:\n"
            "  python inventory.py --json --project .\n"
            "  python inventory.py --only proxies --probe-proxy\n"
            "  python inventory.py --skills-root <多个 skill 所在目录>"
        ),
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument("--json", action="store_true", help="输出机器可读 JSON（默认输出表格）")
    parser.add_argument(
        "--only",
        type=parse_only,
        default=None,
        metavar="LIST",
        help="只跑指定分组，逗号分隔：host,hardware,runtimes,python-envs,browsers,proxies,network,projects（默认全部）",
    )
    parser.add_argument(
        "--project",
        action="append",
        default=[],
        metavar="PATH",
        help="追加项目级探测；可重复。默认不探测任何项目",
    )
    parser.add_argument(
        "--skills-root",
        default=None,
        metavar="PATH",
        help="skill 所在目录（含 resilient-browser-fetch 等兄弟 skill）；默认从本脚本位置推导",
    )
    parser.add_argument(
        "--registry",
        default=None,
        metavar="PATH",
        help="代理登记文件；默认 ~/.config/proxy-resources.json（env: RESOURCE_INVENTORY_PROXY_REGISTRY）",
    )
    parser.add_argument(
        "--probe-proxy",
        action="store_true",
        help="对代理入口做活体探测并出网（默认只读登记，不联网）",
    )
    parser.add_argument("--probe-budget", type=float, default=15.0, help="代理活体探测总预算秒数（默认 15）")
    parser.add_argument(
        "--probe-network",
        action="store_true",
        help="对源站做有界可达性探测（会出网；默认只读配置）",
    )
    parser.add_argument("--timeout", type=float, default=DEFAULT_TIMEOUT, help="单个本机命令超时秒数（默认 30）")
    parser.add_argument("--verbose", action="store_true", help="打印解析与降级细节到 stderr")
    return parser.parse_args(argv)


def decode_output(raw: bytes | None) -> str:
    """按 UTF-8 解码子进程输出，失败才回落到系统编码（中文 Windows 为 GBK）。"""
    if not raw:
        return ""
    try:
        return raw.decode("utf-8")
    except UnicodeDecodeError:
        return raw.decode(locale.getpreferredencoding(False), errors="replace")


def run_command(args: Sequence[str], timeout: float) -> tuple[int | None, str, str]:
    """执行外部命令，返回 (退出码, stdout, stderr)；超时与缺命令不抛异常。"""
    argv = list(args)
    executable = shutil.which(argv[0]) or argv[0]
    if os.name == "nt" and Path(executable).suffix.lower() in {".bat", ".cmd"}:
        argv = ["cmd", "/c", *argv]
    env = {**os.environ, "PYTHONUTF8": "1"}
    try:
        proc = subprocess.run(  # 参数为内部常量，非用户输入拼接
            argv,
            capture_output=True,
            timeout=timeout,
            env=env,
            creationflags=NO_WINDOW,
            check=False,
        )
    except FileNotFoundError:
        return None, "", f"command not found: {argv[0]}"
    except subprocess.TimeoutExpired:
        return None, "", f"timeout after {timeout:.0f}s: {' '.join(argv)}"
    except OSError as error:
        return None, "", f"{type(error).__name__}: {error}"
    return proc.returncode, decode_output(proc.stdout), decode_output(proc.stderr)


def first_line(text: str, limit: int = 120) -> str:
    """取非空首行并截断，用于版本号展示。"""
    for line in text.splitlines():
        stripped = line.strip()
        if stripped:
            return stripped[:limit]
    return ""


def find_skills_root(explicit: str | None) -> Path | None:
    """定位兄弟 skill 所在目录：显式参数 → 环境变量 → 从脚本位置向上推导。"""
    candidates: list[str] = []
    if explicit:
        candidates.append(explicit)
    env_root = (os.getenv("RESOURCE_INVENTORY_SKILLS") or "").strip()
    if env_root:
        candidates.append(env_root)
    for raw in candidates:
        path = Path(raw).expanduser()
        if path.is_dir():
            return path.resolve()
        logger.warning("skills-root 不是目录: %s", raw)
    here = Path(__file__).resolve()
    for parent in list(here.parents)[:4]:
        if (parent / SKILL_NAME).is_dir() and any(
            (parent / sibling).is_dir() for sibling in ("resilient-browser-fetch", "browser-automation", "network-access")
        ):
            return parent
    return None


def section_host() -> dict[str, Any]:
    """运行环境标识：谁在跑这份报告，以及当前会话在哪个环境里。"""
    environment = {}
    for name in ENV_HINTS:
        value = get_env(name)
        if value:
            environment[name] = mask_url(value) if "://" in value else value
    return {
        "available": True,
        "owner": "resource-inventory",
        "platform": sys.platform,
        "python": sys.version.split()[0],
        "python_path": sys.executable,
        "cwd": str(Path.cwd()),
        "environment": environment,
    }


def _is_wsl() -> bool:
    """Linux 侧判断是否跑在 WSL 里。"""
    if not sys.platform.startswith("linux"):
        return False
    try:
        text = Path("/proc/version").read_text(encoding="utf-8", errors="replace")
    except OSError:
        return False
    return "microsoft" in text.lower()


def _is_container() -> bool:
    """Linux 侧判断是否跑在容器里；macOS/Windows 返回 False。"""
    if os.name == "nt":
        return False
    if Path("/.dockerenv").exists():
        return True
    try:
        cgroup = Path("/proc/1/cgroup").read_text(encoding="utf-8", errors="replace")
    except OSError:
        return False
    return any(marker in cgroup for marker in ("docker", "kubepods", "containerd", "podman"))


def _windows_version_info() -> dict[str, str]:
    """从注册表读取 Windows 展示版本与 build 号；读不到时返回空字典。"""
    info: dict[str, str] = {}
    try:
        winreg = importlib.import_module("winreg")
    except ImportError:
        return info
    try:
        with winreg.OpenKey(
            winreg.HKEY_LOCAL_MACHINE,
            r"SOFTWARE\Microsoft\Windows NT\CurrentVersion",
        ) as key:
            for value_name, field in (
                ("DisplayVersion", "release"),
                ("CurrentBuildNumber", "build"),
                ("UBR", "ubr"),
            ):
                try:
                    value, _ = winreg.QueryValueEx(key, value_name)
                except OSError:
                    continue
                info[field] = str(value).strip()
    except OSError:
        return info
    return info


def _windows_os_profile(
    win: tuple[str, str, str, str], extra: dict[str, str]
) -> dict[str, str]:
    """组合 Windows 名称、版本与 build；win32_ver 的第三项是 SP0，不能当 build。"""
    release = win[0].strip()
    version = win[1].strip() or platform.version()
    build_number = extra.get("build") or (
        version.rsplit(".", 1)[-1] if "." in version else ""
    )
    ubr = extra.get("ubr") or ""
    build = f"{build_number}.{ubr}" if build_number and ubr else build_number
    return {
        "name": f"Windows {release}".strip(),
        "version": version,
        "build": build,
        "release": extra.get("release") or "",
    }


def _os_profile() -> dict[str, Any]:
    """系统名称、版本、构建、内核与架构。"""
    name = platform.system()
    version = platform.version()
    build = ""
    release: str | None = None
    kernel: str | None = platform.release()
    if sys.platform == "darwin":
        mac = platform.mac_ver()
        name = "macOS"
        version = mac[0] or version
        code, stdout, _ = run_command(("sw_vers", "-buildVersion"), 5)
        build = first_line(stdout) if code == 0 else ""
    elif sys.platform.startswith("linux"):
        try:
            info = platform.freedesktop_os_release()
        except (OSError, AttributeError):
            info = {}
        name = info.get("PRETTY_NAME") or info.get("NAME") or name
        version = info.get("VERSION_ID") or version
    elif os.name == "nt":
        windows = _windows_os_profile(platform.win32_ver(), _windows_version_info())
        name = windows["name"]
        version = windows["version"]
        build = windows["build"]
        release = windows["release"] or None
        kernel = None
    return {
        "name": name,
        "version": version,
        "build": build,
        "release": release,
        "arch": platform.machine(),
        "kernel": kernel,
        "wsl": _is_wsl(),
        "container": _is_container(),
    }


def _windows_cpu_model() -> str | None:
    """从注册表读取 CPU 展示名称；读不到时返回 None。"""
    try:
        winreg = importlib.import_module("winreg")
    except ImportError:
        return None
    try:
        with winreg.OpenKey(
            winreg.HKEY_LOCAL_MACHINE,
            r"HARDWARE\DESCRIPTION\System\CentralProcessor\0",
        ) as key:
            value, _ = winreg.QueryValueEx(key, "ProcessorNameString")
    except OSError:
        return None
    text = str(value).strip()
    return text or None


def _cpu_model() -> str | None:
    """CPU 型号；取不到时返回 None，不用架构名冒充。"""
    if sys.platform == "darwin":
        code, stdout, _ = run_command(("sysctl", "-n", "machdep.cpu.brand_string"), 5)
        return first_line(stdout) if code == 0 else None
    if sys.platform.startswith("linux"):
        try:
            text = Path("/proc/cpuinfo").read_text(encoding="utf-8", errors="replace")
        except OSError:
            return None
        for line in text.splitlines():
            if line.lower().startswith("model name"):
                return line.split(":", 1)[1].strip()
        return None
    if os.name == "nt":
        model = _windows_cpu_model()
        if model:
            return model
    return platform.processor() or None


def _windows_physical_cores() -> int | None:
    """物理核数：统计 GetLogicalProcessorInformationEx 的核心关系项。"""
    import ctypes
    from ctypes import wintypes

    kernel32 = ctypes.windll.kernel32
    kernel32.GetLogicalProcessorInformationEx.argtypes = [
        wintypes.DWORD,
        ctypes.c_void_p,
        ctypes.POINTER(wintypes.DWORD),
    ]
    kernel32.GetLogicalProcessorInformationEx.restype = wintypes.BOOL
    length = wintypes.DWORD(0)
    kernel32.GetLogicalProcessorInformationEx(0, None, ctypes.byref(length))
    if not length.value:
        return None
    buffer = ctypes.create_string_buffer(length.value)
    if not kernel32.GetLogicalProcessorInformationEx(0, buffer, ctypes.byref(length)):
        return None
    offset = 0
    cores = 0
    while offset + 8 <= length.value:
        relationship = ctypes.c_uint.from_buffer(buffer, offset).value
        size = ctypes.c_uint.from_buffer(buffer, offset + 4).value
        if not size or offset + size > length.value:
            break
        if relationship == 0:  # RelationProcessorCore
            cores += 1
        offset += size
    return cores or None


def _physical_cores() -> int | None:
    """物理核数；Linux 用 physical id + core id 去重，取不到时返回 None。"""
    if sys.platform == "darwin":
        code, stdout, _ = run_command(("sysctl", "-n", "hw.physicalcpu"), 5)
        value = stdout.strip()
        return int(value) if code == 0 and value.isdigit() else None
    if sys.platform.startswith("linux"):
        try:
            text = Path("/proc/cpuinfo").read_text(encoding="utf-8", errors="replace")
        except OSError:
            return None
        pairs: set[tuple[str, str]] = set()
        physical = core = None
        for line in [*text.splitlines(), ""]:
            if not line.strip():
                if physical is not None and core is not None:
                    pairs.add((physical, core))
                physical = core = None
                continue
            key, _, value = line.partition(":")
            key = key.strip().lower()
            if key == "physical id":
                physical = value.strip()
            elif key == "core id":
                core = value.strip()
        return len(pairs) or None
    if os.name == "nt":
        return _windows_physical_cores()
    return None


def _memory_total() -> int | None:
    """物理内存总字节数；Windows 走 GlobalMemoryStatusEx，POSIX 走 sysconf。"""
    if os.name == "nt":
        import ctypes

        class MemoryStatusEx(ctypes.Structure):
            _fields_ = [
                ("dwLength", ctypes.c_ulong),
                ("dwMemoryLoad", ctypes.c_ulong),
                ("ullTotalPhys", ctypes.c_ulonglong),
                ("ullAvailPhys", ctypes.c_ulonglong),
                ("ullTotalPageFile", ctypes.c_ulonglong),
                ("ullAvailPageFile", ctypes.c_ulonglong),
                ("ullTotalVirtual", ctypes.c_ulonglong),
                ("ullAvailVirtual", ctypes.c_ulonglong),
                ("ullAvailExtendedVirtual", ctypes.c_ulonglong),
            ]

        status = MemoryStatusEx()
        status.dwLength = ctypes.sizeof(MemoryStatusEx)
        if ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(status)):
            return int(status.ullTotalPhys)
        return None
    try:
        return os.sysconf("SC_PHYS_PAGES") * os.sysconf("SC_PAGE_SIZE")
    except (AttributeError, OSError, ValueError):
        return None


def _nvidia_gpus(timeout: float) -> list[dict[str, Any]]:
    """NVIDIA GPU 列表；没有 nvidia-smi 或调用失败时返回空列表。"""
    if not shutil.which("nvidia-smi"):
        return []
    code, stdout, _ = run_command(
        ("nvidia-smi", "--query-gpu=name,memory.total", "--format=csv,noheader,nounits"),
        min(timeout, 10.0),
    )
    if code != 0:
        return []
    gpus: list[dict[str, Any]] = []
    for line in stdout.splitlines():
        parts = [part.strip() for part in line.split(",")]
        if len(parts) < 2 or not parts[0]:
            continue
        memory = int(parts[1]) if parts[1].isdigit() else None
        gpus.append({"name": parts[0], "memoryMiB": memory})
    return gpus


def _disk(path: Path) -> dict[str, Any] | None:
    """指定路径所在卷的总量与可用量（GiB）。"""
    try:
        usage = shutil.disk_usage(path)
    except OSError:
        return None
    return {
        "path": str(path),
        "totalGiB": round(usage.total / 2**30, 1),
        "freeGiB": round(usage.free / 2**30, 1),
    }


def _low_power_mode() -> bool | None:
    """macOS 低电量模式；其他平台返回 None。"""
    if sys.platform != "darwin":
        return None
    code, stdout, _ = run_command(("pmset", "-g"), 5)
    if code != 0:
        return None
    for line in stdout.splitlines():
        if "lowpowermode" in line.lower():
            parts = line.split()
            return parts[-1] == "1" if parts else None
    return None


def _windows_display_adapters() -> list[dict[str, Any]]:
    """枚举 Windows 显示适配器；包含虚拟适配器，attached 表示当前连接到桌面。"""
    import ctypes
    from ctypes import wintypes

    class DisplayDeviceW(ctypes.Structure):
        _fields_ = [
            ("cb", wintypes.DWORD),
            ("DeviceName", wintypes.WCHAR * 32),
            ("DeviceString", wintypes.WCHAR * 128),
            ("StateFlags", wintypes.DWORD),
            ("DeviceID", wintypes.WCHAR * 128),
            ("DeviceKey", wintypes.WCHAR * 128),
        ]

    user32 = ctypes.windll.user32
    user32.EnumDisplayDevicesW.argtypes = [
        wintypes.LPCWSTR,
        wintypes.DWORD,
        ctypes.POINTER(DisplayDeviceW),
        wintypes.DWORD,
    ]
    user32.EnumDisplayDevicesW.restype = wintypes.BOOL
    attached_to_desktop = 0x1
    mirroring_driver = 0x8
    adapters: dict[str, dict[str, Any]] = {}
    index = 0
    while True:
        device = DisplayDeviceW()
        device.cb = ctypes.sizeof(DisplayDeviceW)
        if not user32.EnumDisplayDevicesW(None, index, ctypes.byref(device), 0):
            break
        index += 1
        name = str(device.DeviceString).strip()
        if not name or device.StateFlags & mirroring_driver:
            continue
        attached = bool(device.StateFlags & attached_to_desktop)
        current = adapters.get(name)
        if current is None:
            adapters[name] = {"name": name, "attached": attached}
        elif attached:
            current["attached"] = True
    return list(adapters.values())


def section_hardware(timeout: float) -> dict[str, Any]:
    """平台与硬件：OS、CPU、内存、加速器、磁盘与虚拟化标记。"""
    cpu_model = _cpu_model()
    memory = _memory_total()
    apple_silicon = sys.platform == "darwin" and platform.machine() == "arm64"
    display_adapters = _windows_display_adapters() if os.name == "nt" else None
    disks: list[dict[str, Any]] = []
    seen_devices: set[int] = set()
    for path in (Path.cwd(), Path.home()):
        try:
            device = path.stat().st_dev
        except OSError:
            device = None
        if device is not None and device in seen_devices:
            continue
        entry = _disk(path)
        if entry:
            if device is not None:
                seen_devices.add(device)
            disks.append(entry)
    return {
        "available": True,
        "owner": "resource-inventory",
        "source": "platform + 系统命令与 API（sw_vers / sysctl / /proc / nvidia-smi / pmset / EnumDisplayDevices）",
        "os": _os_profile(),
        "cpu": {
            "model": cpu_model,
            "physical": _physical_cores(),
            "logical": os.cpu_count(),
        },
        "memory": {"totalGiB": round(memory / 2**30, 1) if memory and memory > 0 else None},
        "accelerators": {
            "appleSilicon": apple_silicon,
            "chip": cpu_model if apple_silicon else None,
            "cuda": _nvidia_gpus(timeout),
            "displayAdapters": display_adapters,
        },
        "disks": disks,
        "lowPowerMode": _low_power_mode(),
    }


def _console_script_version(path: str, package: str, timeout: float) -> str | None:
    """POSIX 控制台脚本：读 shebang 解释器，再用包元数据取版本；Windows .exe 返回 None。"""
    try:
        first = Path(path).read_text(encoding="utf-8", errors="replace").splitlines()[0]
    except (OSError, IndexError):
        return None
    if not first.startswith("#!"):
        return None
    parts = first[2:].strip().split()
    if not parts:
        return None
    interpreter = parts[0]
    if Path(interpreter).name == "env" and len(parts) > 1:
        interpreter = shutil.which(parts[1]) or parts[1]
    code, stdout, _ = run_command(
        (interpreter, "-c", f"import importlib.metadata as m; print(m.version({package!r}))"),
        min(timeout, 10.0),
    )
    return first_line(stdout) if code == 0 else None


def section_runtimes(timeout: float) -> dict[str, Any]:
    """PATH 上常见运行时的版本与路径。"""
    found: list[dict[str, Any]] = []
    missing: list[str] = []
    for name, argv in TOOL_SPECS:
        # PowerShell 只在 Windows 上探测/启动；非 Windows 不为体检拉起 pwsh。
        if name == "pwsh" and os.name != "nt":
            continue
        located = shutil.which(argv[0])
        if not located:
            missing.append(name)
            continue
        code, stdout, stderr = run_command(argv, timeout)
        version = first_line(stdout) or first_line(stderr)
        if code != 0 and version.lower().startswith("usage:"):
            version = ""
        if code != 0 and name in METADATA_VERSION_FALLBACKS:
            fallback = _console_script_version(located, METADATA_VERSION_FALLBACKS[name], timeout)
            if fallback:
                version = fallback
                code = 0
        if code != 0 and not version:
            version = f"exit={code}"
        found.append({"name": name, "path": located, "version": version, "exit": code})
    return {
        "available": True,
        "owner": "resource-inventory",
        "source": "PATH 探测（shutil.which + 各工具版本命令，必要时读包元数据）",
        "tools": found,
        "missing": missing,
    }


def section_python_envs(
    skills_root: Path | None, timeout: float, projects: Sequence[str] = ()
) -> dict[str, Any]:
    """Python 解释器与可运行引擎层：委派 resilient-browser-fetch 的 check_environment.py。"""
    base = {"available": False, "owner": "resilient-browser-fetch"}
    if skills_root is None:
        return {**base, "reason": "未定位到 skill 目录，用 --skills-root 指定"}
    script = skills_root / "resilient-browser-fetch" / "scripts" / "check_environment.py"
    if not script.is_file():
        return {**base, "reason": f"缺少 {script}（sibling skill 可能未链接到同一目录）"}
    command = [sys.executable, "-X", "utf8", str(script), "--list-envs", "--json"]
    for project in projects:
        command.extend(["--project-root", project])
    code, stdout, stderr = run_command(command, max(timeout, SCAN_TIMEOUT))
    if code != 0 or not stdout.strip():
        return {**base, "reason": f"扫描失败（exit={code}）: {first_line(stderr)}"}
    try:
        data = json.loads(stdout)
    except json.JSONDecodeError as error:
        return {**base, "reason": f"扫描输出无法解析: {error}"}
    environments = []
    for entry in data.get("environments", []):
        packages = {name: version for name, version in (entry.get("packages") or {}).items() if version}
        environments.append(
            {
                "path": entry.get("path"),
                "version": entry.get("version"),
                "manager": entry.get("manager"),
                "source": entry.get("source"),
                "levels": entry.get("levels") or [],
                "engines": entry.get("engines") or [],
                "packages": packages,
                "ok": entry.get("ok"),
            }
        )
    recommended = next((e["path"] for e in environments if max(e["levels"] or [0]) >= 1), None)
    return {
        **base,
        "available": True,
        "source": str(script),
        "environments": environments,
        "recommended": recommended,
    }


def section_browsers(skills_root: Path | None) -> dict[str, Any]:
    """浏览器候选：委派 browser-automation 的 browser_discovery.py（模块 API）。"""
    base = {"available": False, "owner": "browser-automation"}
    if skills_root is None:
        return {**base, "reason": "未定位到 skill 目录，用 --skills-root 指定"}
    module_dir = skills_root / "browser-automation" / "scripts"
    if not (module_dir / "browser_discovery.py").is_file():
        return {**base, "reason": f"缺少 {module_dir / 'browser_discovery.py'}（sibling skill 可能未链接到同一目录）"}
    sys.path.insert(0, str(module_dir))
    try:
        module = importlib.import_module("browser_discovery")
        candidates = [item.as_dict() for item in module.discover_browsers()]
    except Exception as error:  # noqa: BLE001 - 发现失败只降级该组，不中断其它组
        return {**base, "reason": f"{type(error).__name__}: {error}"}
    return {
        **base,
        "available": True,
        "source": str(module_dir / "browser_discovery.py"),
        "candidates": candidates,
    }


def read_proxy_registry(registry: Path) -> dict[str, Any]:
    """读取代理登记文件的结构化内容；URL 脱敏，结构异常只降级该组。"""
    if not registry.is_file():
        return {"available": False, "reason": f"无登记文件: {registry}"}
    try:
        data = json.loads(registry.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as error:
        return {"available": False, "reason": f"登记文件无法解析: {error}"}
    if not isinstance(data, dict):
        return {"available": False, "reason": "登记文件顶层不是对象"}
    raw_entries = data.get("proxies", [])
    if not isinstance(raw_entries, list):
        return {"available": False, "reason": "登记文件 proxies 字段不是数组"}
    entries: list[dict[str, Any]] = []
    for item in raw_entries:
        if not isinstance(item, dict):
            continue
        url = item.get("url")
        entries.append(
            {
                "name": item.get("name"),
                "type": item.get("type"),
                "url": mask_url(url) if isinstance(url, str) and url else None,
                "source": item.get("source"),
                "verified": item.get("verified"),
                "notes": item.get("notes"),
            }
        )
    raw_instances = data.get("instances", [])
    instances: list[dict[str, Any]] = []
    if isinstance(raw_instances, list):
        for item in raw_instances:
            if not isinstance(item, dict):
                continue
            mixed = item.get("mixed")
            instances.append(
                {
                    "name": item.get("name"),
                    "mixed": mask_url(mixed) if isinstance(mixed, str) and mixed else None,
                    "controller": item.get("controller"),
                    "strategy": item.get("strategy"),
                    "listeners": item.get("listeners") if isinstance(item.get("listeners"), dict) else None,
                    "verified": item.get("verified"),
                    "notes": item.get("notes"),
                }
            )
    return {
        "available": True,
        "path": str(registry),
        "updated": data.get("updated"),
        "default": data.get("default"),
        "entries": entries,
        "instances": instances,
    }


def section_proxies(
    registry_path: Path,
    skills_root: Path | None,
    probe: bool,
    probe_budget: float,
) -> dict[str, Any]:
    """代理入口：环境变量、登记文件、（可选）活体探测。登记条目只说明上次核验，不等于现在可用。"""
    environment = {name: mask_url(value) for name in PROXY_VARS if (value := get_env(name))}
    report: dict[str, Any] = {
        "owner": "network-access",
        "env": environment,
        "registry": read_proxy_registry(registry_path),
    }
    if not probe:
        report["probe"] = {"ran": False, "reason": "默认不联网；需要可用性结论时加 --probe-proxy"}
        return report
    if skills_root is None:
        report["probe"] = {"ran": False, "reason": "未定位到 skill 目录，用 --skills-root 指定"}
        return report
    script = skills_root / "network-access" / "scripts" / "probe_local_proxies.py"
    if not script.is_file():
        report["probe"] = {"ran": False, "reason": f"缺少 {script}"}
        return report
    code, stdout, stderr = run_command(
        [sys.executable, "-X", "utf8", str(script), "--json", "--budget", str(probe_budget)],
        max(PROBE_TIMEOUT, probe_budget + 30.0),
    )
    if code != 0 or not stdout.strip():
        report["probe"] = {"ran": True, "ok": False, "reason": f"探测失败（exit={code}）: {first_line(stderr)}"}
        return report
    try:
        data = json.loads(stdout)
    except json.JSONDecodeError as error:
        report["probe"] = {"ran": True, "ok": False, "reason": f"探测输出无法解析: {error}"}
        return report
    report["probe"] = {
        "ran": True,
        "ok": True,
        "source": str(script),
        "target": data.get("url"),
        "direct": data.get("direct"),
        "usable": data.get("usable", []),
        "summary": data.get("summary", {}),
        "blindSpots": data.get("blindSpots", []),
    }
    return report


def section_network(
    skills_root: Path | None,
    projects: Sequence[str],
    registry_path: Path,
    probe: bool,
) -> dict[str, Any]:
    """源、镜像与代理配置：委派 network-access 的 check_network_env.py。"""
    base = {"available": False, "owner": "network-access"}
    if skills_root is None:
        return {**base, "reason": "未定位到 skill 目录，用 --skills-root 指定"}
    script = skills_root / "network-access" / "scripts" / "check_network_env.py"
    if not script.is_file():
        return {**base, "reason": f"缺少 {script}（sibling skill 可能未链接到同一目录）"}
    groups = ["python", "node", "conda", "git", "artifacts"]
    if projects:
        groups.append("projects")
    args = [
        sys.executable,
        "-X",
        "utf8",
        str(script),
        "--json",
        "--registry",
        str(registry_path),
        "--only",
        ",".join(groups),
    ]
    for path in projects:
        args.extend(["--project", path])
    if probe:
        args.append("--probe")
    code, stdout, stderr = run_command(args, SCAN_TIMEOUT if not probe else 180.0)
    if code != 0 or not stdout.strip():
        return {**base, "reason": f"检查失败（exit={code}）: {first_line(stderr)}"}
    try:
        data = json.loads(stdout)
    except json.JSONDecodeError as error:
        return {**base, "reason": f"检查输出无法解析: {error}"}
    if not isinstance(data, dict):
        return {**base, "reason": "检查输出不是对象"}
    return {**data, "available": True, "owner": "network-access", "source": str(script)}


def probe_venv_packages(venv_python: Path, timeout: float) -> dict[str, bool] | None:
    """在项目虚拟环境里检查关键包是否已安装；只做 import 探测，不安装任何东西。"""
    program = (
        "import importlib.util, json\n"
        f"names = {list(VENV_PROBE_PACKAGES)!r}\n"
        "print(json.dumps({name: importlib.util.find_spec(name) is not None for name in names}))\n"
    )
    code, stdout, _stderr = run_command([str(venv_python), "-X", "utf8", "-c", program], timeout)
    if code != 0 or not stdout.strip():
        return None
    try:
        data = json.loads(stdout)
    except json.JSONDecodeError:
        return None
    return data if isinstance(data, dict) else None


def section_project(raw_path: str) -> dict[str, Any]:
    """项目级资源：包管理器、脚本、测试工具与已安装证据，避免重复安装与现读配置猜测。"""
    root = Path(raw_path).expanduser()
    report: dict[str, Any] = {"owner": "web-app-testing", "root": str(root)}
    if not root.is_dir():
        return {**report, "available": False, "reason": f"目录不存在: {root}"}
    lockfiles = [name for name in LOCKFILE_MANAGERS if (root / name).is_file()]
    report["lockfiles"] = lockfiles
    report["packageManager"] = next((LOCKFILE_MANAGERS[name] for name in lockfiles), None)
    package_json = root / "package.json"
    if package_json.is_file():
        try:
            manifest = json.loads(package_json.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as error:
            report["packageJson"] = {"error": f"无法解析: {error}"}
        else:
            scripts = manifest.get("scripts") or {}
            deps = {**(manifest.get("dependencies") or {}), **(manifest.get("devDependencies") or {})}
            frameworks = sorted({TEST_DEPS[name] for name in deps if name in TEST_DEPS})
            report["packageJson"] = {
                "name": manifest.get("name"),
                "packageManager": manifest.get("packageManager"),
                "scripts": sorted(scripts),
                "testFrameworks": frameworks,
            }
    configs = sorted(
        str(match.relative_to(root)) for pattern in TEST_CONFIG_GLOBS for match in root.glob(pattern)
    )
    report["configFiles"] = configs
    report["virtualenvs"] = [name for name in (".venv", "venv", ".conda") if (root / name).is_dir()]
    bins_dir = root / "node_modules" / ".bin"
    installed: dict[str, Any] = {
        "nodeModulesBins": sorted(
            name
            for name in NODE_BIN_HINTS
            if any((bins_dir / f"{name}{suffix}").exists() for suffix in ("", ".cmd", ".ps1"))
        )
    }
    venv_python = next((root / rel for rel in VENV_PYTHON_CANDIDATES if (root / rel).is_file()), None)
    if venv_python:
        installed["venvPython"] = str(venv_python)
        packages = probe_venv_packages(venv_python, PROJECT_TIMEOUT)
        if packages is not None:
            installed["pythonPackages"] = packages
    report["installed"] = installed
    report["available"] = True
    return report


def build_report(args: argparse.Namespace) -> dict[str, Any]:
    """组装报告；单组失败只标记该组，不中断其余探测。--only 决定跑哪些组。"""
    selected = args.only or {
        "host",
        "hardware",
        "runtimes",
        "python-envs",
        "browsers",
        "proxies",
        "network",
        "projects",
    }
    skills_root = find_skills_root(args.skills_root)
    if skills_root is None and selected & {"python-envs", "browsers", "proxies", "network"}:
        logger.warning("未定位到 skill 目录；Python 环境、浏览器、代理与网络配置将标记为不可用")
    elif skills_root:
        logger.debug("skills root: %s", skills_root)
    project_consumers = {"projects", "network", "python-envs"}
    if args.project and not (selected & project_consumers):
        logger.warning("--project 已给出，但 --only 未包含使用项目配置的分组，忽略项目探测")
    registry = Path(
        args.registry
        or (os.getenv("RESOURCE_INVENTORY_PROXY_REGISTRY") or "").strip()
        or (Path.home() / ".config" / "proxy-resources.json")
    ).expanduser()
    report: dict[str, Any] = {
        "tool": SKILL_NAME,
        "generated": datetime.now().astimezone().isoformat(timespec="seconds"),
        "skillsRoot": str(skills_root) if skills_root else None,
    }
    if "host" in selected:
        report["host"] = section_host()
    if "hardware" in selected:
        report["hardware"] = section_hardware(args.timeout)
    if "runtimes" in selected:
        report["runtimes"] = section_runtimes(args.timeout)
    if "python-envs" in selected:
        report["pythonEnvs"] = section_python_envs(skills_root, args.timeout, args.project)
    if "browsers" in selected:
        report["browsers"] = section_browsers(skills_root)
    if "proxies" in selected:
        report["proxies"] = section_proxies(registry, skills_root, args.probe_proxy, args.probe_budget)
    if "network" in selected:
        report["network"] = section_network(skills_root, args.project, registry, args.probe_network)
    if "projects" in selected:
        report["projects"] = [section_project(path) for path in args.project]
    return report


def render_human(report: dict[str, Any]) -> str:
    """把报告渲染成便于人读的表格文本；--only 未选的分组不输出。"""
    lines: list[str] = [f"本机资源体检 {report['generated']}  (skills root: {report['skillsRoot'] or '未定位'})"]

    hardware = report.get("hardware")
    if hardware:
        os_info = hardware["os"]
        cpu = hardware["cpu"]
        memory = hardware["memory"].get("totalGiB")
        os_version = os_info.get("release") or os_info.get("version") or "?"
        build_text = f" ({os_info['build']})" if os_info.get("build") else ""
        cores = (
            f"{cpu['physical']} 物理 / {cpu['logical']} 逻辑"
            if cpu.get("physical")
            else f"{cpu.get('logical') or '?'} 逻辑"
        )
        lines.append(
            f"\n[平台与硬件] {os_info['name']} {os_version}{build_text} {os_info['arch']}"
            f"  {cpu.get('model') or 'CPU 型号未识别'}  {cores}  {memory or '?'} GiB"
        )
        flags = [name for name, on in (("WSL", os_info.get("wsl")), ("容器", os_info.get("container"))) if on]
        if flags:
            lines.append(f"  虚拟化: {', '.join(flags)}")
        accel = hardware.get("accelerators") or {}
        parts = []
        if accel.get("appleSilicon"):
            parts.append(f"Apple Silicon ({accel.get('chip') or '?'})")
        for gpu in accel.get("cuda") or []:
            memory_text = f" {gpu['memoryMiB']} MiB" if gpu.get("memoryMiB") else ""
            parts.append(f"CUDA: {gpu['name']}{memory_text}")
        lines.append(f"  加速器: {'；'.join(parts) or '未检测到 Apple Silicon / CUDA'}")
        adapters = accel.get("displayAdapters")
        if adapters is not None:
            names = "；".join(
                f"{item['name']}{'' if item.get('attached') else '（未连接）'}"
                for item in adapters
            )
            lines.append(f"  显示适配器: {names or '未检测到'}")
        for disk in hardware.get("disks") or []:
            lines.append(f"  磁盘 {disk['path']}: {disk['freeGiB']}/{disk['totalGiB']} GiB 可用")
        if hardware.get("lowPowerMode") is not None:
            lines.append(f"  低电量模式: {'开启' if hardware['lowPowerMode'] else '关闭'}")

    host = report.get("host")
    if host:
        env = host.get("environment") or {}
        lines.append(f"\n[会话环境] {host['platform']}  python {host['python']}")
        if env:
            for name, value in env.items():
                lines.append(f"  {name}={value}")
        else:
            lines.append("  未检测到虚拟环境/镜像相关变量")

    runtimes = report.get("runtimes")
    if runtimes:
        lines.append(f"\n[运行时] PATH 上找到 {len(runtimes['tools'])} 个")
        for tool in runtimes["tools"]:
            lines.append(f"  {tool['name']:<9} {tool['version'][:60]:<62} {tool['path']}")
        if runtimes["missing"]:
            lines.append(f"  缺失: {', '.join(runtimes['missing'])}")

    envs = report.get("pythonEnvs")
    if envs:
        if envs["available"]:
            lines.append(f"\n[Python 环境与引擎层] {len(envs['environments'])} 个候选（owner: {envs['owner']}）")
            for entry in envs["environments"]:
                levels = "/".join(str(level) for level in entry["levels"]) or "无"
                packages = ", ".join(f"{k} {v}" for k, v in entry["packages"].items()) or "无第三方包"
                lines.append(f"  层 {levels:<8} {entry['manager'] or '?':<20} {entry['path']}")
                lines.append(f"  {'':10} {entry['engines'] and ', '.join(entry['engines']) or '无'} | {packages}")
            if envs["recommended"]:
                lines.append(f"  建议（层 >= 1）: {envs['recommended']}")
        else:
            lines.append(f"\n[Python 环境与引擎层] 不可用: {envs['reason']}")

    browsers = report.get("browsers")
    if browsers:
        if browsers["available"]:
            lines.append(f"\n[浏览器] {len(browsers['candidates'])} 个候选（owner: {browsers['owner']}）")
            for item in browsers["candidates"]:
                mark = "可用" if item.get("eligible") else "不可用"
                lines.append(f"  [{mark}] {item.get('browser'):<9} {item.get('path')}  ({item.get('source')})")
            lines.append("  注: [可用] 仅表示候选文件格式可用，未做启动验证")
        else:
            lines.append(f"\n[浏览器] 不可用: {browsers['reason']}")

    proxies = report.get("proxies")
    if proxies:
        registry = proxies["registry"]
        lines.append(f"\n[代理] owner: {proxies['owner']}")
        env = proxies.get("env") or {}
        if env:
            for name, value in env.items():
                lines.append(f"  环境变量 {name}={value}")
        else:
            lines.append("  环境变量: 未设置 HTTP(S)_PROXY/ALL_PROXY/NO_PROXY")
        if registry.get("available"):
            lines.append(f"  登记: {registry['path']}（updated {registry.get('updated')}，默认 {registry.get('default')}）")
            for entry in registry["entries"]:
                lines.append(f"  {entry['name']}  {entry['url']}  上次核验 {entry['verified'] or '未知'}")
            if registry.get("instances"):
                lines.append(f"  实例: {len(registry['instances'])} 个")
                for inst in registry["instances"]:
                    lines.append(
                        f"    {inst['name']}  {inst['mixed'] or '-'}  controller={inst['controller'] or '-'}  "
                        f"策略={inst['strategy'] or '-'}  上次核验 {inst['verified'] or '未知'}"
                    )
            if registry["entries"] or registry.get("instances"):
                lines.append("  说明: 上次核验日期不代表当前可用；需要当前结论请加 --probe-proxy")
        else:
            lines.append(f"  登记不可用: {registry['reason']}")
        probe = proxies["probe"]
        if not probe.get("ran"):
            lines.append(f"  活体探测: 未运行（{probe['reason']}）")
        elif probe.get("ok"):
            lines.append(f"  活体探测: 可用入口 {len(probe['usable'])} 个，出口 {probe.get('direct')}")
        else:
            lines.append(f"  活体探测失败: {probe.get('reason')}")

    network = report.get("network")
    if network:
        lines.append(f"\n[网络与镜像] owner: {network.get('owner')}")
        if not network.get("available"):
            lines.append(f"  不可用: {network.get('reason')}")
        else:
            python = network.get("python") or {}
            pip = python.get("pip") or {}
            if pip:
                lines.append(f"  pip: {pip.get('indexUrl') or '默认'}（source={pip.get('source') or '?'}）")
            uv = python.get("uv") or {}
            if uv:
                lines.append(f"  uv: {'已安装' if uv.get('available') else '未检测到'}；{uv.get('note')}")
            npm = (network.get("node") or {}).get("npm") or {}
            if npm:
                lines.append(f"  npm: registry={npm.get('registry')}（source={npm.get('source') or '?'}）")
            conda = network.get("conda") or {}
            if conda.get("available"):
                lines.append(f"  conda channels: {', '.join(conda.get('channels') or []) or '未配置'}")
            git = network.get("git") or {}
            if git.get("available"):
                lines.append(
                    f"  git insteadOf: {len(git.get('insteadOf') or [])} 条"
                    f"；代理: {len(git.get('proxies') or [])} 条"
                )
            artifacts = network.get("artifacts") or {}
            artifact_env = artifacts.get("env") or {}
            if artifact_env:
                lines.append("  制品变量: " + "  ".join(f"{key}={value}" for key, value in artifact_env.items()))
            for project in network.get("projects") or []:
                if project.get("available"):
                    lines.append(f"  项目: {project['root']}（锁文件 {len(project.get('lockfiles') or [])} 个）")
            probe = network.get("probe") or {}
            if probe.get("ran"):
                results = probe.get("results") or []
                ok = sum(1 for item in results if item.get("ok"))
                lines.append(f"  探测: {len(results)} 项，成功 {ok}（route={probe.get('route')}）")
            else:
                lines.append(f"  探测: 未运行（{probe.get('reason')}）")

    for project in report.get("projects", []):
        if not project.get("available"):
            lines.append(f"\n[项目 {project['root']}] 不可用: {project['reason']}")
            continue
        lines.append(f"\n[项目 {project['root']}] owner: {project['owner']}")
        lines.append(f"  包管理器: {project['packageManager'] or '未从 lockfile 判定'}  锁文件: {', '.join(project['lockfiles']) or '无'}")
        manifest = project.get("packageJson") or {}
        if manifest:
            lines.append(f"  脚本: {', '.join(manifest.get('scripts') or []) or '无'}")
            lines.append(f"  测试框架: {', '.join(manifest.get('testFrameworks') or []) or '未从依赖判定'}")
        lines.append(f"  配置文件: {', '.join(project['configFiles']) or '无'}")
        installed = project.get("installed") or {}
        if installed.get("nodeModulesBins"):
            lines.append(f"  已装 node_modules 入口: {', '.join(installed['nodeModulesBins'])}")
        if installed.get("pythonPackages"):
            found = [name for name, ok in installed["pythonPackages"].items() if ok]
            lines.append(f"  项目虚拟环境已装: {', '.join(found) or '无'}")
        if project["virtualenvs"]:
            lines.append(f"  项目内虚拟环境: {', '.join(project['virtualenvs'])}")
    return "\n".join(lines)


def main(argv: Sequence[str] | None = None) -> int:
    """入口函数：返回进程退出码。"""
    logging.basicConfig(
        level=logging.DEBUG if "--verbose" in (argv or sys.argv) else logging.WARNING,
        format="%(asctime)s [%(levelname)s] %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
        stream=sys.stderr,
    )
    args = parse_args(argv)
    try:
        report = build_report(args)
    except Exception:  # 顶层兜底：失败要带堆栈退出，不静默
        logger.exception("资源体检失败")
        return 1
    if args.json:
        sys.stdout.write(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
    else:
        sys.stdout.write(render_human(report) + "\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
