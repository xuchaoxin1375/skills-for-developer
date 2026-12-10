# 日期时间选择器九稿

九份可交互 HTML 交互稿，用于比较多稿方向，不是生产实现。每稿页眉都标注来源库（复刻稿的参照来源；页内真实页签为真库渲染），对应代码见 React 的 [`../library-examples.md`](../library-examples.md) 与 Vue 的 [`../library-vue-examples.md`](../library-vue-examples.md)。

每份草稿页内都有「复刻稿 / React 真实组件 / Vue 真实组件」切换：复刻稿是纯 HTML/CSS 的交互方向，React 真实组件由 [`real-demo/`](real-demo/README.md)、Vue 3 真实组件由 [`real-demo-vue/`](real-demo-vue/README.md) 的真实依赖提供，在同一张卡里直接对照，不再单独打开对照页；原生稿 D 两个真实页签展示的都是浏览器原生控件（框架无关）。所有页面顶部有草稿切换菜单：只常驻当前稿按钮与总览，其余稿收进下拉（分组：任务模型 / 变体与兜底），桌面与窄屏同一形态。

## 预览

直接打开 `index.html`，或从 `references/` 目录（本目录的上一级）运行服务：

```bash
cd ..
python -X utf8 -m http.server <port>
```

然后打开 `http://127.0.0.1:<port>/prototypes/`；端口被占用时换一个端口。

不要把服务根设在本目录：稿子页眉与文档会链接上一级的 `library-*.md` 等文件，根目录在本目录时这些相对链接会跳出服务根而 404。根目录设在 `references/` 后，九稿与这些文档的相对链接才完整成立。

「React/Vue 真实组件」页签需要先构建嵌入工程（React 与 Vue 各一份，默认端口 8791 / 8792）：

```bash
cd real-demo
npm install
npm run build
cd ../real-demo-vue
npm install
npm run build
```

构建产物分别是 `real-demo/dist/embed.html` 与 `real-demo-vue/dist/embed.html`，草稿页通过相对路径加载。开发时也可以在草稿页 URL 追加 `?realDemoBase=http://127.0.0.1:<port>/`（React，端口用终端打印的 Local 地址）或 `?realDemoVueBase=http://127.0.0.1:<port>/`（Vue），直接指向各 Vite 服务，省去重复构建。页内深链接：`?view=real`（或 `?view=react`）直达 React 页签，`?view=vue` 直达 Vue 页签。

## 文件

- `index.html`：九稿总览、React 与 Vue 3 选型速查、共同基线
- `draft-a.html`：经典表单型，单日期 + 时间列，可切到秒级（推荐默认）— Ant Design / MUI X / shadcn/ui / HeroUI；Vue：Element Plus / Naive UI
- `draft-b.html`：范围筛选型，快捷预设 + 双月日历 + 起止时间 — Ant Design presets / Mantine / HeroUI / shadcn/ui；Vue：Element Plus / Naive UI
- `draft-c.html`：预约时段型，日期条 + 可用时段网格 — DayPicker / shadcn/ui / React Aria；Vue：VCalendar / Vant
- `draft-d.html`：原生输入型，date + time 原生控件加自定义外壳；点击整段输入用 `showPicker()` 触发，含分钟/秒精度切换（零依赖兜底）— 浏览器原生
- `draft-e.html`：内嵌日历型，常驻日历 + 时间侧栏 — DayPicker / MUI X / Ant Design / shadcn/ui；Vue：VCalendar / Element Plus
- `draft-f.html`：紧凑筛选型，工具栏小触发器 + 预设 + 单月日历 — Ant Design presets / Mantine / shadcn/ui；Vue：Element Plus / Naive UI
- `draft-g.html`：滚轮轮盘型，年/月/日/时/分竖滚轮 — MUI X Mobile / Ant Design Mobile；Vue：Vant
- `draft-h.html`：仅时间型，开始/结束时间网格 + 时长校验 — Ant Design / MUI X / Mantine / HeroUI；Vue：Element Plus / Naive UI
- `draft-i.html`：月季年粒度型，年/季/月/周周期选择 — Ant Design picker 粒度 / MUI X views；Vue：Naive UI / Ant Design Vue quarter
- `assets/real-demo.js`：九稿共用的「复刻稿 / React / Vue」切换与 iframe 加载逻辑
- `real-demo/`：React 真实库嵌入工程（真依赖，Vite + React），按 `lib + scene` 渲染单个真实组件；构建与库版本见 [`real-demo/README.md`](real-demo/README.md)
- `real-demo-vue/`：Vue 3 真实库嵌入工程（真依赖，Vite + Vue），按 `lib + scene` 渲染单个真实组件；构建与库版本见 [`real-demo-vue/README.md`](real-demo-vue/README.md)

## 边界

草稿里的日期、库存和提交结果都是演示数据；顶部切换菜单只用于比较多稿，不进入产品实现。选定方向后，按项目设计系统接入组件库，并补齐接口、时区、权限、校验和验收。D 稿的原生控件外观由浏览器决定，跨浏览器验收不能只看 Chrome。来源标记表示复刻稿参照的库，不表示复刻部分引入了该库；真实组件页签加载的才是真依赖。React 与 Vue 页签的场景壳结构一致、值类型不同（如 Naive UI 是时间戳、VueDatePicker 时间是对象），对照时以同一场景卡为准，不要混抄两种写法的状态。
