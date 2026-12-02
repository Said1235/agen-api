import { ADDRESS_RE, ZERO_ADDRESS } from "../config";
import type { EvidenceItem, EvidenceKind, Limits } from "../contracts/types";
import { EVIDENCE_KINDS } from "../contracts/types";
import { hasForbiddenCharacters, isBlank, utf8Bytes } from "./bytes";

const ID_RE = /^[A-Za-z0-9_.-]+$/;

export type FieldErrors = Record<string, string>;

export function checkText(value: string, label: string, maxBytes: number): string | null {
  if (isBlank(value)) return `${label} cannot be empty.`;
  if (hasForbiddenCharacters(value)) return `${label} contains characters the contract rejects.`;
  const bytes = utf8Bytes(value);
  if (bytes > maxBytes) return `${label} is ${bytes} bytes; the limit is ${maxBytes}.`;
  return null;
}

export function checkId(value: string, label: string, maxChars: number): string | null {
  if (value.length === 0) return `${label} cannot be empty.`;
  if (value.length > maxChars) return `${label} is longer than ${maxChars} characters.`;
  if (!ID_RE.test(value)) return `${label} may only use letters, digits, "_", "-" and ".".`;
  return null;
}

export function isValidAddress(a: string): boolean {
  return ADDRESS_RE.test(a);
}

export function hasErrors(e: FieldErrors): boolean {
  return Object.keys(e).length > 0;
}

export interface CreateInput {
  requester: string;
  executor: string;
  nonce: string;
  description: string;
  criteria: { id: string; text: string }[];
  kinds: EvidenceKind[];
}

export function validateCreate(i: CreateInput, l: Limits): FieldErrors {
  const e: FieldErrors = {};
  if (!isValidAddress(i.executor)) e.executor = "Enter a full 0x address (42 characters).";
  else if (i.executor.toLowerCase() === ZERO_ADDRESS) e.executor = "The executor cannot be the zero address.";
  else if (i.requester && i.executor.toLowerCase() === i.requester.toLowerCase())
    e.executor = "The executor must be a different address than yours.";
  const n = checkId(i.nonce, "Nonce", l.nonceChars);
  if (n) e.nonce = n;
  const d = checkText(i.description, "Description", l.descriptionBytes);
  if (d) e.description = d;
  if (i.criteria.length < 1) e.criteria = "Add at least one criterion.";
  else if (i.criteria.length > l.maxCriteria) e.criteria = `At most ${l.maxCriteria} criteria.`;
  const seen = new Set<string>();
  i.criteria.forEach((c, idx) => {
    const idErr = checkId(c.id, "Criterion id", l.idChars);
    if (idErr) e[`criteria.${idx}.id`] = idErr;
    else if (seen.has(c.id)) e[`criteria.${idx}.id`] = "Criterion ids must be unique.";
    seen.add(c.id);
    const t = checkText(c.text, "Criterion text", l.criterionTextBytes);
    if (t) e[`criteria.${idx}.text`] = t;
  });
  if (i.kinds.length === 0) e.kinds = "Select at least one evidence kind.";
  return e;
}

export function validateEvidence(
  items: EvidenceItem[],
  allowedKinds: readonly string[],
  opts: { maxItems: number; itemBytes: number; totalBytes: number; idChars: number },
): FieldErrors {
  const e: FieldErrors = {};
  if (items.length > opts.maxItems) e.evidence = `At most ${opts.maxItems} evidence items.`;
  const ids = new Set<string>();
  const pairs = new Set<string>();
  let total = 0;
  items.forEach((it, idx) => {
    const idErr = checkId(it.id, "Evidence id", opts.idChars);
    if (idErr) e[`evidence.${idx}.id`] = idErr;
    else if (ids.has(it.id)) e[`evidence.${idx}.id`] = "Evidence ids must be unique.";
    ids.add(it.id);
    if (!(EVIDENCE_KINDS as readonly string[]).includes(it.kind) || !allowedKinds.includes(it.kind))
      e[`evidence.${idx}.kind`] = "This kind is not accepted by the commitment.";
    const c = checkText(it.content, "Evidence content", opts.itemBytes);
    if (c) e[`evidence.${idx}.content`] = c;
    const key = `${it.kind}\u0000${it.content}`;
    if (pairs.has(key)) e[`evidence.${idx}.content`] = "Same kind and content already used by another item.";
    pairs.add(key);
    total += utf8Bytes(it.content);
  });
  if (total > opts.totalBytes) e.evidenceTotal = `Evidence totals ${total} bytes; the limit is ${opts.totalBytes}.`;
  return e;
}

export function validateDelivery(
  content: string,
  items: EvidenceItem[],
  allowedKinds: readonly string[],
  l: Limits,
): FieldErrors {
  const e: FieldErrors = {};
  const c = checkText(content, "Delivery text", l.contentBytes);
  if (c) e.content = c;
  Object.assign(
    e,
    validateEvidence(items, allowedKinds, {
      maxItems: l.maxEvidence,
      itemBytes: l.evidenceItemBytes,
      totalBytes: l.evidenceTotalBytes,
      idChars: l.idChars,
    }),
  );
  return e;
}

export function validateChallenge(
  statement: string,
  disputedIds: string[],
  knownCriterionIds: string[],
  items: EvidenceItem[],
  l: Limits,
): FieldErrors {
  const e: FieldErrors = {};
  const s = checkText(statement, "Statement", l.statementBytes);
  if (s) e.statement = s;
  if (disputedIds.length === 0) e.disputed = "Select at least one criterion to dispute.";
  else if (disputedIds.some((d) => !knownCriterionIds.includes(d))) e.disputed = "Unknown criterion selected.";
  Object.assign(
    e,
    validateEvidence(items, EVIDENCE_KINDS, {
      maxItems: l.maxChallengeEvidence,
      itemBytes: l.evidenceItemBytes,
      totalBytes: l.challengeEvidenceTotalBytes,
      idChars: l.idChars,
    }),
  );
  return e;
}
