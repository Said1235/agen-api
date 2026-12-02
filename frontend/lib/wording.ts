/** User-facing wording for the contract's closed vocabularies. Nothing here is a contract fact beyond the code names. */
export const REASON_WORDING: Record<string, string> = {
  EVIDENCE_SUFFICIENT: "The submitted evidence is sufficient for this criterion.",
  EVIDENCE_CONTRADICTS: "The submitted evidence contradicts this criterion.",
  REQUIREMENT_NOT_ADDRESSED: "The delivery does not address this requirement.",
  DELIVERY_INCOMPLETE: "The delivery is incomplete for this criterion.",
  EVIDENCE_INSUFFICIENT: "The evidence is not enough to decide.",
  EVIDENCE_AMBIGUOUS: "The evidence can be read more than one way.",
  EVIDENCE_CONFLICTING: "Pieces of evidence conflict with each other.",
  UNVERIFIABLE_CLAIM: "The claim cannot be checked with the submitted material.",
};

export const LIMITATION_WORDING: Record<string, string> = {
  ONLY_SUBMITTED_MATERIAL_EVALUATED: "Only the material that was submitted was evaluated.",
  EXTERNAL_REFERENCES_NOT_FETCHED_OR_VERIFIED: "External references were not opened or verified.",
  NO_CODE_OR_ARTIFACT_EXECUTION: "No code or artifact was run.",
  AUTHORSHIP_AND_AUTHENTICITY_NOT_VERIFIED: "Authorship and authenticity were not verified.",
  VALIDATOR_AGREEMENT_IS_NOT_PROOF_OF_TRUTH: "Validator agreement is not proof that the claims are true.",
};

export const OVERALL_WORDING: Record<string, string> = {
  FULFILLED: "Every criterion was met",
  PARTIALLY_FULFILLED: "Some criteria were met and some were not",
  NOT_FULFILLED: "No criterion was met",
  INDETERMINATE: "The evidence could not decide",
};

export function evidenceIdLabel(id: string): string {
  if (id === "S:#DELIVERY") return "Delivery text";
  if (id.startsWith("S:")) return `Executor evidence ${id.slice(2)}`;
  if (id.startsWith("C:")) return `Challenge evidence ${id.slice(2)}`;
  return id;
}

export interface ActionFacts {
  who: string;
  effect: string;
  reversible: string;
  next: string;
}

/** What each action does, for the review dialog and the public walkthrough. */
export const ACTION_FACTS: Record<string, ActionFacts> = {
  create_commitment: { who: "Anyone. You become the requester.", effect: "Records a new commitment with its criteria. Nothing else happens until the executor responds.", reversible: "You can withdraw it only while it is open.", next: "The executor can accept or decline." },
  accept_commitment: { who: "Only the executor.", effect: "The executor agrees to the terms exactly as written.", reversible: "No.", next: "You can submit one delivery." },
  reject_commitment: { who: "Only the executor.", effect: "The executor declines. This does not mean they breached anything.", reversible: "No. It is final.", next: "The commitment is closed." },
  cancel_commitment: { who: "Only the requester, and only while it is open.", effect: "The requester withdraws the commitment.", reversible: "No. It is final.", next: "The commitment is closed." },
  submit_delivery: { who: "Only the executor.", effect: "Stores hashes of one delivery and its evidence. Nothing is verified yet.", reversible: "No. There is no resubmission.", next: "The requester can close it or challenge it." },
  create_challenge: { who: "Only the requester.", effect: "Opens the single dispute for this delivery.", reversible: "No. A challenge cannot be withdrawn.", next: "Anyone can relay the adjudication." },
  close_uncontested: { who: "Only the requester.", effect: "Ends the chance to dispute. No one evaluates the delivery.", reversible: "No. It is final and is not a verdict.", next: "The commitment is closed." },
  adjudicate: { who: "Anyone with a connected wallet.", effect: "Validators evaluate every criterion from the original material and agree on a result.", reversible: "A recorded adjudication is final. A failed attempt saves nothing and can be retried.", next: "The result is stored and shown on the commitment." },
};
