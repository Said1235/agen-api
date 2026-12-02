# Initial frontend audit

Audited: the application delivered earlier in this project (Next.js 16, 71 files, routes `/`, `/new`, `/c/[id]`), before this iteration's changes. Method: reading the source, running the checks, and comparing with the real contract (commit `eda9bb56…`). The previous description ("reportedly…") was checked against the code: it was accurate on stack, wallet flow, fees, tracking, recovery and local persistence.

| # | Severity | Where | What it did | Expected | Correction |
|---|---|---|---|---|---|
| 1 | High | `lib/contracts/limits.ts` | `get_limits` keys were **guessed** (candidate names). `max_id_len`, `max_nonce_len`, `max_challenge_evidence_items` were not in the candidate list, so three limits silently used fallbacks. | Use the real key names | Exact keys pinned in `lib/contracts/interface.ts`; test parses the contract source (`contract-source.test.ts`). |
| 2 | Medium | `lib/config.ts` `explorerTxUrl` | Linked transactions as `/transactions/<hash>`. The live explorer uses `/tx/<hash>`. | Working explorer links | Changed to `/tx/`. |
| 3 | Medium | `lib/contracts/codec.ts` | Argument order was written by hand in a `switch`, matched to the docs only by a unit test written from the same docs. | Order checked against the contract itself | `callArgs` now reads `WRITE_INTERFACE`; a test parses the real contract and compares names and order. |
| 4 | Medium | wallet / hooks | Executor and requester addresses were sent as typed. Mixed-case input could hit a checksum check in `Address(...)` (unverified). | One safe form | Lowercased at the adapter boundary (same bytes). |
| 5 | Medium | routing | A single mixed layout; no public site; app at `/`, `/new`, `/c/[id]`. | Separate public site and app | Restructured (see `PRODUCT_AND_INFORMATION_ARCHITECTURE.md`). |
| 6 | Medium | tooling | No linter. | Lint passes | ESLint (Next flat config) added; it found three real `set-state-in-effect` problems, fixed. |
| 7 | Medium | `app/page.tsx` | Saved records were read from `localStorage` in an effect, a hydration-sensitive pattern. | `useSyncExternalStore` | `lib/records/useRecords.ts`. |
| 8 | Low | `lib/contracts/errors.ts` | `FeesDistributionMissing` / `FeeValueMustBeNonZero` fell into `UNKNOWN`. | Clear message | New `FEES_MISSING`. |
| 9 | Low | `RecoveryControls` | No size guard before reading an imported file. | Bounded input | 2 MB guard before parsing. |
| 10 | Low | UX | No explanation of who/what/undo/cost per action; transaction technical details always visible or absent; no shareable link. | Explained actions, optional details | Facts block in every review dialog; expandable technical details; copy-link control. |
| 11 | Low | validation | `isBlank` uses JS `trim()`; the contract uses Python `strip()`. They differ for a text made only of U+FEFF (JS rejects, Python accepts). | Documented | Left as is: the frontend is stricter, never looser. |
| 12 | Info | adjudicate | Fee estimation uses `estimateTransactionFeesForWrite`; for an LLM-driven write its accuracy is unverified. | Verify on Studio | Listed as unverified. |
| 14 | **High** | `lib/config.ts`, `ConfigNotice` | The contract address came **only** from `NEXT_PUBLIC_AGENTCALL_CONTRACT_ADDRESS` in `.env.local`, which is git-ignored. A fresh clone, a GitHub checkout or a hosted deploy without that variable showed "Contract not configured" and disabled everything. Found by the owner after delivery; my docs said to copy `.env.example` but the app should not depend on it. | Works with no configuration | The deployed Studionet address is the built-in default in `lib/config.ts` (single place). The variable only overrides it; an invalid override shows an error and never falls back silently. Tests cover default, override, invalid, and the no-env case. |
| 13 | Info | whole app | Never rendered in a browser; never run against the network. | Browser and live checks | Still not possible in this environment (see final audit). |

Preserved unchanged: wallet/chain handling, fee review, transaction tracking by exact hash, duplicate-submission guard, recovery format (v1), validation.
