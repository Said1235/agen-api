import { isSuccessful } from "genlayer-js";
import type { GenLayerTransaction, TransactionHash } from "genlayer-js/types";
import { errorText } from "../contracts/errors";
import type { TxPhase } from "./store";

export interface TxSnapshot {
  phase: TxPhase;
  statusName: string;
  executionResult: string;
  /** Known only once the decision exists: status ACCEPTED/FINALIZED AND FINISHED_WITH_RETURN. */
  success: boolean | null;
  errorText?: string;
}

const CONSENSUS = new Set([
  "PROPOSING", "COMMITTING", "REVEALING", "LEADER_REVEALING", "LEADER_TIMEOUT",
  "VALIDATORS_TIMEOUT", "APPEAL_COMMITTING", "APPEAL_REVEALING",
]);

/** Pull a readable error out of a failed execution, if the SDK gave us one. */
function executionErrorText(tx: GenLayerTransaction): string | undefined {
  try {
    const blob = JSON.stringify(tx.data ?? {}, (_k, v: unknown) => (typeof v === "bigint" ? v.toString() : v));
    const m = /\[(EXPECTED|LLM_ERROR)\][^"\\]*/.exec(blob);
    if (m) return m[0].trim();
  } catch {
    /* ignore */
  }
  return undefined;
}

/**
 * Maps a transaction to our phases. Protocol status and execution result are
 * kept separate: `success` requires BOTH a decided/finalized status and the
 * SDK's `isSuccessful` (FINISHED_WITH_RETURN). ACCEPTED alone is never success.
 */
/** Same mapping as the SDK's `executionResultNumberToName`. Studio payloads carry only the number. */
const EXECUTION_RESULT_NAMES: Record<string, string> = {
  "0": "NOT_VOTED", "1": "FINISHED_WITH_RETURN", "2": "FINISHED_WITH_ERROR", "3": "TIMEOUT", "4": "NONDET_DISAGREE", "5": "DETERMINISTIC_VIOLATION",
};

export function snapshotOf(tx: GenLayerTransaction): TxSnapshot {
  const statusName = String(tx.statusName ?? "UNINITIALIZED");
  const numeric = (tx as { txExecutionResult?: number }).txExecutionResult;
  const executionResult = String(tx.txExecutionResultName ?? (numeric === undefined ? "" : (EXECUTION_RESULT_NAMES[String(numeric)] ?? "")));
  const base = { statusName, executionResult };
  if (statusName === "FINALIZED" || statusName === "ACCEPTED") {
    const ok = isSuccessful(tx);
    return {
      ...base,
      phase: statusName === "FINALIZED" ? "finalized" : "decided",
      success: ok,
      errorText: ok ? undefined : executionErrorText(tx) ?? (executionResult || "Execution did not finish with a return value."),
    };
  }
  if (statusName === "UNDETERMINED") return { ...base, phase: "undetermined", success: false };
  if (statusName === "CANCELED") return { ...base, phase: "canceled", success: false };
  if (statusName === "PENDING") return { ...base, phase: "queued", success: null };
  if (CONSENSUS.has(statusName)) return { ...base, phase: "consensus", success: null };
  return { ...base, phase: "submitted", success: null };
}

export interface ReaderClient {
  getTransaction: (args: { hash: TransactionHash }) => Promise<GenLayerTransaction>;
}

export interface TrackOptions {
  client: ReaderClient;
  hash: string;
  onUpdate: (s: TxSnapshot) => void;
  signal?: AbortSignal;
  pollMs?: number;
  /** After this long we stop polling and report `timeout`; the hash stays tracked and can be resumed. */
  maxMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Follows ONE exact transaction hash until it is finalized (or undetermined /
 * canceled). A failing lookup right after submission is normal (not indexed
 * yet) and is retried. Never submits anything.
 */
export async function trackTransaction(o: TrackOptions): Promise<TxSnapshot> {
  const pollMs = o.pollMs ?? 3000;
  const maxMs = o.maxMs ?? 15 * 60_000;
  const sleep = o.sleep ?? defaultSleep;
  const started = Date.now();
  let last: TxSnapshot = { phase: "submitted", statusName: "UNINITIALIZED", executionResult: "", success: null };
  o.onUpdate(last);
  while (!o.signal?.aborted) {
    try {
      const tx = await o.client.getTransaction({ hash: o.hash as TransactionHash });
      last = snapshotOf(tx);
      o.onUpdate(last);
      if (last.phase === "finalized" || last.phase === "undetermined" || last.phase === "canceled") return last;
    } catch (e) {
      // Not indexed yet or a transient RPC failure: keep the previous snapshot and retry.
      void errorText(e);
    }
    if (Date.now() - started > maxMs) {
      last = { ...last, phase: "timeout" };
      o.onUpdate(last);
      return last;
    }
    await sleep(pollMs);
  }
  return last;
}
