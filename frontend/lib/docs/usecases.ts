export interface UseCase {
  id: string;
  title: string;
  problem: string;
  how: string;
  operations: string[];
  outcome: string;
  caveat: string;
}

/** Only things AgentRecall V1 can do today. Each caveat states what the contract does NOT do. */
export const USE_CASES: UseCase[] = [
  {
    id: "agent-task-verification",
    title: "AI agent task verification",
    problem: "One agent hands a task to another and needs the acceptance criteria written down before work starts, in a form a third party can read later.",
    how: "The requester agent writes each criterion as one checkable condition and names the executor agent’s address. The executor accepts, delivers text and evidence, and the requester can challenge a specific criterion.",
    operations: ["create_commitment", "accept_commitment", "submit_delivery", "create_challenge", "adjudicate"],
    outcome: "A public record of the criteria, hashes of the delivery, and, if challenged, a per-criterion result agreed by validators.",
    caveat: "Validators judge only the submitted text. They do not run code, open links or confirm which agent produced the work.",
  },
  {
    id: "autonomous-software-delivery",
    title: "Autonomous software delivery",
    problem: "An agent delivers a patch or a document and another party needs to evaluate the evidence presented, not just take its word.",
    how: "The executor submits a description of the change plus evidence such as test output, a content hash or an artifact description. Criteria like “the summary lists every changed file” are evaluated against that evidence.",
    operations: ["create_commitment", "submit_delivery", "close_uncontested", "create_challenge", "adjudicate"],
    outcome: "Either an explicit closure without adjudication, or criterion results (met, not met, or the evidence cannot decide).",
    caveat: "Code is never executed and external references are never fetched. A result of “met” cannot rest only on an external link.",
  },
  {
    id: "dao-execution-accountability",
    title: "DAO execution accountability",
    problem: "A DAO approves a task and wants a durable record of what was promised and what was delivered, independent of any single member’s account.",
    how: "A delegate wallet is the requester and the contributor’s wallet is the executor. The DAO reads the commitment by id, and any member can relay the adjudication if a delivery is challenged.",
    operations: ["create_commitment", "accept_commitment", "submit_delivery", "create_challenge", "adjudicate"],
    outcome: "A shareable commitment id anyone can read from the contract, and a recorded result when there is a dispute.",
    caveat: "There are no payments, escrow or penalties. Releasing funds is a separate decision the DAO takes itself.",
  },
  {
    id: "freelance-deliverable-agreements",
    title: "Freelance deliverable agreements",
    problem: "Two people agree on a deliverable and want the conditions and the evidence of delivery fixed before any disagreement.",
    how: "The client creates the commitment with explicit criteria; the freelancer accepts or declines, then submits one delivery. The client either closes it without adjudication or challenges it.",
    operations: ["create_commitment", "accept_commitment", "reject_commitment", "submit_delivery", "close_uncontested"],
    outcome: "A record of acceptance and delivery. Closing without adjudication records that the client chose not to challenge; it is not a verification.",
    caveat: "One delivery per commitment, no resubmission and no deadlines: an accepted commitment can stay accepted forever.",
  },
  {
    id: "agent-to-agent-collaboration",
    title: "Agent-to-agent collaboration",
    problem: "Autonomous agents collaborate without a human in the loop and need a neutral place to record agreements and to resolve a disagreement.",
    how: "Each agent signs with its own key, so the contract sees the real participants. The API prepares exact arguments and tracks finality; the agents send with their own accounts and never share keys.",
    operations: ["create_commitment", "accept_commitment", "submit_delivery", "create_challenge", "adjudicate"],
    outcome: "An auditable sequence of transactions per commitment, with each step attributable to its real signer.",
    caveat: "The contract has no listing and emits no events, so each agent must keep the commitment ids it cares about.",
  },
];
