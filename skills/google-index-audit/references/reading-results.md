# 结果判读

## CSV 字段

| 字段 | 含义 | 用法 |
| --- | --- | --- |
| `domain` | 已归一化的域名（去协议、去 www、去路径） | 主键，续跑与去重依据 |
| `status` | `indexed` / `no_results` / `captcha` / `consent` / `forbidden` / `error` | 先按状态过滤，异常行单独处理 |
| `indexed_text` | Google 结果统计原文，如 `About 3,220 results (0.37s)` | 保留原文，便于核对本地化与统计口径 |
| `indexed_approx` | 从统计原文解析出的整数 | 排序与横向对比 |
| `urls_captured` | 实际抓到的去重 URL 数 | 与 `10 × pages` 对照，判断是否翻页成功 |
| `has_more` | 是否还有下一页 | 为 true 时当前样本不代表全部收录 |
| `sample_urls` | 前 N 条 URL，` \| ` 分隔；默认不写，加 `--with-urls` 才出现 | 看收录结构，比总数更有诊断价值 |
| `checked_at` | 本地查询时间 | 收录量随时间变化，对比历史必须带日期 |
| `elapsed_s` | 单域名耗时 | 突然变慢通常是页面结构变化或被限流的前兆 |
| `note` | 错误原因或状态说明 | `error` 行先看这里 |

默认列只覆盖"这个域名收录了多少"，够做批量对照；需要判断收录结构（分页、标签页、商品页比例）时才加 `--with-urls`。

CSV 是追加写入：中断续跑时，`error`、`captcha`、`consent`、`forbidden` 的域名会再写一行。同一域名出现多行时，取 `checked_at` 最新且状态为 `indexed`/`no_results` 的一行作为结论。

## Google 结果页的实测行为

- **每页固定 10 条**：登录态下 `num=100` 不生效，抓取上限是 `10 × pages`。想要更多 URL 只能翻页。
- **统计是近似值**：`About 3,220 results` 不是精确数，Google 会在翻页时调整。只用于量级判断。
- **结果会被裁剪**：大站的 `site:` 通常最多返回几百条，真实收录量可能高一个数量级。
- **高亮片段污染 URL**：结果链接常带 `#:~:text=...`，同一页面会以多个"不同 URL"出现，统计前必须剥离。
- **第 2 页为空**：显示 `Page 2 of about 10 results` 且无结果条目，说明收录确实只有这些。

## 三种典型形态

**收录正常**：`indexed_approx` 与站点规模同量级，`sample_urls` 里商品页、栏目页、文章页都有。

**收录偏低**：`indexed_approx` 远小于 sitemap 页面数，但样本里仍是有效页面。常见原因是新站、抓取预算不足、内容重复、内链太浅。需要用 Search Console 的"已发现但未抓取/已抓取未收录"分类确认卡在哪一步。

**收录结构异常**：收录的是分页页、标签页、筛选页、`?orderby=` 之类的参数页，而商品详情页和核心栏目页一条没有。这类站点通常收录量看起来不算零，但实际没有任何流量价值。处理方向是清理分页索引（`noindex` 或 canonical）、收敛标签页、提交 sitemap 并检查内链。

## 0 结果的辨析

单站 0 结果有两种可能：真没收录，或者当前会话被软封。

- 真没收录：页面明确写 `Your search - site:example.com - did not match any documents`，同时其他站点的查询正常
- 软封：所有 `site:` 查询都是 0，连 `site:wikipedia.org` 也是 0，页面同样显示 `did not match any documents`

脚本的 canary 就是用来区分两者：canary 没过说明整台浏览器或出口不可用，此时任何 0 结果都不能写进结论。批次跑完出现大量 0 时，先回看当次 canary 是否通过。

单个域名的 0 结果默认会再查一次才记 `no_results`（`--no-confirm-empty` 关掉）。怀疑某批数据是软封产出的，用 `--resume --retry-empty` 重新确认那些 0。

## 收录率
```
收录率 = indexed_approx / 站点可索引页面数
```

分母来源：`sitemap.xml` 的 URL 数量，或 `shop`/文章列表的分页总数 × 每页条数。分母取不到时不要估算收录率，只报近似收录量。

- 收录率低于 10% 且站点上线超过 2–3 个月，值得排查
- 收录率正常但样本全是分页页，同样算异常
- 同一域名同时出现 `example.com` 与 `www.example.com`，检查 canonical、站点地图与内链是否混用

## 实测案例

2026-12-10 查询 `site:allcarpartsfr.com`：

- 统计 `10 results`，第 2 页为空
- 收录的 10 条里 6 条是 `/shop/page/.../` 列表分页，1 条是 `product-tag` 标签页，只有首页、`/shop/`、`/contact/` 三个有效页面
- 站点自身分页已到 `Page 10378 sur 10739`，即约 1 万多个分页
- 分页页面上能搜到与本网站无关的商品标题（维生素、运动饮料、其他站品牌名），说明商品库被污染

结论：不是"没收录"，而是"只收录了骨架和分页，商品页一条没进"，属于结构异常而非收录量问题。
