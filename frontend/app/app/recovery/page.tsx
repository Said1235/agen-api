"use client";

import Link from "next/link";
import { useState } from "react";
import { ConfigNotice } from "@/components/ConfigNotice";
import { ImportButton, exportRecord } from "@/components/RecoveryControls";
import { Button, Notice } from "@/components/ui";
import { CONTRACT_ADDRESS, isContractConfigured } from "@/lib/config";
import { removeRecord } from "@/lib/records/registry";
import { useRecords } from "@/lib/records/useRecords";

export default function RecoveryPage() {
  const records = useRecords(CONTRACT_ADDRESS, isContractConfigured());
  const [confirming, setConfirming] = useState<string | null>(null);
  return (
    <div className="max-w-[820px]">
      <h1 className="text-[30px] leading-[1.15] sm:text-[39px]">Recovery files</h1>
      <p className="mb-6 mt-2 max-w-[62ch] text-ink-soft">
        The contract stores only hashes. To adjudicate a dispute, the exact original delivery and challenge material must be sent again. This page
        manages the copies kept in this browser and the backup files you can export.
      </p>
      <ConfigNotice />
      <div className="my-6 grid gap-3">
        <Notice tone="warn" title="Browser storage is not a secure backup">
          Saved material is not encrypted, is tied to this browser, and can be lost if you clear site data. Export a recovery file and keep it somewhere safe.
          The file contains your delivery and challenge text in plain form.
        </Notice>
        <Notice tone="info">Everything you submit in a transaction is public. A recovery file is an off-chain convenience, not an on-chain record. Wallet keys and seed phrases are never stored.</Notice>
      </div>
      <div className="mb-8 max-w-sm"><ImportButton /></div>
      <h2 className="text-xl">Saved in this browser</h2>
      {records.length === 0 ? (
        <p className="border-t border-line py-4 text-ink-soft">Nothing saved yet. Material is saved here automatically when you submit a delivery or a challenge.</p>
      ) : (
        <ul className="m-0 mt-3 list-none p-0">
          {records.map((r) => (
            <li key={r.commitmentId} className="grid gap-2 border-t border-line py-4 sm:grid-cols-[1fr_auto] sm:items-center">
              <div>
                <Link href={`/app/commitments/${encodeURIComponent(r.commitmentId)}`} className="font-semibold text-signal underline">{r.title || "Untitled commitment"}</Link>
                <p className="break-all font-mono text-[12px] text-ink-soft">{r.commitmentId}</p>
                <p className="text-[13px] text-ink-soft">Delivery material: {r.submission ? "saved" : "not saved"}. Challenge material: {r.challenge ? "saved" : "not saved"}.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" onClick={() => exportRecord(r)}>Export</Button>
                {confirming === r.commitmentId ? (
                  <Button variant="danger" onClick={() => { removeRecord(CONTRACT_ADDRESS, r.commitmentId); setConfirming(null); }}>Delete saved copy</Button>
                ) : (
                  <Button variant="quiet" onClick={() => setConfirming(r.commitmentId)}>Remove</Button>
                )}
              </div>
              {confirming === r.commitmentId && <p role="alert" className="text-[13px] text-brick sm:col-span-2">This deletes the copy in this browser only. If you have no exported file, you cannot adjudicate this commitment later.</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
