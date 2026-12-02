export const EVIDENCE_KINDS = [
  "TEXT",
  "STRUCTURED",
  "CONTENT_HASH",
  "ARTIFACT",
  "EXTERNAL_REFERENCE",
] as const;
export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];

export const COMMITMENT_STATUSES = [
  "OPEN",
  "ACCEPTED",
  "REJECTED",
  "CANCELLED",
  "SUBMITTED",
  "CHALLENGED",
  "UNCONTESTED",
  "ADJUDICATED",
] as const;
export type CommitmentStatus = (typeof COMMITMENT_STATUSES)[number];

export const CRITERION_OUTCOMES = ["MET", "NOT_MET", "INDETERMINATE"] as const;
export type CriterionOutcome = (typeof CRITERION_OUTCOMES)[number];

export const OVERALL_OUTCOMES = [
  "FULFILLED",
  "PARTIALLY_FULFILLED",
  "NOT_FULFILLED",
  "INDETERMINATE",
] as const;
export type OverallOutcome = (typeof OVERALL_OUTCOMES)[number];

export interface Criterion {
  id: string;
  text: string;
}

export interface EvidenceItem {
  id: string;
  kind: EvidenceKind;
  content: string;
}

export interface Commitment {
  commitmentId: string;
  status: CommitmentStatus;
  requester: string;
  executor: string;
  description: string;
  criteria: Criterion[];
  acceptedEvidenceKinds: EvidenceKind[];
  commitmentHash: string;
  createdAt: string;
  submissionId: string;
  challengeId: string;
  adjudicationId: string;
}

export interface Submission {
  submissionId: string;
  commitmentId: string;
  executor: string;
  status: string;
  contentHash: string;
  evidenceManifestHash: string;
  submissionHash: string;
  contentBytes: number;
  evidenceCount: number;
  createdAt: string;
}

export interface Challenge {
  challengeId: string;
  commitmentId: string;
  submissionId: string;
  requester: string;
  status: string;
  statement: string;
  disputedCriterionIds: string[];
  challengeHash: string;
  evidenceCount: number;
  createdAt: string;
}

export interface CriterionResult {
  criterionId: string;
  outcome: CriterionOutcome;
  reasonCodes: string[];
  evidenceIds: string[];
}

export interface Adjudication {
  adjudicationId: string;
  commitmentId: string;
  submissionId: string;
  challengeId: string;
  commitmentHash: string;
  submissionHash: string;
  challengeHash: string;
  evidencePackageHash: string;
  schemaVersion: number;
  overallOutcome: OverallOutcome;
  criteriaResults: CriterionResult[];
  resultHash: string;
  limitations: string[];
  createdAt: string;
}

export interface Limits {
  descriptionBytes: number;
  maxCriteria: number;
  criterionTextBytes: number;
  contentBytes: number;
  maxEvidence: number;
  evidenceItemBytes: number;
  evidenceTotalBytes: number;
  statementBytes: number;
  maxChallengeEvidence: number;
  challengeEvidenceTotalBytes: number;
  idChars: number;
  nonceChars: number;
  evidenceKinds: EvidenceKind[];
}
