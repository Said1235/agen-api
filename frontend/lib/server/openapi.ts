import { API_VERSION } from "./handlers";
import { CONTRACT_PROVENANCE } from "../contracts/provenance";
import { DEFAULT_CONTRACT_ADDRESS, NETWORK } from "../config";

const id64 = { type: "string", pattern: "^[0-9a-fA-F]{64}$", example: "9c1e4a8f3b7d2a6e5c0f1d8b4a7e3c92b6d5f0a1e8c47b3d2f9a6e1c5b8d7a30" };
const addr = { type: "string", pattern: "^0x[0-9a-fA-F]{40}$", example: "0x3f9a1c5e7b2d4f6a8c0e1b3d5f7a9c2e4b6d8f0a" };
const hash32 = { type: "string", pattern: "^0x[0-9a-fA-F]{64}$", example: "0x91ae5c20f4b3d7a1e6c8905b2d4f6a8c0e1b3d5f7a9c2e4b6d8f0a1c3e5b7d9f" };
const ref = (n: string) => ({ $ref: `#/components/schemas/${n}` });
const envelope = (data: unknown) => ({
  type: "object", required: ["success", "data", "meta"],
  properties: { success: { type: "boolean", const: true }, data, meta: ref("Meta") },
});
const ok = (description: string, data: unknown, example?: unknown) => ({
  description,
  content: { "application/json": { schema: envelope(data), ...(example ? { example } : {}) } },
});
const err = (description: string, code: string, message: string) => ({
  description,
  content: { "application/json": { schema: ref("ErrorResponse"), example: { success: false, error: { code, message }, meta: { network: "studionet", chainId: 61999, requestId: "0b6f1e2a-5c3d-4e7f-9a1b-2c3d4e5f6a7b" } } } },
});
const E = {
  400: err("Invalid input", "VALIDATION_ERROR", "Invalid request: nonce: Nonce may only use letters, digits, \"_\", \"-\" and \".\"."),
  404: err("No such record", "NOT_FOUND", "Commitment not found."),
  409: err("State incompatible with the operation", "INVALID_STATE", "The commitment is ACCEPTED; accept_commitment requires OPEN."),
  422: err("Material does not match what was committed", "HASH_MISMATCH", "The supplied material does not match what was committed on-chain. The adjudication would fail."),
  502: err("The contract or RPC answered something unexpected", "UPSTREAM_ERROR", "The contract returned an unexpected response shape."),
  503: err("RPC unavailable or contract not configured", "RPC_UNAVAILABLE", "The GenLayer RPC is not reachable."),
};
const idParam = (name: string, desc: string) => ({ name, in: "path", required: true, description: desc, schema: id64 });
const finality = { name: "finality", in: "query", required: false, description: "`latest` (default) reads the newest state, which may still change; `final` reads only finalized state.", schema: { type: "string", enum: ["latest", "final"], default: "latest" } };
const viewerParam = { name: "viewer", in: "query", required: false, description: "An address. When given, the response includes that address's role and the writes available to it.", schema: addr };

const evidenceItem = { type: "object", required: ["id", "kind", "content"], additionalProperties: false, properties: { id: { type: "string", pattern: "^[A-Za-z0-9_.-]{1,32}$", example: "E1" }, kind: ref("EvidenceKind"), content: { type: "string", description: "UTF-8, at most 3000 bytes.", example: "Report text: 1. Key leak. 2. No rate limits. 3. Stale deps." } } };

const prepareVariant = (method: string, params: unknown, example: unknown) => ({
  type: "object", required: ["method", "params"], additionalProperties: false,
  properties: { method: { const: method }, sender: { ...addr, description: "The wallet that will sign. Enables role and state checks." }, checkState: { type: "boolean", default: true, description: "When false, nothing is read from the chain." }, params },
  example,
});

export function buildOpenApi(serverUrl = "") {
  const spec = build(serverUrl);
  // Any operation can fail unexpectedly: document the uniform 500 on all of them.
  for (const ops of Object.values(spec.paths) as Record<string, { responses: Record<string, unknown> }>[]) {
    for (const op of Object.values(ops)) op.responses["500"] ??= err("Unexpected server error", "INTERNAL_ERROR", "Unexpected error.");
  }
  return spec;
}

function build(serverUrl: string) {
  const writes = ["create_commitment", "accept_commitment", "reject_commitment", "cancel_commitment", "submit_delivery", "create_challenge", "close_uncontested", "adjudicate"];
  return {
    openapi: "3.1.0",
    info: {
      title: "AgentCall API",
      version: API_VERSION,
      summary: "Read AgentRecall V1 records, prepare exact contract arguments and track transactions. Non-custodial.",
      description: [
        "AgentCall wraps the AgentRecall V1 Intelligent Contract on GenLayer Studionet (chain 61999).",
        "",
        "**Non-custodial.** This API never holds keys and never signs. The contract identifies participants by the transaction sender, so every write must be signed by the participant's own wallet or account.",
        "",
        "**Reads** return records by exact id. The contract has no listing and emits no events, so there is no endpoint that lists commitments.",
        "",
        "**Writes** are two steps: `POST /transactions/prepare` validates the material and returns the exact arguments; you sign and send with `genlayer-js` (or, if enabled, relay a signed transaction).",
        "",
        "**Not truth.** A recorded adjudication is validator consensus on the submitted material. External URLs are not fetched, artifacts are not executed, authorship is not verified.",
      ].join("\n"),
      license: { name: "See repository" },
    },
    servers: [{ url: serverUrl || "/", description: "This deployment" }],
    tags: [
      { name: "Status", description: "Health, network and contract identity." },
      { name: "Commitments", description: "Create ids and read commitments." },
      { name: "Deliveries", description: "Read submissions." },
      { name: "Challenges", description: "Read challenges." },
      { name: "Adjudications", description: "Read adjudication records." },
      { name: "Transactions", description: "Prepare writes, relay signed transactions, track finality." },
    ],
    paths: {
      "/api/v1": { get: { tags: ["Status"], operationId: "getIndex", summary: "Service index", description: "Name, version and links to the specification and documentation.", responses: { 200: ok("Index", { type: "object", properties: { service: { const: "agentcall-api" }, version: { type: "string" }, openapi: { type: "string" }, docs: { type: "string" } } }) } } },
      "/api/v1/health": { get: { tags: ["Status"], operationId: "getHealth", summary: "Service health", description: "Shallow by default (no RPC call). `deep=true` runs the full deployment check: RPC chain id, schema vs interface, `get_limits` and deployed-source comparison. Returns 503 when a check fails.",
        parameters: [{ name: "deep", in: "query", schema: { type: "boolean", default: false } }],
        responses: { 200: ok("Healthy", ref("Health")), 503: E[503] } } },
      "/api/v1/network": { get: { tags: ["Status"], operationId: "getNetwork", summary: "Network configuration", description: "Studionet only. Bradbury (4221), Studio Next (61997) and Localnet (61127) are different networks.", responses: { 200: ok("Network", { type: "object" }, { success: true, data: { name: "Studionet", chainId: 61999, chainIdHex: "0xf22f", rpcUrl: NETWORK.rpcUrl, explorerUrl: NETWORK.explorerUrl, currency: NETWORK.currency }, meta: { network: "studionet", chainId: 61999, requestId: "…" } }) } } },
      "/api/v1/contract": { get: { tags: ["Status"], operationId: "getContract", summary: "Contract address, interface and provenance", description: "`verify=true` compares the deployed schema and source with the audited ones. An address that exists is not a verified identity.",
        parameters: [{ name: "verify", in: "query", schema: { type: "boolean", default: false } }], responses: { 200: ok("Contract", { type: "object" }, { success: true, data: { address: DEFAULT_CONTRACT_ADDRESS, provenance: CONTRACT_PROVENANCE }, meta: { network: "studionet", chainId: 61999, requestId: "…" } }), 503: E[503] } } },
      "/api/v1/limits": { get: { tags: ["Status"], operationId: "getLimits", summary: "Contract limits (UTF-8 bytes)", description: "Read live from `get_limits`. Limits are measured in UTF-8 bytes, not characters.", responses: { 200: ok("Limits", ref("LimitsResponse")), 503: E[503] } } },
      "/api/v1/commitments/compute-id": { post: { tags: ["Commitments"], operationId: "computeCommitmentId", summary: "Derive a commitment id", description: "Calls the contract view `compute_commitment_id`. The id is derived from the requester address and a nonce; it is never reimplemented here.",
        requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["requester", "nonce"], additionalProperties: false, properties: { requester: addr, nonce: { type: "string", pattern: "^[A-Za-z0-9_.-]{1,64}$", example: "ac-7f3a91c2d4e5" } } } } } },
        responses: { 200: ok("Derived id", { type: "object", properties: { commitmentId: id64, requester: addr, nonce: { type: "string" } } }), 400: E[400], 503: E[503] } } },
      "/api/v1/commitments/{commitmentId}": { get: { tags: ["Commitments"], operationId: "getCommitment", summary: "Read a commitment", description: "Returns the commitment, its status and the ids of its submission, challenge and adjudication when they exist.",
        parameters: [idParam("commitmentId", "A 64-character hex commitment id."), finality, viewerParam],
        responses: { 200: ok("Commitment", ref("CommitmentResponse")), 400: E[400], 404: E[404], 502: E[502], 503: E[503] } } },
      "/api/v1/submissions/{submissionId}": { get: { tags: ["Deliveries"], operationId: "getSubmission", summary: "Read a submission", description: "Only hashes and sizes are stored on-chain. Nothing here has been verified.",
        parameters: [idParam("submissionId", "Submission id (from the commitment)."), finality], responses: { 200: ok("Submission", { type: "object", properties: { submission: ref("Submission"), note: { type: "string" } } }), 404: E[404], 503: E[503] } } },
      "/api/v1/challenges/{challengeId}": { get: { tags: ["Challenges"], operationId: "getChallenge", summary: "Read a challenge", description: "Adjudication evaluates every criterion, not only the disputed ones.",
        parameters: [idParam("challengeId", "Challenge id (from the commitment)."), finality], responses: { 200: ok("Challenge", { type: "object", properties: { challenge: ref("Challenge"), note: { type: "string" } } }), 404: E[404], 503: E[503] } } },
      "/api/v1/adjudications/{adjudicationId}": { get: { tags: ["Adjudications"], operationId: "getAdjudication", summary: "Read an adjudication", description: "A recorded validator-consensus result. `INDETERMINATE` is a valid result, not an error. Use `finality=final` before treating it as irreversible.",
        parameters: [idParam("adjudicationId", "Adjudication id (from the commitment)."), finality], responses: { 200: ok("Adjudication", { type: "object", properties: { adjudication: ref("Adjudication"), finality: { type: "string" }, note: { type: "string" } } }), 404: E[404], 503: E[503] } } },
      "/api/v1/transactions/prepare": { post: { tags: ["Transactions"], operationId: "prepareTransaction", summary: "Validate a write and get the exact arguments", description: "Validates against the live limits, the commitment's accepted evidence kinds and (with `sender`) the caller's role and the commitment's status. Structured arguments are JSON-encoded exactly once. Nothing is signed or sent. Sign `args` in order with the participant's own account.",
        requestBody: { required: true, content: { "application/json": { schema: ref("PrepareRequest") } } },
        responses: { 200: ok("Exact arguments to sign", ref("PreparedCall")), 400: E[400], 403: err("Wrong signer role", "FORBIDDEN", "Only the executor can call accept_commitment; 0x… is requester."), 404: E[404], 409: E[409], 422: E[422], 503: E[503] } } },
      "/api/v1/transactions/relay": { post: { tags: ["Transactions"], operationId: "relayTransaction", summary: "Relay a signed transaction (disabled by default)", description: "Enabled only when `AGENTCALL_ENABLE_RELAY=true`. Not a generic RPC proxy: only a transaction signed for chain 61999, sent to the Studionet consensus contract with `addTransaction`, naming AgentRecall as recipient and the signer as sender, with `userValue` 0 (the EVM value is only the fee deposit), no outgoing messages, not leader-only, and one of the 8 write methods, is forwarded with `eth_sendRawTransaction`. Verified locally with transactions produced by genlayer-js 2.0.0; not verified against the live network.",
        requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["signedTransaction"], additionalProperties: false, properties: { signedTransaction: { type: "string", pattern: "^0x[0-9a-fA-F]+$", description: "Serialized signed EVM transaction." } } } } } },
        responses: { 202: ok("Forwarded", { type: "object", properties: { transactionHash: { ...hash32, description: "The hash to track. On Studionet it is the same hash genlayer-js returns from writeContract." }, evmTransactionHash: hash32, accepted: { type: "object" }, next: { type: "string" } } }), 400: E[400], 402: err("Insufficient funds", "INSUFFICIENT_FUNDS", "The sender cannot pay the transaction fee."), 403: err("Not allowed or disabled", "FORBIDDEN", "Only transactions to the Studionet consensus contract are relayed."), 422: err("Invalid signature", "SIGNATURE_INVALID", "The transaction cannot be decoded or its signature is invalid."), 503: E[503] } } },
      "/api/v1/transactions/{transactionHash}": { get: { tags: ["Transactions"], operationId: "getTransaction", summary: "Transaction status and finality", description: "Accepts a GenLayer transaction id or, for relayed transactions, the EVM hash. **A write succeeded only when status is ACCEPTED or FINALIZED and the execution result is FINISHED_WITH_RETURN.** ACCEPTED alone is provisional. A `timeout` or a 404 right after sending does not mean it was not sent: never re-send.",
        parameters: [{ name: "transactionHash", in: "path", required: true, schema: hash32 }],
        responses: { 200: ok("Transaction", ref("TransactionView")), 400: E[400], 404: err("Unknown (yet)", "NOT_FOUND", "No transaction with this hash is known to the RPC yet. If it was just sent, retry shortly; do not send it again."), 503: E[503] } } },
    },
    components: {
      schemas: {
        Meta: { type: "object", required: ["network", "chainId", "requestId"], properties: { network: { const: "studionet" }, chainId: { const: 61999 }, requestId: { type: "string", format: "uuid" } } },
        ErrorResponse: { type: "object", required: ["success", "error", "meta"], properties: { success: { const: false }, error: { type: "object", required: ["code", "message"], properties: { code: { $ref: "#/components/schemas/ErrorCode" }, message: { type: "string" }, details: { type: "array", items: { type: "object", properties: { path: { type: "string" }, message: { type: "string" } } } } } }, meta: ref("Meta") } },
        ErrorCode: { type: "string", enum: ["VALIDATION_ERROR", "INVALID_JSON", "PAYLOAD_TOO_LARGE", "NOT_FOUND", "METHOD_NOT_ALLOWED", "FORBIDDEN", "INVALID_STATE", "HASH_MISMATCH", "UNPROCESSABLE", "SIGNATURE_INVALID", "INSUFFICIENT_FUNDS", "FEES_MISSING", "RPC_UNAVAILABLE", "UPSTREAM_ERROR", "TRANSACTION_PENDING", "CONSENSUS_UNDETERMINED", "EXECUTION_FAILED", "CONFIGURATION_ERROR", "RELAY_DISABLED", "INTERNAL_ERROR"] },
        EvidenceKind: { type: "string", enum: ["TEXT", "STRUCTURED", "CONTENT_HASH", "ARTIFACT", "EXTERNAL_REFERENCE"], description: "`EXTERNAL_REFERENCE` is stored as text only: it is never fetched or verified, and a `MET` result cannot rest only on it." },
        CommitmentStatus: { type: "string", enum: ["OPEN", "ACCEPTED", "REJECTED", "CANCELLED", "SUBMITTED", "CHALLENGED", "UNCONTESTED", "ADJUDICATED"], description: "`UNCONTESTED` is not a verified or fulfilled result." },
        Check: { type: "object", required: ["id", "label", "status", "detail"], properties: { id: { type: "string" }, label: { type: "string" }, status: { type: "string", enum: ["pass", "warn", "fail"] }, detail: { type: "string" } } },
        Health: { type: "object", required: ["status", "service", "version"], properties: { status: { type: "string", enum: ["ok", "degraded"] }, service: { const: "agentcall-api" }, version: { type: "string" }, network: { type: "object" }, contract: { oneOf: [addr, { type: "null" }] }, contractAddressSource: { type: "string" }, relayEnabled: { type: "boolean" }, deep: { type: "boolean" }, checks: { type: "array", items: ref("Check") } } },
        Limits: { type: "object", properties: { descriptionBytes: { type: "integer", example: 1500 }, maxCriteria: { type: "integer", example: 10 }, criterionTextBytes: { type: "integer", example: 400 }, contentBytes: { type: "integer", example: 6000 }, maxEvidence: { type: "integer", example: 12 }, evidenceItemBytes: { type: "integer", example: 3000 }, evidenceTotalBytes: { type: "integer", example: 16000 }, statementBytes: { type: "integer", example: 1500 }, maxChallengeEvidence: { type: "integer", example: 6 }, challengeEvidenceTotalBytes: { type: "integer", example: 8000 }, idChars: { type: "integer", example: 32 }, nonceChars: { type: "integer", example: 64 }, evidenceKinds: { type: "array", items: ref("EvidenceKind") } } },
        LimitsResponse: { type: "object", properties: { limits: ref("Limits"), source: { type: "string" }, fallbackKeys: { type: "array", items: { type: "string" } }, raw: { type: "object" } } },
        Criterion: { type: "object", required: ["id", "text"], properties: { id: { type: "string", example: "C1" }, text: { type: "string", example: "The report lists exactly three risks." } } },
        Commitment: { type: "object", properties: { commitmentId: id64, status: ref("CommitmentStatus"), requester: addr, executor: addr, description: { type: "string" }, criteria: { type: "array", items: ref("Criterion") }, acceptedEvidenceKinds: { type: "array", items: ref("EvidenceKind") }, commitmentHash: { type: "string" }, createdAt: { type: "string" }, submissionId: { type: "string", description: "Empty until a delivery exists." }, challengeId: { type: "string" }, adjudicationId: { type: "string" } } },
        CommitmentResponse: { type: "object", properties: { commitment: ref("Commitment"), finality: { type: "string" }, viewer: { type: "object", properties: { address: addr, role: { type: "string", enum: ["requester", "executor", "other", "visitor"] }, availableActions: { type: "array", items: { type: "string", enum: writes } } } }, note: { type: "string" } } },
        Submission: { type: "object", properties: { submissionId: id64, commitmentId: id64, executor: addr, status: { type: "string" }, contentHash: { type: "string" }, evidenceManifestHash: { type: "string" }, submissionHash: { type: "string" }, contentBytes: { type: "integer" }, evidenceCount: { type: "integer" }, createdAt: { type: "string" } } },
        Challenge: { type: "object", properties: { challengeId: id64, commitmentId: id64, submissionId: id64, requester: addr, status: { type: "string" }, statement: { type: "string" }, disputedCriterionIds: { type: "array", items: { type: "string" } }, challengeHash: { type: "string" }, evidenceCount: { type: "integer" }, createdAt: { type: "string" } } },
        CriterionResult: { type: "object", properties: { criterionId: { type: "string" }, outcome: { type: "string", enum: ["MET", "NOT_MET", "INDETERMINATE"] }, reasonCodes: { type: "array", items: { type: "string" } }, evidenceIds: { type: "array", items: { type: "string", description: "`S:#DELIVERY`, `S:<id>` (executor) or `C:<id>` (requester)." } } } },
        Adjudication: { type: "object", properties: { adjudicationId: id64, commitmentId: id64, submissionId: id64, challengeId: id64, evidencePackageHash: { type: "string" }, schemaVersion: { type: "integer" }, overallOutcome: { type: "string", enum: ["FULFILLED", "PARTIALLY_FULFILLED", "NOT_FULFILLED", "INDETERMINATE"] }, criteriaResults: { type: "array", items: ref("CriterionResult") }, resultHash: { type: "string" }, limitations: { type: "array", items: { type: "string" } }, createdAt: { type: "string" } } },
        PrepareRequest: { oneOf: [
          prepareVariant("create_commitment", { type: "object", required: ["nonce", "executor", "description", "criteria", "acceptedEvidenceKinds"], additionalProperties: false, properties: { nonce: { type: "string" }, executor: addr, description: { type: "string" }, criteria: { type: "array", items: ref("Criterion") }, acceptedEvidenceKinds: { type: "array", items: ref("EvidenceKind") } } },
            { method: "create_commitment", sender: "0x2222222222222222222222222222222222222222", params: { nonce: "ac-7f3a91c2d4e5", executor: "0x3f9a1c5e7b2d4f6a8c0e1b3d5f7a9c2e4b6d8f0a", description: "Deliver a short risk report", criteria: [{ id: "C1", text: "The report lists exactly three risks." }, { id: "C2", text: "The report is shorter than 500 words." }], acceptedEvidenceKinds: ["TEXT", "EXTERNAL_REFERENCE"] } }),
          ...["accept_commitment", "reject_commitment", "cancel_commitment", "close_uncontested"].map((m) => prepareVariant(m, { type: "object", required: ["commitmentId"], additionalProperties: false, properties: { commitmentId: id64 } }, { method: m, sender: "0x3f9a1c5e7b2d4f6a8c0e1b3d5f7a9c2e4b6d8f0a", params: { commitmentId: id64.example } })),
          prepareVariant("submit_delivery", { type: "object", required: ["commitmentId", "content"], additionalProperties: false, properties: { commitmentId: id64, content: { type: "string" }, evidence: { type: "array", items: evidenceItem } } },
            { method: "submit_delivery", sender: "0x3f9a1c5e7b2d4f6a8c0e1b3d5f7a9c2e4b6d8f0a", params: { commitmentId: id64.example, content: "1. Key leak. 2. No rate limits. 3. Stale deps.", evidence: [{ id: "E1", kind: "TEXT", content: "Scan output excerpt" }] } }),
          prepareVariant("create_challenge", { type: "object", required: ["commitmentId", "statement", "disputedCriterionIds"], additionalProperties: false, properties: { commitmentId: id64, statement: { type: "string" }, disputedCriterionIds: { type: "array", items: { type: "string" } }, evidence: { type: "array", items: evidenceItem } } },
            { method: "create_challenge", sender: "0x2222222222222222222222222222222222222222", params: { commitmentId: id64.example, statement: "Only two risks are listed.", disputedCriterionIds: ["C1"] } }),
          prepareVariant("adjudicate", { type: "object", required: ["commitmentId", "content", "challengeStatement", "disputedCriterionIds"], additionalProperties: false, properties: { commitmentId: id64, content: { type: "string" }, evidence: { type: "array", items: evidenceItem }, challengeStatement: { type: "string" }, disputedCriterionIds: { type: "array", items: { type: "string" } }, challengeEvidence: { type: "array", items: evidenceItem } }, description: "The ORIGINAL material, byte for byte." },
            { method: "adjudicate", params: { commitmentId: id64.example, content: "1. Key leak. 2. No rate limits. 3. Stale deps.", evidence: [{ id: "E1", kind: "TEXT", content: "Scan output excerpt" }], challengeStatement: "Only two risks are listed.", disputedCriterionIds: ["C1"], challengeEvidence: [] } }),
        ], discriminator: { propertyName: "method" } },
        PreparedCall: { type: "object", required: ["method", "args", "argNames", "contract", "chainId", "idempotencyKey"], properties: { method: { type: "string", enum: writes }, functionName: { type: "string" }, contract: addr, chainId: { const: 61999 }, args: { type: "array", items: { type: "string" }, description: "Pass to `writeContract` in this order. Structured values are already JSON strings." }, argNames: { type: "array", items: { type: "string" } }, signer: { type: "object", properties: { required: { type: "string", enum: ["requester", "executor", "anyone"] }, note: { type: "string" } } }, requiredStatus: { oneOf: [ref("CommitmentStatus"), { type: "null" }] }, expectedStatusAfter: ref("CommitmentStatus"), derived: { type: "object", properties: { commitmentId: id64 } }, checks: { type: "object" }, warnings: { type: "array", items: { type: "string" } }, idempotencyKey: { type: "string", description: "SHA-256 of method, sender and args. Use it to avoid sending the same operation twice." } } },
        TransactionView: { type: "object", properties: { hash: hash32, kind: { type: "string", enum: ["genlayer", "evm", "unknown"] }, snapshot: { type: "object", properties: { phase: { type: "string", enum: ["submitted", "queued", "consensus", "decided", "finalized", "undetermined", "canceled", "timeout"] }, statusName: { type: "string", example: "FINALIZED" }, executionResult: { type: "string", example: "FINISHED_WITH_RETURN" }, success: { type: ["boolean", "null"] }, errorText: { type: "string" } } }, finalized: { type: "boolean" }, success: { type: ["boolean", "null"] }, code: { type: ["string", "null"], enum: ["TRANSACTION_PENDING", "CONSENSUS_UNDETERMINED", "EXECUTION_FAILED", null] }, genlayerTransactionId: { type: ["string", "null"] }, evmStatus: { type: "string", enum: ["pending", "success", "reverted"] }, interpretation: { type: "string" }, explorerUrl: { type: "string" } } },
      },
    },
  };
}
