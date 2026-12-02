import { isAddress } from "viem";

/**
 * Single source of truth for network and contract configuration.
 *
 * The values below were supplied by the project owner for GenLayer Studionet
 * (production Studio). They are checked against the SDK's own `studionet`
 * chain definition in tests/config.test.ts.
 *
 * NOTE: genlayer-js 2.0.0 ships a stale explorer URL for `studionet`
 * (genlayer-explorer.vercel.app). The owner-supplied explorer is used here for
 * links and for wallet_addEthereumChain.
 */
export const NETWORK = {
  name: "Studionet",
  chainId: 61999,
  rpcUrl: "https://studio.genlayer.com/api",
  explorerUrl: "https://explorer-studio.genlayer.com",
  currency: { name: "GEN", symbol: "GEN", decimals: 18 },
} as const;

export const NETWORK_CHAIN_ID_HEX = `0x${NETWORK.chainId.toString(16)}`;

/** Chains the app must never silently use. */
export const OTHER_CHAINS: Record<number, string> = {
  4221: "Bradbury testnet",
  61997: "Studio Next",
  61127: "Localnet",
};

export const ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;
export const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

/** A well-formed address; mixed-case addresses must pass the EIP-55 checksum. */
export function isValidContractAddress(value: string): boolean {
  return ADDRESS_RE.test(value) && isAddress(value, { strict: true });
}

/**
 * The AgentRecall V1 contract deployed on Studionet (supplied by the project owner; the Studio
 * explorer lists it with a finalized deploy transaction). It is the default, so the app works
 * with no .env file at all. NEXT_PUBLIC_AGENTCALL_CONTRACT_ADDRESS overrides it, for example
 * to point at a redeployment. This is the ONE place the address lives.
 */
export const DEFAULT_CONTRACT_ADDRESS = "0x7CD84d7c5075f55F76C15f80C9d0306C5a4F4225";

export type AddressSource = "default" | "environment" | "invalid-environment";

/** Pure, so it is testable: empty -> default; valid -> override; invalid -> not configured (never a silent fallback). */
export function resolveContractAddress(env: string | undefined): { address: string; source: AddressSource } {
  const v = env?.trim();
  if (!v) return { address: DEFAULT_CONTRACT_ADDRESS, source: "default" };
  if (isValidContractAddress(v)) return { address: v, source: "environment" };
  return { address: "", source: "invalid-environment" };
}

const resolved = resolveContractAddress(process.env.NEXT_PUBLIC_AGENTCALL_CONTRACT_ADDRESS);
export const CONTRACT_ADDRESS: string = resolved.address;
export const CONTRACT_ADDRESS_SOURCE: AddressSource = resolved.source;

export function isContractConfigured(): boolean {
  return isValidContractAddress(CONTRACT_ADDRESS);
}

export function explorerAddressUrl(address: string): string {
  return `${NETWORK.explorerUrl}/address/${address}`;
}
/** The explorer links transactions as /tx/<hash> (checked against the live explorer). */
export function explorerTxUrl(hash: string): string {
  return `${NETWORK.explorerUrl}/tx/${hash}`;
}
