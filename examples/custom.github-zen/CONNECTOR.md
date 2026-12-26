# GitHub Zen

- `custom.github-zen` 通过 GitHub 公开 REST API 获取 Zen of GitHub 名言和公开仓库信息，调用域名为 `api.github.com`。公开 API 无需凭据，不需要 `credentials.request_api_access`。

- Helper 位于 `~/workspace/custom-connectors/custom.github-zen/bin/github-zen.ts`，用 muse-connector-kit 通用客户端声明式定义 endpoints。

## Connect

- 无需连接步骤。先跑只读操作证明连通：

```text
bun ~/workspace/custom-connectors/custom.github-zen/bin/github-zen.ts zen
```

## Credentials

- 本连接器不使用任何凭据。不要把 key、token 写进本文档或 helper。

- 未认证请求受 GitHub 限流（60 次/小时/IP）。需要更高限额时，按 muse-connector-kit 的 bearer 方式加 token，凭据走安全录入。

## Zen 名言

- 随机返回一句 Zen of GitHub，纯文本。只读。

```text
bun ~/workspace/custom-connectors/custom.github-zen/bin/github-zen.ts zen
```

## 查公开仓库

- 输入 owner 和 repo，输出 full_name、stargazers_count、license.spdx_id。只读。

```text
bun ~/workspace/custom-connectors/custom.github-zen/bin/github-zen.ts repo '{"path":{"owner":"plank-bbbl","repo":"bili-shortlink"}}'
```

## Recover from errors

- 403 且 body 提示 rate limit 表示未认证限流。等限流窗口恢复或加 token，不要高频重试。

## Limits

- 只能读公开数据。私有仓库、写操作需要带凭据的连接器。

## Related skills

- Use `muse.skill_search` to find other skills and `muse.connector_search` to find other connectors.
