/**
 * Convert whatever genlayer-js returns (Map, bigint, Uint8Array, nested) into
 * plain JSON-like data.
 */
export function toPlain(v: unknown): unknown {
  if (v instanceof Map) {
    const out: Record<string, unknown> = {};
    for (const [k, val] of v.entries()) out[String(k)] = toPlain(val);
    return out;
  }
  if (Array.isArray(v)) return v.map(toPlain);
  if (typeof v === "bigint") {
    return v >= BigInt(Number.MIN_SAFE_INTEGER) && v <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(v) : v.toString();
  }
  if (v instanceof Uint8Array) {
    return "0x" + Array.from(v, (b) => b.toString(16).padStart(2, "0")).join("");
  }
  if (v && typeof v === "object") {
    const rec = v as Record<string, unknown>;
    if (rec.bytes instanceof Uint8Array) return toPlain(rec.bytes);
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(rec)) out[k] = toPlain(val);
    return out;
  }
  return v;
}
