# Bing 结果判读

## 结果页的实测行为

- **每页固定 10 条**：`site:` 查询默认返回 10 条结果，翻页靠 `a.sb_pagN`。
- **统计是近似值**：`3,280 results` 不是精确数；翻页后可能显示 `25-38 of 23,800 results`，取最后的总数。
- **结果会被裁剪**：大站的 `site:` 通常只返回有限条，真实收录量可能高一个数量级。
- **结果链接是跳转链接**：标题链接是 `https://www.bing.com/ck/a?...&u=a1...`，真实 URL 在 `u` 参数的 base64url 里；判读来源优先看 `cite`。
- **不要加 `count=50`**：实测会触发降级路径，同一个域名先后返回电影、数独、色情等完全无关的结果，统计行仍是百万级。
- **无结果有明确提示**：`There are no results for site:example.com`，同时没有 `.sb_count`。
- **无结果也可能没有提示**：少数域名只显示 "Searches you might like" / "Related searches"，没有 `.sb_count`，也没有 `li.b_algo` 结果；脚本用 `#b_results`、搜索框回显和空结果条目一起识别为 `no_results`。
- **0 结果/降级默认进第二轮**：第一轮先查完其他域名，结束后再统一复核。风控型假 0 需要更长的时间窗口，隔 2 秒重试没有意义。
- **降级没有提示**：页面有统计行、有结果条目，但 `cite` 全部来自其他域名。这是最危险的形态，必须校验域名。

## 三种典型形态

**收录正常**：`status=indexed`，`indexed_approx` 与站点规模同量级，`sample_urls` 里商品页、栏目页、文章页都有。

**真无收录**：`status=no_results`，`indexed_approx=0`，页面有 `There are no results for site:...`。如果整批域名大量出现这种形态，先跑 canary 排除会话降级。

**降级查询**：`status=fallback`，有统计行但结果全部来自无关域名。先重试一次；仍然如此就换浏览器 profile，或等一段时间再查。不能写成 0，也不能写成统计行里的数字。

## 降级是怎么发现的

2026-12-11 实测：

- 直连 `https://www.bing.com/search?q=site%3Aallcarpartsfr.com&count=50`，返回 `1,300,000 results`，结果全是日本 Excel 教程站点
- 同一个域名换成搜索框提交（`form=QBRE`）或直连不带 `count`，稳定返回 `3,280 results`，首屏 10 条全部来自 `www.allcarpartsfr.com`
- 另一个不存在的域名 `zzz-no-such-domain-8k2m1.com`，直连不带 `count` 时明确显示 `There are no results for site:...`；带 `count=50` 时却返回瀑布、数独等无关结果

结论：查询 URL 只保留 `?q=site:domain`。`count` 参数不是"多取几条"，而是触发了一条不同的结果路径。

## 结果来源校验

不能只看 `.sb_count`。脚本对每个 `li.b_algo` 读取 `cite`，提取主机名并去掉 `www.`，只有满足下面任一条件才算"属于目标域名"：

- `citeHost == domain`
- `citeHost` 以 `.domain` 结尾（子域名）

一条都不属于时判 `fallback`。这能同时拦住两种假数据：降级查询和结果页结构变化导致的误读。

## 与 Google 数值的关系

Bing 与 Google 的 `site:` 统计不能直接比大小：

| 域名 | Bing | Google |
| --- | --- | --- |
| `example.com` | 9,420 | 168,000 |
| `allcarpartsfr.com` | 3,280 | 10 |

同一域名在两个引擎的收录量可能差一个数量级，甚至方向相反。批量对照时按引擎分别看趋势，不要混算。

## 实测案例

2026-12-11 查询 `site:allcarpartsfr.com`：

- Bing 统计 `3,280 results`，首屏 10 条全部来自 `www.allcarpartsfr.com`
- 同一个域名在 Google 只有 `10 results`，且 6 条是 `/shop/page/.../` 分页
- Bing 收录量看起来更高，但不代表这些页面都有流量价值；需要看 `--with-urls` 的样本结构

同日查询 `site:zzz-no-such-domain-8k2m1.com`：

- 页面显示 `There are no results for site:zzz-no-such-domain-8k2m1.com`
- 没有 `.sb_count`，结果条目数为 0
- 这是 `no_results` 的可靠形态
