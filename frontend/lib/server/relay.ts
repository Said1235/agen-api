import { studionet } from "genlayer-js/chains";
import { decodeFunctionData, fromRlp, parseEventLogs, parseTransaction, recoverTransactionAddress, type Hex } from "viem";
import { NETWORK } from "../config";
import { WRITE_INTERFACE } from "../contracts/interface";
import { ApiError } from "./http";
import { decodeCalldata } from "./calldata";

const MAX_RAW_BYTES = 128 * 1024;
const CONSENSUS = studionet.consensusMainContract as NonNullable<typeof studionet.consensusMainContract>;

export interface RelayedCall {
  signer: string;
  recipient: string;
  method: string;
  args: string[];
  nonce: number;
  chainId: number;
  evmHash?: string;
}

/**
 * Validates a signed EVM transaction produced by genlayer-js (local account) BEFORE it is
 * forwarded. The relay is NOT a generic RPC proxy: it accepts only a transaction that
 *  - is signed for chain 61999,
 *  - targets the Studionet consensus contract with `addTransaction`,
 *  - names AgentRecall as the recipient and the signer as the sender (identity preserved),
 *  - has userValue 0 (AgentRecall has no payments) and no outgoing messages; the EVM value is only the fee deposit,
 *  - calls one of the 8 AgentRecall write methods with exactly the expected string arguments.
 * Nothing is signed or stored by this server.
 */
export async function validateSignedTransaction(raw: unknown, contract: string): Promise<RelayedCall> {
  if (typeof raw !== "string" || !/^0x[0-9a-fA-F]+$/.test(raw) || raw.length % 2 !== 0) {
    throw new ApiError("VALIDATION_ERROR", "signedTransaction must be a 0x-prefixed hex string.", [{ path: "signedTransaction", message: "Not a hex string." }]);
  }
  if ((raw.length - 2) / 2 > MAX_RAW_BYTES) throw new ApiError("PAYLOAD_TOO_LARGE", `Signed transaction exceeds ${MAX_RAW_BYTES} bytes.`);

  let tx: ReturnType<typeof parseTransaction>;
  let signer: string;
  try {
    tx = parseTransaction(raw as never);
    signer = await recoverTransactionAddress({ serializedTransaction: raw as never });
  } catch {
    throw new ApiError("SIGNATURE_INVALID", "The transaction cannot be decoded or its signature is invalid.");
  }
  if (tx.chainId !== NETWORK.chainId) throw new ApiError("SIGNATURE_INVALID", `The transaction is signed for chain ${String(tx.chainId)}; expected ${NETWORK.chainId}.`);
  if (!tx.to || tx.to.toLowerCase() !== CONSENSUS.address.toLowerCase()) {
    throw new ApiError("FORBIDDEN", "Only transactions to the Studionet consensus contract are relayed.");
  }
  // The EVM `value` is the fee deposit (Studio v0.123 pays fees that way); it is the sender's own money. What must be zero is `userValue` (a payment to the contract), checked below.

  let params: Record<string, unknown>;
  try {
    const dec = decodeFunctionData({ abi: CONSENSUS.abi, data: (tx.data ?? "0x") as Hex });
    if (dec.functionName !== "addTransaction") throw new Error("not addTransaction");
    params = (dec.args as readonly unknown[])[0] as Record<string, unknown>;
  } catch {
    throw new ApiError("FORBIDDEN", "Only addTransaction calls are relayed.");
  }
  const sender = String(params.sender ?? "");
  const recipient = String(params.recipient ?? "");
  if (sender.toLowerCase() !== signer.toLowerCase()) throw new ApiError("FORBIDDEN", "The transaction's sender is not its signer.");
  if (recipient.toLowerCase() !== contract.toLowerCase()) throw new ApiError("FORBIDDEN", "The transaction targets a different contract than AgentRecall.");
  if ((params.userValue as bigint) !== 0n) throw new ApiError("FORBIDDEN", "AgentRecall has no payments: userValue must be 0.");
  if (Array.isArray(params.messageAllocations) && params.messageAllocations.length > 0) throw new ApiError("FORBIDDEN", "Outgoing messages are not relayed.");

  // txCalldata = RLP([ calldata, leaderOnly ]) (verified against genlayer-js 2.0.0). Calldata is a map
  // { "": method name, "args": [...] }. leaderOnly would skip validator consensus, so it must be false.
  let call: ReturnType<typeof decodeCalldata>;
  try {
    const parts = fromRlp(params.txCalldata as Hex, "bytes") as Uint8Array[];
    if (parts.length !== 2) throw new Error("shape");
    const flag = parts[1] as Uint8Array;
    if (flag.length > 1 || (flag.length === 1 && flag[0] !== 0)) {
      throw new ApiError("FORBIDDEN", "leaderOnly transactions skip validator consensus and are not relayed.");
    }
    call = decodeCalldata(parts[0] as Uint8Array);
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError("FORBIDDEN", "The contract call data cannot be decoded.");
  }
  if (!call || typeof call !== "object" || Array.isArray(call) || call instanceof Uint8Array) throw new ApiError("FORBIDDEN", "Unexpected call data shape.");
  const rec = call as Record<string, unknown>;
  if (Object.keys(rec).sort().join("|") !== "|args") throw new ApiError("FORBIDDEN", "Call data must contain exactly the method name and args.");
  const method = rec[""];
  if (typeof method !== "string" || !(method in WRITE_INTERFACE)) throw new ApiError("FORBIDDEN", `Method is not an allowed AgentRecall write${typeof method === "string" ? `: ${method.slice(0, 40)}` : ""}.`);
  const expected = WRITE_INTERFACE[method as keyof typeof WRITE_INTERFACE].length;
  const args = rec.args;
  if (!Array.isArray(args) || args.length !== expected || args.some((a) => typeof a !== "string")) {
    throw new ApiError("FORBIDDEN", `${method} takes exactly ${expected} string arguments.`);
  }
  return { signer, recipient, method, args: args as string[], nonce: tx.nonce ?? 0, chainId: tx.chainId ?? 0 };
}

/** Extracts the GenLayer transaction id (NewTransaction event) from an EVM receipt's logs. */
export function genlayerTxIdFromLogs(logs: unknown, contract: string): string | null {
  try {
    const events = parseEventLogs({ abi: CONSENSUS.abi, eventName: "NewTransaction", logs: logs as never }) as unknown as { args?: { recipient?: string; txId?: string } }[];
    const hit = events.find((e) => String(e.args?.recipient).toLowerCase() === contract.toLowerCase());
    const id = hit?.args?.txId;
    return typeof id === "string" ? id : null;
  } catch {
    return null;
  }
}
