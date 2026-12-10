import { useEffect, useRef } from 'react';
import AntDemo from './demos/AntDemo.jsx';
import MuiDemo from './demos/MuiDemo.jsx';
import MantineDemo from './demos/MantineDemo.jsx';
import DayPickerDemo from './demos/DayPickerDemo.jsx';
import ReactDatepickerDemo from './demos/ReactDatepickerDemo.jsx';
import AriaDemo from './demos/AriaDemo.jsx';
import SceneShell from './SceneShell.jsx';

const DEMOS = {
  antd: AntDemo,
  mui: MuiDemo,
  mantine: MantineDemo,
  daypicker: DayPickerDemo,
  datepicker: ReactDatepickerDemo,
  aria: AriaDemo
};

const SCENES = new Set(['a', 'b', 'c', 'e', 'f', 'g', 'h', 'i']);

function readParams() {
  const params = new URLSearchParams(window.location.search);
  const lib = DEMOS[params.get('lib')] ? params.get('lib') : 'antd';
  const sceneParam = (params.get('scene') || 'a').toLowerCase();
  const scene = SCENES.has(sceneParam) ? sceneParam : 'a';
  return { lib, scene };
}

export default function EmbedApp() {
  const { lib, scene } = readParams();
  const Demo = DEMOS[lib];
  const rootRef = useRef(null);

  useEffect(() => {
    let raf = 0;

    const POPOVERS = [
      '.ant-picker-dropdown',
      '.MuiPopper-root',
      '.MuiPickersPopper-root',
      '.MuiDialog-root',
      '.mantine-Popover-dropdown',
      '[role="dialog"]',
      '[role="listbox"]'
    ].join(',');

    const sendSize = () => {
      const root = rootRef.current;
      let bottom = root ? root.getBoundingClientRect().height : 0;

      // 弹层可能溢出根节点，按弹层实际底边扩展 iframe，避免打开日历被裁掉
      document.querySelectorAll(POPOVERS).forEach((el) => {
        const rect = el.getBoundingClientRect();
        if (rect.height > 0 && rect.width > 0) {
          bottom = Math.max(bottom, rect.bottom);
        }
      });

      // MUI 移动端对话框在矮视口里会把 570px 的布局压到纸面内滚动，
      // 按布局自身高度预留空间，避免标题与日期时间字段被挤到视口外。
      const muiDialogLayout = document.querySelector('.MuiPickersLayout-root');
      if (muiDialogLayout) {
        const layoutRect = muiDialogLayout.getBoundingClientRect();
        if (layoutRect.height > 0) {
          bottom = Math.max(bottom, layoutRect.height + 88);
        }
      }

      const height = Math.ceil(Math.max(bottom + 8, 120));
      window.parent.postMessage({ type: 'dtp-real-demo-size', height, lib, scene }, '*');
    };

    const scheduleSize = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(sendSize);
    };

    window.parent.postMessage({ type: 'dtp-real-demo-ready', lib, scene }, '*');
    scheduleSize();

    const ro = new ResizeObserver(scheduleSize);
    if (rootRef.current) ro.observe(rootRef.current);

    const mo = new MutationObserver(scheduleSize);
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, characterData: true });

    window.addEventListener('resize', scheduleSize);
    const timer = setTimeout(scheduleSize, 400);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener('resize', scheduleSize);
      clearTimeout(timer);
    };
  }, [lib, scene]);

  return (
    <div className="embed-root" ref={rootRef} data-lib={lib} data-scene={scene}>
      <SceneShell scene={scene} lib={lib}>
        <Demo scene={scene} embedded context />
      </SceneShell>
    </div>
  );
}
