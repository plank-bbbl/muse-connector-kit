#!/usr/bin/env bun
/**
 * {{title}} 连接器 helper（custom.{{provider}}）
 *
 * 用法：bun {{provider}}.ts <endpoint> ['{"path":{},"query":{},"body":{}}']
 *
 * 凭据只从环境变量 {{envVar}} 读取（独立运行时）；在 Muse 内应走
 * credentials.request_api_access 安全录入 + surrogate 注入。
 * 绝不要把 key/token 硬编码进本文件。
 */
import { defineConnector, z } from "muse-connector-kit";

const client = defineConnector({
  name: "{{provider}}",
  title: "{{title}}",
  description: "{{description}}",
  baseUrl: "{{baseUrl}}",
  auth: {{authConfig}},
  endpoints: {
    // TODO: 按服务商 API 文档填 endpoints，示例：
    // listItems: {
    //   method: "GET",
    //   path: "/v1/items",
    //   query: z.object({ page: z.number().optional() }).optional(),
    //   description: "列出条目",
    // },
    ping: { method: "GET", path: "/", description: "连通性检查（按实际 API 修改）" },
  },
});

const [endpoint, paramsJson] = process.argv.slice(2);
if (!endpoint) {
  console.error(
    "用法: bun {{provider}}.ts <endpoint> [params-json]\n可用 endpoints: " +
      Object.keys(client.def.endpoints).join(", "),
  );
  process.exit(1);
}

try {
  const result = await client.call(
    endpoint as keyof typeof client.def.endpoints,
    paramsJson ? JSON.parse(paramsJson) : {},
  );
  console.log(JSON.stringify(result, null, 2));
} catch (err) {
  console.error(err instanceof Error ? `${err.name}: ${err.message}` : err);
  process.exit(1);
}
