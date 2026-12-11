# CSV 字段与通用判读

## CSV 字段

| 字段 | 含义 | 用法 |
| --- | --- | --- |
| `domain` | 已归一化的域名（去协议、去 www、去路径） | 主键，续跑与去重依据 |
| `status` | `indexed` / `no_results` / `fallback` / `captcha` / `consent` / `forbidden` / `error` | 先按状态过滤，异常行单独处理；`fallback` 与 `consent` 分别只在 Bing、Google 出现 |
| `indexed_text` | 结果统计原文，如 `About 3,220 results`、`3,280 results` | 保留原文，便于核对本地化与统计口径 |
| `indexed_approx` | 从统计原文解析出的整数；`no_results` 写 0 | 排序与横向对比 |
| `urls_captured` | 实际抓到的去重 URL 数 | 与 `10 × pages` 对照，判断是否翻页成功 |
| `has_more` | 是否还有下一页 | 为 true 时当前样本不代表全部收录 |
| `sample_urls` | 前 N 条 URL，` \| ` 分隔；默认不写，加 `--with-urls` 才出现 | 看收录结构，比总数更有诊断价值 |
| `checked_at` | 本地查询时间 | 收录量随时间变化，对比历史必须带日期 |
| `elapsed_s` | 单域名耗时 | 突然变慢通常是页面结构变化或被限流的前兆 |
| `note` | 错误原因或状态说明 | `error`/`fallback` 行先看这里 |

默认列只覆盖"这个域名收录了多少"，够做批量对照；需要判断收录结构（分页、标签页、商品页比例）时才加 `--with-urls`。

CSV 是追加写入：中断续跑时，`fallback`、`captcha`、`consent`、`forbidden`、`error` 的域名会再写一行。同一域名出现多行时，取 `checked_at` 最新且状态为 `indexed`/`no_results` 的一行作为结论。

## 状态与终态

| 状态 | 含义 | 是否终态 | 续跑行为 |
| --- | --- | --- | --- |
| `indexed` | 有收录，统计值可解析 | 是 | 跳过 |
| `no_results` | 明确无收录，`indexed_approx=0` | 是 | 跳过；加 `--retry-empty` 重新确认 |
| `fallback` | Bing 返回了无关站点，不能当结论 | 否 | 自动重查 |
| `captcha` | 人机验证/流量异常页 | 否 | 人工处理后重查 |
| `consent` | Google 同意页 | 否 | 人工处理后重查 |
| `forbidden` | 403/拒绝访问 | 否 | 等冷却或换 profile 后重查 |
| `error` | 页面结构变化、超时、脚本异常 | 否 | 自动重查 |

导出一域名一行的最终表时，以 `indexed`/`no_results` 为准；其余状态保留在原始日志里，不要静默丢弃。

## 收录率

```text
收录率 = indexed_approx / 站点可索引页面数
```

分母来源：`sitemap.xml` 的 URL 数量，或 `shop`/文章列表的分页总数 × 每页条数。分母取不到时不要估算收录率，只报近似收录量。

- 收录率低于 10% 且站点上线超过 2–3 个月，值得排查
- 收录率正常但样本全是分页页，同样算异常
- 同一域名同时出现 `example.com` 与 `www.example.com`，检查 canonical、站点地图与内链是否混用

## 跨引擎对照

Google 与 Bing 的 `site:` 统计不能直接比大小：

| 域名 | Google | Bing |
| --- | --- | --- |
| `example.com` | 168,000 | 9,420 |
| `allcarpartsfr.com` | 10 | 3,280 |

同一域名在两个引擎的收录量可能差一个数量级，甚至方向相反。这取决于各自的索引策略、抓取预算和对低质量页面的处理，不代表某一个数字"错了"。批量对照时按引擎分别看趋势，不要混算。

## 常见异常形态

**收录正常**：`indexed_approx` 与站点规模同量级，`sample_urls` 里商品页、栏目页、文章页都有。

**收录偏低**：`indexed_approx` 远小于 sitemap 页面数，但样本里仍是有效页面。常见原因是新站、抓取预算不足、内容重复、内链太浅。需要用权威工具的"已发现但未抓取/已抓取未收录"分类确认卡在哪一步。

**收录结构异常**：收录的是分页页、标签页、筛选页、`?orderby=` 之类的参数页，而商品详情页和核心栏目页一条没有。这类站点通常收录量看起来不算零，但实际没有任何流量价值。处理方向是清理分页索引（`noindex` 或 canonical）、收敛标签页、提交 sitemap 并检查内链。

**降级/软封**：Bing 的 `fallback` 或 Google 的全 0 软封。先跑 canary 判断是会话问题还是域名问题，不要把异常写成"没收录"。
