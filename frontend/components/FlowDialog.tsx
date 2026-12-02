"use client";

import { formatEther } from "viem";
import { WRITE_LABELS } from "@/lib/contracts/codec";
import type { ContractError } from "@/lib/contracts/errors";
import { useWriteFlow } from "@/lib/hooks";
import { ACTION_FACTS } from "@/lib/wording";
import { Button, Modal, Notice } from "./ui";

type Flow = ReturnType<typeof useWriteFlow>;

export function FlowError({ error, onDismiss }: { error: ContractError | null; onDismiss: () => void }) {
  if (!error) return null;
  return (
    <div className="mt-3">
      <Notice tone="error" title={error.message}>
        {error.detail && <p className="mt-1 break-words font-mono text-[12px]">{error.detail}</p>}
        <button type="button" className="mt-2 text-sm font-semibold underline" onClick={onDismiss}>Dismiss</button>
      </Notice>
    </div>
  );
}

/** Review step: exact summary and fee, then the wallet signature. */
export function FlowDialog({ flow, summary, danger = false }: { flow: Flow; summary: React.ReactNode; danger?: boolean }) {
  const open = flow.step === "review" || flow.step === "signing";
  const p = flow.pending;
  return (
    <Modal open={open} onClose={() => flow.step !== "signing" && flow.reset()} title={p ? WRITE_LABELS[p.call.method] : "Review"}>
      <div className="grid gap-4">
        <div className="text-[15px]">{summary}</div>
        {p && ACTION_FACTS[p.call.method] && (
          <dl className="m-0 grid gap-1.5 rounded-md bg-mist p-3 text-sm">
            <div><dt className="inline font-semibold">Who can do this: </dt><dd className="m-0 inline text-ink-soft">{ACTION_FACTS[p.call.method]?.who}</dd></div>
            <div><dt className="inline font-semibold">Can it be undone: </dt><dd className="m-0 inline text-ink-soft">{ACTION_FACTS[p.call.method]?.reversible}</dd></div>
            <div><dt className="inline font-semibold">Cost: </dt><dd className="m-0 inline text-ink-soft">A network fee in GEN. No payment to anyone.</dd></div>
            <div><dt className="inline font-semibold">Afterwards: </dt><dd className="m-0 inline text-ink-soft">{ACTION_FACTS[p.call.method]?.next} The result appears once the network has decided the transaction.</dd></div>
          </dl>
        )}
        <Notice tone="warn">Everything you submit is public transaction data. Browser storage is not private.</Notice>
        {p && (
          <p className="text-sm">
            Estimated network fee deposit: <b>{formatEther(p.quote.feeValue)} GEN</b>. AgentCall has no payments or escrow; this is only the
            Studio transaction fee.
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="quiet" onClick={flow.reset} disabled={flow.step === "signing"}>Cancel</Button>
          <Button variant={danger ? "danger" : "primary"} onClick={() => void flow.confirm()} disabled={flow.step === "signing"}>
            {flow.step === "signing" ? "Waiting for your wallet…" : "Sign and send"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
