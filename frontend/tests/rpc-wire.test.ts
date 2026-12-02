import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { createReadClient } from "@/lib/genlayer/client";
import { verifyDeployment, type HealthClient } from "@/lib/health";
import { VIEW_INTERFACE, WRITE_INTERFACE } from "@/lib/contracts/interface";
import { DEFAULT_CONTRACT_ADDRESS } from "@/lib/config";

/**
 * A local JSON-RPC server that answers in the wire format the REAL genlayer-js 2.0.0 client uses.
 * It proves the path  app -> SDK client -> HTTP -> JSON-RPC  (endpoint, method names, params,
 * response parsing) without needing studio.genlayer.com. It does NOT prove what the real network answers.
 */
interface Seen { method: string; params: unknown[] }
let server: Server | null = null;

function schema() {
  const methods: Record<string, unknown> = {};
  for (const [n, p] of Object.entries(WRITE_INTERFACE)) methods[n] = { readonly: false, payable: false, params: (p as readonly (readonly [string, string])[]).map((x) => [x[0], "string"]), kwparams: {}, ret: "any" };
  for (const [n, p] of Object.entries(VIEW_INTERFACE)) methods[n] = { readonly: true, payable: false, params: [...p].map((x) => [x, "string"]), kwparams: {}, ret: "any" };
  return { ctor: { params: [], kwparams: {} }, methods };
}

async function start(chainId: string, seen: Seen[]): Promise<string> {
  server = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const rpc = JSON.parse(body) as { id: number; method: string; params: unknown[] };
      seen.push({ method: rpc.method, params: rpc.params ?? [] });
      let result: unknown;
      let error: unknown;
      if (rpc.method === "eth_chainId") result = chainId;
      else if (rpc.method === "gen_getContractSchema") result = schema();
      else error = { code: -32601, message: `mock: ${rpc.method} not implemented` };
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ jsonrpc: "2.0", id: rpc.id, ...(error ? { error } : { result }) }));
    });
  });
  await new Promise<void>((r) => server!.listen(0, "127.0.0.1", r));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}
afterEach(async () => { if (server) await new Promise((r) => server!.close(r)); server = null; });
const by = (cs: { id: string; status: string }[], id: string) => cs.find((c) => c.id === id)?.status;

describe("the real SDK client talks to the RPC correctly", () => {
  it("reads the chain id, fetches the schema of the configured address and compares the interface", async () => {
    const seen: Seen[] = [];
    const url = await start("0xf22f", seen);
    const cs = await verifyDeployment(createReadClient(url) as unknown as HealthClient, DEFAULT_CONTRACT_ADDRESS);
    expect(by(cs, "rpc")).toBe("pass");
    expect(by(cs, "schema")).toBe("pass");
    expect(by(cs, "interface")).toBe("pass");
    expect(by(cs, "extra-methods")).toBe("pass");
    expect(by(cs, "constructor")).toBe("pass");
    expect(seen.map((s) => s.method)).toContain("eth_chainId");
    const sch = seen.find((s) => s.method === "gen_getContractSchema");
    expect(sch?.params).toEqual([DEFAULT_CONTRACT_ADDRESS]);
  });
  it("sends the get_limits read to the configured contract as a gen_call read", async () => {
    const seen: Seen[] = [];
    const url = await start("0xf22f", seen);
    const cs = await verifyDeployment(createReadClient(url) as unknown as HealthClient, DEFAULT_CONTRACT_ADDRESS);
    const call = seen.find((s) => s.method === "gen_call");
    expect(call).toBeTruthy();
    const p = call!.params[0] as { type: string; to: string; transaction_hash_variant: string };
    expect(p.type).toBe("read");
    expect(p.to).toBe(DEFAULT_CONTRACT_ADDRESS);
    // The mock deliberately has no gen_call: the check must FAIL loudly, not pass silently.
    expect(by(cs, "limits")).toBe("fail");
  });
  it("stops and fails when the endpoint is on another chain", async () => {
    const seen: Seen[] = [];
    const url = await start("0x105d", seen);
    const cs = await verifyDeployment(createReadClient(url) as unknown as HealthClient, DEFAULT_CONTRACT_ADDRESS);
    expect(by(cs, "rpc")).toBe("fail");
    expect(cs).toHaveLength(1);
    expect(seen.map((s) => s.method)).not.toContain("gen_getContractSchema");
  });
  it("reports an unreachable RPC as a failure", async () => {
    const cs = await verifyDeployment(createReadClient("http://127.0.0.1:1") as unknown as HealthClient, DEFAULT_CONTRACT_ADDRESS);
    expect(by(cs, "rpc")).toBe("fail");
  });
});
