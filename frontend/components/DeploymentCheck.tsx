"use client";

import { useQuery } from "@tanstack/react-query";
import { CONTRACT_ADDRESS, NETWORK, explorerAddressUrl, isContractConfigured } from "@/lib/config";
import { createReadClient } from "@/lib/genlayer/client";
import { verifyDeployment, type Check, type HealthClient } from "@/lib/health";
import { Button, StatusMark } from "./ui";

/** Live check of the RPC, the deployed schema and get_limits, run from the user's browser. */
export function DeploymentCheck() {
  const q = useQuery({
    queryKey: ["deployment-check", CONTRACT_ADDRESS],
    queryFn: () => verifyDeployment(createReadClient() as unknown as HealthClient, CONTRACT_ADDRESS),
    enabled: isContractConfigured(),
    staleTime: 60_000,
    retry: false,
  });
  if (!isContractConfigured()) return null;
  const checks: Check[] = q.data ?? [];
  const failed = checks.some((c) => c.status === "fail");
  return (
    <section aria-labelledby="dc-h" className="rounded-xl border border-line bg-paper p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="dc-h" className="text-lg">Network and contract check</h2>
        <Button variant="quiet" onClick={() => void q.refetch()} disabled={q.isFetching}>{q.isFetching ? "Checking…" : "Check again"}</Button>
      </div>
      <p className="mt-1 text-[13px] text-ink-soft">
        Contract <a className="text-signal underline" href={explorerAddressUrl(CONTRACT_ADDRESS)} target="_blank" rel="noreferrer">{CONTRACT_ADDRESS.slice(0, 8)}…{CONTRACT_ADDRESS.slice(-6)}</a> on {NETWORK.name}.
      </p>
      {q.isLoading && <p role="status" className="mt-3 text-sm text-ink-soft">Contacting {NETWORK.rpcUrl}…</p>}
      <ul className="m-0 mt-3 list-none p-0" aria-live="polite">
        {checks.map((c) => (
          <li key={c.id} className="border-t border-line py-2 text-sm">
            <StatusMark tone={c.status === "pass" ? "petrol" : c.status === "warn" ? "amber" : "brick"} icon={c.status === "pass" ? "check" : c.status === "warn" ? "dash" : "cross"}>{c.label}</StatusMark>
            <p className="mt-0.5 break-words text-[13px] text-ink-soft">{c.detail}</p>
          </li>
        ))}
      </ul>
      {failed && <p role="alert" className="mt-2 text-sm text-brick">Do not send transactions until every check passes.</p>}
    </section>
  );
}
