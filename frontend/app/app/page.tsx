"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ConfigNotice } from "@/components/ConfigNotice";
import { DeploymentCheck } from "@/components/DeploymentCheck";
import { ImportButton } from "@/components/RecoveryControls";
import { Button, Field, inputCls } from "@/components/ui";
import { CONTRACT_ADDRESS, isContractConfigured } from "@/lib/config";
import { useRecords } from "@/lib/records/useRecords";

export default function Workspace() {
  const router = useRouter();
  const [id, setId] = useState("");
  const records = useRecords(CONTRACT_ADDRESS, isContractConfigured());
  return (
    <div className="grid gap-8 lg:grid-cols-[280px_1fr]">
      <div className="grid gap-4 lg:col-span-2"><ConfigNotice /><DeploymentCheck /></div>
      <aside className="grid content-start gap-6">
        <form onSubmit={(e) => { e.preventDefault(); const v = id.trim(); if (v) router.push(`/app/commitments/${encodeURIComponent(v)}`); }}>
          <Field id="lookup" label="Find a commitment" hint="Paste the exact 64-character commitment id.">
            <input id="lookup" className={`${inputCls} font-mono text-sm`} value={id} onChange={(e) => setId(e.target.value)} placeholder="Commitment id" autoComplete="off" />
          </Field>
          <div className="mt-2.5"><Button className="w-full" variant="secondary" onClick={() => { const v = id.trim(); if (v) router.push(`/app/commitments/${encodeURIComponent(v)}`); }} disabled={!isContractConfigured() || !id.trim()}>Open commitment</Button></div>
        </form>
        <div className="grid gap-2">
          <Link href="/app/create" aria-disabled={!isContractConfigured()} className="inline-flex min-h-11 items-center justify-center rounded-md border border-petrol bg-petrol px-4 text-[15px] font-semibold text-white">New commitment</Link>
          <ImportButton />
        </div>
      </aside>
      <main>
        <h1 className="text-[30px] sm:text-[39px] leading-[1.15]">Commitments</h1>
        <p className="mt-2 max-w-[62ch] text-ink-soft">
          Record a bilateral commitment, and when a delivery is disputed, let validators adjudicate each criterion. The only consequence is an immutable record.
        </p>
        <h2 className="mt-8 text-xl">Saved in this browser</h2>
        <p className="mb-3 text-sm text-ink-soft">This list may not include every commitment on-chain. The contract cannot list a wallet&apos;s commitments, so use the exact id on another device.</p>
        {records.length === 0 ? (
          <p className="border-t border-line py-4 text-ink-soft">Nothing saved yet. Create a commitment, open one by id, or import a recovery file.</p>
        ) : (
          <ul className="m-0 list-none p-0">
            {records.map((r) => (
              <li key={r.commitmentId} className="border-t border-line">
                <Link href={`/app/commitments/${encodeURIComponent(r.commitmentId)}`} className="flex flex-wrap items-baseline justify-between gap-2 py-3 hover:bg-paper">
                  <span>{r.title || "Untitled commitment"}</span>
                  <span className="font-mono text-[13px] text-ink-soft">{r.commitmentId.slice(0, 10)}…{r.commitmentId.slice(-4)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
