# Final quality audit

Date: 2026-11-25. Reviewed from five viewpoints (frontend architect, GenLayer integration, security, product design, first-time user) after the implementation, reading the whole project rather than the diff.

## Executive summary

The frontend matches the real contract's interface (checked by tests that parse the contract source), builds, type-checks, lints and passes 84 tests from a clean install. It now has a public website and a separate application, a deployment/RPC check, safer recovery handling and explained actions. **It has not been run in a browser, with a wallet, or against Studionet.** Those verifications are the main blocker and are listed below with the exact commands.

## What exists

| Area | Files | Responsibility |
|---|---|---|
| Contract boundary | `lib/contracts/{interface,codec,adapter,parse,limits,errors}.ts` | Only place that names methods, orders arguments, encodes, parses, classifies errors |
| Deployment check | `lib/health.ts`, `scripts/verify-connection.ts`, `components/DeploymentCheck.tsx` | RPC chain id, schema vs interface, `get_limits` |
| Wallet / network | `lib/genlayer/{client,wallet}.tsx` | Studionet client, chain add/switch, fresh chain check before every write |
| Transactions | `lib/transactions/*`, `lib/hooks.ts` | Fees, review, one submission, exact-hash tracking, resume, duplicate guard |
| Recovery | `lib/records/*`, `lib/recovery/package.ts`, `app/app/recovery` | Exact material, export/import, validation |
| Public site | `app/(site)/*`, `components/{Site,Page,ProductPreview}.tsx` | Landing, how it works, protocol, FAQ |
| App | `app/app/*`, `components/{DossierView,ActionPanel,...}.tsx` | Workspace, create, dossier, recovery |

## Tests and build

See `docs/TEST_REPORT.md`: typecheck, unused-locals check, lint, 84 tests and production build all pass; all 8 routes return 200 from `next start`. `verify:rpc` fails from the build sandbox only because the host does not resolve there.

## Contract and RPC verification

- Source inspected: `Said1235/Agentrecall-v1` at `eda9bb56d69424ecd960841432f4836d40a8b8f0` (contract unchanged since audit baseline `4c50da7`).
- The Studio explorer page for `0x7CD84d7c5075f55F76C15f80C9d0306C5a4F4225` shows one transaction, a deploy, FINALIZED, GenVM result SUCCESS, consensus Accepted, 20 validators. That shows a contract exists at this address on Studio. **It does not prove the code is AgentRecall V1.**
- **RPC not verified by me.** `studio.genlayer.com` does not resolve from my environment, and a plain GET to `/api` returned a client error (a JSON-RPC endpoint expects POST), which proves nothing. I did not claim otherwise. To close this: run `npm run verify:rpc`, or open `/app`, where the same check runs from the browser.

## Post-delivery correction

The owner ran the app and saw "Contract not configured": the contract address depended on a git-ignored `.env.local`. This was my defect (finding 14 in the initial audit). The address is now built in, with a safe override. The RPC itself is still unverified from my environment; only the client-to-RPC wiring was tested, against a local server.

## Findings

Fixed during this iteration: see `INITIAL_FRONTEND_AUDIT.md` (13 items, including three wrong `get_limits` keys, a wrong explorer path for transactions, and three lint errors). Found in this final review and fixed: the deployment check kept going after a wrong chain id (now stops); one test regex matched `refetch(` and falsely flagged it; the reason-code test over-matched hash domain names; two dead exported types removed.

### Contract observations (documented, not changed)

- AR-01: all criteria are evaluated; the UI says so on the challenge form, review dialog, dossier and protocol page.
- AR-02: `CHALLENGED` has no exit; stated in FAQ and protocol.
- AR-03: unbounded prompt size; the adjudicate panel warns above 12,000 bytes of saved material.
- AR-10: executors cannot discover commitments; the app offers a share link and says the contract cannot notify.
- The contract's own documents say real-consensus behaviour was unverified when written; the protocol page repeats this.

## Known limitations and open items

1. No browser, no screenshots, no responsive or accessibility audit was performed. Design intent (rail, tokens, 44 px targets, focus ring, reduced motion, landmarks, skip link, labelled fields) is implemented but unobserved.
2. MetaMask flows untested. `eth_chainId` is re-read before each write, but behaviour with a real wallet is unverified.
3. Fee estimation for `adjudicate` (LLM-driven) uses `estimateTransactionFeesForWrite`; accuracy on Studio is unverified. A failure surfaces as `FEES_MISSING` or a network error.
4. Shape of real `get_*` responses (Map vs object) is handled defensively but unconfirmed. Parsers throw on missing required fields.
5. `get_commitment` is polled every 8 s (latest) and 15 s (final) while a dossier is open.
6. Fonts come from Google Fonts at runtime (fallback stacks defined).
7. Transaction Kit not used (only 0.1.0 release candidates exist; Studionet support unverified).
8. Local-only discovery: the contract has no listing or events, so the saved list can be incomplete.

## Recommended next steps

1. `cd frontend && npm install && npm run verify:rpc` and report any FAIL line verbatim.
2. `npm run dev`, open `/app`, confirm the deployment check passes, connect MetaMask, switch to Studionet.
3. Create a commitment with a second wallet as executor and walk the whole lifecycle once, including one adjudication; keep the transaction hashes.
4. Inspect 360, 390, 768, 1024, 1440 px for overflow, and run a keyboard-only pass.
5. Decide AR-01 (keep E12) and AR-02 with the contract owner.
