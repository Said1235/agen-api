import { createHash } from "node:crypto";
import { encodeCriteria, encodeEvidence, encodeIds, encodeKinds, callArgs, type WriteCall } from "../contracts/codec";
import { WRITE_INTERFACE, type WriteName } from "../contracts/interface";
import { DOCUMENTED_LIMITS } from "../contracts/limits";
import { EVIDENCE_KINDS, type CommitmentStatus, type EvidenceItem, type EvidenceKind, type Limits } from "../contracts/types";
import { availableActions, roleOf, type Role } from "../lifecycle";
import { utf8Bytes } from "../validation/bytes";
import { hasErrors, validateChallenge, validateCreate, validateDelivery } from "../validation/validate";
import { adapter, requireContract } from "./chain";
import { ApiError } from "./http";
import { NETWORK } from "../config";
import { address, asObject, bad, commitmentLikeId, issues, objList, rejectUnknown, str, strList } from "./validate";

export const METHOD_RULES: Record<WriteName, { caller: "requester" | "executor" | "anyone"; from: CommitmentStatus | null; to: CommitmentStatus }> = {
  create_commitment: { caller: "anyone", from: null, to: "OPEN" },
  accept_commitment: { caller: "executor", from: "OPEN", to: "ACCEPTED" },
  reject_commitment: { caller: "executor", from: "OPEN", to: "REJECTED" },
  cancel_commitment: { caller: "requester", from: "OPEN", to: "CANCELLED" },
  submit_delivery: { caller: "executor", from: "ACCEPTED", to: "SUBMITTED" },
  create_challenge: { caller: "requester", from: "SUBMITTED", to: "CHALLENGED" },
  close_uncontested: { caller: "requester", from: "SUBMITTED", to: "UNCONTESTED" },
  adjudicate: { caller: "anyone", from: "CHALLENGED", to: "ADJUDICATED" },
};

function evidence(o: Record<string, unknown>, key: string): EvidenceItem[] {
  return objList(o, key).map((x, i) => {
    rejectUnknown(x, ["id", "kind", "content"], `${key}[${i}]`);
    const kind = str(x, "kind");
    if (!(EVIDENCE_KINDS as readonly string[]).includes(kind)) bad(`${key}[${i}].kind`, `must be one of ${EVIDENCE_KINDS.join(", ")}`);
    return { id: str(x, "id"), kind: kind as EvidenceKind, content: str(x, "content") };
  });
}

export interface PreparedCall {
  method: WriteName;
  functionName: WriteName;
  contract: string;
  chainId: number;
  args: string[];
  argNames: string[];
  signer: { required: "requester" | "executor" | "anyone"; note: string };
  requiredStatus: CommitmentStatus | null;
  expectedStatusAfter: CommitmentStatus;
  derived: { commitmentId?: string };
  checks: { limits: "contract" | "documented"; state: "performed" | "skipped"; role: "performed" | "skipped" };
  warnings: string[];
  idempotencyKey: string;
}

/**
 * Validates a write request and returns the exact arguments to sign. Single source of truth for
 * encoding: structured arguments are JSON-encoded exactly once here. Nothing is sent or signed.
 */
export async function prepareCall(body: unknown): Promise<PreparedCall> {
  const o = asObject(body);
  rejectUnknown(o, ["method", "sender", "checkState", "params"], "body");
  const method = str(o, "method");
  if (!(method in WRITE_INTERFACE)) bad("method", `must be one of ${Object.keys(WRITE_INTERFACE).join(", ")}`);
  const name = method as WriteName;
  const sender = o.sender === undefined ? "" : address(str(o, "sender"), "sender");
  const checkState = o.checkState === undefined ? true : o.checkState === true || (o.checkState === false ? false : bad("checkState", "must be a boolean"));
  const p = asObject(o.params, "params");
  const rule = METHOD_RULES[name];
  const warnings: string[] = [];
  const contract = requireContract();
  const a = checkState ? adapter() : null;

  let limits: Limits = DOCUMENTED_LIMITS;
  let limitsSource: "contract" | "documented" = "documented";
  if (a) {
    const l = await a.getLimits();
    limits = l.limits;
    limitsSource = l.fallbackKeys.length === 0 ? "contract" : "documented";
  } else warnings.push("checkState is false: limits are the documented ones and nothing was checked against the chain.");

  let call: WriteCall;
  let role: Role = "visitor";
  let derivedId: string | undefined;
  let stateDone = false;

  if (name === "create_commitment") {
    rejectUnknown(p, ["nonce", "executor", "description", "criteria", "acceptedEvidenceKinds"], "params");
    const criteria = objList(p, "criteria").map((c, i) => { rejectUnknown(c, ["id", "text"], `criteria[${i}]`); return { id: str(c, "id"), text: str(c, "text") }; });
    const kinds = strList(p, "acceptedEvidenceKinds").map((k) => (EVIDENCE_KINDS as readonly string[]).includes(k) ? (k as EvidenceKind) : bad("acceptedEvidenceKinds", `unknown kind ${k}`));
    const executor = address(str(p, "executor"), "params.executor");
    const e = validateCreate({ requester: sender, executor, nonce: str(p, "nonce"), description: str(p, "description"), criteria, kinds }, limits);
    if (hasErrors(e)) throw new ApiError("VALIDATION_ERROR", "The commitment is not valid.", issues(e));
    if (!sender) warnings.push("sender was not given: requester/executor separation and the derived commitment id were not checked.");
    call = { method: name, nonce: str(p, "nonce"), executor, description: str(p, "description"), criteriaJson: encodeCriteria(criteria), kindsJson: encodeKinds(kinds) };
    if (a && sender) {
      derivedId = await a.computeCommitmentId(sender, str(p, "nonce"));
      if (await a.getCommitment(derivedId)) throw new ApiError("INVALID_STATE", "A commitment with this requester and nonce already exists. Use a new nonce.");
      stateDone = true;
    }
  } else {
    const commitmentId = commitmentLikeId(str(p, "commitmentId"), "params.commitmentId");
    const simple = ["accept_commitment", "reject_commitment", "cancel_commitment", "close_uncontested"];
    let commitment = null as Awaited<ReturnType<NonNullable<typeof a>["getCommitment"]>>;
    if (a) {
      commitment = await a.getCommitment(commitmentId);
      if (!commitment) throw new ApiError("NOT_FOUND", "No commitment with this id exists on this contract.");
      if (sender) role = roleOf(sender, commitment);
      stateDone = true;
    }
    if (simple.includes(name)) {
      rejectUnknown(p, ["commitmentId"], "params");
      call = { method: name as "accept_commitment", commitmentId };
    } else if (name === "submit_delivery") {
      rejectUnknown(p, ["commitmentId", "content", "evidence"], "params");
      const items = evidence(p, "evidence");
      const kinds = commitment?.acceptedEvidenceKinds ?? EVIDENCE_KINDS;
      const e = validateDelivery(str(p, "content"), items, kinds, limits);
      if (hasErrors(e)) throw new ApiError("VALIDATION_ERROR", "The delivery is not valid.", issues(e));
      call = { method: name, commitmentId, content: str(p, "content"), evidenceJson: encodeEvidence(items) };
    } else if (name === "create_challenge") {
      rejectUnknown(p, ["commitmentId", "statement", "disputedCriterionIds", "evidence"], "params");
      const disputed = strList(p, "disputedCriterionIds");
      const items = evidence(p, "evidence");
      const known = commitment ? commitment.criteria.map((c) => c.id) : disputed;
      const e = validateChallenge(str(p, "statement"), disputed, known, items, limits);
      if (hasErrors(e)) throw new ApiError("VALIDATION_ERROR", "The challenge is not valid.", issues(e));
      call = { method: name, commitmentId, statement: str(p, "statement"), disputedIdsJson: encodeIds(disputed), challengeEvidenceJson: encodeEvidence(items) };
    } else {
      rejectUnknown(p, ["commitmentId", "content", "evidence", "challengeStatement", "disputedCriterionIds", "challengeEvidence"], "params");
      const items = evidence(p, "evidence");
      const chItems = evidence(p, "challengeEvidence");
      const disputed = strList(p, "disputedCriterionIds");
      const e1 = validateDelivery(str(p, "content"), items, commitment?.acceptedEvidenceKinds ?? EVIDENCE_KINDS, limits);
      const e2 = validateChallenge(str(p, "challengeStatement"), disputed, commitment ? commitment.criteria.map((c) => c.id) : disputed, chItems, limits);
      if (hasErrors(e1) || hasErrors(e2)) throw new ApiError("VALIDATION_ERROR", "The adjudication material is not valid.", [...issues(e1), ...issues(e2)]);
      if (a && commitment) {
        // Cheap, honest pre-check of the original material against the on-chain metadata. The contract still verifies the hashes.
        const [sub, ch] = await Promise.all([a.getSubmission(commitment.submissionId), a.getChallenge(commitment.challengeId)]);
        const problems: string[] = [];
        if (sub && utf8Bytes(str(p, "content")) !== sub.contentBytes) problems.push("content size differs from the committed delivery");
        if (sub && items.length !== sub.evidenceCount) problems.push("evidence item count differs from the committed delivery");
        if (ch && str(p, "challengeStatement") !== ch.statement) problems.push("challengeStatement differs from the on-chain statement");
        if (ch && [...disputed].sort().join("|") !== [...ch.disputedCriterionIds].sort().join("|")) problems.push("disputedCriterionIds differ from the on-chain ones");
        if (ch && chItems.length !== ch.evidenceCount) problems.push("challengeEvidence item count differs from the on-chain challenge");
        if (problems.length > 0) throw new ApiError("HASH_MISMATCH", "The supplied material does not match what was committed on-chain. The adjudication would fail.", problems.map((m) => ({ path: "params", message: m })));
      }
      call = { method: name, commitmentId, content: str(p, "content"), evidenceJson: encodeEvidence(items), statement: str(p, "challengeStatement"), disputedIdsJson: encodeIds(disputed), challengeEvidenceJson: encodeEvidence(chItems) };
      warnings.push("Send exactly these strings. Any change (whitespace, ordering, line endings) will fail the hash check.");
    }
    if (commitment) {
      if (rule.from && commitment.status !== rule.from) throw new ApiError("INVALID_STATE", `The commitment is ${commitment.status}; ${name} requires ${rule.from}.`);
      if (sender && rule.caller !== "anyone" && role !== rule.caller) throw new ApiError("FORBIDDEN", `Only the ${rule.caller} can call ${name}; ${sender} is ${role === "other" ? "neither party" : role}.`);
      if (!sender) warnings.push("sender was not given: the caller's role was not checked.");
      if (!availableActions(commitment.status, role === "visitor" ? "other" : role).includes(name) && sender) throw new ApiError("FORBIDDEN", `${name} is not available to this sender in state ${commitment.status}.`);
    }
  }

  const args = callArgs(call);
  const idempotencyKey = createHash("sha256").update([name, sender.toLowerCase(), ...args].join("\u0000"), "utf8").digest("hex");
  return {
    method: name, functionName: name, contract, chainId: NETWORK.chainId, args,
    argNames: WRITE_INTERFACE[name].map((x) => x[0]),
    signer: { required: rule.caller, note: "Sign with the wallet or account that holds this role. The contract identifies participants by the transaction sender." },
    requiredStatus: rule.from, expectedStatusAfter: rule.to,
    derived: derivedId ? { commitmentId: derivedId } : {},
    checks: { limits: limitsSource, state: stateDone ? "performed" : "skipped", role: sender && stateDone && name !== "create_commitment" ? "performed" : "skipped" },
    warnings, idempotencyKey,
  };
}
