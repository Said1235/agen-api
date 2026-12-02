import { readJson, writeJson } from "../storage";
import type { WriteMethod } from "../contracts/codec";

const KEY = "agentcall.transactions.v1";

export type TxPhase =
  | "submitted" | "queued" | "consensus" | "decided" | "finalized"
  | "undetermined" | "canceled" | "timeout";

export interface StoredTx {
  hash: string;
  method: WriteMethod;
  /** Exact record id this transaction was meant for (derived, never guessed). */
  commitmentId: string;
  sender: string;
  contract: string;
  createdAt: number;
  phase: TxPhase;
  /** true/false once the execution result is known, null before. */
  success: boolean | null;
  errorText?: string;
}

/** A transaction that is over, so the same operation may be tried again. */
export function isTerminal(t: Pick<StoredTx, "phase" | "success">): boolean {
  if (t.phase === "undetermined" || t.phase === "canceled") return true;
  if (t.success === false) return true;
  return t.phase === "finalized";
}

export function listTx(): StoredTx[] {
  return readJson<StoredTx[]>(KEY, []);
}
export function saveTx(tx: StoredTx): void {
  const all = listTx().filter((t) => t.hash !== tx.hash);
  all.push(tx);
  writeJson(KEY, all.slice(-100));
}
export function updateTx(hash: string, patch: Partial<StoredTx>): StoredTx | null {
  const all = listTx();
  const i = all.findIndex((t) => t.hash === hash);
  const cur = all[i];
  if (!cur) return null;
  const next = { ...cur, ...patch };
  all[i] = next;
  writeJson(KEY, all);
  return next;
}
/** An unfinished transaction for the same operation: submitting again would duplicate it. */
export function findInFlight(method: WriteMethod, commitmentId: string, contract: string): StoredTx | undefined {
  return listTx().find(
    (t) => t.method === method && t.commitmentId === commitmentId && t.contract === contract && !isTerminal(t),
  );
}
export function txForCommitment(commitmentId: string, contract: string): StoredTx[] {
  return listTx()
    .filter((t) => t.commitmentId === commitmentId && t.contract === contract)
    .sort((a, b) => b.createdAt - a.createdAt);
}
