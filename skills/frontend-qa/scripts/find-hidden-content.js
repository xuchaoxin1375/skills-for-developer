// 渲染可见性与资源烟测（粘贴到控制台，或由 Playwright page.evaluate 执行）。
// 对应 catalog V-16 / S-12：逐段真实滚动并等待入场动画稳定后，报告始终未以可见状态
// 出现的文本/媒体（整体透明、隐藏、完全裁切或塌缩），以及破图与 4xx/5xx 资源。
// 结果需结合截图确认：hover/focus 菜单等交互后才显示的元素会被跳过或列为候选。
// 可用 window.__visibilityAuditOptions = { settle: 900, stepRatio: 0.75, maxSteps: 120 } 覆盖默认值。
(async function findHiddenContent() {
  const options = window.__visibilityAuditOptions || {};
  const settle = Number.isFinite(options.settle) ? options.settle : 900;
  const stepRatio = Number.isFinite(options.stepRatio) ? options.stepRatio : 0.75;
  const maxSteps = Number.isFinite(options.maxSteps) ? options.maxSteps : 120;
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const startY = window.scrollY;
  const issues = new Map();
  const hiddenStats = new Map();
  const everVisible = new Set();

  const selectorOf = (el) => {
    if (!el || !el.tagName) return '(unknown)';
    const id = el.id ? `#${el.id}` : '';
    const classes = typeof el.className === 'string'
      ? el.className.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((name) => `.${name}`).join('')
      : '';
    return `${el.tagName.toLowerCase()}${id}${classes}`;
  };

  const sampleOf = (el) => {
    if (!el) return '';
    const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
    return text.slice(0, 40) || (el.getAttribute && (el.getAttribute('src') || el.getAttribute('alt') || '')) || '';
  };

  const resolveInset = (value) => {
    if (value === '0') return 0;
    if (value.endsWith('%')) return parseFloat(value) / 100;
    if (value.endsWith('px')) return parseFloat(value);
    return Number.isFinite(parseFloat(value)) ? parseFloat(value) : null;
  };

  const fullyClippedByInset = (el) => {
    const clip = getComputedStyle(el).clipPath;
    if (!clip || clip === 'none' || !clip.startsWith('inset(')) return null;
    const match = clip.match(/^inset\((.*)\)$/);
    if (!match) return null;
    const body = match[1].split(/\s+round\s+/)[0].trim();
    const parts = body.split(/\s+/).filter(Boolean);
    if (parts.length < 1 || parts.length > 4) return null;
    const [top, right = top, bottom = top, left = right] = parts;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const value = (raw, size) => {
      if (raw.endsWith('%')) return (resolveInset(raw) ?? NaN) * size;
      return resolveInset(raw);
    };
    const t = value(top, rect.height);
    const r = value(right, rect.width);
    const b = value(bottom, rect.height);
    const l = value(left, rect.width);
    if (![t, r, b, l].every(Number.isFinite)) return null;
    return t + b >= rect.height - 0.5 || l + r >= rect.width - 0.5 ? clip : null;
  };

  const excluded = (el) => {
    if (el.closest('[hidden], [aria-hidden="true"], [inert], dialog:not([open]), template, script, style, noscript, .sr-only, .visually-hidden, .screen-reader-text')) return true;
    const details = el.closest('details:not([open])');
    return Boolean(details && !el.closest('summary'));
  };

  let interactionRevealCache = null;
  const interactionRevealSelectors = () => {
    if (interactionRevealCache) return interactionRevealCache;
    interactionRevealCache = [];
    for (const sheet of Array.from(document.styleSheets)) {
      let rules;
      try {
        rules = sheet.cssRules;
      } catch {
        continue;
      }
      const walk = (ruleList) => {
        for (const rule of Array.from(ruleList || [])) {
          if (rule.cssRules) walk(rule.cssRules);
          if (!rule.selectorText || !/(:hover|:focus|:focus-visible|:focus-within)/.test(rule.selectorText)) continue;
          for (const raw of rule.selectorText.split(',')) {
            const base = raw.replace(/:(hover|focus|focus-visible|focus-within)\b/g, '').trim();
            if (base) interactionRevealCache.push(base);
          }
        }
      };
      walk(rules);
    }
    return interactionRevealCache;
  };

  const revealedOnInteraction = (el) => {
    for (const selector of interactionRevealSelectors()) {
      try {
        if (el.matches(selector)) return true;
      } catch {
        // 忽略浏览器不支持的伪类或选择器
      }
    }
    return false;
  };

  const addHidden = (culprit, detail) => {
    let entry = hiddenStats.get(culprit);
    if (!entry) {
      entry = { details: new Set(), sample: sampleOf(culprit) };
      hiddenStats.set(culprit, entry);
    }
    entry.details.add(detail);
  };

  const markVisibleUp = (el) => {
    let node = el;
    while (node && node.nodeType === Node.ELEMENT_NODE) {
      everVisible.add(node);
      node = node.parentElement;
    }
  };

  const inspectViewport = () => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    for (const el of document.querySelectorAll('body *')) {
      if (!(el instanceof HTMLElement)) continue;
      const isMedia = ['IMG', 'VIDEO', 'CANVAS', 'SVG'].includes(el.tagName);
      let hasText = false;
      if (!isMedia) {
        for (const node of el.childNodes) {
          if (node.nodeType === Node.TEXT_NODE && node.nodeValue.trim()) {
            hasText = true;
            break;
          }
        }
      }
      if (!hasText && !isMedia) continue;
      if (excluded(el)) continue;

      const rects = Array.from(el.getClientRects()).filter((rect) => rect.width > 0 || rect.height > 0);
      if (!rects.length) continue;
      const layoutWidth = el.offsetWidth || el.getBoundingClientRect().width;
      const layoutHeight = el.offsetHeight || el.getBoundingClientRect().height;
      if (rects.every((rect) => rect.width * rect.height < 0.5) && (layoutWidth > 0 || layoutHeight > 0)) {
        addHidden(el, 'rendered box collapsed (transform scale/width/height ≈ 0)');
        continue;
      }
      const intersects = rects.some((rect) => rect.width > 0.5 && rect.height > 0.5
        && rect.bottom > 0 && rect.top < vh && rect.right > 0 && rect.left < vw);
      if (!intersects) continue;

      const hiddenDetails = [];
      const visibility = getComputedStyle(el).visibility;
      if (visibility !== 'visible') hiddenDetails.push({ culprit: el, detail: `visibility: ${visibility}` });

      let node = el;
      let effectiveOpacity = 1;
      let opacityCulprit = null;
      while (node && node.nodeType === Node.ELEMENT_NODE) {
        const own = parseFloat(getComputedStyle(node).opacity);
        if (Number.isFinite(own)) effectiveOpacity *= own;
        if (!opacityCulprit && effectiveOpacity < 0.05) opacityCulprit = node;
        const clip = fullyClippedByInset(node);
        if (clip) hiddenDetails.push({ culprit: node, detail: `clip-path: ${clip}` });
        node = node.parentElement;
      }
      if (opacityCulprit) hiddenDetails.push({ culprit: opacityCulprit, detail: `effective opacity ${effectiveOpacity.toFixed(3)}` });

      if (hiddenDetails.length) {
        for (const item of hiddenDetails) addHidden(item.culprit, item.detail);
      } else {
        markVisibleUp(el);
      }
    }
  };

  const inspectImages = () => {
    for (const img of document.images) {
      if (excluded(img)) continue;
      if (!img.getClientRects().length) continue;
      if (img.complete && img.naturalWidth === 0) {
        const src = img.currentSrc || img.src;
        const key = `broken-image:${src}`;
        if (!issues.has(key)) {
          issues.set(key, {
            type: 'broken-image',
            culprit: `img[src="${src.split('/').pop()}"]`,
            detail: 'naturalWidth=0',
            sample: src,
          });
        }
      }
    }
  };

  const inspectFailedResources = () => {
    if (!performance.getEntriesByType) return;
    for (const entry of performance.getEntriesByType('resource')) {
      if (typeof entry.responseStatus === 'number' && entry.responseStatus >= 400) {
        const key = `http-error:${entry.name}`;
        if (!issues.has(key)) {
          issues.set(key, {
            type: 'http-error',
            culprit: entry.name.split('/').pop() || entry.name,
            detail: `HTTP ${entry.responseStatus}`,
            sample: entry.name,
          });
        }
      }
    }
  };

  window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  await sleep(settle);
  let y = 0;
  let steps = 0;
  while (steps <= maxSteps) {
    inspectViewport();
    inspectImages();
    const docHeight = Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0);
    const maxY = Math.max(0, docHeight - window.innerHeight);
    if (y >= maxY) break;
    y = Math.min(maxY, y + Math.max(200, Math.round(window.innerHeight * stepRatio)));
    window.scrollTo({ top: y, left: 0, behavior: 'instant' });
    await sleep(settle);
    steps += 1;
  }
  inspectFailedResources();
  window.scrollTo({ top: startY, left: 0, behavior: 'instant' });

  for (const [culprit, entry] of hiddenStats) {
    if (everVisible.has(culprit) || revealedOnInteraction(culprit)) continue;
    const key = selectorOf(culprit);
    if (!issues.has(key)) {
      issues.set(key, {
        type: 'hidden',
        culprit: key,
        detail: Array.from(entry.details).join('; '),
        sample: entry.sample,
      });
      try {
        culprit.style.outline = '2px dashed #ff2d55';
        culprit.style.outlineOffset = '-2px';
      } catch {
        // SVG 或只读样式节点忽略高亮
      }
    }
  }

  const result = { steps, issues: Array.from(issues.values()) };
  if (result.issues.length) {
    console.table(result.issues);
    console.warn(`渲染可见性烟测发现 ${result.issues.length} 个候选问题；请结合截图确认是否内容应可见，并检查 Console/Network 未捕获异常。`);
  } else {
    console.log(`渲染可见性烟测完成（${steps} 步），未发现透明/完全裁切/破图问题；仍需截图目视验收。`);
  }
  return result;
})();
