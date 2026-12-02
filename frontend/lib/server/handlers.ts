import { NETWORK, NETWORK_CHAIN_ID_HEX, OTHER_CHAINS, explorerAddressUrl, explorerTxUrl } from "../config";
import { VIEW_INTERFACE, WRITE_INTERFACE } from "../contracts/interface";
import { CONTRACT_PROVENANCE } from "../contracts/provenance";
import { availableActions, roleOf } from "../lifecycle";
import { checkId } from "../validation/validate";
import { verifyDeployment } from "../health";
import { adapter, describeTransaction, healthClient, requireContract, sendRawTransaction } from "./chain";
import { serverConfig } from "./env";
import { ApiError, readJson, type Ctx } from "./http";
import { METHOD_RULES, prepareCall } from "./prepare";
import { validateSignedTransaction } from "./relay";
import { address, asObject, bad, commitmentLikeId, rejectUnknown, str, TX_HASH_RE } from "./validate";

export const API_VERSION = "1.0.0";
type Out = Promise<{ data: unknown; status?: number }>;

const finality = (u: URL): "final" | "latest" => {
  const f = u.searchParams.get("finality") ?? "latest";
  if (f !== "latest" && f !== "final") bad("finality", "must be latest or final");
  return f;
};
const viewer = (u: URL): string => {
  const v = u.searchParams.get("viewer");
  return v ? address(v, "viewer") : "";
};

export async function index(): Out {
  return { data: { service: "agentcall-api", version: API_VERSION, openapi: "/api/v1/openapi.json", docs: "/docs" } };
}

export async function health({ url }: Ctx): Out {
  const cfg = serverConfig();
  const base = {
    status: "ok" as "ok" | "degraded",
    service: "agentcall-api",
    version: API_VERSION,
    network: { name: NETWORK.name, chainId: NETWORK.chainId, rpcUrl: cfg.rpcUrl },
    contract: cfg.contractAddress || null,
    contractAddressSource: cfg.contractAddressSource,
    relayEnabled: cfg.relayEnabled,
    deep: false,
    checks: [] as unknown[],
  };
  if (!cfg.contractAddress) return { data: { ...base, status: "degraded" }, status: 503 };
  if (url.searchParams.get("deep") !== "true") return { data: base };
  const checks = await verifyDeployment(healthClient(), cfg.contractAddress);
  const failed = checks.some((c) => c.status === "fail");
  return { data: { ...base, deep: true, status: failed ? "degraded" : "ok", checks }, status: failed ? 503 : 200 };
}

export async function network(): Out {
  const cfg = serverConfig();
  return {
    data: {
      name: NETWORK.name, chainId: NETWORK.chainId, chainIdHex: NETWORK_CHAIN_ID_HEX, rpcUrl: cfg.rpcUrl, officialRpcUrl: NETWORK.rpcUrl,
      explorerUrl: NETWORK.explorerUrl, currency: NETWORK.currency,
      notThese: OTHER_CHAINS,
      sdk: { package: "genlayer-js", version: "2.0.0", chain: "studionet" },
      note: "Writes require fees (Studio v0.123). Use chain id 61999 only.",
    },
  };
}

export async function contract({ url }: Ctx): Out {
  const addr = requireContract();
  const writes = Object.entries(WRITE_INTERFACE).map(([name, p]) => ({
    name, kind: "write", parameters: (p as readonly (readonly [string, string])[]).map((x) => x[0]),
    caller: METHOD_RULES[name as keyof typeof METHOD_RULES].caller, requiredStatus: METHOD_RULES[name as keyof typeof METHOD_RULES].from,
  }));
  const views = Object.entries(VIEW_INTERFACE).map(([name, p]) => ({ name, kind: "view", parameters: [...p] }));
  const data: Record<string, unknown> = {
    address: addr, explorerUrl: explorerAddressUrl(addr), network: NETWORK.name, chainId: NETWORK.chainId,
    interface: { writes, views }, provenance: CONTRACT_PROVENANCE,
    identity: "not verified (pass ?verify=true to compare the deployed schema and source with the audited ones)",
  };
  if (url.searchParams.get("verify") === "true") {
    const checks = await verifyDeployment(healthClient(), addr);
    data.verification = checks;
    data.identity = checks.some((c) => c.status === "fail") ? "mismatch or unreachable: see verification" : checks.some((c) => c.id === "code" && c.status === "pass") ? "schema and source match the audited contract" : "schema matches; deployed source could not be compared";
  }
  return { data };
}

export async function limits(): Out {
  const l = await adapter().getLimits();
  return { data: { limits: l.limits, source: l.fallbackKeys.length === 0 ? "contract" : "contract+documented", fallbackKeys: l.fallbackKeys, raw: l.raw } };
}

export async function computeId({ req }: Ctx): Out {
  const o = asObject(await readJson(req));
  rejectUnknown(o, ["requester", "nonce"], "body");
  const requester = address(str(o, "requester"), "requester");
  const nonce = str(o, "nonce");
  const err = checkId(nonce, "nonce", 64);
  if (err) bad("nonce", err);
  const id = await adapter().computeCommitmentId(requester, nonce);
  return { data: { commitmentId: id, requester, nonce, derivedBy: "contract view compute_commitment_id" } };
}

export async function getCommitment({ params, url }: Ctx): Out {
  const id = commitmentLikeId(params.commitmentId ?? "", "commitmentId");
  // Validate every query value BEFORE reading the chain.
  const fin = finality(url);
  const v = viewer(url);
  const c = await adapter().getCommitment(id, fin);
  if (!c) throw new ApiError("NOT_FOUND", "Commitment not found.");
  const role = roleOf(v || null, c);
  return {
    data: {
      commitment: c, finality: fin,
      ...(v ? { viewer: { address: v, role, availableActions: availableActions(c.status, role) } } : {}),
      note: c.status === "UNCONTESTED" ? "UNCONTESTED means the requester chose not to challenge. It is not a verified or fulfilled result." : undefined,
    },
  };
}

export async function getSubmission({ params, url }: Ctx): Out {
  const id = commitmentLikeId(params.submissionId ?? "", "submissionId");
  const s = await adapter().getSubmission(id, finality(url));
  if (!s) throw new ApiError("NOT_FOUND", "Submission not found.");
  return { data: { submission: s, note: "Only hashes and sizes are stored on-chain; nothing in this record has been verified." } };
}

export async function getChallenge({ params, url }: Ctx): Out {
  const id = commitmentLikeId(params.challengeId ?? "", "challengeId");
  const c = await adapter().getChallenge(id, finality(url));
  if (!c) throw new ApiError("NOT_FOUND", "Challenge not found.");
  return { data: { challenge: c, note: "Adjudication evaluates every criterion of the commitment, not only the disputed ones." } };
}

export async function getAdjudication({ params, url }: Ctx): Out {
  const id = commitmentLikeId(params.adjudicationId ?? "", "adjudicationId");
  const a = await adapter().getAdjudication(id, finality(url));
  if (!a) throw new ApiError("NOT_FOUND", "Adjudication not found.");
  return { data: { adjudication: a, finality: finality(url), note: "A recorded result of validator consensus on the submitted material. It is not proof of truth. INDETERMINATE is a valid result." } };
}

export async function getTransaction({ params }: Ctx): Out {
  const hash = params.transactionHash ?? "";
  if (!TX_HASH_RE.test(hash)) bad("transactionHash", "must be a 0x-prefixed 32-byte hash");
  const t = await describeTransaction(hash);
  const s = t.snapshot;
  // 200 for every known state; the body says whether it is final and whether it succeeded.
  return { data: { ...t, explorerUrl: explorerTxUrl(hash), success: s ? (s.phase === "finalized" || s.phase === "decided" ? s.success : s.phase === "undetermined" || s.phase === "canceled" ? false : null) : null,
    code: s ? (s.phase === "undetermined" ? "CONSENSUS_UNDETERMINED" : s.success === false ? "EXECUTION_FAILED" : !t.finalized ? "TRANSACTION_PENDING" : null) : null } };
}

export async function prepare({ req }: Ctx): Out {
  return { data: await prepareCall(await readJson(req)) };
}

export async function relay({ req }: Ctx): Out {
  const cfg = serverConfig();
  if (!cfg.relayEnabled) throw new ApiError("RELAY_DISABLED", "The signed-transaction relay is disabled on this deployment. Send transactions directly to the RPC with genlayer-js.");
  const o = asObject(await readJson(req));
  rejectUnknown(o, ["signedTransaction"], "body");
  const call = await validateSignedTransaction(o.signedTransaction, requireContract());
  const evmHash = await sendRawTransaction(o.signedTransaction as string);
  return {
    status: 202,
    data: {
      // On Studionet genlayer-js returns this same hash from writeContract (SDK: `if (chain.isStudio) return txHash`), so it is the tracking hash.
      transactionHash: evmHash, evmTransactionHash: evmHash, accepted: { signer: call.signer, method: call.method, nonce: call.nonce },
      next: `Poll GET /api/v1/transactions/${evmHash} until finalized. Do not send this transaction again.`,
    },
  };
}
