import { createClient } from "genlayer-js";
import { studionet } from "genlayer-js/chains";
import type { GenLayerTransaction } from "genlayer-js/types";
import { AgentRecallAdapter, type ChainClient } from "../contracts/adapter";
import { ContractError } from "../contracts/errors";
import { snapshotOf, type TxSnapshot } from "../transactions/track";
import { ApiError } from "./http";
import { serverConfig } from "./env";
import { genlayerTxIdFromLogs } from "./relay";
import type { HealthClient } from "../health";

/** Server read client. No account: this server never signs. */
export function readClient() {
  const { rpcUrl } = serverConfig();
  return createClient({ chain: studionet, endpoint: rpcUrl });
}

export function requireContract(): string {
  const cfg = serverConfig();
  if (!cfg.contractAddress) throw new ApiError("CONFIGURATION_ERROR", "The configured contract address is not a valid address.");
  return cfg.contractAddress;
}

export function adapter(): AgentRecallAdapter {
  return new AgentRecallAdapter(requireContract(), readClient() as unknown as ChainClient);
}

export function healthClient(): HealthClient & { getContractCode?: (a: `0x${string}`) => Promise<unknown> } {
  return readClient() as unknown as HealthClient;
}

async function rpc(method: string, params: unknown[]): Promise<unknown> {
  const { rpcUrl } = serverConfig();
  let res: Response;
  try {
    res = await fetch(rpcUrl, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }), signal: AbortSignal.timeout(15_000) });
  } catch {
    throw new ApiError("RPC_UNAVAILABLE", "The GenLayer RPC is not reachable.");
  }
  if (!res.ok) throw new ApiError("RPC_UNAVAILABLE", `The GenLayer RPC answered HTTP ${res.status}.`);
  const body = (await res.json()) as { result?: unknown; error?: { code?: number; message?: string } };
  if (body.error) {
    const msg = String(body.error.message ?? "");
    if (/nonce too low|already known|replacement/i.test(msg)) throw new ApiError("INVALID_STATE", "Nonce conflict: that nonce is already used or pending.");
    if (/insufficient funds/i.test(msg)) throw new ApiError("INSUFFICIENT_FUNDS", "The sender cannot pay the transaction fee.");
    throw new ApiError("UPSTREAM_ERROR", `The RPC rejected the request${body.error.code ? ` (${body.error.code})` : ""}.`);
  }
  return body.result;
}

/** Forwards an already validated raw transaction. Returns the EVM transaction hash. */
export async function sendRawTransaction(raw: string): Promise<string> {
  const r = await rpc("eth_sendRawTransaction", [raw]);
  if (typeof r !== "string") throw new ApiError("UPSTREAM_ERROR", "The RPC did not return a transaction hash.");
  return r;
}

export interface TransactionView {
  hash: string;
  kind: "genlayer" | "evm" | "unknown";
  /** Present when the GenLayer transaction was found. */
  snapshot?: TxSnapshot;
  finalized?: boolean;
  /** Present when `hash` was an EVM hash whose receipt links to a GenLayer transaction. */
  genlayerTransactionId?: string | null;
  evmStatus?: "pending" | "success" | "reverted";
  interpretation: string;
}

function interpret(s: TxSnapshot): string {
  switch (s.phase) {
    case "submitted": case "queued": return "Waiting to be picked up by validators. Poll again.";
    case "consensus": return "Validators are executing it. Poll again.";
    case "decided": return s.success === false ? "Decided, but the contract call failed. Nothing was changed." : "Decided, not final yet. Treat the result as provisional and poll until finalized.";
    case "finalized": return s.success === false ? "Finalized, but the contract call failed. Nothing was changed." : "Finalized and the contract call succeeded. Read the record to see the new state.";
    case "undetermined": return "Validators could not reach a decision. Nothing was saved. This is not a verdict; a new transaction may be sent.";
    case "canceled": return "Canceled by the network. Nothing was saved.";
    default: return "Still waiting.";
  }
}

/** Looks a hash up as a GenLayer transaction id, then as an EVM hash (relay flow). */
export async function describeTransaction(hash: string): Promise<TransactionView> {
  const contract = requireContract();
  const client = readClient();
  let tx: GenLayerTransaction | null = null;
  try {
    tx = (await client.getTransaction({ hash: hash as never })) as GenLayerTransaction | null;
  } catch (e) {
    const text = e instanceof Error ? e.message : "";
    if (/fetch failed|ECONN|ENOTFOUND|timeout|Failed to fetch/i.test(text)) throw new ApiError("RPC_UNAVAILABLE", "The GenLayer RPC is not reachable.");
    tx = null;
  }
  if (tx && (tx as { statusName?: string }).statusName) {
    const snapshot = snapshotOf(tx);
    return { hash, kind: "genlayer", snapshot, finalized: snapshot.phase === "finalized", interpretation: interpret(snapshot) };
  }
  const receipt = (await rpc("eth_getTransactionReceipt", [hash])) as { status?: string; logs?: unknown } | null;
  if (receipt) {
    const id = genlayerTxIdFromLogs(receipt.logs ?? [], contract);
    const evmStatus = receipt.status === "0x1" ? "success" : "reverted";
    if (id) {
      const inner = await describeTransaction(id);
      return { ...inner, hash, kind: "evm", genlayerTransactionId: id, evmStatus };
    }
    return { hash, kind: "evm", evmStatus, genlayerTransactionId: null, interpretation: evmStatus === "reverted" ? "The EVM transaction reverted. Nothing was added to the GenLayer queue." : "Mined, but no AgentRecall transaction id was found in its logs." };
  }
  throw new ApiError("NOT_FOUND", "No transaction with this hash is known to the RPC yet. If it was just sent, retry shortly; do not send it again.");
}

export function isNotFound(e: unknown): boolean {
  return e instanceof ContractError && e.code === "NOT_FOUND";
}
