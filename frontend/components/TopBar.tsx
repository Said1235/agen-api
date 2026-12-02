"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NETWORK } from "@/lib/config";
import { useWallet } from "@/lib/genlayer/wallet";
import { Button, TechValue } from "./ui";

const APP_LINKS = [
  { href: "/app", label: "Workspace" },
  { href: "/app/create", label: "New commitment" },
  { href: "/app/recovery", label: "Recovery files" },
];

export function TopBar() {
  const w = useWallet();
  const path = usePathname();
  const net = !w.address
    ? { dot: "bg-slate", text: `${NETWORK.name}, chain ${NETWORK.chainId}` }
    : w.isCorrectChain
      ? { dot: "bg-petrol", text: `${NETWORK.name}, chain ${NETWORK.chainId}` }
      : { dot: "bg-brick", text: `Wrong network${w.otherChainName ? `: ${w.otherChainName}` : ""}` };
  return (
    <header className="border-b border-line bg-paper">
      <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-8">
        <Link href="/app" className="flex items-center gap-2.5 font-display text-[22px] font-bold tracking-tight">
          <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
            <rect x="2" y="5" width="15" height="15" rx="2" fill="none" stroke="#1E6266" strokeWidth="2" />
            <rect x="9" y="8" width="15" height="15" rx="2" fill="#456BB3" opacity=".9" />
          </svg>
          AgentCall
        </Link>
        <div className="flex items-center gap-2 text-sm" role="status">
          <span className={`h-2 w-2 rounded-full ${net.dot}`} aria-hidden="true" />
          <span>{net.text}</span>
        </div>
        <div className="flex items-center gap-2">
          {w.address ? (
            <>
              <span className="rounded-md border border-line px-3 py-2"><TechValue value={w.address} label="your address" head={6} tail={4} /></span>
              <Button variant="quiet" onClick={w.disconnect}>Disconnect</Button>
            </>
          ) : (
            <Button onClick={() => void w.connect()} disabled={w.busy || !w.ready}>
              {w.busy ? "Connecting…" : "Connect wallet"}
            </Button>
          )}
        </div>
      </div>
      <nav aria-label="Application" className="mx-auto flex max-w-[1360px] flex-wrap items-center gap-1 px-4 pb-1 text-[15px] sm:px-8">
        {APP_LINKS.map((l) => {
          const active = l.href === "/app" ? path === "/app" || path.startsWith("/app/commitments") : path.startsWith(l.href);
          return (
            <Link key={l.href} href={l.href} aria-current={active ? "page" : undefined}
              className={`flex min-h-11 items-center border-b-2 px-3 ${active ? "border-petrol font-semibold text-petrol" : "border-transparent text-ink-soft hover:text-ink"}`}>
              {l.label}
            </Link>
          );
        })}
        <span className="grow" />
        <Link href="/" className="flex min-h-11 items-center px-3 text-ink-soft hover:text-ink">About AgentCall</Link>
      </nav>
      {(w.error || (w.ready && !w.installed)) && (
        <p role="alert" className="mx-auto max-w-[1360px] px-4 pb-3 text-sm text-brick sm:px-8">
          {w.error ?? "No browser wallet found. You can still look up records by id, but you cannot send transactions."}
        </p>
      )}
      {w.address && !w.isCorrectChain && (
        <div className="border-t border-line bg-mist">
          <div className="mx-auto flex max-w-[1360px] flex-wrap items-center gap-3 px-4 py-3 text-sm sm:px-8">
            <p className="max-w-3xl">
              Your wallet is not on {NETWORK.name}. Transactions are blocked until it is. A matching chain id alone does not confirm the
              RPC and explorer in your wallet: they must be {NETWORK.rpcUrl} and {NETWORK.explorerUrl}.
            </p>
            <Button variant="secondary" onClick={() => void w.switchToStudionet().catch(() => undefined)}>Switch to {NETWORK.name}</Button>
          </div>
        </div>
      )}
    </header>
  );
}
