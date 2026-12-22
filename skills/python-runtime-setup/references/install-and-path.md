# 安装与 PATH

命令中的 `<version>`、`<minor>` 用实际值替换。改 PATH、装全局工具或动执行策略前先说明影响；优先用户级，不默认要求管理员。

## 先复用已有安装

1. 运行 `uv --version`、`uvx --version`、`python -m uv --version`。
2. Windows 用 `where.exe uv`、`where.exe uvx`；Linux/macOS 用 `command -v uv`、`command -v uvx`。
3. 如果 `uv` 找不到但 `python -m uv` 可用，说明 uv 二进制通常已随 Python 包装在用户脚本目录，只是目录不在 PATH：
   - Windows：通常为 `%APPDATA%\Python\Python3<minor>\Scripts`；
   - Linux/macOS：通常为 `~/.local/bin`。
   先补 PATH，不重装。
4. 如果两处版本不同，保留一套；不要继续叠加安装。

`python -m uv` 是启动器，会在已知脚本目录中寻找 `uv` 二进制；它不是第二个 uv。移动或删除二进制后，启动器可能失效。

## Windows

### standalone 安装器

```powershell
powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"
```

安装到 `%USERPROFILE%\.local\bin`；安装器通常会处理 PATH。新开终端后验证：

```powershell
uv --version
uvx --version
where.exe uv
```

更新用 `uv self update`。卸载时删除 `uv.exe`、`uvx.exe`、`uvw.exe`；缓存和工具目录按需清理。

### winget

```powershell
winget install --id=astral-sh.uv -e
winget upgrade --id=astral-sh.uv -e
```

### Scoop

```powershell
scoop install main/uv
scoop update uv
```

Scoop 的 shim 在用户或全局 Scoop 的 `shims` 目录，通常已在 PATH。不要与 standalone 同时保留。

### pipx

```powershell
pipx install uv
pipx upgrade uv
```

### pip --user

```powershell
python -m pip install --user uv
python -m pip install --user --upgrade uv
```

二进制通常落在 `%APPDATA%\Python\Python3<minor>\Scripts`，该目录默认不一定在 PATH。需要时把该目录加入用户 PATH；不要把 uv 安装到每个项目 venv。

### PATH 追加（用户级）

先备份当前用户 PATH，再追加；把 `<minor>` 替换为实际 Python 版本：

```powershell
$dir = Join-Path $env:APPDATA 'Python\Python3<minor>\Scripts'
$current = [Environment]::GetEnvironmentVariable('PATH', 'User')
if (($current -split ';') -notcontains $dir) {
    [Environment]::SetEnvironmentVariable('PATH', ($current.TrimEnd(';') + ';' + $dir), 'User')
}
```

新开终端生效。若 PATH 含 `%VAR%` 展开项，改用注册表 `HKCU:\Environment` 的 `Path` 并保留 `ExpandString` 类型，避免把变量展开成固定值。

## Linux / macOS

### standalone 安装器

```bash
curl -LsSf https://astral.sh/uv/install.sh | sh
```

安装到 `~/.local/bin`；确认该目录在 PATH：

```bash
export PATH="$HOME/.local/bin:$PATH"   # 写入 ~/.bashrc 或 ~/.zshrc 后重开 shell
uv --version
command -v uv
```

更新用 `uv self update`。

### Homebrew

```bash
brew install uv
brew upgrade uv
```

### pipx / pip --user

```bash
pipx install uv
pipx upgrade uv
# 或
python3 -m pip install --user uv
python3 -m pip install --user --upgrade uv
```

pip --user 的脚本目录通常是 `~/.local/bin`；确认其在 PATH。

## 工具可执行目录

`uv tool install` 的可执行文件必须在 PATH 才能直接调用。用 `uv tool dir --bin` 查看目录；不在 PATH 时，可运行 `uv tool update-shell` 写入常见 shell 配置，或手动把该目录加入 PATH。`uv tool update-shell` 会修改 shell 配置文件，执行前确认影响。

## 常用开发工具安装

`ruff`、`pyright`、`mypy`、`pytest` 属项目级开发与质量工具，默认装进项目环境；只有需要脱离项目、供其他程序调用的 CLI 才考虑全局安装。

| 场景 | 命令 |
| --- | --- |
| 项目内（推荐） | `uv add --dev ruff pyright pytest`；随后用 `uv run ruff check .`、`uv run ruff format .`、`uv run pyright`、`uv run pytest` |
| 已有 pip / venv 项目 | 激活项目环境后 `python -m pip install ruff pyright pytest`，或写入项目开发依赖文件 |
| 全局 CLI（脱离项目、供其他程序调用） | `uv tool install ruff`、`uv tool install pyright`、`uv tool install mypy`；升级用 `uv tool upgrade ruff` 等对应命令 |
| 一次性执行 | `uvx ruff check .`、`uvx pyright` |
| 没有 uv | `pipx install ruff`、`pipx install pyright`；pyright 也可用 `npm i -g pyright`（需要 Node.js） |

Windows、Linux、macOS 命令相同；uv 本身未安装时先按上文平台方式装好。全局工具的入口目录需在 PATH，用 `uv tool dir --bin` 查看，Windows 用 `where.exe ruff`、Linux/macOS 用 `command -v ruff` 核对。

### 国内网络与镜像

这些工具从包索引下载；源选择、代理与回退按 [network-access](../../network-access/SKILL.md) 的依赖下载执行。先运行只读体检脚本看当前生效配置，选中镜像后用目标包固定版本实测，不把一次可用的源写成永久默认。以下是任务级临时变量，关闭终端即失效：

Windows PowerShell：

```powershell
$env:UV_DEFAULT_INDEX = 'https://mirrors.ustc.edu.cn/pypi/simple'
$env:npm_config_registry = 'https://registry.npmmirror.com'
```

Linux / macOS：

```bash
export UV_DEFAULT_INDEX='https://mirrors.ustc.edu.cn/pypi/simple'
export npm_config_registry='https://registry.npmmirror.com'
```

- uv 不读取 pip 的 `pip.conf` 或 `PIP_INDEX_URL`；用 `uv --default-index <已核验simple源>`、`UV_DEFAULT_INDEX` 或项目 `[[tool.uv.index]]` 指定索引。
- `pyright` 用 npm 安装时走 npm registry；用 `uv tool install pyright` 或 `uv add --dev pyright` 时走 PyPI 索引。工具首次运行若还要下载其他组件（如 Node.js），按实际下载目标另查路线，包索引镜像不覆盖这些下载。
- 镜像缺少目标版本时，按 `network-access` 回退官方源一次。uv 管理的 Python 运行时下载不受 PyPI 镜像控制，用已有解释器或按 `UV_PYTHON_INSTALL_MIRROR` 处理。
- 安装 uv 本身较慢时，优先用系统已有的包管理器（winget、Scoop、Homebrew）或 `pipx` / `python -m pip install --user uv`，复用已配置的 PyPI 镜像；官方安装脚本不可达时按 `network-access` 走已登记代理，不使用公开代理列表。

### 开发工具验收

```powershell
ruff --version
pyright --version
uv tool list
where.exe ruff
```

```bash
ruff --version
pyright --version
uv tool list
command -v ruff
```

项目内改用 `uv run ruff check .`、`uv run pyright`、`uv run pytest` 确认实际环境；`pipx` 或 npm 安装的 pyright 用相同命令核对 `--version`。

## 验收

```powershell
uv --version
uvx --version
python -m uv --version
uv cache dir
where.exe uv
```

```bash
uv --version
uvx --version
python3 -m uv --version
uv cache dir
command -v uv
```

- `uv` 与 `python -m uv` 版本应一致；不一致说明有两套安装。
- `where.exe uv` / `command -v uv` 应只指向计划保留的一套；多个结果先清理再继续。
- PATH 修改后必须新开终端；已打开的进程不会自动刷新。
- 不把 uv 装进项目 venv；项目环境只装项目依赖。
