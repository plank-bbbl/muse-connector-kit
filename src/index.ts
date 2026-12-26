/**
 * muse-connector-kit — 通用 API 客户端
 *
 * 声明式定义一个连接器（名称、baseUrl、auth、endpoints 方法表），
 * 自动生成请求、参数校验、错误映射、重试/限流处理。
 *
 * 凭据规则（重要）：
 * - 凭据只从环境变量读取（auth.env 指定变量名），绝不硬编码进代码。
 * - 在 Muse 平台内使用时，凭据应走 credentials.request_api_access
 *   安全录入，helper 通过 surrogate 注入；本库的 env 读取是独立运行时的兜底。
 * - 不要把 key/token 写进 connector.yaml、CONNECTOR.md、日志或命令参数。
 */
import { z } from "zod";

export { z };

export type AuthConfig =
  | { type: "none" }
  /** API key 放请求头，如 x-api-key: <key> */
  | { type: "api-key"; header: string; env: string }
  /** API key 放查询参数，如 ?api_key=<key> */
  | { type: "api-key-query"; param: string; env: string }
  /** Authorization: Bearer <token> */
  | { type: "bearer"; env: string }
  /** HTTP Basic，env 里存 "user:pass" */
  | { type: "basic"; env: string }
  /**
   * OAuth 2.0 占位：本库不做授权流程，只从 env 读取已获得的 access token
   * 并以 Bearer 方式发送。授权流程请走 Muse 的 credentials.request_api_access
   * 或服务商官方 SDK。
   */
  | { type: "oauth"; env: string; scopes?: string[] };

export interface EndpointDef {
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  /** 路径模板，如 "/v1/items/{id}"，{name} 从 params.path 取 */
  path: string;
  /** 查询参数校验（zod），可选 */
  query?: z.ZodType;
  /** 请求体校验（zod），可选 */
  body?: z.ZodType;
  /** 响应校验（zod），可选；校验失败抛 ConnectorError(code=invalid_response) */
  response?: z.ZodType;
  /** 是否幂等：只有幂等请求才自动重试。默认 GET/PUT/DELETE 为 true */
  idempotent?: boolean;
  description?: string;
}

export interface ConnectorDef<E extends Record<string, EndpointDef>> {
  /** provider slug，小写，如 "github"；连接器 id 为 custom.<name> */
  name: string;
  title: string;
  description: string;
  baseUrl: string;
  auth: AuthConfig;
  endpoints: E;
  /** 默认请求头 */
  headers?: Record<string, string>;
  /** 超时毫秒，默认 30000 */
  timeoutMs?: number;
  /** 最大重试次数（仅幂等请求、429/5xx/网络错误），默认 2 */
  maxRetries?: number;
}

export class ConnectorError extends Error {
  code:
    | "http_error"
    | "rate_limited"
    | "unauthorized"
    | "invalid_params"
    | "invalid_response"
    | "missing_credential"
    | "network_error"
    | "timeout";
  status?: number;
  body?: unknown;
  constructor(
    code: ConnectorError["code"],
    message: string,
    opts?: { status?: number; body?: unknown },
  ) {
    super(message);
    this.name = "ConnectorError";
    this.code = code;
    this.status = opts?.status;
    this.body = opts?.body;
  }
}

export interface CallParams {
  path?: Record<string, string | number>;
  query?: Record<string, unknown>;
  body?: unknown;
  headers?: Record<string, string>;
}

function readCredential(auth: AuthConfig): string | null {
  if (auth.type === "none") return null;
  const value = process.env[auth.env];
  if (!value) {
    throw new ConnectorError(
      "missing_credential",
      `环境变量 ${auth.env} 未设置。凭据只从环境变量/安全存储读取，不要硬编码。` +
        `在 Muse 内请用 credentials.request_api_access 安全录入。`,
    );
  }
  return value;
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

export function defineConnector<E extends Record<string, EndpointDef>>(
  def: ConnectorDef<E>,
) {
  const base = def.baseUrl.replace(/\/+$/, "");
  const timeoutMs = def.timeoutMs ?? 30_000;
  const maxRetries = def.maxRetries ?? 2;

  async function call<K extends keyof E & string>(
    endpoint: K,
    params: CallParams = {},
  ): Promise<unknown> {
    const ep = def.endpoints[endpoint];
    if (!ep) {
      throw new ConnectorError("invalid_params", `未知 endpoint: ${endpoint}`);
    }

    // 参数校验
    if (ep.query && params.query !== undefined) {
      const r = ep.query.safeParse(params.query);
      if (!r.success)
        throw new ConnectorError(
          "invalid_params",
          `query 校验失败: ${r.error.message}`,
        );
    }
    if (ep.body && params.body !== undefined) {
      const r = ep.body.safeParse(params.body);
      if (!r.success)
        throw new ConnectorError(
          "invalid_params",
          `body 校验失败: ${r.error.message}`,
        );
    }

    // 路径模板
    const path = ep.path.replace(/\{(\w+)\}/g, (_, key) => {
      const v = params.path?.[key];
      if (v === undefined)
        throw new ConnectorError("invalid_params", `缺少路径参数: ${key}`);
      return encodeURIComponent(String(v));
    });

    const url = new URL(base + path);
    for (const [k, v] of Object.entries(params.query ?? {})) {
      if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
    }

    const headers: Record<string, string> = {
      accept: "application/json",
      "user-agent": `muse-connector-kit/${def.name}`,
      ...def.headers,
      ...params.headers,
    };

    const credential = readCredential(def.auth);
    if (credential !== null) {
      switch (def.auth.type) {
        case "api-key":
          headers[def.auth.header] = credential;
          break;
        case "api-key-query":
          url.searchParams.set(def.auth.param, credential);
          break;
        case "bearer":
        case "oauth":
          headers.authorization = `Bearer ${credential}`;
          break;
        case "basic":
          headers.authorization =
            "Basic " + Buffer.from(credential).toString("base64");
          break;
      }
    }

    const idempotent =
      ep.idempotent ?? ["GET", "PUT", "DELETE"].includes(ep.method);
    let attempt = 0;

    for (;;) {
      attempt++;
      let res: Response;
      try {
        res = await fetch(url, {
          method: ep.method,
          headers:
            params.body !== undefined
              ? { "content-type": "application/json", ...headers }
              : headers,
          body:
            params.body !== undefined ? JSON.stringify(params.body) : undefined,
          redirect: "manual", // 认证请求不跟随重定向，避免凭据外泄到其他 host
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (err) {
        const isTimeout =
          err instanceof Error && err.name === "TimeoutError";
        if (idempotent && attempt <= maxRetries) {
          await sleep(500 * 2 ** (attempt - 1));
          continue;
        }
        throw new ConnectorError(
          isTimeout ? "timeout" : "network_error",
          `${ep.method} ${url.pathname} 请求失败: ${err instanceof Error ? err.message : String(err)}`,
        );
      }

      const text = await res.text();
      let data: unknown = text;
      try {
        data = JSON.parse(text);
      } catch {
        /* 非 JSON 响应按文本返回 */
      }

      if (res.ok) {
        if (ep.response) {
          const r = ep.response.safeParse(data);
          if (!r.success)
            throw new ConnectorError(
              "invalid_response",
              `响应校验失败: ${r.error.message}`,
              { status: res.status, body: data },
            );
          return r.data;
        }
        return data;
      }

      // 错误映射 + 重试/限流
      const retryable = res.status === 429 || res.status >= 500;
      if (retryable && idempotent && attempt <= maxRetries) {
        const retryAfter = Number(res.headers.get("retry-after"));
        await sleep(
          Number.isFinite(retryAfter) && retryAfter > 0
            ? Math.min(retryAfter * 1000, 30_000)
            : 500 * 2 ** (attempt - 1),
        );
        continue;
      }
      if (res.status === 401 || res.status === 403) {
        throw new ConnectorError(
          "unauthorized",
          `${res.status} 未授权：检查凭据是否已录入、placement 与 scopes 是否匹配，不要直接重试。`,
          { status: res.status, body: data },
        );
      }
      if (res.status === 429) {
        throw new ConnectorError("rate_limited", "429 触发限流，稍后再试。", {
          status: 429,
          body: data,
        });
      }
      throw new ConnectorError(
        "http_error",
        `${ep.method} ${url.pathname} 返回 ${res.status}`,
        { status: res.status, body: data },
      );
    }
  }

  return { def, call };
}

export type ConnectorClient<E extends Record<string, EndpointDef>> = ReturnType<
  typeof defineConnector<E>
>;
