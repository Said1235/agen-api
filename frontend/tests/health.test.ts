import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { compareLimits, verifyDeployment, type HealthClient, type SchemaLike } from "@/lib/health";
import { LIMIT_KEYS, VIEW_INTERFACE, WRITE_INTERFACE } from "@/lib/contracts/interface";
import { DOCUMENTED_LIMITS } from "@/lib/contracts/limits";

const goodSchema = (): SchemaLike => {
  const methods: SchemaLike["methods"] = {};
  for (const [n, p] of Object.entries(WRITE_INTERFACE))
    methods[n] = { readonly: false, params: (p as readonly (readonly [string, string])[]).map((x) => [x[0], "string"]) };
  for (const [n, p] of Object.entries(VIEW_INTERFACE)) methods[n] = { readonly: true, params: [...p].map((x) => [x, "string"]) };
  return { ctor: { params: [] }, methods };
};
const limitsRaw = () => Object.fromEntries(Object.entries(LIMIT_KEYS).map(([k, v]) => [v, DOCUMENTED_LIMITS[k as keyof typeof LIMIT_KEYS]]));
const client = (over: Partial<HealthClient> = {}): HealthClient => ({
  request: async () => "0xf22f",
  getContractSchema: async () => goodSchema(),
  readContract: async () => limitsRaw(),
  ...over,
});
const ADDR = "0x7CD84d7c5075f55F76C15f80C9d0306C5a4F4225";
const status = (cs: { id: string; status: string }[], id: string) => cs.find((c) => c.id === id)?.status;

describe("deployment verification", () => {
  it("passes for a schema equal to the interface", async () => {
    const cs = await verifyDeployment(client(), ADDR);
    expect(cs.every((c) => c.status === "pass")).toBe(true);
  });
  it("fails when the RPC is on another chain", async () => {
    const cs = await verifyDeployment(client({ request: async () => "0x105d" }), ADDR);
    expect(status(cs, "rpc")).toBe("fail");
    expect(cs).toHaveLength(1);
  });
  it("fails clearly when the RPC is unreachable", async () => {
    const cs = await verifyDeployment(client({ request: async () => { throw new Error("getaddrinfo ENOTFOUND"); } }), ADDR);
    expect(status(cs, "rpc")).toBe("fail");
    expect(cs[0]!.detail).toContain("ENOTFOUND");
  });
  it("fails when there is no contract at the address", async () => {
    const cs = await verifyDeployment(client({ getContractSchema: async () => { throw new Error("not found"); } }), ADDR);
    expect(status(cs, "schema")).toBe("fail");
  });
  it("fails when an argument order or a method differs from this app", async () => {
    const s = goodSchema();
    s.methods["submit_delivery"] = { readonly: false, params: [["content", "string"], ["commitment_id", "string"], ["evidence_json", "string"]] };
    delete s.methods["adjudicate"];
    const cs = await verifyDeployment(client({ getContractSchema: async () => s }), ADDR);
    expect(status(cs, "interface")).toBe("fail");
    expect(cs.find((c) => c.id === "interface")!.detail).toMatch(/submit_delivery.*adjudicate|adjudicate.*submit_delivery/);
  });
  it("warns about unknown public methods and payable ones fail", async () => {
    const s = goodSchema();
    s.methods["extra"] = { readonly: true, params: [] };
    expect(status(await verifyDeployment(client({ getContractSchema: async () => s }), ADDR), "extra-methods")).toBe("warn");
    const p = goodSchema();
    p.methods["accept_commitment"] = { readonly: false, payable: true, params: [["commitment_id", "string"]] };
    expect(status(await verifyDeployment(client({ getContractSchema: async () => p }), ADDR), "interface")).toBe("fail");
  });
  it("checks get_limits keys and flags different values", () => {
    expect(compareLimits(limitsRaw()).status).toBe("pass");
    expect(compareLimits({ ...limitsRaw(), max_content_bytes: 100 }).status).toBe("warn");
    const missing = { ...limitsRaw() } as Record<string, unknown>;
    delete missing["max_criteria"];
    expect(compareLimits(missing).status).toBe("fail");
    expect(compareLimits(null).status).toBe("fail");
  });
  it("the schema this test builds equals the real contract's public methods", () => {
    const src = readFileSync(fileURLToPath(new URL("../../contracts/agent_recall.py", import.meta.url)), "utf8");
    const names = [...src.matchAll(/@gl\.public\.(?:write|view)\s*\n\s*def (\w+)\(/g)].map((m) => m[1]!).sort();
    expect(names).toEqual(Object.keys(goodSchema().methods).sort());
  });
});
