---
name: npm-publishing
description: >
  npm 包公开发布与持续发布：免费发布渠道与 scope 选择、package.json 元数据与包级 README/LICENSE、
  公开 README 面向外部读者（去除原宿主项目、迁移史与内部消费细节，可选应用案例板块）、
  pnpm workspace 多包打包与依赖顺序、2FA/OTP 与 staged publishing、GitHub Actions Trusted Publishing (OIDC)
  与 provenance、自动化审核等待与发布后验证、本地 vendored tarball 刷新。用于首次发布 npm 包、npm publish
  卡住/要求 OTP、Trusted Publisher 配置、provenance 验证、workspace:* 依赖或本地 tarball 不生效等场景；
  仓库治理与通用 CI 控制归 repo-gov，Node/pnpm 运行时安装归 nodejs-runtime-setup。
---

## 适用范围与边界

- 面向公开发布的 JavaScript/TypeScript 包（单包或 pnpm workspace 多包），覆盖首次发布、后续自动发布与消费验证。
- 不负责应用运行架构、许可证选择或通用 CI 权限模型；许可证、仓库治理和供应链原则按 `repo-gov`。
- 不把长期 token 当作默认发布方式；优先公开 npm + Trusted Publishing，只有首次发布或受限制环境才临时使用 OTP/网页审批。
- 不把“命令退出成功”当作发布成功；以 registry 版本、Trusted Publisher 状态、provenance 和干净消费者安装为准。

详细命令、工作流模板与验证片段见 [npm 发布执行手册](references/runbook.md)。

## 发布前检查

### 渠道与命名

- 公开 npm 的免费方案：无作用域包免费且天然公开；scoped 包需要拥有 scope（免费组织仅支持公开包，私有包需要付费方案）。
- 发布前同时确认**包名**与 **scope/组织名**：`npm view <package> version --registry=https://registry.npmjs.org` 返回 404 只证明包名未占用，不能证明 scope 可用；组织名可能在包名空闲时仍不可用。
- scope/组织名不可用时不要卡住：优先改用个人 scope（`@<npm-user>/<package>`）或免费的无作用域公开包名，并同步修改代码导入、依赖、锁文件、文档、skill 示例与 vendored tarball。
- GitHub Packages 的 npm registry 即使公开包也要求认证，不适合作为面向公众的首选；JSR 可作为备选但需要独立发布命令和兼容性验证。
- 全局 `.npmrc` 可能指向镜像源；发布和核对版本时显式指定 `--registry=https://registry.npmjs.org`。认证 token 按 registry host 存储，自定义脚本不能只传 `token`，要按 npm-registry-fetch 的 `//registry.npmjs.org/:_authToken` 形式传入。

### 包内容与元数据

- 每个包独立拥有 `README.md` 与 `LICENSE`；根目录 README/LICENSE 不会自动进入子包 tarball。确认 tarball 中包含 README、LICENSE、`dist` 与 `package.json`。
- 公开包的根 README 与每个包级 README 面向从未接触过原项目的读者：只写包自身用途、安装、导出、用法、样式/主题、限制与许可；不写原宿主项目、内部仓库名、迁移/抽取过程、内部消费方与 vendored 细节或内部流程文档。展示采用情况时可单独设置可选的“应用案例 / 采用方 / 合作方”板块，只写真实公开案例，不与迁移史混写。
- 发布前补齐 `description`、`license`、`repository`（monorepo 带 `directory`）、`homepage`、`bugs`、`keywords`、`publishConfig.access = "public"`；`repository.url` 要与后续 Trusted Publishing/provenance 的公开仓库一致。
- 使用 `pnpm pack:packages` 或 `pnpm publish` 生成/发布 tarball，确保 `workspace:*` 被改写为真实版本；不要直接对含 `workspace:*` 的源码目录执行普通 `npm publish`。
- 解包检查 tarball manifest：包名、版本、依赖版本、README/LICENSE、导出映射与 CSS 入口；多包发布按依赖顺序（core → ui → presets）进行。
- 包级样式与令牌也要按外部消费者检查：默认令牌用低优先级选择器（如 `:where(:root)`）避免覆盖宿主变量；确认深色令牌、共享浮层/滚动条样式与回退规则都在包内，而不是只存在于宿主项目。
- 发布前在干净临时项目安装 tarball，至少验证主入口、子路径导出、类型声明、CSS 入口和一次真实渲染；发布后再用 npm registry 重复一次。

## 首次发布与 2FA

- 交互登录使用 `npm login --auth-type=web --registry=https://registry.npmjs.org`，由用户完成安全密钥/Passkey 验证，再用 `npm whoami --registry=https://registry.npmjs.org` 核对账号。
- 登录成功不等于发布不需要 2FA：账号可能对写入要求一次性密码（OTP）。非交互/agent shell 可能因等待 OTP 或标准输入而挂起；不要把输出管到会缓冲到结束的命令里，否则看不到登录或验证 URL。
- 首次发布可选两种方式：
  - 从认证器取得 OTP，执行 `npm publish ./dist-packages/<package>-<version>.tgz --access public --registry=https://registry.npmjs.org --otp=<code>`。
  - 使用 staged publishing：`npm stage publish` 上传后，在 npmjs.com 的 Staged Packages 页面用 2FA 批准；多个包可批量批准，一次验证完成。staged 版本会先进入 `Validating` 自动审核，审核完成前 Approve 禁用，通常需要数分钟；等待期间不要重复上传同一版本。
- staged publishing 会在 registry 产生 `0.0.0-stage` 占位版本；它是机制占位，不是正式发布版本，不要把它当作 latest 或版本列表异常。
- Windows 下发布本地 tarball 时使用 `./dist-packages/...tgz` 或绝对路径；省略 `./` 的路径在部分 npm 版本上会被错误解析或卡住。
- 若进程无输出且 CPU 很低，先检查是否在等待 OTP/标准输入、是否有代理/registry 网络请求，再终止重试；不要连续重复提交发布请求。

## Trusted Publishing 与 provenance

- 首次发布完成后再配置 Trusted Publisher：npm 包页面 Settings → Trusted Publisher → GitHub Actions；填写 GitHub 用户/组织、仓库名、**workflow 文件名**（只填文件名，如 `publish.yml`），勾选 `Allow npm publish`（`npm stage publish` 默认允许；dist-tag 权限按需另开）。
- 配置保存后状态通常是 `Pending validation`，必须在有效期内用该工作流成功发布一次才变为 `Valid`。同一个版本不能重复发布；若截止期临近，发布一个只改版本号的 patch 版本来验证配置与工作流。
- 工作流要求：GitHub 托管 runner、`permissions: id-token: write` 与 `contents: read`、公开仓库和公开包、`package.json` 的 `repository.url` 匹配公开仓库、workflow 文件名与 npm 设置完全一致；npm CLI >= 11.5.1、Node >= 22.14。使用 `npm publish ./dist-packages/<package>.tgz --access public --provenance`，按依赖顺序发布，不要依赖 `workflow_call`/手动 `workflow_dispatch` 验证发布身份。
- 推荐用 `v*` 标签触发发布；打标签前先提交并推送代码，标签提交与发布版本一致。
- Trusted Publishing 发布后 npm 仍会异步处理和自动审核，多包可能分批可见；版本可能短暂 404 或页面显示 `Validating`。用有上限的退避轮询逐包确认版本元数据与 `dist-tags` 就绪，不把临时 404 当成发布失败或重复发布。
- 版本元数据可读前不要探测 tarball 地址或开始干净安装：registry 边缘缓存可能把过早的 404 缓存下来，使后续正常安装也短暂 E404。若已触发，等待缓存过期后重试，不重复上传或用提升版本号掩盖。
- 发布后检查：`npm view <package>@<version> dist.attestations --json --registry=https://registry.npmjs.org` 有 SLSA provenance；npm 页面 README/LICENSE/仓库链接正常；发布涉及的每个包 Trusted Publisher 状态为 `Valid`。

## 本地 vendored tarball 与缓存

- 本地 `file:` tarball 文件名和版本不变但内容变化时，pnpm 可能继续使用 `node_modules/.pnpm/<pkg>@file+vendor...` 里的旧副本，即使锁文件 integrity 已更新；表现为类型/导出仍是旧内容。
- 解决方式：升级版本号（推荐，发布版本应不可变），或删除对应的 `.pnpm` 缓存目录后执行 `pnpm install --force`，并直接检查安装后的 `.d.ts`/JS/CSS 内容。不要只改锁文件就认为消费方已更新。
- 包名或 scope 改名后，要同步清理旧的 `node_modules/.pnpm` 目录并重装；旧 scope 目录可能残留。

## 故障速查

| 现象 | 优先检查 | 处理 |
| --- | --- | --- |
| 组织名/scope 不可用 | 组织名是否被占用或命名受限 | 改用个人 scope 或免费无作用域包名，并全局同步引用 |
| 发布返回 E404 | 是否缺少认证头、registry 是否写错、tarball 路径是否缺少 `./` | 核对 `--registry` 与 token 配置键；使用 `./` 路径或自定义脚本的 `//host/:_authToken` |
| 发布挂起无输出 | 是否等待 OTP/标准输入、输出是否被缓冲 | 用非缓冲输出或 staged publishing；确认进程状态后终止重试 |
| EOTP/需要 OTP | 账号写入 2FA 策略 | 用认证器 OTP，或 staged publish 后在 npmjs.com 批量 2FA 批准 |
| `workspace:*` 被发布 | 是否从源码目录直接 `npm publish` | 用 `pnpm pack`/`pnpm publish`，解包核对依赖已改写 |
| Trusted Publisher 一直 Pending | 是否尚未通过 OIDC 发布、workflow 文件名或仓库不匹配 | 修正配置后推送标签发布新版本；核对 `repository.url` 与 `id-token: write` |
| 新版本短暂 404 / 干净安装 tarball 404 | 自动审核与异步处理；或过早探测 tarball 触发了边缘 404 缓存 | 逐包等待版本元数据就绪再安装，不提前探测 tarball；已缓存则等待数分钟后重试，不重复发布 |
| 本地 tarball 更新不生效 | pnpm 缓存了同版本旧 tarball | 升版本或清理 `.pnpm` 目录后强制重装 |
| 消费者样式/令牌异常 | 包内是否缺 CSS 规则或深色令牌；是否用 `:root` 覆盖宿主 | 补齐包内样式与低优先级令牌，干净项目重新构建验证 |

## 自检

- [ ] 发布前已确认包名、scope/组织名、许可证、包级 README/LICENSE 与元数据。
- [ ] 根 README 与包级 README 已按外部读者复读，不含原宿主项目、迁移/抽取史、内部消费细节或内部流程文档（可选采用案例板块独立成节）。
- [ ] tarball 依赖已从 `workspace:*` 改写为真实版本，发布顺序与依赖一致。
- [ ] 首次发布/2FA 方案明确，没有把登录成功当作发布成功。
- [ ] Trusted Publisher 字段与工作流一致，发布后有 provenance 与 `Valid` 状态。
- [ ] 多包发布已逐包等待 registry 版本元数据与 `dist-tags` 就绪，未在就绪前探测 tarball 触发 404 负缓存。
- [ ] 已在干净项目从 registry 安装并验证导出、类型、样式和真实渲染。
- [ ] 本地消费方若使用 vendored tarball，已清缓存或升级版本并核对安装内容。

## 验证协议

1. 运行仓库的完整检查与构建，确认 tarball 内容。
2. 核对 registry 版本、dist-tags、Trusted Publisher 状态与 attestations。
3. 在隔离临时目录执行 `pnpm add <package>@<version> ...` 并运行导入/渲染/CSS 解析冒烟测试。
4. 核对发布仓库工作区、标签、GitHub Actions 运行结论与远端对齐状态。
