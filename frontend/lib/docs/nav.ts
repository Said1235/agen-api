/**
 * Client-safe navigation metadata for the docs portal. The page BODIES live in pages.tsx (server only,
 * they read example files with node:fs). tests/docs.test.ts keeps the two in sync.
 */
export interface DocMeta { slug: string; title: string; group: string; summary: string }

export const DOC_GROUPS = ["Start", "Concepts", "Reference", "Guides"] as const;

export const DOC_NAV: DocMeta[] = [
  { slug: "introduction", title: "Introduction", group: "Start", summary: "What the AgentCall API is, and what it is not." },
  { slug: "quickstart", title: "Quickstart", group: "Start", summary: "Read, prepare and track in five minutes." },
  { slug: "installation", title: "Installation", group: "Start", summary: "Use a hosted API or run your own on Vercel or a VPS." },
  { slug: "authentication", title: "Authentication and signing model", group: "Concepts", summary: "Why the API never signs, and how writes work." },
  { slug: "network", title: "Network configuration", group: "Concepts", summary: "Studionet only." },
  { slug: "commitments", title: "Commitments", group: "Reference", summary: "Ids, statuses, roles and creation." },
  { slug: "deliveries", title: "Deliveries", group: "Reference", summary: "Submission and evidence rules." },
  { slug: "challenges", title: "Challenges", group: "Reference", summary: "Challenge or close without adjudication." },
  { slug: "adjudications", title: "Adjudications", group: "Reference", summary: "Relay, results and what they mean." },
  { slug: "transactions", title: "Transactions and finality", group: "Reference", summary: "Prepare, send, track, and never double-send." },
  { slug: "errors", title: "Errors", group: "Reference", summary: "One envelope, stable codes." },
  { slug: "limits", title: "Contract limits", group: "Reference", summary: "Measured in UTF-8 bytes." },
  { slug: "security", title: "Security and limitations", group: "Guides", summary: "What is protected, and what is not." },
  { slug: "examples", title: "Examples and integrations", group: "Guides", summary: "Runnable code, taken from the repository." },
  { slug: "use-cases", title: "Use cases", group: "Guides", summary: "What you can build today." },
];
