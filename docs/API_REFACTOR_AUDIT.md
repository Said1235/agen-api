# API refactor audit

Date: 2026-11-26. Scope: the repository as of commit `7da28f9` (frontend + contract), before the API work. Method: reading the code, following a write from the UI down to the contract, running the real `genlayer-js` 2.0.0 client against a local RPC to observe what it sends, and running the checks. Nothing below was verified against the live Studionet RPC (not reachable from the build environment).

## 1. Architecture before

A single Next.js 16 app: public site, `/app` web application, and a browser-side contract layer (`lib/contracts/*`, `lib/genlayer/*`, `lib/transactions/*`). No server code. Every contract call was made from the user's browser with their wallet. Contract address from a built-in default (`lib/config.ts`).

## 2. What was reused (unchanged logic, now also running on the server)

| Module | Reused for |
|---|---|
| `lib/contracts/interface.ts`, `codec.ts` | Exact method names, argument order, single JSON encoding |
| `lib/contracts/adapter.ts` (`AgentRecallAdapter`) | All reads through the real SDK |
| `lib/contracts/parse.ts`, `normalize.ts`, `limits.ts`, `errors.ts` | Strict parsing, live limits, error classification |
| `lib/validation/*` | UTF-8 byte limits and field rules for `prepare` |
| `lib/lifecycle.ts` | Roles and available writes |
| `lib/health.ts` | Deployment check behind `/health?deep=true` and `/contract?verify=true` |
| `lib/transactions/track.ts` (`snapshotOf`) | Success rule: decided status AND `FINISHED_WITH_RETURN` |

Verified against the contract source by tests that parse `contracts/agent_recall.py` (8 writes, 6 views, argument order, limit keys, vocabularies).

## 3. Problems found

| # | Severity | Finding | Resolution |
|---|---|---|---|
| 1 | High | Relay design assumed EVM `value` = 0. The real SDK sends the **fee deposit as the EVM value** (Studio v0.123). Found by validating transactions produced by the real client. | Rule is `userValue == 0`; EVM value allowed. |
| 2 | High | A `leaderOnly` transaction skips validator consensus. Not considered in the first design. | Relay rejects `leaderOnly`. |
| 3 | Medium | `snapshotOf` read only `txExecutionResultName`; Studio payloads carry the number. A finalized success reported an empty result name. | Derived from `txExecutionResult` (same map as the SDK). |
| 4 | Medium | Docs navigation (client component) imported docs content that uses `node:fs`; production build failed (Turbopack). | Client-safe `lib/docs/nav.ts`; a test keeps it in sync and forbids the import. |
| 5 | Medium | Dependency audit: `ws` (DoS, via viem) and `cross-spawn` flagged. | `overrides` to `ws ^8.23.1`, `cross-spawn ^7.1.0`; `npm audit`: 0. |
| 6 | Low | `GET /commitments/{id}` validated `viewer` after the chain read. | Query validated first. |
| 7 | Low | Catch-all route typing (`params` arrays) failed Next's type check. | `handle` accepts `string | string[]`. |
| 8 | Info | Contract address config was browser-only (`NEXT_PUBLIC_*`). | Server reads `AGENTCALL_CONTRACT_ADDRESS` first. |

## 4. Dependencies and compatibility

Next 16.4.6, React 19.3.1, `genlayer-js` 2.0.0 (exact), viem 2.58.6, `@scalar/api-reference-react` 0.9.98 (peer React 18/19; production build verified; it is a large dependency), `@scalar/openapi-parser` (dev, spec validation), Node 22.23.5. Vercel and VPS: no persistent state, no background process, Node runtime, `maxDuration = 30`. **A real Vercel deployment was not performed.**

## 5. Real GenLayer integration (observed by running the SDK locally)

- Local-account `writeContract` = a legacy EVM transaction, chain id 61999, to the Studionet consensus contract `0xb7278A61aa25c888815aFC32Ad3cC52fF24fE575`, calling `addTransaction(struct)`. The struct carries `sender`, `recipient`, `numOfInitialValidators`, `maxRotations`, `validUntil`, `saltNonce`, `userValue`, `feesDistribution`, `txCalldata`, `messageAllocations`.
- `txCalldata = RLP([calldata, leaderOnly])`; calldata is a map `{ "": method, "args": [...] }` (ULEB128-tagged GenVM calldata).
- On Studio the SDK returns the EVM hash from `writeContract` (`if (chain.isStudio) return txHash`); `getTransaction` uses `eth_getTransactionByHash`.
- The SDK's own chain guard is skipped for Studio chains; `client.connect()` installs a MetaMask Snap. Neither is used.
- Contract identity: the Studio explorer shows a finalized deploy at `0x7CD84d7c…4225`. The deployed **source** can be compared through `gen_getContractCode` (implemented in `/health?deep=true` and `/contract?verify=true`) but that comparison was not run against the real network.

## 6. Authorization model

The contract uses `gl.message.sender_address`. A central signer would make every participant one account, so the API holds no keys and never signs (decision below).

## 7. Decisions

| Decision | Why |
|---|---|
| No custodial signer | Would destroy the contract's identity model and require holding keys. |
| `prepare` is the single source of encoding | Callers cannot get argument order or JSON encoding wrong; role/status/limits are checked first. |
| Direct send with the caller's own `genlayer-js` account is the supported write path | Tested end to end with the real client against a local RPC. |
| Validating relay, off by default | Only `eth_sendRawTransaction` needs policy; accepts one exact transaction shape. Unverified on the live network. |
| No generic `/rpc` proxy | Cannot be made safe, and the SDK's full method set on the live network could not be verified. |
| No database, queue or in-memory rate limiter | Stateless fits Vercel; quotas belong to the platform. |
| Adjudication is send-then-poll | Never holds an HTTP request open. |
| Scalar for the reference | Compatible with React 19 and Next 16 (build verified). The OpenAPI file is the source; the reference is generated from it. |
| Docs read runnable examples from files | Snippets cannot drift from tested code. |
