export type ContractErrorCode =
  | "NOT_FOUND" | "UNAUTHORIZED" | "INVALID_STATE" | "INVALID_INPUT" | "INVALID_JSON"
  | "INPUT_TOO_LARGE" | "DUPLICATE_ID" | "DUPLICATE_EVIDENCE" | "ALREADY_EXISTS"
  | "UNKNOWN_CRITERION" | "HASH_MISMATCH" | "LLM_ERROR"
  | "FEES_MISSING" | "USER_REJECTED" | "WALLET_PENDING" | "INSUFFICIENT_FUNDS" | "WRONG_CHAIN" | "NETWORK" | "UNKNOWN";

const MESSAGES: Record<ContractErrorCode, string> = {
  NOT_FOUND: "No record with this id exists on this contract.",
  UNAUTHORIZED: "This wallet is not allowed to do that on this commitment.",
  INVALID_STATE: "The commitment is not in a state that allows this. Refresh to see its current status.",
  INVALID_INPUT: "The contract rejected one of the inputs. Check every field.",
  INVALID_JSON: "The contract could not read a structured value. This is a bug in the app; the value was not sent as expected.",
  INPUT_TOO_LARGE: "An input is larger than the contract allows.",
  DUPLICATE_ID: "An id is used more than once.",
  DUPLICATE_EVIDENCE: "Two evidence items have the same kind and content.",
  ALREADY_EXISTS: "A commitment with this requester and nonce already exists.",
  UNKNOWN_CRITERION: "A disputed criterion does not belong to this commitment.",
  HASH_MISMATCH: "The material you supplied does not match what was originally submitted. Nothing was changed.",
  LLM_ERROR: "Could not be adjudicated this time. Nothing was saved. Try again later.",
  FEES_MISSING: "The network rejected the transaction because fee data was missing or zero. Nothing was sent. Try again.",
  USER_REJECTED: "You rejected the request in your wallet.",
  WALLET_PENDING: "Your wallet already has a pending request. Open it and respond.",
  INSUFFICIENT_FUNDS: "Not enough GEN in this wallet to pay the transaction fee.",
  WRONG_CHAIN: "Your wallet is not on Studionet.",
  NETWORK: "Could not reach the GenLayer RPC. Try again in a moment.",
  UNKNOWN: "Something went wrong.",
};

export class ContractError extends Error {
  constructor(
    public readonly code: ContractErrorCode,
    public readonly raw: string,
  ) {
    super(MESSAGES[code]);
    this.name = "ContractError";
  }
  /** Readable explanation plus the exact contract text when there is one. */
  get detail(): string {
    return this.raw && this.raw !== this.message ? this.raw : "";
  }
}

const EXPECTED_RE = /\[(EXPECTED|LLM_ERROR)\]\s*([A-Z_]+)?/;

export function errorText(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === "string") return err;
  try {
    return JSON.stringify(err);
  } catch {
    return String(err);
  }
}

export function classifyError(err: unknown): ContractError {
  if (err instanceof ContractError) return err;
  const raw = errorText(err);
  const code = (err as { code?: number } | null)?.code;
  if (code === 4001 || /user rejected|user denied|rejected the request/i.test(raw)) return new ContractError("USER_REJECTED", raw);
  if (code === -32002) return new ContractError("WALLET_PENDING", raw);
  if (/FeesDistributionMissing|FeeValueMustBeNonZero/i.test(raw)) return new ContractError("FEES_MISSING", raw);
  if (/insufficient funds|insufficient balance/i.test(raw)) return new ContractError("INSUFFICIENT_FUNDS", raw);
  if (/Wallet is on chain/i.test(raw)) return new ContractError("WRONG_CHAIN", raw);
  const m = EXPECTED_RE.exec(raw);
  if (m) {
    if (m[1] === "LLM_ERROR") return new ContractError("LLM_ERROR", raw);
    const c = m[2] as ContractErrorCode | undefined;
    if (c && c in MESSAGES) return new ContractError(c, raw);
  }
  if (/fetch|network|ECONN|timeout|Failed to/i.test(raw)) return new ContractError("NETWORK", raw);
  return new ContractError("UNKNOWN", raw);
}
