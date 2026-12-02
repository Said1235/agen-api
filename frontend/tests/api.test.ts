import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { GET as healthGET } from "@/app/api/v1/health/route";
import { GET as networkGET } from "@/app/api/v1/network/route";
import { GET as contractGET } from "@/app/api/v1/contract/route";
import { GET as limitsGET } from "@/app/api/v1/limits/route";
import { GET as indexGET } from "@/app/api/v1/route";
import { POST as computePOST, GET as computeGET, OPTIONS as computeOPTIONS } from "@/app/api/v1/commitments/compute-id/route";
import { GET as commitmentGET } from "@/app/api/v1/commitments/[commitmentId]/route";
import { GET as submissionGET } from "@/app/api/v1/submissions/[submissionId]/route";
import { GET as challengeGET } from "@/app/api/v1/challenges/[challengeId]/route";
import { GET as adjudicationGET } from "@/app/api/v1/adjudications/[adjudicationId]/route";
import { GET as txGET } from "@/app/api/v1/transactions/[transactionHash]/route";
import { POST as preparePOST } from "@/app/api/v1/transactions/prepare/route";
import { POST as relayPOST } from "@/app/api/v1/transactions/relay/route";
import { GET as unknownGET } from "@/app/api/v1/[...path]/route";
import { startChain, type MockChain } from "./helpers/chain";
import { AID, call, CHID, CID, CONTENT, EVIDENCE, EXE, OTHER, REQ, SID, STATEMENT, TX, views } from "./helpers/api";
import { craft } from "./helpers/sign";

let chain: MockChain;
beforeAll(async () => { chain = await startChain(); process.env.GENLAYER_RPC_URL = chain.url; });
afterAll(async () => { await chain.close(); delete process.env.GENLAYER_RPC_URL; });
afterEach(() => { chain.state.down = false; chain.state.chainId = "0xf22f"; delete process.env.AGENTCALL_ENABLE_RELAY; delete process.env.AGENTCALL_CORS_ORIGINS; });
const use = (status: string, opts?: { exists?: boolean }) => { chain.state.views = views(status, opts); };

describe("envelope, errors and CORS", () => {
  it("wraps success as { success, data, meta } with the network and a request id", async () => {
    const r = await call(indexGET, "/api/v1");
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({ success: true, meta: { network: "studionet", chainId: 61999 } });
    expect(r.json.meta.requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(r.headers.get("x-request-id")).toBe(r.json.meta.requestId);
    expect(r.headers.get("cache-control")).toBe("no-store");
  });
  it("returns JSON errors for unknown paths and wrong methods", async () => {
    const u = await call(unknownGET, "/api/v1/nope");
    expect(u.status).toBe(404);
    expect(u.json).toMatchObject({ success: false, error: { code: "NOT_FOUND" } });
    const m = await call(computeGET, "/api/v1/commitments/compute-id");
    expect(m.status).toBe(405);
    expect(m.json.error.code).toBe("METHOD_NOT_ALLOWED");
  });
  it("CORS: open by default, restricted when configured, and preflight works", async () => {
    expect((await call(indexGET, "/api/v1", { headers: { origin: "https://a.example" } })).headers.get("access-control-allow-origin")).toBe("*");
    process.env.AGENTCALL_CORS_ORIGINS = "https://app.example";
    expect((await call(indexGET, "/api/v1", { headers: { origin: "https://app.example" } })).headers.get("access-control-allow-origin")).toBe("https://app.example");
    expect((await call(indexGET, "/api/v1", { headers: { origin: "https://evil.example" } })).headers.get("access-control-allow-origin")).toBeNull();
    const pre = await computeOPTIONS(new Request("http://x/api/v1/commitments/compute-id", { method: "OPTIONS" }));
    expect(pre.status).toBe(204);
    expect(pre.headers.get("access-control-allow-methods")).toContain("POST");
  });
  it("rejects invalid JSON, empty and oversized bodies before touching the chain", async () => {
    expect((await call(computePOST, "/x", { rawBody: "{nope" })).json.error.code).toBe("INVALID_JSON");
    expect((await call(computePOST, "/x", { rawBody: "" })).json.error.code).toBe("INVALID_JSON");
    const big = await call(computePOST, "/x", { rawBody: JSON.stringify({ requester: REQ, nonce: "x".repeat(300_000) }) });
    expect(big.status).toBe(413);
    expect(big.json.error.code).toBe("PAYLOAD_TOO_LARGE");
  });
});

describe("status endpoints", () => {
  it("health (shallow) does not call the RPC", async () => {
    const n = chain.seen.length;
    const r = await call(healthGET, "/api/v1/health");
    expect(r.status).toBe(200);
    expect(r.json.data).toMatchObject({ status: "ok", deep: false, contract: "0x7CD84d7c5075f55F76C15f80C9d0306C5a4F4225" });
    expect(chain.seen.length).toBe(n);
  });
  it("health deep: pass, wrong chain, unreachable RPC and mismatching schema/code", async () => {
    use("OPEN");
    const ok = await call(healthGET, "/api/v1/health?deep=true");
    expect(ok.status).toBe(200);
    expect(ok.json.data.checks.map((c: { id: string; status: string }) => `${c.id}:${c.status}`)).toEqual(
      expect.arrayContaining(["rpc:pass", "schema:pass", "interface:pass", "limits:pass", "code:pass"]));
    chain.state.chainId = "0x105d";
    const wrong = await call(healthGET, "/api/v1/health?deep=true");
    expect(wrong.status).toBe(503);
    expect(wrong.json.data.status).toBe("degraded");
    chain.state.chainId = "0xf22f";
    chain.state.schema = "broken";
    expect((await call(healthGET, "/api/v1/health?deep=true")).status).toBe(503);
    chain.state.schema = "interface";
    chain.state.code = "# a different contract\n";
    const diff = await call(healthGET, "/api/v1/health?deep=true");
    expect(diff.status).toBe(503);
    expect(diff.json.data.checks.find((c: { id: string }) => c.id === "code").status).toBe("fail");
    chain.state.code = (await import("./helpers/chain")).CONTRACT_SOURCE;
    chain.state.down = true;
    const down = await call(healthGET, "/api/v1/health?deep=true");
    expect(down.status).toBe(503);
    expect(down.json.data.checks[0]).toMatchObject({ id: "rpc", status: "fail" });
  });
  it("network lists Studionet and the networks it must not be confused with", async () => {
    const r = await call(networkGET, "/api/v1/network");
    expect(r.json.data).toMatchObject({ chainId: 61999, chainIdHex: "0xf22f", explorerUrl: "https://explorer-studio.genlayer.com" });
    expect(r.json.data.notThese).toEqual({ "4221": "Bradbury testnet", "61997": "Studio Next", "61127": "Localnet" });
  });
  it("contract describes the interface; verify=true compares schema and source", async () => {
    const plain = await call(contractGET, "/api/v1/contract");
    expect(plain.json.data.interface.writes).toHaveLength(8);
    expect(plain.json.data.interface.views).toHaveLength(6);
    expect(plain.json.data.identity).toContain("not verified");
    use("OPEN");
    const v = await call(contractGET, "/api/v1/contract?verify=true");
    expect(v.json.data.identity).toBe("schema and source match the audited contract");
    chain.state.code = "other";
    expect((await call(contractGET, "/api/v1/contract?verify=true")).json.data.identity).toContain("mismatch");
    chain.state.code = (await import("./helpers/chain")).CONTRACT_SOURCE;
  });
  it("limits come from the contract", async () => {
    use("OPEN");
    const r = await call(limitsGET, "/api/v1/limits");
    expect(r.json.data.source).toBe("contract");
    expect(r.json.data.limits).toMatchObject({ contentBytes: 6000, nonceChars: 64, maxChallengeEvidence: 6 });
  });
});

describe("record endpoints", () => {
  it("compute-id derives the id through the contract view and validates input", async () => {
    use("OPEN");
    const r = await call(computePOST, "/x", { body: { requester: REQ.toUpperCase().replace("0X", "0x"), nonce: "ac-1" } });
    expect(r.status).toBe(200);
    expect(r.json.data.commitmentId).toMatch(/^[0-9a-f]{64}$/);
    expect(chain.seen.filter((s) => s.method === "gen_call").length).toBeGreaterThan(0);
    for (const body of [{ requester: "0x12", nonce: "a" }, { requester: REQ, nonce: "bad nonce" }, { requester: REQ }, { requester: REQ, nonce: "a", extra: 1 }, []]) {
      const b = await call(computePOST, "/x", { body });
      expect(b.status).toBe(400);
      expect(b.json.error.code).toBe("VALIDATION_ERROR");
    }
  });
  it("get commitment: found, finality, viewer role and available actions", async () => {
    use("OPEN");
    const r = await call(commitmentGET, `/api/v1/commitments/${CID}?viewer=${EXE}`, { params: { commitmentId: CID } });
    expect(r.status).toBe(200);
    expect(r.json.data.commitment).toMatchObject({ commitmentId: CID, status: "OPEN", requester: REQ });
    expect(r.json.data.viewer).toEqual({ address: EXE, role: "executor", availableActions: ["accept_commitment", "reject_commitment"] });
    const q = await call(commitmentGET, `/api/v1/commitments/${CID}?finality=final&viewer=${REQ}`, { params: { commitmentId: CID } });
    expect(q.json.data.finality).toBe("final");
    expect(q.json.data.viewer.availableActions).toEqual(["cancel_commitment"]);
    const g = chain.seen.filter((s) => s.method === "gen_call").pop()!;
    expect((g.params[0] as { transaction_hash_variant: string }).transaction_hash_variant).toBe("latest-final");
  });
  it("get commitment: 404 for unknown ids, 400 for malformed ids and bad query values", async () => {
    use("OPEN", { exists: false });
    expect((await call(commitmentGET, `/x`, { params: { commitmentId: "d".repeat(64) } })).status).toBe(404);
    expect((await call(commitmentGET, `/x`, { params: { commitmentId: "nope" } })).status).toBe(400);
    expect((await call(commitmentGET, `/x?finality=maybe`, { params: { commitmentId: CID } })).status).toBe(400);
    expect((await call(commitmentGET, `/x?viewer=0x1`, { params: { commitmentId: CID } })).status).toBe(400);
  });
  it("UNCONTESTED carries the explicit warning that it is not a verified result", async () => {
    use("UNCONTESTED");
    const r = await call(commitmentGET, "/x", { params: { commitmentId: CID } });
    expect(r.json.data.note).toContain("not a verified or fulfilled result");
  });
  it("submission, challenge and adjudication reads", async () => {
    use("ADJUDICATED");
    const s = await call(submissionGET, "/x", { params: { submissionId: SID } });
    expect(s.json.data.submission).toMatchObject({ submissionId: SID, evidenceCount: 1 });
    expect(s.json.data.note).toContain("nothing in this record has been verified");
    const c = await call(challengeGET, "/x", { params: { challengeId: CHID } });
    expect(c.json.data.challenge.disputedCriterionIds).toEqual(["C1"]);
    const a = await call(adjudicationGET, "/x", { params: { adjudicationId: AID } });
    expect(a.json.data.adjudication.overallOutcome).toBe("INDETERMINATE");
    expect(a.json.data.adjudication.criteriaResults).toHaveLength(2);
    expect(a.json.data.note).toContain("not proof of truth");
    use("OPEN");
    expect((await call(adjudicationGET, "/x", { params: { adjudicationId: AID } })).status).toBe(404);
  });
  it("a malformed contract response becomes a safe 502, never a stack trace", async () => {
    chain.state.views = { get_commitment: () => ({ status: "OPEN" }) };
    const r = await call(commitmentGET, "/x", { params: { commitmentId: CID } });
    expect(r.status).toBe(502);
    expect(r.json.error.code).toBe("UPSTREAM_ERROR");
    expect(r.text).not.toMatch(/at \w+|\.ts:|node_modules/);
  });
  it("RPC down: 503 RPC_UNAVAILABLE", async () => {
    chain.state.down = true;
    const r = await call(commitmentGET, "/x", { params: { commitmentId: CID } });
    expect(r.status).toBe(503);
    expect(r.json.error.code).toBe("RPC_UNAVAILABLE");
  });
});

describe("transactions", () => {
  const tx = (status: string, extra: Record<string, unknown> = {}) => ({ hash: TX, status, result: 1, from_address: REQ, to_address: "0x7CD84d7c5075f55F76C15f80C9d0306C5a4F4225", type: 2, value: 0, nonce: 0, data: { calldata: "" }, ...extra });
  it("success requires ACCEPTED/FINALIZED AND FINISHED_WITH_RETURN", async () => {
    chain.state.txs = { [TX]: tx("FINALIZED", { txExecutionResult: 1 }) };
    const f = await call(txGET, "/x", { params: { transactionHash: TX } });
    expect(f.json.data).toMatchObject({ kind: "genlayer", finalized: true, success: true, code: null });
    expect(f.json.data.snapshot).toMatchObject({ phase: "finalized", statusName: "FINALIZED", executionResult: "FINISHED_WITH_RETURN" });
    chain.state.txs = { [TX]: tx("ACCEPTED", { txExecutionResult: 1 }) };
    const a = await call(txGET, "/x", { params: { transactionHash: TX } });
    expect(a.json.data).toMatchObject({ finalized: false, success: true, code: "TRANSACTION_PENDING" });
    expect(a.json.data.interpretation).toContain("provisional");
    chain.state.txs = { [TX]: tx("ACCEPTED", { txExecutionResult: 2 }) };
    const e = await call(txGET, "/x", { params: { transactionHash: TX } });
    expect(e.json.data).toMatchObject({ success: false, code: "EXECUTION_FAILED" });
  });
  it("pending, undetermined and canceled are reported, never as success", async () => {
    for (const [status, phase, success] of [["PENDING", "queued", null], ["PROPOSING", "consensus", null], ["UNDETERMINED", "undetermined", false], ["CANCELED", "canceled", false]] as const) {
      chain.state.txs = { [TX]: tx(status) };
      const r = await call(txGET, "/x", { params: { transactionHash: TX } });
      expect(r.json.data.snapshot.phase).toBe(phase);
      expect(r.json.data.success).toBe(success);
    }
    chain.state.txs = { [TX]: tx("UNDETERMINED") };
    expect((await call(txGET, "/x", { params: { transactionHash: TX } })).json.data.code).toBe("CONSENSUS_UNDETERMINED");
  });
  it("unknown hash is 404 with a do-not-resend hint; malformed hash is 400", async () => {
    chain.state.txs = {};
    const r = await call(txGET, "/x", { params: { transactionHash: "0x" + "12".repeat(32) } });
    expect(r.status).toBe(404);
    expect(r.json.error.message).toContain("do not send it again");
    expect((await call(txGET, "/x", { params: { transactionHash: "0x12" } })).status).toBe(400);
  });
  it("resolves a relayed EVM hash through its receipt logs to the GenLayer transaction id", async () => {
    const { encodeEventTopics, pad } = await import("viem");
    const { studionet } = await import("genlayer-js/chains");
    const gl = "0x" + "77".repeat(32);
    const evm = "0x" + "99".repeat(32);
    const topics = encodeEventTopics({ abi: studionet.consensusMainContract!.abi, eventName: "NewTransaction", args: { txId: gl as `0x${string}`, recipient: "0x7CD84d7c5075f55F76C15f80C9d0306C5a4F4225", activator: REQ as `0x${string}` } as never });
    chain.state.txs = { [gl]: tx("FINALIZED", { txExecutionResult: 1, hash: gl }) };
    chain.state.receipts = { [evm]: { status: "0x1", transactionHash: evm, logs: [{ address: studionet.consensusMainContract!.address, topics, data: "0x", blockNumber: "0x1", blockHash: pad("0x01", { size: 32 }), transactionHash: evm, transactionIndex: "0x0", logIndex: "0x0", removed: false }] } };
    const r = await call(txGET, "/x", { params: { transactionHash: evm } });
    expect(r.status).toBe(200);
    expect(r.json.data).toMatchObject({ kind: "evm", genlayerTransactionId: gl, evmStatus: "success", finalized: true, success: true });
  });
});

const prep = (method: string, params: Record<string, unknown>, sender?: string, extra: Record<string, unknown> = {}) =>
  call(preparePOST, "/x", { body: { method, ...(sender ? { sender } : {}), params, ...extra } });

describe("POST /transactions/prepare", () => {
  it("create_commitment: exact args, JSON encoded once, derived id, executor lower-cased", async () => {
    use("OPEN", { exists: false });
    const r = await prep("create_commitment", { nonce: "ac-1", executor: EXE.toUpperCase().replace("0X", "0x"), description: "Deliver", criteria: [{ id: "C1", text: "t" }], acceptedEvidenceKinds: ["TEXT"] }, REQ);
    expect(r.status).toBe(200);
    const d = r.json.data;
    expect(d.args).toEqual(["ac-1", EXE, "Deliver", '[{"id":"C1","text":"t"}]', '["TEXT"]']);
    expect(d.argNames).toEqual(["nonce", "executor", "description", "criteria_json", "accepted_evidence_kinds_json"]);
    expect(d.derived.commitmentId).toMatch(/^[0-9a-f]{64}$/);
    expect(d).toMatchObject({ chainId: 61999, contract: "0x7CD84d7c5075f55F76C15f80C9d0306C5a4F4225", expectedStatusAfter: "OPEN", requiredStatus: null });
    expect(d.idempotencyKey).toMatch(/^[0-9a-f]{64}$/);
    const again = await prep("create_commitment", { nonce: "ac-1", executor: EXE, description: "Deliver", criteria: [{ id: "C1", text: "t" }], acceptedEvidenceKinds: ["TEXT"] }, REQ);
    expect(again.json.data.idempotencyKey).toBe(d.idempotencyKey);
  });
  it("create_commitment rejects invalid material with field paths (bytes, duplicates, self, kinds)", async () => {
    use("OPEN", { exists: false });
    const base = { nonce: "n", executor: EXE, description: "d", criteria: [{ id: "C1", text: "t" }], acceptedEvidenceKinds: ["TEXT"] };
    const bad = async (over: Record<string, unknown>, sender = REQ) => (await prep("create_commitment", { ...base, ...over }, sender)).json;
    expect((await bad({ description: "é".repeat(751) })).error.details[0].path).toBe("description");
    expect((await bad({ criteria: [{ id: "C1", text: "a" }, { id: "C1", text: "b" }] })).error.details[0].path).toBe("criteria.1.id");
    expect((await bad({ executor: REQ })).error.details[0].path).toBe("executor");
    expect((await bad({ acceptedEvidenceKinds: [] })).error.details[0].path).toBe("kinds");
    expect((await bad({ acceptedEvidenceKinds: ["NOPE"] })).error.code).toBe("VALIDATION_ERROR");
    expect((await bad({ nonce: "bad nonce" })).error.details[0].path).toBe("nonce");
  });
  it("create_commitment refuses an id that already exists", async () => {
    chain.state.views = { ...views("OPEN"), compute_commitment_id: () => CID };
    const r = await prep("create_commitment", { nonce: "n", executor: EXE, description: "d", criteria: [{ id: "C1", text: "t" }], acceptedEvidenceKinds: ["TEXT"] }, REQ);
    expect(r.status).toBe(409);
  });
  it("single-id writes: role and status are enforced exactly like the contract", async () => {
    use("OPEN");
    expect((await prep("accept_commitment", { commitmentId: CID }, EXE)).json.data).toMatchObject({ args: [CID], expectedStatusAfter: "ACCEPTED", signer: { required: "executor" }, checks: { state: "performed", role: "performed" } });
    expect((await prep("accept_commitment", { commitmentId: CID }, REQ)).status).toBe(403);
    expect((await prep("accept_commitment", { commitmentId: CID }, OTHER)).status).toBe(403);
    expect((await prep("cancel_commitment", { commitmentId: CID }, REQ)).status).toBe(200);
    expect((await prep("cancel_commitment", { commitmentId: CID }, EXE)).status).toBe(403);
    expect((await prep("reject_commitment", { commitmentId: CID }, EXE)).status).toBe(200);
    use("ACCEPTED");
    const wrongState = await prep("accept_commitment", { commitmentId: CID }, EXE);
    expect(wrongState.status).toBe(409);
    expect(wrongState.json.error.code).toBe("INVALID_STATE");
    use("SUBMITTED");
    expect((await prep("close_uncontested", { commitmentId: CID }, REQ)).json.data.expectedStatusAfter).toBe("UNCONTESTED");
    expect((await prep("close_uncontested", { commitmentId: CID }, EXE)).status).toBe(403);
    use("OPEN", { exists: false });
    expect((await prep("accept_commitment", { commitmentId: "d".repeat(64) }, EXE)).status).toBe(404);
  });
  it("without a sender the role is skipped and a warning says so", async () => {
    use("OPEN");
    const r = await prep("accept_commitment", { commitmentId: CID });
    expect(r.json.data.checks.role).toBe("skipped");
    expect(r.json.data.warnings.join(" ")).toContain("role was not checked");
  });
  it("submit_delivery: accepted kinds from the commitment, limits in bytes, encoding once", async () => {
    use("ACCEPTED");
    const ok = await prep("submit_delivery", { commitmentId: CID, content: CONTENT, evidence: EVIDENCE }, EXE);
    expect(ok.status).toBe(200);
    expect(ok.json.data.args).toEqual([CID, CONTENT, JSON.stringify(EVIDENCE)]);
    const kind = await prep("submit_delivery", { commitmentId: CID, content: "c", evidence: [{ id: "E1", kind: "ARTIFACT", content: "x" }] }, EXE);
    expect(kind.json.error.details[0].path).toBe("evidence.0.kind");
    expect((await prep("submit_delivery", { commitmentId: CID, content: "é".repeat(3001) }, EXE)).json.error.details[0].path).toBe("content");
    expect((await prep("submit_delivery", { commitmentId: CID, content: "c", evidence: [{ id: "E1", kind: "TEXT", content: "x", extra: 1 }] }, EXE)).json.error.code).toBe("VALIDATION_ERROR");
    expect((await prep("submit_delivery", { commitmentId: CID, content: "c" }, REQ)).status).toBe(403);
  });
  it("create_challenge: only known criteria; every criterion is evaluated (stated in the docs)", async () => {
    use("SUBMITTED");
    const ok = await prep("create_challenge", { commitmentId: CID, statement: STATEMENT, disputedCriterionIds: ["C1"] }, REQ);
    expect(ok.json.data.args).toEqual([CID, STATEMENT, '["C1"]', "[]"]);
    expect((await prep("create_challenge", { commitmentId: CID, statement: "s", disputedCriterionIds: ["C9"] }, REQ)).json.error.details[0].path).toBe("disputed");
    expect((await prep("create_challenge", { commitmentId: CID, statement: "s", disputedCriterionIds: ["C1"] }, EXE)).status).toBe(403);
  });
  it("adjudicate: anyone may relay; material is pre-checked against on-chain metadata", async () => {
    use("CHALLENGED");
    const params = { commitmentId: CID, content: CONTENT, evidence: EVIDENCE, challengeStatement: STATEMENT, disputedCriterionIds: ["C1"], challengeEvidence: [] };
    const ok = await prep("adjudicate", params, OTHER);
    expect(ok.status).toBe(200);
    expect(ok.json.data.args).toEqual([CID, CONTENT, JSON.stringify(EVIDENCE), STATEMENT, '["C1"]', "[]"]);
    expect(ok.json.data.warnings.join(" ")).toContain("Send exactly these strings");
    expect((await prep("adjudicate", params)).status).toBe(200);
    for (const over of [{ content: CONTENT + " " }, { evidence: [] }, { challengeStatement: STATEMENT + "!" }, { disputedCriterionIds: ["C2"] }]) {
      const bad = await prep("adjudicate", { ...params, ...over }, OTHER);
      expect(bad.status).toBe(422);
      expect(bad.json.error.code).toBe("HASH_MISMATCH");
    }
    use("SUBMITTED");
    expect((await prep("adjudicate", params, OTHER)).status).toBe(409);
  });
  it("rejects unknown methods, unknown fields and bad flags; checkState:false reads nothing", async () => {
    expect((await prep("transfer", {})).json.error.code).toBe("VALIDATION_ERROR");
    expect((await call(preparePOST, "/x", { body: { method: "accept_commitment", params: { commitmentId: CID }, surprise: 1 } })).status).toBe(400);
    expect((await call(preparePOST, "/x", { body: { method: "accept_commitment", params: { commitmentId: CID }, checkState: "yes" } })).status).toBe(400);
    const n = chain.seen.length;
    const off = await call(preparePOST, "/x", { body: { method: "accept_commitment", params: { commitmentId: CID }, checkState: false } });
    expect(off.status).toBe(200);
    expect(off.json.data.checks).toMatchObject({ state: "skipped", limits: "documented" });
    expect(chain.seen.length).toBe(n);
  });
  it("chain unreachable while checking state: 503, never a silent skip", async () => {
    chain.state.down = true;
    expect((await prep("accept_commitment", { commitmentId: CID }, EXE)).status).toBe(503);
  });
});

describe("POST /transactions/relay", () => {
  it("is disabled by default", async () => {
    const { raw } = await craft({});
    const r = await call(relayPOST, "/x", { body: { signedTransaction: raw } });
    expect(r.status).toBe(403);
    expect(r.json.error.code).toBe("RELAY_DISABLED");
    expect(chain.raws).toHaveLength(0);
  });
  it("when enabled: validates, then forwards exactly the signed bytes and returns 202", async () => {
    process.env.AGENTCALL_ENABLE_RELAY = "true";
    const { raw, signer } = await craft({});
    const r = await call(relayPOST, "/x", { body: { signedTransaction: raw } });
    expect(r.status).toBe(202);
    expect(r.json.data.accepted).toMatchObject({ signer, method: "accept_commitment" });
    expect(r.json.data.evmTransactionHash).toBe("0x" + "ab".repeat(32));
    expect(r.json.data.transactionHash).toBe(r.json.data.evmTransactionHash);
    expect(chain.raws.at(-1)).toBe(raw);
  });
  it("never forwards invalid or disallowed transactions", async () => {
    process.env.AGENTCALL_ENABLE_RELAY = "true";
    const before = chain.raws.length;
    for (const [raw, status] of [[(await craft({ chainId: 1 })).raw, 422], [(await craft({ to: OTHER })).raw, 403], [(await craft({ sender: REQ })).raw, 403], [(await craft({ method: "nope" })).raw, 403], ["0xzz", 400]] as const) {
      expect((await call(relayPOST, "/x", { body: { signedTransaction: raw } })).status).toBe(status);
    }
    expect((await call(relayPOST, "/x", { body: { signedTransaction: "0x00", other: 1 } })).status).toBe(400);
    expect(chain.raws.length).toBe(before);
  });
  it("maps upstream nonce and funds errors", async () => {
    process.env.AGENTCALL_ENABLE_RELAY = "true";
    const { raw } = await craft({});
    chain.state.sendRaw = "nonce";
    expect((await call(relayPOST, "/x", { body: { signedTransaction: raw } })).json.error.code).toBe("INVALID_STATE");
    chain.state.sendRaw = "funds";
    const f = await call(relayPOST, "/x", { body: { signedTransaction: raw } });
    expect(f.status).toBe(402);
    expect(f.json.error.code).toBe("INSUFFICIENT_FUNDS");
    chain.state.sendRaw = "ok";
    chain.state.down = true;
    expect((await call(relayPOST, "/x", { body: { signedTransaction: raw } })).status).toBe(503);
  });
});
