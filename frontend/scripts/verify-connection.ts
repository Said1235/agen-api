/**
 * Verifies, from a machine with internet access, that:
 *  1. the Studionet RPC answers and reports chain 61999,
 *  2. a contract schema exists at the configured address,
 *  3. its public methods match this frontend (names, order, types),
 *  4. get_limits returns the expected keys.
 *
 * Usage: npm run verify:rpc            (uses NEXT_PUBLIC_AGENTCALL_CONTRACT_ADDRESS from .env.local)
 *        npm run verify:rpc -- 0xADDR  (explicit address)
 */
import { readFileSync, existsSync } from "node:fs";
import { createReadClient } from "../lib/genlayer/client";
import { verifyDeployment, type HealthClient } from "../lib/health";
import { NETWORK } from "../lib/config";

function addressFromEnvFile(): string {
  for (const f of [".env.local", ".env"]) {
    if (!existsSync(f)) continue;
    const m = /^NEXT_PUBLIC_AGENTCALL_CONTRACT_ADDRESS=(\S+)/m.exec(readFileSync(f, "utf8"));
    if (m?.[1]) return m[1];
  }
  return "";
}

async function main() {
  const address = process.argv[2] ?? process.env.NEXT_PUBLIC_AGENTCALL_CONTRACT_ADDRESS ?? addressFromEnvFile();
  if (!/^0x[0-9a-fA-F]{40}$/.test(address)) {
    console.error("No valid contract address. Pass it as an argument or set it in .env.local.");
    process.exit(2);
  }
  console.log(`Network:  ${NETWORK.name} (chain ${NETWORK.chainId})\nRPC:      ${NETWORK.rpcUrl}\nContract: ${address}\n`);
  const checks = await verifyDeployment(createReadClient() as unknown as HealthClient, address);
  for (const c of checks) console.log(`${c.status === "pass" ? "PASS" : c.status === "warn" ? "WARN" : "FAIL"}  ${c.label}\n      ${c.detail}`);
  const failed = checks.some((c) => c.status === "fail");
  console.log(failed ? "\nRESULT: FAILED" : "\nRESULT: OK");
  process.exit(failed ? 1 : 0);
}
void main();
