import { NETWORK, resolveContractAddress } from "../config";

/** Server-side configuration. Everything is an environment variable; nothing is persisted. */
export interface ServerConfig {
  rpcUrl: string;
  contractAddress: string;
  contractAddressSource: "default" | "environment" | "invalid-environment";
  corsOrigins: string[];
  relayEnabled: boolean;
  maxBodyBytes: number;
}

export function serverConfig(env: Record<string, string | undefined> = process.env): ServerConfig {
  const addr = resolveContractAddress(env.AGENTCALL_CONTRACT_ADDRESS ?? env.NEXT_PUBLIC_AGENTCALL_CONTRACT_ADDRESS);
  return {
    // GENLAYER_RPC_URL exists so tests can point the real SDK at a local server. /health?deep=true verifies the chain id.
    rpcUrl: env.GENLAYER_RPC_URL?.trim() || NETWORK.rpcUrl,
    contractAddress: addr.address,
    contractAddressSource: addr.source,
    corsOrigins: (env.AGENTCALL_CORS_ORIGINS ?? "*").split(",").map((s) => s.trim()).filter(Boolean),
    relayEnabled: env.AGENTCALL_ENABLE_RELAY === "true",
    maxBodyBytes: Number(env.AGENTCALL_MAX_BODY_BYTES) > 0 ? Number(env.AGENTCALL_MAX_BODY_BYTES) : 262_144,
  };
}
