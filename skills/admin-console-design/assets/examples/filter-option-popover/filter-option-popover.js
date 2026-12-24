/*
 * FilterOptionPopover - componentized reference implementation of the
 * fixed-frame value filter popover (desktop anchored panel + mobile bottom sheet).
 *
 * Framework-neutral and dependency-free. Copy and adapt to the host framework;
 * keep field configuration, query semantics and export pipelines in the host.
 * See README.md in this directory for the component contract and styles.
 */
(function (global) {
  "use strict";

  const ICONS = {
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    chevronDown: '<path d="m6 9 6 6 6-6"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    filterX:
      '<path d="M3 4h18l-7 8v6l-4 2v-8Z"/><path d="m17 15 4 4"/><path d="m21 15-4 4"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
    fileDown:
      '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M12 18v-6"/><path d="m9 15 3 3 3-3"/>',
    arrowUp: '<path d="M12 19V5"/><path d="m5 12 7-7 7 7"/>',
    arrowDown: '<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>',
    arrowLeft: '<path d="M19 12H5"/><path d="m12 19-7-7 7-7"/>',
    sortAsc:
      '<path d="M11 5h10"/><path d="M11 9h7"/><path d="M11 13h4"/><path d="M5 19V5"/><path d="m2 8 3-3 3 3"/>',
    sortDesc:
      '<path d="M11 5h4"/><path d="M11 9h7"/><path d="M11 13h10"/><path d="M5 5v14"/><path d="m2 16 3 3 3-3"/>',
    listCount:
      '<path d="M8 6h13"/><path d="M8 12h13"/><path d="M8 18h13"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/>',
  };

  function icon(name, size = 16, className = "") {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="${className}">${ICONS[name] ?? ""}</svg>`;
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  }

  function fmt(value) {
    return Number(value).toLocaleString("zh-CN");
  }

  function normalizeSelection(fields, source) {
    const result = {};
    for (const field of fields) {
      const raw = source?.[field.id];
      if (raw instanceof Set) result[field.id] = new Set(raw);
      else if (Array.isArray(raw)) result[field.id] = new Set(raw);
      else result[field.id] = new Set();
    }
    return result;
  }

  function cloneSelection(selection) {
    return Object.fromEntries(
      Object.entries(selection).map(([key, value]) => [key, new Set(value)]),
    );
  }

  const SWIPE_ACTION_WIDTH = 84;

  function createFilterOptionPopover(config) {
    let fields = Array.isArray(config.fields) ? config.fields : [];
    let fieldMap = new Map(fields.map((field) => [field.id, field]));
    const labels = Object.assign(
      {
        title: "筛选",
        dialogLabel: (field) => `筛选${field.label}`,
        searchPlaceholder: "搜索选项",
        selectAll: "全选",
        invert: "反选",
        duplicates: "重复项",
        uniques: "唯一项",
        only: "仅看此项",
        clear: "清除筛选",
        exportButton: "导出",
        done: "完成",
        cancel: "取消",
        confirm: "确认",
        loading: "正在加载出现次数…",
        error: "出现次数加载失败，仍可勾选值",
        retry: "重试",
        emptyField: "当前范围内没有可选值",
        noMatch: "没有匹配的选项",
        swipeHint: "向左滑动条目显示「仅看此项」",
        helpTitle: "行内操作说明",
        helpDesktop:
          "桌面端：悬停或 Tab 聚焦某行时显示「仅看此项」，并带动画将计数向左推开；点击后只保留该值。",
        helpMobile:
          "手机端：在底部抽屉中操作，向左滑动某行显示「仅看此项」；选项过长会以省略号截断，悬停可查看完整名称。",
        exportHeading: "选项",
        exportCountsMenuTitle: "导出计数",
        exportCountsDesc: "下载当前字段各值出现次数",
        exportCountsButtonTitle: "导出当前字段各值出现次数（CSV）",
        exportResultsMenuTitle: "导出筛选结果",
        exportResultsDesc: "打开导出弹窗 · XLSX / CSV",
        exportResultsButtonTitle: (count) => `导出当前筛选结果（${fmt(count)} 条）`,
        closeDrawer: "关闭筛选抽屉",
        close: "关闭筛选",
        clearNoSelection: "没有可清除的筛选条件",
        clearFieldTitle: "清除当前字段筛选条件（保持面板打开）",
        clearAllTitle: "清除所有字段筛选条件（保持面板打开）",
        exportEmptyTitle: "当前筛选结果没有可导出的内容",
        rowActionLabel: (field, option) => `仅筛选此项：${field.label} · ${option.label}`,
        rowActionTitle: (field, option) =>
          `仅筛选“${option.label}”，清除${field.label}的其他已选值`,
      },
      config.labels || {},
    );
    const capabilities = Object.assign(
      {
        tableSort: true,
        optionSort: true,
        bulkInvert: true,
        duplicatesAndUniques: true,
        help: true,
        exportMenu: Boolean(config.onExportCounts || config.onExportResults),
        resize: true,
      },
      config.capabilities || {},
    );
    const widthConfig = Object.assign(
      { default: 320, min: 280, max: 720, storageKey: null },
      config.width || {},
    );
    const clearScope = config.clearScope || "auto";
    const breakpoint = Number(config.breakpoint ?? 820);

    const mount = config.mount || document.body;
    const layer = document.createElement("div");
    layer.className = "fop-layer";
    mount.appendChild(layer);

    const narrowMedia = window.matchMedia(`(max-width: ${breakpoint}px)`);
    const state = {
      open: Boolean(config.openFieldId || config.open),
      activeField: config.openFieldId || fields[0]?.id || null,
      mode: config.mode === "draft" ? "draft" : "instant",
      uiState: config.uiState || "ready",
      queries: {},
      optionSort: {},
      applied: normalizeSelection(fields, config.selection || config.applied),
      draft: null,
      width: loadWidth(),
      narrow: narrowMedia.matches,
      exportOpen: false,
      helpOpen: false,
      swipedRow: null,
      sort: config.initialSort ? { ...config.initialSort } : null,
    };
    state.draft = cloneSelection(state.applied);
    for (const field of fields) {
      state.queries[field.id] = "";
      state.optionSort[field.id] = { field: "name", dir: "asc" };
    }

    let animateNext = state.open;
    let resetScrollOnNextDynamic = false;
    let swipeDrag = null;
    let resizeDrag = null;
    let suppressSwipeClick = false;
    const abort = new AbortController();
    const signal = abort.signal;

    function clampWidth(value) {
      const n = Number(value);
      const fallback = Number(widthConfig.default) || 320;
      const next = Number.isFinite(n) ? n : fallback;
      return Math.min(widthConfig.max, Math.max(widthConfig.min, Math.round(next)));
    }

    function loadWidth() {
      if (!widthConfig.storageKey) return clampWidth(widthConfig.default);
      try {
        const raw = window.localStorage.getItem(widthConfig.storageKey);
        return raw ? clampWidth(Number(raw)) : clampWidth(widthConfig.default);
      } catch {
        return clampWidth(widthConfig.default);
      }
    }

    function saveWidth(value) {
      if (!widthConfig.storageKey) return;
      try {
        window.localStorage.setItem(widthConfig.storageKey, String(clampWidth(value)));
      } catch {
        // Storage can be disabled; keep the in-memory width for this session.
      }
    }

    function currentField() {
      return fieldMap.get(state.activeField) || fields[0] || null;
    }

    function activeSet(fieldId) {
      return state.mode === "draft" ? state.draft[fieldId] : state.applied[fieldId];
    }

    function exportSelection(source = state.applied) {
      return Object.fromEntries(
        fields.map((field) => [field.id, [...(source[field.id] || [])]]),
      );
    }

    function resultCount() {
      return typeof config.getResultCount === "function"
        ? config.getResultCount(exportSelection())
        : 0;
    }

    function optionsFor(fieldId) {
      if (state.uiState === "empty") return [];
      const field = fieldMap.get(fieldId);
      return Array.isArray(field?.options) ? field.options : [];
    }

    function visibleOptions(fieldId, currentQuery = state.queries[fieldId] || "") {
      const needle = currentQuery.trim().toLowerCase();
      const options = optionsFor(fieldId);
      if (!needle) return options;
      return options.filter(
        (option) =>
          String(option.label).toLowerCase().includes(needle) ||
          String(option.id).toLowerCase().includes(needle),
      );
    }

    function sortedOptions(fieldId, options) {
      const mode = state.optionSort[fieldId] || { field: "name", dir: "asc" };
      const list = [...options];
      list.sort((left, right) => {
        if (mode.field === "count") {
          const diff = (left.count ?? 0) - (right.count ?? 0);
          if (diff !== 0) return mode.dir === "asc" ? diff : -diff;
          return String(left.label).localeCompare(String(right.label), "zh-CN");
        }
        const diff = String(left.label).localeCompare(String(right.label), "zh-CN");
        return mode.dir === "asc" ? diff : -diff;
      });
      return list;
    }

    function computeVisibleIds() {
      const field = currentField();
      if (!field) return [];
      return sortedOptions(field.id, visibleOptions(field.id)).map((option) => option.id);
    }

    function clearScopeIsAll() {
      if (clearScope === "all-fields") return true;
      if (clearScope === "active-field") return false;
      return state.narrow;
    }

    function clearDisabled() {
      const field = currentField();
      if (!field) return true;
      if (clearScopeIsAll()) {
        return fields.every((item) => activeSet(item.id).size === 0);
      }
      return activeSet(field.id).size === 0;
    }

    function captureFocusKey() {
      const active = document.activeElement;
      if (!active || !layer.contains(active)) return null;
      return active.dataset?.fopFocus || null;
    }

    function restoreFocusKey(key) {
      if (!key) return;
      const selector = `[data-fop-focus="${window.CSS?.escape ? CSS.escape(key) : key}"]`;
      const element = layer.querySelector(selector);
      if (!element || element.disabled) return;
      element.focus({ preventScroll: true });
      if (element instanceof HTMLInputElement && element.type === "search") {
        element.setSelectionRange(element.value.length, element.value.length);
      }
    }

    function getTriggerElement(fieldId) {
      if (typeof config.getTrigger === "function") {
        const configured = config.getTrigger(fieldId);
        if (configured instanceof Element) return configured;
      }
      return document.querySelector(
        `[data-fop-trigger="${window.CSS?.escape ? CSS.escape(fieldId || "") : fieldId}"]`,
      );
    }

    function isConfiguredTrigger(node) {
      if (!(node instanceof Element)) return false;
      for (const field of fields) {
        const trigger = getTriggerElement(field.id);
        if (trigger && (trigger === node || trigger.contains(node))) return true;
      }
      return false;
    }

    function restoreTriggerFocus() {
      const trigger = getTriggerElement(state.activeField);
      if (trigger instanceof HTMLElement) trigger.focus({ preventScroll: true });
    }

    function emitSelectionChange(fieldId, options = {}) {
      if (typeof config.onSelectionChange !== "function") return;
      const isDraft = !options.forceApplied && state.mode === "draft";
      config.onSelectionChange(
        isDraft ? exportSelection(state.draft) : exportSelection(state.applied),
        { fieldId, draft: isDraft },
      );
    }

    function commitSelection(fieldId, nextSet) {
      state.swipedRow = null;
      if (state.mode === "draft") {
        state.draft[fieldId] = new Set(nextSet);
      } else {
        state.applied[fieldId] = new Set(nextSet);
        state.draft[fieldId] = new Set(nextSet);
      }
      emitSelectionChange(fieldId);
      renderPopover();
    }

    function renderSortBar() {
      const field = currentField();
      if (!field || !capabilities.tableSort || !field.sortable) return "";
      const activeAsc = state.sort?.fieldId === field.id && state.sort.order === "asc";
      const activeDesc = state.sort?.fieldId === field.id && state.sort.order === "desc";
      return `<div class="fop-sort-bar" role="group" aria-label="按${escapeHtml(field.label)}排序">
        <button class="fop-sort-btn ${activeAsc ? "is-active" : ""}" type="button" data-fop-action="table-sort-order" data-order="asc" data-fop-focus="sort-asc" aria-pressed="${activeAsc}">
          ${icon("sortAsc", 14)}升序
        </button>
        <button class="fop-sort-btn ${activeDesc ? "is-active" : ""}" type="button" data-fop-action="table-sort-order" data-order="desc" data-fop-focus="sort-desc" aria-pressed="${activeDesc}">
          ${icon("sortDesc", 14)}降序
        </button>
      </div>`;
    }

    function renderTabs() {
      if (!state.narrow || fields.length <= 1) return "";
      return `<div class="fop-tabs" role="tablist" aria-label="筛选字段">
        ${fields
          .map((field) => {
            const selected = activeSet(field.id).size;
            const active = state.activeField === field.id;
            return `<button class="fop-tab" type="button" role="tab" id="fop-tab-${escapeHtml(field.id)}" aria-selected="${active}" aria-controls="fop-dynamic" tabindex="${active ? 0 : -1}" data-fop-action="switch-tab" data-col="${escapeHtml(field.id)}" data-fop-focus="tab-${escapeHtml(field.id)}">
              ${escapeHtml(field.shortLabel || field.label)}${selected > 0 ? `<span class="fop-tab-count">${selected}</span>` : ""}
            </button>`;
          })
          .join("")}
      </div>`;
    }

    function renderSearchBox() {
      const field = currentField();
      if (!field) return "";
      const query = state.queries[field.id] || "";
      const mode = state.optionSort[field.id] || { field: "name", dir: "asc" };
      const nameActive = mode.field === "name";
      const countActive = mode.field === "count";
      const nameArrow = nameActive && mode.dir === "desc" ? "arrowDown" : "arrowUp";
      const countArrow = countActive && mode.dir === "asc" ? "arrowUp" : "arrowDown";
      return `<div class="fop-search-box">
        <span class="fop-search-icon">${icon("search", 14)}</span>
        <input
          class="fop-search-input"
          type="search"
          placeholder="${escapeHtml(labels.searchPlaceholder)}"
          autocomplete="off"
          aria-label="搜索${escapeHtml(field.label)}选项"
          data-fop-action="search"
          data-fop-focus="search"
          value="${escapeHtml(query)}"
        />
        <button class="fop-search-clear" type="button" data-fop-action="search-clear" data-fop-focus="search-clear" aria-label="清除选项搜索" ${query ? "" : "hidden"}>${icon("x", 12)}</button>
        ${
          capabilities.optionSort
            ? `<div class="fop-option-sort" role="group" aria-label="选项排序">
                <button class="fop-option-sort-btn ${nameActive ? "is-active" : ""}" type="button" data-fop-action="option-sort" data-field="name" data-fop-focus="sort-opt-name" aria-pressed="${nameActive}" title="按名称排序${nameActive && mode.dir === "desc" ? "（当前降序，再次点击反转为升序）" : nameActive ? "（当前升序，再次点击反转为降序）" : ""}">
                  名称${icon(nameArrow, 10)}
                </button>
                <button class="fop-option-sort-btn ${countActive ? "is-active" : ""}" type="button" data-fop-action="option-sort" data-field="count" data-fop-focus="sort-opt-count" aria-pressed="${countActive}" title="按出现次数排序${countActive && mode.dir === "asc" ? "（当前升序，再次点击反转为降序）" : countActive ? "（当前降序，再次点击反转为升序）" : ""}">
                  计数${icon(countArrow, 10)}
                </button>
              </div>`
            : ""
        }
      </div>`;
    }

    function renderDynamic() {
      const container = layer.querySelector("#fop-dynamic");
      const field = currentField();
      if (!container || !field) return;
      const loading = state.uiState === "loading";
      const error = state.uiState === "error";
      const query = state.queries[field.id] || "";
      const needle = query.trim().toLowerCase();
      const options = optionsFor(field.id);
      const filtered = visibleOptions(field.id, query);
      const visible = sortedOptions(field.id, filtered);
      const visibleIds = visible.map((option) => option.id);
      const selected = activeSet(field.id);
      const selectedVisibleCount = visibleIds.reduce(
        (count, id) => (selected.has(id) ? count + 1 : count),
        0,
      );
      const allSelected = visibleIds.length > 0 && selectedVisibleCount === visibleIds.length;
      const someSelected = selectedVisibleCount > 0 && !allSelected;
      const emptyMessage =
        options.length === 0
          ? labels.emptyField
          : needle && filtered.length === 0
            ? labels.noMatch
            : null;
      const duplicatesCount = visible.filter((option) => (option.count ?? 0) > 1).length;
      const uniquesCount = visible.filter((option) => (option.count ?? 0) === 1).length;
      const countsKnown = !loading && !error;

      let html = `<div class="fop-bulk-row" role="group" aria-label="批量选择">
        <label class="fop-bulk-all ${loading || visibleIds.length === 0 ? "is-disabled" : ""}" title="${loading ? "正在加载选项" : `全选当前显示的 ${visible.length} 项`}">
          <input type="checkbox" data-fop-action="select-all" data-fop-focus="check-all" ${allSelected ? "checked" : ""} ${loading || visibleIds.length === 0 ? "disabled" : ""} aria-label="全选当前显示的 ${visible.length} 项" />
          <span>${escapeHtml(labels.selectAll)}(${loading ? "…" : visible.length})</span>
        </label>
        ${
          capabilities.bulkInvert
            ? `<span class="fop-bulk-sep"></span>
               <button class="fop-bulk-link" type="button" data-fop-action="invert" data-fop-focus="invert" ${
                 loading || visibleIds.length === 0 ? "disabled" : ""
               } title="${loading ? "正在加载选项" : `反选当前显示的 ${visible.length} 项`}">${escapeHtml(labels.invert)}</button>`
            : ""
        }
        ${
          capabilities.duplicatesAndUniques
            ? `<span class="fop-bulk-sep"></span>
               <button class="fop-bulk-link" type="button" data-fop-action="duplicates" data-fop-focus="duplicates" ${
                 !countsKnown || duplicatesCount === 0 ? "disabled" : ""
               } title="${
                 !countsKnown
                   ? "计数不可用"
                   : duplicatesCount === 0
                     ? "当前没有出现次数大于 1 的选项"
                     : `选择当前可见项中出现次数大于 1 的 ${duplicatesCount} 项`
               }">${escapeHtml(labels.duplicates)}</button>
               <span class="fop-bulk-sep"></span>
               <button class="fop-bulk-link" type="button" data-fop-action="uniques" data-fop-focus="uniques" ${
                 !countsKnown || uniquesCount === 0 ? "disabled" : ""
               } title="${
                 !countsKnown
                   ? "计数不可用"
                   : uniquesCount === 0
                     ? "当前没有只出现 1 次的选项"
                     : `选择当前可见项中只出现 1 次的 ${uniquesCount} 项`
               }">${escapeHtml(labels.uniques)}</button>`
            : ""
        }
        ${
          capabilities.help
            ? `<button class="fop-info-btn ${state.helpOpen ? "is-active" : ""}" type="button" data-fop-action="toggle-help" data-fop-focus="help" aria-label="行内操作说明" aria-expanded="${state.helpOpen}" title="行内操作说明">${icon("info", 14)}</button>`
            : ""
        }
      </div>`;

      if (state.narrow) {
        html += `<div class="fop-swipe-hint" aria-hidden="true">${icon("arrowLeft", 12)} ${escapeHtml(labels.swipeHint)}</div>`;
      }

      if (state.helpOpen) {
        html += `<div class="fop-help-pop" role="dialog" aria-label="${escapeHtml(labels.helpTitle)}">
          <strong>${escapeHtml(labels.helpTitle)}</strong>
          <button class="fop-help-close" type="button" data-fop-action="close-help" data-fop-focus="help-close" aria-label="关闭操作说明">${icon("x", 12)}</button>
          <p>${escapeHtml(labels.helpDesktop)}</p>
          <p>${escapeHtml(labels.helpMobile)}</p>
        </div>`;
      }

      if (error) {
        html += `<div class="fop-error" role="alert">
          <span>${escapeHtml(labels.error)}</span>
          <button class="fop-btn fop-btn-secondary" type="button" data-fop-action="retry" data-fop-focus="retry">${escapeHtml(labels.retry)}</button>
        </div>`;
      }

      let listHtml = "";
      if (loading) {
        listHtml = `<div class="fop-state" role="status"><span class="fop-spinner" aria-hidden="true"></span>${escapeHtml(labels.loading)}</div>`;
      } else if (emptyMessage && !error) {
        listHtml = `<div class="fop-state">${escapeHtml(emptyMessage)}</div>`;
      } else if (visible.length === 0) {
        listHtml = `<div class="fop-state">${escapeHtml(emptyMessage || labels.noMatch)}</div>`;
      } else {
        listHtml = `<div class="fop-option-list">
          ${visible
            .map((option) => {
              const checked = selected.has(option.id);
              const swiped = state.narrow && state.swipedRow === option.id;
              const actionLabel = escapeHtml(labels.rowActionLabel(field, option));
              const actionTitle = escapeHtml(labels.rowActionTitle(field, option));
              return `<div class="fop-option-row ${swiped ? "is-swiped" : ""}" data-row-id="${escapeHtml(option.id)}">
                <div class="fop-option-content">
                  <label class="fop-option-main" title="${escapeHtml(option.label)}">
                    <input type="checkbox" data-fop-action="toggle-option" data-id="${escapeHtml(option.id)}" data-fop-focus="opt-${escapeHtml(option.id)}" ${checked ? "checked" : ""} aria-label="${escapeHtml(option.label)}" />
                    <span class="fop-option-label">${escapeHtml(option.label)}</span>
                  </label>
                  <span class="fop-option-count">${error || typeof option.count !== "number" ? "" : fmt(option.count)}</span>
                  <button class="fop-option-only" type="button" data-fop-action="only-option" data-id="${escapeHtml(option.id)}" data-fop-focus="only-${escapeHtml(option.id)}" aria-label="${actionLabel}" title="${actionTitle}">${escapeHtml(labels.only)}</button>
                </div>
                <div class="fop-option-swipe-clip">
                  <button class="fop-option-swipe-action" type="button" data-fop-action="only-option" data-id="${escapeHtml(option.id)}" data-fop-focus="swipe-only-${escapeHtml(option.id)}" tabindex="${swiped ? 0 : -1}" aria-label="${actionLabel}"><span class="fop-option-swipe-label">${escapeHtml(labels.only)}</span></button>
                </div>
              </div>`;
            })
            .join("")}
        </div>`;
      }
      html += `<div class="fop-list" id="fop-list" data-fop-focus="filter-list">${listHtml}</div>`;
      container.innerHTML = html;

      const selectAll = container.querySelector('input[data-fop-action="select-all"]');
      if (selectAll) selectAll.indeterminate = someSelected;

      const list = container.querySelector("#fop-list");
      if (list) {
        if (resetScrollOnNextDynamic) {
          list.scrollTop = 0;
          resetScrollOnNextDynamic = false;
        } else if (renderDynamic.lastScroll !== undefined) {
          list.scrollTop = renderDynamic.lastScroll;
        }
        list.addEventListener("scroll", () => {
          renderDynamic.lastScroll = list.scrollTop;
        });
      }
    }

    function renderExportMenu() {
      const field = currentField();
      if (!field || !capabilities.exportMenu) return "";
      const count = resultCount();
      const items = [];
      if (typeof config.onExportCounts === "function") {
        items.push(`<button class="fop-export-item" role="menuitem" type="button" data-fop-action="export-counts" data-fop-focus="menu-counts">
          <span class="fop-export-icon">${icon("listCount", 15)}</span>
          <span class="fop-export-text">
            <strong>${escapeHtml(labels.exportCountsMenuTitle)}</strong>
            <small>${escapeHtml(labels.exportCountsDesc)}</small>
          </span>
          <span class="fop-export-badge">CSV</span>
        </button>`);
      }
      if (typeof config.onExportResults === "function") {
        items.push(`<button class="fop-export-item" role="menuitem" type="button" data-fop-action="export-results" data-fop-focus="menu-results">
          <span class="fop-export-icon">${icon("fileDown", 15)}</span>
          <span class="fop-export-text">
            <strong>${escapeHtml(labels.exportResultsMenuTitle)}</strong>
            <small>${escapeHtml(labels.exportResultsDesc)}</small>
          </span>
          <span class="fop-export-badge">${fmt(count)}</span>
        </button>`);
      }
      if (items.length === 0) return "";
      return `<div class="fop-export-menu" role="menu" aria-label="导出选项">
        <div class="fop-export-heading">${escapeHtml(labels.exportHeading)}</div>
        ${items.join("")}
      </div>`;
    }

    function renderFooter() {
      const field = currentField();
      if (!field) return "";
      const count = resultCount();
      const clearOff = clearDisabled();
      const exportOff = count <= 0 || !capabilities.exportMenu;
      const draft = state.mode === "draft";
      const hasExport = capabilities.exportMenu;
      const clearTitle = clearOff
        ? labels.clearNoSelection
        : clearScopeIsAll()
          ? labels.clearAllTitle
          : labels.clearFieldTitle;
      const exportTitle = exportOff
        ? labels.exportEmptyTitle
        : typeof labels.exportResultsButtonTitle === "function"
          ? labels.exportResultsButtonTitle(count)
          : labels.exportResultsButtonTitle;
      return `<div class="fop-footer">
        <div class="fop-footer-left">
          <button class="fop-btn fop-btn-ghost fop-clear-btn" type="button" data-fop-action="clear" data-fop-focus="clear" ${clearOff ? "disabled" : ""} title="${escapeHtml(clearTitle)}">
            ${icon("filterX", 13)}${escapeHtml(labels.clear)}
          </button>
          ${
            hasExport
              ? `<button class="fop-btn fop-btn-secondary fop-export-btn" type="button" data-fop-action="export-toggle" data-fop-focus="export-toggle" aria-haspopup="menu" aria-expanded="${state.exportOpen}" ${exportOff ? "disabled" : ""} title="${escapeHtml(exportTitle)}">
                  ${icon("fileDown", 13)}${escapeHtml(labels.exportButton)} ${fmt(count)}${icon("chevronDown", 11, "fop-chevron")}
                </button>`
              : ""
          }
        </div>
        <div class="fop-footer-right">
          ${
            draft
              ? `<button class="fop-btn fop-btn-ghost fop-cancel-btn" type="button" data-fop-action="cancel" data-fop-focus="cancel">${escapeHtml(labels.cancel)}</button>
                 <button class="fop-btn fop-btn-primary fop-confirm-btn" type="button" data-fop-action="confirm" data-fop-focus="confirm">${icon("check", 13)}${escapeHtml(labels.confirm)}</button>`
              : `<button class="fop-btn fop-btn-primary fop-done-btn" type="button" data-fop-action="done" data-fop-focus="done">${icon("check", 13)}${escapeHtml(labels.done)}</button>`
          }
        </div>
        ${state.exportOpen && !exportOff ? renderExportMenu() : ""}
      </div>`;
    }

    function renderPopover() {
      const focusKey = captureFocusKey();
      const field = currentField();
      if (!field) {
        layer.innerHTML = "";
        return;
      }
      if (!state.open) {
        layer.innerHTML = "";
        return;
      }
      const animate = animateNext ? "animate-in" : "";
      animateNext = false;
      if (state.narrow) {
        const opening = Boolean(animate);
        layer.innerHTML = `<button class="fop-backdrop ${animate}" type="button" data-fop-action="drawer-close" tabindex="-1" aria-label="${escapeHtml(labels.closeDrawer)}"></button>
          <div class="fop-panel is-narrow ${animate}" id="fop-panel" role="dialog" aria-modal="true" aria-label="${escapeHtml(labels.title)}" data-placement="drawer" tabindex="-1">
            <div class="fop-handle-wrap"><span class="fop-handle" aria-hidden="true"></span></div>
            <div class="fop-drawer-header">
              <h2>${escapeHtml(labels.title)}</h2>
              <button class="fop-drawer-close" type="button" data-fop-action="close" data-fop-focus="drawer-close" aria-label="${escapeHtml(labels.close)}">${icon("x", 17)}</button>
            </div>
            ${renderTabs()}
            <div class="fop-main">
              ${renderSortBar()}
              ${renderSearchBox()}
              <div class="fop-dynamic" id="fop-dynamic" role="tabpanel" aria-labelledby="fop-tab-${escapeHtml(field.id)}"></div>
            </div>
            ${renderFooter()}
          </div>`;
        renderDynamic();
        if (focusKey) restoreFocusKey(focusKey);
        else if (opening) layer.querySelector("#fop-panel")?.focus({ preventScroll: true });
        return;
      }
      const arrowX = Math.min(state.width - 24, 28);
      const dialogLabel =
        typeof labels.dialogLabel === "function"
          ? labels.dialogLabel(field)
          : `${labels.title}${field.label}`;
      layer.innerHTML = `<div class="fop-panel ${animate}" id="fop-panel" role="dialog" aria-modal="false" aria-label="${escapeHtml(dialogLabel)}" style="width: ${state.width}px; --fop-arrow-x: ${arrowX}px" data-placement="below" tabindex="-1">
        <span class="fop-arrow" aria-hidden="true"></span>
        <div class="fop-main">
          ${renderSortBar()}
          ${renderSearchBox()}
          <div class="fop-dynamic" id="fop-dynamic"></div>
        </div>
        ${renderFooter()}
        ${
          capabilities.resize
            ? `<button class="fop-resize-handle" type="button" role="separator" aria-orientation="vertical" aria-label="调整筛选面板宽度" aria-valuemin="${widthConfig.min}" aria-valuemax="${widthConfig.max}" aria-valuenow="${state.width}" title="拖动调整宽度；←/→ 调整 8px，Shift 20px；Enter 或双击恢复默认 ${widthConfig.default}px" data-fop-action="resize-handle" data-fop-focus="resize-handle"></button>`
            : ""
        }
      </div>`;
      renderDynamic();
      positionPanel();
      if (focusKey) restoreFocusKey(focusKey);
      else layer.querySelector("#fop-panel")?.focus({ preventScroll: true });
    }

    function panelElement() {
      return layer.querySelector("#fop-panel");
    }

    function positionPanel() {
      if (state.narrow || !state.open) return;
      const panel = panelElement();
      if (!panel) return;
      const anchor = getTriggerElement(state.activeField);
      if (!(anchor instanceof Element)) return;
      const rect = anchor.getBoundingClientRect();
      const panelWidth = panel.offsetWidth;
      const panelHeight = panel.offsetHeight;
      const margin = 12;
      const gap = 10;
      const anchorCenterX = rect.left + rect.width / 2;
      const left = Math.min(
        Math.max(anchorCenterX - Math.min(120, panelWidth * 0.4), margin),
        Math.max(margin, window.innerWidth - panelWidth - margin),
      );
      const below = rect.bottom + gap;
      const above = rect.top - gap - panelHeight;
      let top = below;
      let placement = "below";
      if (below + panelHeight > window.innerHeight - margin && above >= margin) {
        top = above;
        placement = "above";
      } else if (below + panelHeight > window.innerHeight - margin) {
        top = Math.max(margin, window.innerHeight - margin - panelHeight);
      }
      panel.style.left = `${Math.round(left)}px`;
      panel.style.top = `${Math.round(top)}px`;
      panel.dataset.placement = placement;
      const arrowCenter = Math.min(Math.max(anchorCenterX - left, 18), panelWidth - 18);
      panel.style.setProperty("--fop-arrow-x", `${Math.round(arrowCenter)}px`);
    }

    function resetTransientState() {
      state.exportOpen = false;
      state.helpOpen = false;
      state.swipedRow = null;
    }

    function finishClose(reason, restoreFocus) {
      state.open = false;
      resetTransientState();
      renderPopover();
      if (typeof config.onClose === "function") config.onClose(reason);
      if (restoreFocus) restoreTriggerFocus();
    }

    function cancelDraftAndClose(reason, restoreFocus) {
      const hadDraft = state.mode === "draft";
      if (hadDraft) state.draft = cloneSelection(state.applied);
      finishClose(reason, restoreFocus);
      if (hadDraft && typeof config.onCancel === "function") config.onCancel();
    }

    function apiOpen(fieldId) {
      if (!fieldId && !state.activeField) state.activeField = fields[0]?.id || null;
      if (fieldId && fieldMap.has(fieldId)) state.activeField = fieldId;
      state.open = true;
      resetTransientState();
      animateNext = true;
      resetScrollOnNextDynamic = true;
      renderPopover();
      if (typeof config.onOpen === "function") config.onOpen(state.activeField);
    }

    function apiClose(reason = "api") {
      if (state.mode === "draft") cancelDraftAndClose(reason, false);
      else finishClose(reason, false);
    }

    function apiSetMode(mode) {
      const next = mode === "draft" ? "draft" : "instant";
      if (state.mode === next) return;
      state.mode = next;
      state.draft = cloneSelection(state.applied);
      resetTransientState();
      renderPopover();
    }

    function apiSetUiState(next) {
      state.uiState = next;
      state.swipedRow = null;
      renderPopover();
    }

    function apiSetSelection(selection) {
      state.applied = normalizeSelection(fields, selection);
      state.draft = cloneSelection(state.applied);
      state.swipedRow = null;
      renderPopover();
    }

    function apiSetFields(nextFields) {
      fields = Array.isArray(nextFields) ? nextFields : [];
      fieldMap = new Map(fields.map((field) => [field.id, field]));
      for (const field of fields) {
        if (typeof state.queries[field.id] !== "string") state.queries[field.id] = "";
        if (!state.optionSort[field.id]) {
          state.optionSort[field.id] = { field: "name", dir: "asc" };
        }
      }
      state.applied = normalizeSelection(fields, state.applied);
      state.draft = normalizeSelection(fields, state.draft);
      if (!fieldMap.has(state.activeField)) state.activeField = fields[0]?.id || null;
      state.swipedRow = null;
      renderPopover();
    }

    function apiSetSort(nextSort) {
      state.sort = nextSort ? { ...nextSort } : null;
      renderPopover();
    }

    function closeSwipeRowInstant(row) {
      row.classList.remove("is-swiped", "is-swiping", "is-snap-close");
      row.style.setProperty("--fop-swipe-offset", "0px");
      const action = row.querySelector(".fop-option-swipe-action");
      if (action) {
        action.tabIndex = -1;
        const label = action.querySelector(".fop-option-swipe-label");
        if (label) label.style.opacity = "";
      }
      // The blue action lives only inside the reveal clip; hide it immediately while another row opens.
      row.classList.add("is-snap-close");
      window.setTimeout(() => row.classList.remove("is-snap-close"), 170);
    }

    // ---------------------------------------------------------------- events

    layer.addEventListener(
      "click",
      (event) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const button = target.closest("[data-fop-action]");
        if (!button) return;
        const action = button.dataset.fopAction;
        const field = currentField();
        if (!field) return;

        if (action === "drawer-close" || action === "close") {
          if (state.mode === "draft") cancelDraftAndClose(action, true);
          else finishClose(action, true);
          return;
        }
        if (action === "resize-handle") return;
        if (action === "toggle-help") {
          state.helpOpen = !state.helpOpen;
          if (state.helpOpen) state.exportOpen = false;
          renderPopover();
          return;
        }
        if (action === "close-help") {
          state.helpOpen = false;
          renderPopover();
          layer
            .querySelector('[data-fop-action="toggle-help"]')
            ?.focus({ preventScroll: true });
          return;
        }
        if (action === "retry") {
          if (typeof config.onRetry === "function") config.onRetry();
          else {
            state.uiState = "ready";
            renderPopover();
          }
          return;
        }
        if (action === "switch-tab") {
          const nextFieldId = button.dataset.col;
          if (nextFieldId && nextFieldId !== state.activeField) {
            if (typeof config.onFieldChange === "function") {
              config.onFieldChange(nextFieldId);
            }
          }
          state.activeField = nextFieldId;
          resetTransientState();
          resetScrollOnNextDynamic = true;
          renderPopover();
          return;
        }
        if (action === "table-sort-order") {
          if (!field.sortable) return;
          state.sort = { fieldId: field.id, order: button.dataset.order };
          if (typeof config.onSortChange === "function") {
            config.onSortChange(state.sort);
          }
          renderPopover();
          return;
        }
        if (action === "option-sort") {
          const selectedField = button.dataset.field;
          const mode = state.optionSort[field.id];
          if (mode.field === selectedField) {
            mode.dir = mode.dir === "asc" ? "desc" : "asc";
          } else {
            state.optionSort[field.id] = {
              field: selectedField,
              dir: selectedField === "count" ? "desc" : "asc",
            };
          }
          resetScrollOnNextDynamic = true;
          renderPopover();
          return;
        }
        if (action === "search-clear") {
          state.queries[field.id] = "";
          state.swipedRow = null;
          resetScrollOnNextDynamic = true;
          renderPopover();
          layer
            .querySelector('input[data-fop-action="search"]')
            ?.focus({ preventScroll: true });
          return;
        }
        if (action === "invert") {
          const set = new Set(activeSet(field.id));
          for (const id of computeVisibleIds()) {
            if (set.has(id)) set.delete(id);
            else set.add(id);
          }
          commitSelection(field.id, set);
          return;
        }
        if (action === "duplicates") {
          const options = visibleOptions(field.id);
          commitSelection(
            field.id,
            new Set(
              options
                .filter((option) => (option.count ?? 0) > 1)
                .map((option) => option.id),
            ),
          );
          return;
        }
        if (action === "uniques") {
          const options = visibleOptions(field.id);
          commitSelection(
            field.id,
            new Set(
              options
                .filter((option) => (option.count ?? 0) === 1)
                .map((option) => option.id),
            ),
          );
          return;
        }
        if (action === "only-option") {
          const id = button.dataset.id;
          commitSelection(field.id, new Set([id]));
          if (state.narrow) {
            restoreFocusKey(`opt-${id}`);
          }
          return;
        }
        if (action === "clear") {
          state.swipedRow = null;
          if (clearScopeIsAll()) {
            for (const item of fields) {
              if (state.mode === "draft") state.draft[item.id] = new Set();
              else {
                state.applied[item.id] = new Set();
                state.draft[item.id] = new Set();
              }
            }
            emitSelectionChange(field.id);
          } else if (state.mode === "draft") {
            state.draft[field.id] = new Set();
            emitSelectionChange(field.id);
          } else {
            state.applied[field.id] = new Set();
            state.draft[field.id] = new Set();
            emitSelectionChange(field.id);
          }
          renderPopover();
          return;
        }
        if (action === "export-toggle") {
          state.exportOpen = !state.exportOpen;
          if (state.exportOpen) state.helpOpen = false;
          renderPopover();
          return;
        }
        if (action === "export-counts") {
          state.exportOpen = false;
          renderPopover();
          if (typeof config.onExportCounts === "function") {
            config.onExportCounts({
              field,
              options: optionsFor(field.id),
              selection: exportSelection(),
            });
          }
          return;
        }
        if (action === "export-results") {
          state.exportOpen = false;
          renderPopover();
          if (typeof config.onExportResults === "function") {
            config.onExportResults({
              selection: exportSelection(),
              count: resultCount(),
            });
          }
          return;
        }
        if (action === "done") {
          if (state.mode === "draft") {
            state.applied = cloneSelection(state.draft);
            state.draft = cloneSelection(state.applied);
            emitSelectionChange(field.id, { forceApplied: true });
            if (typeof config.onApply === "function") {
              config.onApply(exportSelection());
            }
            finishClose("done", true);
          } else {
            if (typeof config.onApply === "function") {
              config.onApply(exportSelection());
            }
            finishClose("done", true);
          }
          return;
        }
        if (action === "confirm") {
          state.applied = cloneSelection(state.draft);
          state.draft = cloneSelection(state.applied);
          emitSelectionChange(field.id, { forceApplied: true });
          if (typeof config.onApply === "function") {
            config.onApply(exportSelection());
          }
          finishClose("confirm", true);
          return;
        }
        if (action === "cancel") {
          cancelDraftAndClose("cancel", true);
          return;
        }
      },
      { signal },
    );

    layer.addEventListener(
      "change",
      (event) => {
        const input = event.target;
        if (!(input instanceof HTMLInputElement)) return;
        const action = input.dataset.fopAction;
        const field = currentField();
        if (!field) return;
        if (action === "select-all") {
          const ids = computeVisibleIds();
          const set = new Set(activeSet(field.id));
          if (input.checked) for (const id of ids) set.add(id);
          else for (const id of ids) set.delete(id);
          commitSelection(field.id, set);
          return;
        }
        if (action === "toggle-option") {
          const id = input.dataset.id;
          const set = new Set(activeSet(field.id));
          if (input.checked) set.add(id);
          else set.delete(id);
          commitSelection(field.id, set);
        }
      },
      { signal },
    );

    layer.addEventListener(
      "input",
      (event) => {
        const input = event.target;
        if (!(input instanceof HTMLInputElement)) return;
        if (input.dataset.fopAction !== "search") return;
        const field = currentField();
        if (!field) return;
        state.queries[field.id] = input.value;
        state.swipedRow = null;
        const clear = layer.querySelector('[data-fop-action="search-clear"]');
        if (clear) clear.hidden = input.value.length === 0;
        resetScrollOnNextDynamic = true;
        renderDynamic();
        positionPanel();
      },
      { signal },
    );

    layer.addEventListener(
      "keydown",
      (event) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const tab = target.closest(".fop-tab");
        if (tab && ["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
          event.preventDefault();
          const tabs = [...layer.querySelectorAll(".fop-tab")];
          const index = tabs.indexOf(tab);
          let nextIndex = index;
          if (event.key === "ArrowLeft") nextIndex = (index - 1 + tabs.length) % tabs.length;
          else if (event.key === "ArrowRight") nextIndex = (index + 1) % tabs.length;
          else if (event.key === "Home") nextIndex = 0;
          else if (event.key === "End") nextIndex = tabs.length - 1;
          const next = tabs[nextIndex];
          if (!next) return;
          const nextFieldId = next.dataset.col;
          if (nextFieldId && nextFieldId !== state.activeField) {
            if (typeof config.onFieldChange === "function") {
              config.onFieldChange(nextFieldId);
            }
          }
          state.activeField = nextFieldId;
          resetTransientState();
          resetScrollOnNextDynamic = true;
          renderPopover();
          restoreFocusKey(`tab-${nextFieldId}`);
          return;
        }
        const handle = target.closest('[data-fop-action="resize-handle"]');
        if (!handle) return;
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          event.preventDefault();
          const step = event.shiftKey ? 20 : 8;
          const direction = event.key === "ArrowLeft" ? -1 : 1;
          state.width = clampWidth(state.width + direction * step);
          saveWidth(state.width);
          renderPopover();
          restoreFocusKey("resize-handle");
        } else if (event.key === "Home") {
          event.preventDefault();
          state.width = clampWidth(widthConfig.min);
          saveWidth(state.width);
          renderPopover();
          restoreFocusKey("resize-handle");
        } else if (event.key === "End") {
          event.preventDefault();
          state.width = clampWidth(widthConfig.max);
          saveWidth(state.width);
          renderPopover();
          restoreFocusKey("resize-handle");
        } else if (event.key === "Enter") {
          event.preventDefault();
          state.width = clampWidth(widthConfig.default);
          saveWidth(state.width);
          renderPopover();
          restoreFocusKey("resize-handle");
        }
      },
      { signal },
    );

    // ------------------------------------------------------- row swipe (mobile)

    layer.addEventListener(
      "pointerdown",
      (event) => {
        if (state.narrow === false || !state.open) return;
        if (event.pointerType === "mouse" && event.button !== 0) return;
        const target = event.target;
        if (!(target instanceof Element)) return;
        const row = target.closest(".fop-option-row");
        if (!row || !row.dataset.rowId) return;
        if (target.closest(".fop-option-swipe-action")) return;
        const content = row.querySelector(".fop-option-content");
        if (!content) return;
        const action = row.querySelector(".fop-option-swipe-action");
        const actionLabel = action?.querySelector(".fop-option-swipe-label") ?? null;
        const base = state.swipedRow === row.dataset.rowId ? SWIPE_ACTION_WIDTH : 0;
        swipeDrag = {
          pointerId: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          lastX: event.clientX,
          lastTime: performance.now(),
          velocity: 0,
          base,
          current: base,
          row,
          content,
          action,
          actionLabel,
          moved: false,
        };
      },
      { signal },
    );

    layer.addEventListener(
      "pointermove",
      (event) => {
        if (!swipeDrag || event.pointerId !== swipeDrag.pointerId) return;
        const dx = event.clientX - swipeDrag.startX;
        const dy = event.clientY - swipeDrag.startY;
        const now = performance.now();
        if (!swipeDrag.moved) {
          if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
          if (Math.abs(dy) > Math.abs(dx)) {
            swipeDrag = null;
            return;
          }
          if (swipeDrag.base === 0 && dx > 0) {
            swipeDrag = null;
            return;
          }
          swipeDrag.moved = true;
          const openRow = layer.querySelector(".fop-option-row.is-swiped");
          if (openRow && openRow !== swipeDrag.row) closeSwipeRowInstant(openRow);
          swipeDrag.row.style.setProperty("--fop-swipe-offset", `${swipeDrag.base}px`);
          swipeDrag.row.classList.remove("is-snap-close", "is-swiped");
          swipeDrag.row.classList.add("is-swiping");
          try {
            swipeDrag.row.setPointerCapture(event.pointerId);
          } catch {
            // Pointer capture is best-effort; layer listeners still handle the drag.
          }
        }
        event.preventDefault();
        const dt = now - swipeDrag.lastTime;
        if (dt > 0) {
          const instant = (event.clientX - swipeDrag.lastX) / dt;
          swipeDrag.velocity = swipeDrag.velocity * 0.55 + instant * 0.45;
          swipeDrag.lastX = event.clientX;
          swipeDrag.lastTime = now;
        }
        swipeDrag.current = Math.max(
          0,
          Math.min(SWIPE_ACTION_WIDTH, swipeDrag.base - dx),
        );
        swipeDrag.row.style.setProperty("--fop-swipe-offset", `${swipeDrag.current}px`);
        if (swipeDrag.actionLabel) {
          const labelOpacity = Math.max(
            0,
            Math.min(1, (swipeDrag.current - 54) / 18),
          );
          swipeDrag.actionLabel.style.opacity = labelOpacity.toFixed(2);
        }
      },
      { signal },
    );

    function finishSwipeDrag(event) {
      if (!swipeDrag) return;
      if (event && event.pointerId !== swipeDrag.pointerId) return;
      const drag = swipeDrag;
      swipeDrag = null;
      if (!drag.moved) return;
      if (event && typeof event.clientX === "number" && event.type === "pointerup") {
        const dx = event.clientX - drag.startX;
        drag.current = Math.max(
          0,
          Math.min(SWIPE_ACTION_WIDTH, drag.base - dx),
        );
      }
      try {
        if (drag.row.hasPointerCapture(drag.pointerId)) {
          drag.row.releasePointerCapture(drag.pointerId);
        }
      } catch {
        // Ignore cleanup errors when the pointer already ended.
      }
      drag.row.classList.remove("is-swiping");
      suppressSwipeClick = true;
      window.setTimeout(() => {
        suppressSwipeClick = false;
      }, 0);
      const cancelled = event?.type === "pointercancel";
      const elapsed = performance.now() - drag.lastTime;
      const flick = !cancelled && elapsed < 100 ? drag.velocity : 0;
      let open;
      if (cancelled) open = drag.base === SWIPE_ACTION_WIDTH;
      else if (Math.abs(flick) >= 0.35) open = flick < 0;
      else open = drag.current >= SWIPE_ACTION_WIDTH / 2;
      drag.row.style.setProperty(
        "--fop-swipe-offset",
        open ? `${SWIPE_ACTION_WIDTH}px` : "0px",
      );
      drag.row.classList.toggle("is-swiped", open);
      const actionBtn =
        drag.action || drag.row.querySelector(".fop-option-swipe-action");
      if (actionBtn) {
        actionBtn.tabIndex = open ? 0 : -1;
        const label =
          drag.actionLabel ||
          actionBtn.querySelector(".fop-option-swipe-label");
        if (label) label.style.opacity = "";
      }
      if (open) {
        drag.row.classList.remove("is-snap-close");
      } else {
        drag.row.classList.add("is-snap-close");
        window.setTimeout(
          () => drag.row.classList.remove("is-snap-close"),
          170,
        );
      }
      state.swipedRow = open ? drag.row.dataset.rowId : null;
    }

    layer.addEventListener("pointerup", finishSwipeDrag, { signal });
    layer.addEventListener("pointercancel", finishSwipeDrag, { signal });

    layer.addEventListener(
      "click",
      (event) => {
        if (!suppressSwipeClick) return;
        suppressSwipeClick = false;
        event.preventDefault();
        event.stopPropagation();
      },
      true,
    );

    // ------------------------------------------------ desktop resize handle

    layer.addEventListener(
      "pointerdown",
      (event) => {
        if (state.narrow || !state.open) return;
        const handle = event.target.closest?.('[data-fop-action="resize-handle"]');
        if (!handle) return;
        event.preventDefault();
        try {
          handle.setPointerCapture(event.pointerId);
        } catch {
          // Keep dragging via layer listeners when capture is unavailable.
        }
        handle.classList.add("is-dragging");
        resizeDrag = {
          pointerId: event.pointerId,
          startX: event.clientX,
          startWidth: state.width,
          startPanelWidth: state.width,
          handle,
        };
      },
      { signal },
    );

    layer.addEventListener(
      "pointermove",
      (event) => {
        if (!resizeDrag || event.pointerId !== resizeDrag.pointerId) return;
        const next = clampWidth(
          resizeDrag.startWidth + (event.clientX - resizeDrag.startX),
        );
        state.width = next;
        const panel = panelElement();
        if (panel) {
          panel.style.width = `${next}px`;
          const handle = panel.querySelector('[data-fop-action="resize-handle"]');
          handle?.setAttribute("aria-valuenow", String(next));
        }
        positionPanel();
      },
      { signal },
    );

    function endResize(event) {
      if (!resizeDrag) return;
      if (event && event.pointerId !== resizeDrag.pointerId) return;
      const drag = resizeDrag;
      resizeDrag = null;
      drag.handle.classList.remove("is-dragging");
      saveWidth(state.width);
      renderPopover();
      restoreFocusKey("resize-handle");
    }

    layer.addEventListener("pointerup", endResize, { signal });
    layer.addEventListener("pointercancel", endResize, { signal });
    layer.addEventListener("lostpointercapture", endResize, { signal });

    layer.addEventListener(
      "dblclick",
      (event) => {
        const handle = event.target.closest?.('[data-fop-action="resize-handle"]');
        if (!handle) return;
        state.width = clampWidth(widthConfig.default);
        saveWidth(state.width);
        renderPopover();
        restoreFocusKey("resize-handle");
      },
      { signal },
    );

    // ------------------------------------------------- document-level events

    document.addEventListener(
      "keydown",
      (event) => {
        if (event.key === "Escape" && resizeDrag) {
          event.preventDefault();
          const drag = resizeDrag;
          resizeDrag = null;
          drag.handle.classList.remove("is-dragging");
          state.width = drag.startWidth;
          saveWidth(state.width);
          renderPopover();
          restoreFocusKey("resize-handle");
          return;
        }
        if (event.key !== "Escape") return;
        if (!state.open) return;
        if (state.exportOpen) {
          state.exportOpen = false;
          renderPopover();
          restoreFocusKey("export-toggle");
          return;
        }
        if (state.helpOpen) {
          state.helpOpen = false;
          renderPopover();
          restoreFocusKey("help");
          return;
        }
        if (state.mode === "draft") cancelDraftAndClose("escape", true);
        else finishClose("escape", true);
      },
      { signal },
    );

    document.addEventListener(
      "click",
      (event) => {
        if (!state.open) return;
        const target = event.target;
        if (!(target instanceof Element)) return;
        const eventPath =
          typeof event.composedPath === "function" ? event.composedPath() : [];
        if (layer.contains(target) || eventPath.includes(layer)) return;
        if (target.closest("[data-fop-trigger]")) return;
        if (isConfiguredTrigger(target)) return;
        if (target.closest("[data-fop-ignore-outside]")) return;
        if (
          state.exportOpen &&
          !target.closest(".fop-export-menu") &&
          !target.closest('[data-fop-action="export-toggle"]')
        ) {
          state.exportOpen = false;
          renderPopover();
          return;
        }
        if (
          state.helpOpen &&
          !target.closest(".fop-help-pop") &&
          !target.closest('[data-fop-action="toggle-help"]')
        ) {
          state.helpOpen = false;
          renderPopover();
          return;
        }
        if (event.defaultPrevented) return;
        if (state.mode === "draft") cancelDraftAndClose("outside", false);
        else finishClose("outside", false);
      },
      { signal },
    );

    const handleNarrowChange = (event) => {
      if (state.narrow === event.matches) return;
      state.narrow = event.matches;
      resetTransientState();
      resetScrollOnNextDynamic = true;
      animateNext = state.open;
      renderPopover();
      if (!state.narrow) positionPanel();
    };
    narrowMedia.addEventListener("change", handleNarrowChange);

    const handleViewportChange = () => positionPanel();
    window.addEventListener("resize", handleViewportChange, { signal });
    window.addEventListener("scroll", handleViewportChange, {
      capture: true,
      passive: true,
      signal,
    });

    // Initial render.
    renderPopover();

    return {
      open: apiOpen,
      close: apiClose,
      setMode: apiSetMode,
      setUiState: apiSetUiState,
      setSelection: apiSetSelection,
      setFields: apiSetFields,
      setSort: apiSetSort,
      refresh: renderPopover,
      getSelection: () => exportSelection(state.applied),
      getDraftSelection: () => exportSelection(state.draft),
      isOpen: () => state.open,
      getPanel: panelElement,
      destroy() {
        narrowMedia.removeEventListener("change", handleNarrowChange);
        abort.abort();
        layer.remove();
      },
    };
  }

  global.createFilterOptionPopover = createFilterOptionPopover;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = { createFilterOptionPopover };
  }
})(typeof window !== "undefined" ? window : globalThis);
