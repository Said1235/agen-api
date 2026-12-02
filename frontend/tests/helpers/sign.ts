import { createAccount, createClient, generatePrivateKey } from "genlayer-js";
import { studionet } from "genlayer-js/chains";
import { bytesToHex, encodeFunctionData, toRlp, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { DEFAULT_CONTRACT_ADDRESS } from "@/lib/config";
import { encodeCalldata, type MockChain } from "./chain";

const CM = studionet.consensusMainContract!;

/** Signs a write with the REAL genlayer-js client (local account) and captures the raw transaction it sends. */
export async function signWrite(chain: MockChain, o: { functionName: string; args: string[]; address?: string; pk?: Hex }) {
  const pk = o.pk ?? generatePrivateKey();
  const account = createAccount(pk);
  const client = createClient({ chain: studionet, endpoint: chain.url, account });
  const before = chain.raws.length;
  await Promise.race([
    new Promise((r) => setTimeout(r, 1200)),
    client.writeContract({ address: (o.address ?? DEFAULT_CONTRACT_ADDRESS) as `0x${string}`, functionName: o.functionName, args: o.args, value: 0n, fees: { distribution: {}, feeValue: 1n } as never }).catch(() => undefined),
  ]);
  const raw = chain.raws[before];
  if (!raw) throw new Error("the SDK did not send a raw transaction");
  return { raw, signer: account.address, pk };
}

/** Builds and signs an arbitrary transaction with viem, for negative tests. */
export async function craft(o: {
  pk?: Hex; sender?: string; recipient?: string; method?: string; args?: string[]; leaderOnly?: boolean; userValue?: bigint;
  value?: bigint; chainId?: number; to?: string; rawData?: Hex; messageAllocations?: unknown[];
}) {
  const pk = o.pk ?? generatePrivateKey();
  const acct = privateKeyToAccount(pk);
  const calldata = bytesToHex(encodeCalldata({ "": o.method ?? "accept_commitment", args: o.args ?? ["c".repeat(64)] }));
  const txCalldata = toRlp([calldata, o.leaderOnly ? "0x01" : "0x00"]) as Hex;
  const data = o.rawData ?? encodeFunctionData({
    abi: CM.abi,
    functionName: "addTransaction",
    args: [{
      sender: (o.sender ?? acct.address) as `0x${string}`, recipient: (o.recipient ?? DEFAULT_CONTRACT_ADDRESS) as `0x${string}`,
      numOfInitialValidators: 5, maxRotations: 3, validUntil: 1796001434n, saltNonce: 0n, userValue: o.userValue ?? 0n,
      feesDistribution: { leaderTimeunitsAllocation: 0n, validatorTimeunitsAllocation: 0n, appealRounds: 0n, executionBudgetPerRound: 0n, executionConsumed: 0n, totalMessageFees: 0n, rotations: [0n], maxPriceGenPerTimeUnit: 0n, storageFeeMaxGasPrice: 0n, receiptFeeMaxGasPrice: 0n },
      txCalldata, messageAllocations: (o.messageAllocations ?? []) as never,
    }] as never,
  });
  const raw = await acct.signTransaction({ type: "legacy", chainId: o.chainId ?? 61999, to: (o.to ?? CM.address) as `0x${string}`, data, nonce: 0, gas: 500000n, gasPrice: 1000000000n, value: o.value ?? 0n });
  return { raw, signer: acct.address, pk };
}
