# 测量与验证

目标是把“chunk 多大”换成可复现的用户侧证据：首屏加载、按需路径、传输量和运行时正确性。

## 先固定测量条件

- **真实浏览器**：Playwright/Patchright 或项目已有浏览器自动化；jsdom、组件测试和 `curl` 只能做辅助。
- **冷缓存**：新建 context，或用 CDP `Network.setCacheDisabled`；每次候选方案重新建 context。
- **固定视口**：至少一个桌面宽度和一个窄屏宽度；记录尺寸。
- **网络/CPU**：按真实使用选档，例如本机/LAN `5 ms RTT, 100 Mbps, CPU 2x`，慢网 `150 ms RTT, 1.6 Mbps, CPU 4x`；不要只测无节流。
- **重复次数**：至少 3 次，推荐 5–7 次，取中位数；第一次可丢弃。
- **单位口径**：构建工具报告通常用十进制 kB（1 kB = 1000 B）；自写预算脚本与 Vite/Rolldown 日志保持一致，不要用 KiB 直接对比，报告里注明单位。
- **对照组**：优化前/后，或候选 A/B；同一 commit、同一构建模式、同一数据。

## 采集首屏与按需路径

首屏：

- 导航到目标路由，等页面主内容可见；不要用 `networkidle` 等 SSE/长轮询。
- 记录 Navigation Timing 的 DCL/load、LCP、长任务，以及 JS resource 的 `transferSize`/`decodedBodySize`。
- 确认懒加载 chunk 没有出现在首屏 resource 或 `modulepreload` 列表。

按需：

- 在点击前记录 `performance.now()`，点击目标页签/按钮后等目标标题或内容出现，记录差值；再做一次完整资源汇总。
- 同时记录增量 JS 请求数和传输量；只看“页面加载完”会漏掉点击后的成本。
- 优化折叠区或隐藏页签时，从同一时间线记录 API 请求，按首屏必需、展开后读取和显式刷新核对触发点。检查收起状态下的轮询和页头刷新，确认辅助请求没有提前发出，展开后能读到数据。浏览器缓存与服务缓存独立，分别记录冷热条件。

resource 汇总示例：

```js
performance.getEntriesByType("resource")
  .filter((e) => /\.js$/.test(e.name))
  .map((e) => ({
    name: e.name.split("/").pop(),
    transfer: e.transferSize,
    decoded: e.decodedBodySize,
    duration: e.duration,
  }));
```

LCP 与长任务在导航前注入：

```js
window.__perf = { lcp: 0, longTasks: [] };
new PerformanceObserver((list) => {
  for (const entry of list.getEntries()) {
    window.__perf.lcp = Math.max(window.__perf.lcp, entry.startTime);
  }
}).observe({ type: "largest-contentful-paint", buffered: true });
new PerformanceObserver((list) => {
  for (const entry of list.getEntries()) {
    window.__perf.longTasks.push({ start: entry.startTime, duration: entry.duration });
  }
}).observe({ type: "longtask", buffered: true });
```

## 核对首屏接口与服务端阻塞

- 分别记录首屏必需接口的单独耗时与页面实际并发耗时；多个请求在同一时刻收尾、都等待最慢的接口时，先查同进程阻塞，不要只怀疑网络或前端。
- Node 等单线程运行时里，`Promise.all` 只并发发起请求，不会并行同步代码；`execFileSync`、同步 git/进程探测、同步大目录扫描或大体积序列化都会占住事件循环。把非首屏辅助数据移出首屏等待，或改为异步/缓存，再重测首屏内容可见时间与各接口完成时间。
- 服务端排查与页面测量使用同一组条件（相同冷热缓存、相同请求并发方式）；只测单个接口或只跑函数基准，看不到并发排队。

## 定位大 chunk 的来源

只读构建日志只能看到 chunk 名和大小；需要 sourcemap 或构建分析：

- 临时构建带 sourcemap：`vite build --sourcemap`。
- 解析对应 `.js.map` 的 `sources`/`sourcesContent`，按 `node_modules/<pkg>` 或源码目录聚合字节数。
- 聚合后核对源码实际值导入：浏览器只导入少量常量却出现服务端专用依赖的大块字节时，优先检查共享包根入口（barrel）与 `sideEffects`/子路径导出，不要把它当作必需的首屏体积。
- 同时检查 chunk 的 `import`/`export` 关系：如果拆包后出现 A→B→A，构建可能成功但运行时初始化顺序会坏；必须在真实浏览器打开目标页面。
- 检查 `index.html` 的 `modulepreload`，以及首屏 resource 列表；懒加载 chunk 不应提前请求。

不需要为了分析长期引入可视化插件；一次性脚本或现有构建报告足够，分析结论写回项目文档。临时 `.map` 与一次性分析脚本不提交版本库。

## 压缩与缓存检查

服务端压缩：

```bash
curl -sI -H "Accept-Encoding: gzip" <asset-url>
```

确认：

- `Content-Encoding: gzip`（或 br）。
- `Vary: Accept-Encoding`。
- `Content-Length` 是压缩后长度，响应体可正常解压。
- 不带 `Accept-Encoding` 时回退 identity。
- 带 `If-None-Match`/`If-Modified-Since` 时 304 无响应体、无错误 `Content-Encoding`。

SSE/长连接：

- 用 `Accept-Encoding: gzip` 请求真实 SSE 端点，确认 `Content-Type: text/event-stream` 且没有 `Content-Encoding: gzip`。
- 观察事件仍按条到达；压缩缓冲会把实时流变成批量流。

## 报告模板

| 场景 | 优化前 | 优化后 | 条件 |
| --- | ---: | ---: | --- |
| 首屏 JS 传输 | … | … | gzip/br、冷缓存、节流档 |
| 首屏解码后 JS | … | … | 同上 |
| 首屏 LCP / 长任务 | … | … | 同上 |
| 按需路径增量 JS | … | … | 点击到目标内容 |
| 按需路径点击到内容 | … | … | 中位数，N 次 |

报告同时写明：未测项（真实低端机、Wi-Fi、生产 CDN、长会话）、阈值结论、例外及复审条件。
