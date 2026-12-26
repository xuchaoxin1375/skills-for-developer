/*
 * SettingsPanel - dependency-free reference engine for a VS Code-style settings
 * workspace: category tree + search/filter + one section at a time + immediate
 * per-item save with rollback/retry/reset-to-default.
 *
 * The host owns persistence via onSave({ itemId, value, values }). Loading and
 * error states stay in the host; this engine starts from ready categories and
 * values. See README.md in this directory for the component contract.
 */
(function (global) {
  "use strict";

  const ICONS = {
    search:
      '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    filter: '<path d="M3 4h18l-7 8v6l-4 2v-8Z"/>',
    chevron: '<path d="m9 18 6-6-6-6"/>',
    reset:
      '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
    alert:
      '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  };

  function icon(name, size = 16, className = "") {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${
      className ? ` class="${className}"` : ""
    }>${ICONS[name] ?? ""}</svg>`;
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  }

  function createSettingsPanel(options) {
    const config = options || {};
    if (!config.mount) throw new Error("createSettingsPanel: mount is required");
    const mount = config.mount;
    const categories = config.categories || [];
    const labels = Object.assign(
      {
        title: "设置",
        searchPlaceholder: "搜索设置",
        filterButton: "筛选设置",
        filterOption: "仅显示已修改",
        filterHint: "只显示与默认值不同的设置项。",
        clearFilters: "清除搜索与筛选",
        navLabel: "设置分类",
        mobileNavLabel: "设置分类",
      },
      config.labels || {},
    );
    const onSave =
      typeof config.onSave === "function"
        ? config.onSave
        : () => Promise.resolve();

    const sectionEntries = [];
    const itemEntries = [];
    for (const category of categories) {
      for (const section of category.sections || []) {
        sectionEntries.push({ category, section });
        for (const item of section.items || []) {
          itemEntries.push({ category, section, item });
        }
      }
    }
    const itemById = new Map(itemEntries.map((entry) => [entry.item.id, entry]));
    const defaults = {};
    for (const { item } of itemEntries) defaults[item.id] = item.defaultValue;
    let confirmedValues = Object.assign({}, defaults, config.initialValues || {});

    const state = {
      query: "",
      modifiedOnly: false,
      filterOpen: false,
      activeSectionId: sectionEntries[0]?.section.id ?? null,
      expandedCategories: new Set(),
      filterCollapsed: new Set(),
      focusedNodeId: "",
      savingKey: null,
      displayOverride: null,
      failures: {},
      fieldErrors: {},
      draftNumbers: {},
      savedNotice: "",
    };
    if (sectionEntries[0]) {
      state.expandedCategories.add(sectionEntries[0].category.id);
    }
    let savedNoticeTimer = null;
    let saveGeneration = 0;
    let destroyed = false;
    let visibleNodes = [];
    const abort = new AbortController();

    mount.innerHTML = `
      <div class="sp-shell" data-sp-root>
        <header class="sp-toolbar">
          <h1 class="sp-title">${escapeHtml(labels.title)}</h1>
          <div class="sp-search-box">
            ${icon("search", 16, "sp-search-icon")}
            <input class="sp-search-input" type="search" placeholder="${escapeHtml(
              labels.searchPlaceholder,
            )}" aria-label="${escapeHtml(
              labels.searchPlaceholder,
            )}" autocomplete="off" spellcheck="false" data-sp-search />
            <button class="sp-search-clear" type="button" aria-label="清除搜索" title="清除搜索" hidden>${icon(
              "x",
              14,
            )}</button>
          </div>
          <div class="sp-filter-wrap">
            <button class="sp-filter-button" type="button" aria-label="${escapeHtml(
              labels.filterButton,
            )}" title="${escapeHtml(
              labels.filterButton,
            )}" aria-haspopup="dialog" aria-expanded="false" data-sp-filter-button>${icon(
              "filter",
              15,
            )}</button>
            <div class="sp-filter-popover" role="dialog" aria-label="${escapeHtml(
              labels.filterButton,
            )}" hidden>
              <label class="sp-filter-option"><input type="checkbox" data-sp-filter-checkbox /><span>${escapeHtml(
                labels.filterOption,
              )}</span><span class="sp-filter-count"></span></label>
              <p class="sp-filter-hint">${escapeHtml(labels.filterHint)}</p>
              <button class="sp-filter-clear" type="button" data-sp-filter-clear hidden>${escapeHtml(
                labels.clearFilters,
              )}</button>
            </div>
          </div>
          <span class="sp-count" aria-live="polite" data-sp-count></span>
        </header>
        <div class="sp-notice" role="status" hidden data-sp-notice></div>
        <div class="sp-body">
          <div class="sp-mobile-nav" hidden>
            <label><span>${escapeHtml(
              labels.mobileNavLabel,
            )}</span><select data-sp-mobile-select></select></label>
          </div>
          <nav class="sp-nav" aria-label="${escapeHtml(
            labels.navLabel,
          )}" data-sp-nav>
            <div class="sp-tree" role="tree" aria-label="${escapeHtml(
              labels.navLabel,
            )}" data-sp-tree></div>
          </nav>
          <div class="sp-content"><div class="sp-content-inner" data-sp-content></div></div>
        </div>
      </div>`;

    const refs = {
      root: mount.querySelector("[data-sp-root]"),
      searchInput: mount.querySelector("[data-sp-search]"),
      searchClear: mount.querySelector(".sp-search-clear"),
      filterWrap: mount.querySelector(".sp-filter-wrap"),
      filterButton: mount.querySelector("[data-sp-filter-button]"),
      filterPopover: mount.querySelector(".sp-filter-popover"),
      filterCheckbox: mount.querySelector("[data-sp-filter-checkbox]"),
      filterCount: mount.querySelector(".sp-filter-count"),
      filterClear: mount.querySelector("[data-sp-filter-clear]"),
      count: mount.querySelector("[data-sp-count]"),
      notice: mount.querySelector("[data-sp-notice]"),
      mobileNav: mount.querySelector(".sp-mobile-nav"),
      mobileSelect: mount.querySelector("[data-sp-mobile-select]"),
      nav: mount.querySelector("[data-sp-nav]"),
      tree: mount.querySelector("[data-sp-tree]"),
      content: mount.querySelector("[data-sp-content]"),
    };

    function currentValue(itemId) {
      if (state.displayOverride?.itemId === itemId) {
        return state.displayOverride.value;
      }
      return confirmedValues[itemId];
    }

    function isModified(item) {
      return confirmedValues[item.id] !== item.defaultValue;
    }

    function activeSectionEntry() {
      return (
        sectionEntries.find(
          (entry) => entry.section.id === state.activeSectionId,
        ) ?? sectionEntries[0] ?? null
      );
    }

    function ensureActiveCategoryExpanded() {
      const entry = activeSectionEntry();
      if (entry) state.expandedCategories.add(entry.category.id);
    }

    function searchTokens() {
      const normalized = state.query.trim().toLowerCase();
      return normalized ? normalized.split(/\s+/) : [];
    }

    function matchingGroups(tokens) {
      const groups = [];
      for (const category of categories) {
        const sections = [];
        for (const section of category.sections || []) {
          const items = (section.items || []).filter((item) => {
            if (state.modifiedOnly && !isModified(item)) return false;
            if (!tokens.length) return true;
            const haystack = [
              category.title,
              section.title,
              item.title,
              item.description || "",
              ...(item.keywords || []),
            ]
              .join(" ")
              .toLowerCase();
            return tokens.every((token) => haystack.includes(token));
          });
          if (items.length) sections.push({ section, items, count: items.length });
        }
        if (sections.length) {
          groups.push({
            category,
            sections,
            count: sections.reduce((sum, entry) => sum + entry.count, 0),
          });
        }
      }
      return groups;
    }

    function modifiedCount() {
      return itemEntries.filter(({ item }) => isModified(item)).length;
    }

    function buildNavView(tokens, filtering, groups) {
      if (filtering) {
        return groups.map((group) => ({
          id: group.category.id,
          title: group.category.title,
          count: group.count,
          expanded: !state.filterCollapsed.has(group.category.id),
          sections: group.sections.map((entry) => ({
            id: entry.section.id,
            title: entry.section.title,
            count: entry.count,
            showCount: true,
          })),
        }));
      }
      return categories.map((category) => ({
        id: category.id,
        title: category.title,
        count: (category.sections || []).reduce(
          (sum, section) => sum + (section.items || []).length,
          0,
        ),
        expanded: state.expandedCategories.has(category.id),
        sections: (category.sections || []).map((section) => ({
          id: section.id,
          title: section.title,
          count: (section.items || []).length,
          showCount: false,
        })),
      }));
    }

    function toggleSet(set, id) {
      if (set.has(id)) set.delete(id);
      else set.add(id);
    }

    function selectSection(sectionId) {
      state.activeSectionId = sectionId;
      ensureActiveCategoryExpanded();
      if (searchTokens().length || state.modifiedOnly) {
        state.query = "";
        refs.searchInput.value = "";
        state.modifiedOnly = false;
        state.filterOpen = false;
      }
      state.filterCollapsed.clear();
      renderDynamic();
    }

    function toggleCategory(categoryId) {
      const filtering = searchTokens().length > 0 || state.modifiedOnly;
      if (filtering) toggleSet(state.filterCollapsed, categoryId);
      else toggleSet(state.expandedCategories, categoryId);
      renderDynamic();
    }

    function clearFilters(focusTarget = "search") {
      const hadQuery = searchTokens().length > 0;
      state.query = "";
      refs.searchInput.value = "";
      state.modifiedOnly = false;
      state.filterOpen = false;
      state.filterCollapsed.clear();
      renderDynamic();
      if (focusTarget === "search" && hadQuery) refs.searchInput.focus();
      else refs.filterButton.focus();
    }

    function retryItem(itemId) {
      const failure = state.failures[itemId];
      if (!failure || state.savingKey) return;
      runSave(itemId, failure.nextValue, failure.viaReset);
    }

    function resetItem(itemId) {
      const entry = itemById.get(itemId);
      if (!entry || state.savingKey) return;
      runSave(itemId, entry.item.defaultValue, true);
    }

    function runSave(itemId, nextValue, viaReset) {
      if (state.savingKey) return;
      const entry = itemById.get(itemId);
      if (!entry) return;
      const values = Object.assign({}, confirmedValues, { [itemId]: nextValue });
      const token = ++saveGeneration;
      state.savingKey = itemId;
      state.displayOverride = { itemId, value: nextValue };
      delete state.failures[itemId];
      delete state.fieldErrors[itemId];
      delete state.draftNumbers[itemId];
      state.savedNotice = "";
      if (savedNoticeTimer) {
        clearTimeout(savedNoticeTimer);
        savedNoticeTimer = null;
      }
      renderDynamic();
      let result;
      try {
        result = onSave({ itemId, value: nextValue, values: { ...values } });
      } catch (error) {
        result = Promise.reject(error);
      }
      Promise.resolve(result)
        .then(() => {
          if (destroyed || token !== saveGeneration) return;
          confirmedValues = { ...values };
          state.savingKey = null;
          state.displayOverride = null;
          state.savedNotice = viaReset
            ? `已恢复默认：${entry.item.title}`
            : `设置已保存：${entry.item.title}`;
          renderDynamic();
          savedNoticeTimer = setTimeout(() => {
            if (destroyed) return;
            state.savedNotice = "";
            syncNotice();
            savedNoticeTimer = null;
          }, 3500);
        })
        .catch((error) => {
          if (destroyed || token !== saveGeneration) return;
          state.savingKey = null;
          state.displayOverride = null;
          state.failures[itemId] = {
            nextValue,
            viaReset: Boolean(viaReset),
            message:
              error && typeof error.message === "string" && error.message
                ? error.message
                : "保存失败",
          };
          renderDynamic();
        });
    }

    function commitNumber(item) {
      if (state.savingKey) return;
      const raw = String(state.draftNumbers[item.id] ?? "").trim();
      let message = "";
      if (!raw) {
        message = `请输入${item.title}`;
      } else if (!/^\d+$/.test(raw)) {
        message = `请输入 ${item.min}–${item.max}${
          item.unit ? ` ${item.unit}` : ""
        } 的整数`;
      } else {
        const value = Number(raw);
        if (value < item.min || value > item.max) {
          message = `范围 ${item.min}–${item.max}${
            item.unit ? ` ${item.unit}` : ""
          }`;
        }
      }
      if (message) {
        state.fieldErrors[item.id] = message;
        renderDynamic();
        return;
      }
      const value = Number(raw);
      delete state.fieldErrors[item.id];
      if (value === confirmedValues[item.id]) {
        delete state.draftNumbers[item.id];
        renderDynamic();
        return;
      }
      runSave(item.id, value, false);
    }

    function syncNotice() {
      refs.notice.hidden = !state.savedNotice;
      refs.notice.textContent = state.savedNotice;
    }

    function syncFilterPopover() {
      refs.filterButton.setAttribute(
        "aria-expanded",
        state.filterOpen ? "true" : "false",
      );
      refs.filterButton.dataset.active = state.modifiedOnly ? "true" : "false";
      refs.filterButton.classList.toggle("is-active", state.modifiedOnly);
      refs.filterPopover.hidden = !state.filterOpen;
      refs.filterCheckbox.checked = state.modifiedOnly;
      refs.filterCount.textContent = `(${modifiedCount()})`;
      const filtering = searchTokens().length > 0 || state.modifiedOnly;
      refs.filterClear.hidden = !filtering;
    }

    function syncToolbar(tokens, filtering) {
      const groups = filtering ? matchingGroups(tokens) : [];
      const matched = groups.reduce((sum, group) => sum + group.count, 0);
      const total = itemEntries.length;
      const searchActive = tokens.length > 0;
      refs.searchClear.hidden = !state.query;
      let countText;
      if (searchActive) countText = `找到 ${matched} 项 / 共 ${total} 项`;
      else if (state.modifiedOnly) countText = `已修改 ${matched} 项 / 共 ${total} 项`;
      else countText = `共 ${total} 项设置`;
      refs.count.textContent = countText;
      syncFilterPopover();
      syncNotice();
      return { groups, matched, total };
    }

    function renderNav(tokens, filtering, groups, noResults) {
      const treeHadFocus = refs.tree.contains(document.activeElement);
      refs.nav.hidden = noResults;
      if (noResults) {
        visibleNodes = [];
        state.focusedNodeId = "";
        refs.tree.innerHTML = "";
        return;
      }
      const view = buildNavView(tokens, filtering, groups);
      visibleNodes = [];
      for (const category of view) {
        visibleNodes.push({
          id: `cat:${category.id}`,
          kind: "category",
          categoryId: category.id,
          expanded: category.expanded,
          firstSectionId: category.sections[0]?.id,
        });
        if (category.expanded) {
          for (const section of category.sections) {
            visibleNodes.push({
              id: `sec:${section.id}`,
              kind: "section",
              categoryId: category.id,
              sectionId: section.id,
            });
          }
        }
      }
      const activeId = state.activeSectionId ? `sec:${state.activeSectionId}` : "";
      const fallbackId = visibleNodes.some((node) => node.id === activeId)
        ? activeId
        : visibleNodes[0]?.id ?? "";
      let tabbableId = visibleNodes.some(
        (node) => node.id === state.focusedNodeId,
      )
        ? state.focusedNodeId
        : fallbackId;
      if (state.focusedNodeId && !visibleNodes.some((n) => n.id === state.focusedNodeId)) {
        state.focusedNodeId = tabbableId;
      }
      const activeCategory = activeSectionEntry()?.category.id;
      refs.tree.innerHTML = view
        .map((category) => {
          const categoryNodeId = `cat:${category.id}`;
          const sections = category.expanded
            ? category.sections
                .map((section) => {
                  const sectionNodeId = `sec:${section.id}`;
                  const selected = section.id === state.activeSectionId;
                  return `<button type="button" role="treeitem" aria-level="2" aria-selected="${
                    selected ? "true" : "false"
                  }"${
                    selected ? ' aria-current="true"' : ""
                  } class="sp-nav-section${
                    selected ? " is-selected" : ""
                  }" data-sp-node="${sectionNodeId}" data-sp-section-id="${
                    section.id
                  }" tabindex="${tabbableId === sectionNodeId ? "0" : "-1"}"><span class="sp-nav-label">${escapeHtml(
                    section.title,
                  )}</span>${
                    section.showCount
                      ? `<span class="sp-nav-count">(${section.count})</span>`
                      : ""
                  }</button>`;
                })
                .join("")
            : "";
          return `<div class="sp-tree-group"><button type="button" role="treeitem" aria-level="1" aria-expanded="${
            category.expanded ? "true" : "false"
          }" aria-selected="false" class="sp-nav-category${
            category.id === activeCategory ? " is-active-group" : ""
          }" data-sp-node="${categoryNodeId}" tabindex="${
            tabbableId === categoryNodeId ? "0" : "-1"
          }">${icon(
            "chevron",
            14,
            `sp-nav-chevron${category.expanded ? " is-expanded" : ""}`,
          )}<span class="sp-nav-label">${escapeHtml(
            category.title,
          )}</span><span class="sp-nav-count">(${
            category.count
          })</span></button>${
            sections
              ? `<div class="sp-tree-children" role="group">${sections}</div>`
              : ""
          }</div>`;
        })
        .join("");
      if (treeHadFocus && tabbableId) {
        const target = Array.from(
          refs.tree.querySelectorAll("[data-sp-node]"),
        ).find((node) => node.getAttribute("data-sp-node") === tabbableId);
        target?.focus();
      } else {
        const zero = Array.from(refs.tree.querySelectorAll("[data-sp-node]")).find(
          (node) => node.getAttribute("data-sp-node") === tabbableId,
        );
        zero?.setAttribute("tabindex", "0");
      }
    }

    function renderMobileNav(filtering, noResults) {
      refs.mobileNav.hidden = filtering || noResults;
      if (filtering || noResults) return;
      refs.mobileSelect.innerHTML = categories
        .flatMap((category) =>
          (category.sections || []).map((section) => {
            const count = (section.items || []).length;
            return `<option value="${escapeHtml(section.id)}">${escapeHtml(
              category.title,
            )} / ${escapeHtml(section.title)}（${count} 项）</option>`;
          }),
        )
        .join("");
      refs.mobileSelect.value = state.activeSectionId || "";
    }

    function renderStatus(item) {
      if (state.savingKey === item.id) {
        return '<span class="sp-saving" role="status"><span class="sp-spinner" aria-hidden="true"></span>保存中…</span>';
      }
      const failure = state.failures[item.id];
      if (!failure) return "";
      const disabled = state.savingKey ? " disabled" : "";
      return `<div class="sp-save-error" role="alert">${icon(
        "alert",
        15,
      )}<span>保存失败：${escapeHtml(
        failure.message,
      )}</span><button type="button" class="sp-ghost-button" data-sp-action="retry" data-sp-item="${
        item.id
      }"${disabled}>重试保存</button></div>`;
    }

    function renderControl(item) {
      const value = currentValue(item.id);
      const disabled = state.savingKey ? " disabled" : "";
      const label = ` aria-label="${escapeHtml(item.title)}"`;
      if (item.type === "checkbox") {
        return `<label class="sp-check-control"><input type="checkbox" data-sp-control="${
          item.id
        }"${value ? " checked" : ""}${disabled}${label} /><span>${
          value ? "已开启" : "已关闭"
        }</span></label>`;
      }
      if (item.type === "select") {
        return `<select class="sp-select" data-sp-control="${
          item.id
        }"${disabled}${label}>${(item.options || [])
          .map(
            (option) =>
              `<option value="${escapeHtml(option.value)}"${
                String(option.value) === String(value) ? " selected" : ""
              }>${escapeHtml(option.label)}</option>`,
          )
          .join("")}</select>`;
      }
      if (item.type === "number") {
        const raw = Object.prototype.hasOwnProperty.call(
          state.draftNumbers,
          item.id,
        )
          ? state.draftNumbers[item.id]
          : String(value);
        const error = state.fieldErrors[item.id];
        return `<div class="sp-number-wrap"><div class="sp-number${
          error ? " is-invalid" : ""
        }"><input class="sp-number-input" type="number" inputmode="numeric" data-sp-control="${
          item.id
        }" value="${escapeHtml(raw)}" min="${item.min}" max="${
          item.max
        }" step="${item.step || 1}"${disabled}${label}${
          error ? ' aria-invalid="true"' : ""
        } /><span class="sp-unit">${escapeHtml(
          item.unit || "",
        )}</span></div>${
          error
            ? `<span class="sp-field-error" role="alert">${escapeHtml(
                error,
              )}</span>`
            : ""
        }</div>`;
      }
      return "";
    }

    function renderItem(item, context) {
      const modified = isModified(item);
      const disabled = state.savingKey ? " disabled" : "";
      const actions =
        modified || false
          ? `<div class="sp-item-actions">${
              modified ? '<span class="sp-modified">已修改</span>' : ""
            }<button type="button" class="sp-reset-button" data-sp-action="reset" data-sp-item="${
              item.id
            }"${disabled} title="${escapeHtml(
              `${item.title}：恢复默认值`,
            )}">${icon("reset", 12)}恢复默认</button></div>`
          : "";
      return `<article class="sp-item" data-sp-item-row="${item.id}">${
        context ? `<span class="sp-context">${escapeHtml(context)}</span>` : ""
      }<div class="sp-item-head"><div class="sp-item-copy"><h4 class="sp-item-title">${escapeHtml(
        item.title,
      )}</h4>${
        item.description
          ? `<p class="sp-item-desc">${escapeHtml(item.description)}</p>`
          : ""
      }</div>${actions}</div><div class="sp-item-control">${renderControl(
        item,
      )}</div>${(() => {
        const status = renderStatus(item);
        return status ? `<div class="sp-item-status">${status}</div>` : "";
      })()}</article>`;
    }

    function renderContent(tokens, filtering, groups, noResults) {
      const activeControlId = refs.content.contains(document.activeElement)
        ? document.activeElement.getAttribute("data-sp-control")
        : null;
      const activeAction = refs.content.contains(document.activeElement)
        ? document.activeElement.getAttribute("data-sp-action")
        : null;
      if (noResults) {
        const both = tokens.length > 0 && state.modifiedOnly;
        const searchActive = tokens.length > 0;
        const title = both
          ? "没有符合搜索和筛选条件的设置"
          : searchActive
            ? "未找到匹配的设置"
            : "没有已修改的设置";
        const description = both
          ? `没有同时匹配“${state.query.trim()}”且已修改的设置。`
          : searchActive
            ? `没有找到包含“${state.query.trim()}”的设置，请尝试其他关键词。`
            : "修改任意设置后，可在这里集中查看并恢复默认值。";
        const action = both
          ? "清除搜索与筛选"
          : searchActive
            ? "清除搜索"
            : "显示全部设置";
        refs.content.innerHTML = `<div class="sp-empty-state" role="status" data-sp-empty="${
          both || searchActive ? "no-results" : "no-modified"
        }"><h2>${title}</h2><p>${escapeHtml(
          description,
        )}</p><button type="button" class="sp-ghost-button sp-empty-action" data-sp-action="clear-empty">${action}</button></div>`;
        return;
      }
      if (filtering) {
        const flat = groups.flatMap((group) =>
          group.sections.flatMap((entry) =>
            entry.items.map((item) => ({
              item,
              context: `${group.category.title} › ${entry.section.title}`,
            })),
          ),
        );
        const matched = flat.length;
        refs.content.innerHTML = `<header class="sp-search-head"><h2>${
          tokens.length ? "搜索结果" : "已修改的设置"
        }</h2><p>${
          tokens.length
            ? `找到 ${matched} 项设置${state.modifiedOnly ? "（仅已修改）" : ""}`
            : `已修改 ${matched} 项设置`
        }</p></header><div class="sp-items sp-search-results" data-sp-results>${flat
          .map(({ item, context }) => renderItem(item, context))
          .join("")}</div>`;
        return;
      }
      const entry = activeSectionEntry();
      if (!entry) {
        refs.content.innerHTML =
          '<div class="sp-empty-state" role="status"><h2>暂无可配置的设置</h2></div>';
        return;
      }
      const { category, section } = entry;
      const summary =
        typeof section.summary === "function"
          ? section.summary({ ...confirmedValues })
          : "";
      const items = (section.items || []).map((item) => renderItem(item)).join("");
      refs.content.innerHTML = `<h2 class="sp-category-title">${escapeHtml(
        category.title,
      )}</h2><section class="sp-section" aria-label="${escapeHtml(
        section.title,
      )}"><h3 class="sp-section-title">${escapeHtml(
        section.title,
      )}</h3>${
        summary ? `<div class="sp-section-summary">${summary}</div>` : ""
      }${items ? `<div class="sp-items">${items}</div>` : '<p class="sp-section-empty">该分组暂无设置项。</p>'}${
        section.footer ? `<div class="sp-section-footer">${section.footer}</div>` : ""
      }</section>`;
      if (activeControlId) {
        const target = Array.from(
          refs.content.querySelectorAll("[data-sp-control]"),
        ).find(
          (element) => element.getAttribute("data-sp-control") === activeControlId,
        );
        target?.focus();
      } else if (activeAction) {
        const target = Array.from(
          refs.content.querySelectorAll("[data-sp-action]"),
        ).find(
          (element) => element.getAttribute("data-sp-action") === activeAction,
        );
        target?.focus();
      }
    }

    function renderDynamic() {
      const tokens = searchTokens();
      const filtering = tokens.length > 0 || state.modifiedOnly;
      const { groups, matched } = syncToolbar(tokens, filtering);
      const noResults = filtering && matched === 0;
      renderNav(tokens, filtering, groups, noResults);
      renderMobileNav(filtering, noResults);
      renderContent(tokens, filtering, groups, noResults);
    }

    function focusTreeNode(nodeId) {
      if (!nodeId) return;
      const target = Array.from(refs.tree.querySelectorAll("[data-sp-node]")).find(
        (node) => node.getAttribute("data-sp-node") === nodeId,
      );
      if (!target) return;
      const previous = refs.tree.querySelector('[tabindex="0"]');
      if (previous) previous.setAttribute("tabindex", "-1");
      target.setAttribute("tabindex", "0");
      state.focusedNodeId = nodeId;
      target.focus();
    }

    // Static toolbar events
    refs.searchInput.addEventListener(
      "input",
      () => {
        state.query = refs.searchInput.value;
        state.filterCollapsed.clear();
        renderDynamic();
      },
      { signal: abort.signal },
    );
    refs.searchInput.addEventListener(
      "keydown",
      (event) => {
        if (event.key === "Escape" && state.query) {
          event.preventDefault();
          state.query = "";
          refs.searchInput.value = "";
          state.filterCollapsed.clear();
          renderDynamic();
        }
      },
      { signal: abort.signal },
    );
    refs.searchClear.addEventListener(
      "click",
      () => {
        state.query = "";
        refs.searchInput.value = "";
        state.filterCollapsed.clear();
        renderDynamic();
        refs.searchInput.focus();
      },
      { signal: abort.signal },
    );
    refs.filterButton.addEventListener(
      "click",
      () => {
        state.filterOpen = !state.filterOpen;
        syncFilterPopover();
        if (state.filterOpen) {
          window.requestAnimationFrame(() => refs.filterCheckbox.focus());
        }
      },
      { signal: abort.signal },
    );
    refs.filterCheckbox.addEventListener(
      "change",
      () => {
        state.modifiedOnly = refs.filterCheckbox.checked;
        state.filterCollapsed.clear();
        renderDynamic();
      },
      { signal: abort.signal },
    );
    refs.filterClear.addEventListener(
      "click",
      () => clearFilters("filter"),
      { signal: abort.signal },
    );
    document.addEventListener(
      "pointerdown",
      (event) => {
        if (
          state.filterOpen &&
          !refs.filterWrap.contains(event.target)
        ) {
          state.filterOpen = false;
          syncFilterPopover();
        }
      },
      { signal: abort.signal },
    );
    document.addEventListener(
      "keydown",
      (event) => {
        if (event.key === "Escape" && state.filterOpen) {
          event.preventDefault();
          state.filterOpen = false;
          syncFilterPopover();
          refs.filterButton.focus();
        }
      },
      { signal: abort.signal },
    );
    refs.mobileSelect.addEventListener(
      "change",
      () => selectSection(refs.mobileSelect.value),
      { signal: abort.signal },
    );

    // Tree events
    refs.tree.addEventListener(
      "click",
      (event) => {
        const target = event.target.closest("[data-sp-node]");
        if (!target) return;
        const nodeId = target.getAttribute("data-sp-node");
        state.focusedNodeId = nodeId;
        const node = visibleNodes.find((entry) => entry.id === nodeId);
        if (!node) return;
        if (node.kind === "category") toggleCategory(node.categoryId);
        else selectSection(node.sectionId);
      },
      { signal: abort.signal },
    );
    refs.tree.addEventListener(
      "keydown",
      (event) => {
        const target = event.target.closest("[data-sp-node]");
        if (!target) return;
        const nodeId = target.getAttribute("data-sp-node");
        const index = visibleNodes.findIndex((entry) => entry.id === nodeId);
        if (index < 0) return;
        const node = visibleNodes[index];
        if (event.key === "ArrowDown") {
          event.preventDefault();
          focusTreeNode(
            visibleNodes[Math.min(visibleNodes.length - 1, index + 1)]?.id,
          );
        } else if (event.key === "ArrowUp") {
          event.preventDefault();
          focusTreeNode(visibleNodes[Math.max(0, index - 1)]?.id);
        } else if (event.key === "Home") {
          event.preventDefault();
          focusTreeNode(visibleNodes[0]?.id);
        } else if (event.key === "End") {
          event.preventDefault();
          focusTreeNode(visibleNodes[visibleNodes.length - 1]?.id);
        } else if (event.key === "ArrowRight" && node.kind === "category") {
          event.preventDefault();
          if (!node.expanded) {
            state.focusedNodeId = node.firstSectionId
              ? `sec:${node.firstSectionId}`
              : nodeId;
            toggleCategory(node.categoryId);
          }
        } else if (event.key === "ArrowLeft") {
          event.preventDefault();
          if (node.kind === "section") {
            focusTreeNode(`cat:${node.categoryId}`);
          } else if (node.expanded) {
            state.focusedNodeId = nodeId;
            toggleCategory(node.categoryId);
          }
        }
      },
      { signal: abort.signal },
    );

    // Content events (delegated; content is re-rendered)
    refs.content.addEventListener(
      "click",
      (event) => {
        const action = event.target.closest("[data-sp-action]");
        if (!action) return;
        const kind = action.getAttribute("data-sp-action");
        const itemId = action.getAttribute("data-sp-item");
        if (kind === "clear-empty") clearFilters("search");
        else if (kind === "reset" && itemId) resetItem(itemId);
        else if (kind === "retry" && itemId) retryItem(itemId);
      },
      { signal: abort.signal },
    );
    refs.content.addEventListener(
      "input",
      (event) => {
        const target = event.target.closest("[data-sp-control]");
        if (!target || target.tagName !== "INPUT" || target.type !== "number") {
          return;
        }
        const itemId = target.getAttribute("data-sp-control");
        state.draftNumbers[itemId] = target.value;
        if (state.fieldErrors[itemId]) {
          delete state.fieldErrors[itemId];
          const wrap = target.closest(".sp-number");
          if (wrap) wrap.classList.remove("is-invalid");
          target.removeAttribute("aria-invalid");
          const error = wrap?.parentElement?.querySelector(".sp-field-error");
          if (error) error.remove();
        }
      },
      { signal: abort.signal },
    );
    refs.content.addEventListener(
      "change",
      (event) => {
        const target = event.target.closest("[data-sp-control]");
        if (!target) return;
        const itemId = target.getAttribute("data-sp-control");
        const entry = itemById.get(itemId);
        if (!entry) return;
        if (target.type === "checkbox") {
          runSave(itemId, target.checked, false);
        } else if (target.tagName === "SELECT") {
          runSave(itemId, target.value, false);
        } else if (target.type === "number") {
          commitNumber(entry.item);
        }
      },
      { signal: abort.signal },
    );
    refs.content.addEventListener(
      "keydown",
      (event) => {
        const target = event.target.closest("[data-sp-control]");
        if (
          event.key === "Enter" &&
          target &&
          target.tagName === "INPUT" &&
          target.type === "number"
        ) {
          event.preventDefault();
          target.blur();
        }
      },
      { signal: abort.signal },
    );

    renderDynamic();

    return {
      getValues() {
        return { ...confirmedValues };
      },
      setValues(values) {
        saveGeneration += 1;
        confirmedValues = Object.assign({}, defaults, values || {});
        state.displayOverride = null;
        state.savingKey = null;
        state.failures = {};
        state.fieldErrors = {};
        state.draftNumbers = {};
        state.savedNotice = "";
        if (savedNoticeTimer) {
          clearTimeout(savedNoticeTimer);
          savedNoticeTimer = null;
        }
        renderDynamic();
      },
      reset() {
        this.setValues({});
        state.query = "";
        refs.searchInput.value = "";
        state.modifiedOnly = false;
        state.filterOpen = false;
        state.filterCollapsed.clear();
        state.focusedNodeId = "";
        state.activeSectionId = sectionEntries[0]?.section.id ?? null;
        state.expandedCategories = new Set();
        if (sectionEntries[0]) {
          state.expandedCategories.add(sectionEntries[0].category.id);
        }
        renderDynamic();
      },
      destroy() {
        destroyed = true;
        if (savedNoticeTimer) clearTimeout(savedNoticeTimer);
        abort.abort();
        mount.innerHTML = "";
      },
    };
  }

  global.createSettingsPanel = createSettingsPanel;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = { createSettingsPanel };
  }
})(typeof window !== "undefined" ? window : globalThis);
