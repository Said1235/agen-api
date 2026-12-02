"use client";

import type { Adjudication, Commitment } from "@/lib/contracts/types";
import { LIMITATION_WORDING, OVERALL_WORDING, REASON_WORDING, evidenceIdLabel } from "@/lib/wording";
import { Notice, StatusMark, TechValue } from "./ui";

export function OutcomeMark({ o }: { o: string }) {
  if (o === "MET") return <StatusMark tone="petrol" icon="check">Met</StatusMark>;
  if (o === "NOT_MET") return <StatusMark tone="brick" icon="cross">Not met</StatusMark>;
  return <StatusMark tone="amber" icon="dash">Evidence cannot decide</StatusMark>;
}

export function AdjudicationView({ a, c, provisional }: { a: Adjudication; c: Commitment; provisional: boolean }) {
  const text = (id: string) => c.criteria.find((x) => x.id === id)?.text ?? "";
  return (
    <div className="grid gap-4">
      {provisional && <Notice tone="warn">Decided, but not final yet. Treat this result as provisional.</Notice>}
      <div>
        <p className="text-sm text-ink-soft">Overall outcome recorded by the contract</p>
        <p className="font-display text-[25px] leading-tight">{a.overallOutcome.replaceAll("_", " ").toLowerCase().replace(/^./, (m) => m.toUpperCase())}</p>
        <p className="text-sm text-ink-soft">{OVERALL_WORDING[a.overallOutcome]}. Derived from the criteria below.</p>
      </div>
      <ul className="m-0 list-none p-0">
        {a.criteriaResults.map((r) => (
          <li key={r.criterionId} className="border-t border-line py-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p><span className="chip">{r.criterionId}</span> {text(r.criterionId)}</p>
              <OutcomeMark o={r.outcome} />
            </div>
            <ul className="m-0 mt-1 list-disc pl-5 text-sm text-ink-soft">
              {r.reasonCodes.map((code) => <li key={code}>{REASON_WORDING[code] ?? code} <span className="font-mono text-[12px]">({code})</span></li>)}
            </ul>
            <p className="mt-1 text-[13px] text-ink-soft">Cites: {r.evidenceIds.map(evidenceIdLabel).join(", ") || "nothing"}</p>
          </li>
        ))}
      </ul>
      <Notice tone="info" title="What this result does not mean">
        <ul className="m-0 mt-1 list-disc pl-5">
          {a.limitations.map((l) => <li key={l}>{LIMITATION_WORDING[l] ?? l}</li>)}
        </ul>
      </Notice>
      <dl className="m-0 grid gap-1 text-sm">
        {([["Adjudication id", a.adjudicationId], ["Submission id", a.submissionId], ["Challenge id", a.challengeId],
          ["Evidence package hash", a.evidencePackageHash], ["Result hash", a.resultHash]] as const).map(([k, v]) => (
          <div key={k} className="flex flex-wrap justify-between gap-2"><dt className="text-ink-soft">{k}</dt><dd className="m-0"><TechValue value={v} label={k} /></dd></div>
        ))}
      </dl>
    </div>
  );
}
