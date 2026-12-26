# 设置面板参考原型（SettingsPanel）

- 类型：本 skill 的可运行参考实现，不是归档快照，也不是可直接安装的 npm 包；结构与交互标准见 [SKILL.md](../../../SKILL.md)，VS Code 观察依据见 [观察记录](../../../references/vscode-settings-observation.md)。
- 目标：把 VS Code 式设置工作台的通用结构拆成可复用边界：顶栏搜索/筛选、左侧分类树、右侧单节内容、设置项行模板、即时保存/失败回滚重试/恢复默认、已修改筛选、搜索空态与窄屏分类选择器。
- 范围：三组分类（12 个设置项）的演示数据；布尔、下拉、带单位数字三类控件；桌面双栏 + 真实窄视口（示例断点 `<=760px`）自动切换为分类选择器；不支持 VS Code 的平台专属功能（用户/工作区作用域、云同步、JSON 模式、AI 搜索、扩展/语言筛选等）。

## 文件

| 文件 | 用途 |
| --- | --- |
| `settings-panel-demo.html` | 无依赖演示页：示例分类、演示控制（“下一次保存失败”“重置演示数据”仅桌面显示） |
| `settings-panel.js` | 框架无关的 `createSettingsPanel(config)` 实现：分类树键盘导航、搜索/筛选、单节内容、即时保存状态、失败回滚/重试、恢复默认、短暂成功提示 |
| `settings-panel.css` | 组件样式，令牌集中在 `.sp-shell` 的 `--sp-*`；包含桌面/窄屏与 `prefers-reduced-motion` |
| `SettingsPanel.tsx` | React 19 适配层：类型化 props/回调映射到同一 JS 引擎，宿主无需重写 DOM 交互 |
| `settings-panel.d.ts` | 让 TypeScript 把 `settings-panel.js` 当作副作用模块导入 |

直接打开演示 HTML，或在 skills 仓库根目录执行：

```bash
python -m http.server 8000 --directory skills/settings-panel-design/assets/examples/settings-panel
```

再访问 `http://127.0.0.1:8000/settings-panel-demo.html`。演示控制条与模拟保存只属于演示页，不属于生产组件；真实接入由宿主 `onSave` 负责持久化。

## 组件拆分

| 部分 | 职责 | 落点 |
| --- | --- | --- |
| 工作台壳 | 固定工具栏、短暂反馈条、内容/导航的唯一滚动边界 | `.sp-shell`、`.sp-toolbar`、`.sp-body` |
| 分类树 | `role=tree` 的一级分类与二级分组、`(N)` 计数、选中描边、roving tabindex 与方向键 | `buildNavView`、`renderNav`、`tree` 事件 |
| 搜索与筛选 | 多词 AND 匹配、扁平结果、匹配计数、无结果隐藏左树、筛选锚点浮层与焦点归还 | `matchingGroups`、`syncFilterPopover`、`syncToolbar`、document listener |
| 内容区 | 正常模式一次一节 + 可选摘要/页脚；搜索/筛选模式扁平结果与路径上下文；空/无结果短空态 | `renderContent`、`activeSectionEntry` |
| 设置项行 | 标题/说明、控件槽位、已修改标记 + 恢复按钮、保存中/失败重试状态 | `renderItem`、`renderControl`、`renderStatus` |
| 即时保存模型 | 单在途保存锁、乐观显示、失败回滚到确认值、按当前确认值重算重试载荷 | `runSave`、`retryItem`、`resetItem` |
| 窄屏收纳 | 桌面隐藏 `.sp-mobile-nav`，窄屏隐藏左树并显示原生分类选择器；搜索模式不再显示选择器 | CSS `@media`、`renderMobileNav` |
| React 适配 | 挂载/销毁 JS 引擎，宿主回调通过 ref 转发，保持与演示同一运行逻辑 | `SettingsPanel.tsx` |

## 配置与事件（示意）

```js
const panel = createSettingsPanel({
  mount: document.querySelector("#settings-root"),
  categories: [
    {
      id: "data",
      title: "数据与同步",
      sections: [
        {
          id: "sync",
          title: "自动同步",
          summary: (values) =>
            `<div class="sp-summary-row">当前：${
              values.autoSync ? "自动同步已开启" : "手动模式"
            }</div>`,
          footer: "<div class=\"sp-summary-row\">说明：关闭后不隐式访问远端。</div>",
          items: [
            {
              id: "autoSync",
              title: "启用自动拉取",
              description: "开启后按访问触发，在快照过期时回源。",
              keywords: ["同步", "缓存"],
              type: "checkbox",
              defaultValue: false,
            },
            {
              id: "interval",
              title: "自动拉取间隔",
              description: "范围 5–1440 分钟，默认 60 分钟。",
              keywords: ["间隔", "分钟"],
              type: "number",
              defaultValue: 60,
              min: 5,
              max: 1440,
              step: 1,
              unit: "分钟",
            },
          ],
        },
      ],
    },
  ],
  initialValues: { autoSync: false, interval: 60 },
  labels: {
    title: "设置",
    searchPlaceholder: "搜索设置",
    filterButton: "筛选设置",
    filterOption: "仅显示已修改",
    filterHint: "只显示与默认值不同的设置项。",
    clearFilters: "清除搜索与筛选",
    navLabel: "设置分类",
    mobileNavLabel: "设置分类",
  },
  onSave: async ({ itemId, value, values }) => {
    await apiPut("/api/v1/settings", values); // 失败时抛出 Error(message)
  },
});
```

- `onSave` 接收单次修改后的完整 `values` 快照；成功 resolve，失败 reject 的 `Error.message` 会显示在对应行内并提供“重试保存”。重试时引擎按当前已确认值 + 失败项目标值重新组装快照，不覆盖之后成功保存的其他项。
- `initialValues` 只覆盖默认值；`getValues()` 返回最后确认值；`setValues()` 替换确认值并清理进行中的旧请求；`reset()` 清空搜索/筛选/选择与值；`destroy()` 移除 DOM 与全部监听。
- 摘要 `summary(values)` 与 `footer` 是宿主提供的受信任 HTML 字符串；若拼接业务数据，宿主必须先转义，演示中的函数只拼接固定文案与数值。
- 类型只有 `checkbox`（布尔）、`select`（字符串枚举）、`number`（整数，支持 `min/max/step/unit`）；其他控件由宿主扩展 `renderControl` 或在适配层替换渲染。

## React 接入

```tsx
import "./settings-panel.css";
import SettingsPanel, { type SettingsCategory } from "./settings-panel/SettingsPanel";

const categories: SettingsCategory[] = useMemo(() => buildCategories(), []);

<SettingsPanel
  categories={categories}
  initialValues={initialValues}
  onSave={async ({ values }) => {
    await apiPutSettings(values);
    await queryClient.invalidateQueries({ queryKey: ["settings"] });
  }}
/>
```

- 在宿主入口或组件模块导入一次 `settings-panel.css`；`SettingsPanel` 自身只注入引擎与脚本，不重复注入 CSS，避免宿主已有样式顺序冲突。
- `categories` 需保持引用稳定（`useMemo` 或模块常量）：变化会重建引擎并重置搜索/选择/临时输入态。`onSave` 每次渲染可更新；`initialValues` 在创建/重建时读取；`labels` 在创建时读取。
- 加载、错误与保存反馈条之外的持久化错误由宿主管理：引擎从 ready 的 `categories` 开始；宿主加载时显示自己的骨架或错误重试，成功后再挂载 `SettingsPanel`。

## 接入边界与取舍

- **保留**：左侧分类树、搜索匹配计数、扁平结果与路径上下文、无结果短空态、筛选锚点浮层、单项即时保存、失败回滚/原地重试、恢复默认、已修改筛选、窄屏分类选择器，以及铺满宿主可用内容区（无外层居中留白或卡片外缘大空白）。
- **按业务取舍**：摘要条与分组页脚、筛选条件种类（只放产品真实条件）、是否对高风险设置改用显式保存表单、数字/文本/列表控件的扩展实现。
- **不迁移**：VS Code 的用户/工作区作用域、备份与同步设置、JSON 模式、AI 设置搜索、搜索历史、扩展/语言/策略标签筛选；演示控制条不进入组件。
- **已知限制**：静态演示与适配层未实现骨架/错误页（由宿主负责），未带深色主题样式，未覆盖列表/多值控件与超大结果集虚拟化；超长列表在单节内部滚动，搜索命中很多时可结合宿主列表方案分页或虚拟化。

## 已执行的验证

- 演示页桌面 `1440×900`（Chromium）：搜索“分钟”得到 `找到 1 项 / 共 12 项` 与单条路径结果；无结果隐藏左树并回焦搜索框；仅已修改在 0 项时显示空态、清除后回焦筛选按钮；修改布尔项即时保存并出现已修改标记，筛选结果计数为 `已修改 1 项 / 共 12 项`；恢复默认移除标记；“下一次保存失败”后布尔控件回滚为关闭、行内显示服务端模拟错误，重试成功后恢复并显示短暂成功提示；数字 `4` 内联报错且保留输入，`30` 保存后摘要同步为“间隔 30 分钟一次”，恢复默认回到 `60`；树方向键可回到父分类、折叠/展开并把焦点送入首个子项；控制台/pageerror 为 0。
- 演示页窄屏 `390×844`：左树隐藏、原生分类选择器可见并选中当前分组；搜索模式选择器隐藏且只留扁平结果；页面无横向溢出（`scrollWidth=390`、`clientWidth=390`），文档高度与视口同为 `844`。
- React 适配层：TypeScript 7 严格类型检查（`strict`、`jsx: react-jsx`、`moduleResolution: Bundler`）通过；临时 Vite + React 19 生产构建后在 `1280×800` 验证标题/计数渲染、布尔即时保存回调与已修改标记、数字非法值内联错误，控制台错误 0。
- 未覆盖：真实触屏设备、读屏软件、深色主题、加载/错误槽位与超大列表性能；接入生产前按 [SKILL.md](../../../SKILL.md) 的验收清单与宿主实际要求补齐。
