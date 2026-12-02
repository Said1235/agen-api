import { WRITE_INTERFACE } from "./interface";
import type { Criterion, EvidenceItem, EvidenceKind } from "./types";

/**
 * Every structured argument is a JSON-encoded string and is encoded exactly once,
 * here. Key order is fixed ({id,text} / {id,kind,content}); the contract treats
 * arrays as unordered for hashing but the verbatim string is what we persist.
 */
export function encodeCriteria(criteria: Criterion[]): string {
  return JSON.stringify(criteria.map((c) => ({ id: c.id, text: c.text })));
}
export function encodeKinds(kinds: EvidenceKind[]): string {
  return JSON.stringify([...new Set(kinds)]);
}
export function encodeEvidence(items: EvidenceItem[]): string {
  return JSON.stringify(items.map((i) => ({ id: i.id, kind: i.kind, content: i.content })));
}
export function encodeIds(ids: string[]): string {
  return JSON.stringify([...new Set(ids)]);
}

export type WriteCall =
  | { method: "create_commitment"; nonce: string; executor: string; description: string; criteriaJson: string; kindsJson: string }
  | { method: "accept_commitment"; commitmentId: string }
  | { method: "reject_commitment"; commitmentId: string }
  | { method: "cancel_commitment"; commitmentId: string }
  | { method: "submit_delivery"; commitmentId: string; content: string; evidenceJson: string }
  | { method: "create_challenge"; commitmentId: string; statement: string; disputedIdsJson: string; challengeEvidenceJson: string }
  | { method: "close_uncontested"; commitmentId: string }
  | {
      method: "adjudicate";
      commitmentId: string;
      content: string;
      evidenceJson: string;
      statement: string;
      disputedIdsJson: string;
      challengeEvidenceJson: string;
    };

export type WriteMethod = WriteCall["method"];

/** Exact argument order, taken from WRITE_INTERFACE (verified against the contract source in tests). */
export function callArgs(call: WriteCall): string[] {
  const spec = WRITE_INTERFACE[call.method] as readonly (readonly [string, string])[];
  const fields = call as unknown as Record<string, string>;
  return spec.map(([, field]) => {
    const v = fields[field as string];
    if (typeof v !== "string") throw new Error(`Missing argument ${String(field)} for ${call.method}`);
    // Address bytes are what the contract uses; lowercase avoids any checksum-case ambiguity.
    return call.method === "create_commitment" && field === "executor" ? v.toLowerCase() : v;
  });
}

export const WRITE_LABELS: Record<WriteMethod, string> = {
  create_commitment: "Create commitment",
  accept_commitment: "Accept commitment",
  reject_commitment: "Reject commitment",
  cancel_commitment: "Cancel commitment",
  submit_delivery: "Submit delivery",
  create_challenge: "Create challenge",
  close_uncontested: "Close without adjudication",
  adjudicate: "Adjudicate",
};
