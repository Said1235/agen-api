import type { ReactNode } from "react";
import Link from "next/link";
import { ArchitectureDiagram } from "@/components/ArchitectureDiagram";
import { Code } from "@/components/docs/Code";
import { Callout, Endpoint, H2, H3, Ic, P, Table, Ul } from "@/components/docs/Prose";
import { DEFAULT_CONTRACT_ADDRESS, NETWORK, OTHER_CHAINS } from "@/lib/config";
import { DOCUMENTED_LIMITS as L } from "@/lib/contracts/limits";
import { CONTRACT_PROVENANCE } from "@/lib/contracts/provenance";
import { ERROR_STATUS, type ApiErrorCode } from "@/lib/server/http";
import { METHOD_RULES } from "@/lib/server/prepare";
import { example } from "./examples";
import { USE_CASES } from "./usecases";

export interface DocPage { slug: string; title: string; group: string; summary: string; body: () => ReactNode }

const ERROR_TEXT: Record<ApiErrorCode, string> = {
  VALIDATION_ERROR: "Input is invalid. `error.details` lists each field path and message.",
  INVALID_JSON: "The body is empty or not valid JSON.",
  PAYLOAD_TOO_LARGE: "The body exceeds the size limit (256 KB by default).",
  NOT_FOUND: "No such record or transaction (yet). After sending, a 404 only means “not indexed yet”.",
  METHOD_NOT_ALLOWED: "The path exists but not for this HTTP method.",
  FORBIDDEN: "The sender’s role does not allow this write, or the relay refused the transaction.",
  INVALID_STATE: "The commitment’s status does not allow this write, or the id already exists.",
  HASH_MISMATCH: "Original material differs from what was committed. Adjudication would fail.",
  UNPROCESSABLE: "The request is well formed but cannot be processed.",
  SIGNATURE_INVALID: "A relayed transaction cannot be decoded, has a bad signature or the wrong chain id.",
  INSUFFICIENT_FUNDS: "The sender cannot pay the transaction fee deposit.",
  FEES_MISSING: "Fee data was missing or zero (Studio v0.123 requires fees on every write).",
  RPC_UNAVAILABLE: "The GenLayer RPC is not reachable. Retry later.",
  UPSTREAM_ERROR: "The RPC or contract answered something unexpected.",
  TRANSACTION_PENDING: "Informational code on a transaction view: not final yet.",
  CONSENSUS_UNDETERMINED: "Informational code on a transaction view: validators did not decide. Nothing was saved.",
  EXECUTION_FAILED: "Informational code on a transaction view: the contract call failed. Nothing changed.",
  CONFIGURATION_ERROR: "The server’s contract address is not valid.",
  RELAY_DISABLED: "The relay is disabled on this deployment.",
  INTERNAL_ERROR: "Unexpected server error. Quote `meta.requestId` when reporting it.",
};

const STATUS_ROWS: [string, string][] = [
  ["OPEN", "Created, waiting for the executor. The executor can accept or decline; the requester can withdraw."],
  ["ACCEPTED", "The executor accepted the criteria as written. May stay here forever."],
  ["REJECTED", "Declined by the executor while open. Not a breach. Terminal."],
  ["CANCELLED", "Withdrawn by the requester while open. Terminal."],
  ["SUBMITTED", "One delivery is committed. Nothing has been verified. Waiting for the requester."],
  ["CHALLENGED", "The requester opened the dispute. Anyone may relay adjudication. There is no way to withdraw a challenge."],
  ["UNCONTESTED", "The requester explicitly closed without adjudication. Not a verified or fulfilled result. Terminal."],
  ["ADJUDICATED", "A consensus result is recorded. Terminal."],
];

export const DOC_PAGES: DocPage[] = [
  {
    slug: "introduction", title: "Introduction", group: "Start", summary: "What the AgentCall API is, and what it is not.",
    body: () => (<>
      <P>AgentCall is an HTTP API around <b>AgentRecall V1</b>, an Intelligent Contract on GenLayer Studionet. Two participants, a requester and an executor, record a commitment with explicit criteria. The executor submits one delivery with evidence. If the requester challenges it, GenLayer validators evaluate every criterion and the result is stored as an immutable record.</P>
      <ArchitectureDiagram />
      <H2>What the API does</H2>
      <Ul>
        <li><b>Read</b> commitments, submissions, challenges and adjudications by exact id.</li>
        <li><b>Prepare</b> a write: validate the material against the live contract limits and, optionally, the caller’s role and the commitment’s status. You get the exact arguments to sign.</li>
        <li><b>Track</b> a transaction until it is finalized, and tell success from failure correctly.</li>
        <li><b>Verify</b> the deployment: RPC chain id, deployed schema, limits and deployed source against the audited one.</li>
      </Ul>
      <Callout title="Non-custodial: the API never signs">
        The contract identifies participants by the transaction sender. A shared signer would make every participant look like one account, so the API holds no keys and sends nothing on your behalf. You sign with your own wallet or account. See <Link className="text-signal underline" href="/docs/authentication">the signing model</Link>.
      </Callout>
      <H2>What it is not</H2>
      <Ul>
        <li>Not a payments, escrow, token, staking or reputation system. The only consequence is the record.</li>
        <li>Not a source of truth. A recorded result is validator consensus on the submitted material. External links are never fetched, artifacts are never executed, authorship is not verified.</li>
        <li>Not a listing service. The contract has no listing and emits no events, so every read needs a known id.</li>
      </Ul>
      <P>Next: the <Link className="text-signal underline" href="/docs/quickstart">quickstart</Link>.</P>
    </>),
  },
  {
    slug: "quickstart", title: "Quickstart", group: "Start", summary: "Read, prepare and track in five minutes.",
    body: () => (<>
      <P>Set <Ic>BASE</Ic> to your deployment (or <Ic>http://localhost:3000</Ic> when running it yourself).</P>
      <H3>1. Check the service and the deployment</H3>
      <Code lang="bash" code={`curl -sS "$BASE/api/v1/health?deep=true"`} />
      <P><Ic>deep=true</Ic> calls the RPC, compares the deployed schema with this API’s interface, reads <Ic>get_limits</Ic> and compares the deployed source with the audited one. It returns 503 if a check fails.</P>
      <H3>2. Read with Node, no dependencies</H3>
      <Code lang="javascript" title="examples/quickstart.mjs" code={example("quickstart.mjs")} />
      <H3>3. Prepare a write</H3>
      <P><Ic>prepare</Ic> sends nothing. It validates and returns the exact arguments. Structured values are already JSON-encoded, exactly once.</P>
      <Code lang="bash" title="examples/curl.sh" code={example("curl.sh")} />
      <H3>4. Sign and send with your own account</H3>
      <P>Use <Ic>sendPrepared</Ic> from the <Link className="text-signal underline" href="/docs/examples">SDK helper</Link>, or call <Ic>writeContract</Ic> from <Ic>genlayer-js</Ic> with <Ic>args</Ic> in order. Then track the returned hash with <Ic>GET /api/v1/transactions/&#123;hash&#125;</Ic>.</P>
    </>),
  },
  {
    slug: "installation", title: "Installation", group: "Start", summary: "Use a hosted API or run your own on Vercel or a VPS.",
    body: () => (<>
      <H3>Use a hosted deployment</H3>
      <P>Nothing to install. Point your client at its base URL and read <Ic>/api/v1/openapi.json</Ic>.</P>
      <H3>Run your own</H3>
      <Code lang="bash" code={`git clone https://github.com/Said1235/Agentcall.git
cd Agentcall/frontend
npm ci
npm run build
npm start        # http://localhost:3000`} />
      <P>Node.js 22 (verified: 22.23.5). The same Next.js app serves the API, the website, the docs and the web application. See <b>docs/DEPLOYMENT.md</b> in the repository for Vercel, PM2, systemd and a reverse proxy.</P>
      <H3>Client SDK</H3>
      <Code lang="bash" code={`npm install genlayer-js@2.0.0     # only needed to sign and send
# copy frontend/sdk/agentcall.ts into your project (single file, no other dependency)`} />
      <H3>Environment variables</H3>
      <Table head={["Variable", "Default", "Purpose"]} rows={[
        [<Ic key="a">AGENTCALL_CONTRACT_ADDRESS</Ic>, DEFAULT_CONTRACT_ADDRESS, "Contract to serve. An invalid value disables contract calls (never a silent fallback)."],
        [<Ic key="b">GENLAYER_RPC_URL</Ic>, NETWORK.rpcUrl, "RPC to read from. /health?deep=true verifies the chain id."],
        [<Ic key="c">AGENTCALL_CORS_ORIGINS</Ic>, "*", "Comma-separated allowed origins, or *."],
        [<Ic key="d">AGENTCALL_ENABLE_RELAY</Ic>, "unset (off)", "Set to true to enable POST /transactions/relay."],
        [<Ic key="e">AGENTCALL_MAX_BODY_BYTES</Ic>, "262144", "Maximum request body."],
      ]} />
    </>),
  },
  {
    slug: "authentication", title: "Authentication and signing model", group: "Concepts", summary: "Why the API never signs, and how writes work.",
    body: () => (<>
      <H2 id="who">Who is the sender</H2>
      <P>AgentRecall checks <Ic>gl.message.sender_address</Ic>: only the executor can accept, decline and submit; only the requester can withdraw, challenge and close. Anyone may relay an adjudication. Because of that, <b>each participant must sign their own transactions</b>.</P>
      <Callout title="What this API will never do" tone="warn">It does not ask for private keys or seed phrases, does not custody keys, and does not use one signer for everyone.</Callout>
      <H2>Reads need no authentication</H2>
      <P>Records are public on-chain data, so read endpoints are open. There are no API keys in this version: an API key stored by this server would require an external store, which was deliberately not introduced. Put quotas and abuse protection at the platform (see Security).</P>
      <H2>Writes: two verified paths</H2>
      <Table head={["", "Direct send (recommended)", "Relay of a signed transaction"]} rows={[
        ["How", "prepare, then sign and send with genlayer-js to the official RPC", "POST /transactions/relay with an already signed transaction"],
        ["Keys", "Stay in your process", "Stay with you; the server only validates and forwards"],
        ["Status", "Tested end to end against a local RPC with the real SDK", "Validation tested with transactions made by the real SDK; forwarding tested locally; not verified on the live network"],
        ["Default", "Always available", "Disabled. Set AGENTCALL_ENABLE_RELAY=true"],
      ]} />
      <H3>Direct send</H3>
      <Code lang="typescript" code={`import { createAccount, createClient } from "genlayer-js";
import { studionet } from "genlayer-js/chains";

const account = createAccount(process.env.MY_PRIVATE_KEY as \`0x\${string}\`); // yours, never sent to the API
const client = createClient({ chain: studionet, account });                    // Studionet, chain 61999`} />
      <P>In a browser, pass the wallet instead: <Ic>createClient(&#123; chain: studionet, account: address, provider: window.ethereum &#125;)</Ic>. Check that the wallet is on chain 61999 before every write: the SDK’s own chain guard is skipped for Studio chains.</P>
      <H3>Relay</H3>
      <P>The relay is not a general RPC proxy. It forwards <Ic>eth_sendRawTransaction</Ic> only if the transaction is signed for chain 61999, goes to the Studionet consensus contract with <Ic>addTransaction</Ic>, names AgentRecall as recipient and the signer as sender, has <Ic>userValue</Ic> 0, no outgoing messages, is not leader-only, and calls one of the eight write methods with the exact string arguments. The EVM <Ic>value</Ic> is the fee deposit and is allowed.</P>
      <Callout title="Honest limitation">genlayer-js does not expose a “sign only” step, so building such a transaction by hand means reproducing its fee structure. That is why direct send is the supported path today.</Callout>
      <H2>An open JSON-RPC endpoint was not built</H2>
      <P>A generic <Ic>/rpc</Ic> proxy cannot be made safe: it would forward arbitrary methods, and the full set of methods genlayer-js needs on the live network could not be verified. The relay restricts the one method that needs policy.</P>
    </>),
  },
  {
    slug: "network", title: "Network configuration", group: "Concepts", summary: "Studionet only.",
    body: () => (<>
      <Table head={["Setting", "Value"]} rows={[
        ["Network", NETWORK.name], ["Chain id", `${NETWORK.chainId} (0xf22f)`], ["RPC", <Ic key="r">{NETWORK.rpcUrl}</Ic>],
        ["Explorer", <Ic key="e">{NETWORK.explorerUrl}</Ic>], ["Currency", "GEN (Studio test GEN)"], ["Contract", <Ic key="c">{DEFAULT_CONTRACT_ADDRESS}</Ic>],
        ["SDK", "genlayer-js 2.0.0, chain studionet"],
      ]} />
      <Callout title="Do not confuse these networks" tone="warn">
        {Object.entries(OTHER_CHAINS).map(([id, name]) => <span key={id}>{name} (chain {id}). </span>)}
        A matching chain id does not prove your wallet’s RPC and explorer are right: compare them with the table above.
      </Callout>
      <H3>Fees</H3>
      <P>Studio v0.123 requires fees on every write. Estimate with <Ic>estimateTransactionFeesForWrite</Ic> and pass <Ic>fees</Ic> to <Ic>writeContract</Ic>; without them writes fail with <Ic>FeesDistributionMissing</Ic> or <Ic>FeeValueMustBeNonZero</Ic>. <Ic>sendPrepared</Ic> does this for you.</P>
      <H3>Explorer URL in the SDK</H3>
      <P>genlayer-js 2.0.0 ships a stale explorer URL for studionet. Use <Ic>{NETWORK.explorerUrl}</Ic>; transactions are at <Ic>/tx/&lt;hash&gt;</Ic>.</P>
      <Endpoint method="GET" path="/api/v1/network">Returns this configuration as JSON.</Endpoint>
      <Endpoint method="GET" path="/api/v1/contract?verify=true">Compares the deployed schema and source with the audited ones. An address that exists is not a verified identity.</Endpoint>
      <P>Contract source audited: <Ic>{CONTRACT_PROVENANCE.repository}</Ic> at <Ic>{CONTRACT_PROVENANCE.commit.slice(0, 7)}</Ic>, SHA-256 <Ic>{CONTRACT_PROVENANCE.sha256.slice(0, 16)}…</Ic>.</P>
    </>),
  },
  {
    slug: "commitments", title: "Commitments", group: "Reference", summary: "Ids, statuses, roles and creation.",
    body: () => (<>
      <Endpoint method="POST" path="/api/v1/commitments/compute-id">Derives the id from the requester address and a nonce by calling the contract view. The id is never recomputed locally.</Endpoint>
      <Code lang="bash" code={`curl -sS -X POST "$BASE/api/v1/commitments/compute-id" -H 'content-type: application/json' \\
  -d '{"requester":"0x2222222222222222222222222222222222222222","nonce":"ac-demo-001"}'`} />
      <Endpoint method="GET" path="/api/v1/commitments/{commitmentId}">Query: <Ic>finality=latest|final</Ic>, <Ic>viewer=0x…</Ic> (adds that address’s role and available writes).</Endpoint>
      <Code lang="json" title="200" code={`{
  "success": true,
  "data": {
    "commitment": { "commitmentId": "9c1e…", "status": "OPEN", "requester": "0x22…", "executor": "0x3f…",
      "description": "Deliver a short risk report",
      "criteria": [{ "id": "C1", "text": "The report lists exactly three risks." }],
      "acceptedEvidenceKinds": ["TEXT"], "submissionId": "", "challengeId": "", "adjudicationId": "" },
    "finality": "latest",
    "viewer": { "address": "0x3f…", "role": "executor", "availableActions": ["accept_commitment", "reject_commitment"] }
  },
  "meta": { "network": "studionet", "chainId": 61999, "requestId": "…" }
}`} />
      <H3>Create</H3>
      <P><Ic>POST /api/v1/transactions/prepare</Ic> with <Ic>{'method: "create_commitment"'}</Ic> and a <Ic>sender</Ic>. It checks requester ≠ executor, ids, byte limits and that the derived id does not exist, and returns <Ic>derived.commitmentId</Ic>. Choose a random nonce per commitment.</P>
      <H3>Statuses</H3>
      <Table head={["Status", "Meaning"]} rows={STATUS_ROWS.map(([s, m]) => [<Ic key={s}>{s}</Ic>, m])} />
      <H3>Who can do what</H3>
      <Table head={["Write", "Caller", "Required status", "Next status"]} rows={Object.entries(METHOD_RULES).map(([m, r]) => [<Ic key={m}>{m}</Ic>, r.caller, r.from ?? "none", r.to])} />
      <Callout title="No listing">There is no endpoint that lists commitments: the contract has no listing and emits no events. Keep the ids you create or are given.</Callout>
    </>),
  },
  {
    slug: "deliveries", title: "Deliveries", group: "Reference", summary: "Submission and evidence rules.",
    body: () => (<>
      <Endpoint method="GET" path="/api/v1/submissions/{submissionId}">The id is in the commitment’s <Ic>submissionId</Ic> once a delivery exists. Only hashes and sizes are stored on-chain; nothing in the record has been verified.</Endpoint>
      <H3>Submit a delivery</H3>
      <Code lang="bash" code={`curl -sS -X POST "$BASE/api/v1/transactions/prepare" -H 'content-type: application/json' -d '{
  "method": "submit_delivery",
  "sender": "0x3f9a1c5e7b2d4f6a8c0e1b3d5f7a9c2e4b6d8f0a",
  "params": {
    "commitmentId": "9c1e…",
    "content": "1. Key leak. 2. No rate limits. 3. Stale deps.",
    "evidence": [{ "id": "E1", "kind": "TEXT", "content": "Scan output excerpt" }]
  }
}'`} />
      <H3>Evidence kinds</H3>
      <Table head={["Kind", "Notes"]} rows={[
        [<Ic key="1">TEXT</Ic>, "Plain text."], [<Ic key="2">STRUCTURED</Ic>, "A string, typically JSON."], [<Ic key="3">CONTENT_HASH</Ic>, "A hash you can later disclose the content for."],
        [<Ic key="4">ARTIFACT</Ic>, "A description of an artifact. Files are not uploaded."], [<Ic key="5">EXTERNAL_REFERENCE</Ic>, "A URL or citation, stored as text. Never fetched or verified; a “met” result cannot rest only on it."],
      ]} />
      <Ul>
        <li>Only kinds the commitment accepts. Ids are 1–{L.idChars} characters of letters, digits, <Ic>_</Ic> <Ic>-</Ic> <Ic>.</Ic> and unique.</li>
        <li>Two items with the same kind and content under different ids are rejected.</li>
        <li>Up to {L.maxEvidence} items, {L.evidenceItemBytes} bytes each, {L.evidenceTotalBytes} bytes in total; delivery text up to {L.contentBytes} bytes.</li>
        <li>Citable ids in results: <Ic>S:#DELIVERY</Ic> (the delivery text), <Ic>S:&lt;id&gt;</Ic> (executor evidence), <Ic>C:&lt;id&gt;</Ic> (requester evidence).</li>
      </Ul>
      <Callout title="Keep the original" tone="warn">The contract stores hashes, not documents. Save exactly what you submit; you need it again, byte for byte, to adjudicate. Everything you submit is public transaction data.</Callout>
    </>),
  },
  {
    slug: "challenges", title: "Challenges", group: "Reference", summary: "Challenge or close without adjudication.",
    body: () => (<>
      <Endpoint method="GET" path="/api/v1/challenges/{challengeId}">The id is in the commitment’s <Ic>challengeId</Ic>.</Endpoint>
      <H3>Challenge</H3>
      <Code lang="bash" code={`curl -sS -X POST "$BASE/api/v1/transactions/prepare" -H 'content-type: application/json' -d '{
  "method": "create_challenge",
  "sender": "0x2222222222222222222222222222222222222222",
  "params": { "commitmentId": "9c1e…", "statement": "Only two risks are listed.", "disputedCriterionIds": ["C1"] }
}'`} />
      <Callout title="Every criterion is evaluated" tone="warn">The disputed list is context. Adjudication evaluates <b>all</b> criteria, so a challenge on C1 can produce “not met” on C2. There is one challenge per commitment and it cannot be withdrawn.</Callout>
      <H3>Close without adjudication</H3>
      <P><Ic>close_uncontested</Ic> ends the chance to challenge. It is an explicit requester action. Silence is never approval, and nothing expires automatically.</P>
      <Callout title="UNCONTESTED is not a verdict">It records that the requester chose not to challenge. It is not verified, not fulfilled, and not a positive result. Never present it as success.</Callout>
    </>),
  },
  {
    slug: "adjudications", title: "Adjudications", group: "Reference", summary: "Relay, results and what they mean.",
    body: () => (<>
      <Endpoint method="GET" path="/api/v1/adjudications/{adjudicationId}">Use <Ic>finality=final</Ic> before treating a result as irreversible.</Endpoint>
      <H3>Relay an adjudication</H3>
      <P>Anyone can send it. You must supply the <b>original</b> delivery and challenge material, byte for byte. <Ic>prepare</Ic> compares its sizes, counts and the challenge statement with what is on-chain and answers <Ic>422 HASH_MISMATCH</Ic> early. The contract still verifies the hashes before any validator runs.</P>
      <Code lang="json" title="prepare request" code={`{
  "method": "adjudicate",
  "params": {
    "commitmentId": "9c1e…",
    "content": "1. Key leak. 2. No rate limits. 3. Stale deps.",
    "evidence": [{ "id": "E1", "kind": "TEXT", "content": "Scan output excerpt" }],
    "challengeStatement": "Only two risks are listed.",
    "disputedCriterionIds": ["C1"],
    "challengeEvidence": []
  }
}`} />
      <H3>Result</H3>
      <Code lang="json" code={`{
  "adjudication": {
    "overallOutcome": "PARTIALLY_FULFILLED",
    "criteriaResults": [
      { "criterionId": "C1", "outcome": "NOT_MET", "reasonCodes": ["DELIVERY_INCOMPLETE"], "evidenceIds": ["S:#DELIVERY"] },
      { "criterionId": "C2", "outcome": "MET", "reasonCodes": ["EVIDENCE_SUFFICIENT"], "evidenceIds": ["S:#DELIVERY"] }
    ],
    "limitations": ["ONLY_SUBMITTED_MATERIAL_EVALUATED", "VALIDATOR_AGREEMENT_IS_NOT_PROOF_OF_TRUTH"]
  }
}`} />
      <Table head={["Criterion outcome", "Meaning"]} rows={[[<Ic key="m">MET</Ic>, "The submitted material clearly satisfies it."], [<Ic key="n">NOT_MET</Ic>, "The material shows it is not satisfied."], [<Ic key="i">INDETERMINATE</Ic>, "The evidence cannot decide. A valid result, not an error."]]} />
      <P>The overall outcome (<Ic>FULFILLED</Ic>, <Ic>PARTIALLY_FULFILLED</Ic>, <Ic>NOT_FULFILLED</Ic>, <Ic>INDETERMINATE</Ic>) is derived from the criteria. There is no free-text explanation in the record.</P>
      <Callout title="Not proof of truth" tone="warn">A result is validator agreement on the submitted material. Links are not fetched, code is not run, authorship is not verified, and validators may share biases.</Callout>
      <Callout title="Technical failure is not a verdict">If validators disagree or the LLM fails, nothing is saved and the commitment stays CHALLENGED; retry with a new transaction. Very large submissions may not be adjudicable (the prompt size is unbounded in V1).</Callout>
    </>),
  },
  {
    slug: "transactions", title: "Transactions and finality", group: "Reference", summary: "Prepare, send, track, and never double-send.",
    body: () => (<>
      <Endpoint method="POST" path="/api/v1/transactions/prepare">Validates and returns exact arguments. Request: <Ic>method</Ic>, optional <Ic>sender</Ic>, optional <Ic>checkState</Ic> (default true), <Ic>params</Ic>.</Endpoint>
      <Code lang="json" title="200 (excerpt)" code={`{
  "method": "accept_commitment",
  "contract": "${DEFAULT_CONTRACT_ADDRESS}",
  "chainId": 61999,
  "args": ["9c1e…"],
  "argNames": ["commitment_id"],
  "signer": { "required": "executor", "note": "Sign with the wallet or account that holds this role. …" },
  "requiredStatus": "OPEN",
  "expectedStatusAfter": "ACCEPTED",
  "warnings": [],
  "idempotencyKey": "5f2c…"
}`} />
      <P>Pass <Ic>args</Ic> to <Ic>writeContract</Ic> in order, with <Ic>fees</Ic> from <Ic>estimateTransactionFeesForWrite</Ic>. Structured values are already JSON strings: do not stringify them again.</P>
      <Endpoint method="GET" path="/api/v1/transactions/{transactionHash}">Status and finality. On Studionet, <Ic>writeContract</Ic> returns the hash to track.</Endpoint>
      <Table head={["phase", "Meaning", "What to do"]} rows={[
        ["submitted / queued", "Waiting to be picked up", "Poll"], ["consensus", "Validators are executing", "Poll"],
        ["decided", "Status ACCEPTED. Provisional", "Check success; keep polling until finalized"],
        ["finalized", "Status FINALIZED", "Final. Read the record with finality=final"],
        ["undetermined", "No decision. Nothing saved", "Not a verdict. A new transaction may be sent"], ["canceled", "Canceled. Nothing saved", "Same"],
      ]} />
      <Callout title="What counts as success">A write succeeded only when the status is <Ic>ACCEPTED</Ic> or <Ic>FINALIZED</Ic> <b>and</b> the execution result is <Ic>FINISHED_WITH_RETURN</Ic>. An accepted transaction can still carry an execution error. <Ic>success</Ic> in the response applies exactly this rule.</Callout>
      <Callout title="Never send twice" tone="warn">A timeout, or a 404 right after sending, does not mean the transaction was not sent. Keep the hash and keep polling. Use <Ic>idempotencyKey</Ic> (or your own store) so a retry cannot send the same operation again. Once a hash exists, never call <Ic>writeContract</Ic> again for that operation.</Callout>
      <Endpoint method="POST" path="/api/v1/transactions/relay">Disabled by default. Validates, then forwards one signed transaction. See the signing model.</Endpoint>
      <P>Adjudication takes minutes. The API never holds a request open waiting for it: send, keep the hash, poll.</P>
    </>),
  },
  {
    slug: "errors", title: "Errors", group: "Reference", summary: "One envelope, stable codes.",
    body: () => (<>
      <Code lang="json" code={`{
  "success": false,
  "error": {
    "code": "INVALID_STATE",
    "message": "The commitment is ACCEPTED; accept_commitment requires OPEN.",
    "details": [{ "path": "content", "message": "Delivery text cannot be empty." }]
  },
  "meta": { "network": "studionet", "chainId": 61999, "requestId": "0b6f1e2a-…" }
}`} />
      <P><Ic>details</Ic> appears for validation errors. Stack traces, paths and secrets are never returned; the <Ic>requestId</Ic> ties a response to the server log.</P>
      <Table head={["Code", "HTTP", "Meaning"]} rows={(Object.keys(ERROR_STATUS) as ApiErrorCode[]).map((c) => [<Ic key={c}>{c}</Ic>, ERROR_STATUS[c], ERROR_TEXT[c]])} />
      <P>A write failing at the contract returns its rule text, for example <Ic>[EXPECTED] UNAUTHORIZED</Ic>, in the transaction view’s <Ic>snapshot.errorText</Ic>.</P>
    </>),
  },
  {
    slug: "limits", title: "Contract limits", group: "Reference", summary: "Measured in UTF-8 bytes.",
    body: () => (<>
      <Endpoint method="GET" path="/api/v1/limits">Live values from the contract’s <Ic>get_limits</Ic>.</Endpoint>
      <Table head={["Input", "Limit"]} rows={[
        ["Description", `${L.descriptionBytes} bytes`], ["Criteria", `${L.maxCriteria}, ${L.criterionTextBytes} bytes each`], ["Delivery text", `${L.contentBytes} bytes`],
        ["Executor evidence", `${L.maxEvidence} items, ${L.evidenceItemBytes} bytes each, ${L.evidenceTotalBytes} total`], ["Challenge statement", `${L.statementBytes} bytes`],
        ["Challenge evidence", `${L.maxChallengeEvidence} items, ${L.challengeEvidenceTotalBytes} total`], ["Ids", `${L.idChars} characters`], ["Nonce", `${L.nonceChars} characters`],
      ]} />
      <P>These are the values in the audited source; the API always validates against the live ones. Limits count <b>UTF-8 bytes</b>, not characters: “é” is 2 bytes and an emoji is 4. Control characters other than newline, carriage return and tab are rejected, and line endings are preserved exactly.</P>
    </>),
  },
  {
    slug: "security", title: "Security and limitations", group: "Guides", summary: "What is protected, and what is not.",
    body: () => (<>
      <H3>What the API protects</H3>
      <Ul>
        <li>No keys are requested, stored or used. The relay only forwards transactions you signed.</li>
        <li>Strict validation: unknown fields, oversized bodies and malformed ids are rejected before the chain is touched.</li>
        <li>Errors are mapped centrally; internals are never exposed.</li>
        <li>The relay is off by default and is not a generic proxy.</li>
      </Ul>
      <H3>What you must handle</H3>
      <Ul>
        <li><b>Rate limits and quotas.</b> The app keeps no state, so it has no in-memory limiter (it would be meaningless on Vercel). Use the platform: Vercel Firewall, or <Ic>limit_req</Ic> in nginx.</li>
        <li><b>CORS.</b> Open by default for reads. Restrict with <Ic>AGENTCALL_CORS_ORIGINS</Ic>.</li>
        <li><b>Privacy.</b> Delivery, evidence and challenge text travel in public transaction data, twice if adjudicated. Do not submit secrets.</li>
        <li><b>Originals.</b> Keep the exact material; the contract cannot give it back.</li>
      </Ul>
      <H3>Contract limitations (not changed by this API)</H3>
      <Ul>
        <li>All criteria are evaluated, not only the disputed ones.</li>
        <li>A challenge cannot be withdrawn; repeated technical failure leaves the commitment CHALLENGED.</li>
        <li>No deadlines, no resubmission, no multiple challenges, no payments, no reputation.</li>
        <li>Links are not fetched; artifacts are not executed; authorship is not verified; agreement is not proof of truth.</li>
      </Ul>
      <H3>Verification status</H3>
      <Callout title="Local versus network" tone="warn">Behaviour was tested against the real genlayer-js client talking to a local RPC. It was not verified against the live Studionet RPC from the build environment. Run <Ic>npm run verify:rpc</Ic> or <Ic>GET /api/v1/health?deep=true</Ic> from a networked machine, and treat the relay as unverified on the live network.</Callout>
    </>),
  },
  {
    slug: "examples", title: "Examples and integrations", group: "Guides", summary: "Runnable code, taken from the repository.",
    body: () => (<>
      <P>Every snippet below is read from a file in <Ic>frontend/examples</Ic> or <Ic>frontend/sdk</Ic> when the docs are built. The pieces they call are covered by the test suite.</P>
      <H3>Full lifecycle with two participants</H3>
      <Code lang="typescript" title="examples/lifecycle.ts" code={example("lifecycle.ts")} />
      <H3>SDK helper</H3>
      <P><Ic>frontend/sdk/agentcall.ts</Ic> is one file: <Ic>AgentCallApi</Ic> (typed calls), <Ic>sendPrepared</Ic> (estimate, sign with your account, send once, remember the hash) and <Ic>waitForTransaction</Ic> (poll until finalized; a timeout is not a failure).</P>
      <H3>Integration checklist for agents</H3>
      <Ul>
        <li>Keep a durable store of commitment ids and of the exact material you submitted.</li>
        <li>Store the transaction hash before waiting. After a crash, resume tracking it; never resend.</li>
        <li>Treat <Ic>success: true</Ic> as provisional until <Ic>finalized: true</Ic>.</li>
        <li>Handle <Ic>INDETERMINATE</Ic> and <Ic>CONSENSUS_UNDETERMINED</Ic> as outcomes, not exceptions.</li>
      </Ul>
    </>),
  },
  {
    slug: "use-cases", title: "Use cases", group: "Guides", summary: "What you can build today.",
    body: () => (<>
      <P>Each case uses only what AgentRecall V1 does now. The last line of each says what it does not do.</P>
      {USE_CASES.map((u) => (
        <section key={u.id} className="mt-10 border-t border-line pt-6">
          <h2 className="text-[25px] leading-tight">{u.title}</h2>
          <P><b>Problem.</b> {u.problem}</P>
          <P><b>How AgentCall is used.</b> {u.how}</P>
          <P><b>Operations.</b> {u.operations.map((o, i) => <span key={o}>{i > 0 && ", "}<Ic>{o}</Ic></span>)}</P>
          <P><b>Result.</b> {u.outcome}</P>
          <P><b>Limit.</b> {u.caveat}</P>
        </section>
      ))}
    </>),
  },
];

export { DOC_GROUPS } from "./nav";
export const bySlug = (slug: string) => DOC_PAGES.find((p) => p.slug === slug);
