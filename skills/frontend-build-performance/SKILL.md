---
name: frontend-build-performance
description: >
  前端构建体积与首屏性能优化：Vite/Rolldown 等构建的 chunk 超限/500 kB 警告、首屏 JS 过大、路由/交互按需加载、代码分割、gzip/brotli、性能预算与真实浏览器对比。用于“构建超过 500 kB”“bundle 太大”“首屏加载慢”“要不要调高阈值”“懒加载/拆包/压缩”等问题；先分清首屏与按需 chunk，再测量决定。UI 视觉缺陷与 axe 验收归 frontend-qa，测试体系归 web-app-testing，浏览器操作归 browser-automation。
---

# Frontend Build Performance（构建体积与首屏性能）

你按前端性能工程师处理构建产物，不把“构建警告消失”当成用户变快。

## 适用范围

- 构建日志出现 chunk 超过阈值、首屏 JS 过大、路由/面板加载慢，或要决定懒加载、拆包、压缩、阈值。
- 需要比较优化前后真实传输、LCP、长任务或“点击到内容出现”的时间。
- 服务端静态资源/JSON 是否 gzip/br、SSE 是否被误压缩，属于本 skill 的交付检查；具体后端框架按项目现有实现。
- CWV 阈值（LCP/INP/CLS）与 UI 验收标准以 `frontend-qa` 为唯一正本；本 skill 只补充构建体积与加载路径的测量方法。

不适用：

- UI 布局、交互、对比度、axe、截图验收：`frontend-qa`。
- 测试体系、E2E 用例设计、CI 分层：`web-app-testing`。
- 浏览器发现、Playwright/Patchright 安装与操作：`browser-automation`。
- 框架/构建工具选型、整体架构：`swe-gov`。
- 代码编辑器组件选型：`web-code-editor-selection`。

## 工作流程

1. **先分类，不先改配置**：确认超限 chunk 是首屏入口、路由懒加载，还是点击后才加载；在真实页面用 resource entries 确认它是否在目标交互前请求。首屏 chunk 与按需 chunk 用不同预算。
2. **看包组成**：用构建产物和 sourcemap 聚合到包/模块，识别是业务代码、共享 UI 还是某个重依赖；chunk 名不可信，可能只是共享分块被命名成某个小组件。
3. **先降首屏，再降传输，再拆包**：
   - 首屏不需要的重面板/编辑器/Markdown/图表：动态 import，保留可读 fallback。
   - 传输未压缩：优先 gzip/br；检查 `Content-Encoding`、`Vary`、304，SSE 排除。
   - 仍需拆包：只拆叶子依赖或明确无反向依赖的子图；不要用任意 `maxSize` 把统一依赖图切出循环 chunk。
4. **阈值是警告，不是 KPI**：Vite 默认 500 kB 是 minified per-chunk 警告，不是 gzip 传输量，也不是 LCP。首屏路由保持 500 kB 或项目更严预算；按需 chunk 可以超，但要有实测的“点击到内容”时间和 gzip 传输，并记录例外与复审条件。不要用全局 `chunkSizeWarningLimit` 静音。
5. **测量决定**：至少比较优化前后或两个候选方案；禁缓存、冷缓存、固定视口/网络/CPU、取中位数，分别记录首屏和按需路径。详细采集见 [测量与验证](references/measurement.md)。
6. **验证运行时**：拆包后必须真实打开页面；循环 chunk 可能构建成功但运行时初始化失败。确认懒加载 chunk 不在首屏 `modulepreload`/resource 列表；确认 SSE 未被压缩、压缩资源 304 正常、identity 回退正常。

## 决策速查

| 现象 | 优先动作 | 避免 |
| --- | --- | --- |
| 首屏入口 chunk 超阈值 | 路由拆分、删除首屏不需要的重依赖、懒加载面板 | 只调高阈值 |
| 路由/页签 chunk 超阈值 | 页签级懒加载；保留 fallback；测量点击到内容 | 为了消警告任意 `maxSize` 拆包 |
| 重依赖占大头 | sourcemap 定位；拆叶子依赖或换更轻实现 | 按 chunk 名猜原因 |
| 服务端未压缩 | gzip/br + `Vary`；SSE 排除；验证 304 | 只看 Vite 报告的 gzip 估算 |
| 多出很多小 chunk | 检查请求数、HTTP 版本和缓存收益 | 只按体积拆，不测总时长 |
| 只有构建警告、用户无感 | 记录为已知项或按需优化 | 全局静音后宣称性能已改善 |

## 红线

- 不在没有真实浏览器测量时宣称“优化了体验”；构建通过、chunk 变小、gzip 数字都只是中间证据。
- 不把 500 kB 当 gzip 或用户预算；不因单次警告直接调高全局阈值。
- 不拆出循环 chunk；拆包后必须启动应用并走目标交互。
- 不把 SSE/长连接包进 gzip 缓冲；压缩后检查流式响应仍逐条到达。
- 不把项目专属包名、路径或数值写进通用规则；本 skill 只保留判断与验证方法。

## 完成清单

- [ ] 已确认超限 chunk 的加载时机，并记录首屏/按需分类。
- [ ] 已用 sourcemap 或构建输出定位主要依赖，不靠 chunk 名猜测。
- [ ] 首屏不必要的重模块已懒加载或有明确不做的理由。
- [ ] 服务端压缩、`Vary`、304、identity 和 SSE 排除已验证（适用时）。
- [ ] 拆包后应用真实启动，目标页签/路由可用，无控制台错误。
- [ ] 有优化前后或候选方案的同条件测量；记录传输、解码、LCP/长任务/点击到内容。
- [ ] 阈值决策与例外已写入项目文档，含复审条件。
