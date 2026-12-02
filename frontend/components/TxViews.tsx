"use client";

import { WRITE_LABELS } from "@/lib/contracts/codec";
import { explorerTxUrl } from "@/lib/config";
import { useTx } from "@/lib/transactions/TxProvider";
import { txForCommitment, type StoredTx, type TxPhase } from "@/lib/transactions/store";
import { CONTRACT_ADDRESS } from "@/lib/config";
import { Button, TechValue } from "./ui";

const SEGMENTS = ["Signed", "Submitted", "Consensus", "Decided", "Result checked", "Finalized"];

export function segmentsFor(phase: TxPhase, success: boolean | null): { on: number; bad: number | null } {
  switch (phase) {
    case "submitted":
    case "queued": return { on: 2, bad: null };
    case "consensus": return { on: 3, bad: null };
    case "decided": return success === false ? { on: 4, bad: 5 } : { on: 5, bad: null };
    case "finalized": return success === false ? { on: 4, bad: 5 } : { on: 6, bad: null };
    case "undetermined": return { on: 3, bad: 4 };
    case "canceled": return { on: 2, bad: 3 };
    case "timeout": return { on: 2, bad: null };
  }
}

export function phaseText(phase: TxPhase, success: boolean | null): string {
  switch (phase) {
    case "submitted": return "Submitted, waiting to be picked up";
    case "queued": return "Waiting in the queue";
    case "consensus": return "Validators are executing it";
    case "decided": return success === false ? "Decided, but the contract call failed" : "Decided, not final yet. Treat the result as provisional.";
    case "finalized": return success === false ? "Finalized, but the contract call failed" : "Finalized and the contract call succeeded";
    case "undetermined": return "Validators could not reach a decision. Nothing was saved.";
    case "canceled": return "Canceled by the network. Nothing was saved.";
    case "timeout": return "Still waiting. We stopped checking, but the transaction may still complete.";
  }
}

export function TxStrip({ phase, success }: { phase: TxPhase; success: boolean | null }) {
  const s = segmentsFor(phase, success);
  return (
    <div className="my-2 grid grid-cols-6 gap-[3px]" role="img" aria-label={`Transaction progress: ${phaseText(phase, success)}`}>
      {SEGMENTS.map((name, i) => (
        <i key={name} title={name} className="tx-seg block" data-on={i < s.on} data-bad={s.bad === i + 1 || (s.bad !== null && i === s.bad - 1)} />
      ))}
    </div>
  );
}

function TxRow({ tx }: { tx: StoredTx }) {
  const { snapshots, resume } = useTx();
  const snap = snapshots[tx.hash];
  const phase = snap?.phase ?? tx.phase;
  const success = snap ? snap.success : tx.success;
  const errorText = snap?.errorText ?? tx.errorText;
  return (
    <li className="border-t border-line py-3 first:border-t-0">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <b>{WRITE_LABELS[tx.method]}</b>
        <span className="flex items-center gap-1"><TechValue value={tx.hash} label="transaction hash" head={8} tail={4} />
          <a className="text-signal underline" href={explorerTxUrl(tx.hash)} target="_blank" rel="noreferrer">Explorer</a></span>
      </div>
      <TxStrip phase={phase} success={success} />
      <p className="text-[13px] text-ink-soft" aria-live="polite">{phaseText(phase, success)}</p>
      {success === false && errorText && <p role="alert" className="mt-1 break-words text-[13px] text-brick">{errorText}</p>}
      <details className="mt-2 text-[13px]">
        <summary className="cursor-pointer text-signal">Technical details</summary>
        <dl className="m-0 mt-1 grid gap-0.5 break-all text-ink-soft">
          <div><dt className="inline font-semibold">Hash: </dt><dd className="m-0 inline font-mono">{tx.hash}</dd></div>
          <div><dt className="inline font-semibold">Sender: </dt><dd className="m-0 inline font-mono">{tx.sender}</dd></div>
          <div><dt className="inline font-semibold">Method: </dt><dd className="m-0 inline font-mono">{tx.method}</dd></div>
          <div><dt className="inline font-semibold">Network status: </dt><dd className="m-0 inline font-mono">{snap?.statusName ?? "not read yet"}</dd></div>
          <div><dt className="inline font-semibold">Execution result: </dt><dd className="m-0 inline font-mono">{snap?.executionResult || "not known yet"}</dd></div>
        </dl>
      </details>
      {phase === "timeout" && <div className="mt-2"><Button variant="secondary" onClick={() => resume(tx.hash)}>Keep checking this transaction</Button></div>}
    </li>
  );
}

/** Transactions this browser sent for one exact commitment id. */
export function TxList({ commitmentId }: { commitmentId: string }) {
  useTx(); // re-render on snapshot changes
  const txs = txForCommitment(commitmentId, CONTRACT_ADDRESS);
  if (txs.length === 0) return null;
  return (
    <section aria-labelledby="tx-h">
      <h3 id="tx-h" className="mb-1 text-base">Transactions (network)</h3>
      <p className="text-[13px] text-ink-soft">Network progress is separate from the commitment status.</p>
      <ul className="m-0 list-none p-0">{txs.slice(0, 5).map((t) => <TxRow key={t.hash} tx={t} />)}</ul>
    </section>
  );
}
