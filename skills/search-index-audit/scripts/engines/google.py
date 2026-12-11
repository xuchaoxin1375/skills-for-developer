"""Google 引擎适配：查询 URL、结果解析、状态分类。"""

from __future__ import annotations

import json
import re

from .common import (
    STATUS_CAPTCHA,
    STATUS_CONSENT,
    STATUS_ERROR,
    STATUS_FORBIDDEN,
    STATUS_NONE,
    STATUS_OK,
)

NAME = "google"
DEFAULT_CANARY = "wikipedia.org"
MIN_DELAY = 4.0
MAX_DELAY = 9.0
STATUSES = (
    STATUS_OK,
    STATUS_NONE,
    STATUS_ERROR,
    STATUS_CAPTCHA,
    STATUS_CONSENT,
    STATUS_FORBIDDEN,
)
STOP_STATUSES = frozenset({STATUS_CAPTCHA, STATUS_CONSENT, STATUS_FORBIDDEN})
IMMEDIATE_RETRY_STATUSES = frozenset({STATUS_ERROR})
DEFERRED_RETRY_STATUSES = frozenset({STATUS_NONE})
KEEP_EMPTY_ON_ERROR = False

JS_TEMPLATE = r"""
const domain = __DOMAIN__;
const maxPages = __PAGES__;
const maxUrls = __MAX_URLS__;
const autoSolve = __AUTO_SOLVE__;
const query = "https://www.google.com/search?q=" + encodeURIComponent("site:" + domain) + "&num=100&hl=en";
const readPage = () => page.evaluate((host) => {
  const bare = host.replace(/^www\./, "");
  const text = document.body ? document.body.innerText.slice(0, 6000) : "";
  const href = location.href;
  const statsEl = document.querySelector("#result-stats");
  const found = [];
  const seen = new Set();
  for (const a of Array.from(document.querySelectorAll('#search a[href^="http"]'))) {
    let u;
    try { u = new URL(a.href); } catch (e) { continue; }
    const h = u.hostname.replace(/^www\./, "");
    if (h !== bare && !h.endsWith("." + bare)) continue;
    u.hash = "";
    const s = u.toString();
    if (!seen.has(s)) { seen.add(s); found.push(s); }
  }
  return {
    href: href,
    title: document.title,
    stats: statsEl ? statsEl.innerText.trim() : null,
    urls: found,
    hasNext: !!document.querySelector("#pnnext"),
    noResults: /did not match any documents|ne correspondant à votre requête|no results found/i.test(text),
    consent: /consent\.google\.com|before you continue to google/i.test(href + " " + text),
    forbidden: /403\. That|does not have permission to get URL/i.test(text),
    blocked: href.includes("/sorry/") || /unusual traffic|not a robot|systems have detected/i.test(text),
  };
}, domain);

const waitForResults = async (ms) => {
  const deadline = Date.now() + ms;
  let last = await readPage();
  while (Date.now() < deadline) {
    if (!last.blocked && !last.consent && !last.forbidden) return last;
    await page.waitForTimeout(1200);
    last = await readPage();
  }
  return last;
};

const solveCaptcha = async () => {
  try {
    const frame = page.frameLocator('iframe[src*="recaptcha"]');
    for (const sel of ["#recaptcha-anchor", ".recaptcha-checkbox-border", ".recaptcha-checkbox"]) {
      const loc = frame.locator(sel).first();
      if (await loc.count()) {
        await loc.click({ timeout: 4000 });
        return true;
      }
    }
  } catch (e) {
    return false;
  }
  return false;
};

await page.goto(query, { waitUntil: "domcontentloaded", timeout: __NAV_TIMEOUT__ });
await page.waitForTimeout(900);

let first = await readPage();
if (first.blocked && autoSolve) {
  const clicked = await solveCaptcha();
  if (clicked) first = await waitForResults(15000);
}
if (first.blocked || first.consent || first.forbidden) {
  return { blocked: first.blocked, consent: first.consent, forbidden: first.forbidden, url: first.href, title: first.title, keepOpen: true };
}

const urls = [];
const seenUrls = new Set();
let stats = first.stats;
const noResults = first.noResults;
let hasMore = first.hasNext;
let pages = 0;

for (let p = 0; p < maxPages; p++) {
  const data = p === 0 ? first : await readPage();
  if (data.blocked || data.consent || data.forbidden) break;
  pages += 1;
  for (const u of data.urls) {
    if (!seenUrls.has(u) && urls.length < maxUrls) { seenUrls.add(u); urls.push(u); }
  }
  hasMore = data.hasNext;
  if (!data.hasNext || urls.length >= maxUrls) break;
  if (p === maxPages - 1) break;
  const next = await page.$("#pnnext");
  if (!next) break;
  await next.click();
  await page.waitForLoadState("domcontentloaded").catch(() => {});
  await page.waitForTimeout(900);
}

if (__CLOSE_TAB__) await page.close();
return { stats, urls, hasMore, noResults, pages, blocked: false, consent: false };
"""


def build_script(*, domain: str, pages: int, max_urls: int, nav_timeout: int,
                 close_tab: bool, auto_solve: bool) -> str:
    return (
        JS_TEMPLATE.replace("__DOMAIN__", json.dumps(domain))
        .replace("__PAGES__", str(pages))
        .replace("__MAX_URLS__", str(max_urls))
        .replace("__NAV_TIMEOUT__", str(nav_timeout))
        .replace("__AUTO_SOLVE__", "true" if auto_solve else "false")
        .replace("__CLOSE_TAB__", "true" if close_tab else "false")
    )


def parse_approx(text: str | None) -> int | None:
    if not text:
        return None
    cleaned = text.replace("\u00a0", " ").replace("\u202f", " ")
    match = re.search(r"(\d[\d\s.,]*)", cleaned)
    if not match:
        return None
    digits = re.sub(r"[^\d.]", "", match.group(1))
    if "." in digits:
        head, _, tail = digits.partition(".")
        digits = head if len(tail) != 3 else head + tail
    try:
        return int(digits) if digits else None
    except ValueError:
        return None


def classify(payload: dict) -> tuple[str, str]:
    if payload.get("consent"):
        return STATUS_CONSENT, "Google 同意页拦截，需在浏览器中处理一次"
    if payload.get("forbidden"):
        return STATUS_FORBIDDEN, "Google 返回 403，当前出口或会话被临时封禁，等待冷却后再试"
    if payload.get("blocked"):
        return STATUS_CAPTCHA, "触发验证码或流量异常页"
    if payload.get("stats") is None and payload.get("noResults"):
        return STATUS_NONE, "Google 未返回任何结果"
    if payload.get("stats") is None:
        return STATUS_ERROR, "未找到结果统计区域，页面结构可能变化"
    if parse_approx(payload.get("stats")) == 0:
        return STATUS_NONE, "结果统计为 0"
    return STATUS_OK, ""
