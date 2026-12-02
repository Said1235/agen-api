"use client";

import { useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CONTRACT_ADDRESS, isContractConfigured } from "../config";
import { createReadClient } from "../genlayer/client";
import { isTerminal, listTx, saveTx, updateTx, type StoredTx } from "./store";
import { trackTransaction, type TxSnapshot } from "./track";

interface TxValue {
  snapshots: Record<string, TxSnapshot>;
  /** Persist a just-submitted transaction and start following that exact hash. */
  register: (tx: StoredTx) => void;
  /** Resume following a hash after a timeout or a reload. */
  resume: (hash: string) => void;
}
const Ctx = createContext<TxValue | null>(null);

export function TxProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [snapshots, setSnapshots] = useState<Record<string, TxSnapshot>>({});
  const active = useRef(new Map<string, AbortController>());
  const client = useMemo(() => createReadClient(), []);

  const follow = useCallback(
    (hash: string) => {
      if (active.current.has(hash)) return;
      const ac = new AbortController();
      active.current.set(hash, ac);
      void trackTransaction({
        client,
        hash,
        signal: ac.signal,
        onUpdate: (s) => {
          setSnapshots((p) => ({ ...p, [hash]: s }));
          updateTx(hash, { phase: s.phase, success: s.success, errorText: s.errorText });
          if (s.phase === "decided" || s.phase === "finalized") void qc.invalidateQueries();
        },
      }).finally(() => active.current.delete(hash));
    },
    [client, qc],
  );

  const register = useCallback(
    (tx: StoredTx) => {
      saveTx(tx);
      follow(tx.hash);
    },
    [follow],
  );
  const resume = useCallback((hash: string) => follow(hash), [follow]);

  // After a reload, resume every unfinished transaction of this contract.
  useEffect(() => {
    if (!isContractConfigured()) return;
    for (const t of listTx()) {
      if (t.contract.toLowerCase() === CONTRACT_ADDRESS.toLowerCase() && !isTerminal(t)) follow(t.hash);
    }
    const map = active.current;
    return () => {
      for (const ac of map.values()) ac.abort();
      map.clear();
    };
  }, [follow]);

  const value = useMemo(() => ({ snapshots, register, resume }), [snapshots, register, resume]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTx(): TxValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useTx must be used inside TxProvider");
  return v;
}
