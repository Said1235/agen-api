"use client";

import { CONTRACT_ADDRESS_SOURCE, isContractConfigured } from "@/lib/config";
import { Notice } from "./ui";

/**
 * With no environment variable the app uses the built-in Studionet contract, so this only shows
 * when NEXT_PUBLIC_AGENTCALL_CONTRACT_ADDRESS was set to something that is not a valid address.
 * Nothing is read or written in that case, and no address is guessed.
 */
export function ConfigNotice() {
  if (isContractConfigured()) return null;
  return (
    <Notice tone="error" title="Invalid contract address">
      <code className="font-mono text-[13px]">NEXT_PUBLIC_AGENTCALL_CONTRACT_ADDRESS</code> is set
      {CONTRACT_ADDRESS_SOURCE === "invalid-environment" ? " but is not a valid address (40 hex characters, and a correct checksum if it mixes upper and lower case)" : ""}.
      Remove it to use the built-in Studionet contract, or set it to a valid address, then restart the app. Nothing is read or sent until then.
    </Notice>
  );
}
