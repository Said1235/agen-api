import type { TransactionFeeOptions, TransactionHashVariant } from "genlayer-js/types";
import { ADDRESS_RE } from "../config";
import { callArgs, type WriteCall } from "./codec";
import { ContractError, classifyError } from "./errors";
import { mergeLimits, type MergedLimits } from "./limits";
import { toPlain } from "./normalize";
import { parseAdjudication, parseChallenge, parseCommitment, parseSubmission } from "./parse";
import type { Adjudication, Challenge, Commitment, Submission } from "./types";

/** The subset of the GenLayerJS client the adapter uses (keeps it unit-testable). */
export interface ChainClient {
  readContract: (args: {
    address: `0x${string}`;
    functionName: string;
    args?: string[];
    transactionHashVariant?: TransactionHashVariant;
  }) => Promise<unknown>;
  writeContract: (args: {
    address: `0x${string}`;
    functionName: string;
    args?: string[];
    value?: bigint;
    fees?: TransactionFeeOptions;
  }) => Promise<unknown>;
  estimateTransactionFeesForWrite: (args: {
    address: `0x${string}`;
    functionName: string;
    args?: string[];
    value?: bigint;
  }) => Promise<{ distribution: unknown; feeValue: bigint; messageAllocations?: unknown }>;
}

export type Finality = "final" | "latest";
const VARIANT: Record<Finality, TransactionHashVariant> = {
  final: "latest-final" as unknown as TransactionHashVariant,
  latest: "latest-nonfinal" as unknown as TransactionHashVariant,
};

export interface FeeQuote {
  fees: TransactionFeeOptions;
  feeValue: bigint;
}

/**
 * The ONE place that knows method names, argument order, encoding, parsing and
 * error handling for the AgentRecall contract.
 */
export class AgentRecallAdapter {
  readonly address: `0x${string}`;

  constructor(
    address: string,
    private readonly reader: ChainClient,
    private readonly writer: ChainClient | null = null,
  ) {
    if (!ADDRESS_RE.test(address)) throw new Error("Invalid contract address");
    this.address = address as `0x${string}`;
  }

  // ---- reads -------------------------------------------------------------

  private async view(functionName: string, args: string[], finality: Finality): Promise<unknown> {
    try {
      const raw = await this.reader.readContract({
        address: this.address,
        functionName,
        args,
        transactionHashVariant: VARIANT[finality],
      });
      return toPlain(raw);
    } catch (e) {
      throw classifyError(e);
    }
  }

  /** `null` means "no such record" (NOT_FOUND); every other failure throws. */
  private async orNull<T>(p: Promise<T>): Promise<T | null> {
    try {
      return await p;
    } catch (e) {
      if (e instanceof ContractError && e.code === "NOT_FOUND") return null;
      throw e;
    }
  }

  async computeCommitmentId(requester: string, nonce: string): Promise<string> {
    const v = await this.view("compute_commitment_id", [requester.toLowerCase(), nonce], "latest");
    if (typeof v !== "string" || v.length === 0) throw new ContractError("UNKNOWN", "compute_commitment_id returned a non-string");
    return v;
  }

  async getLimits(): Promise<MergedLimits & { raw: Record<string, unknown> | null }> {
    const v = await this.view("get_limits", [], "latest");
    const raw = v && typeof v === "object" ? (v as Record<string, unknown>) : null;
    return { ...mergeLimits(raw), raw };
  }

  getCommitment(id: string, finality: Finality = "latest"): Promise<Commitment | null> {
    return this.orNull(this.view("get_commitment", [id], finality).then(parseCommitment));
  }
  getSubmission(id: string, finality: Finality = "latest"): Promise<Submission | null> {
    return this.orNull(this.view("get_submission", [id], finality).then(parseSubmission));
  }
  getChallenge(id: string, finality: Finality = "latest"): Promise<Challenge | null> {
    return this.orNull(this.view("get_challenge", [id], finality).then(parseChallenge));
  }
  getAdjudication(id: string, finality: Finality = "latest"): Promise<Adjudication | null> {
    return this.orNull(this.view("get_adjudication", [id], finality).then(parseAdjudication));
  }

  // ---- writes ------------------------------------------------------------

  private requireWriter(): ChainClient {
    if (!this.writer) throw new ContractError("UNKNOWN", "Connect a wallet before sending transactions.");
    return this.writer;
  }

  /** Estimate fees for exactly this call (Studio v0.123 requires fees on every write). */
  async estimateFees(call: WriteCall): Promise<FeeQuote> {
    const w = this.requireWriter();
    try {
      const est = await w.estimateTransactionFeesForWrite({
        address: this.address,
        functionName: call.method,
        args: callArgs(call),
        value: 0n,
      });
      const fees = { distribution: est.distribution, feeValue: est.feeValue } as TransactionFeeOptions;
      if (est.messageAllocations) fees.messageAllocations = est.messageAllocations as TransactionFeeOptions["messageAllocations"];
      return { fees, feeValue: est.feeValue };
    } catch (e) {
      throw classifyError(e);
    }
  }

  /** Sends the transaction and returns its hash. Never retries. */
  async submit(call: WriteCall, quote: FeeQuote): Promise<`0x${string}`> {
    const w = this.requireWriter();
    try {
      const hash = await w.writeContract({
        address: this.address,
        functionName: call.method,
        args: callArgs(call),
        value: 0n,
        fees: quote.fees,
      });
      if (typeof hash !== "string" || !/^0x[0-9a-fA-F]+$/.test(hash)) {
        throw new ContractError("UNKNOWN", "The SDK did not return a transaction hash.");
      }
      return hash as `0x${string}`;
    } catch (e) {
      throw classifyError(e);
    }
  }
}
