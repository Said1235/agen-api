"use client";

import { useMemo, useSyncExternalStore } from "react";
import { listRecords, type SavedRecord } from "./registry";

const KEY = "agentcall.records.v1";
const listeners = new Set<() => void>();

/** Called by the registry after every write so mounted components re-render. */
export function notifyRecordsChanged(): void {
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}
const snapshot = (): string => window.localStorage.getItem(KEY) ?? "";
const serverSnapshot = (): string => "";

/** Saved records for one contract, read from localStorage without setState-in-effect. */
export function useRecords(contract: string, enabled = true): SavedRecord[] {
  const raw = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  // `raw` is the cache key: the list is recomputed only when storage changed.
  return useMemo(() => (enabled && raw !== "" ? listRecords(contract) : []), [raw, contract, enabled]);
}
