/* 九稿页内真实组件对照：同页切换「复刻稿 / React 真实组件 / Vue 真实组件」。
   React 真实组件由 real-demo 提供，Vue 3 真实组件由 real-demo-vue 提供，
   构建后分别从 real-demo/dist/embed.html、real-demo-vue/dist/embed.html 以 iframe 嵌入；
   开发时可在页面 URL 追加 ?realDemoBase=http://127.0.0.1:<port>/ 或 ?realDemoVueBase=http://127.0.0.1:<port>/
   指向对应 Vite 服务（端口见各自 npm run dev 输出）。 */
(function () {
  'use strict';

  var REACT_LIB_META = {
    antd: { label: 'Ant Design', version: '6.7.3', value: 'Dayjs', note: 'DatePicker showTime / RangePicker presets' },
    mui: { label: 'MUI X', version: '9.19.0', value: 'Dayjs', note: '需 LocalizationProvider；单值日期时间为 MIT' },
    mantine: { label: 'Mantine', version: '9.9.0', value: 'Date', note: '范围不带时区；预设用库内 presets' },
    daypicker: { label: 'shadcn/ui 组合', version: 'react-day-picker 10.0.2', value: 'Date / DateRange', note: '只有日期，时间需在 Popover 内自拼' },
    datepicker: { label: 'react-datepicker', version: '9.1.0', value: 'Date', note: '可访问性需接入前补测' },
    aria: { label: 'React Aria', version: '1.23.0', value: 'CalendarDate', note: '值是 @internationalized/date 对象' }
  };

  var VUE_LIB_META = {
    element: { label: 'Element Plus', version: '2.14.9', value: 'Date', note: 'type=datetime / datetimerange；无 quarter 视图' },
    naive: { label: 'Naive UI', version: '2.45.3', value: 'timestamp', note: '值是时间戳；quarter 直接支持' },
    antdv: { label: 'Ant Design Vue', version: '4.2.6', value: 'Dayjs', note: 'DatePicker showTime / RangePicker presets' },
    'vue-datepicker': { label: 'VueDatePicker', version: '14.1.0', value: 'Date', note: '输入默认只读；range + preset-dates' },
    vcalendar: { label: 'VCalendar', version: '3.1.2', value: 'Date', note: '只有日历内核；时段与时间列自拼' },
    vant: { label: 'Vant', version: '4.10.2', value: 'string[]', note: '移动端滚轮；桌面端通常切回日历弹层' }
  };

  var demo = document.querySelector('.stage > .demo[data-real-scene], .stage > .demo[data-real-native], .stage > .booking-card[data-real-scene], .stage > .booking-card[data-real-native]');
  if (!demo || document.querySelector('.compare-bar')) return;

  var scene = (demo.getAttribute('data-real-scene') || '').toLowerCase();
  var isNative = demo.getAttribute('data-real-native') === '1';
  var reactLibs = (demo.getAttribute('data-real-libs') || '').split(',').map(function (v) { return v.trim(); }).filter(Boolean);
  var vueLibs = (demo.getAttribute('data-vue-libs') || '').split(',').map(function (v) { return v.trim(); }).filter(Boolean);
  var missing = demo.getAttribute('data-real-missing') || '';
  var vueMissing = demo.getAttribute('data-vue-missing') || '';
  var nativeNote = demo.getAttribute('data-real-native-note') || '';
  var frameHeight = parseInt(demo.getAttribute('data-real-height') || '420', 10) || 420;

  var PANEL_CFGS = [
    {
      key: 'react', tabLabel: 'React 真实组件', meta: REACT_LIB_META, libs: reactLibs,
      missing: missing, codeHref: '../library-examples.md', badge: 'REACT · REAL DEPENDENCY',
      baseParam: 'realDemoBase', basePath: 'real-demo/dist/', dirHint: 'real-demo/', portHint: '8791',
      groupLabel: '选择 React 真实组件库'
    },
    {
      key: 'vue', tabLabel: 'Vue 真实组件', meta: VUE_LIB_META, libs: vueLibs,
      missing: vueMissing, codeHref: '../library-vue-examples.md', badge: 'VUE 3 · REAL DEPENDENCY',
      baseParam: 'realDemoVueBase', basePath: 'real-demo-vue/dist/', dirHint: 'real-demo-vue/', portHint: '8792', cacheBust: '3',
      groupLabel: '选择 Vue 真实组件库'
    }
  ].filter(function (cfg) { return isNative || cfg.libs.length > 0; });

  var bar = document.createElement('div');
  bar.className = 'compare-bar';
  bar.innerHTML =
    '<span class="compare-hint">同一页面 · 复刻稿 / React / Vue</span>' +
    '<div class="compare-switch" role="tablist" aria-label="对照视图">' +
    '<button class="compare-option is-active" type="button" role="tab" id="compare-tab-draft" aria-selected="true" aria-controls="compare-panel-draft" data-view="draft">复刻稿</button>' +
    PANEL_CFGS.map(function (cfg) {
      return '<button class="compare-option" type="button" role="tab" id="compare-tab-' + cfg.key + '" aria-selected="false" aria-controls="compare-panel-' + cfg.key + '" data-view="' + cfg.key + '">' + cfg.tabLabel + (cfg.libs.length ? ' · ' + cfg.libs.length : '') + '</button>';
    }).join('') +
    '</div>';
  demo.parentNode.insertBefore(bar, demo);

  var draftWrap = document.createElement('div');
  draftWrap.className = 'compare-panel';
  draftWrap.id = 'compare-panel-draft';
  draftWrap.setAttribute('role', 'tabpanel');
  draftWrap.setAttribute('aria-labelledby', 'compare-tab-draft');
  demo.parentNode.insertBefore(draftWrap, demo);
  draftWrap.appendChild(demo);

  function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function libLabel(cfg, lib) {
    return (cfg.meta[lib] && cfg.meta[lib].label) || lib;
  }

  function renderLibButtons(cfg) {
    if (!cfg.libs.length) return '';
    if (cfg.libs.length === 1) {
      return '<span class="real-lib is-active">' + escapeHtml(libLabel(cfg, cfg.libs[0])) + '</span>';
    }
    return cfg.libs.map(function (lib, index) {
      return '<button class="real-lib' + (index === 0 ? ' is-active' : '') + '" type="button" data-lib="' + escapeHtml(lib) + '" aria-pressed="' + (index === 0 ? 'true' : 'false') + '">' + escapeHtml(libLabel(cfg, lib)) + '</button>';
    }).join('');
  }

  /* 每个生态页签一份面板：React 与 Vue 各自持有 iframe、加载状态和当前库 */
  var panels = PANEL_CFGS.map(function (cfg) {
    var panel = document.createElement('section');
    panel.className = 'real-panel';
    panel.id = 'compare-panel-' + cfg.key;
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', 'compare-tab-' + cfg.key);
    panel.hidden = true;

    if (isNative) {
      var note = cfg.key === 'vue'
        ? 'Vue 项目里同样是原生 input，值用 v-model 手动同步；没有第三方库可对照，清除、校验和精度口径仍由外壳处理。'
        : (nativeNote || '本稿使用浏览器原生 date/time 控件；原生控件本身就是真实实现，不需要第三方库。');
      panel.innerHTML =
        '<div class="real-native">' +
        '<p class="real-native-kicker">NATIVE CONTROLS</p>' +
        '<h2>本稿即真实实现</h2>' +
        '<p>' + escapeHtml(note) + '</p>' +
        '<div class="native-sample">' +
        '<label>日期<input type="date" aria-label="原生日期示例"></label>' +
        '<label>时间<input type="time" step="60" aria-label="原生时间示例"></label>' +
        '</div>' +
        '<p class="real-native-note">跨浏览器外观由浏览器决定；日期与时间的清除、键盘输入和秒级支持需要分别验收。</p>' +
        '</div>';
    } else {
      panel.innerHTML =
        '<div class="real-panel-head">' +
        '<div class="real-lib-tabs" role="group" aria-label="' + escapeHtml(cfg.groupLabel) + '">' + renderLibButtons(cfg) + '</div>' +
        '<span class="real-badge">' + escapeHtml(cfg.badge) + '</span>' +
        '</div>' +
        '<div class="real-stage">' +
        '<div class="real-loading">正在加载真实组件…</div>' +
        '<iframe class="real-iframe" title="' + cfg.tabLabel + '对照" loading="eager" style="height:' + frameHeight + 'px"></iframe>' +
        '<div class="real-fallback" hidden></div>' +
        '</div>' +
        '<div class="real-panel-foot">' +
        '<span class="real-meta"></span>' +
        '<a class="real-code-link" href="' + cfg.codeHref + '">看接入代码</a>' +
        '</div>' +
        '<p class="real-narrow-note">窄屏下真实库可能沿用桌面弹层；移动端形态以各库 Mobile 组件为准。</p>' +
        (cfg.missing ? '<p class="real-missing">' + escapeHtml(cfg.missing) + '</p>' : '');
    }

    draftWrap.parentNode.insertBefore(panel, draftWrap.nextSibling);
    return {
      cfg: cfg,
      el: panel,
      iframe: panel.querySelector('.real-iframe'),
      loading: panel.querySelector('.real-loading'),
      fallback: panel.querySelector('.real-fallback'),
      metaEl: panel.querySelector('.real-meta'),
      activeLib: cfg.libs[0] || '',
      loaded: false,
      readyTimer: 0
    };
  });

  var tabs = Array.prototype.slice.call(bar.querySelectorAll('.compare-option'));

  function panelByKey(key) {
    for (var i = 0; i < panels.length; i++) {
      if (panels[i].cfg.key === key) return panels[i];
    }
    return null;
  }

  function updateMeta(P) {
    if (!P || !P.metaEl) return;
    var meta = P.cfg.meta[P.activeLib];
    P.metaEl.textContent = meta
      ? meta.label + ' ' + meta.version + ' · 值类型 ' + meta.value + ' · ' + meta.note
      : '';
  }

  function normalizeBase(raw) {
    return raw.charAt(raw.length - 1) === '/' ? raw : raw + '/';
  }

  function embedUrl(cfg, lib) {
    var params = new URLSearchParams(window.location.search);
    var override = params.get(cfg.baseParam);
    var base = override
      ? normalizeBase(override)
      : new URL(cfg.basePath, document.baseURI).href;
    var url = new URL('embed.html', base);
    url.searchParams.set('lib', lib);
    url.searchParams.set('scene', scene);
    url.searchParams.set('v', cfg.cacheBust || '1');
    return url.href;
  }

  function showFallback(P, message) {
    if (!P || !P.fallback) return;
    if (P.loading) P.loading.hidden = true;
    if (P.iframe) P.iframe.hidden = true;
    P.fallback.hidden = false;
    P.fallback.innerHTML = '<strong>真实组件暂不可用</strong><p>' + message + '</p>';
  }

  function checkBuilt(url) {
    return fetch(url, { method: 'HEAD', cache: 'no-store' }).then(function (res) {
      return res.ok;
    }).catch(function () {
      return false;
    });
  }

  function startReadyTimer(P) {
    clearTimeout(P.readyTimer);
    P.readyTimer = setTimeout(function () {
      if (P.iframe && !P.iframe.hidden) {
        showFallback(P, '组件加载超时。检查 <code>' + escapeHtml(P.cfg.dirHint) + '</code> 构建与服务控制台；开发时可用 <code>?' + escapeHtml(P.cfg.baseParam) + '=http://127.0.0.1:&lt;port&gt;/</code> 指向 Vite（端口见 <code>npm run dev</code> 输出）。');
      }
    }, 12000);
  }

  function loadPanel(P) {
    if (!P || !P.iframe) return;
    updateMeta(P);
    P.loaded = false;
    if (P.loading) P.loading.hidden = false;
    if (P.fallback) P.fallback.hidden = true;
    P.iframe.hidden = false;

    var url = embedUrl(P.cfg, P.activeLib);
    var override = new URLSearchParams(window.location.search).get(P.cfg.baseParam);

    // 开发时显式指定了 Vite 地址：跨源 HEAD 可能被 CORS 拦，直接加载，失败由 ready 超时兜底
    if (override) {
      P.iframe.src = url;
      startReadyTimer(P);
      return;
    }

    checkBuilt(url).then(function (ok) {
      if (!ok) {
        showFallback(P, '找不到 <code>' + escapeHtml(url) + '</code>。在 <code>references/prototypes/' + escapeHtml(P.cfg.dirHint) + '</code> 运行 <code>npm install &amp;&amp; npm run build</code> 后刷新；开发时也可用 <code>?' + escapeHtml(P.cfg.baseParam) + '=http://127.0.0.1:&lt;port&gt;/</code>（端口见 <code>npm run dev</code> 输出）。');
        return;
      }
      P.iframe.src = url;
      startReadyTimer(P);
    });
  }

  var currentView = 'draft';

  function setView(view) {
    currentView = view;
    draftWrap.hidden = view !== 'draft';
    panels.forEach(function (P) {
      var active = P.cfg.key === view;
      P.el.hidden = !active;
      if (active && !isNative && !P.loaded) loadPanel(P);
    });
    tabs.forEach(function (tab) {
      var active = tab.getAttribute('data-view') === view;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
    });
  }

  tabs.forEach(function (tab) {
    tab.addEventListener('click', function () { setView(tab.getAttribute('data-view')); });
    tab.addEventListener('keydown', function (event) {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
      event.preventDefault();
      var index = tabs.indexOf(tab);
      var next = tabs[(index + (event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1) + tabs.length) % tabs.length];
      setView(next.getAttribute('data-view'));
      next.focus();
    });
  });

  panels.forEach(function (P) {
    Array.prototype.forEach.call(P.el.querySelectorAll('.real-lib[data-lib]'), function (button) {
      button.addEventListener('click', function () {
        if (button.classList.contains('is-active')) return;
        P.el.querySelectorAll('.real-lib[data-lib]').forEach(function (item) {
          var active = item === button;
          item.classList.toggle('is-active', active);
          item.setAttribute('aria-pressed', String(active));
        });
        P.activeLib = button.getAttribute('data-lib');
        loadPanel(P);
      });
    });
  });

  window.addEventListener('message', function (event) {
    var owner = null;
    panels.forEach(function (P) {
      if (P.iframe && event.source === P.iframe.contentWindow) owner = P;
    });
    if (!owner) return;
    var data = event.data || {};
    if (data.lib && data.lib !== owner.activeLib) return;
    if (data.scene && data.scene !== scene) return;
    if (data.type === 'dtp-real-demo-ready') {
      clearTimeout(owner.readyTimer);
      if (owner.loading) owner.loading.hidden = true;
      owner.iframe.hidden = false;
      owner.loaded = true;
    }
    if (data.type === 'dtp-real-demo-size') {
      var height = Math.max(frameHeight, Math.min(1200, parseInt(data.height, 10) || frameHeight));
      owner.iframe.style.height = height + 'px';
    }
  });

  panels.forEach(updateMeta);
  var params = new URLSearchParams(window.location.search);
  var initialView = params.get('view');
  if (initialView === 'real' || initialView === 'react') setView('react');
  else if (initialView === 'vue' && panelByKey('vue')) setView('vue');
})();
