import type { Commitment, CommitmentStatus } from "./contracts/types";
import type { WriteMethod } from "./contracts/codec";

export type Role = "requester" | "executor" | "other" | "visitor";

/** Case-insensitive comparison; requester and executor can never be the same address. */
export function roleOf(address: string | null, c: Pick<Commitment, "requester" | "executor">): Role {
  if (!address) return "visitor";
  const a = address.toLowerCase();
  if (a === c.requester.toLowerCase()) return "requester";
  if (a === c.executor.toLowerCase()) return "executor";
  return "other";
}

/**
 * Which writes the contract will accept for this status/role (STATE_MACHINE.md).
 * The UI hides the rest; the contract remains the authority.
 */
export function availableActions(status: CommitmentStatus, role: Role): WriteMethod[] {
  switch (status) {
    case "OPEN":
      return role === "executor" ? ["accept_commitment", "reject_commitment"] : role === "requester" ? ["cancel_commitment"] : [];
    case "ACCEPTED":
      return role === "executor" ? ["submit_delivery"] : [];
    case "SUBMITTED":
      return role === "requester" ? ["create_challenge", "close_uncontested"] : [];
    case "CHALLENGED":
      return role === "visitor" ? [] : ["adjudicate"];
    default:
      return [];
  }
}

export const RAIL_STEPS = ["Terms", "Accepted", "Delivery", "Dispute", "Adjudication"] as const;

/** Index of the current rail node and how the rail ended, for each status. */
export function railPosition(status: CommitmentStatus): { current: number; exit?: "REJECTED" | "CANCELLED" | "UNCONTESTED" } {
  switch (status) {
    case "OPEN": return { current: 1 };
    case "REJECTED": return { current: 1, exit: "REJECTED" };
    case "CANCELLED": return { current: 1, exit: "CANCELLED" };
    case "ACCEPTED": return { current: 2 };
    case "SUBMITTED": return { current: 3 };
    case "UNCONTESTED": return { current: 3, exit: "UNCONTESTED" };
    case "CHALLENGED": return { current: 4 };
    case "ADJUDICATED": return { current: 5 };
  }
}

export const STATUS_LABEL: Record<CommitmentStatus, string> = {
  OPEN: "Open",
  ACCEPTED: "Accepted",
  REJECTED: "Declined by executor",
  CANCELLED: "Withdrawn by requester",
  SUBMITTED: "Delivery submitted",
  CHALLENGED: "Challenged",
  UNCONTESTED: "Closed without adjudication",
  ADJUDICATED: "Adjudicated",
};
