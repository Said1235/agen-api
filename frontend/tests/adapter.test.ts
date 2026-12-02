import { describe, expect, it, vi } from "vitest";
import { AgentRecallAdapter, type ChainClient } from "@/lib/contracts/adapter";
import { callArgs, encodeCriteria, encodeEvidence, encodeIds, encodeKinds } from "@/lib/contracts/codec";
import { ContractError, classifyError } from "@/lib/contracts/errors";
import { parseAdjudication, parseCommitment, ParseError } from "@/lib/contracts/parse";

const ADDR = "0x" + "a".repeat(40);
const commitmentRaw = new Map<string, unknown>([
  ["commitment_id", "c".repeat(64)], ["status", "OPEN"], ["requester", "0x" + "1".repeat(40)], ["executor", "0x" + "2".repeat(40)],
  ["description", "Deliver"], ["criteria", [new Map([["id", "C1"], ["text", "t"]])]], ["accepted_evidence_kinds", ["TEXT"]],
  ["commitment_hash", "h"], ["created_at", "x"], ["submission_id", ""], ["challenge_id", ""], ["adjudication_id", ""],
]);

function client(over: Partial<ChainClient> = {}): ChainClient {
  return {
    readContract: vi.fn(async () => commitmentRaw),
    writeContract: vi.fn(async () => "0x" + "ab".repeat(32)),
    estimateTransactionFeesForWrite: vi.fn(async () => ({ distribution: { d: 1 }, feeValue: 5n })),
    ...over,
  };
}

describe("codec: exact argument order (FRONTEND_INTEGRATION.md B.1)", () => {
  it("create_commitment", () =>
    expect(callArgs({ method: "create_commitment", nonce: "n", executor: "e", description: "d", criteriaJson: "[c]", kindsJson: "[k]" })).toEqual(["n", "e", "d", "[c]", "[k]"]));
  it("submit_delivery", () =>
    expect(callArgs({ method: "submit_delivery", commitmentId: "id", content: "c", evidenceJson: "[]" })).toEqual(["id", "c", "[]"]));
  it("create_challenge", () =>
    expect(callArgs({ method: "create_challenge", commitmentId: "id", statement: "s", disputedIdsJson: '["C1"]', challengeEvidenceJson: "[]" })).toEqual(["id", "s", '["C1"]', "[]"]));
  it("adjudicate", () =>
    expect(callArgs({ method: "adjudicate", commitmentId: "id", content: "c", evidenceJson: "e", statement: "s", disputedIdsJson: "d", challengeEvidenceJson: "x" })).toEqual(["id", "c", "e", "s", "d", "x"]));
  it("single-id writes", () => {
    for (const m of ["accept_commitment", "reject_commitment", "cancel_commitment", "close_uncontested"] as const)
      expect(callArgs({ method: m, commitmentId: "id" })).toEqual(["id"]);
  });
  it("encodes structured values exactly once as JSON strings", () => {
    expect(encodeCriteria([{ id: "C1", text: "a" }])).toBe('[{"id":"C1","text":"a"}]');
    expect(encodeEvidence([{ id: "E1", kind: "TEXT", content: "x" }])).toBe('[{"id":"E1","kind":"TEXT","content":"x"}]');
    expect(encodeKinds(["TEXT", "TEXT"])).toBe('["TEXT"]');
    expect(encodeIds(["C1"])).toBe('["C1"]');
    expect(typeof encodeEvidence([])).toBe("string");
  });
});

describe("parsing", () => {
  it("parses Maps from the SDK after normalisation", async () => {
    const a = new AgentRecallAdapter(ADDR, client());
    const c = await a.getCommitment("id");
    expect(c?.status).toBe("OPEN");
    expect(c?.criteria).toEqual([{ id: "C1", text: "t" }]);
  });
  it("accepts criteria delivered as a JSON string", () => {
    const c = parseCommitment({ ...Object.fromEntries(commitmentRaw), criteria: '[{"id":"C1","text":"t"}]' });
    expect(c.criteria).toHaveLength(1);
  });
  it("refuses incomplete data instead of inventing it", () => {
    expect(() => parseCommitment({ status: "OPEN" })).toThrow(ParseError);
    expect(() => parseCommitment({ ...Object.fromEntries(commitmentRaw), status: "WEIRD" })).toThrow(ParseError);
  });
  it("parses an adjudication and rejects unknown outcomes", () => {
    const ok = {
      adjudication_id: "a", commitment_id: "c", submission_id: "s", challenge_id: "ch", commitment_hash: "1", submission_hash: "2", challenge_hash: "3",
      evidence_package_hash: "4", schema_version: 1, overall_outcome: "INDETERMINATE", result_hash: "5", limitations: ["X"],
      criteria_results: [{ criterion_id: "C1", outcome: "INDETERMINATE", reason_codes: ["EVIDENCE_AMBIGUOUS"], evidence_ids: ["S:#DELIVERY"] }],
    };
    expect(parseAdjudication(ok).overallOutcome).toBe("INDETERMINATE");
    expect(() => parseAdjudication({ ...ok, overall_outcome: "GREAT" })).toThrow(ParseError);
  });
});

describe("errors and missing records", () => {
  it("maps contract and wallet errors", () => {
    expect(classifyError(new Error("[EXPECTED] HASH_MISMATCH")).code).toBe("HASH_MISMATCH");
    expect(classifyError(new Error("[LLM_ERROR] leader evaluation failed")).code).toBe("LLM_ERROR");
    expect(classifyError({ code: 4001, message: "x" }).code).toBe("USER_REJECTED");
    expect(classifyError(new Error("Wallet is on chain 4221 but client...")).code).toBe("WRONG_CHAIN");
  });
  it("returns null for NOT_FOUND but throws every other failure", async () => {
    const nf = new AgentRecallAdapter(ADDR, client({ readContract: vi.fn(async () => { throw new Error("[EXPECTED] NOT_FOUND"); }) }));
    expect(await nf.getCommitment("x")).toBeNull();
    const down = new AgentRecallAdapter(ADDR, client({ readContract: vi.fn(async () => { throw new Error("Failed to fetch"); }) }));
    await expect(down.getCommitment("x")).rejects.toBeInstanceOf(ContractError);
  });
});

describe("writes", () => {
  const call = { method: "accept_commitment" as const, commitmentId: "id" };
  it("sends fees with every write and returns the exact hash", async () => {
    const w = client();
    const a = new AgentRecallAdapter(ADDR, client(), w);
    const q = await a.estimateFees(call);
    expect(q.feeValue).toBe(5n);
    const hash = await a.submit(call, q);
    expect(hash).toBe("0x" + "ab".repeat(32));
    const sent = (w.writeContract as ReturnType<typeof vi.fn>).mock.calls[0]?.[0] as { fees: unknown; functionName: string; args: string[] };
    expect(sent.functionName).toBe("accept_commitment");
    expect(sent.args).toEqual(["id"]);
    expect(sent.fees).toMatchObject({ feeValue: 5n });
  });
  it("never retries a failed submission", async () => {
    const w = client({ writeContract: vi.fn(async () => { throw new Error("boom"); }) });
    const a = new AgentRecallAdapter(ADDR, client(), w);
    await expect(a.submit(call, { fees: {}, feeValue: 1n })).rejects.toBeInstanceOf(ContractError);
    expect(w.writeContract).toHaveBeenCalledTimes(1);
  });
  it("refuses to write without a connected wallet client", async () => {
    await expect(new AgentRecallAdapter(ADDR, client()).estimateFees(call)).rejects.toBeInstanceOf(ContractError);
  });
});
