# React 监控图表参考实现

这是 `web-chart-design` skill 的 React 参考稿，用两个真实场景演示监控图表的设计与实现：冷链传感器采集、网站请求日志。

旧版单文件 `../echarts-chart-reference.html` 保留为无构建环境的 ECharts 参考稿（商业营收 / 传感器采集 / 网页采集）；本目录是后续维护的 React 实现，规则以 [设计说明](docs/design.md) 和 skill 正文为准。

## 场景

| 场景 | 数据 | 主要问题 | 时间控制 |
| --- | --- | --- | --- |
| 传感器采集 | 3 个温度探头，5 秒源分辨率 | 温度是否越界、是否断线、历史怎么聚合 | 实时窗口 + 采样间隔；历史区间 + 自动/手动桶宽 |
| 请求日志 | `api.example.com` 生产访问日志，1 秒源样本 | 请求量、状态构成、成功率与 P95 是否异常 | 实时窗口 + 聚合桶宽，或历史起止区间；窗口/桶宽可下拉或手输；趋势默认分图折线 |

两个场景用页签分开，URL hash 可直接进入：`#sensor`、`#request-log`。切换页签会卸载另一个场景，定时器、ECharts 实例和事件监听一起释放。

## 技术栈

- React 19 + TypeScript + Vite
- Tailwind CSS v4
- ECharts 6.1，按需注册 `LineChart`、`BarChart`、`Grid`、`Tooltip`、`DataZoom`、`MarkLine`、`MarkArea`、`AxisPointer`
- Vitest

## 运行

要求 Node.js >= 20.19，包管理器使用 pnpm。

```bash
pnpm install
pnpm dev
pnpm test
pnpm lint
pnpm build
```

`vite.config.ts` 设置了 `base: './'`，`dist/` 可以直接放到静态目录。

工程配置：

- [package.json](package.json) 与 [pnpm-lock.yaml](pnpm-lock.yaml)：依赖、脚本与锁文件。
- [vite.config.ts](vite.config.ts)、[tsconfig.json](tsconfig.json)：构建、测试与类型配置。
- [.oxlintrc.json](.oxlintrc.json)：lint 规则。

## 目录

```text
src/
  App.tsx                    页签、hash 同步、场景卸载
  components/
    EChart.tsx               ECharts 薄封装：init / setOption / ResizeObserver / dispose
    AppShell.tsx             页面外壳
    ChartCard.tsx            图表卡片：标题、工具栏、图例、footer
    KpiCard.tsx              KPI 卡片
    TimeValueControl.tsx     时间值组合框：预设下拉 + 手输 + 单位切换
    DemoConsole.tsx          演示控制台外壳与滑杆/动作按钮
    ...                      控制、图例、状态、空态、说明
  lib/
    time.ts                  时间对齐、桶宽、标签、格式化
    random.ts                mulberry32 与确定性哈希
    useInterval.ts           稳定 interval
    useElementWidth.ts       ResizeObserver 测量与媒体查询
  scenes/
    sensor/
      sensorModel.ts         探头、阈值、采样、历史聚合、KPI、告警
      useSensorScene.ts      useReducer + live engine + 历史加载
      SensorChart.tsx        多 grid / 阈值带 / 断线 / 缩放
      SensorScene.tsx        场景组装
    request-log/
      requestLogModel.ts     秒级槽、状态计数、延迟直方图、P95、窗口聚合
      useRequestLogScene.ts  useReducer + live engine + 偏好持久化
      RequestLogChart.tsx    分图/合图/柱状 + P95
      RequestLogScene.tsx    场景组装
```

```mermaid
flowchart LR
  App[App] --> Shell[AppShell + ScenarioTabs]
  App --> Sensor[ SensorScene ]
  App --> Log[ RequestLogScene ]

  Sensor --> SensorHook[ useSensorScene ]
  SensorHook --> SensorModel[ sensorModel ]
  Sensor --> SensorChart[ SensorChart ]
  SensorChart --> EChart[ EChart 薄封装 ]

  Log --> LogHook[ useRequestLogScene ]
  LogHook --> LogModel[ requestLogModel ]
  Log --> LogChart[ RequestLogChart ]
  LogChart --> EChart
```

## 时间与数据口径

- 传感器实时：窗口 `W`、采样间隔 `S`、点数 `N = W / S`，上限 1200 点/探头；`S` 决定新点到达节奏。
- 传感器历史：源分辨率固定 5 秒，桶宽 `B` 可自动或手动；桶内按均值聚合，tooltip 显示桶起止、min–max 与样本数；区间末桶可以是 partial。
- 请求日志：源样本固定按 1 秒累积，窗口 10 秒–6 小时（预设 10/30/90 秒与 5/15/30/60 分钟，可手输并切换秒/分钟/小时），桶宽 5 秒–1 小时（可手输），受 180 桶预算限制。
- 请求日志历史：固定起止区间，按完整桶对齐，最多回看 24 小时；首/末桶按实际覆盖秒数聚合。
- 请求日志视图：默认分图（每个状态一张小图、各自纵轴），可切合图（每状态一条独立轴）或柱状（共享请求数轴）；柱状只作可选构成视图。
- 请求日志当前未走完的桶在柱状视图半透明显示，tooltip 标注“收集中”；P95 由桶内延迟直方图计算，不把每秒 P95 再做平均。
- 传感器断线返回 `null`，折线保留缺口，不补 0；请求日志的 4xx/5xx 是真实计数，不是缺失。

详细设计、状态机和验收矩阵见 [设计说明](docs/design.md)。

## 状态与持久化

- 每个场景一个 `useReducer`，`analysis` 与 `demo` 分开；只有分析偏好写入 `localStorage`。
- 传感器持久化：窗口、采样、桶宽模式、手动桶宽、可见探头、合并/分屏。
- 请求日志持久化：窗口、桶宽、桶宽模式、手动桶宽、可见状态类、P95 显隐、分图/合图/柱状。
- 演示参数不持久化，刷新后回到默认；实时数据重新开始。
- 暂停只冻结展示，后台引擎继续推进；恢复时追上最新数据。用户缩放会自动暂停，恢复必须显式点击。
- 切换场景会卸载非活动场景，停止 Timer、释放 ECharts 实例；页面不保留隐藏图表的更新。

## 响应式与可访问性

- 1280 为主要验收宽度；390 宽下 KPI 两列、工具栏换行、日志表切换为卡片列表。
- 传感器在窄屏强制合并视图并隐藏分图开关；请求日志默认分图，窄屏每张图仍保留独立纵轴。
- 图例、页签、控制按钮使用真实 `button`，带 `aria-pressed`、可见焦点和键盘可操作；时间值组合框支持输入、单位切换和预设下拉。
- 图表容器有 `role="img"` 与中文 `aria-label`；表格有 `caption` 与表头；状态不只靠颜色，同时有文字/状态码。
- `prefers-reduced-motion` 下全局动画缩短；实时图表关闭更新动画。

## 验证

```bash
pnpm test     # 27 个单测：时间对齐、桶宽、窗口/历史聚合、P95、告警
pnpm lint     # oxlint
pnpm build    # tsc -b + vite build
```

浏览器验收至少覆盖：

- 1280 与 390 视口无横向溢出，末端时间标签不裁切。
- 传感器实时/历史切换、自动/手动桶宽、合并/分屏、暂停/继续、缩放重置、开门/离线注入。
- 请求日志窗口/桶宽预设与手输、自动/手动桶宽、暂停/继续、当前桶收集中、5xx 故障与延迟抖动注入、分图/合图/柱状切换、状态图例显隐。
- 控制台无错误；切换页签后旧场景不再更新。

## 已知边界

- 数据全部是客户端确定性模拟，只用于演示图表交互，不代表真实设备或服务。
- 请求日志的“保留 24 小时”是场景口径；本参考稿用客户端确定性生成，不接后端存储。
- 请求日志历史 24 小时区间首次生成约 1–2 秒，界面显示“聚合中”；生产环境应由后端预聚合，不在浏览器逐秒生成。
- ECharts 按需构建约 886 kB minified / 291 kB gzip；需要更小首屏时按项目情况做路由级懒加载或图表后置加载。
- 深色模式、CSV 导出、服务端聚合、权限与告警闭环不在本参考稿范围。
