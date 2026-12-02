import { readJson, writeJson } from "../storage";
import { notifyRecordsChanged } from "./useRecords";

const KEY = "agentcall.records.v1";

/** Exact strings that were sent to the contract. Never rebuilt from display text. */
export interface SubmissionMaterial {
  content: string;
  evidenceJson: string;
  txHash?: string;
}
export interface ChallengeMaterial {
  statement: string;
  disputedIdsJson: string;
  challengeEvidenceJson: string;
  txHash?: string;
}

export interface SavedRecord {
  commitmentId: string;
  contract: string;
  chainId: number;
  requester?: string;
  executor?: string;
  nonce?: string;
  title?: string;
  savedAt: number;
  submissionId?: string;
  challengeId?: string;
  adjudicationId?: string;
  submission?: SubmissionMaterial;
  challenge?: ChallengeMaterial;
}

export function listRecords(contract: string): SavedRecord[] {
  return readJson<SavedRecord[]>(KEY, [])
    .filter((r) => r.contract.toLowerCase() === contract.toLowerCase())
    .sort((a, b) => b.savedAt - a.savedAt);
}

export function getRecord(contract: string, commitmentId: string): SavedRecord | undefined {
  return listRecords(contract).find((r) => r.commitmentId === commitmentId);
}

export function upsertRecord(rec: Pick<SavedRecord, "commitmentId" | "contract" | "chainId"> & Partial<SavedRecord>): SavedRecord {
  const all = readJson<SavedRecord[]>(KEY, []);
  const i = all.findIndex(
    (r) => r.commitmentId === rec.commitmentId && r.contract.toLowerCase() === rec.contract.toLowerCase(),
  );
  const prev = i >= 0 ? all[i] : undefined;
  const merged = { savedAt: Date.now(), ...prev, ...stripUndefined(rec) } as SavedRecord;
  if (i >= 0) all[i] = merged;
  else all.push(merged);
  writeJson(KEY, all);
  notifyRecordsChanged();
  return merged;
}

function stripUndefined<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
}

export function removeRecord(contract: string, commitmentId: string): void {
  const all = readJson<SavedRecord[]>(KEY, []).filter(
    (r) => !(r.commitmentId === commitmentId && r.contract.toLowerCase() === contract.toLowerCase()),
  );
  writeJson(KEY, all);
  notifyRecordsChanged();
}
