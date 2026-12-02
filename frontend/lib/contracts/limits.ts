import { LIMIT_KEYS } from "./interface";
import type { Limits } from "./types";
import { EVIDENCE_KINDS } from "./types";

/**
 * Limits documented in ARCHITECTURE.md section 6. Used ONLY as a fallback for
 * keys missing from `get_limits()`. The exact key names are those of the real
 * contract source (see LIMIT_KEYS), pinned by tests/contract-source.test.ts.
 */
export const DOCUMENTED_LIMITS: Limits = {
  descriptionBytes: 1500,
  maxCriteria: 10,
  criterionTextBytes: 400,
  contentBytes: 6000,
  maxEvidence: 12,
  evidenceItemBytes: 3000,
  evidenceTotalBytes: 16000,
  statementBytes: 1500,
  maxChallengeEvidence: 6,
  challengeEvidenceTotalBytes: 8000,
  idChars: 32,
  nonceChars: 64,
  evidenceKinds: [...EVIDENCE_KINDS],
};

type NumericKey = Exclude<keyof Limits, "evidenceKinds">;

export interface MergedLimits {
  limits: Limits;
  /** Limits that could not be read from get_limits() and use the documented value. */
  fallbackKeys: string[];
}

export function mergeLimits(raw: Record<string, unknown> | null): MergedLimits {
  const limits: Limits = { ...DOCUMENTED_LIMITS };
  const fallbackKeys: string[] = [];
  const src = raw ?? {};
  for (const name of Object.keys(LIMIT_KEYS) as NumericKey[]) {
    const v = src[LIMIT_KEYS[name]];
    if (typeof v === "number" && Number.isFinite(v)) limits[name] = v;
    else fallbackKeys.push(name);
  }
  const kinds = src["evidence_kinds"];
  if (Array.isArray(kinds)) {
    const valid = kinds
      .map(String)
      .filter((k): k is Limits["evidenceKinds"][number] =>
        (EVIDENCE_KINDS as readonly string[]).includes(k),
      );
    if (valid.length > 0) limits.evidenceKinds = valid;
  }
  return { limits, fallbackKeys };
}
