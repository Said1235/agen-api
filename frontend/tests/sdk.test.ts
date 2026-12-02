import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAccount, createClient, generatePrivateKey } from "genlayer-js";
import { studionet } from "genlayer-js/chains";
import { AgentCallApi, AgentCallApiError, MemoryTxStore, sendPrepared, waitForTransaction, type SigningClient } from "@/sdk/agentcall";
import { GET as commitmentGET } from "@/app/api/v1/commitments/[commitmentId]/route";
import { GET as txGET } from "@/app/api/v1/transactions/[transactionHash]/route";
import { POST as preparePOST } from "@/app/api/v1/transactions/prepare/route";
import { startChain, type MockChain } from "./helpers/chain";
import { CID, TX, views } from "./helpers/api";
import { parseTransaction } from "viem";

let chain: MockChain;
beforeAll(async () => { chain = await startChain(); process.env.GENLAYER_RPC_URL = chain.url; });
afterAll(async () => { await chain.close(); delete process.env.GENLAYER_RPC_URL; });

type H = (req: Request, ctx?: { params?: Promise<Record<string, string>> }) => Promise<Response>;
/** Routes the SDK's HTTP calls straight into the real Route Handlers (no network between them). */
const localFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = new URL(String(input));
  const req = new Request(url, init);
  let m: RegExpMatchArray | null;
  let h: H; let params: Record<string, string> = {};
  if ((m = url.pathname.match(/^\/api\/v1\/commitments\/([0-9a-f]{64})$/))) { h = commitmentGET as H; params = { commitmentId: m[1]! }; }
  else if ((m = url.pathname.match(/^\/api\/v1\/transactions\/(0x[0-9a-f]{64})$/))) { h = txGET as H; params = { transactionHash: m[1]! }; }
  else if (url.pathname === "/api/v1/transactions/prepare") h = preparePOST as H;
  else throw new Error("unrouted " + url.pathname);
  return h(req, { params: Promise.resolve(params) });
}) as typeof fetch;

const api = new AgentCallApi({ baseUrl: "http://agentcall.test", fetch: localFetch });
const EXE_PK = generatePrivateKey();
const exe = createAccount(EXE_PK);

describe("SDK: non-custodial write flow (real genlayer-js client, local RPC)", () => {
  it("prepare -> estimate -> sign with YOUR account -> send once -> track", async () => {
    chain.state.views = views("OPEN");
    // The test commitment names `exe` as executor.
    chain.state.views.get_commitment = () => ({ ...(views("OPEN").get_commitment!([CID]) as object), executor: exe.address });
    const prepared = await api.prepare({ method: "accept_commitment", sender: exe.address, params: { commitmentId: CID } });
    expect(prepared.args).toEqual([CID]);
    expect(prepared.signer.required).toBe("executor");

    const client = createClient({ chain: studionet, endpoint: chain.url, account: exe });
    // The mock does not implement fee simulation: give the SDK the estimate it would return.
    const signing: SigningClient = {
      estimateTransactionFeesForWrite: async () => ({ distribution: {}, feeValue: 1_000_000_000_000_000n }),
      writeContract: (a) => client.writeContract(a as never),
    };
    const store = new MemoryTxStore();
    const before = chain.raws.length;
    const sent = await sendPrepared(signing, prepared, store);
    // On Studio the SDK returns the EVM hash itself (`if (client.chain.isStudio) return txHash`).
    expect(sent.hash).toBe(TX);
    expect(sent.reused).toBe(false);
    expect(chain.raws.length).toBe(before + 1);
    const tx = parseTransaction(chain.raws.at(-1) as never);
    expect(tx.chainId).toBe(61999);

    // A retry (e.g. after a timeout in the caller) must NOT send a second transaction.
    const again = await sendPrepared(signing, prepared, store);
    expect(again).toMatchObject({ hash: TX, reused: true });
    expect(chain.raws.length).toBe(before + 1);

    chain.state.txs = { [TX]: { hash: TX, status: "FINALIZED", txExecutionResult: 1, data: { calldata: "" } } };
    const done = await waitForTransaction(api, TX, { sleep: async () => undefined });
    expect(done).toMatchObject({ settled: true, timedOut: false });
    expect(done.view).toMatchObject({ finalized: true, success: true });
  });

  it("waitForTransaction: 404 means not indexed yet; timeout is not a failure", async () => {
    chain.state.txs = {};
    let ticks = 0;
    const r = await waitForTransaction(api, TX, { timeoutMs: 80, intervalMs: 1, sleep: async () => { ticks++; await new Promise((x) => setTimeout(x, 25)); } });
    expect(r).toMatchObject({ settled: false, timedOut: true, view: null });
    expect(ticks).toBeGreaterThan(0);
  });

  it("an accepted transaction with an execution error is not success; undetermined settles as failure", async () => {
    chain.state.txs = { [TX]: { hash: TX, status: "ACCEPTED", txExecutionResult: 2, data: { calldata: "" } } };
    let r = await waitForTransaction(api, TX, { timeoutMs: 60, intervalMs: 1, sleep: async () => new Promise((x) => setTimeout(x, 20)) });
    expect(r.view).toMatchObject({ success: false, code: "EXECUTION_FAILED", finalized: false });
    chain.state.txs = { [TX]: { hash: TX, status: "UNDETERMINED", data: { calldata: "" } } };
    r = await waitForTransaction(api, TX, { sleep: async () => undefined });
    expect(r).toMatchObject({ settled: true });
    expect(r.view).toMatchObject({ success: false, code: "CONSENSUS_UNDETERMINED" });
  });

  it("API errors surface as typed errors with code, status and details", async () => {
    chain.state.views = views("OPEN");
    await expect(api.prepare({ method: "accept_commitment", sender: "0x" + "9".repeat(40), params: { commitmentId: CID } })).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 });
    const e = await api.prepare({ method: "submit_delivery", params: { commitmentId: CID, content: "" } }).catch((x) => x);
    expect(e).toBeInstanceOf(AgentCallApiError);
    expect(e.code).toBe("VALIDATION_ERROR");
    expect(e.details[0].path).toBe("content");
    expect(e.requestId).toMatch(/^[0-9a-f-]{36}$/);
  });
});
