import { describe, expect, it } from "vitest";
import type { GenLayerTransaction } from "genlayer-js/types";
import { snapshotOf, trackTransaction } from "@/lib/transactions/track";
import { isTerminal } from "@/lib/transactions/store";

const tx = (statusName: string, txExecutionResultName?: string, data?: unknown) =>
  ({ statusName, txExecutionResultName, data, lifecycle: { state: "processing", phase: "pending" } }) as unknown as GenLayerTransaction;

describe("snapshotOf: protocol status is not execution success", () => {
  it("ACCEPTED with FINISHED_WITH_RETURN is a provisional success", () => {
    const s = snapshotOf(tx("ACCEPTED", "FINISHED_WITH_RETURN"));
    expect(s).toMatchObject({ phase: "decided", success: true });
  });
  it("ACCEPTED with FINISHED_WITH_ERROR is a failure, never a success", () => {
    const s = snapshotOf(tx("ACCEPTED", "FINISHED_WITH_ERROR", { err: "[EXPECTED] INVALID_STATE" }));
    expect(s.success).toBe(false);
    expect(s.errorText).toContain("INVALID_STATE");
  });
  it("FINALIZED + return is final success; UNDETERMINED is a failure", () => {
    expect(snapshotOf(tx("FINALIZED", "FINISHED_WITH_RETURN"))).toMatchObject({ phase: "finalized", success: true });
    expect(snapshotOf(tx("UNDETERMINED"))).toMatchObject({ phase: "undetermined", success: false });
  });
  it("maps in-flight statuses", () => {
    expect(snapshotOf(tx("PENDING")).phase).toBe("queued");
    for (const s of ["PROPOSING", "COMMITTING", "REVEALING"]) expect(snapshotOf(tx(s)).phase).toBe("consensus");
  });
});

describe("trackTransaction follows one exact hash", () => {
  it("retries while the hash is not indexed and stops at FINALIZED", async () => {
    const seen: string[] = [];
    const answers = [() => { throw new Error("not found"); }, () => tx("PENDING"), () => tx("ACCEPTED", "FINISHED_WITH_RETURN"), () => tx("FINALIZED", "FINISHED_WITH_RETURN")];
    let i = 0;
    const calls: string[] = [];
    const final = await trackTransaction({
      client: { getTransaction: async ({ hash }) => { calls.push(hash); const f = answers[i++]; if (!f) throw new Error("done"); return f(); } },
      hash: "0xabc", onUpdate: (s) => seen.push(s.phase), sleep: async () => undefined,
    });
    expect(final.phase).toBe("finalized");
    expect(new Set(calls)).toEqual(new Set(["0xabc"]));
    expect(seen).toContain("decided");
  });
  it("reports timeout instead of failure when it gives up", async () => {
    const final = await trackTransaction({
      client: { getTransaction: async () => tx("PROPOSING") }, hash: "0xabc", onUpdate: () => undefined, maxMs: -1, sleep: async () => undefined,
    });
    expect(final.phase).toBe("timeout");
    expect(isTerminal({ phase: "timeout", success: null })).toBe(false);
  });
  it("a decided success is not terminal until finalized", () => {
    expect(isTerminal({ phase: "decided", success: true })).toBe(false);
    expect(isTerminal({ phase: "decided", success: false })).toBe(true);
  });
});
