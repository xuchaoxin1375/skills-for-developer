## 设计规范（复制到项目根目录命名为DESIGN.md并填值）

### 0. 优先级
1. 遵守WCAG 2.2 AA与frontend-design skill，硬规则。
2. 遵守本文件的令牌，硬规则。
3. 在以上范围内可以自由发挥，PR里简单说明。

### 1. 令牌（唯一依据：`src/styles/tokens.css`）
- 颜色：只用语义令牌`--color-{角色}-{状态}`。禁止在组件里写十六进制/rgb/oklch字面量。
- 间距：4px网格，可用`4、8、12、16、24、32、48、64`。不许用别的值。
- 字号：`12、14、16、20、24、30、36`；正文`14px/1.7`（中文）；字体栈`system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif`。
- 字重：`400、500、600`；最小字号 `12px`；只用命名字号令牌，不写任意字号或散写 `font-size`；画布/图表文字从同一令牌导出常量。
- 圆角：`4、8、12、9999`。阴影：`sm、md、lg`三级，颜色带背景色相。
- 动效：`120ms、200ms、320ms`，缓动`cubic-bezier(0.2,0,0,1)`；默认预算来自 `frontend-design/references/motion.md`，项目在此记录实际令牌与必要例外。

### 2. 组件规则
- 每个组件必须实现：默认/悬停/按下/键盘焦点/禁用。
- 每个异步视图必须实现：加载/成功/空/失败。
- 每屏只有一个`primary`主按钮。破坏性操作走`danger`+写清对象名的确认框。
- 图标库：只用`lucide-react`，尺寸16/20/24。

### 3. 布局
- 内容最大宽`1280px`；阅读宽`65–75字符`/中文每行30–40字。
- 断点：填写按内容实测的视口/容器阈值与依据，组件优先内在布局和容器查询；选型见 `adaptive-responsive-guide/references/responsive-core.md`，不将验收宽度直接填作断点。
- 滚动与浮层：记录受限工作区的可见高度预算、滚动归属与浮层形态依据，按 `adaptive-responsive-guide/references/page-patterns.md` 选择。
- 触屏目标≥`44px`；其余一律≥24px。移动端输入字号≥16px。

### 4. 语言与地区
- `lang="zh-CN"`。中文正文行高≥1.6。中文不用斜体，不用两端对齐。
- 日期数字用`Intl.*`按`zh-CN`格式化。

### 5. NEVER
- 无替代的`outline: none`；`div`加onClick；`window.alert`；
  禁用提交代替校验；禁粘贴；`user-scalable=no`。
- 纯装饰渐变、满屏毛玻璃、标题emoji、卡片套卡片。
- 任何欺骗模式（羞辱确认、隐藏费用、设障、虚假紧迫……）。

### 6. 完成标准
- `scripts/scan.py`干净。
- `pnpm lint`（eslint jsx-a11y + stylelint令牌规则）通过。
- `axe`零违例；Lighthouse无障碍≥95。
- 人工：完整Tab走一遍；Esc关层；焦点返回。
