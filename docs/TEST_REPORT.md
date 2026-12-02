# Test report

Date: 2026-11-25. Environment: Linux sandbox, Node 22.23.5, npm, **no browser, no wallet, DNS egress limited to package registries and github.com** (`studio.genlayer.com` does not resolve from here).

## Commands executed (from a clean `npm ci`) and exact results

| Command | Result |
|---|---|
| `npm ci` | installed; `npm audit --omit=dev`: found 0 vulnerabilities |
| `npm run typecheck` (`tsc --noEmit`, strict + `noUncheckedIndexedAccess`) | pass |
| `npx tsc --noEmit --noUnusedLocals --noUnusedParameters` | pass |
| `npm run lint` (ESLint, `eslint-config-next` core-web-vitals + typescript) | pass, 0 problems |
| `npm test` (vitest) | 10 files, **84 tests pass** |
| `npm run build` (Next 16.4.6) | compiled; routes `/`, `/how-it-works`, `/protocol`, `/faq`, `/app`, `/app/create`, `/app/recovery`, `/app/commitments/[id]` |
| `next start` + `curl` on all routes | 200 on all 8 routes (the dynamic route with an arbitrary id too), 404 on an unknown path |
| `npm run verify:rpc` | **FAIL from this sandbox**: `fetch failed` (DNS). The script itself runs and reports correctly. It must be run from a machine with internet access. |

## What the 75 tests cover

- `contract-source`: parses the **real contract**: 8 writes + 6 views, parameter names and order, `get_limits` keys, limit constants, status/kind/outcome vocabularies, reason-code and limitation wording, schema version, evaluation of every criterion (E12).
- `health`: deployment verification with a mock client: pass; wrong chain stops; unreachable RPC; no contract at address; changed argument order or missing method; unknown or payable methods; limits keys and values.
- `adapter`: argument order for every write, JSON encoded once, Map normalisation, strict parsers, NOT_FOUND vs other errors, fees sent with every write, no retry, no write without wallet client.
- `tracking`: ACCEPTED is not success, ACCEPTED with execution error is a failure, FINALIZED, UNDETERMINED, retry until indexed, one exact hash, timeout is not failure, decided is not terminal.
- `persistence`: byte-for-byte round trip (CRLF, emoji, trailing spaces) through registry and recovery file, corrupted/unsupported bundles, per-contract records, duplicate-submission guard across reload, release on failure or finalization, error classification (fees, wallet, network, funds), UTF-8 limits.
- `validation`, `recovery`, `config`, `routes`: field rules, roles and the transition table, network constants vs the SDK chain, every internal link resolves to a route, no legacy routes, no third-party calls.

## Connection checks (added after the owner reported "Contract not configured")

- `tests/config.test.ts`: the built-in default is a valid EIP-55 address; missing/empty/blank env uses it; a valid override is used; an invalid override is **not** replaced by the default; with no env at all the app is configured.
- Build with no `.env*` file anywhere: `/app`, `/app/create`, `/app/recovery`, `/app/commitments/[id]` contain neither "Contract not configured" nor "Invalid contract address"; the default address is inlined in the client bundle. Build with `NEXT_PUBLIC_AGENTCALL_CONTRACT_ADDRESS=0x123`: the error is shown.
- `tests/rpc-wire.test.ts`: the **real genlayer-js 2.0.0 client** talks to a local JSON-RPC server using the SDK's actual wire format (`eth_chainId`, `gen_getContractSchema` with the configured address, `gen_call` read with `type: "read"` and `to` = contract). Checks: chain id and schema/interface pass; the `get_limits` read is sent to the right address; a wrong chain id stops the check; an unreachable endpoint fails. This proves the client wiring. It does **not** prove what the real Studio RPC answers.

## Not executed (said plainly)

- Anything against the live network: RPC reads, schema comparison, `get_limits`, writes, fees, finalization, undetermined or failed consensus.
- MetaMask or any wallet: connect, switch, account/chain change, rejection, funds.
- Any browser: no rendering, no screenshots, no responsive, keyboard, contrast or hydration inspection, no console review. (`curl` returning HTML is not visual verification.)
- Component/DOM tests (no jsdom), end-to-end flows, reload while a transaction is pending in a browser, overlapping writes from a real wallet.
- Lifecycle end to end and unauthorised-action journeys against the contract. These are covered only by unit tests of the role/transition logic and by the contract's own (unexecuted-here) suites.
