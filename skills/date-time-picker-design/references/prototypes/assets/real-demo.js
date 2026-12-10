/* 九稿页内真实组件对照：同页切换「复刻稿 / 真实组件」。
   真实组件由 real-demo 的真实依赖提供，构建后从 real-demo/dist/embed.html 以 iframe 嵌入；
   开发时可在页面 URL 追加 ?realDemoBase=http://127.0.0.1:<port>/ 指向 Vite 服务（端口见 npm run dev 输出）。 */
(function () {
  'use strict';

  var LIB_META = {
    antd: { label: 'Ant Design', version: '6.7.3', value: 'Dayjs', note: 'DatePicker showTime / RangePicker presets' },
    mui: { label: 'MUI X', version: '9.19.0', value: 'Dayjs', note: '需 LocalizationProvider；单值日期时间为 MIT' },
    mantine: { label: 'Mantine', version: '9.9.0', value: 'Date', note: '范围不带时区；预设用库内 presets' },
    daypicker: { label: 'shadcn/ui 组合', version: 'react-day-picker 10.0.2', value: 'Date / DateRange', note: '只有日期，时间需在 Popover 内自拼' },
    datepicker: { label: 'react-datepicker', version: '9.1.0', value: 'Date', note: '可访问性需接入前补测' },
    aria: { label: 'React Aria', version: '1.23.0', value: 'CalendarDate', note: '值是 @internationalized/date 对象' }
  };

  var demo = document.querySelector('.stage > .demo[data-real-scene], .stage > .demo[data-real-native], .stage > .booking-card[data-real-scene], .stage > .booking-card[data-real-native]');
  if (!demo || document.querySelector('.compare-bar')) return;

  var scene = (demo.getAttribute('data-real-scene') || '').toLowerCase();
  var isNative = demo.getAttribute('data-real-native') === '1';
  var libs = (demo.getAttribute('data-real-libs') || '').split(',').map(function (v) { return v.trim(); }).filter(Boolean);
  var missing = demo.getAttribute('data-real-missing') || '';
  var nativeNote = demo.getAttribute('data-real-native-note') || '';
  var frameHeight = parseInt(demo.getAttribute('data-real-height') || '420', 10) || 420;
  var activeLib = libs[0] || '';
  var loaded = false;
  var readyTimer = 0;

  var bar = document.createElement('div');
  bar.className = 'compare-bar';
  bar.innerHTML =
    '<span class="compare-hint">同一页面 · 复刻稿 / 真实组件</span>' +
    '<div class="compare-switch" role="tablist" aria-label="对照视图">' +
    '<button class="compare-option is-active" type="button" role="tab" id="compare-tab-draft" aria-selected="true" aria-controls="compare-panel-draft" data-view="draft">复刻稿</button>' +
    '<button class="compare-option" type="button" role="tab" id="compare-tab-real" aria-selected="false" aria-controls="compare-panel-real" data-view="real">真实组件' + (libs.length ? ' · ' + libs.length : '') + '</button>' +
    '</div>';
  demo.parentNode.insertBefore(bar, demo);

  var draftWrap = document.createElement('div');
  draftWrap.className = 'compare-panel';
  draftWrap.id = 'compare-panel-draft';
  draftWrap.setAttribute('role', 'tabpanel');
  draftWrap.setAttribute('aria-labelledby', 'compare-tab-draft');
  demo.parentNode.insertBefore(draftWrap, demo);
  draftWrap.appendChild(demo);

  var panel = document.createElement('section');
  panel.className = 'real-panel';
  panel.id = 'compare-panel-real';
  panel.setAttribute('role', 'tabpanel');
  panel.setAttribute('aria-labelledby', 'compare-tab-real');
  panel.hidden = true;

  if (isNative) {
    panel.innerHTML =
      '<div class="real-native">' +
      '<p class="real-native-kicker">NATIVE CONTROLS</p>' +
      '<h2>本稿即真实实现</h2>' +
      '<p>' + escapeHtml(nativeNote || '本稿使用浏览器原生 date/time 控件；原生控件本身就是真实实现，不需要第三方库。') + '</p>' +
      '<div class="native-sample">' +
      '<label>日期<input type="date" aria-label="原生日期示例"></label>' +
      '<label>时间<input type="time" step="60" aria-label="原生时间示例"></label>' +
      '</div>' +
      '<p class="real-native-note">跨浏览器外观由浏览器决定；日期与时间的清除、键盘输入和秒级支持需要分别验收。</p>' +
      '</div>';
  } else {
    panel.innerHTML =
      '<div class="real-panel-head">' +
      '<div class="real-lib-tabs" role="group" aria-label="选择真实组件库">' + renderLibButtons() + '</div>' +
      '<span class="real-badge">REAL DEPENDENCY</span>' +
      '</div>' +
      '<div class="real-stage">' +
      '<div class="real-loading">正在加载真实组件…</div>' +
      '<iframe class="real-iframe" title="真实库组件对照" loading="eager" style="height:' + frameHeight + 'px"></iframe>' +
      '<div class="real-fallback" hidden></div>' +
      '</div>' +
      '<div class="real-panel-foot">' +
      '<span class="real-meta"></span>' +
      '<a class="real-code-link" href="../library-examples.md">看接入代码</a>' +
      '</div>' +
      '<p class="real-narrow-note">窄屏下真实库可能沿用桌面弹层；移动端形态以各库 Mobile 组件为准。</p>' +
      (missing ? '<p class="real-missing">' + escapeHtml(missing) + '</p>' : '');
  }

  draftWrap.parentNode.insertBefore(panel, draftWrap.nextSibling);

  var draftTab = bar.querySelector('[data-view="draft"]');
  var realTab = bar.querySelector('[data-view="real"]');
  var iframe = panel.querySelector('.real-iframe');
  var loading = panel.querySelector('.real-loading');
  var fallback = panel.querySelector('.real-fallback');
  var metaEl = panel.querySelector('.real-meta');

  function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function renderLibButtons() {
    if (!libs.length) return '';
    if (libs.length === 1) {
      return '<span class="real-lib is-active">' + escapeHtml(libLabel(libs[0])) + '</span>';
    }
    return libs.map(function (lib, index) {
      return '<button class="real-lib' + (index === 0 ? ' is-active' : '') + '" type="button" data-lib="' + escapeHtml(lib) + '" aria-pressed="' + (index === 0 ? 'true' : 'false') + '">' + escapeHtml(libLabel(lib)) + '</button>';
    }).join('');
  }

  function libLabel(lib) {
    return (LIB_META[lib] && LIB_META[lib].label) || lib;
  }

  function updateMeta() {
    if (!metaEl) return;
    var meta = LIB_META[activeLib];
    metaEl.textContent = meta
      ? meta.label + ' ' + meta.version + ' · 值类型 ' + meta.value + ' · ' + meta.note
      : '';
  }

  function normalizeBase(raw) {
    return raw.charAt(raw.length - 1) === '/' ? raw : raw + '/';
  }

  function embedUrl(lib) {
    var params = new URLSearchParams(window.location.search);
    var override = params.get('realDemoBase');
    var base = override
      ? normalizeBase(override)
      : new URL('real-demo/dist/', document.baseURI).href;
    var url = new URL('embed.html', base);
    url.searchParams.set('lib', lib);
    url.searchParams.set('scene', scene);
    url.searchParams.set('v', '1');
    return url.href;
  }

  function showFallback(message) {
    if (!fallback) return;
    if (loading) loading.hidden = true;
    if (iframe) iframe.hidden = true;
    fallback.hidden = false;
    fallback.innerHTML = '<strong>真实组件暂不可用</strong><p>' + message + '</p>';
  }

  function checkBuilt(url) {
    return fetch(url, { method: 'HEAD', cache: 'no-store' }).then(function (res) {
      return res.ok;
    }).catch(function () {
      return false;
    });
  }

  function startReadyTimer() {
    clearTimeout(readyTimer);
    readyTimer = setTimeout(function () {
      if (iframe && !iframe.hidden) {
        showFallback('组件加载超时。检查 <code>real-demo</code> 构建与服务控制台；开发时可用 <code>?realDemoBase=http://127.0.0.1:&lt;port&gt;/</code> 指向 Vite（端口见 <code>npm run dev</code> 输出）。');
      }
    }, 12000);
  }

  function loadLib(lib) {
    if (!iframe) return;
    activeLib = lib;
    updateMeta();
    loaded = false;
    if (loading) loading.hidden = false;
    if (fallback) fallback.hidden = true;
    iframe.hidden = false;

    var url = embedUrl(lib);
    var override = new URLSearchParams(window.location.search).get('realDemoBase');

    // 开发时显式指定了 Vite 地址：跨源 HEAD 可能被 CORS 拦，直接加载，失败由 ready 超时兜底
    if (override) {
      iframe.src = url;
      startReadyTimer();
      return;
    }

    checkBuilt(url).then(function (ok) {
      if (!ok) {
        showFallback('找不到 <code>' + escapeHtml(url) + '</code>。在 <code>references/prototypes/real-demo/</code> 运行 <code>npm install &amp;&amp; npm run build</code> 后刷新；开发时也可用 <code>?realDemoBase=http://127.0.0.1:&lt;port&gt;/</code>（端口见 <code>npm run dev</code> 输出）。');
        return;
      }
      iframe.src = url;
      startReadyTimer();
    });
  }

  function setView(view) {
    var real = view === 'real';
    draftWrap.hidden = real;
    panel.hidden = !real;
    draftTab.classList.toggle('is-active', !real);
    realTab.classList.toggle('is-active', real);
    draftTab.setAttribute('aria-selected', String(!real));
    realTab.setAttribute('aria-selected', String(real));
    if (real && !loaded) loadLib(activeLib);
  }

  draftTab.addEventListener('click', function () { setView('draft'); });
  realTab.addEventListener('click', function () { setView('real'); });

  bar.querySelectorAll('.compare-option').forEach(function (button) {
    button.addEventListener('keydown', function (event) {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      setView(button.getAttribute('data-view') === 'draft' ? 'real' : 'draft');
      (button.getAttribute('data-view') === 'draft' ? realTab : draftTab).focus();
    });
  });

  Array.prototype.forEach.call(panel.querySelectorAll('.real-lib[data-lib]'), function (button) {
    button.addEventListener('click', function () {
      if (button.classList.contains('is-active')) return;
      panel.querySelectorAll('.real-lib[data-lib]').forEach(function (item) {
        var active = item === button;
        item.classList.toggle('is-active', active);
        item.setAttribute('aria-pressed', String(active));
      });
      loadLib(button.getAttribute('data-lib'));
    });
  });

  window.addEventListener('message', function (event) {
    if (!iframe || event.source !== iframe.contentWindow) return;
    var data = event.data || {};
    if (data.lib && data.lib !== activeLib) return;
    if (data.scene && data.scene !== scene) return;
    if (data.type === 'dtp-real-demo-ready') {
      clearTimeout(readyTimer);
      if (loading) loading.hidden = true;
      iframe.hidden = false;
      loaded = true;
    }
    if (data.type === 'dtp-real-demo-size') {
      var height = Math.max(frameHeight, Math.min(900, parseInt(data.height, 10) || frameHeight));
      iframe.style.height = height + 'px';
    }
  });

  if (!isNative) {
    updateMeta();
    var params = new URLSearchParams(window.location.search);
    if (params.get('view') === 'real') setView('real');
  }
})();
