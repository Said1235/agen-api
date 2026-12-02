import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { encodeEventTopics, fromRlp, pad, type Hex } from "viem";
import { studionet } from "genlayer-js/chains";
import { decodeCalldata, type CalldataValue } from "@/lib/server/calldata";
import { VIEW_INTERFACE, WRITE_INTERFACE } from "@/lib/contracts/interface";

/**
 * A local JSON-RPC server speaking the wire format genlayer-js 2.0.0 uses. LOCAL TEST DOUBLE:
 * it proves our code against the real SDK client, not against the real Studio network.
 */
export const CONTRACT_SOURCE = readFileSync(fileURLToPath(new URL("../../../contracts/agent_recall.py", import.meta.url)), "utf8");

function uleb(n: bigint): number[] {
  const out: number[] = [];
  do {
    let b = Number(n & 0x7fn);
    n >>= 7n;
    if (n > 0n) b |= 0x80;
    out.push(b);
  } while (n > 0n);
  return out;
}

export function encodeCalldata(v: unknown): Uint8Array {
  const out: number[] = [];
  const put = (x: unknown): void => {
    if (x === null || x === undefined) out.push(...uleb(0n));
    else if (x === true) out.push(...uleb(16n));
    else if (x === false) out.push(...uleb(8n));
    else if (typeof x === "number" || typeof x === "bigint") {
      const n = BigInt(x);
      out.push(...(n >= 0n ? uleb((n << 3n) | 1n) : uleb(((-n - 1n) << 3n) | 2n)));
    } else if (typeof x === "string") {
      const b = new TextEncoder().encode(x);
      out.push(...uleb((BigInt(b.length) << 3n) | 4n), ...b);
    } else if (Array.isArray(x)) {
      out.push(...uleb((BigInt(x.length) << 3n) | 5n));
      x.forEach(put);
    } else if (typeof x === "object") {
      const keys = Object.keys(x as object).sort();
      out.push(...uleb((BigInt(keys.length) << 3n) | 6n));
      for (const k of keys) {
        const kb = new TextEncoder().encode(k);
        out.push(...uleb(BigInt(kb.length)), ...kb);
        put((x as Record<string, unknown>)[k]);
      }
    } else throw new Error("cannot encode " + typeof x);
  };
  put(v);
  return Uint8Array.from(out);
}

export const GL_TX_ID = "0x" + "77".repeat(32);

export function autoReceipt(evmHash: string) {
  const cm = studionet.consensusMainContract!;
  const topics = encodeEventTopics({ abi: cm.abi, eventName: "NewTransaction", args: { txId: GL_TX_ID as `0x${string}`, recipient: "0x7CD84d7c5075f55F76C15f80C9d0306C5a4F4225", activator: "0x" + "11".repeat(20) } as never });
  return {
    status: "0x1", transactionHash: evmHash, blockHash: pad("0x01", { size: 32 }), blockNumber: "0x1", transactionIndex: "0x0", from: "0x" + "11".repeat(20), to: cm.address,
    cumulativeGasUsed: "0x5208", gasUsed: "0x5208", effectiveGasPrice: "0x3b9aca00", contractAddress: null, logsBloom: "0x" + "00".repeat(256), type: "0x0",
    logs: [{ address: cm.address, topics, data: "0x", blockNumber: "0x1", blockHash: pad("0x01", { size: 32 }), transactionHash: evmHash, transactionIndex: "0x0", logIndex: "0x0", removed: false }],
  };
}

export interface MockState {
  chainId: string;
  views: Record<string, (args: string[]) => unknown>;
  txs: Record<string, unknown>;
  receipts: Record<string, unknown>;
  code: string | null;
  schema: "interface" | "broken" | "missing";
  sendRaw: "ok" | "nonce" | "funds";
  down: boolean;
  /** After a raw tx, serve an EVM receipt with the NewTransaction log, as the consensus contract would. */
  autoReceipt: boolean;
}
export interface Seen { method: string; params: unknown[] }
export interface MockChain { url: string; seen: Seen[]; raws: string[]; state: MockState; close: () => Promise<void> }

export function interfaceSchema(broken = false) {
  const methods: Record<string, unknown> = {};
  for (const [n, p] of Object.entries(WRITE_INTERFACE)) methods[n] = { readonly: false, payable: false, params: (p as readonly (readonly [string, string])[]).map((x) => [x[0], "string"]), kwparams: {}, ret: "any" };
  for (const [n, p] of Object.entries(VIEW_INTERFACE)) methods[n] = { readonly: true, payable: false, params: [...p].map((x) => [x, "string"]), kwparams: {}, ret: "any" };
  if (broken) methods["accept_commitment"] = { readonly: false, payable: false, params: [["wrong_name", "string"]], kwparams: {}, ret: "any" };
  return { ctor: { params: [], kwparams: {} }, methods };
}

export async function startChain(partial: Partial<MockState> = {}): Promise<MockChain> {
  const state: MockState = { chainId: "0xf22f", views: {}, txs: {}, receipts: {}, code: CONTRACT_SOURCE, schema: "interface", sendRaw: "ok", down: false, autoReceipt: true, ...partial };
  const seen: Seen[] = [];
  const raws: string[] = [];
  const server: Server = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      if (state.down) { req.socket.destroy(); return; }
      const calls = JSON.parse(body) as { id: number; method: string; params: unknown[] } | { id: number; method: string; params: unknown[] }[];
      const handle = (r: { id: number; method: string; params: unknown[] }) => {
        seen.push({ method: r.method, params: r.params ?? [] });
        let result: unknown = null;
        let error: { code: number; message: string } | undefined;
        switch (r.method) {
          case "eth_chainId": result = state.chainId; break;
          case "eth_getTransactionCount": result = "0x5"; break;
          case "eth_gasPrice": result = "0x3b9aca00"; break;
          case "eth_estimateGas": result = "0x30d40"; break;
          case "eth_blockNumber": result = "0x2"; break;
          case "gen_getContractSchema":
            if (state.schema === "missing") error = { code: -32000, message: "contract not found" };
            else result = interfaceSchema(state.schema === "broken");
            break;
          case "gen_getContractCode":
            if (state.code === null) error = { code: -32000, message: "no code" };
            else result = Buffer.from(state.code, "utf8").toString("base64");
            break;
          case "gen_call": {
            const p = (r.params[0] ?? {}) as { data: Hex };
            const parts = fromRlp(p.data, "bytes") as Uint8Array[];
            const call = decodeCalldata(parts[0] as Uint8Array) as unknown as Record<string, unknown>;
            const method = String(call[""]);
            const fn = state.views[method];
            if (!fn) { result = { status: { code: 1, message: `mock: no view ${method}` }, data: "" }; break; }
            try {
              result = { status: { code: 0, message: "" }, data: "0x" + Buffer.from(encodeCalldata(fn(call.args as string[]))).toString("hex") };
            } catch (e) {
              result = { status: { code: 1, message: e instanceof Error ? e.message : String(e) }, data: "" };
            }
            break;
          }
          case "eth_getTransactionByHash": result = state.txs[String(r.params[0])] ?? null; break;
          case "eth_getTransactionReceipt": result = state.receipts[String(r.params[0])] ?? null; break;
          case "eth_sendRawTransaction":
            raws.push(String(r.params[0]));
            if (state.autoReceipt) state.receipts["0x" + "ab".repeat(32)] = autoReceipt("0x" + "ab".repeat(32));
            if (state.sendRaw === "nonce") error = { code: -32000, message: "nonce too low" };
            else if (state.sendRaw === "funds") error = { code: -32000, message: "insufficient funds for gas * price + value" };
            else result = "0x" + "ab".repeat(32);
            break;
          default: error = { code: -32601, message: `mock: ${r.method} not implemented` };
        }
        return { jsonrpc: "2.0", id: r.id, ...(error ? { error } : { result }) };
      };
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify(Array.isArray(calls) ? calls.map(handle) : handle(calls)));
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, seen, raws, state,
    close: () => new Promise<void>((r) => { server.closeAllConnections?.(); server.close(() => r()); }),
  };
}

export type { CalldataValue };
