# 通用 Muse 指令：用 muse-connector-kit 创建连接器

> 把这份文件复制给任何 Muse（或放进工作区让 Muse 读取）。当用户要求「接入某个服务 / 创建连接器 / 给某 API 做连接器」时，按下面流程用本仓库的通用 API 完成，不要从零手写请求代码。

仓库：https://github.com/plank-bbbl/muse-connector-kit（MIT，社区工具，非 Muse 官方）

## 什么时候用

- 用户想让 Muse 连接一个没有现成连接器的服务/API（REST 为主）。
- 已有连接器能覆盖的，先用已有连接器，不要重复造。
- 只有网页、没有 API 的服务不适用本流程，改走浏览器。

## 流程（照顺序做）

### 1. 先查 API 文档，不要猜

- 找该服务的官方 API 文档：base URL、auth 方式（api-key / bearer / basic / oauth / 无）、要用到的 endpoints（方法、路径、参数、响应结构）、限流规则。
- 文档查不到的字段不要编造；先用公开端点实测，或明确告诉用户缺什么。

### 2. 脚手架生成连接器目录

```bash
git clone https://github.com/plank-bbbl/muse-connector-kit.git
cd muse-connector-kit && bun install

bun src/cli.ts create <provider> --title "<服务名>" \
  --base-url https://api.<provider>.com --auth bearer
# auth 取值：none | api-key | bearer | basic | oauth
# 默认生成到 ~/workspace/custom-connectors/custom.<provider>/，已存在时拒绝覆盖
```

生成物：`connector.yaml`、`CONNECTOR.md`、`bin/<provider>.ts`、`.gitignore`。目录名必须是 `custom.<provider>`，provider 用小写连字符 slug。

### 3. 填 endpoints（声明式，不要手写 fetch）

编辑生成的 `bin/<provider>.ts`，用 `defineConnector` 一张表定义：

```ts
import { defineConnector, z } from "muse-connector-kit";

const client = defineConnector({
  name: "<provider>",
  title: "<服务名>",
  description: "Use <服务名> through its registered API.",
  baseUrl: "https://api.<provider>.com",
  auth: { type: "bearer", env: "<PROVIDER>_API_KEY" },
  endpoints: {
    listItems: {
      method: "GET",
      path: "/v1/items",
      query: z.object({ page: z.number().optional() }).optional(),
      response: z.object({ items: z.array(z.object({ id: z.string() })) }),
    },
    getItem: { method: "GET", path: "/v1/items/{id}" },
    createItem: {
      method: "POST",
      path: "/v1/items",
      body: z.object({ name: z.string() }),
    },
  },
});

const page = await client.call("listItems", { query: { page: 1 } });
```

要点：

- 只声明用户真正需要的 endpoints，不要把整个 API 全抄进来。
- query / body / response 能写 zod schema 就写，校验失败会抛带 `code` 的 `ConnectorError`。
- 写操作（POST/PUT/DELETE 等）默认不重试；只有幂等请求自动对 429/5xx 退避重试。
- 同步补全 `CONNECTOR.md`：连接步骤、可用操作清单、参数说明、限制（限流、分页、地域等），写清每个操作是读还是写。

### 4. 凭据：只走安全录入，绝不硬编码

- 需要 API key/token 时，用平台的 `credentials.request_api_access` 让用户在安全页面录入；helper 以 surrogate 注入，只在批准的已注册 host 请求上换入真实凭据。
- **禁止**：让用户在聊天里粘贴凭据；把 key/token 写进代码、`connector.yaml`、`CONNECTOR.md`、日志、命令参数或提交记录；把凭据值复述给用户或写进记忆。
- 独立运行时（脱离 Muse 平台）凭据只从环境变量读（`auth.env` 指定的变量名），这只是兜底，不是平台内的正式路径。
- 认证请求不跟随重定向；凭据只发往注册的 base URL host，不要把凭据带到其他域名。

### 5. 校验

```bash
bun src/cli.ts validate ~/workspace/custom-connectors/custom.<provider>
```

validate 检查：目录名、`connector.yaml` 必填字段与 id 一致性、模板占位符残留、`CONNECTOR.md` 凭据说明、`bin/` 存在性、硬编码密钥扫描。全部通过才算结构合格；报错逐条修，不要跳过。

### 6. 实测（没测过不许说完成）

- 先跑一个只读 endpoint 真实请求，确认返回结构和 zod schema 对得上。
- 写操作先确认目标和影响，得到用户同意再实测；能用测试数据就不用真实数据。
- 测 401/403（凭据问题）、429（限流）时错误码是否正确映射（`unauthorized` / `rate_limited` 等）。
- 汇报时说清：测了哪个 endpoint、返回什么、哪些没测（如写操作未实测）。

## 目录规范

```
~/workspace/custom-connectors/
└── custom.<provider>/
    ├── connector.yaml   # 连接器元信息（id 必须与目录名一致）
    ├── CONNECTOR.md     # 给 Muse 读的连接与使用说明
    ├── bin/
    │   └── <provider>.ts  # helper：defineConnector 定义 + CLI 入口
    └── .gitignore       # 排除凭据与本地状态
```

## 禁止事项

- ❌ 硬编码或在聊天里索取/复述任何凭据
- ❌ 凭据发往未注册的 host，或跟随认证请求的重定向
- ❌ 没查文档就编造 endpoint、参数或响应字段
- ❌ validate 没过、没实测就声称连接器可用
- ❌ 用连接器绕过服务条款：批量抓取、绕过限流/付费墙、冒充他人账号
- ❌ 把用户数据发到任务不需要的第三方

## 完成标准

`create` 生成 → endpoints 填好 → `CONNECTOR.md` 写全 → 凭据走安全录入 → `validate` 通过 → 只读 endpoint 实测成功 → 向用户汇报连接器 id、可用操作和未测项。
