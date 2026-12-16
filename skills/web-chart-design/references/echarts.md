# ECharts 实现

面向时间序列、多系列、多轴、分图/合图的常见实现。示例只说明机制，不绑定项目。完整可运行工程见 [React 参考实现](react-dashboard/README.md)；规则以本 skill 正文与参考稿设计说明为准。要复用参考稿的组件和交互，先读 [参考稿组件与交互](reference-components.md)。

## 生命周期与 setOption

- 一个容器只 `echarts.init` 一次；重复 init 会泄漏实例。
- `setOption` 默认深合并。重建图例、轴、系列时，旧字段可能残留：
  - 旧的 `yAxisIndex` 让系列挂到错误的轴；
  - 旧的 `show:false` 让新轴继续隐藏；
  - 旧的 `axisLabel` 让标签样式不更新。
- 重建图例/轴时用：
  ```js
  chart.setOption(option, { replaceMerge: ['legend', 'yAxis'] });
  ```
- 只在新增/重建组件时用 `replaceMerge`；普通数据刷新用 `setOption`，避免无谓重建。
- 容器销毁前 `dispose()`；组件卸载时清理定时器、ResizeObserver 和事件监听。
- 在 React 等声明式框架里，合图/分图等条件分支若共用同一位置的容器节点，框架可能复用同一 DOM 节点，ECharts 初始化又会写入命令式子节点，随后框架删除该节点时报 `removeChild` 并让整页进错误边界。模式切换的容器用不同 `key` 强制换节点（或常驻同一节点只切显隐）；`echarts.init` 只对专属空容器调用，不要对会挂框架子节点的容器初始化。

## 按需引入与 React 封装

完整参考实现见 [EChart.tsx](react-dashboard/src/components/EChart.tsx)；核心约定：

```ts
import * as echarts from 'echarts/core';
import { BarChart, LineChart } from 'echarts/charts';
import { GridComponent, TooltipComponent, DataZoomComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';

echarts.use([BarChart, LineChart, GridComponent, TooltipComponent, DataZoomComponent, CanvasRenderer]);
```

- 统一在一个模块注册图表与组件，业务组件不要各自 `echarts.use`；新增类型时在注册处补齐，避免运行时报“未注册”。
- 一个薄封装组件负责 init、`setOption`、`ResizeObserver`、事件绑定和 `dispose`；业务组件只构造 `option`。
- `option` 用 `useMemo` 按数据/状态派生；事件回调和最新 option 放进 ref，避免每次渲染重新绑定事件。
- 容器 `clientWidth/clientHeight` 为 0 时跳过 resize；等布局恢复后由 `ResizeObserver` 补上。
- StrictMode 下 effect 会执行两次，init/dispose 一次属预期；清理必须完整，切页后不能残留实例或事件。
- 图表容器加 `role="img"` 与中文 `aria-label`，描述当前系列、时间范围和阈值；关键数据另给文字摘要或表格。

## 隐藏容器与 resize

图表在 `display:none`、折叠面板、零宽分栏里初始化时，ECharts 会拿到 0 宽高，之后画布不会自动恢复。

```js
const ro = new ResizeObserver(() => {
  if (el.clientWidth > 0 && el.clientHeight > 0) {
    chart.resize({ width: el.clientWidth, height: el.clientHeight });
  }
});
ro.observe(el);

// 从隐藏切到显示后，等布局稳定再显式 resize
requestAnimationFrame(() => {
  if (el.clientWidth > 0) chart.resize({ width: el.clientWidth, height: el.clientHeight });
});
```

注意：

- 不要只调 `chart.resize()` 不带尺寸；父容器刚切换时可能仍拿到旧宽度。
- 显隐/跨列切换要防抖（如 80–150ms），避免连续布局中反复测量。
- 侧栏折叠、分图跨列、手机横竖屏切换都要触发 resize；仅监听 `window.resize` 不够。
- 销毁时 `ro.disconnect()`，并清理 resize 定时器。

## 多轴

- 每个系列显式写 `yAxisIndex`，不要依赖数组顺序。
- 不同量级/单位优先分图；需要同图对照时，每个系列一条独立 Y 轴，轴名、刻度色、轴线与系列颜色一致。经典左右双轴只用于 2 个系列，不把 4 条曲线硬塞进左右两个轴。
- 独立轴可以按左右两侧分配并用 `offset` 错开（如第 1、3 条在左，第 2、4 条在右）；隐藏系列时同步隐藏对应轴并重算 `grid.left/right`，不要留下孤轴。
- 轴数量变化后重新计算 `grid.right`；右侧多轴用 `offset` 错开。轴标签与其他文字共用最小 12px 的字号令牌，不靠缩小字号塞刻度；窄屏按可用高度减少刻度档位、竖排标签或改用可聚焦横向滚动，并用深一档文本色保证对白底 ≥4.5:1。
- 轴名和单位放在轴标题或图例旁，不要让用户猜颜色对应关系。
- 曲线与纵轴数量严格对应：一条可见曲线对应一条可见纵轴，轴数等于可见系列数，不共用、不留孤轴；轴名用系列名、刻度色用系列色。验收时逐条关闭每个系列并数轴确认，只看默认全开状态会漏掉错位与残留孤轴。
- 合图/分图/柱状或系列数量变化属于结构性切换：优先用框架 `key` 重建图表实例，或至少重建 `series/xAxis/yAxis/grid`；不要在旧结构上反复 `setOption` 合并。没有系列的空 grid/xAxis 不要保留，ECharts 6 在渲染空轴时会抛 `Cannot read properties of undefined (reading 'group')`。

## dataZoom

- 时间序列通常同时提供 `inside`（滚轮/拖拽）和 `slider`（底部滑条）。
- 记录当前 `start/end`，刷新数据时保留，不要每次重置到 0–100。
- 区分用户缩放与程序化缩放：
  ```js
  let programmatic = false;
  chart.on('datazoom', e => {
    if (programmatic) return;
    // 用户操作：暂停自动推进、记录窗口
  });
  programmatic = true;
  chart.dispatchAction({ type: 'dataZoom', start, end });
  programmatic = false;
  ```
- 滑条拖动可以暂停实时推进；滚轮缩放是否暂停由产品决定，但必须一致。
- 缩放后的窗口在新增数据时保留两端，不要强制回到全览。

## 横轴标签

### 精度

按当前有效点间距决定格式：传感器实时采样用 `S`，请求日志实时/历史与传感器历史用聚合桶宽 `B`（见 [时间轴与采样](time-series.md)）：

```js
function formatTime(d, stepSec) {
  const p = n => String(n).padStart(2, '0');
  const hm = `${p(d.getHours())}:${p(d.getMinutes())}`;
  if (stepSec < 60) return `${hm}:${p(d.getSeconds())}`;
  const wholeMinutes = Math.abs(stepSec / 60 - Math.round(stepSec / 60)) < 1e-9;
  return wholeMinutes ? hm : `${hm}:${p(d.getSeconds())}`;
}
```

### 密度

- 点数 `<= 16` 时用 `interval: 0`，让每个点都有标签。
- 点数多时用 `interval: 'auto'` + `hideOverlap: true`，但不要因此改变当前有效点间距的业务含义。
- 窄屏优先竖排，而不是自动抽稀：
  ```js
  axisLabel: {
    interval: points <= 16 ? 0 : 'auto',
    rotate: window.innerWidth <= 768 ? 90 : 0,
    hideOverlap: true,
    margin: 10
  }
  ```
- 竖排要增加 `grid.bottom`（如 48–56px），否则标签被滑条或画布裁切。
- 最后一个标签需要右侧半宽留白：
  ```js
  const chars = String(lastLabel).length;
  grid.right = Math.max(10, Math.ceil(chars * 2.8) + 10);
  ```
  手机竖排时右侧只需十几像素。
- 标签过长时用 `formatter` 缩短（例如省略小时）只适用于不会产生歧义的场景；优先竖排/滚动，不要把 `HH:MM:SS` 截成 `MM:SS` 后看起来像小时。

### 历史桶的轴与 tooltip

- 分类轴 `data` 用桶起点；桶宽不写进每个标签，避免重复，放在图注或轴名。计数指标轴名写 `请求数 / 5 分钟`，传感器指标在 tooltip 写均值口径，延迟指标写 P95 口径。
- tooltip 用 `pointTimes[i]` 和桶宽拼出 `[起点, 终点)`，并写明聚合口径；不能只显示桶起点。
- `dataZoom` 只改可见子集，不重算桶宽；范围变化导致的桶宽重算由日期时间/窗口入口负责。
- 桶宽改变后直接替换数据并显示加载态，不要做点对点补间动画，避免制造不存在的趋势。

## 分图 / 合图

- 共享同一份 `dates + series.data`，不要为每张图复制一套独立数据源。
- 维护一个 `visibleSeries` 状态源：图例、分段控制、图表都读写它。
- 分图模式下，每条可见曲线一张小图（多 grid），各自一个 y 轴；共享 x 轴与 dataZoom。横轴标签只放最底部一张图，节省高度；图表高度按可见系列数动态计算。
- 合图模式下，每条曲线一条独立 y 轴，轴色与系列一致；左右两侧分配并用 `offset` 错开。
- 柱状只作为可选视图；堆叠柱共享一个计数轴，不与多轴折线混用。
- 分图/合图/柱状切换、系列数量变化、P95 显隐都属于结构性变化：
  1. 更新布局与可见性；
  2. 用框架 `key` 重建图表实例，或显式重建 `grid/xAxis/yAxis/series`；
  3. 重新测量容器并 resize；
  4. 再应用数据。
- 不要保留没有系列的空 grid/xAxis：空轴会让 ECharts 6 在 `CartesianAxisView.render` 抛错，整页空白。
- 单条可见系列时，分图/合图没有意义：禁用开关并给出可见原因；不要让它“可点但无变化”。
- 单张分图跨满整行；两张以上再按断点双列。
- 分图小表的横轴标签默认可以关闭；该开关只在分图模式出现并紧跟分图开关，开启时按上面的竖排/留白规则处理；合图下隐藏并保留值，不要常驻可点无效果。
- 移动端分图小表不要把桌面 84px 高度和 5 档纵轴刻度直接沿用：`≤768px` 小表约 104px（末张 124px），开启逐图横轴时约 132/152px；`<1024px` 单列时 `yAxis.splitNumber = 3`、`axisLabel.hideOverlap = true`。`grid.bottom` 无横轴时窄屏 6px、桌面 4px；有横轴时手机 48px、其余 26px。
- 跨 768px（横轴方向与小表高度）和 1024px（纵轴档位与双列）断点要重新下发相关配置，再显式 resize；只调用 `resize()` 会让旧的 5 档刻度或 48px 底部留白留在新布局里。

## ECharts 6 升级兼容

- 6.0 的默认主题、组件默认位置和轴标签/轴名防溢出策略都变了。升级先跑主题、legend、grid、轴标签、dataZoom 与 tooltip 截图；要保留旧观感可加载 `echarts/theme/v5` 并以 `init(el, 'v5')` 初始化，但不要把它当成长期默认。
- `grid.outerBoundsMode` 默认 `auto`，会为轴名/标签预留空间；多右轴或窄容器可能把绘图区压得很窄。先量 `grid` rect：绘图区不足容器约 60% 时，让合图进入可聚焦的横向滚动容器，或显式设 `outerBoundsMode:'none'` 并自算 `grid.right`，不能两边都不管。
- 切换场景、重建图例/轴或 `replaceMerge` 系列前先 `dispatchAction({type:'hideTip'})`；ECharts 6 在 tooltip 仍引用被移除的 series 时会抛 `getDataParams` 的 TypeError（v5 不一定复现）。
- 6.1 的破坏性变化：`tooltip.valueFormatter` 第二参改为 `rawDataIndex`；`axis.startValue` 不再隐式充当 `min`；bar/pictorialBar/candlestick/boxplot 默认不溢出 grid，旧行为用 `containShape:false` 恢复。自定义 tooltip formatter 不受第一项影响，但用到上述 API 的项目要逐项核对。

## 性能

按 `点数 × 系列数 × 每秒刷新次数 × 图表数` 估算工作量。

- 隐藏的主图/分图不要继续 `setOption`；先判断可见性。
- 每个采样周期只更新必要组件：x 轴、series、tooltip 相关；不要全量重建 option。
- 避免“写 DOM → 读几何”的循环；先批量读，再批量写。
- 大量点时先确认显示层抽样是否改变业务语义；不能为了流畅把 5 秒采样静默画成 15 秒。
- 更新频率超过 ~2Hz 且图表数多时，测量 `longtask`、TBT 和实际帧率；极端组合要有上限和提示。
- 图表实例、ResizeObserver、定时器在页面/组件销毁时清理，避免隐藏页继续跑。
- 不要用全局 `animationDuration: 0` 掩盖卡顿；先减少无效更新。
- React 图表“数据没变但整块闪/卡”先分层：组件重渲染用 React DevTools 的 Highlight updates 与 Profiler（开启 “Record why each component rendered”）定位，常见原因是 `option`/`data` 每次渲染新建、父组件状态变化或 `Context` value 变化；图表库内部的 Canvas/SVG 绘制与数据变换看浏览器 Performance 面板，不要全算到 React 头上。
- React DevTools 的 Profiler 只反映组件渲染；React 调度、长任务、网络与绘制用 Performance 面板同轴看。开发模式有额外检查，StrictMode 下还会双渲染，耗时只看相对值；生产性能用 profiling build（`react-dom/client` 别名到 `react-dom/profiling`）或框架等价开关。

## 常见 bug 表

| 现象 | 根因 | 处理 |
| --- | --- | --- |
| 切到分图后画布半宽/0 宽 | 隐藏时测量，切回未 resize | 显示后按 `clientWidth/Height` 显式 resize，ResizeObserver 兜底 |
| 重建后系列挂错轴 | 旧 `yAxisIndex` 残留 | `replaceMerge: ['yAxis']`，系列显式 `yAxisIndex` |
| 轴隐藏后仍有空白 | 轴名/轴线/标签未清 | 隐藏轴时同步清 `name/show/axisLabel/splitLine` |
| 刷新后缩放被重置 | 每次 `setOption` 重置 dataZoom | 保存并恢复 `start/end`，区分程序化事件 |
| 最后一个时间被裁 | `grid.right` 太小 | 按标签长度算右侧留白；竖排时减小 |
| 5 秒标签看起来像 15 秒 | `interval:'auto'` 或 `hideOverlap` 抽稀 | 点数少时 `interval:0`；手机竖排 |
| 90 秒标签跳 1–2 分钟 | 非整分钟用了 `HH:MM` | 显示秒 |
| 图表切页后 CPU 继续跑 | 定时器/ResizeObserver 未清理 | 销毁时清理并 `dispose` |
| 多图同时刷新卡顿 | 每 tick 更新所有图/全量 option | 只更新可见图与必要字段，测量长任务 |
| 切换分图/合图/柱状后整页空白 | 旧结构上合并 option，留下空 grid/xAxis | 用 `key` 重建实例；只为有系列的 grid 建轴 |
| 隐藏系列后轴错位/孤轴 | 轴索引固定、未重算 offset/grid | 按可见系列重建轴，重算 `grid.left/right` |
