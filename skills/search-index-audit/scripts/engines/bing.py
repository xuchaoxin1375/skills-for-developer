"""Bing 引擎适配：查询 URL、结果解析、降级校验。"""

from __future__ import annotations

import json
import re

from .common import (
    STATUS_CAPTCHA,
    STATUS_ERROR,
    STATUS_FALLBACK,
    STATUS_FORBIDDEN,
    STATUS_NONE,
    STATUS_OK,
)

NAME = "bing"
DEFAULT_CANARY = "wikipedia.org"
MIN_DELAY = 3.0
MAX_DELAY = 6.0
STATUSES = (
    STATUS_OK,
    STATUS_NONE,
    STATUS_FALLBACK,
    STATUS_ERROR,
    STATUS_CAPTCHA,
    STATUS_FORBIDDEN,
)
STOP_STATUSES = frozenset({STATUS_CAPTCHA, STATUS_FORBIDDEN})
IMMEDIATE_RETRY_STATUSES = frozenset({STATUS_ERROR})
DEFERRED_RETRY_STATUSES = frozenset({STATUS_NONE, STATUS_FALLBACK})
KEEP_EMPTY_ON_ERROR = True

JS_TEMPLATE = r"""
const domain = __DOMAIN__;
const maxPages = __PAGES__;
const maxUrls = __MAX_URLS__;
const query = "https://www.bing.com/search?q=" + encodeURIComponent("site:" + domain);

const readPage = () => page.evaluate((host) => {
  const bare = host.replace(/^www\./, "").toLowerCase();
  const text = document.body ? document.body.innerText.slice(0, 10000) : "";
  const statsEl = document.querySelector(".sb_count");
  const urls = [];
  const seen = new Set();
  let own = 0;
  let results = 0;
  for (const li of Array.from(document.querySelectorAll("li.b_algo"))) {
    const cite = li.querySelector("cite");
    const anchor = li.querySelector("h2 a");
    if (cite || anchor) results += 1;
    const citeText = cite ? cite.innerText.trim() : "";
    let citeHost = "";
    const hostMatch = citeText.match(/^https?:\/\/([^/›\s]+)/i);
    if (hostMatch) {
      citeHost = hostMatch[1];
    } else {
      const bareMatch = citeText.match(/^([a-z0-9][a-z0-9.-]*\.[a-z]{2,})/i);
      if (bareMatch) citeHost = bareMatch[1];
    }
    citeHost = citeHost.replace(/^www\./, "").toLowerCase();
    if (citeHost && (citeHost === bare || citeHost.endsWith("." + bare))) own += 1;

    if (!anchor) continue;
    let url = "";
    const redirect = (anchor.href || "").match(/[?&]u=a1([^&]+)/);
    if (redirect) {
      try {
        let encoded = redirect[1].replace(/-/g, "+").replace(/_/g, "/");
        while (encoded.length % 4) encoded += "=";
        url = decodeURIComponent(escape(atob(encoded)));
      } catch (e) {
        url = "";
      }
    } else if ((anchor.href || "").startsWith("http")) {
      url = anchor.href;
    }
    if (!url) continue;
    url = url.split("#")[0];
    if (!seen.has(url)) {
      seen.add(url);
      urls.push(url);
    }
  }
  const next = document.querySelector("a.sb_pagN, a[title='Next page'], a[aria-label='Next page']");
  const searchBox = document.querySelector("#sb_form_q, textarea#sb_form_q");
  const queryEcho = searchBox ? (searchBox.value || "").trim() : "";
  const hasShell = !!document.querySelector("#b_results");
  return {
    href: location.href,
    title: document.title,
    stats: statsEl ? statsEl.innerText.trim() : null,
    urls,
    own,
    results,
    nextHref: next ? next.href : null,
    hasNext: !!next,
    noResults: /There are no results|did not match any documents/i.test(text),
    emptyPage: hasShell && !!queryEcho && results === 0 && !statsEl
      && /Searches you might like|Related searches|你可能喜欢的搜索|相关搜索/i.test(text),
    captcha: /verify you are human|unusual traffic|not a robot|prove you.re human/i.test(text),
    blocked: /403\. That|does not have permission to get URL/i.test(text),
  };
}, domain);

const safeReadPage = async () => {
  for (let i = 0; i < 3; i++) {
    try {
      return await readPage();
    } catch (e) {
      await page.waitForTimeout(1000);
    }
  }
  return {
    href: location.href,
    title: document.title,
    stats: null,
    urls: [],
    own: 0,
    results: 0,
    nextHref: null,
    hasNext: false,
    noResults: false,
    emptyPage: false,
    captcha: false,
    blocked: false,
  };
};

try {
  await page.goto(query, { waitUntil: "domcontentloaded", timeout: Math.min(__NAV_TIMEOUT__, 25000) });
} catch (e) {
  await page.waitForTimeout(1200);
  try {
    await page.goto(query, { waitUntil: "domcontentloaded", timeout: 15000 });
  } catch (e2) {
    return {
      error: String(e2),
      stats: null,
      urls: [],
      own: 0,
      results: 0,
      hasMore: false,
      noResults: false,
      emptyPage: false,
      captcha: false,
      blocked: false,
      keepOpen: true,
    };
  }
}

let last = await safeReadPage();
const deadline = Date.now() + 12000;
let stable = 0;
while (Date.now() < deadline) {
  if (last.captcha || last.blocked) break;
  if ((last.stats || last.noResults || last.emptyPage) && stable >= 1) break;
  await page.waitForTimeout(1000);
  const current = await safeReadPage();
  if (current.href === last.href) stable += 1; else stable = 0;
  last = current;
  if (last.results > 0 && !last.stats && !last.noResults && stable >= 2) break;
}

if (last.captcha || last.blocked) {
  return { ...last, keepOpen: true };
}

const urls = [];
const seenUrls = new Set();
let stats = last.stats;
let own = 0;
let results = last.results;
let hasMore = last.hasNext;
let nextHref = last.nextHref;
let pages = 0;

for (let p = 0; p < maxPages; p++) {
  pages += 1;
  own += last.own;
  for (const u of last.urls) {
    if (!seenUrls.has(u) && urls.length < maxUrls) {
      seenUrls.add(u);
      urls.push(u);
    }
  }
  if (p === maxPages - 1 || !nextHref || urls.length >= maxUrls) break;
  await page.goto(nextHref, { waitUntil: "domcontentloaded", timeout: Math.min(__NAV_TIMEOUT__, 25000) });
  await page.waitForTimeout(1500);
  last = await safeReadPage();
  if (last.captcha || last.blocked) break;
  results = last.results;
  hasMore = last.hasNext;
  nextHref = last.nextHref;
  if (!stats && last.stats) stats = last.stats;
}

if (__CLOSE_TAB__) await page.close();
return {
  stats,
  urls,
  own,
  results,
  hasMore,
  pages,
  noResults: last.noResults,
  emptyPage: last.emptyPage,
  captcha: false,
  blocked: false,
};
"""


def build_script(*, domain: str, pages: int, max_urls: int, nav_timeout: int,
                 close_tab: bool, auto_solve: bool) -> str:
    del auto_solve  # Bing 没有可自动处理的验证码勾选框
    return (
        JS_TEMPLATE.replace("__DOMAIN__", json.dumps(domain))
        .replace("__PAGES__", str(pages))
        .replace("__MAX_URLS__", str(max_urls))
        .replace("__NAV_TIMEOUT__", str(nav_timeout))
        .replace("__CLOSE_TAB__", "true" if close_tab else "false")
    )


_RESULT_UNIT = r"(?:results?|条结果|条|件|résultats?|ergebnisse|resultados?|risultati|результат\w*)"


def _to_int(raw: str) -> int | None:
    digits = re.sub(r"[^\d]", "", raw)
    return int(digits) if digits else None


def parse_approx(text: str | None) -> int | None:
    """从 Bing 统计文本解析数量，兼容本地化与范围格式。"""
    if not text:
        return None
    cleaned = text.replace("\u00a0", " ").replace("\u202f", " ")
    # 英文范围：25-38 of 23,800 results
    match = re.search(r"\bof\s+([\d][\d\s.,]*)", cleaned, re.IGNORECASE)
    if match:
        return _to_int(match.group(1))
    # 中文总数：25-38 条结果，共 23,800 条
    match = re.search(r"共\s*([\d][\d\s.,]*)", cleaned)
    if match:
        return _to_int(match.group(1))
    # 结果单位前的数字，取最后一个：30,300 条结果 / About 3,280 results
    matches = re.findall(r"([\d][\d\s.,]*)\s*" + _RESULT_UNIT, cleaned, re.IGNORECASE)
    if matches:
        return _to_int(matches[-1])
    # 兜底：文本中的最后一个数字
    matches = re.findall(r"\d[\d\s.,]*", cleaned)
    return _to_int(matches[-1]) if matches else None


def classify(payload: dict) -> tuple[str, str]:
    if payload.get("blocked"):
        return STATUS_FORBIDDEN, "Bing 返回 403/拒绝访问，当前出口或会话被临时拦截"
    if payload.get("captcha"):
        return STATUS_CAPTCHA, "触发 Bing 人机验证或流量异常页"
    stats = payload.get("stats")
    own = int(payload.get("own") or 0)
    if stats is None and payload.get("noResults"):
        return STATUS_NONE, "Bing 明确返回无结果"
    if stats is None and payload.get("emptyPage"):
        return STATUS_NONE, "Bing 返回无结果页面（无统计行）"
    if stats is None:
        return STATUS_ERROR, "未找到结果统计区域，页面结构可能变化"
    if own == 0:
        return STATUS_FALLBACK, "Bing 返回了与本域名无关的结果（降级查询），不能当作收录"
    if parse_approx(stats) == 0:
        return STATUS_NONE, "结果统计为 0"
    return STATUS_OK, ""
