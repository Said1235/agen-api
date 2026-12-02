import { createClient } from "genlayer-js";
import { studionet } from "genlayer-js/chains";
import type { GenLayerClient, GenLayerChain } from "genlayer-js/types";
import { NETWORK } from "../config";

export type Client = GenLayerClient<GenLayerChain>;
type ClientConfig = NonNullable<Parameters<typeof createClient>[0]>;
export type Eip1193Provider = NonNullable<ClientConfig["provider"]>;

/**
 * Both clients use the SDK's official `studionet` chain definition.
 *
 * We deliberately do NOT call `client.connect()`: in genlayer-js 2.0.0 it also
 * installs the GenLayer MetaMask Snap and adds the chain with the SDK's stale
 * explorer URL. Network switching is done in lib/genlayer/wallet.tsx instead.
 *
 * NOTE: the SDK's own chain guard is skipped for Studio chains
 * (`assertChainMatch` returns early when `chain.isStudio`), so the app must
 * verify the wallet chain itself before every write.
 */
/** `endpoint` is overridable only so tests can point the real SDK client at a local RPC. */
export function createReadClient(endpoint: string = NETWORK.rpcUrl): Client {
  return createClient({ chain: studionet, endpoint });
}

export function createWriteClient(address: string, provider: Eip1193Provider): Client {
  return createClient({
    chain: studionet,
    endpoint: NETWORK.rpcUrl,
    account: address as `0x${string}`,
    provider,
  });
}
