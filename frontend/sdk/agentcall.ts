/**
 * AgentCall client: a thin, dependency-light helper for the AgentCall HTTP API.
 *
 * Non-custodial by design. The API never signs. `sendPrepared` signs with the account YOU pass
 * (a genlayer-js account you control) and sends straight to the GenLayer RPC, so the contract sees
 * your real address as `msg.sender`. Reads and status tracking go through the API.
 *
 * Needs: Node 20+ (fetch), `genlayer-js` 2.0.0 (only for `sendPrepared`).
 */

// ---- types (mirror the OpenAPI schemas) -----------------------------------------------------

export type WriteMethod =
  | "create_commitment" | "accept_commitment" | "reject_commitment" | "cancel_commitment"
  | "submit_delivery" | "create_challenge" | "close_uncontested" | "adjudicate";

export interface EvidenceItem { id: string; kind: "TEXT" | "STRUCTURED" | "CONTENT_HASH" | "ARTIFACT" | "EXTERNAL_REFERENCE"; content: string }
export interface Criterion { id: string; text: string }

export interface PrepareRequest {
  method: WriteMethod;
  /** The wallet that will sign. Enables role and state checks. */
  sender?: string;
  checkState?: boolean;
  params: Record<string, unknown>;
}

export interface PreparedCall {
  method: WriteMethod;
  functionName: WriteMethod;
  contract: string;
  chainId: number;
  args: string[];
  argNames: string[];
  signer: { required: "requester" | "executor" | "anyone"; note: string };
  requiredStatus: string | null;
  expectedStatusAfter: string;
  derived: { commitmentId?: string };
  warnings: string[];
  idempotencyKey: string;
}

export interface TransactionView {
  hash: string;
  kind: "genlayer" | "evm" | "unknown";
  snapshot?: { phase: string; statusName: string; executionResult: string; success: boolean | null; errorText?: string };
  finalized?: boolean;
  success: boolean | null;
  code: "TRANSACTION_PENDING" | "CONSENSUS_UNDETERMINED" | "EXECUTION_FAILED" | null;
  genlayerTransactionId?: string | null;
  interpretation: string;
  explorerUrl: string;
}

export class AgentCallApiError extends Error {
  constructor(public readonly status: number, public readonly code: string, message: string, public readonly details?: unknown, public readonly requestId?: string) {
    super(message);
    this.name = "AgentCallApiError";
  }
}

type Fetch = typeof fetch;
export interface AgentCallOptions { baseUrl: string; fetch?: Fetch; timeoutMs?: number }

// ---- API client ----------------------------------------------------------------------------

export class AgentCallApi {
  private readonly base: string;
  private readonly f: Fetch;
  private readonly timeoutMs: number;
  constructor(o: AgentCallOptions) {
    this.base = o.baseUrl.replace(/\/+$/, "");
    this.f = o.fetch ?? fetch;
    this.timeoutMs = o.timeoutMs ?? 20_000;
  }

  private async req<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
    const res = await this.f(`${this.base}${path}`, {
      method,
      headers: body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    const json = (await res.json().catch(() => null)) as { success?: boolean; data?: T; error?: { code: string; message: string; details?: unknown }; meta?: { requestId?: string } } | null;
    if (!json || typeof json.success !== "boolean") throw new AgentCallApiError(res.status, "BAD_RESPONSE", `Unexpected response (HTTP ${res.status}).`);
    if (!json.success && json.error) throw new AgentCallApiError(res.status, json.error.code, json.error.message, json.error.details, json.meta?.requestId);
    return json.data as T;
  }

  health = (deep = false) => this.req<{ status: "ok" | "degraded"; checks: unknown[] }>("GET", `/api/v1/health${deep ? "?deep=true" : ""}`);
  network = () => this.req<Record<string, unknown>>("GET", "/api/v1/network");
  contract = (verify = false) => this.req<Record<string, unknown>>("GET", `/api/v1/contract${verify ? "?verify=true" : ""}`);
  limits = () => this.req<{ limits: Record<string, number | string[]> }>("GET", "/api/v1/limits");
  computeCommitmentId = (requester: string, nonce: string) => this.req<{ commitmentId: string }>("POST", "/api/v1/commitments/compute-id", { requester, nonce });
  commitment = (id: string, o: { viewer?: string; finality?: "latest" | "final" } = {}) =>
    this.req<{ commitment: Record<string, unknown>; viewer?: { role: string; availableActions: WriteMethod[] } }>("GET", `/api/v1/commitments/${id}${qs(o)}`);
  submission = (id: string, finality?: "latest" | "final") => this.req<{ submission: Record<string, unknown> }>("GET", `/api/v1/submissions/${id}${qs({ finality })}`);
  challenge = (id: string, finality?: "latest" | "final") => this.req<{ challenge: Record<string, unknown> }>("GET", `/api/v1/challenges/${id}${qs({ finality })}`);
  adjudication = (id: string, finality?: "latest" | "final") => this.req<{ adjudication: Record<string, unknown> }>("GET", `/api/v1/adjudications/${id}${qs({ finality })}`);
  transaction = (hash: string) => this.req<TransactionView>("GET", `/api/v1/transactions/${hash}`);
  prepare = (r: PrepareRequest) => this.req<PreparedCall>("POST", "/api/v1/transactions/prepare", r);
  /** Only when the deployment enables the relay. */
  relay = (signedTransaction: string) => this.req<{ evmTransactionHash: string }>("POST", "/api/v1/transactions/relay", { signedTransaction });
}

function qs(o: Record<string, string | undefined>): string {
  const p = Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => `${k}=${encodeURIComponent(v as string)}`);
  return p.length ? `?${p.join("&")}` : "";
}

// ---- sending (non-custodial) ----------------------------------------------------------------

/** Remembers which operation was already sent, so a retry after a timeout never sends twice. */
export interface TxStore { get(key: string): string | undefined; set(key: string, hash: string): void }
export class MemoryTxStore implements TxStore {
  private m = new Map<string, string>();
  get = (k: string) => this.m.get(k);
  set = (k: string, h: string) => void this.m.set(k, h);
}

/** The subset of a genlayer-js client used here (so any 2.x client works and tests can fake it). */
export interface SigningClient {
  estimateTransactionFeesForWrite: (a: { address: `0x${string}`; functionName: string; args: string[]; value: bigint }) => Promise<{ distribution: unknown; feeValue: bigint; messageAllocations?: unknown }>;
  writeContract: (a: { address: `0x${string}`; functionName: string; args: string[]; value: bigint; fees: unknown }) => Promise<unknown>;
}

export interface SendResult { hash: string; reused: boolean; feeValue?: bigint }

/**
 * Estimates the fees, signs with the client's own account and submits ONCE. If `store` already has
 * a hash for this operation (`prepared.idempotencyKey`), nothing is sent and that hash is returned.
 * A thrown error means "not sent"; after a hash exists never call this again for the same key.
 */
export async function sendPrepared(client: SigningClient, prepared: PreparedCall, store: TxStore = new MemoryTxStore()): Promise<SendResult> {
  const known = store.get(prepared.idempotencyKey);
  if (known) return { hash: known, reused: true };
  const address = prepared.contract as `0x${string}`;
  const est = await client.estimateTransactionFeesForWrite({ address, functionName: prepared.functionName, args: prepared.args, value: 0n });
  const fees: Record<string, unknown> = { distribution: est.distribution, feeValue: est.feeValue };
  if (est.messageAllocations) fees.messageAllocations = est.messageAllocations;
  const hash = await client.writeContract({ address, functionName: prepared.functionName, args: prepared.args, value: 0n, fees });
  if (typeof hash !== "string" || !/^0x[0-9a-fA-F]{64}$/.test(hash)) throw new Error("The SDK did not return a transaction hash.");
  store.set(prepared.idempotencyKey, hash);
  return { hash, reused: false, feeValue: est.feeValue };
}

export interface WaitOptions { intervalMs?: number; timeoutMs?: number; signal?: AbortSignal; sleep?: (ms: number) => Promise<void> }
export interface WaitResult { view: TransactionView | null; settled: boolean; timedOut: boolean }

/**
 * Polls the API until the transaction is finalized, undetermined or canceled. A 404 right after
 * sending only means "not indexed yet". On timeout it returns `timedOut: true`: that is NOT a
 * failure and the transaction may still complete, so keep the hash and never re-send.
 * `success` is true only for ACCEPTED/FINALIZED with FINISHED_WITH_RETURN; wait for `finalized`
 * before treating a result as irreversible.
 */
export async function waitForTransaction(api: AgentCallApi, hash: string, o: WaitOptions = {}): Promise<WaitResult> {
  const interval = o.intervalMs ?? 3000;
  const deadline = Date.now() + (o.timeoutMs ?? 10 * 60_000);
  const sleep = o.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  let view: TransactionView | null = null;
  while (!o.signal?.aborted) {
    try {
      view = await api.transaction(hash);
      const phase = view.snapshot?.phase;
      if (view.finalized || phase === "undetermined" || phase === "canceled") return { view, settled: true, timedOut: false };
    } catch (e) {
      if (!(e instanceof AgentCallApiError) || !["NOT_FOUND", "RPC_UNAVAILABLE", "UPSTREAM_ERROR"].includes(e.code)) throw e;
    }
    if (Date.now() >= deadline) return { view, settled: false, timedOut: true };
    await sleep(interval);
  }
  return { view, settled: false, timedOut: false };
}
