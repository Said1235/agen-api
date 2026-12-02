import { LIMIT_KEYS, VIEW_INTERFACE, WRITE_INTERFACE } from "./contracts/interface";
import { DOCUMENTED_LIMITS } from "./contracts/limits";
import { toPlain } from "./contracts/normalize";
import { createHash } from "node:crypto";
import { NETWORK, NETWORK_CHAIN_ID_HEX } from "./config";
import { CONTRACT_PROVENANCE } from "./contracts/provenance";

export type CheckStatus = "pass" | "fail" | "warn";
export interface Check {
  id: string;
  label: string;
  status: CheckStatus;
  detail: string;
}

interface SchemaMethod {
  params: [string, unknown][];
  kwparams?: Record<string, unknown>;
  readonly: boolean;
  payable?: boolean;
}
export interface SchemaLike {
  ctor: { params: unknown[]; kwparams?: Record<string, unknown> };
  methods: Record<string, SchemaMethod>;
}

/** The subset of the GenLayerJS client the deployment check needs. */
export interface HealthClient {
  request: (a: { method: string; params?: unknown[] }) => Promise<unknown>;
  getContractSchema: (address: `0x${string}`) => Promise<SchemaLike>;
  readContract: (a: { address: `0x${string}`; functionName: string; args?: string[] }) => Promise<unknown>;
  /** Optional: returns the deployed source text (Studio). */
  getContractCode?: (address: `0x${string}`) => Promise<unknown>;
}

/** Compares a deployed schema with the interface this frontend implements. Pure. */
export function compareSchema(schema: SchemaLike): Check[] {
  const checks: Check[] = [];
  const names = Object.keys(schema.methods);
  const expected: [string, readonly string[], boolean][] = [
    ...Object.entries(WRITE_INTERFACE).map(([n, p]) => [n, (p as readonly (readonly [string, string])[]).map((x) => x[0]), false] as [string, readonly string[], boolean]),
    ...Object.entries(VIEW_INTERFACE).map(([n, p]) => [n, p as readonly string[], true] as [string, readonly string[], boolean]),
  ];
  const problems: string[] = [];
  for (const [name, params, readonly] of expected) {
    const m = schema.methods[name];
    if (!m) { problems.push(`${name}: missing`); continue; }
    if (m.readonly !== readonly) problems.push(`${name}: expected ${readonly ? "view" : "write"}`);
    const got = m.params.map((p) => p[0]);
    if (got.join(",") !== params.join(",")) problems.push(`${name}: parameters are (${got.join(", ")}), expected (${params.join(", ")})`);
    const nonString = m.params.filter((p) => p[1] !== "string").map((p) => p[0]);
    if (nonString.length > 0) problems.push(`${name}: parameter type of ${nonString.join(", ")} is not string`);
    if (m.payable) problems.push(`${name}: is payable (AgentRecall has no payments)`);
  }
  checks.push({
    id: "interface",
    label: "Public methods match this app",
    status: problems.length === 0 ? "pass" : "fail",
    detail: problems.length === 0 ? `${expected.length} methods, names, order and types match.` : problems.join(" | "),
  });
  const known = new Set(expected.map((e) => e[0]));
  const extra = names.filter((n) => !known.has(n));
  checks.push({
    id: "extra-methods",
    label: "No unknown public methods",
    status: extra.length === 0 ? "pass" : "warn",
    detail: extra.length === 0 ? "None." : `The contract exposes methods this app does not use: ${extra.join(", ")}.`,
  });
  checks.push({
    id: "constructor",
    label: "Constructor takes no arguments",
    status: schema.ctor.params.length === 0 ? "pass" : "warn",
    detail: schema.ctor.params.length === 0 ? "No constructor arguments." : `Constructor has ${schema.ctor.params.length} parameter(s).`,
  });
  return checks;
}

const sha = (t: string) => createHash("sha256").update(t, "utf8").digest("hex");

/** Compares the deployed source text with the source this API was built against. */
export function compareContractCode(code: unknown, expected: string = CONTRACT_PROVENANCE.sha256): Check {
  const label = "Deployed code equals the audited source";
  if (typeof code !== "string" || code.length === 0) return { id: "code", label, status: "warn", detail: "The RPC returned no source text, so the contract identity could not be confirmed." };
  const exact = sha(code);
  const normalised = sha(code.replace(/\r\n/g, "\n").replace(/\s+$/, "") + "\n");
  const expectedNorm = expected; // the repository file ends with a single newline
  if (exact === expected) return { id: "code", label, status: "pass", detail: `SHA-256 matches ${CONTRACT_PROVENANCE.sourcePath} at commit ${CONTRACT_PROVENANCE.commit.slice(0, 7)}.` };
  if (normalised === expectedNorm) return { id: "code", label, status: "pass", detail: "Matches after normalising line endings and trailing whitespace." };
  return { id: "code", label, status: "fail", detail: `SHA-256 ${exact} differs from the audited source (${expected}). The contract at this address is not verified to be AgentRecall V1 as audited.` };
}

export function compareLimits(raw: unknown): Check {
  const r = toPlain(raw);
  if (!r || typeof r !== "object") return { id: "limits", label: "get_limits returns the expected limits", status: "fail", detail: "get_limits did not return an object." };
  const rec = r as Record<string, unknown>;
  const missing = Object.values(LIMIT_KEYS).filter((k) => typeof rec[k] !== "number");
  if (missing.length > 0) return { id: "limits", label: "get_limits returns the expected limits", status: "fail", detail: `Missing keys: ${missing.join(", ")}.` };
  const differs = (Object.keys(LIMIT_KEYS) as (keyof typeof LIMIT_KEYS)[])
    .filter((k) => rec[LIMIT_KEYS[k]] !== DOCUMENTED_LIMITS[k])
    .map((k) => `${LIMIT_KEYS[k]}=${String(rec[LIMIT_KEYS[k]])}`);
  return {
    id: "limits",
    label: "get_limits returns the expected limits",
    status: differs.length === 0 ? "pass" : "warn",
    detail: differs.length === 0 ? "All limit keys present; values equal the documented limits." : `Present. Differs from documented values (the live values are used): ${differs.join(", ")}.`,
  };
}

/** Runs every connectivity and interface check; never throws. */
export async function verifyDeployment(client: HealthClient, address: string): Promise<Check[]> {
  const out: Check[] = [];
  const addr = address as `0x${string}`;
  try {
    const hex = await client.request({ method: "eth_chainId" });
    const ok = typeof hex === "string" && parseInt(hex, 16) === NETWORK.chainId;
    out.push({ id: "rpc", label: `RPC reachable and on chain ${NETWORK.chainId}`, status: ok ? "pass" : "fail",
      detail: ok ? `${NETWORK.rpcUrl} answered eth_chainId = ${NETWORK_CHAIN_ID_HEX}.` : `${NETWORK.rpcUrl} answered ${String(hex)}, expected ${NETWORK_CHAIN_ID_HEX}.` });
    // A wrong chain means this is not the network the contract was deployed on: stop here.
    if (!ok) return out;
  } catch (e) {
    out.push({ id: "rpc", label: `RPC reachable and on chain ${NETWORK.chainId}`, status: "fail", detail: `Could not reach ${NETWORK.rpcUrl}: ${e instanceof Error ? e.message : String(e)}` });
    return out;
  }
  try {
    const schema = await client.getContractSchema(addr);
    out.push({ id: "schema", label: "Contract schema is readable at this address", status: "pass", detail: `${Object.keys(schema.methods).length} public methods found.` });
    out.push(...compareSchema(schema));
  } catch (e) {
    out.push({ id: "schema", label: "Contract schema is readable at this address", status: "fail", detail: `No contract schema at ${address}: ${e instanceof Error ? e.message : String(e)}` });
    return out;
  }
  try {
    const raw = await client.readContract({ address: addr, functionName: "get_limits", args: [] });
    out.push(compareLimits(raw));
    if (client.getContractCode) {
      try {
        out.push(compareContractCode(await client.getContractCode(addr)));
      } catch (e) {
        out.push({ id: "code", label: "Deployed code equals the audited source", status: "warn", detail: `Could not fetch the deployed source: ${e instanceof Error ? e.message : String(e)}` });
      }
    }
  } catch (e) {
    out.push({ id: "limits", label: "get_limits returns the expected limits", status: "fail", detail: `get_limits failed: ${e instanceof Error ? e.message : String(e)}` });
  }
  return out;
}
