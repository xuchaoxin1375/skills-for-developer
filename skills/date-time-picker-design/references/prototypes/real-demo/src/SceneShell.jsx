import { useState } from 'react';

function Actions({ primary = '保存设置', secondary = '重置' }) {
  const [status, setStatus] = useState('');
  return (
    <>
      <div className="scene-actions">
        <button className="scene-btn scene-btn-primary" type="button" onClick={() => setStatus('已保存（演示）')}>{primary}</button>
        <button className="scene-btn scene-btn-ghost" type="button" onClick={() => setStatus('已重置（演示）')}>{secondary}</button>
      </div>
      <p className="scene-status" role="status">{status}</p>
    </>
  );
}

function ShellA({ lib, children }) {
  return (
    <div className="scene scene-form scene-a">
      <div className="scene-row">
        <label className="scene-label" htmlFor="scene-title">标题</label>
        <input id="scene-title" className="scene-input" defaultValue="冬季产品发布说明" />
      </div>
      <div className="scene-row">
        <span className="scene-label">发布时间</span>
        <div className="scene-control">{children}</div>
        <p className="scene-hint">按本地时区显示，可精确到分钟。不能早于当前时间。</p>
        {lib === 'daypicker' && <p className="scene-note">此组合只有日期；时间需在 Popover 内自拼。</p>}
        {lib === 'aria' && <p className="scene-note">值是 @internationalized/date 对象；时区口径在业务层。</p>}
      </div>
      <Actions />
    </div>
  );
}

function ShellB({ children }) {
  return (
    <div className="scene scene-filter scene-b">
      <div className="scene-toolbar">
        <div className="scene-toolbar-title">
          <strong>访问概览</strong>
          <span>当前范围 · 真实组件值</span>
        </div>
        <div className="scene-control scene-control-range">{children}</div>
      </div>
      <div className="scene-metrics">
        {[
          ['请求数', '2.84M', '↑ 12.4%'],
          ['错误率', '0.42%', '↓ 0.08pp'],
          ['P95 延迟', '318ms', '↑ 14ms'],
          ['活跃用户', '18,206', '↑ 3.1%']
        ].map(([label, value, delta]) => (
          <div className="scene-metric" key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
            <em>{delta}</em>
          </div>
        ))}
      </div>
      <div className="scene-chart" aria-hidden="true">
        {[38, 54, 46, 68, 58, 74, 66, 88, 62, 70, 84, 76].map((height, index) => (
          <span key={index} style={{ height: `${height}%` }} className={index === 7 ? 'is-highlight' : undefined} />
        ))}
      </div>
      <div className="scene-chart-caption">
        <span>共 30 天 · 按天聚合</span>
        <span>演示数据</span>
      </div>
    </div>
  );
}

function ShellC({ children }) {
  return (
    <div className="scene scene-booking scene-c">
      <div className="scene-booking-head">
        <div className="scene-room-mark" aria-hidden="true">海</div>
        <div>
          <strong>海棠会议室</strong>
          <p>8 人 · 3 层东侧 · Asia/Shanghai (UTC+8)</p>
        </div>
        <span className="scene-badge">可预约</span>
      </div>
      <div className="scene-booking-body">
        <div className="scene-booking-title">
          <strong>选择日期</strong>
          <span>未来 14 天</span>
        </div>
        <div className="scene-booking-grid">
          <div className="scene-control scene-control-calendar">{children}</div>
          <aside className="scene-slot-panel">
            <span className="scene-slot-label">可预约时段 · 示例</span>
            <strong>2026年12月10日 周四</strong>
            <div className="scene-slot-chips" aria-hidden="true">
              {['10:00', '10:30', '11:00', '11:30', '13:00', '13:30'].map((time, index) => (
                <span key={time} className={index === 2 ? 'is-selected' : undefined}>{time}</span>
              ))}
            </div>
            <p>时段与库存由业务层提供；真实库只负责日期导航。</p>
          </aside>
        </div>
      </div>
    </div>
  );
}

function ShellE({ children }) {
  return (
    <div className="scene scene-inline scene-e">
      <div className="scene-card-head">
        <div>
          <span className="scene-eyebrow">SCHEDULE</span>
          <strong>排期概览 · 选择开始时间</strong>
        </div>
        <span className="scene-badge">INLINE CONTEXT</span>
      </div>
      <div className="scene-inline-body">
        <div className="scene-control scene-control-calendar">{children}</div>
        <aside className="scene-side">
          <span className="scene-side-label">当前选择</span>
          <strong>—</strong>
          <p>时间列与选中状态由业务层组合。</p>
        </aside>
      </div>
    </div>
  );
}

function ShellF({ children }) {
  return (
    <div className="scene scene-compact scene-f">
      <div className="scene-toolbar scene-toolbar-compact">
        <input className="scene-search" type="search" placeholder="搜索关键字" aria-label="搜索关键字" />
        <div className="scene-control scene-control-range">{children}</div>
      </div>
      <div className="scene-log">
        {[
          ['订单同步完成 · batch-1042', '2026-12-10 09:14'],
          ['库存对账完成 · batch-1041', '2026-12-10 08:02'],
          ['夜间任务失败 · batch-1038', '2026-12-09 23:47']
        ].map(([text, time]) => (
          <div className="scene-log-row" key={text}>
            <span>{text}</span>
            <em>{time}</em>
          </div>
        ))}
      </div>
      <p className="scene-log-note">共 42 条结果 · 演示数据</p>
    </div>
  );
}

function ShellG({ children }) {
  return (
    <div className="scene scene-form scene-g">
      <div className="scene-row">
        <span className="scene-label">到访日期和时间</span>
        <div className="scene-control">{children}</div>
        <p className="scene-hint">按本地时区显示。滚轮是移动端形态，桌面端会切回日历。</p>
      </div>
      <Actions primary="保存登记" secondary="重置" />
    </div>
  );
}

function ShellH({ children }) {
  return (
    <div className="scene scene-form scene-h">
      <div className="scene-row">
        <span className="scene-label">营业时间</span>
        <div className="scene-control scene-control-times">{children}</div>
        <p className="scene-hint">开始与结束时间不能相同；按门店时区保存。</p>
      </div>
      <Actions />
    </div>
  );
}

function ShellI({ children }) {
  return (
    <div className="scene scene-form scene-i">
      <div className="scene-row">
        <span className="scene-label">统计周期</span>
        <div className="scene-control">{children}</div>
        <p className="scene-hint">按所选粒度统计，周期含头含尾。</p>
      </div>
      <Actions primary="查看报表" secondary="重置" />
    </div>
  );
}

const SHELLS = {
  a: ShellA,
  b: ShellB,
  c: ShellC,
  e: ShellE,
  f: ShellF,
  g: ShellG,
  h: ShellH,
  i: ShellI
};

export default function SceneShell({ scene, lib, children }) {
  const Shell = SHELLS[scene] || ShellA;
  return <Shell lib={lib}>{children}</Shell>;
}
