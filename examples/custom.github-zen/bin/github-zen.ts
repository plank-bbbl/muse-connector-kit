#!/usr/bin/env bun
/**
 * GitHub Zen 示例连接器（custom.github-zen）：公开 API，无需凭据。
 * 用法：bun github-zen.ts zen
 */
import { defineConnector, z } from "../../../src/index.ts";

const client = defineConnector({
  name: "github-zen",
  title: "GitHub Zen",
  description: "Fetch a random Zen of GitHub quote.",
  baseUrl: "https://api.github.com",
  auth: { type: "none" },
  endpoints: {
    zen: {
      method: "GET",
      path: "/zen",
      response: z.string().min(1),
      description: "随机一句 Zen of GitHub（纯文本）",
    },
    repo: {
      method: "GET",
      path: "/repos/{owner}/{repo}",
      response: z.object({
        full_name: z.string(),
        stargazers_count: z.number(),
        license: z.object({ spdx_id: z.string() }).nullable(),
      }),
      description: "查公开仓库信息",
    },
  },
});

const [endpoint, paramsJson] = process.argv.slice(2);
if (!endpoint) {
  console.error("用法: bun github-zen.ts <zen|repo> [params-json]");
  process.exit(1);
}
try {
  const result = await client.call(
    endpoint as keyof typeof client.def.endpoints,
    paramsJson ? JSON.parse(paramsJson) : {},
  );
  console.log(typeof result === "string" ? result : JSON.stringify(result, null, 2));
} catch (err) {
  console.error(err instanceof Error ? `${err.name}: ${err.message}` : err);
  process.exit(1);
}
