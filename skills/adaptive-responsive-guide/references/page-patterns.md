## 页面级经典布局模式（别用操作区决策树套）

> 何时读：整页骨架（三栏/侧栏/抽屉/表格）怎么摆时。来源：opus 布局章 + `index.html:1744` 实验室 + 面板侧边栏集锦（三态 rail）。
> 与 `patterns.md` 分工：这里管页面，`patterns.md` 管模块内操作收纳。

### 滚动归属与浮层形态

先按任务和可见空间选择形态，再确定内容与操作区的滚动归属；不能将设备名称直接映射成强制全屏或统一内部滚动。

| 场景 | 默认选择 | 验收边界 |
| --- | --- | --- |
| 页面列表、文章与一般长内容 | 页面纵向滚动；数据列表默认分页（经验值 10–25 条/页）+ 搜索，长内容才用虚拟化；多列分页表需要表头吸顶与双向滚动条常驻时可选有视口预算的表格独立滚动视口 | 增长不能导致横向溢出；不为每个模块增加独立滚动条，但页面级分页表的受控表格视口按[独立滚动视口规范](../../admin-console-design/references/table-scroll-viewport.md) 不受此限 |
| 整页表单、向导、多步骤流程 | 页面纵向滚动；底部主操作栏 sticky 吸底，到达页尾回到文档流 | 主操作始终可见；不为固定底栏强制正文内滚或改成三段式；窄屏按钮换行/收纳后仍可见，底栏不遮最后一行与焦点项 |
| 受限弹窗、固定工作面板、日志区 | 限高内容区滚动，标题/必要操作可保留在外 | 高度受可见视口约束，子项可收缩；缩放或键盘弹起后内容与操作仍可达，避免多重嵌套滚动 |
| 短确认、少量详情 | 能容纳时保留普通弹窗 | 关闭入口、正文和操作完整，不能为“手机端”强行拉满 |
| 短操作列表、上下文选择 | 空间合适时可用底部面板 | 给安全区留空间，长菜单限高可滚；不将示例 90vh 或行高当统一令牌 |
| 长表单、复杂编辑、空间不足的详情 | 可转全屏弹窗或独立页面 | 提供明确返回/关闭，保留输入与上下文；按 `responsive-core.md` 处理可见高度与软键盘 |
| 页内长设置/控制面板（图表高级参数、筛选器组） | 桌面内联折叠；窄屏转全屏/底部弹窗，正文内部滚动 | 打开不把主内容推走；标题/关闭/安全区可达；内层选择器保持单模态层 |
| 表格、代码或确需二维阅读的内容 | 可使用可发现、可聚焦的局部横向滚动；多列分页表可用有视口预算的表格独立滚动视口（表头吸顶、纵横槽位常驻、表尾吸底） | 不将操作入口藏在滑动后面，不使页面产生非必要横向滚动 |

表格独立滚动视口是受控的二维阅读模式：有明确 `max-height` 预算与分页上限，表格只负责表内行列，页面负责表格上方内容；不拿它代替分页或搜索，也不扩展到弹窗子表与卡片视图。规则见[表格独立滚动视口与常驻滚动条](../../admin-console-design/references/table-scroll-viewport.md)。

数据列表的长度、概览 Top N、选择器跨页选择和搜索/分页状态，见 [数据列表](../../frontend-design/references/list-density.md)。

弹窗三段式骨架、头部按钮集与非模态浮窗的拖动/缩放规则见 [弹窗与浮窗结构](../../frontend-design/references/modal-window.md)，这里只维护形态与滚动归属的选型。

页内设置面板同样按长表单处理：宽屏内联、窄屏弹窗，状态只存一份；同一触发器不能同时维护“展开内联”和“打开弹窗”两套互相同步的状态。

`overscroll-behavior` 可隔离受限面板的滚动；固定高度是工作区策略，不适用于所有文本。异步槽位防跳动与内容可达性同时验，不用死高度裁切放大后的正文。切换浮层形态或滚动容器时，保留业务状态并将焦点移到有效位置。

固定页眉与次级栏的优先级来自页面任务；总高度预算写入项目令牌并按横屏、缩放和软键盘验证，遮挡时收纳或解除次级固定区域。多层 sticky 的偏移按实际高度共享；实现与失效诊断按需查 `sticky-position`，不在这里维护第二套定位代码。

### 五种多设备模式（Luke Wroblewski 2012）

| 模式 | 做法 |
|---|---|
| 主体流式 Mostly Fluid | 大屏居中限宽，小屏堆叠（`max-width`+一个断点） |
| 列下沉 Column Drop | 变窄时列逐个掉下去（Grid/Flex 换行+断点） |
| 布局变换 Layout Shifter | 断点下结构大变（`grid-template-areas` 重排） |
| 微调 Tiny Tweaks | 单栏只调字号间距（流体排版） |
| 画布外 Off Canvas | 导航藏屏外按需滑入（transform+抽屉，本页侧栏即示例） |

### 一行布局速查（web.dev Ten modern layouts）

- 超级居中：`display:grid; place-items:center`（弹窗/空状态）
- 解构煎饼：父 `flex-wrap:wrap` + 子 `flex:1 1 150px`
- 侧栏说：`grid-template-columns:minmax(150px,25%) 1fr`（无需查询）
- 煎饼堆叠：`grid-template-rows:auto 1fr auto`（页脚贴底，整页用 `min-height:100svh`）
- 圣杯：`grid-template:auto 1fr auto / auto 1fr auto`；RAM：`repeat(auto-fit,minmax(150px,1fr))`
- 夹住行长：`width:clamp(23ch,60%,46ch)`；保比例：`aspect-ratio:16/9`
- 12 列栅格：`grid-template-columns:repeat(12,1fr)`；排队 Line Up：`flex-direction:column; justify-content:space-between`
  （等高卡片**底部按钮对齐**，卡片操作区高度不齐时首选）

### 后台骨架三档（底部标签栏 → 左导航 → 加右面板）

```css
.app { display: grid; min-height: 100svh;
  grid-template: "header" auto "main" 1fr "nav" auto / 1fr; } /* 区域串 + 行高 / 斜杠后列宽 */
.app > nav { grid-area: nav; position: sticky; bottom: 0; }   /* 手机：底部标签栏 */

@media (width >= 48rem) {
  .app { grid-template: "header header" auto "nav main" 1fr "nav aside" auto / 14rem 1fr; }
  .app > nav { position: static; }                            /* 平板：左侧竖导航 */
}
@media (width >= 80rem) {
  .app { grid-template: "header header header" auto "nav main aside" 1fr / 16rem 1fr 20rem; }
}
```

一串区域名换一套即换骨架，只改 `grid-template` 一处；`grid-template` 是 rows/columns/areas 的简写。
阈值按内容实测，`48/80rem` 只是示例。

### 侧栏/面板三态（展开 ↔ 图标轨 ↔ 抽屉，案例 muse-spark / opus 实测）

- 状态全部挂在 `body`（或 `<html>`）一个类上，视觉差异用 `:is() + :not()` 声明式表达，避免每态各写一堆规则：

```css
body { padding-left: var(--rail-cw); }                       /* 默认 68px 图标轨 */
@media (min-width: 1280px) {
  body:not(.rail-collapsed):not(.rail-auto) { padding-left: var(--rail-w); }   /* 展开 280px */
}
@media (min-width: 768px) {
  /* 收起/自动态：仅 ≥768px 走图标轨，手机一律走抽屉，不经过这里 */
  body:is(.rail-collapsed, .rail-auto):not(.rail-pin):not(.rail-peek) { padding-left: var(--rail-cw); }
  body:is(.rail-collapsed, .rail-auto):not(.rail-pin):not(.rail-peek) .rail__label { display: none; } /* 标签整颗隐藏，不挤成竖排 */
}
@media (max-width: 767px) { body { padding-left: 0; } }      /* 手机抽屉（配合上面的 off-canvas） */
```

- 五种互斥态：展开 / 收起 / 自动 / 钉住（`rail-pin`，点按=常驻）/ peek（悬停临时展开，**不写回记忆状态**）。
- 折叠不靠 `transform` 时可用**变量列宽**：`grid-template-columns: var(--col-sidebar, var(--sidebar-w)) minmax(0,1fr)`，
  折叠时 `--col-sidebar: 0px` 并 `visibility:hidden`，相邻列平滑接管，主区不位移（适合“侧栏折叠但内容不动”）。
- 手机抽屉与图标轨共用同一套展开键：图标轨里**展开键必须常驻**（触屏/键盘无悬停，它是唯一入口），
  标签文字整颗 `display:none` 而不是挤成竖排。需要宽度/展开过渡时不要用 `display:none`（会瞬切），
  改 0 宽收缩 + 裁切 + 4px 位移，见 `admin-console-design/references/shell-sidebar.md` 的“折叠/展开的动效编排”。

### 可访问抽屉（窄屏滑入/大屏常驻）

```css
.drawer { position: fixed; inset-block: 0; inset-inline-start: 0; width: min(85vw, 20rem);
  transform: translateX(-100%); visibility: hidden; transition: transform .3s, visibility 0s .3s; }
.drawer[data-open="true"] { transform: none; visibility: visible; transition: transform .3s; }
@media (width >= 64rem) { .drawer { position: sticky; transform: none; visibility: visible; } }
@media (prefers-reduced-motion: reduce) { .drawer { transition: none; } }
```

触发按钮带 `aria-expanded/aria-controls`；打开给主内容加 `inert`；Esc/点遮罩关，焦点回触发器；锁滚动；可用原生 `dialog`/`popover` 代替自建。全宽窄屏抽屉需要覆盖滚动条槽时，用 `inset-inline-start:0; width:100vw`；`inset-inline-end:0 + 100vw` 在 Windows 经典滚动条下会把内容左移。流内通栏仍用 `100%`。

### 响应式表格策略

先区分“窄屏自动卡片”“用户可切换的 table/card 共享视图”和“断点默认 + 手动持久化覆盖”三种机制，三者的默认、优先级、测试与持久化不同；详见[表格转卡片](table-to-card.md)。

| 策略 | 做法 | 取舍 |
|---|---|---|
| 横向滚动 | 外层 `overflow-x:auto` + `tabindex=0 role=region aria-label` | 保留语义，需左右滑 |
| 卡片化堆叠 | 窄时行变卡片，`td::before{content:attr(data-label)}` 显示列名（用容器查询，窄栏也生效） | 小屏自然，改 display 后部分浏览器丢语义需补 ARIA；不要把“所有列竖排”当卡片 |
| 共享视图切换 | 桌面/移动共用一个 table/card 控件，状态持久化 | 用户可保留偏好；窄屏表格要能滚动/压缩，切换不能丢筛选与分页 |
| 断点默认 + 手动覆盖 | 无显式偏好时按断点默认（窄屏卡片/桌面表格）；工具栏或“更多操作”弹窗内的视图切换写入本地存储，显式选择优先于断点并跨刷新/跨断点保持 | 兼顾窄屏默认与主动选择；需明确优先级、补齐卡片等价入口并避免卡片样式锁死在窄屏媒体查询内；工具栏默认单行并按容器宽度分档，卡片视图移除顶部控制条，列表头等价入口统一进所有宽度“更多操作”弹窗（表格视图不渲染卡片专属项），卡片显示密度与详情面板见 [table-to-card.md](table-to-card.md) |

Cloudflare DNS records 在 390 自动变卡片；NewAPI channels 则是共享视图切换，表格模式仍保留压缩表格，卡片模式才显示单列卡片；混合模式在无显式偏好时同样表现为断点默认卡片，但用户手动选表格后窄屏也不强切。不要把三种行为写成同一种“手机端自动卡片”。

```css
.table-wrap { container-type: inline-size; }
@container (width < 36rem) {
  .rtable thead { display: none; }
  .rtable tr { display: block; margin-block-end: .75rem; border: 1px solid #ddd; border-radius: 8px; }
  .rtable td { display: flex; justify-content: space-between; gap: 1rem; }
  .rtable td::before { content: attr(data-label); font-weight: 600; }
}
```
