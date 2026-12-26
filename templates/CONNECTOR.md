# {{title}}

- `custom.{{provider}}` 通过 {{title}} 的 REST API 连接 Muse，调用域名为 `{{host}}`。

- Helper 位于 `~/workspace/custom-connectors/custom.{{provider}}/bin/{{provider}}.ts`，用 muse-connector-kit 通用客户端声明式定义 endpoints。

## Connect

- 凭据通过 `credentials.request_api_access` 安全录入，不要让用户在聊天里粘贴 key。注册细节如下，重连时复用：

```json
{
  "provider": "{{provider}}",
  "auth_scheme": "{{authScheme}}",
  "placement": "{{placement}}",
  "api_hosts": ["{{host}}"]
}
```

- 第一次使用前先跑一个无害的只读操作证明连通：

```text
bun ~/workspace/custom-connectors/custom.{{provider}}/bin/{{provider}}.ts <read-command>
```

## Credentials

- 注册连接持有凭据。在 Muse 内，helper 通过 surrogate 注入凭据，Muse 只在批准的、发往已注册 host 的请求上换入真实凭据。独立运行时，凭据只从环境变量 `{{envVar}}` 读取。

- 永远不要把 key、token、密码、cookie 写进本文档、helper、命令参数、环境变量文件或日志。不要让用户在聊天里粘贴凭据。

- 认证请求保持不跟随重定向。

- 遇到 401 或 403，先检查请求本身。确认 helper 带上了凭据、host 已注册、placement 和 scopes 匹配。

- 只有带凭据的请求仍被拒绝时，才用上面的细节加 `"reconnect": true` 重新调用 `credentials.request_api_access`。

## 操作

- 在这里逐个记录已验证的操作：命令、必填输入、输出字段、要保留的 ID、分页方式，并标明读还是写。未实测的操作标为未实测。

```text
bun ~/workspace/custom-connectors/custom.{{provider}}/bin/{{provider}}.ts <command>
```

## Recover from errors

- 401/403 表示凭据或权限问题。先按 Credentials 一节检查，不要盲目重试。

- 429 表示限流。通用客户端对幂等请求自动退避重试，非幂等请求直接报错。

- 写操作失败或超时后，先用只读操作确认当前状态再重试，第一次请求可能已经成功。

## Limits

- 在这里写清这个连接器做不到什么、服务商文档化的限额、以及未验证的事项。

## Related skills

- Use `muse.skill_search` to find other skills and `muse.connector_search` to find other connectors.
