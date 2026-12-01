## 集成要点

> 何时读：方案已定，要落到具体实现、排坑或写验收清单时。体积与场景对比见 [方案矩阵](options-matrix.md)。

### 读写两条路径必须分离

读路径不加载编辑器，点"编辑"才动态 import：

```js
// 读：服务端或构建期已生成高亮 HTML
el.innerHTML = preRenderedHtml;

// 写：交互触发后再加载
const [{ EditorView, basicSetup }, { javascript }] = await Promise.all([
  import("codemirror"),
  import("@codemirror/lang-javascript"),
]);
new EditorView({ doc, extensions: [basicSetup, javascript()], parent: mount });
```

语言包逐个 import 是省体积的关键：`@codemirror/lang-python`、`lang-sql`、`lang-json` 各自是独立 chunk，一次只加载当前文件需要的那个。

### Monaco 的 worker 是最大集成成本

- `file://` 下必然报 "Could not create web worker"，必须走 http(s)。
- Vite 用 `monaco-editor/.../editor.worker?worker` 显式注册 `self.MonacoEnvironment.getWorker`；CDN 部署要让 `getWorkerUrl` 指到同源路径。
- 只有真需要 TS 补全时才加载 `ts.worker`（约 1.5 MB gzip），不要进首屏。
- CSS 与 `codicon.ttf` 要单独处理，否则图标显示为方块。

### Shiki 只引精细包

```js
import { createHighlighterCore } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";

const highlighter = await createHighlighterCore({
  themes: [import("shiki/themes/github-light.mjs")],
  langs: [import("shiki/langs/javascript.mjs")],
  engine: createJavaScriptRegexEngine(),
});
```

全量 `import { codeToHtml } from "shiki"` 会打出 1.5 MB gzip 量级。更好的是构建期跑一遍，把 HTML 存进数据库或静态文件，运行时零 JS。

### LSP 不能在浏览器直连

浏览器起不了 TCP，链路固定为：编辑器 ↔ WebSocket ↔ 后端 ↔ 语言服务器（stdio）。鉴权、限流、路径白名单都放在后端这一层，否则等于把任意文件读能力开放给前端。

### 嵌入 playground 的边界

- **iframe + postMessage**：代码交接走 SDK（取代码、设代码、监听变更），不要试图操作 iframe 内的 DOM，也拿不到它的样式。
- **版本是两条线**：SDK 版本与应用版本独立演进，`appUrl` 指向固定版本的永久 URL，SDK 与所引包版本一并 pin；只写 `latest` 会让上游更新直接改变行为。
- **自托管先决定**：默认从 CDN 拉应用，等于把用户代码路径交给第三方；内网或数据敏感场景用静态自托管（发布包 60 MB 量级），把 `appUrl` 换成自己的域名。
- **CSP**：需要放行 `frame-src` 到应用域名；`readonly` / `lite` 只是配置项，不减少宿主页要加载的框架体积。
- **只在"要跑"的地方引入**：配置文件、脚本管理页不要嵌 playground，那里只需要编辑器。

### 安全边界

- 前端编辑内容一律不可信：服务端重新校验语法、路径与注入。
- 路径参数只接受白名单内的相对路径，拒绝 `..`、绝对路径、符号链接逃逸。
- 只读或编辑配置不需要引入执行环境。若在浏览器执行示例，使用 `<iframe sandbox="allow-scripts">`，**不要**同时给 `allow-same-origin`；生产脚本执行应另行设计受控的服务端隔离，不能以浏览器 iframe 代替。
- 按实际使用的 worker 设置 CSP：同源 worker 使用 `worker-src 'self'`，只有使用 Blob URL 时才考虑放行 `blob:`；`unsafe-eval` 只在确认语言服务需要时单独评估。

### 大文件与保存冲突

| 阈值 | 处理 |
|---|---|
| > 1 MB | 只读 + 折叠 / 分页，关闭高亮但保留行号与复制 |
| > 5 MB | 降级纯文本 + 提供下载，不渲染 |

阈值按项目实测定，不照抄别的项目数字。保存带 `etag` 或版本号提交，冲突时给 diff 让用户选，不直接覆盖；编辑中定期写 localStorage，刷新可恢复。

### 体验细节

- 快捷键：CodeMirror 的 keymap 用 `Prec.high`，否则 Ctrl+F / Ctrl+S 被页面抢走。
- 主题：把设计 token 映射成 `EditorView.theme`，跟随站点 light/dark，不硬编码 VS Code 配色；具体 token 与对比度规则见 [code-display](../../frontend-design/references/code-display.md)。
- 中文输入法：两者对 IME 都可用，但自定义 widget 与装饰要避让 composition 事件，否则拼音上屏会跳位。
- 移动端：CodeMirror 用 `EditorView.lineWrapping`，软键盘弹出时保证光标在可视区。

### 验收清单

- [ ] 读路径首屏不含编辑器代码，gzip 体积符合预算。
- [ ] 点"编辑"后编辑器 chunk 与语言包按需加载，切换文件不重复下载。
- [ ] 手机上能选中、能输入、软键盘不遮挡光标。
- [ ] 大文件超阈值时降级并有明确提示，不是白屏或卡死。
- [ ] playground 只出现在"要跑"的场景，配置文件与脚本管理页没有引入。
- [ ] 嵌入 playground 时 SDK 与应用版本都已 pin，`appUrl` 指固定版本或自托管域名。
- [ ] 保存冲突有 diff 或明确阻断，未静默覆盖他人改动。
- [ ] 路径、内容、执行三条都过服务端校验；沙箱未同时给 `allow-same-origin`。
- [ ] LSP 走后端代理，前端拿不到任意路径读权限。
