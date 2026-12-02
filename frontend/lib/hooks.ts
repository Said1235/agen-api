"use client";

import { useQuery } from "@tanstack/react-query";
import { useCallback, useMemo, useState } from "react";
import { CONTRACT_ADDRESS, isContractConfigured } from "./config";
import { AgentRecallAdapter, type ChainClient, type FeeQuote } from "./contracts/adapter";
import type { WriteCall } from "./contracts/codec";
import { ContractError, classifyError } from "./contracts/errors";
import { createReadClient, createWriteClient } from "./genlayer/client";
import { useWallet } from "./genlayer/wallet";
import { useTx } from "./transactions/TxProvider";
import { findInFlight, type StoredTx } from "./transactions/store";

const readClient = typeof window !== "undefined" ? createReadClient() : null;

export function useAdapter(): AgentRecallAdapter | null {
  const { address, provider, isCorrectChain } = useWallet();
  return useMemo(() => {
    if (!isContractConfigured() || !readClient) return null;
    const writer =
      address && provider && isCorrectChain ? (createWriteClient(address, provider) as unknown as ChainClient) : null;
    return new AgentRecallAdapter(CONTRACT_ADDRESS, readClient as unknown as ChainClient, writer);
  }, [address, provider, isCorrectChain]);
}

export function useLimits() {
  const a = useAdapter();
  return useQuery({
    queryKey: ["limits", CONTRACT_ADDRESS],
    queryFn: () => (a as AgentRecallAdapter).getLimits(),
    enabled: !!a,
    staleTime: Infinity,
    retry: 1,
  });
}

/** Reads the commitment twice: latest (responsive) and final (irreversible). */
export function useCommitment(id: string) {
  const a = useAdapter();
  const latest = useQuery({
    queryKey: ["commitment", CONTRACT_ADDRESS, id, "latest"],
    queryFn: () => (a as AgentRecallAdapter).getCommitment(id, "latest"),
    enabled: !!a && id.length > 0,
    refetchInterval: 8000,
  });
  const final = useQuery({
    queryKey: ["commitment", CONTRACT_ADDRESS, id, "final"],
    queryFn: () => (a as AgentRecallAdapter).getCommitment(id, "final"),
    enabled: !!a && id.length > 0,
    refetchInterval: 15000,
  });
  const provisional = !!latest.data && latest.data.status !== final.data?.status;
  return { latest, final, provisional };
}

export function useChild<T>(kind: "submission" | "challenge" | "adjudication", id: string, fetcher: (a: AgentRecallAdapter, id: string) => Promise<T | null>) {
  const a = useAdapter();
  return useQuery({
    queryKey: [kind, CONTRACT_ADDRESS, id],
    queryFn: () => fetcher(a as AgentRecallAdapter, id),
    enabled: !!a && id.length > 0,
  });
}

export type FlowStep = "idle" | "estimating" | "review" | "signing" | "error";
export interface FlowMeta {
  /** The exact record this write is for. For create_commitment it is the derived id. */
  commitmentId: string;
  /** Runs right before signing; used to persist the exact material first. */
  beforeSend?: () => void;
  onSubmitted?: (hash: string) => void;
}

/**
 * validate -> estimate fees -> review -> sign -> submit once -> track that hash.
 * A second submission of the same operation is refused while its transaction
 * is unfinished.
 */
export function useWriteFlow() {
  const adapter = useAdapter();
  const wallet = useWallet();
  const tx = useTx();
  const [step, setStep] = useState<FlowStep>("idle");
  const [error, setError] = useState<ContractError | null>(null);
  const [pending, setPending] = useState<{ call: WriteCall; quote: FeeQuote; meta: FlowMeta } | null>(null);

  const reset = useCallback(() => {
    setStep("idle");
    setPending(null);
    setError(null);
  }, []);

  const prepare = useCallback(
    async (call: WriteCall, meta: FlowMeta) => {
      setError(null);
      if (findInFlight(call.method, meta.commitmentId, CONTRACT_ADDRESS)) {
        setError(new ContractError("INVALID_STATE", "A transaction for this action is already in progress. Wait for it to finish."));
        setStep("error");
        return;
      }
      setStep("estimating");
      try {
        await wallet.ensureChain();
        if (!adapter) throw new ContractError("UNKNOWN", "Connect a wallet on Studionet first.");
        const quote = await adapter.estimateFees(call);
        setPending({ call, quote, meta });
        setStep("review");
      } catch (e) {
        setError(classifyError(e));
        setStep("error");
      }
    },
    [adapter, wallet],
  );

  const confirm = useCallback(async () => {
    if (!pending || !adapter || !wallet.address) return;
    setStep("signing");
    try {
      await wallet.ensureChain();
      pending.meta.beforeSend?.();
      const hash = await adapter.submit(pending.call, pending.quote);
      const stored: StoredTx = {
        hash,
        method: pending.call.method,
        commitmentId: pending.meta.commitmentId,
        sender: wallet.address,
        contract: CONTRACT_ADDRESS,
        createdAt: Date.now(),
        phase: "submitted",
        success: null,
      };
      tx.register(stored);
      pending.meta.onSubmitted?.(hash);
      setPending(null);
      setStep("idle");
    } catch (e) {
      setError(classifyError(e));
      setStep("error");
    }
  }, [pending, adapter, wallet, tx]);

  return { step, error, pending, prepare, confirm, reset };
}
