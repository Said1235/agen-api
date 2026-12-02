import { ADDRESS_RE, NETWORK } from "../config";
import type { EvidenceItem, Limits } from "../contracts/types";
import { EVIDENCE_KINDS } from "../contracts/types";
import type { SavedRecord } from "../records/registry";
import { utf8Bytes } from "../validation/bytes";
import { checkText, validateEvidence } from "../validation/validate";

export const RECOVERY_FORMAT = "agentcall.recovery";
export const RECOVERY_VERSION = 1;

export interface RecoveryPackage {
  format: typeof RECOVERY_FORMAT;
  version: typeof RECOVERY_VERSION;
  note: string;
  exportedAt: string;
  network: { name: string; chainId: number; rpcUrl: string };
  contract: string;
  record: SavedRecord;
}

export function buildRecoveryPackage(record: SavedRecord, contract: string): RecoveryPackage {
  return {
    format: RECOVERY_FORMAT,
    version: RECOVERY_VERSION,
    note: "Off-chain backup of the original material. It is not an on-chain record and it is not encrypted.",
    exportedAt: new Date().toISOString(),
    network: { name: NETWORK.name, chainId: NETWORK.chainId, rpcUrl: NETWORK.rpcUrl },
    contract,
    record,
  };
}

export type ImportResult = { ok: true; record: SavedRecord } | { ok: false; errors: string[] };

function parseEvidence(json: string): EvidenceItem[] | null {
  try {
    const v: unknown = JSON.parse(json);
    if (!Array.isArray(v)) return null;
    const out: EvidenceItem[] = [];
    for (const x of v) {
      if (!x || typeof x !== "object") return null;
      const r = x as Record<string, unknown>;
      const keys = Object.keys(r).sort().join(",");
      if (keys !== "content,id,kind") return null;
      if (typeof r.id !== "string" || typeof r.kind !== "string" || typeof r.content !== "string") return null;
      if (!(EVIDENCE_KINDS as readonly string[]).includes(r.kind)) return null;
      out.push({ id: r.id, kind: r.kind as EvidenceItem["kind"], content: r.content });
    }
    return out;
  } catch {
    return null;
  }
}

/** Validates an imported file against network, contract and the contract's limits. */
export function parseRecoveryPackage(text: string, expectedContract: string, limits: Limits): ImportResult {
  const errors: string[] = [];
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, errors: ["The file is not valid JSON."] };
  }
  const p = data as Partial<RecoveryPackage> | null;
  if (!p || typeof p !== "object" || p.format !== RECOVERY_FORMAT) return { ok: false, errors: ["This is not an AgentCall recovery file."] };
  if (p.version !== RECOVERY_VERSION) errors.push(`Unsupported recovery file version ${String(p.version)}.`);
  if (p.network?.chainId !== NETWORK.chainId) errors.push(`The file was made for chain ${String(p.network?.chainId)}, not Studionet (${NETWORK.chainId}).`);
  if (typeof p.contract !== "string" || !ADDRESS_RE.test(p.contract)) errors.push("The file has no valid contract address.");
  else if (p.contract.toLowerCase() !== expectedContract.toLowerCase()) errors.push("The file belongs to a different contract than the one this app is configured for.");
  const r = p.record;
  if (!r || typeof r.commitmentId !== "string" || r.commitmentId.length === 0) {
    errors.push("The file has no commitment id.");
    return { ok: false, errors };
  }
  if (r.submission) {
    const e = checkText(r.submission.content, "Saved delivery text", limits.contentBytes);
    if (e) errors.push(e);
    const items = parseEvidence(r.submission.evidenceJson);
    if (!items) errors.push("Saved evidence is not a valid evidence list.");
    else {
      const ev = validateEvidence(items, EVIDENCE_KINDS, {
        maxItems: limits.maxEvidence, itemBytes: limits.evidenceItemBytes, totalBytes: limits.evidenceTotalBytes, idChars: limits.idChars,
      });
      errors.push(...Object.values(ev).map((m) => `Saved evidence: ${m}`));
    }
  }
  if (r.challenge) {
    const e = checkText(r.challenge.statement, "Saved challenge statement", limits.statementBytes);
    if (e) errors.push(e);
    const items = parseEvidence(r.challenge.challengeEvidenceJson);
    if (!items) errors.push("Saved challenge evidence is not a valid evidence list.");
    else {
      const ev = validateEvidence(items, EVIDENCE_KINDS, {
        maxItems: limits.maxChallengeEvidence, itemBytes: limits.evidenceItemBytes, totalBytes: limits.challengeEvidenceTotalBytes, idChars: limits.idChars,
      });
      errors.push(...Object.values(ev).map((m) => `Saved challenge evidence: ${m}`));
    }
    try {
      const ids: unknown = JSON.parse(r.challenge.disputedIdsJson);
      if (!Array.isArray(ids) || ids.some((x) => typeof x !== "string")) errors.push("Saved disputed criterion ids are invalid.");
    } catch {
      errors.push("Saved disputed criterion ids are not valid JSON.");
    }
  }
  if (utf8Bytes(text) > 2_000_000) errors.push("The file is unusually large.");
  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, record: { ...r, contract: expectedContract, chainId: NETWORK.chainId, savedAt: Date.now() } };
}
