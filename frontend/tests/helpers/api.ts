import { createHash } from "node:crypto";
import { LIMIT_KEYS } from "@/lib/contracts/interface";
import { DOCUMENTED_LIMITS } from "@/lib/contracts/limits";

export const REQ = "0x2222222222222222222222222222222222222222";
export const EXE = "0x3f9a1c5e7b2d4f6a8c0e1b3d5f7a9c2e4b6d8f0a";
export const OTHER = "0x9999999999999999999999999999999999999999";
export const CID = "c".repeat(64);
export const SID = "5".repeat(64);
export const CHID = "6".repeat(64);
export const AID = "7".repeat(64);
export const TX = "0x" + "ab".repeat(32);

export const limitsDict = () => ({
  schema_version: 1,
  ...Object.fromEntries(Object.entries(LIMIT_KEYS).map(([k, v]) => [v, DOCUMENTED_LIMITS[k as keyof typeof LIMIT_KEYS]])),
  evidence_kinds: ["TEXT", "STRUCTURED", "CONTENT_HASH", "ARTIFACT", "EXTERNAL_REFERENCE"],
  outcomes: ["MET", "NOT_MET", "INDETERMINATE"],
  overall_outcomes: ["FULFILLED", "PARTIALLY_FULFILLED", "NOT_FULFILLED", "INDETERMINATE"],
  reason_codes: { MET: ["EVIDENCE_SUFFICIENT"] },
});

export const commitment = (status: string, extra: Record<string, unknown> = {}) => ({
  commitment_id: CID, status, requester: REQ, executor: EXE, description: "Deliver a short risk report",
  criteria: [{ id: "C1", text: "The report lists exactly three risks." }, { id: "C2", text: "The report is shorter than 500 words." }],
  accepted_evidence_kinds: ["EXTERNAL_REFERENCE", "TEXT"], commitment_hash: "h".repeat(64), created_at: "2026-11-25T10:00:00Z",
  submission_id: "", challenge_id: "", adjudication_id: "", ...extra,
});

export const CONTENT = "Línea 1\r\n1. Key leak 😀";
export const EVIDENCE = [{ id: "E1", kind: "TEXT", content: "Scan output excerpt" }];
export const STATEMENT = "Only two risks are listed.";

export const submission = () => ({
  submission_id: SID, commitment_id: CID, executor: EXE, status: "CHALLENGED", content_hash: "a".repeat(64),
  evidence_manifest_hash: "b".repeat(64), submission_hash: "d".repeat(64), content_bytes: new TextEncoder().encode(CONTENT).length, evidence_count: 1, created_at: "t",
});
export const challenge = () => ({
  challenge_id: CHID, commitment_id: CID, submission_id: SID, requester: REQ, status: "OPEN", statement: STATEMENT,
  disputed_criterion_ids: ["C1"], challenge_hash: "e".repeat(64), evidence_count: 0, created_at: "t",
});
export const adjudication = () => ({
  adjudication_id: AID, commitment_id: CID, submission_id: SID, challenge_id: CHID, commitment_hash: "h", submission_hash: "s", challenge_hash: "c",
  evidence_package_hash: "p".repeat(64), schema_version: 1, overall_outcome: "INDETERMINATE",
  criteria_results: [
    { criterion_id: "C1", outcome: "INDETERMINATE", reason_codes: ["EVIDENCE_AMBIGUOUS"], evidence_ids: ["S:#DELIVERY"] },
    { criterion_id: "C2", outcome: "MET", reason_codes: ["EVIDENCE_SUFFICIENT"], evidence_ids: ["S:#DELIVERY"] },
  ],
  result_hash: "r".repeat(64), limitations: ["ONLY_SUBMITTED_MATERIAL_EVALUATED"], relayed_by: OTHER, created_at: "t",
});

const notFound = (what: string) => { throw new Error(`[EXPECTED] NOT_FOUND: ${what}`); };

/** Contract views as a function of the commitment status under test. */
export function views(status: string, opts: { exists?: boolean } = {}): Record<string, (a: string[]) => unknown> {
  const withChildren = ["SUBMITTED", "CHALLENGED", "UNCONTESTED", "ADJUDICATED"].includes(status);
  const challenged = ["CHALLENGED", "ADJUDICATED"].includes(status);
  const c = commitment(status, { submission_id: withChildren ? SID : "", challenge_id: challenged ? CHID : "", adjudication_id: status === "ADJUDICATED" ? AID : "" });
  return {
    compute_commitment_id: (a) => createHash("sha256").update(`${String(a[0]).toLowerCase()}|${a[1]}`).digest("hex"),
    get_limits: () => limitsDict(),
    get_commitment: (a) => (opts.exists === false || a[0] !== CID ? notFound("commitment") : c),
    get_submission: (a) => (withChildren && a[0] === SID ? submission() : notFound("submission")),
    get_challenge: (a) => (challenged && a[0] === CHID ? challenge() : notFound("challenge")),
    get_adjudication: (a) => (status === "ADJUDICATED" && a[0] === AID ? adjudication() : notFound("adjudication")),
  };
}

export async function call(
  handler: (req: Request, ctx?: { params?: Promise<Record<string, string>> }) => Promise<Response>,
  path: string,
  o: { method?: string; body?: unknown; rawBody?: string; params?: Record<string, string>; headers?: Record<string, string> } = {},
) {
  const method = o.method ?? (o.body !== undefined || o.rawBody !== undefined ? "POST" : "GET");
  const init: RequestInit = { method, headers: { ...(o.body !== undefined || o.rawBody !== undefined ? { "content-type": "application/json" } : {}), ...(o.headers ?? {}) } };
  if (o.rawBody !== undefined) init.body = o.rawBody;
  else if (o.body !== undefined) init.body = JSON.stringify(o.body);
  const res = await handler(new Request(`http://localhost${path}`, init), { params: Promise.resolve(o.params ?? {}) });
  const text = await res.text();
  let json: any = null; // eslint-disable-line @typescript-eslint/no-explicit-any
  try { json = text ? JSON.parse(text) : null; } catch { /* leave null */ }
  return { status: res.status, json, headers: res.headers, text };
}
