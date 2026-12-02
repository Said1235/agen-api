import { ADDRESS_RE } from "../config";
import { ApiError, type FieldIssue } from "./http";
import type { FieldErrors } from "../validation/validate";

export const ID_HEX_RE = /^[0-9a-fA-F]{64}$/;
export const TX_HASH_RE = /^0x[0-9a-fA-F]{64}$/;

export function issues(e: FieldErrors): FieldIssue[] {
  return Object.entries(e).map(([path, message]) => ({ path, message }));
}

export function bad(path: string, message: string): never {
  throw new ApiError("VALIDATION_ERROR", `Invalid request: ${path}: ${message}`, [{ path, message }]);
}

export function asObject(v: unknown, path = "body"): Record<string, unknown> {
  if (!v || typeof v !== "object" || Array.isArray(v)) bad(path, "must be a JSON object");
  return v as Record<string, unknown>;
}
export function str(o: Record<string, unknown>, key: string, optional = false): string {
  const v = o[key];
  if (v === undefined && optional) return "";
  if (typeof v !== "string") bad(key, "must be a string");
  return v;
}
export function strList(o: Record<string, unknown>, key: string): string[] {
  const v = o[key];
  if (!Array.isArray(v) || v.some((x) => typeof x !== "string")) bad(key, "must be an array of strings");
  return v as string[];
}
export function objList(o: Record<string, unknown>, key: string): Record<string, unknown>[] {
  const v = o[key];
  if (v === undefined) return [];
  if (!Array.isArray(v) || v.some((x) => !x || typeof x !== "object" || Array.isArray(x))) bad(key, "must be an array of objects");
  return v as Record<string, unknown>[];
}
export function address(v: string, path: string): string {
  if (!ADDRESS_RE.test(v)) bad(path, "must be a 0x address (42 characters)");
  return v;
}
export function commitmentLikeId(v: string, path: string): string {
  if (!ID_HEX_RE.test(v)) bad(path, "must be a 64-character hex id");
  return v.toLowerCase();
}
export function rejectUnknown(o: Record<string, unknown>, allowed: string[], path: string): void {
  const extra = Object.keys(o).filter((k) => !allowed.includes(k));
  if (extra.length > 0) bad(path, `unknown field(s): ${extra.slice(0, 5).join(", ")}`);
}
