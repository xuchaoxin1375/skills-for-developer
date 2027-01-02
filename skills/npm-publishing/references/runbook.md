## npm 发布执行手册

以下命令中的 `<package>`、`<version>`、`<scope>`、`<owner>/<repo>` 替换为实际值。发布前先读 [SKILL.md](../SKILL.md) 的约束与边界。

### 1. 预检

```bash
node -v
npm -v
pnpm -v
npm whoami --registry=https://registry.npmjs.org
npm view <package> version --registry=https://registry.npmjs.org
```

- `npm view` 返回 404 只表示包名未占用；组织/scope 是否可用要在 npm 网站或创建组织页面确认。
- 全局 registry 若为镜像，后续命令统一显式带 `--registry=https://registry.npmjs.org`。
- 公开文档预检：复读根 README 与每个包级 README，确认只描述当前包自身；用原宿主项目名、内部仓库名及“迁移/抽取/vendor”等词搜索，命中项逐条判断是否属于外部读者不需要的背景或内部消费细节。采用案例/合作方信息如保留，应独立成节且真实可公开。

### 2. 打包与检查 tarball

```bash
pnpm pack:packages
tar -xOf dist-packages/<package>-<version>.tgz package/package.json
tar -tzf dist-packages/<package>-<version>.tgz | head -40
```

确认：

- `name`、`version` 正确；
- `dependencies` 不含 `workspace:*`；
- 包含 `README.md`、`LICENSE`、`dist` 与正确 `exports`。

### 3. 首次发布（二选一）

**方式 A：OTP 直接发布**

```bash
npm publish ./dist-packages/<package>-<version>.tgz \
  --access public \
  --registry=https://registry.npmjs.org \
  --otp=<authenticator-code>
```

按依赖顺序逐个发布；同一个 OTP 若在有效期内可复用，过期则重新获取。

**方式 B：staged publishing + 网页批准**

1. 使用 `npm stage publish`（或在可信脚本中调用 `libnpmpublish` 的 `stage: true`）上传 tarball，无需 OTP。
2. 打开 npmjs.com → Staged Packages，等待自动审核从 `Validating` 变为 `staged`。
3. 勾选需要发布的版本批量 Approve，完成一次 2FA；页面显示成功后再核对 registry。
4. `0.0.0-stage` 是 staged 机制的占位版本，不要作为正式版本使用。

### 4. 配置 Trusted Publisher

对每个包在 npm 页面完成：

1. 包 Settings → Trusted Publisher → Add GitHub Actions。
2. 填 GitHub 用户/组织、仓库名、workflow 文件名（例如 `publish.yml`），勾选 `Allow npm publish`。
3. 保存后状态为 `Pending validation`；下一次通过该工作流成功发布后变 `Valid`。

工作流最小骨架：

```yaml
name: Publish npm packages

on:
  push:
    tags:
      - "v*"

permissions:
  contents: read
  id-token: write

jobs:
  publish:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
        with:
          version: 12.4.1
          run_install: false
      - uses: actions/setup-node@v6
        with:
          node-version: "24"
          registry-url: "https://registry.npmjs.org"
          cache: "pnpm"
      - run: pnpm install --frozen-lockfile
      - run: pnpm verify
      - run: pnpm pack:packages
      - run: npm publish ./dist-packages/<core>-*.tgz --access public --provenance
      - run: npm publish ./dist-packages/<ui>-*.tgz --access public --provenance
      - run: npm publish ./dist-packages/<presets>-*.tgz --access public --provenance
```

要点：

- `package.json` 的 `repository.url` 必须匹配公开 GitHub 仓库；
- workflow 文件名必须与 npm 设置一致；
- 打 `v<version>` 标签前先提交并推送版本提交；
- 发布后等待自动审核完成，再核对版本与 provenance。

### 5. 发布后验证

工作流成功只表示发布步骤返回；npm 的异步处理和自动审核会让多包分批可见。先对每个包用有上限的退避轮询确认版本元数据可读且 `dist-tags` 指向新版本：

```bash
npm view <package>@<version> version dist-tags --registry=https://registry.npmjs.org
```

- 在版本元数据可读前，不要请求 tarball 地址、运行 `npm pack` 或开始干净安装；过早 404 可能被 registry 边缘缓存，导致版本就绪后安装仍短暂返回 E404。若已触发，等待缓存过期后重试，不重复发布。
- 所有目标包都就绪后再核对 provenance：

```bash
npm view <package>@<version> dist.attestations --json --registry=https://registry.npmjs.org
```

在干净临时项目安装并运行冒烟测试：

```bash
pnpm add <package>@<version> ...
node -e "import('<package>').then(m => console.log(Object.keys(m).slice(0, 5)))"
```

同时检查 npm 页面 README、LICENSE、Repository 链接和 Trusted Publisher 状态。

### 6. 本地 vendored tarball 刷新

同版本替换本地 tarball 后若安装内容未变：

```bash
# 推荐：升级版本号，保持已发布版本不可变
# 或删除 pnpm 缓存中的旧包目录后强制重装
pnpm install --force
```

安装后直接读取 `node_modules/<package>/dist/...` 的 `.d.ts`/JS/CSS 确认内容已更新，不能只看 `pnpm-lock.yaml` 的 integrity。
