# cf-api

- `/ip`、`/ip/` 和 `/api/ip` 查询访问者自己的 IP 信息，数据来自 Cloudflare。
- `/ip/<地址>` 查询指定的公网 IPv4 或 IPv6，数据来自 [IP.SB](https://ip.sb/api/)。

示例

- https://api.r3tr0young.win/ip/8.8.8.8
- https://api.r3tr0young.win/ip/2606:4700:4700::1111

两个接口使用相同的 JSON 字段。数据源缺省的地理字段返回空字符串。无效地址返回 `400`，查不到 IP 信息时返回 `404`，上游限流时返回 `429`，上游服务异常时返回 `502`。
