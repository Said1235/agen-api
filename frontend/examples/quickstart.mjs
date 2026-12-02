// Node 20+. No dependencies. Usage: AGENTCALL_API_URL=https://your-deployment node examples/quickstart.mjs [commitmentId]
const BASE = (process.env.AGENTCALL_API_URL ?? "http://localhost:3000").replace(/\/$/, "");

async function get(path) {
  const res = await fetch(`${BASE}${path}`);
  const body = await res.json();
  if (!body.success) throw new Error(`${body.error.code}: ${body.error.message}`);
  return body.data;
}

const health = await get("/api/v1/health");
console.log("service:", health.status, "| network:", health.network.name, health.network.chainId);

const { limits } = await get("/api/v1/limits");
console.log("delivery text limit:", limits.contentBytes, "bytes (UTF-8, not characters)");

const id = process.argv[2];
if (id) {
  const { commitment, note } = await get(`/api/v1/commitments/${id}?finality=final`);
  console.log(commitment.status, "-", commitment.description);
  if (note) console.log(note);
} else {
  console.log("Pass a commitment id to read it. The contract cannot list commitments, so ids come from you.");
}
