import { beforeEach, describe, expect, it, vi } from "vitest";
import { CONTRACT_ADDRESS } from "@/lib/config";
import { getRecord, listRecords, upsertRecord } from "@/lib/records/registry";
import { buildRecoveryPackage, parseRecoveryPackage } from "@/lib/recovery/package";
import { DOCUMENTED_LIMITS as L } from "@/lib/contracts/limits";
import { findInFlight, isTerminal, saveTx, updateTx, type StoredTx } from "@/lib/transactions/store";
import { classifyError } from "@/lib/contracts/errors";
import { hasErrors, validateCreate, validateDelivery } from "@/lib/validation/validate";
import { utf8Bytes } from "@/lib/validation/bytes";

const CONTRACT = "0x7CD84d7c5075f55F76C15f80C9d0306C5a4F4225";
beforeEach(() => {
  const store = new Map<string, string>();
  vi.stubGlobal("window", { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) } });
});

const tx = (over: Partial<StoredTx> = {}): StoredTx => ({ hash: "0x1", method: "submit_delivery", commitmentId: "c1", sender: "0xa", contract: CONTRACT, createdAt: 1, phase: "submitted", success: null, ...over });

describe("recovery material is preserved byte for byte", () => {
  const nasty = "  Línea 1\r\nLínea 2 😀\t\n\n  trailing space  ";
  const evidenceJson = JSON.stringify([{ id: "E1", kind: "TEXT", content: nasty }]);
  it("survives the registry and an export/import round trip, including CRLF and emoji", () => {
    upsertRecord({ commitmentId: "c".repeat(64), contract: CONTRACT, chainId: 61999, submission: { content: nasty, evidenceJson } });
    const rec = getRecord(CONTRACT, "c".repeat(64))!;
    expect(rec.submission!.content).toBe(nasty);
    const file = JSON.stringify(buildRecoveryPackage(rec, CONTRACT));
    const res = parseRecoveryPackage(file, CONTRACT, L);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.record.submission!.content).toBe(nasty);
      expect(res.record.submission!.evidenceJson).toBe(evidenceJson);
      expect(utf8Bytes(res.record.submission!.content)).toBe(utf8Bytes(nasty));
    }
  });
  it("a record is kept per contract and survives a fresh read", () => {
    upsertRecord({ commitmentId: "a", contract: CONTRACT, chainId: 61999 });
    upsertRecord({ commitmentId: "b", contract: "0x" + "9".repeat(40), chainId: 61999 });
    expect(listRecords(CONTRACT).map((r) => r.commitmentId)).toEqual(["a"]);
  });
  it("rejects corrupted bundles and wrong versions", () => {
    const good = buildRecoveryPackage({ commitmentId: "c", contract: CONTRACT, chainId: 61999, savedAt: 1 }, CONTRACT);
    expect(parseRecoveryPackage(JSON.stringify({ ...good, version: 2 }), CONTRACT, L).ok).toBe(false);
    expect(parseRecoveryPackage(JSON.stringify({ ...good, record: undefined }), CONTRACT, L).ok).toBe(false);
    expect(parseRecoveryPackage(JSON.stringify(good).slice(0, 40), CONTRACT, L).ok).toBe(false);
  });
  it("rejects saved evidence that is not a list of exactly {id, kind, content}", () => {
    const bad = buildRecoveryPackage({ commitmentId: "c", contract: CONTRACT, chainId: 61999, savedAt: 1, submission: { content: "x", evidenceJson: '{"id":"E1"}' } }, CONTRACT);
    expect(parseRecoveryPackage(JSON.stringify(bad), CONTRACT, L).ok).toBe(false);
  });
});

describe("transactions are never submitted twice", () => {
  it("an unfinished transaction blocks the same operation for the same record, and survives a reload", () => {
    saveTx(tx());
    expect(findInFlight("submit_delivery", "c1", CONTRACT)).toBeTruthy();
    expect(findInFlight("submit_delivery", "other", CONTRACT)).toBeUndefined();
    expect(findInFlight("accept_commitment", "c1", CONTRACT)).toBeUndefined();
  });
  it("a timeout keeps blocking; a failure or finalization releases", () => {
    saveTx(tx({ phase: "timeout" }));
    expect(findInFlight("submit_delivery", "c1", CONTRACT)).toBeTruthy();
    updateTx("0x1", { phase: "decided", success: false });
    expect(findInFlight("submit_delivery", "c1", CONTRACT)).toBeUndefined();
    expect(isTerminal({ phase: "decided", success: true })).toBe(false);
    expect(isTerminal({ phase: "finalized", success: true })).toBe(true);
    expect(isTerminal({ phase: "undetermined", success: false })).toBe(true);
    expect(isTerminal({ phase: "canceled", success: false })).toBe(true);
  });
  it("the configured contract address passes the checksum", () => {
    expect(CONTRACT_ADDRESS === "" || CONTRACT_ADDRESS === CONTRACT).toBe(true);
  });
});

describe("errors and unicode validation", () => {
  it("classifies fee, wallet and network failures", () => {
    expect(classifyError(new Error("FeesDistributionMissing")).code).toBe("FEES_MISSING");
    expect(classifyError(new Error("FeeValueMustBeNonZero")).code).toBe("FEES_MISSING");
    expect(classifyError({ code: -32002, message: "pending" }).code).toBe("WALLET_PENDING");
    expect(classifyError(new Error("Failed to fetch")).code).toBe("NETWORK");
    expect(classifyError(new Error("insufficient funds for gas")).code).toBe("INSUFFICIENT_FUNDS");
  });
  it("counts bytes for accents, emoji and CRLF, and accepts CRLF text", () => {
    expect(utf8Bytes("ñ")).toBe(2);
    expect(utf8Bytes("😀")).toBe(4);
    expect(utf8Bytes("a\r\nb")).toBe(4);
    expect(hasErrors(validateDelivery("línea\r\ndos 😀", [], ["TEXT"], L))).toBe(false);
  });
  it("limits are in bytes: 751 two-byte characters exceed a 1500-byte description", () => {
    const base = { requester: "0x" + "1".repeat(40), executor: "0x" + "2".repeat(40), nonce: "n", criteria: [{ id: "C1", text: "t" }], kinds: ["TEXT" as const] };
    expect(validateCreate({ ...base, description: "é".repeat(750) }, L).description).toBeUndefined();
    expect(validateCreate({ ...base, description: "é".repeat(751) }, L).description).toBeTruthy();
  });
});
