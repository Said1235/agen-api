import type {
  Adjudication, Challenge, Commitment, Criterion, CriterionResult, EvidenceKind, Submission,
} from "./types";
import {
  COMMITMENT_STATUSES, CRITERION_OUTCOMES, EVIDENCE_KINDS, OVERALL_OUTCOMES,
} from "./types";

export class ParseError extends Error {
  constructor(what: string, detail: string) {
    super(`Unexpected ${what} returned by the contract: ${detail}`);
    this.name = "ParseError";
  }
}

type Rec = Record<string, unknown>;

function asRecord(v: unknown, what: string): Rec {
  if (v && typeof v === "object" && !Array.isArray(v)) return v as Rec;
  throw new ParseError(what, "expected an object");
}
function str(r: Rec, key: string, what: string, required = true): string {
  const v = r[key];
  if (typeof v === "string") return v;
  if (v === undefined || v === null) {
    if (required) throw new ParseError(what, `missing "${key}"`);
    return "";
  }
  throw new ParseError(what, `"${key}" is not a string`);
}
function num(r: Rec, key: string, what: string): number {
  const v = r[key];
  if (typeof v === "number") return v;
  if (typeof v === "string" && /^\d+$/.test(v)) return Number(v);
  throw new ParseError(what, `"${key}" is not a number`);
}
/** Arrays may arrive as real arrays or as JSON strings. */
function list(r: Rec, key: string, what: string): unknown[] {
  const v = r[key];
  if (Array.isArray(v)) return v;
  if (typeof v === "string") {
    try {
      const p: unknown = JSON.parse(v);
      if (Array.isArray(p)) return p;
    } catch {
      /* fall through */
    }
  }
  throw new ParseError(what, `"${key}" is not a list`);
}
function strList(r: Rec, key: string, what: string): string[] {
  return list(r, key, what).map((x) => {
    if (typeof x !== "string") throw new ParseError(what, `"${key}" contains a non-string`);
    return x;
  });
}

export function parseCommitment(raw: unknown): Commitment {
  const w = "commitment";
  const r = asRecord(raw, w);
  const status = str(r, "status", w);
  if (!(COMMITMENT_STATUSES as readonly string[]).includes(status)) throw new ParseError(w, `unknown status "${status}"`);
  const criteria: Criterion[] = list(r, "criteria", w).map((c) => {
    const cr = asRecord(c, w);
    return { id: str(cr, "id", w), text: str(cr, "text", w) };
  });
  const kinds = strList(r, "accepted_evidence_kinds", w).filter((k): k is EvidenceKind =>
    (EVIDENCE_KINDS as readonly string[]).includes(k),
  );
  return {
    commitmentId: str(r, "commitment_id", w),
    status: status as Commitment["status"],
    requester: str(r, "requester", w),
    executor: str(r, "executor", w),
    description: str(r, "description", w),
    criteria,
    acceptedEvidenceKinds: kinds,
    commitmentHash: str(r, "commitment_hash", w, false),
    createdAt: str(r, "created_at", w, false),
    submissionId: str(r, "submission_id", w, false),
    challengeId: str(r, "challenge_id", w, false),
    adjudicationId: str(r, "adjudication_id", w, false),
  };
}

export function parseSubmission(raw: unknown): Submission {
  const w = "submission";
  const r = asRecord(raw, w);
  return {
    submissionId: str(r, "submission_id", w),
    commitmentId: str(r, "commitment_id", w),
    executor: str(r, "executor", w),
    status: str(r, "status", w),
    contentHash: str(r, "content_hash", w),
    evidenceManifestHash: str(r, "evidence_manifest_hash", w),
    submissionHash: str(r, "submission_hash", w),
    contentBytes: num(r, "content_bytes", w),
    evidenceCount: num(r, "evidence_count", w),
    createdAt: str(r, "created_at", w, false),
  };
}

export function parseChallenge(raw: unknown): Challenge {
  const w = "challenge";
  const r = asRecord(raw, w);
  return {
    challengeId: str(r, "challenge_id", w),
    commitmentId: str(r, "commitment_id", w),
    submissionId: str(r, "submission_id", w),
    requester: str(r, "requester", w),
    status: str(r, "status", w),
    statement: str(r, "statement", w),
    disputedCriterionIds: strList(r, "disputed_criterion_ids", w),
    challengeHash: str(r, "challenge_hash", w),
    evidenceCount: num(r, "evidence_count", w),
    createdAt: str(r, "created_at", w, false),
  };
}

export function parseAdjudication(raw: unknown): Adjudication {
  const w = "adjudication";
  const r = asRecord(raw, w);
  const overall = str(r, "overall_outcome", w);
  if (!(OVERALL_OUTCOMES as readonly string[]).includes(overall)) throw new ParseError(w, `unknown outcome "${overall}"`);
  const results: CriterionResult[] = list(r, "criteria_results", w).map((x) => {
    const cr = asRecord(x, w);
    const outcome = str(cr, "outcome", w);
    if (!(CRITERION_OUTCOMES as readonly string[]).includes(outcome)) throw new ParseError(w, `unknown criterion outcome "${outcome}"`);
    return {
      criterionId: str(cr, "criterion_id", w),
      outcome: outcome as CriterionResult["outcome"],
      reasonCodes: strList(cr, "reason_codes", w),
      evidenceIds: strList(cr, "evidence_ids", w),
    };
  });
  return {
    adjudicationId: str(r, "adjudication_id", w),
    commitmentId: str(r, "commitment_id", w),
    submissionId: str(r, "submission_id", w),
    challengeId: str(r, "challenge_id", w),
    commitmentHash: str(r, "commitment_hash", w),
    submissionHash: str(r, "submission_hash", w),
    challengeHash: str(r, "challenge_hash", w),
    evidencePackageHash: str(r, "evidence_package_hash", w),
    schemaVersion: num(r, "schema_version", w),
    overallOutcome: overall as Adjudication["overallOutcome"],
    criteriaResults: results,
    resultHash: str(r, "result_hash", w),
    limitations: strList(r, "limitations", w),
    createdAt: str(r, "created_at", w, false),
  };
}
