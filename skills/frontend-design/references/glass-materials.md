# 玻璃、模糊与半透明材质参考

用于给界面选材质，不是特效清单。先分清“光学机制”“表面材质”“视觉风格”和“平台实现”，再决定用在哪一层。

| 名称 | 本质与机制 | 视觉特征 | 适合场景 | 落地边界与代价 |
| --- | --- | --- | --- | --- |
| **高斯模糊** | 图像算法／滤镜：按高斯分布对邻域像素加权平均 | 边缘柔化、细节消失；本身没有透明、着色、边框或高光 | 静态背景虚化、遮罩下内容虚化；CSS `filter: blur()` 同时模糊元素自身与文字，`backdrop-filter: blur()` 只模糊元素背后 | 不是一种“玻璃材质”；`blur()` 过大可能露出边缘采样伪影；实时大区域模糊有合成成本 |
| **毛玻璃／磨砂玻璃（Frosted glass）** | 半透明面层 + 背景模糊 + 亮度/对比度压平；真实磨砂通常还有散射、雾面颗粒和厚度高光 | 背后内容变成柔和色块，表面有雾化感；可加轻微颗粒、内高光与细边 | 浮层、导航栏、工具栏、弹窗、卡片等需要建立前后层次的表面 | 文字对比依赖底线与背后实际内容；背后滚动时效果会变化；Web 常用 `backdrop-filter` 近似，需回退与性能检查 |
| **Glassmorphism** | 2020 年后形成的 Web/UI 视觉风格：半透明填充 + 背景模糊 + 细亮边 + 柔和阴影，有时加渐变或噪声 | 轻盈、彩色透出、悬浮卡片感；多为静态外观 | 营销页、演示稿、低密度面板、需要氛围的界面 | 容易和“材质”混名；正文密集、表格、滚动列表上容易牺牲可读性；满屏玻璃会制造视觉噪音 |
| **Windows 7 Aero Glass** | 操作系统合成器（DWM）提供的窗口玻璃框架材质：窗口边框/标题栏透出桌面并模糊，叠加着色、反射/光泽与窗口光晕 | 高光泽、半透明窗框、桌面颜色透入、圆角玻璃边框、窗口边缘发光；强调窗口 chrome 而非应用内容 | 桌面系统窗口边框、标题栏、体现系统级玻璃语言 | 属于 OS 合成器能力，不能直接搬到 Web；依赖系统主题/透明效果开关；Aero 后续被扁平化设计取代，现代 Windows 用 Fluent 材质 |
| **Windows Acrylic（Fluent）** | Windows 10/11 的半透明纹理材质：背景模糊 + 着色 + 噪声/纹理；分 background acrylic（透出桌面/其他窗口）与 in-app acrylic（应用内层次） | 磨砂、带颗粒感、透出背后内容；比纯毛玻璃更有“材质厚度” | 短暂表面、弹出菜单、侧边面板、通知等瞬时 UI | 不叠多层 Acrylic；实时模糊与采样有性能成本；系统可因省电/性能关闭透明效果 |
| **Windows Mica（Fluent）** | 不透明动态材质：只采样一次桌面壁纸与主题来给长生命周期窗口背景着色；不实时模糊窗口后的内容 | 更安静、接近带主题色的实色背景，透出壁纸氛围；Mica Alt 着色更强 | 应用窗口/设置页等长生命周期背景与标题栏 | 与“透出并模糊背后实时内容”不是同一类；性能更省；不能用于需要实时透出内容的浮层 |
| **Apple Liquid Glass** | 2025 年发布的实时渲染动态材质：半透明并反射/折射周围内容，镜面高光随运动变化，同时自适应着色与阴影；分 `regular` / `clear` 等形态 | 像真实透镜/液体玻璃：可见边缘折射或弯曲、动态镜面高光、随背景变化；高级系统控件与导航层优先 | 浮在内容之上的功能层（导航栏、侧边栏、标签栏、控件）；`regular` 适合文字密集或需保证可读性的控件，`clear` 用于强调背后内容 | 真折射需要实时渲染/着色器与系统合成，CSS `backdrop-filter` 只能近似模糊与高光；Web 上 `url()` 位移滤镜支持不一致；需 Tinted / Reduce Transparency / Increase Contrast 等收敛，避免直接用于正文内容 |

## 怎么选：先看层，再看材质

1. **先定层**：玻璃/模糊只适合“浮在内容之上”的界面层（工具栏、侧栏、导航、弹窗、Dock）。正文、表格、日志、大面积阅读区保持实底与稳定对比。
2. **再定光学深度**：只需要让背后变软而不需要透色，用背景高斯模糊；需要看到色彩透出并建立层次，用高不透明度的毛玻璃；需要镜面边/高光做品牌签名，才考虑 Liquid Glass 风格，并且只在关键局部使用。
3. **检查背景是否配得上**：如果背后大面积是纯白或几乎无内容，毛玻璃在视觉上会接近实色；这是材质与场景的匹配问题，不要靠无限降低不透明度硬做效果。反过来，背后若持续有高对比文字或视频，必须提高填充不透明度或加局部实底遮罩。
4. **只保留一个主材质**：一条 Dock 或一个页面内不要同时堆 Aero 高光、Acrylic 颗粒、Liquid Glass 折射和 Glassmorphism 渐变；一个主导材质 + 细边/阴影即可。

## Web 实现要点

- `backdrop-filter: blur(16–24px) saturate(150–180%)` 只影响元素背后；不要把 `filter: blur()` 用在需要清晰文字的面板上。需要“边缘更厚/真实玻璃”效果时，可加 1px 细边、顶部内高光与底部内阴影，但不要伪装成真实折射。
- **读数先于观感**：半透明填充必须用最差背景颜色算对比度（含选中行、暗色文字、图片）；不能只对设计稿背景验。文字密集的工具条优先高不透明度（约 70–86%，按实测调整）并保留实色回退，透明度越低越不适合承载小字号与危险操作文字。
- **噪声与雾面**：要更像真实毛玻璃/Acrylic，可叠加极低强度颗粒/噪声或轻微亮暗渐变；颗粒是辅助，不替代填充与模糊对可读性的保障。
- **性能与兼容**：`backdrop-filter` 是大面积合成开销；避免全屏、视频、持续动画背景上的大范围实时模糊，不把 `backdrop-filter` 做尺寸/透明度过渡。用 `@supports` 提供不透明回退，并尊重 `prefers-reduced-transparency: reduce` 与 `prefers-contrast: more`；系统关闭透明效果时不要让效果静默失效。
- **系统材质映射**：Windows 的 Acrylic/Mica 与 Aero 是 OS 合成能力，Web 只能参考其视觉语言并在浏览器内近似；Mica 的“壁纸采样 + 不透明”和毛玻璃的“实时透出 + 模糊”不要混为一谈。

## 常见误区

- 把“高斯模糊”直接叫“毛玻璃”：模糊只是其中一步，缺少半透明填充、边缘和层次。
- 把所有透明白卡片都叫“Liquid Glass”：没有折射/动态高光时只是 Glassmorphism/毛玻璃风格。
- 在纯白表格上追求明显玻璃感而把填充降得很低：要么背景没有足够视觉信息，要么会牺牲文字对比度；应先调整场景或接受近似实色。
- 直接照搬 Aero 的强反光/斜向高光：它是桌面窗口 chrome 的语言，在密集 Web 工具条上容易显得过时或抢注意力。
- 原型中只展示“系统关闭透明/动画后的实色回退”，却不在界面说明，用户会误以为各方案没差别或实现坏了；原型检测与说明要求见 [原型实现方式选择](prototype-implementation.md) 的“系统视觉效果与动效偏好（原型必查）”。

## 可运行参考原型

[批量操作浮条材质对比原型](../assets/examples/glass-material-dock-compare/index.html)（[说明](../assets/examples/glass-material-dock-compare/README.md)）是独立静态 HTML，可直接打开：对比反相基线、主题化实色、主题化磨砂与 CSS 近似液态玻璃四种浮条材质，支持浅/深色主题、滚动表格背景、系统视觉效果偏好检测与"模拟系统限制"回退开关。该原型同时演示 [原型实现方式选择](prototype-implementation.md) 的系统偏好说明写法，不是生产组件。

## 参考

- [Apple HIG · Materials](https://developer.apple.com/design/human-interface-guidelines/materials)
- [Apple Newsroom · Introducing Liquid Glass](https://www.apple.com/newsroom/2025/06/apple-introduces-a-delightful-and-elegant-new-software-design/)
- [Microsoft Learn · Acrylic material](https://learn.microsoft.com/en-us/windows/apps/design/style/acrylic)
- [Microsoft Learn · Mica material](https://learn.microsoft.com/en-us/windows/apps/design/style/mica)
- [MDN · backdrop-filter](https://developer.mozilla.org/en-US/docs/Web/CSS/backdrop-filter)
