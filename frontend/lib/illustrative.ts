import type { Adjudication, Commitment } from "./contracts/types";

/**
 * ILLUSTRATIVE DATA for the public website only. It is not read from, and does not
 * describe, any real commitment on the contract. Every place that shows it says so.
 */
export const ILLUSTRATIVE_COMMITMENT: Commitment = {
  commitmentId: "illustrative-commitment",
  status: "ADJUDICATED",
  requester: "0x0000000000000000000000000000000000000001",
  executor: "0x0000000000000000000000000000000000000002",
  description: "Deliver a short risk report",
  criteria: [
    { id: "C1", text: "The report lists exactly three risks." },
    { id: "C2", text: "The report is shorter than 500 words." },
  ],
  acceptedEvidenceKinds: ["TEXT", "EXTERNAL_REFERENCE"],
  commitmentHash: "", createdAt: "", submissionId: "", challengeId: "", adjudicationId: "",
};

export const ILLUSTRATIVE_ADJUDICATION: Adjudication = {
  adjudicationId: "illustrative-adjudication",
  commitmentId: "illustrative-commitment",
  submissionId: "illustrative-submission",
  challengeId: "illustrative-challenge",
  commitmentHash: "", submissionHash: "", challengeHash: "",
  evidencePackageHash: "illustrative-hash",
  schemaVersion: 1,
  overallOutcome: "PARTIALLY_FULFILLED",
  criteriaResults: [
    { criterionId: "C1", outcome: "NOT_MET", reasonCodes: ["DELIVERY_INCOMPLETE"], evidenceIds: ["S:#DELIVERY"] },
    { criterionId: "C2", outcome: "MET", reasonCodes: ["EVIDENCE_SUFFICIENT"], evidenceIds: ["S:#DELIVERY", "S:E1"] },
  ],
  resultHash: "illustrative-hash",
  limitations: [
    "ONLY_SUBMITTED_MATERIAL_EVALUATED",
    "VALIDATOR_AGREEMENT_IS_NOT_PROOF_OF_TRUTH",
  ],
  createdAt: "",
};
