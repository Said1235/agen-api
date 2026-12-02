import { randomUUID } from "node:crypto";
import { NETWORK } from "../config";
import { ContractError } from "../contracts/errors";
import { ParseError } from "../contracts/parse";
import { serverConfig } from "./env";

export type ApiErrorCode =
  | "VALIDATION_ERROR" | "INVALID_JSON" | "PAYLOAD_TOO_LARGE" | "NOT_FOUND" | "METHOD_NOT_ALLOWED"
  | "FORBIDDEN" | "INVALID_STATE" | "HASH_MISMATCH" | "UNPROCESSABLE"
  | "SIGNATURE_INVALID" | "INSUFFICIENT_FUNDS" | "FEES_MISSING"
  | "RPC_UNAVAILABLE" | "UPSTREAM_ERROR" | "TRANSACTION_PENDING" | "CONSENSUS_UNDETERMINED" | "EXECUTION_FAILED"
  | "CONFIGURATION_ERROR" | "RELAY_DISABLED" | "INTERNAL_ERROR";

export const ERROR_STATUS: Record<ApiErrorCode, number> = {
  VALIDATION_ERROR: 400, INVALID_JSON: 400, PAYLOAD_TOO_LARGE: 413, NOT_FOUND: 404, METHOD_NOT_ALLOWED: 405,
  FORBIDDEN: 403, INVALID_STATE: 409, HASH_MISMATCH: 422, UNPROCESSABLE: 422,
  SIGNATURE_INVALID: 422, INSUFFICIENT_FUNDS: 402, FEES_MISSING: 422,
  RPC_UNAVAILABLE: 503, UPSTREAM_ERROR: 502, TRANSACTION_PENDING: 202, CONSENSUS_UNDETERMINED: 200, EXECUTION_FAILED: 200,
  CONFIGURATION_ERROR: 503, RELAY_DISABLED: 403, INTERNAL_ERROR: 500,
};

export interface FieldIssue { path: string; message: string }

export class ApiError extends Error {
  constructor(public readonly code: ApiErrorCode, message: string, public readonly details?: FieldIssue[] | Record<string, unknown>) {
    super(message);
    this.name = "ApiError";
  }
  get status(): number { return ERROR_STATUS[this.code]; }
}

/** Maps any thrown value to a safe public error. Raw internals are never exposed. */
export function toApiError(err: unknown): ApiError {
  if (err instanceof ApiError) return err;
  if (err instanceof ContractError) {
    const m: Partial<Record<string, ApiErrorCode>> = {
      NOT_FOUND: "NOT_FOUND", UNAUTHORIZED: "FORBIDDEN", INVALID_STATE: "INVALID_STATE", HASH_MISMATCH: "HASH_MISMATCH",
      INVALID_INPUT: "VALIDATION_ERROR", INVALID_JSON: "VALIDATION_ERROR", INPUT_TOO_LARGE: "VALIDATION_ERROR", DUPLICATE_ID: "VALIDATION_ERROR",
      DUPLICATE_EVIDENCE: "VALIDATION_ERROR", UNKNOWN_CRITERION: "VALIDATION_ERROR", ALREADY_EXISTS: "INVALID_STATE",
      INSUFFICIENT_FUNDS: "INSUFFICIENT_FUNDS", FEES_MISSING: "FEES_MISSING", NETWORK: "RPC_UNAVAILABLE", LLM_ERROR: "EXECUTION_FAILED",
    };
    const code = m[err.code] ?? "UPSTREAM_ERROR";
    // Contract business-rule texts ("[EXPECTED] CODE: detail") are safe and useful; nothing else is forwarded.
    const safe = /^\[(EXPECTED|LLM_ERROR)\][^\n]{0,200}/.exec(err.raw)?.[0];
    return new ApiError(code, safe ?? err.message);
  }
  if (err instanceof ParseError) return new ApiError("UPSTREAM_ERROR", "The contract returned an unexpected response shape.");
  return new ApiError("INTERNAL_ERROR", "Unexpected error.");
}

export interface Ctx {
  req: Request;
  url: URL;
  params: Record<string, string>;
  requestId: string;
}

function corsHeaders(req: Request): Record<string, string> {
  const { corsOrigins } = serverConfig();
  const origin = req.headers.get("origin");
  const h: Record<string, string> = {
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "content-type",
    "access-control-max-age": "600",
    vary: "origin",
  };
  if (corsOrigins.includes("*")) h["access-control-allow-origin"] = "*";
  else if (origin && corsOrigins.includes(origin)) h["access-control-allow-origin"] = origin;
  return h;
}

function baseHeaders(req: Request, requestId: string): Headers {
  return new Headers({
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "x-request-id": requestId,
    ...corsHeaders(req),
  });
}

const meta = (requestId: string) => ({ network: "studionet", chainId: NETWORK.chainId, requestId });

export function jsonOk(req: Request, requestId: string, data: unknown, status = 200): Response {
  return new Response(JSON.stringify({ success: status < 400, data, meta: meta(requestId) }, (_k, v: unknown) => (typeof v === "bigint" ? v.toString() : v)), {
    status,
    headers: baseHeaders(req, requestId),
  });
}

export function jsonError(req: Request, requestId: string, e: ApiError): Response {
  const body = { success: false, error: { code: e.code, message: e.message, ...(e.details ? { details: e.details } : {}) }, meta: meta(requestId) };
  return new Response(JSON.stringify(body), { status: e.status, headers: baseHeaders(req, requestId) });
}

type RouteCtx = { params?: Promise<Record<string, string | string[]>> };
type Handler = (c: Ctx) => Promise<{ data: unknown; status?: number }>;

/** Wraps a handler: request id, params, CORS, uniform envelope, centralized error mapping. */
export function handle(fn: Handler) {
  return async (req: Request, rc: RouteCtx = {}): Promise<Response> => {
    const requestId = randomUUID();
    try {
      const raw = (await rc.params) ?? {};
      const params = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v.join("/") : v]));
      const out = await fn({ req, url: new URL(req.url), params, requestId });
      return jsonOk(req, requestId, out.data, out.status ?? 200);
    } catch (e) {
      const api = toApiError(e);
      if (api.code === "INTERNAL_ERROR") console.error(`[${requestId}]`, e); // server log only
      return jsonError(req, requestId, api);
    }
  };
}

export function preflight(req: Request): Response {
  return new Response(null, { status: 204, headers: corsHeaders(req) });
}

/** Reads a JSON body with a hard size limit, before parsing. */
export async function readJson(req: Request): Promise<unknown> {
  const { maxBodyBytes } = serverConfig();
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > maxBodyBytes) throw new ApiError("PAYLOAD_TOO_LARGE", `Body exceeds ${maxBodyBytes} bytes.`);
  const text = await req.text();
  if (new TextEncoder().encode(text).length > maxBodyBytes) throw new ApiError("PAYLOAD_TOO_LARGE", `Body exceeds ${maxBodyBytes} bytes.`);
  if (text.trim() === "") throw new ApiError("INVALID_JSON", "Request body is empty.");
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new ApiError("INVALID_JSON", "Request body is not valid JSON.");
  }
}

/** For routes that exist only for some methods: a JSON 405 instead of an empty framework response. */
export const methodNotAllowed = (allowed: string) =>
  handle(async ({ req }) => {
    throw new ApiError("METHOD_NOT_ALLOWED", `${req.method} is not supported here. Use ${allowed}.`);
  });
