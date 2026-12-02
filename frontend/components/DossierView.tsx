"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CONTRACT_ADDRESS, explorerAddressUrl } from "@/lib/config";
import type { Commitment } from "@/lib/contracts/types";
import { useWallet } from "@/lib/genlayer/wallet";
import { useChild, useCommitment, useLimits } from "@/lib/hooks";
import { RAIL_STEPS, STATUS_LABEL, railPosition, roleOf } from "@/lib/lifecycle";
import { getRecord, upsertRecord } from "@/lib/records/registry";
import { NETWORK } from "@/lib/config";
import { RailItem } from "./Rail";
import { ActionPanel } from "./ActionPanel";
import { AdjudicationView } from "./AdjudicationView";
import { ConfigNotice } from "./ConfigNotice";
import { kindLabel } from "./EvidenceEditor";
import { TxList } from "./TxViews";
import { Button, Notice, TechValue } from "./ui";
import { isContractConfigured } from "@/lib/config";

function CopyLink() {
  const [done, setDone] = useState(false);
  return (
    <Button variant="quiet" onClick={() => { void navigator.clipboard?.writeText(window.location.href).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); }); }}>
      {done ? "Link copied" : "Copy link to share"}
    </Button>
  );
}

export function DossierView({ id }: { id: string }) {
  const wallet = useWallet();
  const limits = useLimits();
  const { latest, final, provisional } = useCommitment(id);
  const c = latest.data ?? null;
  const sub = useChild("submission", c?.submissionId ?? "", (a, x) => a.getSubmission(x));
  const ch = useChild("challenge", c?.challengeId ?? "", (a, x) => a.getChallenge(x));
  const adj = useChild("adjudication", c?.adjudicationId ?? "", (a, x) => a.getAdjudication(x));

  // Remember this id in this browser (a convenience list, not a complete on-chain index).
  useEffect(() => {
    if (c && isContractConfigured()) {
      const prev = getRecord(CONTRACT_ADDRESS, c.commitmentId);
      if (!prev || prev.submissionId !== (c.submissionId || undefined) || prev.challengeId !== (c.challengeId || undefined) || prev.adjudicationId !== (c.adjudicationId || undefined)) {
        upsertRecord({ commitmentId: c.commitmentId, contract: CONTRACT_ADDRESS, chainId: NETWORK.chainId, requester: c.requester, executor: c.executor,
          title: c.description.slice(0, 60), submissionId: c.submissionId || undefined, challengeId: c.challengeId || undefined, adjudicationId: c.adjudicationId || undefined });
      }
    }
  }, [c]);

  if (!isContractConfigured()) return <ConfigNotice />;
  if (latest.isLoading) return <p role="status" className="text-ink-soft">Reading this commitment from Studionet…</p>;
  if (latest.isError) return <Notice tone="error" title="Could not read this commitment">{latest.error instanceof Error ? latest.error.message : "Unknown error"}</Notice>;
  if (!c) {
    return (
      <div className="grid max-w-2xl gap-4">
        <Notice tone="info" title="No commitment with this id yet">
          <span className="break-all font-mono text-[13px]">{id}</span>
          <p className="mt-1">If you just sent a transaction to create it, it appears here once the network has decided it.</p>
        </Notice>
        <TxList commitmentId={id} />
        <Link className="text-signal underline" href="/app">Back to the workspace</Link>
      </div>
    );
  }

  const role = roleOf(wallet.address, c);
  const pos = railPosition(c.status);
  const st = (i: number): "done" | "current" | "upcoming" | "exit" =>
    pos.exit && i === pos.current ? "exit" : i < pos.current ? "done" : i === pos.current ? "current" : "upcoming";
  const roleText = { requester: "You are the requester.", executor: "You are the executor.", other: "This wallet is neither party.", visitor: "Connect a wallet to see your role." }[role];

  return (
    <div className="grid gap-9 lg:grid-cols-[minmax(0,1fr)_340px]">
      <main className="max-w-[720px]">
        <h1 className="text-[30px] leading-[1.15] sm:text-[39px]">{c.description}</h1>
        <p className="mt-3 flex flex-wrap items-center gap-x-3 text-sm text-ink-soft">
          <TechValue value={c.commitmentId} label="commitment id" head={10} tail={6} />
          <span>{STATUS_LABEL[c.status]}{provisional && " (not final yet)"}</span>
        </p>
        <p className="mb-8 mt-1 text-[15px] text-ink-soft">
          Requester <TechValue value={c.requester} label="requester address" head={6} tail={4} />. Executor <TechValue value={c.executor} label="executor address" head={6} tail={4} />. {roleText}{" "}
          <a className="text-signal underline" href={explorerAddressUrl(CONTRACT_ADDRESS)} target="_blank" rel="noreferrer">Contract</a>
        </p>
        <div className="mb-6 -mt-4 flex flex-wrap items-center gap-2 text-[13px] text-ink-soft">
          <CopyLink />
          <span>The contract cannot notify the other party. Send them this link or the commitment id.</span>
        </div>
        {provisional && <div className="mb-6"><Notice tone="warn">The latest read differs from the last final read. The status shown is provisional until the network finalizes it.</Notice></div>}
        {final.data === null && <div className="mb-6"><Notice tone="info">This record is not final yet.</Notice></div>}
        <ol className="rail" aria-label="Commitment lifecycle">
          <RailItem state={st(0)} title={RAIL_STEPS[0]}>
            <ul className="m-0 list-none p-0">
              {c.criteria.map((cr) => (
                <li key={cr.id} className="grid grid-cols-[44px_1fr] items-baseline gap-3 border-t border-line py-2.5">
                  <span className="chip justify-self-start">{cr.id}</span><span>{cr.text}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-sm text-ink-soft">Evidence the executor may submit: {c.acceptedEvidenceKinds.map(kindLabel).join(", ")}.</p>
          </RailItem>
          <RailItem state={st(1)} title={pos.exit === "REJECTED" ? "Declined by executor" : pos.exit === "CANCELLED" ? "Withdrawn by requester" : "Accepted"}>
            <p className="text-ink-soft">
              {c.status === "OPEN" ? "Waiting for the executor to accept or decline."
                : pos.exit === "REJECTED" ? "The executor declined. This does not mean they breached anything."
                : pos.exit === "CANCELLED" ? "The requester withdrew this commitment while it was open."
                : "The executor accepted these terms. They can no longer change."}
            </p>
          </RailItem>
          <RailItem state={st(2)} title="Delivery">
            {sub.data ? (
              <div className="text-[15px]">
                <p>Delivery committed. <b>Nothing has been verified.</b></p>
                <p className="text-ink-soft">{sub.data.contentBytes.toLocaleString("en-US")} bytes of text, {sub.data.evidenceCount} evidence item(s). Only hashes are stored on-chain.</p>
                <p className="mt-1 text-sm text-ink-soft">Submission hash <TechValue value={sub.data.submissionHash} label="submission hash" /></p>
              </div>
            ) : <p className="text-ink-soft">{c.status === "OPEN" || c.status === "REJECTED" || c.status === "CANCELLED" ? "No delivery." : "Nothing submitted yet. One delivery is allowed."}</p>}
          </RailItem>
          <RailItem state={st(3)} title={pos.exit === "UNCONTESTED" ? "Closed without adjudication" : "Dispute"}>
            {pos.exit === "UNCONTESTED" ? (
              <Notice tone="info">Closed without adjudication. This is not a verified or fulfilled result.</Notice>
            ) : ch.data ? (
              <div className="grid gap-2 text-[15px]">
                <p>“{ch.data.statement}”</p>
                <p className="text-ink-soft">Disputed: {ch.data.disputedCriterionIds.join(", ")}.</p>
                <Notice tone="warn">Adjudication evaluates every criterion in this commitment, including ones that were not disputed.</Notice>
              </div>
            ) : <p className="text-ink-soft">Opens only if the requester challenges the delivery.</p>}
          </RailItem>
          <RailItem state={st(4)} title="Adjudication">
            {adj.data ? <AdjudicationView a={adj.data} c={c as Commitment} provisional={provisional || final.data?.status !== "ADJUDICATED"} />
              : <p className="text-ink-soft">{c.status === "CHALLENGED" ? "A stored record appears here once validators agree on a result. A failed attempt saves nothing and can be retried." : "A stored record appears here once validators agree on a result."}</p>}
          </RailItem>
        </ol>
      </main>
      {limits.data ? <ActionPanel c={c} role={role} submission={sub.data} challenge={ch.data} limits={limits.data.limits} />
        : <p className="text-sm text-ink-soft">Loading contract limits…</p>}
    </div>
  );
}
