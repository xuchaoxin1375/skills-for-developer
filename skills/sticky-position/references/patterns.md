# 七种场景的完整写法

每节给出结构要点 + 可直接复制的 CSS。所有示例都满足 SKILL.md 第四节的强制项
（阈值、不透明背景、z-index、包含块余量、锚点让位）。相邻吸顶栏、并排吸顶入口与常驻条互不遮挡的贴合、对齐与缩放加固见“通用补充”前的专节。

嵌套滚动容器建议加 `overscroll-behavior: contain`，防止滚到头时带动外层页面一起滚
（链式滚动会干扰粘滞观感与调试判断）。

## ① 吸顶导航：横幅走，导航留

**结构要点**：导航与足够长的正文共用同一个包含块——不能被一个仅与导航等高的父级包住，
否则没有可粘的行程。横幅在导航之上，随页面正常滚走。

```css
.site-nav {
  position: sticky;
  top: 0;              /* 生效前提 */
  z-index: 10;         /* 盖住后续内容 */
  background: #fff;    /* 防止透出 */
}
```

```html
<div class="page">          <!-- 包含块：包住横幅 + 导航 + 长正文 -->
  <header class="banner">…</header>
  <nav class="site-nav">…</nav>
  <main>…长正文…</main>
</div>
```

配套：`html { scroll-padding-top: calc(var(--nav-h) + 8px); }` 让锚点跳转不被导航遮挡。

为什么 `z-index` 不能省：后续内容里常有定位元素（如为角标而设 `relative` 的文章卡片），
定位元素默认盖在无 `z-index` 的 sticky 之上——关掉 `z-index`，导航会被滚上来的卡片盖住。
毛玻璃替代：`background: rgb(255 255 255 / .85); backdrop-filter: saturate(1.6) blur(12px);`
可替代纯不透明背景，但必须实测确认下方文字不可辨认。

## ② 分组索引：新标题把旧标题顶走

**结构要点**：**每组独立包含块**是"推挤"观感的来源。若多个同级标题都直接挂在同一个长 `dl` 下，
它们的包含块相同，粘在同一位置时后来者只会**覆盖**前者，而不是把它顶走；用分组容器包住
"标题 + 该组内容"，上一组的包含块在组尾结束，下一组滚上来时自然把前一个推走。

```css
.contact-group dt {
  position: sticky;
  top: 0;
  z-index: 2;
  background: #e4efde;
}
```

```html
<div class="contact-group">     <!-- 独立包含块 -->
  <dt>A</dt> …该组联系人…
</div>
<div class="contact-group">
  <dt>B</dt> …该组联系人…
</div>
```

## ③ 表格冻结：表头 + 首列 + 交叉格

**结构要点**：sticky 写在 `th`/`td` 上（而非 `thead`/`tr`），这是兼容性最稳的写法。
交叉单元格同时具备 `top` 和 `left`，并使用最高层级。表格用 `border-collapse: separate`
（合并边框会让 sticky 表头的边框表现异常）。

```css
.table-scroll { height: 288px; overflow: auto; }   /* 自己的滚动口 */
table { border-collapse: separate; border-spacing: 0; }

thead th {
  position: sticky;
  top: 0;
  z-index: 3;
  background: #e6efe2;
}
tbody th {                      /* 首列 */
  position: sticky;
  left: 0;
  z-index: 2;
  background: #f0f5eb;
}
thead th:first-child {          /* 交叉格：两轴都粘 + 最高层级 */
  left: 0;
  z-index: 4;
  background: #d6e5ce;
}
```

注：现代浏览器也可能支持 `thead`/`tr` 上的 sticky，此处采用单元格写法是为减少历史兼容问题，
不是说其他写法永远无效。但**表格 + sticky 务必逐浏览器实测**：曾有案例（父级 `overflow: auto`
后首列能固定、首行却不粘），边框与背景在不同内核下表现不一。

层级必须拉开梯度——**首列 1 ＜ 表头 2 ＜ 交叉格 3**（上面的 2/1/3 只是示例值，守住相对顺序即可）。
原因：同层级时 DOM 靠后的 `tbody` 单元格会在纵向滚动时盖住角单元格，关掉角单元格的高层级、
横向滚动即可复现。

边框写法：`border-collapse: collapse` 时边框属于表格而不属于单元格，不会跟着 sticky 单元格走；
改用 `separate + border-spacing: 0`，把边框画在单元格上，边框才会随冻结格一起移动。

## ④ 侧边目录 TOC：只陪伴所属文章

**结构要点**：Flex/Grid 里子项默认被 stretch 拉到与正文等高，没有剩余行程可粘，
`align-self: flex-start` 几乎必写。已有吸顶导航时 `top` 要给它让位。目录自身过长可设
`max-height` + `overflow-y: auto`——**它自己的 overflow 不会把"自己"变成其粘滞参照祖先**
（参照永远是再往外找的滚动容器）。

```css
.layout { display: flex; gap: 24px; }
.toc {
  position: sticky;
  top: 80px;                                  /* 导航高 64px + 间距 16px：top = 吸顶物高度 + 间距 */
  align-self: flex-start;                     /* 关键一行 */
  max-height: calc(100vh - 96px);
  max-height: calc(100dvh - 96px);            /* 移动端用 dvh：100vh 会把网址栏后的区域也算进去 */
  overflow-y: auto;
}
```

`top` 让位公式：**top = 上方吸顶物高度 + 间距**（如 40px 导航 + 12px 间距 = `top: 52px`；
关掉让位、`top: 0` 时目录会钻到吸顶导航下面）。同理，锚点目标用
`scroll-margin-top: 导航高 + 8px`。旧浏览器不认识 `dvh` 会整条忽略，
所以 `vh` 版写在前、`dvh` 版写在后做渐进增强。

文章末尾（TOC 的包含块结束）时目录随之离开，不会脱离所属文章继续跟随。

目录高亮（scrollspy）配套：用 Intersection Observer 观察各节，`rootMargin: "-30% 0px -60% 0px"`
让"进入视口中部偏上"的节成为当前高亮。定位仍由 sticky 负责，IO 只做高亮、不参与定位。

## ⑤ 吸底操作条：`bottom` 约束另一条边

**结构要点**：放在所属内容的**末尾**。内容不足一屏时待在原位；内容长时先粘在滚动口底部，
滚到自然位置后回归文档流。不是写 `bottom` 就能让任意元素吸底——正常流位置、父级边界、
可移动空间三条约束同样成立，后续章节不属于它的包含块。

```css
.action-bar {
  position: sticky;
  bottom: 0;
  z-index: 2;
  background: #e9f0e4;
  box-shadow: 0 -2px 8px rgb(0 0 0 / .08);   /* 顶部阴影：与正文分隔，否则像连成一片 */
}
```

移动端安全区：全面屏手机的底部 Home 指示条会压住操作条。页面先允许铺满
（`viewport-fit=cover`），再用环境变量让位：

```css
.action-bar {
  padding-bottom: max(12px, env(safe-area-inset-bottom));
}
```

软键盘说明：`svh`/`lvh`/`dvh` 默认都不随软键盘变化。如需"键盘弹出时输入栏贴住键盘"
（如聊天页），给 viewport 加 `interactive-widget=resizes-content` 让布局视口一起缩小；
iOS Safari 不支持该字段，用 `visualViewport.height` 写入 `--vvh` 兜底，
容器高度写 `height: var(--vvh, 100dvh)`（`100vh` 兜底写最前）。

### 列表分页表尾吸底（推荐）

**结构要点**：把总数与当前范围、每页条数和分页器放在同一条表尾里，表尾作为列表容器的最后一个直接子元素。列表较长时，表尾在容器内吸底保持可操作；滚到容器末尾后回归文档流，不会脱离列表一直悬浮。

```css
.table-card {
  overflow: clip;      /* 裁圆角但不创建滚动容器；overflow: hidden 会让表尾相对卡片失效 */
}
.table-footer {
  position: sticky;
  bottom: 0;
  z-index: 4;          /* 高于表头与粘性列 */
  background: #fff;    /* 不透明，防止下方行文字透出 */
  box-shadow: 0 -8px 16px -14px rgb(16 20 24 / .3);
  padding-bottom: max(10px, env(safe-area-inset-bottom));
}
```

表尾是表格的兄弟节点时，横向滚动留在内层表格包装上，不要给外层容器加 `overflow: hidden`。页面有固定底部批量条时把表尾 `bottom` 提到批量条上方；固定 Toast 区域同步上移，避免遮住分页或批量按钮。窄屏下表尾可能换行变高，需实测占屏高度、分页可达性，以及最后一行能否滚动到表尾上方完整访问。表尾内若含额外行（如横向滚动条槽），高度基准在槽位挂载后更新；与侧边常驻滚动条、吸顶工具栏的避让按“常驻条互不遮挡”。

## ⑥ 层叠卡片：top 递增，同容器一起被推走

**结构要点**：多张卡片共享**同一个包含块**，`top` 依次递增（如 0 / 26px / 52px）。
向下滚动时后一张盖住前一张，形成层叠观感；容器结束时全部一起被推走。
每张卡片要高于视口一部分，否则叠不出层次。

```css
.stack > .card { position: sticky; background: #fff; }
.stack > .card:nth-child(1) { top: 0; z-index: 1; }
.stack > .card:nth-child(2) { top: 26px; z-index: 2; }
.stack > .card:nth-child(3) { top: 52px; z-index: 3; }
```

`z-index` 递增不是可选：同层 sticky 按 DOM 顺序层叠，后来者本就居上，
显式层级让意图稳定、不依赖默认层叠。

## ⑦ 响应式断点切换：窄屏抽屉 ↔ 宽屏 sticky 常驻

同一元素在不同断点下换定位方式，是响应式 + sticky 最常见的结合：

```css
/* 窄屏：抽屉，滑入滑出 */
.drawer {
  position: fixed;
  inset-block: 0;
  inset-inline-start: 0;
  width: min(85vw, 20rem);
  transform: translateX(-100%);
  visibility: hidden;
  transition: transform .3s, visibility 0s .3s;
}
.drawer[data-open="true"] { transform: none; visibility: visible; transition: transform .3s; }

/* 宽屏：常驻侧栏 */
@media (width >= 64rem) {
  .drawer { position: sticky; top: var(--header-h); transform: none; visibility: visible; }
}
@media (prefers-reduced-motion: reduce) { .drawer { transition: none; } }
```

抽屉的无障碍配套（定位切换时同样要切）：触发按钮带 `aria-expanded` + `aria-controls`；
打开时背后主内容加 `inert` 锁焦点；支持 Esc 与遮罩关闭，关闭后焦点回到触发按钮；
也可用原生 `dialog` / `popover` 代替手写。

镜像场景——手机底部标签栏，大屏变回普通侧栏：

```css
.app > nav { position: sticky; bottom: 0; }   /* 手机：底部标签栏 */
@media (width >= 48rem) {
  .app > nav { position: static; }            /* 平板+：左侧导航，不再粘 */
}
```

注意：断点切换 `position` 时，`top`/`bottom` 让位值也要跟着换
（如窄屏无顶导用 `top: 12px`，宽屏有顶导改 `top: 80px`），否则切断点后出现遮挡或空隙。

## 相邻吸顶栏：页眉 + 子工具条无缝贴合

页眉与子工具条各自 sticky 时，两者高度或偏移各写死一个数，或在 110%、125% 等非整数缩放与不同 DPR 下各自取整，容易出现 1 物理像素细缝或上下错位。不要通过删除子工具条内部留白来“消缝”，那会把控件与页眉之间的呼吸空间一起吞掉。

```css
:root { --header-h: 65px; } /* 页眉外高，含 1px 底边 */
.header__inner { min-height: calc(var(--header-h) - 1px); }

.subbar {
  position: sticky;
  top: var(--header-h);
  z-index: 40;                /* 低于页眉的 60 */
  margin: -8px 0 4px;         /* 负外边距抵消顶部内边距，静止时内容位置不变 */
  padding: 8px 0 10px;        /* 保留控件上方 8px 留白 */
  background: #fff;           /* 与页面同色的不透明遮挡底 */
}

.subbar::before {             /* 向上 2px 同色重叠底：补住缩放取整细缝，不占布局 */
  content: "";
  position: absolute;
  inset: -2px 0 auto 0;
  height: 2px;
  background: #fff;
  pointer-events: none;
}
```

- **高度只维护一个来源**：页眉外高抽成共享变量，页眉内容高度按“外高 − 底边”计算，子工具条 `top` 与锚点跳转偏移共用它；不要把 64 / 65 / 66 分散写死。页眉可能换行、字体放大或响应式变高时，用实测顶栏高度回写变量。
- **贴合的是遮挡底，不是控件**：控件行保留顶部内边距，让同色不透明底从页眉下沿开始并延伸到控件下方；向上 2px 重叠底只放在页眉层级之下兜住取整误差。不要删 padding 让胶囊贴住页眉。
- **遮挡底覆盖自己的列宽**：两列布局中子工具条只占左列时，把同色遮挡底向右延伸到列间空隙，否则选中卡片的外描边会紧贴工具条右侧露出；单列断点取消延伸。右侧只是普通内容列时可按 `gap` 留 2px 安全量；右侧若还有并排 sticky 入口（见下一节），必须吃满整个 `gap` 贴到对侧左缘，不能留“安全缝”。
- **缩放验证**：在 100% 及 110% / 125% / 150% 等效 DPR 与对应缩放后视口宽度下，量测页眉下沿与子工具条上沿误差 ≤1px、控件行保留约定 padding、滚动经过彩色内容时交界无透出；同时确认按钮与锚点跳转不被两段吸顶区遮挡。

## 并排吸顶入口：主列工具条 + 侧栏入口

主列工具条与右侧栏顶部的入口按钮/摘要卡都 `sticky` 时，两者吸顶后应读成同一排。常见错误是各自写自己的 `top`（如工具条 `top: 65px`、侧栏 `top: 86px`）、高度不等（58px 对 60px）、工具条右缘只延伸到 `gap - 2px`，结果吸顶后右栏低一截、两条之间出现透出底层内容的竖缝或圆角漏光。

```css
:root {
  --topbar-h: 65px;       /* 顶栏外高：工具条与侧栏入口共用同一吸顶基准 */
  --rail-w: 320px;
  --col-gap: 24px;
  --toolbar-h: 58px;      /* 同一排两个 sticky 外盒同高（含 padding/border） */
}

.lab-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) var(--rail-w);
  column-gap: var(--col-gap);
  align-items: start;
}

.main-toolbar {
  position: sticky;
  top: var(--topbar-h);
  z-index: 40;            /* 低于右侧栏 */
  height: var(--toolbar-h);
  display: flex;
  align-items: center;
  /* 遮挡底铺满列间距，右缘正好贴到右侧栏左缘；不要留 2px 缝 */
  margin-right: calc(var(--col-gap) * -1);
  padding-inline: 0;      /* 上下留白用 height/padding 统一算进外盒高度 */
  background: var(--paper); /* 与页面同色不透明底 */
}

.side-rail {
  position: sticky;
  top: var(--topbar-h);   /* 与工具条同顶，不另写 86px 之类的独立值 */
  z-index: 50;
  min-width: 0;
}

.side-trigger {
  box-sizing: border-box;
  width: 100%;
  height: var(--toolbar-h); /* 与工具条同高；58 + 58 而不是 58 + 60 */
  border-radius: 18px;
}
```

- **同顶**：两个 sticky 的 `top` 都引用同一个顶栏变量，静止时自然位置不同没关系，吸顶后必须落在同一条水平线上；不要让侧栏用“顶栏 + 20px 间距”的独立值，否则滚动后永远错位。
- **同高**：吸顶排的两个外盒（含按钮 padding/border）取同一高度变量；一行内容的视觉重心才齐平。工具条有上下 8px 内边距时，入口按钮也按含内边距的外高对齐。
- **右缘贴合**：主列遮挡底用 `margin-right: calc(var(--col-gap) * -1)` 吃掉列间距，使 `toolbar.right === side.left === trigger.left`。不要留 2px“安全量”；非整数缩放若仍有 1px 取整缝，可再向右多延伸 1–2px 压到侧栏下方，并让侧栏 `z-index` 更高、不遮挡其控件。圆角按钮的圆角缺口露出的是同色工具条底/页面底，而不是滚动的彩色内容。
- **上下承接**：与上方顶栏之间仍按上一节用共享 `--topbar-h` 和向上 2px 同色重叠底兜住页眉下沿取整误差；工具条底部不需要额外 padding 拼缝，直接以自己的外盒下沿结束。
- **窄屏切换**：单列断点时取消工具条的负 `margin-right`，侧栏改为文档流或吸底胶囊，不保留双列的对齐约束。

**真粘住态量测**：把页面滚到两个元素都离开自然位置、被 `top` 钉住的深处（接近阈值或页面顶部不算），再读取两者的 `getBoundingClientRect()`：

- `|toolbar.top - trigger.top| ≤ 1`、`|toolbar.bottom - trigger.bottom| ≤ 1`、`|toolbar.height - trigger.height| ≤ 1`；
- `|trigger.left - toolbar.right| ≤ 1`（或按设计的重叠量），`trigger.left === side.left`；
- 再滚动经过彩色内容，观察上沿、右缘、圆角与接缝无内容透出；在 100% / 110% / 125% / 150% 缩放、1081 断点附近和短视口（720 高）下复测。

## 常驻条互不遮挡：吸底表尾、滚动条与吸顶工具栏

多个 sticky 或常驻控件（吸底表尾、卡内批量条、侧边滚动条/浮条、吸顶工具栏）会在滚动过程中相交。不要给它们各写一套估算偏移；按实际矩形计算，让消费方共享同一个测量结果。

- **高度基准唯一**：吸底表尾高度从真实元素测量，包含内部新增行（如横向滚动条槽）；槽位挂载/卸载或吸底状态 class 在 `relative` 与 `sticky` 间切换后重测。批量条、Toast、侧边收口统一引用该高度或由它推导的停靠位置，不另写估算值。
- **只按交集收口**：常驻条与吸底表尾/批量条同侧相交时，用 `max(0, 常驻条底 − 吸底条顶)` 计算遮挡量并写入 CSS 变量（如 `--scrollbar-y-bottom`）控制 `bottom`。只计入水平范围与常驻条列真正相交的条；无重叠归零。窗口 `scroll`（passive）、resize、表尾 `class`/`style` 变化与布局测量后同步，必要时在滚动当帧直接同步以免延迟露出。收口后轨道高度变化时重算滑块几何。
- **视口预算扣除真实吸顶高度**：内部滚动区限高时，从视口高度扣除固定顶栏、表尾/卡内批量条/边框、卡片下方紧邻的页脚小尾巴与底部留白，再扣除实际 `position: sticky` 的工具栏高度及下间距（工具栏不粘时不扣，尺寸变化经 `ResizeObserver` 重算），并设最小高度兜底；内容不足按自然高度显示。页面滚到底时滚动区顶部停在粘性工具栏下方，表头与侧边滚动条顶部不被覆盖；卡片下方还有独立区块时不把整段页面高度误扣进表格。
- **挂载槽位后立即重测**：滚动条或浮条从滚动区移入表尾等 portal 槽位时，节点在新位置才得到尺寸；槽位变化后在 layout 阶段立即测量，避免首帧按旧节点或 0 宽算出错误滑块；空槽用 `:empty { display: none }` 不占高，槽位节点晚挂载时由观察或状态驱动重测。

**验收**：在页面滚动到顶、中、底且有/无批量条时，对吸底表尾、批量条、常驻条与吸顶表头取矩形，断言相关重叠面积为 0、底端箭头与最后一行可达；只断言 `position === 'sticky'` 或看静态首屏不算通过。

## 通用补充

- **横向冻结 / 竖排**：多语言或竖排场景优先 `inset-block-start` 等逻辑属性，
  竖排时自动映射为 `right: 0`。
- **下滑隐藏、上滑再现**：定位仍交给 sticky，只用少量 JS（被动监听 + 方向阈值）切换
  `transform`，避免用 JS 参与定位本身。顶部 60px 内保持可见，避免一进页面就没导航：

```css
.site-nav { position: sticky; top: 0; transition: transform .25s; }
.site-nav.is-hidden { transform: translateY(-100%); }
```

```js
let lastY = 0;
scroller.addEventListener('scroll', (e) => {
  const y = e.currentTarget.scrollTop;
  const dy = y - lastY;
  if (Math.abs(dy) < 4) return;            // 方向阈值：小抖动忽略
  nav.classList.toggle('is-hidden', dy > 0 && y > 60);
  lastY = y;
}, { passive: true });
```
