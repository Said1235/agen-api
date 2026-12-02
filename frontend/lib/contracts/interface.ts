/**
 * The frontend's declaration of the contract's public interface. It is checked
 * against the REAL contract source (tests/contract-source.test.ts) and against
 * the deployed schema (lib/health.ts, scripts/verify-connection.ts).
 *
 * Each entry is [contract parameter name, field name in WriteCall], in the
 * contract's exact argument order.
 */
export const WRITE_INTERFACE = {
  create_commitment: [["nonce", "nonce"], ["executor", "executor"], ["description", "description"], ["criteria_json", "criteriaJson"], ["accepted_evidence_kinds_json", "kindsJson"]],
  accept_commitment: [["commitment_id", "commitmentId"]],
  reject_commitment: [["commitment_id", "commitmentId"]],
  cancel_commitment: [["commitment_id", "commitmentId"]],
  submit_delivery: [["commitment_id", "commitmentId"], ["content", "content"], ["evidence_json", "evidenceJson"]],
  create_challenge: [["commitment_id", "commitmentId"], ["statement", "statement"], ["disputed_criterion_ids_json", "disputedIdsJson"], ["challenge_evidence_json", "challengeEvidenceJson"]],
  close_uncontested: [["commitment_id", "commitmentId"]],
  adjudicate: [["commitment_id", "commitmentId"], ["content", "content"], ["evidence_json", "evidenceJson"], ["challenge_statement", "statement"], ["disputed_criterion_ids_json", "disputedIdsJson"], ["challenge_evidence_json", "challengeEvidenceJson"]],
} as const;

export const VIEW_INTERFACE = {
  compute_commitment_id: ["requester", "nonce"],
  get_limits: [],
  get_commitment: ["commitment_id"],
  get_submission: ["submission_id"],
  get_challenge: ["challenge_id"],
  get_adjudication: ["adjudication_id"],
} as const;

export type WriteName = keyof typeof WRITE_INTERFACE;
export type ViewName = keyof typeof VIEW_INTERFACE;

/** Exact keys returned by the contract's `get_limits` -> the frontend's limit names. */
export const LIMIT_KEYS = {
  idChars: "max_id_len",
  nonceChars: "max_nonce_len",
  descriptionBytes: "max_description_bytes",
  maxCriteria: "max_criteria",
  criterionTextBytes: "max_criterion_text_bytes",
  contentBytes: "max_content_bytes",
  maxEvidence: "max_evidence_items",
  evidenceItemBytes: "max_evidence_item_bytes",
  evidenceTotalBytes: "max_evidence_total_bytes",
  statementBytes: "max_challenge_statement_bytes",
  maxChallengeEvidence: "max_challenge_evidence_items",
  challengeEvidenceTotalBytes: "max_challenge_evidence_total_bytes",
} as const;
