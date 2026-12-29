# 叠层退出与交接：保持挂载、延迟目标动作

> 何时读：底部弹窗/抽屉/菜单关闭时播放退出动画，且关闭后要打开另一个面板、弹窗或抽屉（如“更多操作 → 目标面板”“卡片详情 → 完整详情”）；或修复关闭时闪断、面板重叠、焦点掉到 `body`、主内容让位跳动。基础弹窗进出场见 [interactions.md](interactions.md)，时长与缓动读取项目令牌。

## 核心模型

关闭语义与视觉退出分开：

- **关闭语义立即生效**：记录待执行动作（关闭或打开目标）、阻止重复触发、禁止指针继续点击退出中的层；业务状态不等待动画。
- **视觉层保持挂载直到退出结束**：用 `data-state="open" | "closing"`（或等价状态）驱动动画；基础布局与内边距始终保留，不能依赖 `[open]` 才存在的排列规则，也不能在退出时卸载节点或清空内容。
- **宿主让位保持到退出结束**：推开式抽屉通过 body 类让主内容让出宽度（`margin-right` / 侧栏槽）；该类在退出期间继续保留，退出完成卸载后才移除，否则主内容会在面板滑出同时弹回，造成双重重排。
- **完成判定双保险**：监听目标节点自身的 `animationend`（核对 `event.target` 与动画名），并以略长于退出时长的定时器兜底；动画被禁用、取消、浏览器不支持或减弱模式下仍会收尾。
- **收尾只发生一次**：完成时按顺序执行：卸载/关闭视觉层并恢复焦点 → 执行挂起的目标动作或回调。再次点击、Esc、遮罩在退出中不重复触发。重新打开时清空挂起的动作，重新开始进入动画。

CSS 骨架（数值换成项目令牌）：

```css
.panel[data-state="open"] {
  animation: panel-in var(--dur-slow) var(--ease-emphasized) both;
}
.panel[data-state="closing"] {
  animation: panel-out var(--dur-exit) var(--ease-in-soft) both;
  pointer-events: none;
}
.panel::backdrop {
  animation: backdrop-in var(--dur-base) var(--ease-out) both;
}
.panel[data-state="closing"]::backdrop {
  animation: backdrop-out var(--dur-exit) var(--ease-in-soft) both;
}
```

React 侧最小状态（与 [表格工作台参考实现](../../admin-console-design/assets/examples/table-workbench/src/overlays/FilterBottomSheet.tsx)同构）：

```tsx
function useExitSequence(onFinish: (action: "close" | "open") => void, exitMs = 240) {
  const [closing, setClosing] = useState(false);
  const closingRef = useRef(false);
  const pendingRef = useRef<"close" | "open" | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  function requestClose(action: "close" | "open" = "close") {
    if (closingRef.current) return;
    closingRef.current = true;
    pendingRef.current = action;
    setClosing(true);
  }

  useLayoutEffect(() => {
    if (!closing) return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      const action = pendingRef.current;
      pendingRef.current = null;
      if (action) onFinish(action);
    };
    const onAnimationEnd = (event: AnimationEvent) => {
      if (event.target === dialog && event.animationName === "panel-out") finish();
    };
    dialog.addEventListener("animationend", onAnimationEnd);
    const timer = window.setTimeout(finish, exitMs);
    return () => {
      window.clearTimeout(timer);
      dialog.removeEventListener("animationend", onAnimationEnd);
    };
  }, [closing, exitMs, onFinish]);

  return { closing, requestClose, dialogRef };
}
```

`exitMs` 取退出时长加余量（如退出 `160ms` 取 `240ms`）。监听事件时不要把子元素冒泡的动画名当成外层完成，也不要依赖 `transitionend` 每个属性只触发一次或零时长不触发的特性。

## 两个常见交接

### 更多操作弹窗 → 动作目标

- 动作项点击：把 `onSelect` 存进待执行 ref，立即关闭弹窗；退出、卸载与回焦触发按钮完成后再执行 `onSelect`。目标面板（底部抽屉、锚定气泡、模态）随后进入自己的进入动画，不同时叠出两层。
- 若同一“更多操作”在桌面是锚定气泡、窄屏是底部抽屉：窄屏沿用退出→卸载→回焦→执行；桌面气泡即时关闭并回焦后再执行 `onSelect`（不等待不存在的退出动画），目标面板播放自身进入动画；两种形态都只执行一次动作，关闭/卸载时清理悬停定时器。
- 排序/视图切换/显示模式等**当前层内直接生效**的控件：立即更新状态并关闭弹窗，不进入待执行队列；退出完成回到触发按钮焦点即可。
- 若目标弹窗的锚点就是“更多”按钮，待执行时用该按钮 ref 作为锚点；不要继续引用已因视图切换而卸载的行内按钮。

### 卡片详情面板 → 完整详情

- 触发“查看详情”：记录 `open` 动作并进入 `closing`；面板退出期间推送主内容让位的 body 类保持，避免主体在面板滑出时回弹。
- 退出完成：回调宿主切换状态——卸载详情面板并打开完整详情抽屉/弹窗；面板清理函数先恢复触发按钮焦点，目标抽屉/弹窗再接管焦点，不把焦点留在 `body`。
- 直接关闭：同样退出后卸载并把焦点还给展开按钮；不要同时挂两层抽屉，也不要在退出中让主内容变成可点击后又被遮挡。

## 常用节奏（示例，须映射为项目令牌）

| 层 | 进入 | 退出 | 备注 |
| --- | --- | --- | --- |
| 底部弹窗 / 底部抽屉 | `translateY(100%) → 0`，`280ms` 强调缓出 | `0 → translateY(100%)`，`160ms` 柔和缓入 | 遮罩 `200ms` 淡入、`160ms` 淡出；内容组可轻延迟上移淡入 |
| 推开式侧抽屉 | `translateX(100%) → 0`，`280ms` 强调缓出 | `0 → translateX(100%)`，`160ms` 柔和缓入 | 无遮罩；主内容宽度/让位过渡同进入时长 |
| 锚定气泡 / 模态弹窗 | `opacity` + 轻微位移/缩放，`200ms` 强调缓出 | 按项目需要提供退出或即时关闭 | 模态遮罩同步淡入；即时关闭时保持焦点与状态正确 |

进入时的内容分组错峰（如摘要/附加区/动作列表）延迟控制在 `24–48ms`，退出时不要逐项错峰，避免拖慢关闭。

## 减弱动效与验证

- `prefers-reduced-motion: reduce` 下把动画时长收敛为 `0.01ms`、延迟归零，不要改成 `animation: none` 后让 `animationend` 永远不触发；保留超时兜底，回调顺序、焦点与终态与正常模式一致。
- 浏览器断言用 `document.getAnimations()` 与计算样式核对动画名、时长、中间帧 `transform` 非零；`animationend`/定时器完成后断言源层已卸载、body 让位类已移除、目标层已出现、焦点在预期元素。退出中间帧要断言布局未重排、主内容不会在面板退出前恢复宽度。
- 实际走查覆盖：正常进入/退出；点击动作项（源层退出中目标未出现、完成后目标出现且源层消失）；关闭回焦；快速开→关→开与退出中重复点击只收尾一次；窗口缩放跨断点切换抽屉/底部弹窗形态；reduced-motion 下时长与回调顺序。截图只作终态补充，不用静态截图替代中间帧与回调时序断言。
