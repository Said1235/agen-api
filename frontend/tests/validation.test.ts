import { describe, expect, it } from "vitest";
import { DOCUMENTED_LIMITS as L, mergeLimits } from "@/lib/contracts/limits";
import { utf8Bytes, hasForbiddenCharacters } from "@/lib/validation/bytes";
import { hasErrors, validateChallenge, validateCreate, validateDelivery } from "@/lib/validation/validate";

const A = "0x" + "1".repeat(40);
const B = "0x" + "2".repeat(40);
const base = { requester: A, executor: B, nonce: "n-1", description: "d", criteria: [{ id: "C1", text: "t" }], kinds: ["TEXT" as const] };

describe("bytes", () => {
  it("counts UTF-8 bytes, not characters", () => {
    expect("é".length).toBe(1);
    expect(utf8Bytes("é")).toBe(2);
    expect(utf8Bytes("😀")).toBe(4);
  });
  it("rejects control characters and lone surrogates but allows newlines", () => {
    expect(hasForbiddenCharacters("a\u0000b")).toBe(true);
    expect(hasForbiddenCharacters("a\nb\tc\r")).toBe(false);
    expect(hasForbiddenCharacters("\uD800")).toBe(true);
  });
});

describe("create validation", () => {
  it("accepts a valid commitment", () => expect(hasErrors(validateCreate(base, L))).toBe(false));
  it("rejects self, zero and malformed executors", () => {
    expect(validateCreate({ ...base, executor: A }, L).executor).toBeTruthy();
    expect(validateCreate({ ...base, executor: "0x" + "0".repeat(40) }, L).executor).toBeTruthy();
    expect(validateCreate({ ...base, executor: "0x12" }, L).executor).toBeTruthy();
  });
  it("is case-insensitive when comparing requester and executor", () => {
    expect(validateCreate({ ...base, requester: "0x" + "a".repeat(40), executor: "0x" + "A".repeat(40) }, L).executor).toBeTruthy();
  });
  it("rejects duplicate ids, over-long text and bad nonce", () => {
    const e = validateCreate({ ...base, criteria: [{ id: "C1", text: "a" }, { id: "C1", text: "b" }] }, L);
    expect(e["criteria.1.id"]).toBeTruthy();
    expect(validateCreate({ ...base, description: "x".repeat(1501) }, L).description).toBeTruthy();
    expect(validateCreate({ ...base, nonce: "bad nonce" }, L).nonce).toBeTruthy();
    expect(validateCreate({ ...base, nonce: "x".repeat(65) }, L).nonce).toBeTruthy();
  });
  it("measures description limits in bytes", () => {
    expect(validateCreate({ ...base, description: "é".repeat(800) }, L).description).toBeTruthy();
  });
});

describe("delivery and challenge validation", () => {
  const kinds = ["TEXT", "EXTERNAL_REFERENCE"];
  it("rejects duplicate kind+content under different ids", () => {
    const e = validateDelivery("c", [{ id: "E1", kind: "TEXT", content: "x" }, { id: "E2", kind: "TEXT", content: "x" }], kinds, L);
    expect(e["evidence.1.content"]).toBeTruthy();
  });
  it("rejects kinds the commitment does not accept", () => {
    expect(validateDelivery("c", [{ id: "E1", kind: "ARTIFACT", content: "x" }], kinds, L)["evidence.0.kind"]).toBeTruthy();
  });
  it("enforces the total evidence size", () => {
    const items = Array.from({ length: 6 }, (_, i) => ({ id: `E${i}`, kind: "TEXT" as const, content: String(i).repeat(3000) }));
    expect(validateDelivery("c", items, kinds, L).evidenceTotal).toBeTruthy();
  });
  it("requires known disputed criteria", () => {
    expect(validateChallenge("s", [], ["C1"], [], L).disputed).toBeTruthy();
    expect(validateChallenge("s", ["C9"], ["C1"], [], L).disputed).toBeTruthy();
    expect(hasErrors(validateChallenge("s", ["C1"], ["C1"], [], L))).toBe(false);
  });
  it("limits challenge evidence to 6 items", () => {
    const items = Array.from({ length: 7 }, (_, i) => ({ id: `X${i}`, kind: "TEXT" as const, content: `c${i}` }));
    expect(validateChallenge("s", ["C1"], ["C1"], items, L).evidence).toBeTruthy();
  });
});

describe("limits merge", () => {
  it("falls back to documented values and reports which ones", () => {
    const m = mergeLimits({ evidence_kinds: ["TEXT"] });
    expect(m.limits.contentBytes).toBe(6000);
    expect(m.fallbackKeys).toContain("contentBytes");
    expect(m.limits.evidenceKinds).toEqual(["TEXT"]);
  });
  it("prefers values returned by get_limits", () => {
    const m = mergeLimits({ max_content_bytes: 100 });
    expect(m.limits.contentBytes).toBe(100);
    expect(m.fallbackKeys).not.toContain("contentBytes");
  });
});
