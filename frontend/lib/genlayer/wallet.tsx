"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { NETWORK, NETWORK_CHAIN_ID_HEX, OTHER_CHAINS } from "../config";
import { ContractError } from "../contracts/errors";
import type { Eip1193Provider } from "./client";

interface InjectedProvider {
  request: (a: { method: string; params?: unknown[] | object }) => Promise<unknown>;
  on?: (event: string, h: (...a: never[]) => void) => void;
  removeListener?: (event: string, h: (...a: never[]) => void) => void;
  isMetaMask?: boolean;
  providers?: InjectedProvider[];
}

const DISCONNECT_FLAG = "agentcall.wallet.disconnected";

export function getInjectedProvider(): InjectedProvider | null {
  if (typeof window === "undefined") return null;
  const eth = (window as unknown as { ethereum?: InjectedProvider }).ethereum;
  if (!eth) return null;
  if (Array.isArray(eth.providers) && eth.providers.length > 0) {
    return eth.providers.find((p) => p.isMetaMask) ?? eth.providers[0] ?? eth;
  }
  return eth;
}

async function readChainId(p: InjectedProvider): Promise<number | null> {
  try {
    const hex = await p.request({ method: "eth_chainId" });
    return typeof hex === "string" ? parseInt(hex, 16) : null;
  } catch {
    return null;
  }
}

interface WalletValue {
  ready: boolean;
  installed: boolean;
  address: string | null;
  chainId: number | null;
  isCorrectChain: boolean;
  /** Name of the other known network the wallet is on, if any. */
  otherChainName: string | null;
  busy: boolean;
  error: string | null;
  provider: Eip1193Provider | null;
  connect: () => Promise<void>;
  disconnect: () => void;
  switchToStudionet: () => Promise<void>;
  /** Reads the chain fresh from the wallet and throws unless it is Studionet. */
  ensureChain: () => Promise<void>;
}

const Ctx = createContext<WalletValue | null>(null);

export function WalletProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [address, setAddress] = useState<string | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async (p: InjectedProvider) => {
    const accounts = (await p.request({ method: "eth_accounts" }).catch(() => [])) as string[];
    const disconnected = typeof window !== "undefined" && window.localStorage.getItem(DISCONNECT_FLAG) === "true";
    setAddress(!disconnected && accounts[0] ? accounts[0] : null);
    setChainId(await readChainId(p));
  }, []);

  useEffect(() => {
    const p = getInjectedProvider();
    if (!p) {
      void Promise.resolve().then(() => setReady(true));
      return;
    }
    // Deferred so no state is set synchronously inside the effect body.
    queueMicrotask(() => void refresh(p).finally(() => setReady(true)));
    const onAccounts = (accts: string[]) => {
      if (accts.length > 0) window.localStorage.removeItem(DISCONNECT_FLAG);
      void refresh(p);
    };
    const onChain = () => void refresh(p);
    const onDisconnect = () => setAddress(null);
    p.on?.("accountsChanged", onAccounts as never);
    p.on?.("chainChanged", onChain as never);
    p.on?.("disconnect", onDisconnect as never);
    return () => {
      p.removeListener?.("accountsChanged", onAccounts as never);
      p.removeListener?.("chainChanged", onChain as never);
      p.removeListener?.("disconnect", onDisconnect as never);
    };
  }, [refresh]);

  const switchToStudionet = useCallback(async () => {
    const p = getInjectedProvider();
    if (!p) throw new Error("No wallet found.");
    try {
      await p.request({ method: "wallet_switchEthereumChain", params: [{ chainId: NETWORK_CHAIN_ID_HEX }] });
    } catch (e) {
      if ((e as { code?: number })?.code !== 4902) throw e;
      await p.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: NETWORK_CHAIN_ID_HEX,
            chainName: `GenLayer ${NETWORK.name}`,
            nativeCurrency: NETWORK.currency,
            rpcUrls: [NETWORK.rpcUrl],
            blockExplorerUrls: [NETWORK.explorerUrl],
          },
        ],
      });
    }
    const after = await readChainId(p);
    setChainId(after);
    if (after !== NETWORK.chainId) throw new ContractError("WRONG_CHAIN", `Wallet reports chain ${String(after)} after switching.`);
  }, []);

  const connect = useCallback(async () => {
    const p = getInjectedProvider();
    setError(null);
    if (!p) {
      setError("No browser wallet found. Install MetaMask or another EIP-1193 wallet.");
      return;
    }
    setBusy(true);
    try {
      const accounts = (await p.request({ method: "eth_requestAccounts" })) as string[];
      window.localStorage.removeItem(DISCONNECT_FLAG);
      setAddress(accounts[0] ?? null);
      const id = await readChainId(p);
      setChainId(id);
      if (id !== NETWORK.chainId) await switchToStudionet();
    } catch (e) {
      const code = (e as { code?: number })?.code;
      setError(code === 4001 ? "You rejected the request in your wallet." : e instanceof Error ? e.message : "Could not connect.");
    } finally {
      setBusy(false);
    }
  }, [switchToStudionet]);

  const disconnect = useCallback(() => {
    window.localStorage.setItem(DISCONNECT_FLAG, "true");
    setAddress(null);
  }, []);

  const ensureChain = useCallback(async () => {
    const p = getInjectedProvider();
    if (!p) throw new ContractError("UNKNOWN", "No wallet found.");
    const id = await readChainId(p);
    setChainId(id);
    if (id !== NETWORK.chainId) throw new ContractError("WRONG_CHAIN", `Wallet is on chain ${String(id)}; expected ${NETWORK.chainId}.`);
  }, []);

  const installed = ready && getInjectedProvider() !== null;
  const value = useMemo<WalletValue>(
    () => ({
      ready,
      installed,
      address,
      chainId,
      isCorrectChain: chainId === NETWORK.chainId,
      otherChainName: chainId !== null ? (OTHER_CHAINS[chainId] ?? null) : null,
      busy,
      error,
      provider: ready && installed ? (getInjectedProvider() as unknown as Eip1193Provider) : null,
      connect,
      disconnect,
      switchToStudionet,
      ensureChain,
    }),
    [ready, installed, address, chainId, busy, error, connect, disconnect, switchToStudionet, ensureChain],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useWallet(): WalletValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useWallet must be used inside WalletProvider");
  return v;
}
