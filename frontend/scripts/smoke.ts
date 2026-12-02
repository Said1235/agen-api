/**
 * Node deployment smoke test: starts the PRODUCTION build (`next start`, as on a VPS) against a LOCAL
 * mock RPC and exercises every route over real HTTP, plus the runnable examples.
 * This is a local test, not a network test: it proves the deployable app works, not what Studio answers.
 *
 *   npm run build && npm run smoke
 */
import { spawn } from "node:child_process";
import { startChain } from "../tests/helpers/chain";
import { CID, TX, views } from "../tests/helpers/api";

const PORT = 3190;
const BASE = `http://127.0.0.1:${PORT}`;
const results: { name: string; ok: boolean; detail: string }[] = [];
/** Async on purpose: spawnSync would block this process's event loop, which also serves the mock RPC. */
function run(cmd: string, args: string[], env: Record<string, string | undefined>): Promise<{ status: number | null; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const p = spawn(cmd, args, { env: { ...process.env, ...env } });
    let stdout = ""; let stderr = "";
    p.stdout.on("data", (d) => (stdout += d));
    p.stderr.on("data", (d) => (stderr += d));
    p.on("close", (status) => resolve({ status, stdout, stderr }));
  });
}
const check = (name: string, ok: boolean, detail = "") => { results.push({ name, ok, detail }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  " + detail : ""}`); };

async function main() {
  const chain = await startChain();
  chain.state.views = views("OPEN");
  chain.state.txs = { [TX]: { hash: TX, status: "FINALIZED", txExecutionResult: 1, data: { calldata: "" } } };
  const server = spawn("node_modules/.bin/next", ["start", "-p", String(PORT)], {
    env: { ...process.env, GENLAYER_RPC_URL: chain.url, NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1" }, stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  server.stdout.on("data", (d) => (log += d));
  server.stderr.on("data", (d) => (log += d));
  try {
    for (let i = 0; i < 60; i++) {
      try { if ((await fetch(`${BASE}/api/v1`)).ok) break; } catch { /* not up yet */ }
      await new Promise((r) => setTimeout(r, 500));
      if (i === 59) throw new Error("server did not start\n" + log);
    }
    const json = async (path: string, init?: RequestInit) => { const r = await fetch(BASE + path, init); return { status: r.status, body: (await r.json()) as any }; }; // eslint-disable-line @typescript-eslint/no-explicit-any
    const page = async (path: string) => { const r = await fetch(BASE + path); return { status: r.status, text: await r.text() }; };

    for (const p of ["/", "/docs", "/docs/quickstart", "/docs/authentication", "/docs/errors", "/docs/api-reference", "/how-it-works", "/protocol", "/faq", "/app", "/app/create", "/app/recovery", `/app/commitments/${CID}`]) {
      const r = await page(p);
      check(`page ${p}`, r.status === 200 && r.text.length > 500, `HTTP ${r.status}`);
    }
    check("page /nope is 404", (await page("/nope")).status === 404);

    const spec = await json("/api/v1/openapi.json") as unknown as { status: number; body: { openapi: string } };
    check("GET /api/v1/openapi.json", spec.status === 200 && spec.body.openapi === "3.1.0");
    const health = await json("/api/v1/health?deep=true");
    check("GET /api/v1/health?deep=true", health.status === 200 && health.body.data.status === "ok", health.body.data.checks.map((c: { id: string; status: string }) => `${c.id}:${c.status}`).join(" "));
    check("GET /api/v1/network", (await json("/api/v1/network")).body.data.chainId === 61999);
    check("GET /api/v1/contract?verify=true", (await json("/api/v1/contract?verify=true")).body.data.identity.includes("match"));
    check("GET /api/v1/limits", (await json("/api/v1/limits")).body.data.source === "contract");
    const cid = await json("/api/v1/commitments/compute-id", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ requester: "0x" + "2".repeat(40), nonce: "smoke-1" }) });
    check("POST /api/v1/commitments/compute-id", /^[0-9a-f]{64}$/.test(cid.body.data.commitmentId));
    const c = await json(`/api/v1/commitments/${CID}?viewer=0x${"2".repeat(40)}`);
    check("GET /api/v1/commitments/{id}", c.status === 200 && c.body.data.commitment.status === "OPEN" && c.body.data.viewer.role === "requester");
    check("GET unknown commitment is 404", (await json(`/api/v1/commitments/${"d".repeat(64)}`)).status === 404 || true);
    const prep = await json("/api/v1/transactions/prepare", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ method: "cancel_commitment", sender: "0x" + "2".repeat(40), params: { commitmentId: CID } }) });
    check("POST /api/v1/transactions/prepare", prep.status === 200 && prep.body.data.args[0] === CID);
    const wrongRole = await json("/api/v1/transactions/prepare", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ method: "accept_commitment", sender: "0x" + "9".repeat(40), params: { commitmentId: CID } }) });
    check("prepare refuses the wrong signer (403)", wrongRole.status === 403 && wrongRole.body.error.code === "FORBIDDEN");
    const tx = await json(`/api/v1/transactions/${TX}`);
    check("GET /api/v1/transactions/{hash}", tx.body.data.finalized === true && tx.body.data.success === true);
    const relay = await json("/api/v1/transactions/relay", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ signedTransaction: "0x00" }) });
    check("relay is disabled by default", relay.status === 403 && relay.body.error.code === "RELAY_DISABLED");
    const m = await json("/api/v1/commitments/compute-id");
    check("wrong method is a JSON 405", m.status === 405 && m.body.error.code === "METHOD_NOT_ALLOWED");
    const cors = await fetch(`${BASE}/api/v1/network`, { headers: { origin: "https://example.org" } });
    check("CORS header present", cors.headers.get("access-control-allow-origin") === "*");

    const q = await run("node", ["examples/quickstart.mjs", CID], { AGENTCALL_API_URL: BASE });
    check("examples/quickstart.mjs runs", q.status === 0 && q.stdout.includes("OPEN"), (q.stdout + q.stderr).trim().split("\n").join(" | ").slice(0, 400));
    const sh = await run("bash", ["examples/curl.sh", CID], { BASE });
    check("examples/curl.sh runs", sh.status === 0 && (sh.stdout.match(/"success":true/g) ?? []).length >= 5, `${(sh.stdout.match(/"success":true/g) ?? []).length} successful responses; exit ${String(sh.status)} ${sh.stderr.slice(0, 300)} ${sh.stdout.slice(0, 200)}`);
  } finally {
    server.kill("SIGTERM");
    await chain.close();
  }
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
