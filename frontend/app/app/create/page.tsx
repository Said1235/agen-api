"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ConfigNotice } from "@/components/ConfigNotice";
import { kindLabel } from "@/components/EvidenceEditor";
import { FlowDialog, FlowError } from "@/components/FlowDialog";
import { Button, ByteCounter, Field, Notice, inputCls } from "@/components/ui";
import { CONTRACT_ADDRESS, NETWORK, isContractConfigured } from "@/lib/config";
import { encodeCriteria, encodeKinds } from "@/lib/contracts/codec";
import { classifyError } from "@/lib/contracts/errors";
import { EVIDENCE_KINDS, type EvidenceKind } from "@/lib/contracts/types";
import { useWallet } from "@/lib/genlayer/wallet";
import { useAdapter, useLimits, useWriteFlow } from "@/lib/hooks";
import { upsertRecord } from "@/lib/records/registry";
import { hasErrors, validateCreate, type FieldErrors } from "@/lib/validation/validate";

function newNonce(): string {
  const b = new Uint8Array(12);
  crypto.getRandomValues(b);
  return "ac-" + Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

export default function NewCommitment() {
  const router = useRouter();
  const wallet = useWallet();
  const adapter = useAdapter();
  const limits = useLimits();
  const flow = useWriteFlow();
  const [executor, setExecutor] = useState("");
  const [description, setDescription] = useState("");
  const [criteria, setCriteria] = useState([{ id: "C1", text: "" }]);
  const [kinds, setKinds] = useState<EvidenceKind[]>(["TEXT"]);
  const [nonce, setNonce] = useState(newNonce);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [derived, setDerived] = useState("");

  if (!isContractConfigured()) return <ConfigNotice />;
  if (!limits.data) return <p role="status" className="text-ink-soft">Loading contract limits…</p>;
  const l = limits.data.limits;
  const requester = wallet.address ?? "";

  const review = async () => {
    const e = validateCreate({ requester, executor, nonce, description, criteria, kinds }, l);
    if (!wallet.address) e.wallet = "Connect a wallet first.";
    setErrors(e);
    if (hasErrors(e) || !adapter) return;
    try {
      // The id comes from the contract's own view, never from re-implemented hashing.
      const id = await adapter.computeCommitmentId(requester, nonce);
      setDerived(id);
      await flow.prepare(
        { method: "create_commitment", nonce, executor, description, criteriaJson: encodeCriteria(criteria), kindsJson: encodeKinds(kinds) },
        {
          commitmentId: id,
          beforeSend: () => upsertRecord({ commitmentId: id, contract: CONTRACT_ADDRESS, chainId: NETWORK.chainId, requester, executor, nonce, title: description.slice(0, 60) }),
          onSubmitted: () => router.push(`/app/commitments/${encodeURIComponent(id)}`),
        },
      );
    } catch (err) {
      setErrors({ wallet: classifyError(err).message });
    }
  };

  const setCrit = (i: number, p: Partial<{ id: string; text: string }>) => setCriteria(criteria.map((c, idx) => (idx === i ? { ...c, ...p } : c)));

  return (
    <div className="mx-auto max-w-[720px]">
      <h1 className="text-[30px] sm:text-[39px] leading-[1.15]">New commitment</h1>
      <p className="mb-8 mt-2 text-ink-soft">Write each criterion as one condition that can be checked on its own. Terms cannot change once the executor accepts.</p>
      <div className="grid gap-6">
        {errors.wallet && <Notice tone="error">{errors.wallet}</Notice>}
        <Field id="executor" label="Executor address" error={errors.executor} hint="The wallet that will accept and deliver. It must differ from yours.">
          <input id="executor" className={`${inputCls} font-mono text-sm`} value={executor} onChange={(e) => setExecutor(e.target.value.trim())} aria-invalid={!!errors.executor} placeholder="0x…" autoComplete="off" />
        </Field>
        <Field id="description" label="Description" error={errors.description}>
          <textarea id="description" rows={3} className={inputCls} value={description} onChange={(e) => setDescription(e.target.value)} aria-invalid={!!errors.description} aria-describedby="description-bytes" />
          <ByteCounter id="description-bytes" value={description} max={l.descriptionBytes} />
        </Field>
        <fieldset className="m-0 border-0 p-0">
          <legend className="mb-1.5 text-sm font-semibold">Acceptance criteria</legend>
          <ul className="m-0 grid list-none gap-3 p-0">
            {criteria.map((c, i) => (
              <li key={i} className="rounded-md border border-line p-3">
                <div className="grid gap-3 sm:grid-cols-[110px_1fr]">
                  <div>
                    <label htmlFor={`cid-${i}`} className="mb-1 block text-[13px] font-semibold">Id</label>
                    <input id={`cid-${i}`} className={`${inputCls} font-mono text-sm`} value={c.id} onChange={(e) => setCrit(i, { id: e.target.value })} aria-invalid={!!errors[`criteria.${i}.id`]} />
                  </div>
                  <div>
                    <label htmlFor={`ct-${i}`} className="mb-1 block text-[13px] font-semibold">Criterion</label>
                    <textarea id={`ct-${i}`} rows={2} className={inputCls} value={c.text} onChange={(e) => setCrit(i, { text: e.target.value })} aria-invalid={!!errors[`criteria.${i}.text`]} />
                  </div>
                </div>
                {(errors[`criteria.${i}.id`] || errors[`criteria.${i}.text`]) && <p role="alert" className="mt-1 text-[13px] text-brick">{errors[`criteria.${i}.id`] ?? errors[`criteria.${i}.text`]}</p>}
                {criteria.length > 1 && <div className="mt-1"><Button variant="quiet" onClick={() => setCriteria(criteria.filter((_, idx) => idx !== i))}>Remove criterion</Button></div>}
              </li>
            ))}
          </ul>
          {errors.criteria && <p role="alert" className="mt-2 text-[13px] text-brick">{errors.criteria}</p>}
          <div className="mt-3"><Button variant="secondary" disabled={criteria.length >= l.maxCriteria} onClick={() => {
            let n = criteria.length + 1; while (criteria.some((c) => c.id === `C${n}`)) n++;
            setCriteria([...criteria, { id: `C${n}`, text: "" }]);
          }}>Add criterion</Button></div>
        </fieldset>
        <fieldset className="m-0 border-0 p-0">
          <legend className="mb-1.5 text-sm font-semibold">Evidence the executor may submit</legend>
          {EVIDENCE_KINDS.filter((k) => l.evidenceKinds.includes(k)).map((k) => (
            <label key={k} className="flex items-center gap-2 py-1 text-[15px]">
              <input type="checkbox" className="h-4 w-4" checked={kinds.includes(k)} onChange={(e) => setKinds(e.target.checked ? [...kinds, k] : kinds.filter((x) => x !== k))} />
              {kindLabel(k)}
            </label>
          ))}
          {errors.kinds && <p role="alert" className="text-[13px] text-brick">{errors.kinds}</p>}
        </fieldset>
        <Field id="nonce" label="Nonce" error={errors.nonce} hint="Makes this commitment's id unique for your address. Generated for you; keep it unless you have a reason to change it.">
          <div className="flex gap-2">
            <input id="nonce" className={`${inputCls} font-mono text-sm`} value={nonce} onChange={(e) => setNonce(e.target.value.trim())} aria-invalid={!!errors.nonce} />
            <Button variant="secondary" onClick={() => setNonce(newNonce())}>New</Button>
          </div>
        </Field>
        <Notice tone="warn">Everything you submit is public transaction data. Browser storage is not private.</Notice>
        <div><Button onClick={() => void review()} disabled={flow.step === "estimating"}>Review commitment</Button></div>
        <FlowError error={flow.error} onDismiss={flow.reset} />
      </div>
      <FlowDialog flow={flow} summary={
        <div className="grid gap-2">
          <p>You become the requester. The executor must accept before anything else can happen.</p>
          <p className="text-sm">Executor <span className="break-all font-mono text-[13px]">{executor}</span></p>
          <p className="text-sm">{description}</p>
          <ul className="m-0 list-none p-0 text-sm">{criteria.map((c) => <li key={c.id}><span className="chip">{c.id}</span> {c.text}</li>)}</ul>
          <p className="text-sm">Evidence kinds: {kinds.map(kindLabel).join(", ")}</p>
          <p className="text-sm">Commitment id: <span className="break-all font-mono text-[12px]">{derived}</span></p>
        </div>
      } />
    </div>
  );
}
