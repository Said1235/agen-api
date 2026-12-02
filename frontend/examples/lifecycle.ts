/**
 * The whole AgentRecall lifecycle through the AgentCall API, non-custodial.
 *
 * Each participant signs with THEIR OWN key, held only in this process. Keys are never sent to the API.
 *   REQUESTER_PRIVATE_KEY, EXECUTOR_PRIVATE_KEY   0x-prefixed test keys with Studio test GEN
 *   AGENTCALL_API_URL                            default http://localhost:3000
 *
 * Run: npx tsx examples/lifecycle.ts
 */
import { createAccount, createClient } from "genlayer-js";
import { studionet } from "genlayer-js/chains";
import { AgentCallApi, MemoryTxStore, sendPrepared, waitForTransaction, type PrepareRequest, type SigningClient } from "../sdk/agentcall";

const api = new AgentCallApi({ baseUrl: process.env.AGENTCALL_API_URL ?? "http://localhost:3000" });
const requester = createAccount(process.env.REQUESTER_PRIVATE_KEY as `0x${string}`);
const executor = createAccount(process.env.EXECUTOR_PRIVATE_KEY as `0x${string}`);
const store = new MemoryTxStore(); // keeps a retry from sending the same operation twice

const net = (await api.network()) as { rpcUrl: string };
const clientFor = (account: typeof requester) => createClient({ chain: studionet, endpoint: net.rpcUrl, account }) as unknown as SigningClient;

/** prepare -> estimate fees -> sign with the participant's key -> send once -> wait for finality */
async function step(label: string, signer: typeof requester, request: Omit<PrepareRequest, "sender">) {
  const prepared = await api.prepare({ ...request, sender: signer.address });
  const sent = await sendPrepared(clientFor(signer), prepared, store);
  const done = await waitForTransaction(api, sent.hash);
  if (!done.settled) throw new Error(`${label}: still pending. Keep ${sent.hash} and check it later. Do NOT send it again.`);
  if (!done.view?.finalized || !done.view.success) throw new Error(`${label}: ${done.view?.code ?? "failed"}: ${done.view?.interpretation}`);
  console.log(`${label}: finalized (${sent.hash})`);
  return prepared;
}

const nonce = `demo-${Date.now()}`;
const created = await step("create", requester, {
  method: "create_commitment",
  params: {
    nonce, executor: executor.address, description: "Deliver a short risk report",
    criteria: [{ id: "C1", text: "The report lists exactly three risks." }, { id: "C2", text: "The report is shorter than 500 words." }],
    acceptedEvidenceKinds: ["TEXT"],
  },
});
const commitmentId = created.derived.commitmentId as string;

await step("accept", executor, { method: "accept_commitment", params: { commitmentId } });

// The ORIGINAL material is needed again at adjudication: keep these exact values.
const content = "1. Key leak. 2. No rate limits.";
const evidence = [{ id: "E1", kind: "TEXT" as const, content: "Scan output excerpt" }];
await step("deliver", executor, { method: "submit_delivery", params: { commitmentId, content, evidence } });

const statement = "Only two risks are listed.";
await step("challenge", requester, { method: "create_challenge", params: { commitmentId, statement, disputedCriterionIds: ["C1"] } });

// Anyone may relay the adjudication. The sender has no say in the result.
await step("adjudicate", executor, {
  method: "adjudicate",
  params: { commitmentId, content, evidence, challengeStatement: statement, disputedCriterionIds: ["C1"], challengeEvidence: [] },
});

const { commitment } = await api.commitment(commitmentId, { finality: "final" });
const adjudication = await api.adjudication(commitment.adjudicationId as string, "final");
console.log(JSON.stringify(adjudication.adjudication, null, 2)); // a consensus result on the submitted material, not proof of truth
