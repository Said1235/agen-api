"use client";

import { useState, type ReactNode } from "react";
import { CONTRACT_ADDRESS, NETWORK } from "@/lib/config";
import { encodeEvidence, encodeIds, type WriteCall } from "@/lib/contracts/codec";
import type { Challenge, Commitment, EvidenceItem, Limits, Submission } from "@/lib/contracts/types";
import { EVIDENCE_KINDS } from "@/lib/contracts/types";
import { useWallet } from "@/lib/genlayer/wallet";
import { useWriteFlow, type FlowMeta } from "@/lib/hooks";
import { availableActions, type Role } from "@/lib/lifecycle";
import { getRecord, upsertRecord } from "@/lib/records/registry";
import { utf8Bytes } from "@/lib/validation/bytes";
import { hasErrors, validateChallenge, validateDelivery, type FieldErrors } from "@/lib/validation/validate";
import { EvidenceEditor } from "./EvidenceEditor";
import { FlowDialog, FlowError } from "./FlowDialog";
import { ExportButton, ImportButton } from "./RecoveryControls";
import { TxList } from "./TxViews";
import { Button, ByteCounter, Field, Notice, inputCls } from "./ui";

type Start = (call: WriteCall, meta: Omit<FlowMeta, "commitmentId">, summary: ReactNode, danger?: boolean) => void;

interface Props {
  c: Commitment;
  role: Role;
  submission: Submission | null | undefined;
  challenge: Challenge | null | undefined;
  limits: Limits;
}

export function ActionPanel({ c, role, submission, challenge, limits }: Props) {
  const wallet = useWallet();
  const flow = useWriteFlow();
  const [summary, setSummary] = useState<ReactNode>(null);
  const [danger, setDanger] = useState(false);
  const actions = availableActions(c.status, role);

  const start: Start = (call, meta, s, d = false) => {
    setSummary(s);
    setDanger(d);
    void flow.prepare(call, { ...meta, commitmentId: c.commitmentId });
  };

  const readOnlyReason =
    role === "visitor" ? "Connect a wallet to act on this commitment."
    : !wallet.isCorrectChain ? `Switch your wallet to ${NETWORK.name} to act.`
    : null;

  return (
    <aside className="self-start rounded-xl border border-line bg-paper p-6 lg:sticky lg:top-6" aria-label="Next step">
      {readOnlyReason && <div className="mb-4"><Notice tone="info">{readOnlyReason}</Notice></div>}
      {actions.length === 0 && !readOnlyReason && <NoAction c={c} role={role} />}

      {!readOnlyReason && actions.includes("accept_commitment") && (
        <section>
          <h2 className="text-[25px] leading-tight">Accept or decline</h2>
          <p className="mb-4 mt-1.5 text-[15px] text-ink-soft">Read the terms on the left. They cannot change after you accept.</p>
          <div className="grid gap-2">
            <Button onClick={() => start({ method: "accept_commitment", commitmentId: c.commitmentId }, {},
              <p>You accept these terms exactly as written. They can no longer change.</p>)}>Accept commitment</Button>
            <Button variant="secondary" onClick={() => start({ method: "reject_commitment", commitmentId: c.commitmentId }, {},
              <p>You decline this commitment. This is final. It does not mean you breached anything.</p>, true)}>Decline commitment</Button>
          </div>
        </section>
      )}
      {!readOnlyReason && actions.includes("cancel_commitment") && (
        <section>
          <h2 className="text-[25px] leading-tight">Waiting for the executor</h2>
          <p className="mb-4 mt-1.5 text-[15px] text-ink-soft">You can withdraw this commitment only while it is open.</p>
          <Button variant="secondary" className="w-full" onClick={() => start({ method: "cancel_commitment", commitmentId: c.commitmentId }, {},
            <p>You withdraw this commitment while it is still open. This is final.</p>, true)}>Withdraw commitment</Button>
        </section>
      )}
      {!readOnlyReason && actions.includes("submit_delivery") && <DeliveryForm c={c} limits={limits} start={start} />}
      {!readOnlyReason && actions.includes("create_challenge") && (
        <ChallengeForm c={c} limits={limits} start={start} />
      )}
      {!readOnlyReason && actions.includes("adjudicate") && (
        <AdjudicatePanel c={c} submission={submission} challenge={challenge} start={start} />
      )}

      <FlowError error={flow.error} onDismiss={flow.reset} />
      {flow.step === "estimating" && <p role="status" className="mt-3 text-sm text-ink-soft">Estimating the network fee…</p>}
      <FlowDialog flow={flow} summary={summary} danger={danger} />

      <hr className="my-5 border-line" />
      <TxList commitmentId={c.commitmentId} />
      <div className="mt-5"><b className="text-sm">Recovery file</b><div className="mt-1"><ExportButton commitmentId={c.commitmentId}
        ids={{ submissionId: c.submissionId || undefined, challengeId: c.challengeId || undefined, adjudicationId: c.adjudicationId || undefined }} /></div></div>
    </aside>
  );
}

function NoAction({ c, role }: { c: Commitment; role: Role }) {
  const text: Record<string, string> = {
    OPEN: "Waiting for the executor to accept or decline.",
    ACCEPTED: "Waiting for the executor to submit a delivery.",
    SUBMITTED: "Waiting for the requester to challenge or close the delivery. Silence is not approval.",
    CHALLENGED: "Anyone with a connected wallet can relay the adjudication.",
    ADJUDICATED: "An adjudication record exists. Its result is on the left.",
    UNCONTESTED: "Closed without adjudication. This is not a verified or fulfilled result.",
    REJECTED: "The executor declined this commitment. It is closed.",
    CANCELLED: "The requester withdrew this commitment. It is closed.",
  };
  return (
    <section>
      <h2 className="text-[25px] leading-tight">No action for you</h2>
      <p className="mt-1.5 text-[15px] text-ink-soft">{text[c.status]}{role === "other" ? " This wallet is neither the requester nor the executor." : ""}</p>
    </section>
  );
}

function DeliveryForm({ c, limits, start }: { c: Commitment; limits: Limits; start: Start }) {
  const [content, setContent] = useState("");
  const [items, setItems] = useState<EvidenceItem[]>([]);
  const [errors, setErrors] = useState<FieldErrors>({});
  const review = () => {
    const e = validateDelivery(content, items, c.acceptedEvidenceKinds, limits);
    setErrors(e);
    if (hasErrors(e)) return;
    const evidenceJson = encodeEvidence(items);
    start(
      { method: "submit_delivery", commitmentId: c.commitmentId, content, evidenceJson },
      {
        // Persist the exact strings BEFORE signing: they are needed again for adjudication.
        beforeSend: () => upsertRecord({ commitmentId: c.commitmentId, contract: CONTRACT_ADDRESS, chainId: NETWORK.chainId,
          requester: c.requester, executor: c.executor, submission: { content, evidenceJson } }),
        onSubmitted: (hash) => {
          const r = getRecord(CONTRACT_ADDRESS, c.commitmentId);
          if (r?.submission) upsertRecord({ commitmentId: c.commitmentId, contract: CONTRACT_ADDRESS, chainId: NETWORK.chainId, submission: { ...r.submission, txHash: hash } });
        },
      },
      <div className="grid gap-2">
        <p>You submit one delivery. You cannot change or resubmit it.</p>
        <p className="text-sm text-ink-soft">Delivery text: {utf8Bytes(content).toLocaleString("en-US")} bytes. Evidence items: {items.length}.</p>
        <p className="text-sm text-ink-soft">The exact text is saved in this browser so it can be sent again for adjudication. Export a recovery file as well.</p>
      </div>,
    );
  };
  return (
    <section>
      <h2 className="text-[25px] leading-tight">Submit your delivery</h2>
      <p className="mb-4 mt-1.5 text-[15px] text-ink-soft">This is your next step. The requester will then decide whether to challenge it.</p>
      <div className="grid gap-4">
        <Field id="delivery" label="Delivery text" error={errors.content}>
          <textarea id="delivery" rows={6} className={inputCls} value={content} onChange={(e) => setContent(e.target.value)} aria-invalid={!!errors.content}
            aria-describedby="delivery-bytes" placeholder="Describe what you delivered" />
          <ByteCounter id="delivery-bytes" value={content} max={limits.contentBytes} />
        </Field>
        <EvidenceEditor heading="Evidence (optional)" items={items} onChange={setItems} kinds={c.acceptedEvidenceKinds} idPrefix="E"
          maxItems={limits.maxEvidence} errors={errors} />
        <Button onClick={review}>Review delivery</Button>
      </div>
    </section>
  );
}

function ChallengeForm({ c, limits, start }: { c: Commitment; limits: Limits; start: Start }) {
  const [statement, setStatement] = useState("");
  const [disputed, setDisputed] = useState<string[]>([]);
  const [items, setItems] = useState<EvidenceItem[]>([]);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [mode, setMode] = useState<"choose" | "challenge">("choose");

  const closeUncontested = () =>
    start({ method: "close_uncontested", commitmentId: c.commitmentId }, {},
      <p>This ends your chance to challenge. No one will evaluate the delivery, and it will not count as fulfilled.</p>, true);

  if (mode === "choose") {
    return (
      <section>
        <h2 className="text-[25px] leading-tight">Review the delivery</h2>
        <p className="mb-4 mt-1.5 text-[15px] text-ink-soft">Nothing has been verified. Silence is not approval: choose what happens next.</p>
        <div className="grid gap-2">
          <Button onClick={() => setMode("challenge")}>Challenge the delivery</Button>
          <Button variant="secondary" onClick={closeUncontested}>Close without adjudication</Button>
        </div>
      </section>
    );
  }
  const review = () => {
    const e = validateChallenge(statement, disputed, c.criteria.map((x) => x.id), items, limits);
    setErrors(e);
    if (hasErrors(e)) return;
    const disputedIdsJson = encodeIds(disputed);
    const challengeEvidenceJson = encodeEvidence(items);
    start(
      { method: "create_challenge", commitmentId: c.commitmentId, statement, disputedIdsJson, challengeEvidenceJson },
      {
        beforeSend: () => upsertRecord({ commitmentId: c.commitmentId, contract: CONTRACT_ADDRESS, chainId: NETWORK.chainId,
          challenge: { statement, disputedIdsJson, challengeEvidenceJson } }),
        onSubmitted: (hash) => {
          const r = getRecord(CONTRACT_ADDRESS, c.commitmentId);
          if (r?.challenge) upsertRecord({ commitmentId: c.commitmentId, contract: CONTRACT_ADDRESS, chainId: NETWORK.chainId, challenge: { ...r.challenge, txHash: hash } });
        },
      },
      <div className="grid gap-2">
        <p>You open a dispute. You can challenge only once.</p>
        <p className="text-sm">Disputed: {disputed.join(", ")}.</p>
        <Notice tone="warn">Adjudication evaluates every criterion in this commitment, including ones you did not select. An undisputed criterion can still come out as not met.</Notice>
      </div>,
    );
  };
  return (
    <section>
      <h2 className="text-[25px] leading-tight">Challenge the delivery</h2>
      <div className="my-3"><Notice tone="warn">Adjudication evaluates every criterion in this commitment, including ones you did not select.</Notice></div>
      <div className="grid gap-4">
        <fieldset className="m-0 border-0 p-0">
          <legend className="mb-1.5 text-sm font-semibold">Disputed criteria</legend>
          {c.criteria.map((cr) => (
            <label key={cr.id} className="flex items-start gap-2 py-1 text-[15px]">
              <input type="checkbox" className="mt-1.5 h-4 w-4" checked={disputed.includes(cr.id)}
                onChange={(e) => setDisputed(e.target.checked ? [...disputed, cr.id] : disputed.filter((d) => d !== cr.id))} />
              <span><span className="font-mono text-[13px]">{cr.id}</span> {cr.text}</span>
            </label>
          ))}
          {errors.disputed && <p role="alert" className="text-[13px] text-brick">{errors.disputed}</p>}
        </fieldset>
        <Field id="statement" label="Statement" error={errors.statement}>
          <textarea id="statement" rows={4} className={inputCls} value={statement} onChange={(e) => setStatement(e.target.value)} aria-invalid={!!errors.statement} aria-describedby="statement-bytes" />
          <ByteCounter id="statement-bytes" value={statement} max={limits.statementBytes} />
        </Field>
        <EvidenceEditor heading="Challenge evidence (optional)" items={items} onChange={setItems} kinds={EVIDENCE_KINDS} idPrefix="X"
          maxItems={limits.maxChallengeEvidence} errors={errors} />
        <div className="flex gap-2"><Button onClick={review}>Review challenge</Button><Button variant="quiet" onClick={() => setMode("choose")}>Back</Button></div>
      </div>
    </section>
  );
}

function AdjudicatePanel({ c, submission, challenge, start }: { c: Commitment; submission: Submission | null | undefined; challenge: Challenge | null | undefined; start: Start }) {
  const [tick, setTick] = useState(0);
  void tick;
  const rec = getRecord(CONTRACT_ADDRESS, c.commitmentId);
  const sub = rec?.submission;
  const ch = rec?.challenge;
  const problems: string[] = [];
  if (sub && submission && utf8Bytes(sub.content) !== submission.contentBytes) problems.push("The saved delivery text has a different size than the one committed on-chain.");
  if (sub && submission) {
    try { const n = (JSON.parse(sub.evidenceJson) as unknown[]).length; if (n !== submission.evidenceCount) problems.push("The saved evidence has a different number of items than the one committed on-chain."); } catch { problems.push("The saved evidence is unreadable."); }
  }
  if (ch && challenge) {
    if (ch.statement !== challenge.statement) problems.push("The saved challenge statement differs from the on-chain statement.");
    try {
      const saved = (JSON.parse(ch.disputedIdsJson) as string[]).slice().sort().join("|");
      if (saved !== challenge.disputedCriterionIds.slice().sort().join("|")) problems.push("The saved disputed criteria differ from the on-chain ones.");
      const n = (JSON.parse(ch.challengeEvidenceJson) as unknown[]).length;
      if (n !== challenge.evidenceCount) problems.push("The saved challenge evidence has a different number of items than the one committed on-chain.");
    } catch { problems.push("The saved challenge material is unreadable."); }
  }
  const ready = !!sub && !!ch && problems.length === 0;
  const totalBytes = sub && ch ? utf8Bytes(sub.content) + utf8Bytes(sub.evidenceJson) + utf8Bytes(ch.statement) + utf8Bytes(ch.challengeEvidenceJson) : 0;
  const send = () => {
    if (!sub || !ch) return;
    start(
      { method: "adjudicate", commitmentId: c.commitmentId, content: sub.content, evidenceJson: sub.evidenceJson,
        statement: ch.statement, disputedIdsJson: ch.disputedIdsJson, challengeEvidenceJson: ch.challengeEvidenceJson },
      {},
      <div className="grid gap-2">
        <p>You send the original material again. The contract checks it against the stored hashes before any validator runs.</p>
        <p className="text-sm">Anyone can send this transaction. The sender has no say in the outcome. It can take a few minutes and can fail without saving anything.</p>
      </div>,
    );
  };
  return (
    <section>
      <h2 className="text-[25px] leading-tight">Relay the adjudication</h2>
      <p className="mb-4 mt-1.5 text-[15px] text-ink-soft">Validators will evaluate the submitted material through consensus. You are only the relayer.</p>
      {!sub || !ch ? (
        <div className="grid gap-3">
          <Notice tone="warn" title="Original material needed">
            This browser has no saved copy of the {!sub ? "delivery" : ""}{!sub && !ch ? " and the " : ""}{!ch ? "challenge" : ""} material. The contract only stores hashes, so it must be
            sent again exactly as it was. Import the recovery file made by the requester or executor.
          </Notice>
          <ImportButton onImported={() => setTick((t) => t + 1)} />
        </div>
      ) : (
        <div className="grid gap-3">
          {problems.length > 0 && <Notice tone="error" title="Saved material does not match the chain"><ul className="m-0 list-disc pl-5">{problems.map((p) => <li key={p}>{p}</li>)}</ul></Notice>}
          <p className="text-sm text-ink-soft">Saved material found: delivery text, {submission?.evidenceCount ?? "?"} evidence item(s), challenge statement.</p>
          {totalBytes > 12000 && <Notice tone="warn">This material is large ({totalBytes.toLocaleString("en-US")} bytes). Validators may not be able to process very large submissions, especially with many non-Latin characters. If adjudication keeps failing, this is a known limitation of this version.</Notice>}
          <Button disabled={!ready} onClick={send}>Send adjudication transaction</Button>
        </div>
      )}
    </section>
  );
}
