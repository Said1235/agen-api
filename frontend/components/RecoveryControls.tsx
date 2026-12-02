"use client";

import { useRef, useState } from "react";
import { CONTRACT_ADDRESS, NETWORK } from "@/lib/config";
import { useLimits } from "@/lib/hooks";
import { buildRecoveryPackage, parseRecoveryPackage } from "@/lib/recovery/package";
import { getRecord, upsertRecord, type SavedRecord } from "@/lib/records/registry";
import { Button, Notice } from "./ui";

export function exportRecord(record: SavedRecord) {
  const pkg = buildRecoveryPackage(record, CONTRACT_ADDRESS);
  const blob = new Blob([JSON.stringify(pkg, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `agentcall-recovery-${record.commitmentId.slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function ExportButton({ commitmentId, ids }: { commitmentId: string; ids?: Partial<SavedRecord> }) {
  const rec = getRecord(CONTRACT_ADDRESS, commitmentId);
  return (
    <div>
      <p className="mb-2 text-[13px] text-ink-soft">An off-chain backup of your original material. It is not an on-chain record and it is not encrypted.</p>
      <Button variant="secondary" className="w-full" disabled={!rec}
        onClick={() => rec && exportRecord({ ...rec, ...ids })}>Export recovery file</Button>
      {!rec && <p className="mt-1 text-[13px] text-ink-soft">Nothing saved in this browser for this commitment yet.</p>}
    </div>
  );
}

export function ImportButton({ onImported, label = "Import recovery file" }: { onImported?: (r: SavedRecord) => void; label?: string }) {
  const limits = useLimits();
  const input = useRef<HTMLInputElement>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [done, setDone] = useState(false);
  const onFile = async (f: File | undefined) => {
    setErrors([]); setDone(false);
    if (!f || !limits.data) { if (f) setErrors(["Contract limits are not loaded yet. Try again in a moment."]); return; }
    if (f.size > 2_000_000) { setErrors(["The file is larger than 2 MB, which no recovery file should be."]); return; }
    const text = await f.text();
    const res = parseRecoveryPackage(text, CONTRACT_ADDRESS, limits.data.limits);
    if (!res.ok) { setErrors(res.errors); return; }
    const saved = upsertRecord(res.record);
    setDone(true);
    onImported?.(saved);
  };
  return (
    <div>
      <input ref={input} type="file" accept="application/json,.json" className="sr-only" aria-label={label} tabIndex={-1}
        onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ""; }} />
      <Button variant="secondary" className="w-full" onClick={() => input.current?.click()} disabled={!limits.data}>{label}</Button>
      {done && <p role="status" className="mt-2 text-sm text-petrol">Imported. Records are checked against {NETWORK.name} and this contract.</p>}
      {errors.length > 0 && <div className="mt-2"><Notice tone="error" title="This file cannot be used"><ul className="m-0 list-disc pl-5">{errors.map((e) => <li key={e}>{e}</li>)}</ul></Notice></div>}
    </div>
  );
}
