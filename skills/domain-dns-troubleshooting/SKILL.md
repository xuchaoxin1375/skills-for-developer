---
name: domain-dns-troubleshooting
description: >
  排查域名站点无法访问、robots.txt 打不开、域名解析失败、NS 被重置、域名内部转移后失效，或 Cloudflare zone 显示 active 但公网解析不对；
  区分注册商委派、Cloudflare 缓存状态、本地与代理 DNS 缓存、源站地域拦截和拨测误判。
  纯域名可用性查询归 domain-availability-check，代理与镜像选路归 network-access。
---

## 适用范围

- 适用：域名仍在注册有效期、注册商状态正常，但站点或 `robots.txt` 无法访问、NS 与预期不符、Cloudflare zone 状态与公网委派不一致、内部转移后解析失效，或需要确认恢复结果。
- 不适用：域名可注册性与批量 WHOIS/RDAP 查询（转 `domain-availability-check`）、纯代理节点与镜像选路（转 `network-access`）、应用代码或 nginx 配置开发（在项目文档中处理）。
- 原则：按“注册商委派 → Cloudflare zone → 本地/代理 DNS 缓存 → 源站与安全策略 → 拨测结论”分层定位，不只凭 Cloudflare zone `active` 或单个拨测结论判断站点正常。

## 最短排查路径

1. **确认公网委派与解析**：用 `nslookup -type=NS <domain> 1.1.1.1`、`nslookup -type=NS <domain> 8.8.8.8` 和注册局权威查询（如 `.com` 用 `a.gtld-servers.net`）核对当前 NS；用 RDAP/WHOIS 核对状态、到期时间、最后更新时间和 nameserver；再查 apex `A` 与 `www` `A`。若公网 NS 是注册商默认 NS（如 `ns1/2/3.openprovider.*`）而非 Cloudflare 分配的 NS，且 apex 只有 SOA、`www` 为 NXDOMAIN，优先判断为委派被重置，不是域名过期或未备案。
2. **查注册商原始详情与账号归属**：OpenProvider 等注册商在内部转移后会保留 `type=INTERNAL_TRANSFER`、`ns_group`、`order_date`、`active_date`、`last_changed`、`reseller_id` 等字段；内部转移会把 NS 重置为账号默认 NS 组（如 `dns-openprovider`），覆盖原自定义 NS，即使域名状态仍为 `ACT`。看到这些字段时确认域名是否已转入新账号，并检查同账号/同批次是否有其他域名一起被转移。
3. **核对 Cloudflare zone 与公网委派**：查询 CF API zone 详情的 `status`、`name_servers`、`original_name_servers` 与 DNS 记录。`status=active` 是激活后的缓存状态，外部重置 NS 后仍可能保持 `active`，不能单独证明当前委派正确；若 zone 与 DNS 记录完整，不需要重建 zone，只需把注册商侧 NS 恢复为该 zone 分配的 NS 对。
4. **恢复 NS 并逐层验证**：在域名当前所在注册商账号写入该 zone 分配的 NS；每个 zone 的 NS 可能不同，不要套用统一默认值。带 `ns_group` 的 OpenProvider 域名需先清空 `ns_group` 再提交 `name_servers`，写后回读详情确认。验证顺序为注册商回读 → RDAP/注册局权威 → `1.1.1.1`/`8.8.8.8` → 海外出口实际访问；只修一个域名前先确认同批受影响范围。
5. **排除本地/代理 DNS 缓存与访问路径问题**：系统 DNS、代理（如 mihomo/Clash）和不同 DoH 解析器的缓存 TTL 可能不同，注册局与公共递归已更新时本机、代理或某个国内 DoH 仍可能返回旧 NS。刷新系统 DNS 与代理缓存（mihomo 回环控制 API 的 `/cache/dns/flush`、`/cache/fakeip/flush`），等待上游 TTL 过期或换解析器/出口复核。用海外出口或真实浏览器验收；`curl` 默认 UA 可能被源站 WAF 返回 444（CF 对外表现为 520），源站按 `CF-IPCountry` 配置的国家拦截也会让国内直连表现为 520，这些属于访问策略而非 NS 未恢复；调整源站拦截策略前先征得用户确认。

## 拨测与监控误判

- 代理出口可能把 `NXDOMAIN` 或无法解析的主机表现为 HTTP 502。基础探测（只发 HEAD、成功时不查 DNS）配合 `any_http` 标准（任意 HTTP 响应即正常）会把 502 判为正常，只留 `probe_path_http_error` 原因提示，不能证明域名可用。
- 需要发现解析或委派故障时，使用严格标准（仅 HTTP 200 正常，其余判 HTTP 状态异常）或先查 DoH 的进阶探测方式；看到 5xx 提示或 DNS 状态为“未查询/跳过”时人工复核公开 NS/RDAP。

## 自检

- [ ] 是否用注册局权威/RDAP 和至少两个公共递归核对 NS，而不是只看 Cloudflare zone `status`？
- [ ] 是否检查注册商原始字段中的 `INTERNAL_TRANSFER`、`ns_group` 与变更时间，并确认同批受影响域名？
- [ ] 恢复后是否回读注册商，并核对公共 NS 与海外出口实际访问？
- [ ] 是否区分 DNS 缓存、源站地域拦截、默认 UA 拦截和拨测误判，而不是把 520 或 `ok` 当作唯一结论？
