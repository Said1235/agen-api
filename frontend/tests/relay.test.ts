import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DEFAULT_CONTRACT_ADDRESS } from "@/lib/config";
import { WRITE_INTERFACE } from "@/lib/contracts/interface";
import { ApiError } from "@/lib/server/http";
import { validateSignedTransaction } from "@/lib/server/relay";
import { startChain, type MockChain } from "./helpers/chain";
import { craft, signWrite } from "./helpers/sign";

let chain: MockChain;
beforeAll(async () => { chain = await startChain(); });
afterAll(async () => { await chain.close(); });

const code = async (p: Promise<unknown>): Promise<string> => { try { await p; return "OK"; } catch (e) { return e instanceof ApiError ? e.code : `other:${String(e)}`; } };
const C = DEFAULT_CONTRACT_ADDRESS;

describe("relay validation: transactions produced by the REAL genlayer-js client pass", () => {
  const cases: [string, string[]][] = [
    ["create_commitment", ["ac-1", "0x" + "2".repeat(40), "Deliver", '[{"id":"C1","text":"t"}]', '["TEXT"]']],
    ["accept_commitment", ["a".repeat(64)]], ["reject_commitment", ["a".repeat(64)]], ["cancel_commitment", ["a".repeat(64)]],
    ["submit_delivery", ["a".repeat(64), "Línea 😀\r\n", '[{"id":"E1","kind":"TEXT","content":"x"}]']],
    ["create_challenge", ["a".repeat(64), "s", '["C1"]', "[]"]], ["close_uncontested", ["a".repeat(64)]],
    ["adjudicate", ["a".repeat(64), "c", "[]", "s", '["C1"]', "[]"]],
  ];
  for (const [fn, args] of cases) {
    it(`${fn}: sender is the signer, method and args are extracted exactly`, async () => {
      expect(args.length).toBe(WRITE_INTERFACE[fn as keyof typeof WRITE_INTERFACE].length);
      const { raw, signer } = await signWrite(chain, { functionName: fn, args });
      const r = await validateSignedTransaction(raw, C);
      expect(r.method).toBe(fn);
      expect(r.args).toEqual(args);
      expect(r.signer.toLowerCase()).toBe(signer.toLowerCase());
      expect(r.recipient.toLowerCase()).toBe(C.toLowerCase());
      expect(r.chainId).toBe(61999);
    });
  }
});

describe("relay validation: everything else is refused", () => {
  it("accepts a hand-built transaction in the same format (control)", async () => {
    const { raw } = await craft({});
    expect(await code(validateSignedTransaction(raw, C))).toBe("OK");
  });
  it("rejects malformed input", async () => {
    for (const bad of [undefined, 5, "", "0x", "0xzz", "abc", "0x123", "0x" + "00".repeat(10)]) {
      expect(["VALIDATION_ERROR", "SIGNATURE_INVALID"]).toContain(await code(validateSignedTransaction(bad, C)));
    }
    expect(await code(validateSignedTransaction("0x" + "00".repeat(200_000), C))).toBe("PAYLOAD_TOO_LARGE");
  });
  it("rejects another chain id", async () => {
    const { raw } = await craft({ chainId: 4221 });
    expect(await code(validateSignedTransaction(raw, C))).toBe("SIGNATURE_INVALID");
  });
  it("rejects a plain transfer and any other destination (not an open proxy)", async () => {
    expect(await code(validateSignedTransaction((await craft({ to: "0x" + "9".repeat(40), rawData: "0x" })).raw, C))).toBe("FORBIDDEN");
    expect(await code(validateSignedTransaction((await craft({ to: "0x" + "9".repeat(40) })).raw, C))).toBe("FORBIDDEN");
  });
  it("accepts the fee deposit as EVM value, and rejects non-addTransaction calls", async () => {
    expect(await code(validateSignedTransaction((await craft({ value: 1_000_000_000_000_000n })).raw, C))).toBe("OK");
    expect(await code(validateSignedTransaction((await craft({ rawData: "0xdeadbeef" })).raw, C))).toBe("FORBIDDEN");
  });
  it("rejects a sender that is not the signer (identity cannot be spoofed)", async () => {
    expect(await code(validateSignedTransaction((await craft({ sender: "0x" + "1".repeat(40) })).raw, C))).toBe("FORBIDDEN");
  });
  it("rejects another recipient contract, payments and leader-only execution", async () => {
    expect(await code(validateSignedTransaction((await craft({ recipient: "0x" + "8".repeat(40) })).raw, C))).toBe("FORBIDDEN");
    expect(await code(validateSignedTransaction((await craft({ userValue: 1n })).raw, C))).toBe("FORBIDDEN");
    expect(await code(validateSignedTransaction((await craft({ leaderOnly: true })).raw, C))).toBe("FORBIDDEN");
  });
  it("rejects methods outside the 8 writes and wrong argument shapes", async () => {
    expect(await code(validateSignedTransaction((await craft({ method: "get_commitment" })).raw, C))).toBe("FORBIDDEN");
    expect(await code(validateSignedTransaction((await craft({ method: "selfdestruct" })).raw, C))).toBe("FORBIDDEN");
    expect(await code(validateSignedTransaction((await craft({ method: "accept_commitment", args: ["a", "b"] })).raw, C))).toBe("FORBIDDEN");
    expect(await code(validateSignedTransaction((await craft({ method: "accept_commitment", args: [] })).raw, C))).toBe("FORBIDDEN");
  });
  it("rejects a transaction whose signature was tampered with", async () => {
    const { raw } = await craft({});
    const tampered = raw.slice(0, raw.length - 4) + (raw.endsWith("0000") ? "1111" : "0000");
    const c = await code(validateSignedTransaction(tampered, C));
    expect(["SIGNATURE_INVALID", "FORBIDDEN"]).toContain(c); // a changed signature recovers a different signer
  });
});
