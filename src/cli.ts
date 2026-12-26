#!/usr/bin/env bun
/**
 * muse-connector 脚手架 CLI
 *
 *   muse-connector create <provider> [--title 名称] [--base-url https://api.example.com]
 *                    [--auth none|api-key|bearer|basic|oauth] [--out 目录]
 *   muse-connector validate <custom.<provider> 目录>
 *
 * create 生成 custom.<provider>/（connector.yaml、CONNECTOR.md、bin/<provider>.ts、.gitignore），
 * 默认输出到 ~/workspace/custom-connectors/，已存在则拒绝覆盖。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join, resolve } from "node:path";

const templatesDir = join(import.meta.dir, "..", "templates");

function fail(msg: string): never {
  console.error(`error: ${msg}`);
  process.exit(1);
}

function fill(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k] ?? `{{${k}}}`);
}

function parseFlags(args: string[]): Record<string, string> {
  const flags: Record<string, string> = {};
  for (let i = 0; i < args.length; i++) {
    if (args[i].startsWith("--")) flags[args[i].slice(2)] = args[++i] ?? "";
  }
  return flags;
}

const AUTH_PRESETS: Record<
  string,
  { scheme: string; placement: string; config: (env: string) => string }
> = {
  none: {
    scheme: "none",
    placement: "none",
    config: () => `{ type: "none" }`,
  },
  "api-key": {
    scheme: "api_key",
    placement: "custom_header:x-api-key",
    config: (env) => `{ type: "api-key", header: "x-api-key", env: "${env}" }`,
  },
  bearer: {
    scheme: "api_key",
    placement: "bearer_header",
    config: (env) => `{ type: "bearer", env: "${env}" }`,
  },
  basic: {
    scheme: "api_key",
    placement: "bearer_header",
    config: (env) => `{ type: "basic", env: "${env}" }`,
  },
  oauth: {
    scheme: "oauth2_code",
    placement: "bearer_header",
    config: (env) => `{ type: "oauth", env: "${env}" }`,
  },
};

function create(provider: string, flags: Record<string, string>) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(provider))
    fail("provider 必须是小写 slug，如 github、my-service");
  const authName = flags.auth ?? "api-key";
  const preset = AUTH_PRESETS[authName];
  if (!preset)
    fail(`--auth 只支持 ${Object.keys(AUTH_PRESETS).join("|")}`);

  const baseUrl = (flags["base-url"] ?? `https://api.${provider}.com`).replace(
    /\/+$/,
    "",
  );
  let host: string;
  try {
    host = new URL(baseUrl).hostname;
  } catch {
    fail(`--base-url 不是合法 URL: ${baseUrl}`);
  }
  const title =
    flags.title ??
    provider.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  const envVar = provider.toUpperCase().replace(/-/g, "_") + "_API_KEY";

  const outRoot =
    flags.out ?? join(homedir(), "workspace", "custom-connectors");
  const dir = join(resolve(outRoot), `custom.${provider}`);
  if (existsSync(dir)) fail(`${dir} 已存在，拒绝覆盖`);

  const vars: Record<string, string> = {
    provider,
    title,
    description: `Use ${title} through its registered API.`,
    requireAuth: authName === "none" ? "false" : "true",
    host,
    baseUrl,
    authScheme: preset.scheme,
    placement: preset.placement,
    envVar,
    authConfig: preset.config(envVar),
  };

  mkdirSync(join(dir, "bin"), { recursive: true });
  for (const [tpl, dest] of [
    ["connector.yaml", "connector.yaml"],
    ["CONNECTOR.md", "CONNECTOR.md"],
    ["helper.ts", join("bin", `${provider}.ts`)],
  ] as const) {
    writeFileSync(
      join(dir, dest),
      fill(readFileSync(join(templatesDir, tpl), "utf8"), vars),
    );
  }
  writeFileSync(
    join(dir, ".gitignore"),
    "node_modules/\n.env\n*.log\napp.db\n",
  );

  console.log(`已生成 ${dir}`);
  console.log("下一步：");
  console.log(`  1. 编辑 bin/${provider}.ts 填 endpoints`);
  console.log(
    authName === "none"
      ? "  2. 公开 API 无需凭据，直接跑 helper 验证"
      : `  2. 在 Muse 内用 credentials.request_api_access 录入凭据（provider=${provider}, api_hosts=[${host}]）；独立运行则设环境变量 ${envVar}`,
  );
  console.log(`  3. muse-connector validate ${dir}`);
}

const SECRET_PATTERNS: [RegExp, string][] = [
  [/\bsk-[A-Za-z0-9]{16,}\b/, "疑似 OpenAI 风格密钥"],
  [/\bghp_[A-Za-z0-9]{20,}\b/, "疑似 GitHub token"],
  [/\bAKIA[0-9A-Z]{16}\b/, "疑似 AWS access key"],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, "私钥"],
  [/(api[_-]?key|secret|token|password)\s*[:=]\s*["'][^"']{8,}["']/i, "疑似硬编码凭据"],
];

function validate(dirArg: string) {
  const dir = resolve(dirArg);
  const problems: string[] = [];
  const folder = basename(dir);
  if (!folder.startsWith("custom."))
    problems.push(`目录名应为 custom.<provider>，实际 ${folder}`);
  const provider = folder.replace(/^custom\./, "");

  const yamlPath = join(dir, "connector.yaml");
  if (!existsSync(yamlPath)) problems.push("缺 connector.yaml");
  else {
    const yaml = readFileSync(yamlPath, "utf8");
    for (const field of ["id", "title", "description", "include_in_prompt", "require_auth"]) {
      if (!new RegExp(`^${field}:`, "m").test(yaml))
        problems.push(`connector.yaml 缺字段 ${field}`);
    }
    const id = yaml.match(/^id:\s*"?([^"\n]+)"?/m)?.[1]?.trim();
    if (id && id !== folder)
      problems.push(`connector.yaml id (${id}) 与目录名 (${folder}) 不一致`);
    if (yaml.includes("{{")) problems.push("connector.yaml 还有未填的模板占位符");
  }

  const mdPath = join(dir, "CONNECTOR.md");
  if (!existsSync(mdPath)) problems.push("缺 CONNECTOR.md");
  else {
    const md = readFileSync(mdPath, "utf8");
    if (md.includes("{{")) problems.push("CONNECTOR.md 还有未填的模板占位符");
    if (!md.includes("credentials.request_api_access") && !md.includes("无需凭据"))
      problems.push("CONNECTOR.md 未写凭据录入方式（credentials.request_api_access）");
  }

  if (!existsSync(join(dir, "bin")))
    problems.push("缺 bin/ helper 目录");

  // 密钥扫描
  const { execSync } = require("node:child_process") as typeof import("node:child_process");
  let files: string[] = [];
  try {
    files = execSync(`find ${JSON.stringify(dir)} -type f -not -path '*/node_modules/*'`, {
      encoding: "utf8",
    }).trim().split("\n").filter(Boolean);
  } catch { /* ignore */ }
  for (const f of files) {
    let content: string;
    try { content = readFileSync(f, "utf8"); } catch { continue; }
    for (const [re, label] of SECRET_PATTERNS) {
      if (re.test(content)) problems.push(`${f} ${label}，凭据不许进仓库`);
    }
  }

  if (problems.length) {
    console.error(`校验失败 custom.${provider}：`);
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  }
  console.log(`校验通过 custom.${provider}（结构、必填字段、无硬编码凭据）`);
}

const [cmd, arg, ...rest] = process.argv.slice(2);
if (cmd === "create" && arg) create(arg, parseFlags(rest));
else if (cmd === "validate" && arg) validate(arg);
else {
  console.log(`用法:
  muse-connector create <provider> [--title 名称] [--base-url URL] [--auth none|api-key|bearer|basic|oauth] [--out 目录]
  muse-connector validate <custom.<provider> 目录>`);
  process.exit(cmd ? 1 : 0);
}
