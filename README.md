<div align="center">

# 🔌 muse-connector-kit

**Muse 连接器创建通用 API**

声明式定义连接器 · 一键脚手架 · 结构校验

[![License: MIT](https://img.shields.io/github/license/plank-bbbl/muse-connector-kit)](LICENSE)
[![Stars](https://img.shields.io/github/stars/plank-bbbl/muse-connector-kit)](https://github.com/plank-bbbl/muse-connector-kit/stargazers)
[![Last Commit](https://img.shields.io/github/last-commit/plank-bbbl/muse-connector-kit)](https://github.com/plank-bbbl/muse-connector-kit/commits)
[![TypeScript](https://img.shields.io/badge/TypeScript-Bun-blue)](https://www.typescriptlang.org/)

</div>

---

给 Muse 自定义连接器用的通用工具包：用一张 endpoints 方法表声明式定义任意 REST API 连接器，自动处理请求构造、参数校验、错误映射、重试与限流；脚手架一键生成符合 Muse 规范的 `custom.<provider>/` 目录（`connector.yaml` + `CONNECTOR.md` + helper），并能校验结构与硬编码凭据。

> [!NOTE]
> 社区工具，非 Muse 官方项目。连接器目录结构与凭据流程对齐 Muse 的 custom-connector-setup 规范。

## ✨ 功能

- 🧩 **声明式客户端** — `defineConnector({ name, baseUrl, auth, endpoints })` 一张表定义整个连接器
- 🔐 **多种 auth** — `none` / `api-key`（请求头或查询参数）/ `bearer` / `basic` / `oauth`（token 占位）
- ✅ **zod 校验** — query / body / response 可选 schema，校验失败抛带 code 的 `ConnectorError`
- 🔁 **重试与限流** — 幂等请求对 429/5xx/网络错误指数退避，尊重 `Retry-After`
- 🚫 **凭据安全** — 凭据只从环境变量/安全存储读取，认证请求不跟随重定向，validate 扫描硬编码密钥
- 🛠️ **脚手架 CLI** — `create` 一键生成连接器目录，`validate` 校验结构与必填字段
- 📦 **零重依赖** — 只依赖 zod，Bun 原生 fetch

## 🚀 快速开始

```bash
git clone https://github.com/plank-bbbl/muse-connector-kit.git
cd muse-connector-kit
bun install

# 1. 脚手架生成一个连接器
bun src/cli.ts create my-service --title "My Service" \
  --base-url https://api.my-service.com --auth bearer

# 2. 编辑生成的 bin/my-service.ts 填 endpoints，然后校验
bun src/cli.ts validate ~/workspace/custom-connectors/custom.my-service

# 3. 跑自带示例（公开 API，无需凭据）
bun examples/custom.github-zen/bin/github-zen.ts zen
```

## 📖 API 参考

### defineConnector

```ts
import { defineConnector, z } from "muse-connector-kit";

const client = defineConnector({
  name: "my-service",                 // provider slug，连接器 id = custom.my-service
  title: "My Service",
  description: "Use My Service through its registered API.",
  baseUrl: "https://api.my-service.com",
  auth: { type: "bearer", env: "MY_SERVICE_API_KEY" },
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
const item = await client.call("getItem", { path: { id: "abc" } });
```

### auth 类型

| type | 说明 | 凭据来源 |
| --- | --- | --- |
| `none` | 公开 API | 无 |
| `api-key` | 请求头，如 `x-api-key: <key>` | `env` 指定环境变量 |
| `api-key-query` | 查询参数，如 `?api_key=<key>` | 同上 |
| `bearer` | `Authorization: Bearer <token>` | 同上 |
| `basic` | HTTP Basic，env 存 `user:pass` | 同上 |
| `oauth` | OAuth 占位，只读已获得的 access token 以 Bearer 发送 | 同上 |

> [!IMPORTANT]
> 凭据绝不硬编码。在 Muse 平台内，凭据应通过 `credentials.request_api_access` 安全录入，helper 以 surrogate 注入、只在批准的已注册 host 请求上换入真实凭据；本库的环境变量读取是独立运行时的兜底。不要把 key/token 写进代码、`connector.yaml`、`CONNECTOR.md`、日志或命令参数，也不要让用户在聊天里粘贴凭据。

### 错误处理

所有失败抛 `ConnectorError`，带 `code`：`unauthorized`（401/403）、`rate_limited`（429）、`http_error`、`invalid_params`、`invalid_response`、`missing_credential`、`network_error`、`timeout`，并附 `status` 与响应 `body`。

### CLI

```bash
# 生成 custom.<provider>/（connector.yaml、CONNECTOR.md、bin/<provider>.ts、.gitignore）
muse-connector create <provider> [--title 名称] [--base-url URL] \
  [--auth none|api-key|bearer|basic|oauth] [--out 目录]

# 校验：目录名、connector.yaml 必填字段与 id 一致性、模板占位符、
# CONNECTOR.md 凭据说明、bin/ 存在性、硬编码密钥扫描
muse-connector validate <custom.<provider> 目录>
```

## 🗂️ 项目结构

```
muse-connector-kit/
├── src/
│   ├── index.ts     # 通用 API 客户端（defineConnector）
│   └── cli.ts       # 脚手架 CLI（create / validate）
├── templates/       # connector.yaml / CONNECTOR.md / helper.ts 模板
└── examples/
    └── custom.github-zen/   # 完整示例：公开 API，无需凭据
```

## 🤖 给 Muse 的通用指令

仓库根目录的 [MUSE.md](MUSE.md) 是一份可直接复制给任何 Muse 的通用指令：用户要求创建/接入新连接器时，Muse 按其中流程用本仓库完成（create 脚手架 → 填 endpoints → 凭据安全录入 → validate → 实测）。

## 🤝 参与贡献

欢迎 Issue 和 Pull Request。提交前请确保：

- [ ] `bun run typecheck` 通过
- [ ] 脚手架 create + validate 实测通过
- [ ] 不引入任何真实凭据

## 📄 开源协议

[MIT License](LICENSE) © 2026 鈴木

---

<div align="center">

如果这个项目对你有帮助，点个 ⭐ Star 吧

</div>
