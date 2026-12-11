---
name: search-index-audit
description: 查询域名在 Google 或 Bing 的收录情况并批量盘点：单站核对、site: 批量查询、零收录与降级结果辨析、断点续跑，结果输出 CSV。用于“这个域名收录了多少页”“这批站点在 Google/Bing 的收录情况怎么样”“site: 查出来只有几条/没有结果”“Bing 为什么返回无关站点”“怎么批量查收录”等问题；需要权威覆盖率分类时转 Search Console 或 Bing Webmaster Tools。不适用于百度收录统计、页面 SEO 诊断、抓取速度与索引延迟问题。
---

# Google / Bing 收录查询与批量盘点

判断域名在 Google 或 Bing 有多少页面被收录、收录结构是否正常，以及批量盘点一批域名。两个引擎共用一套流程和 CSV 字段，差异集中在查询参数、结果页结构和风控形态；引擎适配在 `scripts/engines/` 下分别维护。

## 适用范围

- 单站核对：某域名是否被收录、大致收录多少
- 批量盘点：一批域名一次跑完，输出可对照的 CSV
- 异常初筛：收录量远低于站点规模、只收分页/标签页不收商品页
- 不负责：Search Console / Webmaster Tools 的权威覆盖率分类、页面 SEO 内容诊断、其他搜索引擎的收录量

## 先选引擎与数据源

| 数据源 | 能回答 | 前提 | 限制 |
| --- | --- | --- | --- |
| Google Search Console | 精确收录分类、单 URL 索引状态、抓取问题 | 域名已验证所有权 | 需权限，逐站查询，无法覆盖无权限的域名 |
| Bing Webmaster Tools | 精确的已编制索引页面数、抓取与索引问题 | 域名已验证所有权 | 需权限，逐站查询，无法覆盖无权限的域名 |
| Google `site:` 查询 | 有没有收录、量级、收录了哪些 URL | 可用浏览器（建议登录态） | 结果是近似值且会被裁剪，可能触发验证码或 403 |
| Bing `site:` 查询 | 有没有收录、量级、收录了哪些 URL | 可用浏览器 | 结果是近似值；无收录域名可能被降级成无关结果 |
| 付费 SERP API | 稳定批量、可并发 | 账号与费用授权 | 按次计费，仍需处理 `site:` 本身的近似性 |

默认路径：先用 `site:` 快速盘点拿到量级，需要精确结论时再用 Search Console / Webmaster Tools 核实单个域名。不要把 `site:` 的数字写成精确收录量。

## 单站核对

Google：

```text
https://www.google.com/search?q=site%3Aexample.com&num=100&hl=en
```

看 `#result-stats` 的统计行（如 `10 results`、`About 3,220 results`）和有没有"下一页"。

Bing：

```text
https://www.bing.com/search?q=site%3Aexample.com
```

看 `.sb_count` 的统计行（如 `3,280 results`、`25-38 of 23,800 results`，取最后的总数）。

两个引擎的共同点：

- 结果统计里的数字就是本次近似收录量；翻页后可能变化
- 要完整 URL 清单就翻页，或用脚本 `--pages 3 --with-urls`
- 返回的 URL 可能带 `#:~:text=` 高亮片段，统计和去重前先剥离

关键差异：

- Google 真无收录显示 `did not match any documents`；Bing 通常显示 `There are no results for site:...`，少数页面只显示 "Searches you might like"、没有统计行，脚本也会判为无结果
- Bing 的降级页面也会给出统计行，但结果全部来自无关域名；必须校验结果来源，不能只看数字
- Bing 的结果链接是 `bing.com/ck/a?...&u=a1...` 跳转，真实 URL 在 `u` 参数的 base64url 里

## 批量盘点

脚本用真实浏览器会话查询（`browse` CLI + 已连接浏览器），结果逐行追加写入 CSV，中断可续跑。

前置检查：`browse status` 显示 `connected` 且有可用浏览器；没有时按 `browser-automation` 安装或配对。

```bash
python -X utf8 scripts/check_index.py --engine google -i <domains.txt> -o <google.csv>
python -X utf8 scripts/check_index.py --engine bing -i <domains.txt> -o <bing.csv>
```

| 参数 | 作用 | 默认 |
| --- | --- | --- |
| `--engine` | 查询哪个引擎：`google` / `bing` | 必填 |
| `-i/--input` | 域名清单文件，一行一个，`#` 开头为注释，可重复 | 无 |
| `-d/--domain` | 直接指定域名，可重复，与 `--input` 合并 | 无 |
| `-o/--output` | 输出 CSV，追加写入 | `index.csv` |
| `--resume` | 跳过 CSV 里有结论的域名，中断后续跑 | 关闭 |
| `--limit` | 本次最多查 N 个，用于试跑 | 0（不限） |
| `--pages` | 每个域名最多抓 N 页结果 | 1 |
| `--with-urls` | 在 CSV 里额外写入 `sample_urls` 列 | 关闭（默认不写 URL） |
| `--max-urls` | 每个域名最多记录 N 条 URL，仅在 `--with-urls` 时生效 | 30 |
| `--retries` | 第二轮复核次数；超时/JS 错误仍即时重试 N 次 | 1 |
| `--second-pass-wait` | 第一轮结束到第二轮的额外等待秒数 | 30 |
| `--no-second-pass` | 关闭第二轮；0 结果/降级只保留第一轮结论 | 关闭 |
| `--no-confirm-empty` | 0 结果不进第二轮，直接记 `no_results` | 关闭 |
| `--retry-empty` | 续跑时把 `no_results` 也当待查，重新确认 | 关闭 |
| `--min-delay` / `--max-delay` | 两次查询的随机间隔秒数 | Google 4 / 9；Bing 3 / 6 |
| `--timeout-ms` | 单次浏览器脚本超时 | 45000 |
| `--no-auto-solve` | 仅 Google：不自动点 reCAPTCHA 勾选框 | 自动尝试一次 |
| `--browse` | browse CLI 路径 | 从 PATH 查找 |
| `--browser` | 指定浏览器（`browse status` 里的 id），全程复用一个标签页 | 不指定，每次开新标签页 |
| `--canary` | 开跑前用它探测会话是否可用 | `wikipedia.org` |
| `--no-canary` | 跳过 canary（会话被降级时会把无关结果误写成收录） | 不跳过 |
| `--dry-run` | 只列出待查域名，不启动浏览器 | 关闭 |

退出码：`0` 正常完成；`1` 参数或依赖错误；`2` 被人机验证、403 或 canary 拦下，进度已保留。

流程建议：

- 先 `--limit 5` 试跑，确认输出与浏览器行为正常再全量
- 默认两轮：第一轮每个域名只查一次，0 结果/降级先放过；第一轮结束后等待 `--second-pass-wait` 秒，再统一复核这些域名。超时/JS 错误仍在第一轮即时重试，因为它们通常是临时故障
- 0 结果不要隔 2 秒重试：如果是风控，2 秒不足以恢复，反而拖慢第一轮；第二轮的间隔来自第一轮的自然耗时加额外等待
- 历史数据要复核 0 结果时加 `--resume --retry-empty`
- 每轮结束会打一行校验：`CSV 唯一域名 N 个，终态缺收录值 M 个`。M 不为 0 说明还有域名没拿到结论，用 `--resume` 补齐
- 最终统计按每个域名最新终态计数，不按 CSV 行数；重试和复核会追加多行，不会重复计数
- 导出最终表（每个域名一行）时保持清单顺序，不按域名或其他字段重排
- Google 全量时保持 4–9 秒间隔；Bing 保持 3–6 秒。151 个域名约 15–35 分钟
- 中断或验证码后先人工在浏览器处理，再 `--resume` 续跑，不要重跑已完成部分
- 需要归档或对比历史，把输出文件名带上引擎、批次与时间，例如 `google-index-dms-20261210-1640.csv`

## 引擎差异

| 维度 | Google | Bing |
| --- | --- | --- |
| 查询 URL | `google.com/search?q=site:...&num=100&hl=en` | `bing.com/search?q=site:...`，不要加 `count` |
| 统计位置 | `#result-stats` | `.sb_count` |
| 每页条数 | 登录态固定 10 条，`num=100` 不生效 | 固定 10 条 |
| 真无收录 | `did not match any documents` | `There are no results for site:...` |
| 降级形态 | 软封时所有 `site:` 返回 0，canary 也是 0 | 有统计行但结果全部来自无关域名 |
| 验证码 | reCAPTCHA，可自动点一次勾选框 | `verify you are human` 等，脚本直接停 |
| 硬封禁 | 403，需等冷却 | 403/拒绝访问，换 profile 或等冷却 |
| 隔离开关 | `--no-auto-solve` | 无 |

细节见 [Google 结果判读](references/google.md) 与 [Bing 结果判读](references/bing.md)。

## 结果判读

字段、状态含义与收录率计算见 [CSV 字段与通用判读](references/csv-and-reading.md)，要点：

- `indexed_approx` 是引擎的近似统计，只用于量级判断和横向对比，不能当精确收录量
- `status=fallback` 是 Bing 特有：页面有统计行但结果全部来自无关域名。它不是"没收录"，也不是可用结论；脚本会重试，续跑时会继续查
- `status=no_results` 且 `indexed_approx=0` 才是真无收录；Bing 通常有 `There are no results for site:...` 提示，少数只显示相关搜索、没有统计行，脚本也会按无结果处理
- Google 与 Bing 的数值不能直接比大小：索引策略、统计口径和裁剪规则都不同
- 收录结构比总数更能说明问题：分页页、标签页、筛选页被大量收录而商品页/栏目页未收录，属于典型异常

## 效率与风控

- Google 限流通常按"账号 + 出口 IP"生效，不是按浏览器。换浏览器绕不过账户层限流；同一个出口下多开标签页并发，只会更快撞上验证码
- Google 实测节奏：连续查询约 38–40 次会出现一次验证码；当日累计约 170 次后升级成 403。出现 403 只能等冷却，继续点验证码属于反效果
- Google 可用组合是"可信会话 + 可信出口"：登录态 + 长期使用的浏览器可以；全新会话 + 机房 IP 换到哪个国家都不行。软封最危险：页面正常、没有验证码、结果全 0，只有 canary 能识别
- Bing 对 `count=50` 会走降级路径：同一个域名先后返回电影、数独等完全无关的结果，统计行仍是百万级。查询 URL 只保留 `?q=site:domain`
- Bing 无收录域名通常明确显示 `There are no results for site:...`，此时没有 `.sb_count`；少数只显示 "Searches you might like"、没有统计行，脚本用页面结构识别后同样写 0。两者都比降级页面可靠
- 两个引擎都不要并发多标签页；同一出口、同一会话串行跑完。批量任务的真实瓶颈是验证码处置速度，不是单次查询耗时
- 0 结果/降级默认进第二轮，不在同一个域名上隔 2 秒重试。风控型 0 结果需要更长的时间窗口；第一轮跑完其他域名后，间隔通常已有几分钟，再加 `--second-pass-wait` 的等待
- 超时、JS 异常等临时故障仍在第一轮即时重试，避免一个偶发错误让域名留到第二轮甚至丢失

## 限制与失败处理

- **验证码**：Google 状态 `captcha`，Bing 状态 `captcha`。脚本停止并保留标签页，人工处理一次后 `--resume`
- **403 封禁**：状态 `forbidden`，当前出口或会话被临时拦截；换 profile 或等冷却后再试。Google 本次只观测到"被拦→重试已恢复"的区间，解除时刻与冷却时长未知，不能当固定值
- **Bing 降级**：状态 `fallback`，先重试；连续出现时换浏览器 profile 或等一段时间，不要把它写成 0 或收录量
- **Bing 无结果但无提示**：少数页面只显示 "Searches you might like"、没有统计行；脚本用 `#b_results`、搜索框回显和空结果条目识别为 `no_results`，不会当成 `error` 反复重试
- **Google 软封禁（0 结果）**：页面正常、没有验证码，但所有 `site:` 查询都返回 `About 0 results`，连 `site:wikipedia.org` 也是 0。脚本默认先跑 canary，就是拦这种情况；canary 没过不要加 `--no-canary` 硬跑
- **同意页**：Google 状态 `consent`，处理一次 Cookie 同意后重跑
- **页面结构变化**：状态 `error` 且备注"未找到结果统计区域"，先手动查一个域名确认结果页结构是否改了
- **近似性**：`site:` 结果被裁剪，大站的真实收录量可能远高于显示值；跨越这个量级时要改用 Search Console / Webmaster Tools

## 自检

- [ ] 数据源与问题匹配：只是量级盘点，没有把 `site:` 数字说成精确收录量
- [ ] 引擎选择正确：Google 与 Bing 的数值没有混算或直接比大小
- [ ] 批量前先小样本试跑，输出 CSV 字段完整、`fallback` 没有被写成收录或 0
- [ ] 验证码或中断后先处理再 `--resume`，没有重复查询已完成域名
- [ ] 判读时区分"收录量偏低"和"收录结构异常"，收录率有站点规模作分母
- [ ] 结论标注查询日期、引擎与数据源，未用权威工具核实的部分写明是近似值

## 验证协议

- 脚本能执行 `--help` 并给出两个引擎的参数默认值与示例
- Google 单域名跑通：CSV 出现一行，`status=indexed`，`indexed_approx` 非空
- Bing 单域名跑通：CSV 出现一行，`status=indexed`，`indexed_approx` 非空
- 零收录路径跑通：给一个不存在的域名，`status=no_results`、`indexed_approx=0`
- 两轮制跑通：默认配置下不存在的域名写两行（首查+复核），最终统计只计 1 个 `no_results`；`--no-second-pass` 时只写一行
- Bing 降级路径跑通：查询结果与目标域名无关时 `status=fallback`，不被写成收录
- 异常路径跑通：给不存在的输入文件返回 1；`browse` 不可用时返回 1 并提示
- 批量续跑：重复执行 `--resume` 不重复写入已有结论的域名
