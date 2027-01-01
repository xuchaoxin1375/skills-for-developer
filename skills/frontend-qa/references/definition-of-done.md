# Definition of Done (UI) —— 粘贴到 AGENTS.md / DESIGN.md

本文件是本 skill 的 **UI 完成清单唯一模板**；catalog 引用本文件，不维护副本。下列条目按实际变更、产品支持范围与 [唯一等级矩阵](../../ai-verified-delivery/references/levels-and-gates.md)选取，所需检查缺工具仍记未执行，不能写成不适用。总体完成结论使用交付政策；截图触发、采集与证据使用 [视觉验收](../../ai-verified-delivery/references/visual-acceptance.md)。需在项目中保存快照时注明来源与版本。

## Blocking (MUST, CI)

- [ ] No unintended h-overflow at supported widths, affected breakpoint boundaries and regression widths; record the selected matrix. [L]
- [ ] Scroll reachability: every bounded scroll region (fixed-height workspaces, multi-pane editors) can scroll its last control into the region rect at supported heights including short viewports; no text/interactive content is clipped outside an `overflow:hidden` ancestor without a scroll path. Horizontal-overflow and first-screen checks do not cover this. [L-02,L-09]
- [ ] Bounded table scroll viewport / custom sticky scrollbars: at most one horizontal scrollbar per table; horizontal lane stays inside sticky footer; vertical lane bottom stops above sticky footer/bulk bar; lane/arrow/thumb does not overlap sticky header, fixed columns, footer controls or bulk bar (relevant overlap area = 0); no-overflow axis keeps its slot with idle track and disabled arrows; arrow drag/click updates scroll offset and clamps; first-frame thumb width > 0 after slot mount; card view mounts no table-scroll chrome. [L,D-22]
- [ ] Rendered visibility & resources: after real scrolling each major section into view and animations settle, content is actually painted (no stuck `opacity: 0`, hidden, fully clipped or zero-area content); key images decoded (`naturalWidth > 0`), no 4xx/5xx or uncaught errors; scroll-reveal, `prefers-reduced-motion`, filter/tab insert states re-checked. [S-12,V-16]
- [ ] New/changed routes or app shell: page-container padding/max-width matches sibling pages at 1280/390; full-bleed rules hit only intended routes; horizontal-overflow checks alone are not enough. [G-11]
- [ ] Reflow 320-equiv single column, no 2D scroll. [L-07]
- [ ] axe checks pass on applicable routes/states; record scope and resolve relevant incomplete/manual items. [A]
- [ ] Text incl. placeholder/read-only >=4.5:1 (large >=3:1); required UI cues/icons >=3:1 against adjacent colors. Product enhancements separately marked. [A-01]
- [ ] Label for all controls; placeholder != label. [A-03,F-01]
- [ ] Name for all link/button; icon-only aria-label. [A-04,A-05]
- [ ] `<html lang>` correct. [A-06]
- [ ] `:focus-visible` present, never obscured. [A-08,L-10]
- [ ] No div/span onClick as control. [A-09]
- [ ] img/video/iframe sized; no global img{width:auto}. [V-01,V-02]
- [ ] Lighthouse A11y>=95; CLS<=0.1; LCP<=2.5s; INP<=200ms (throttled cold). [V]
- [ ] Tokens only, no hardcoded color/space/size/radius/duration. [D-02,G-09]

## Blocking (NEVER)

- [ ] NEVER outline:none w/o :focus-visible. [A-08]
- [ ] NEVER user-scalable=no/maximum-scale=1. [L-13]
- [ ] NEVER fixed width on layout containers. [L-01]
- [ ] NEVER nowrap on UGC. [L-03]
- [ ] NEVER overflow:hidden on text/interactive. [L-09]
- [ ] NEVER disabled-button as validation. [F-05]
- [ ] NEVER block paste. [F-10]
- [ ] NEVER hover-only. [I-01]
- [ ] Animation properties, performance and reduced-motion results follow [the animation guide](../../web-animation-guide/references/performance-a11y.md); do not replace its policy with a blanket property ban. [V-05]
- [ ] NEVER nested modals/alert/confirm/prompt. [N-07]
- [ ] Visual treatment follows confirmed design requirements; aesthetic preferences alone do not block acceptance. [D-06,D-13]

## States & fixtures

- [ ] loading/empty/error/forbidden/offline/partial/success-stale; empty has next action; error has retry; refresh keeps data (retain previous data while refetching; no fallback-list expansion or in-flow loading row during interaction refresh). Loading shows a visible progress/spinner plus what is being fetched and for which object; a bare skeleton, blank area or static placeholder is not enough for discovery/detail waits. [S,V-15]
- [ ] Data freshness: any data derived from scans, polling, cache, history, or tests that may change shows the last fetch/sync/scan/test time (relative age such as minutes/hours ago plus precise time), updates relative age while the page stays open, and distinguishes on-demand snapshots from live data; refresh-cleared snapshots say they need re-triggering. [S]
- [ ] Build/asset version updates with an old client: lazy chunk 404 or dynamic import failure shows an error fallback or bounded automatic recovery instead of a blank page; version prompts do not unconditionally discard unsaved input. [S-14]
- [ ] Desktop two-pane layouts expose an operable divider: pointer drag, keyboard arrows/Home/End, double-click/Enter reset, persisted width, and min/max plus a minimum main-content width; narrow view stacks and hides the handle. [L]
- [ ] 模型/术语迁移：所有受影响表面不再出现已废弃术语/动作，或明确标记 `legacy`；实际加载的构建制品与当前构建一致；负向断言覆盖被移除的概念。 [S,G]
- [ ] Minimal/Typical/Maximal/Pathological per component. [C]

## Manual

- [ ] Changed color pairs measured on actual composed backgrounds across supported themes/states; complex backgrounds and axe incomplete items resolved; readability checked and evidence recorded. [A-01]
- [ ] Applicable user-flow automation and Agent screenshot review follow the shared [visual acceptance protocol](../../ai-verified-delivery/references/visual-acceptance.md); UI observations include action result, close/cancel/focus return, overlap/compression, clipping and responsive controls. [G-10]
- [ ] Changed/moved/removed existing UI elements: affected component reference rules and acceptance checklist re-read; dependent invariants (separators, slots, alignment, affordances, states) re-verified and evidence recorded, not only the new location/behavior. [G-10]
- [ ] Shared form/dialog/control CSS changes: existing custom controls in the same view still render intact after container/base-rule edits (select chevrons at the intended edge and vertically centered, icon backgrounds/images present and not reset to `0% 0%`, clear/prefix buttons not overlapping text); container base rules use longhand `background-color`/side padding instead of `background`/`padding` shorthands that reset component decorations. [D-23]
- [ ] 抖动/跳动/闪烁等动态症状已按 [anomaly-intake](anomaly-intake.md) 写清移动表面、参照物、触发和范围；在可滚动视口、首行/末行用录屏或几何/滚动采样验证，单帧或连续截图不能证明“无位移”。 [V]
- [ ] Keyboard-only + focus return; 200%/400% + spacing + 400px height. [A-10,L-12]
- [ ] Focus ring and active/selected border clearance: ring outside = outline-width + outline-offset (default 4px), active border adds 1px; keep >=4px (prefer 6-8px) from adjacent borders/dividers/group titles, and 8-12px above group titles; inset or hoist the ring where rows are clipped or divider-flush. [A-08,D-21]
- [ ] Supported OS/browser checks selected by impact; iOS input sizing/safe-area/viewport checks when iOS is supported. [P]
- [ ] IME composing Enter not submit. [F-16]
- [ ] Dark: no pure b/w, elevation readable, no FOUC. [D-15..D-19]

UI 条目的分类与诊断依据见 [catalog.md](catalog.md) 的对应类别，阈值来源见该文件的来源声明与验收方法论；catalog 只引用本模板。色对、例外与测量方法见 [对比度与可读性](../../frontend-design/references/contrast-readability.md)。
