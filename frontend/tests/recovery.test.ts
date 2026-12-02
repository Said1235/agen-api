import { describe, expect, it } from "vitest";
import { DOCUMENTED_LIMITS as L } from "@/lib/contracts/limits";
import { buildRecoveryPackage, parseRecoveryPackage } from "@/lib/recovery/package";
import type { SavedRecord } from "@/lib/records/registry";
import { availableActions, roleOf } from "@/lib/lifecycle";
import { COMMITMENT_STATUSES } from "@/lib/contracts/types";

const CONTRACT = "0x" + "a".repeat(40);
const rec: SavedRecord = {
  commitmentId: "c".repeat(64), contract: CONTRACT, chainId: 61999, savedAt: 1,
  submission: { content: "  exact\r\ntext  ", evidenceJson: '[{"id":"E1","kind":"TEXT","content":"x"}]' },
  challenge: { statement: "s", disputedIdsJson: '["C1"]', challengeEvidenceJson: "[]" },
};

describe("recovery package", () => {
  it("round-trips material byte for byte", () => {
    const res = parseRecoveryPackage(JSON.stringify(buildRecoveryPackage(rec, CONTRACT)), CONTRACT, L);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.record.submission?.content).toBe("  exact\r\ntext  ");
      expect(res.record.submission?.evidenceJson).toBe(rec.submission?.evidenceJson);
    }
  });
  it("rejects another contract, another chain and garbage", () => {
    const pkg = buildRecoveryPackage(rec, CONTRACT);
    expect(parseRecoveryPackage(JSON.stringify(pkg), "0x" + "b".repeat(40), L).ok).toBe(false);
    expect(parseRecoveryPackage(JSON.stringify({ ...pkg, network: { ...pkg.network, chainId: 4221 } }), CONTRACT, L).ok).toBe(false);
    expect(parseRecoveryPackage("nope", CONTRACT, L).ok).toBe(false);
    expect(parseRecoveryPackage("{}", CONTRACT, L).ok).toBe(false);
  });
  it("validates saved material against the limits", () => {
    const big = { ...rec, submission: { content: "x".repeat(7000), evidenceJson: "[]" } };
    expect(parseRecoveryPackage(JSON.stringify(buildRecoveryPackage(big, CONTRACT)), CONTRACT, L).ok).toBe(false);
    const extra = { ...rec, submission: { content: "x", evidenceJson: '[{"id":"E1","kind":"TEXT","content":"x","extra":1}]' } };
    expect(parseRecoveryPackage(JSON.stringify(buildRecoveryPackage(extra, CONTRACT)), CONTRACT, L).ok).toBe(false);
  });
});

describe("roles and available actions follow the state machine", () => {
  const c = { requester: "0xAAAAaaaaAAAAaaaaAAAAaaaaAAAAaaaaAAAAaaaa", executor: "0x" + "2".repeat(40) };
  it("compares addresses case-insensitively", () => {
    expect(roleOf("0x" + "a".repeat(40), c)).toBe("requester");
    expect(roleOf(c.executor.toUpperCase().replace("0X", "0x"), c)).toBe("executor");
    expect(roleOf("0x" + "9".repeat(40), c)).toBe("other");
    expect(roleOf(null, c)).toBe("visitor");
  });
  it("matches the transition table", () => {
    expect(availableActions("OPEN", "executor")).toEqual(["accept_commitment", "reject_commitment"]);
    expect(availableActions("OPEN", "requester")).toEqual(["cancel_commitment"]);
    expect(availableActions("ACCEPTED", "requester")).toEqual([]);
    expect(availableActions("ACCEPTED", "executor")).toEqual(["submit_delivery"]);
    expect(availableActions("SUBMITTED", "requester")).toEqual(["create_challenge", "close_uncontested"]);
    expect(availableActions("SUBMITTED", "executor")).toEqual([]);
    expect(availableActions("CHALLENGED", "other")).toEqual(["adjudicate"]);
    expect(availableActions("CHALLENGED", "visitor")).toEqual([]);
  });
  it("offers nothing in terminal states", () => {
    for (const s of ["REJECTED", "CANCELLED", "UNCONTESTED", "ADJUDICATED"] as const)
      for (const r of ["requester", "executor", "other", "visitor"] as const) expect(availableActions(s, r)).toEqual([]);
    expect(COMMITMENT_STATUSES).toHaveLength(8);
  });
});
