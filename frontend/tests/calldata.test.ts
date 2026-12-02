import { describe, expect, it } from "vitest";
import { createAccount, createClient, generatePrivateKey } from "genlayer-js";
import { studionet } from "genlayer-js/chains";
import { decodeFunctionData, fromRlp, parseTransaction } from "viem";
import { decodeCalldata } from "@/lib/server/calldata";
import { encodeCalldata, startChain } from "./helpers/chain";
import { DEFAULT_CONTRACT_ADDRESS } from "@/lib/config";

describe("calldata decoder", () => {
  it("round-trips values through the test encoder", () => {
    const v = { method: "m", args: ["a", "ñ😀", "x".repeat(300)], n: 5n, neg: -3n, t: true, f: false, z: null };
    const back = decodeCalldata(encodeCalldata({ ...v, n: 5, neg: -3 })) as Record<string, unknown>;
    expect(back.method).toBe("m");
    expect(back.args).toEqual(v.args);
    expect(back.n).toBe(5n);
    expect(back.neg).toBe(-3n);
    expect([back.t, back.f, back.z]).toEqual([true, false, null]);
  });
  it("rejects truncated, trailing and oversized input", () => {
    const ok = encodeCalldata({ method: "m", args: ["abc"] });
    expect(() => decodeCalldata(ok.slice(0, ok.length - 1))).toThrow();
    expect(() => decodeCalldata(Uint8Array.from([...ok, 0]))).toThrow(/trailing/);
    expect(() => decodeCalldata(Uint8Array.from([0xff, 0xff, 0xff]))).toThrow();
    expect(() => decodeCalldata(encodeCalldata("x".repeat(10)).slice(0, 3))).toThrow();
  });
  it("decodes calldata produced by the REAL genlayer-js client (signed locally)", async () => {
    const chain = await startChain();
    try {
      const client = createClient({ chain: studionet, endpoint: chain.url, account: createAccount(generatePrivateKey()) });
      const args = ["c".repeat(64), "Línea\r\ndos 😀 \"comillas\"", '[{"id":"E1","kind":"TEXT","content":"x"}]'];
      await Promise.race([
        new Promise((r) => setTimeout(r, 1500)),
        client.writeContract({ address: DEFAULT_CONTRACT_ADDRESS, functionName: "submit_delivery", args, value: 0n, fees: { distribution: {}, feeValue: 1n } as never }),
      ]);
      expect(chain.raws).toHaveLength(1);
      const tx = parseTransaction(chain.raws[0] as never);
      const dec = decodeFunctionData({ abi: studionet.consensusMainContract!.abi, data: tx.data! });
      const params = (dec.args as unknown[])[0] as { txCalldata: `0x${string}` };
      const parts = fromRlp(params.txCalldata, "bytes");
      const call = decodeCalldata(parts[0] as Uint8Array) as unknown as Record<string, unknown>;
      expect(call[""]).toBe("submit_delivery");
      expect(call.args).toEqual(args);
      expect(Array.from(parts[1] as Uint8Array)).toEqual([0]); // leaderOnly = false
    } finally { await chain.close(); }
  });
});
