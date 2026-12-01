## 方案矩阵与场景对照

> 何时读：需要具体版本、体积量级、能力对比或场景映射来定方案时。只读展示的排版细节不在这里。

### 版本与事实（核对于 2026-12）

| 方案 | 版本 | 协议 | 定位 |
|---|---|---|---|
| CodeMirror 6 | `codemirror` 6.0.2 / `@codemirror/view` 6.44 | MIT | 模块化编辑器内核，功能在 `@codemirror/*` 子包里按需装 |
| Monaco Editor | 0.58.0 | MIT | VS Code 编辑器内核，npm 包解压约 80 MB / 1900+ 文件 |
| Ace | `ace-builds` 1.45.2 | BSD-3 | 老牌浏览器编辑器，语言最多但架构落后一代 |
| Shiki | 4.6.0 | MIT | TextMate 语法静态高亮，与 VS Code 配色一致 |
| Prism / highlight.js | 1.30.0 / 11.12.0 | MIT | 正则式高亮，核心 10 KB 级 |
| react-simple-code-editor | — | MIT | textarea + 高亮层叠，不做 IDE 幻想时的轻量可编辑块 |

三条会改变结论的事实：

- **Monaco 官方不支持移动浏览器**（README FAQ 原文 "No"），触摸选择与软键盘不可用。
- **Monaco 的 AMD 分发已废弃**，只剩 ESM；worker、CSS、`codicon.ttf` 仍需单独处理，`file://` 下必然起不了 worker。
- **CodeMirror 6 有官方 LSP 客户端** `@codemirror/lsp-client`（2025-08 起），"要 LSP 只能上 Monaco" 已不成立。

### 实测体积

单入口 ESM 打包 + minify，统计 gzip / brotli，未做 vendor 拆分与共享 chunk，因此是偏保守的绝对值；相对差距可信。

| 方案 | raw | gzip | brotli |
|---|---|---|---|
| Prism core + 一种语言 | 24 KB | 8 KB | 7 KB |
| highlight.js core + 一种语言 | 27 KB | 11 KB | 10 KB |
| react-simple-code-editor + Prism | 33 KB | 11 KB | — |
| Shiki 精细包（1 语言 + 1 主题 + JS 引擎） | 345 KB | 72 KB | 61 KB |
| CodeMirror 6 极简（行号 + 一种语言） | 365 KB | 125 KB | 106 KB |
| CodeMirror 6 `basicSetup` + 一种语言 | 495 KB | 166 KB | 140 KB |
| CodeMirror 6 `@codemirror/merge`（diff） | 386 KB | 132 KB | 112 KB |
| Ace + 一种 mode + 一种 theme | 495 KB | 139 KB | 116 KB |
| Monaco 核心（`editor.api`，无语言包） | 2744 KB | 708 KB | 562 KB（另加 CSS 91 KB） |
| Monaco 全量（含 basic-languages） | 4550 KB | 1184 KB | 916 KB（另加 CSS 176 KB、字体 154 KB） |
| Monaco `ts.worker`（IntelliSense） | 6750 KB | 1490 KB | 独立线程，另算 |
| Shiki 全量 bundle | 9510 KB | 1595 KB | 1090 KB |

换算：CodeMirror 6 全功能约是 Monaco 核心的 1/4；Monaco 想要"像 VS Code 那样补全"，实际代价约 1.2 MB + 1.5 MB ≈ 2.7 MB gzip。

复测方法（版本变化后重跑，别沿用上表）：

```bash
npm i codemirror @codemirror/lang-javascript @codemirror/merge monaco-editor shiki ace-builds
npx esbuild entry.js --bundle --minify --format=esm --target=es2022 --outfile=out.js
node -e "const b=require('fs').readFileSync('out.js');console.log(b.length>>10, require('zlib').gzipSync(b).length>>10)"
```

Monaco 需额外 `--loader:.css=css --loader:.ttf=file`，worker 单独打包测量；Shiki 全量导入与精细包差距超过 20 倍，别用全量。

### 能力矩阵

| 维度 | CodeMirror 6 | Monaco | Ace |
|---|---|---|---|
| 移动端 / 触摸 | 用平台原生选择与编辑 | 官方不支持 | 勉强可用 |
| 无障碍 | 作为一等目标 | 有集成指南，体验一般 | 弱 |
| 十万行级文档 | 视口渲染，官方有百万行 demo | 强 | 强 |
| 语言覆盖 | 20+ 官方 lang 包，可复用 CM5 mode | 30+ 主流语言 | 120+ |
| TS/JS 智能提示 | 需接 tsserver 或 LSP | 内置 ts worker | 无 |
| Diff | `@codemirror/merge` | `DiffEditor`，成熟 | 无 |
| LSP | 官方 `@codemirror/lsp-client` | 官方 `monaco-lsp-client` | 无 |
| 协作编辑 | 与 Yjs 生态结合最成熟 | 可用但重 | 无 |
| 打包友好度 | 纯 ESM、tree-shakable、无 worker 强依赖 | 需 worker + CSS + 字体 | 需按需 require |
| 主题 | 需自己写，官方给少量示例主题 | 可直接用 VS Code 主题 | 主题多但旧 |

### 十类场景对照

| 场景 | 关键约束 | 推荐 | 不选 |
|---|---|---|---|
| 文档、博客、教学代码块 | 首屏、SEO、高亮准确 | Shiki 构建期生成静态 HTML | 任何编辑器 |
| 日志、配置、审计记录查看 | 大文件、行锚点、搜索 | Shiki SSR + 前端搜索，超大降级纯文本 | Monaco |
| 小片段编辑（SQL、正则、JSON、模板） | 轻、快、手机能用 | CodeMirror 6 + 单语言包 | Monaco、Ace |
| 单文件编辑 + 改动审阅 | diff 体验 | CodeMirror 6 + `@codemirror/merge` | 自己拼 diff 文本 |
| 多文件工作台（文件树、跳转、终端） | 工程级导航 | Monaco + LSP，或直接嵌 code-server | 用 CodeMirror 手搓文件树 |
| TS/JS 类型级补全与报错 | 语言服务 | Monaco（内置 ts worker） | CodeMirror（除非接 tsserver） |
| AI 补全、幽灵文本、inline diff | 流式插入与接受/拒绝 | 两者皆可：CM6 用 Decoration + autocomplete，Monaco 有 inline completions API | — |
| 在线试跑、实时预览 | 沙箱执行 | LiveCodes（多语言、教学示例）、Sandpack（React 预览）、WebContainers（真 Node） | 把运行能力塞进编辑器 |
| 配置文件 / 脚本文件管理（改 nginx、yaml、.env、sh） | 存回自己的后端、校验、审计 | CodeMirror 6 + 服务端校验 | playground 一律不进，见下节 |
| 移动端、嵌第三方 WebView、低带宽 | 体积与触摸 | CodeMirror 6 | Monaco |
| 多人实时协作 | CRDT | CM6 + Yjs | 自研 OT |

### playground 方案（"跑"这一层）

LiveCodes 这类产品不是编辑器，是"编辑器 + 编译器 + 沙箱结果页"的整块应用，嵌进页面的是 iframe。选它等于把"跑"整层外包。

| | LiveCodes | Sandpack | WebContainers |
|---|---|---|---|
| 定位 | 多语言 playground | React 系沙箱组件（CodeSandbox 打包器） | 浏览器内 Node 运行时 |
| 语言 | 90+，含 Python、Go、PHP、Ruby（WASM 编译） | JS/TS 与前端框架 | 任意 Node 生态，可真 `npm install` |
| 宿主页要求 | 无特殊响应头 | 无 | 必须跨源隔离（`COEP: require-corp` + `COOP: same-origin`）+ HTTPS，全局单实例 |
| 嵌入形态 | iframe + postMessage，有 React/Vue/Svelte/Solid/Web Components SDK | React 组件 | JS API，UI 自建 |
| 自托管 | 静态文件即可，发布包 60 MB 量级（含全部编译器与编辑器资源） | 从 CDN 拉依赖 | 无服务端 |

LiveCodes 的三种模式正好对应三层：`readonly`（只读，但仍编译并显示结果）、`mode: "lite"`（CodeJar 轻编辑）、默认（桌面 Monaco / 移动 CodeMirror 6）。SDK 加载器只有 5 KB gzip 量级，重的是 iframe 里的应用本身。

值得引入的判据：

- 页面需要"改完立刻看到效果"，且语言或框架多到自研不划算 → LiveCodes。
- 只要 React 预览、且 UI 要长在自己页面里 → Sandpack。
- 需要真 `npm install`、构建工具、终端 → WebContainers，先确认能接受跨源隔离对页面上第三方资源的影响。

多数 webui 不该引入的理由：

- 配置与脚本没有"结果面板"可看，playground 的核心价值为零，只剩体积与 iframe 隔离的代价。
- 嵌入模式下浏览器存储类功能不可用，代码存不回你的后端，得用 SDK 自己桥接。
- iframe 内的 UI 不受你的设计系统控制，只能调主题与配置。

### 决策树

按顺序判断，命中即停：

1. 只需要看，不需要改 → Shiki（构建期）；极致小 → Prism / highlight.js。不引入编辑器。
2. 要在手机上用，或嵌在别人的页面 / WebView 里 → CodeMirror 6，排除 Monaco。
3. 需要类型级补全、多文件跳转、断点调试 → Monaco + LSP，或直接嵌 code-server（省下自研文件树与终端的工期）。
4. 改配置文件、脚本或项目文件，不需要跑 → CodeMirror 6 + 服务端校验；playground 不参与。
5. 单文件改一改、要 diff 审阅 → CodeMirror 6 + `@codemirror/merge`。
6. 要在线跑起来 → 编辑器仍用 CodeMirror 6，运行按语言交给 LiveCodes（多语言）或 WebContainers（真 Node），两者解耦。
7. 存量在用 Ace → 新功能别加在 Ace 上，迁移成本低于预期，但存量代码不必急着重写。

多数"带代码能力的 webui"落在这一组合：读用 Shiki、写用 CodeMirror 6、diff 用 `@codemirror/merge`、补全起步用 autocomplete、需要真语义再接 LSP、运行独立沙箱。
