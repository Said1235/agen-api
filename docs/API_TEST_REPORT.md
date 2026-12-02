# API test report

Date: 2026-11-26. Environment: Linux sandbox, Node 22.23.5, npm. **No browser, no wallet, and `studio.genlayer.com` does not resolve from here.** Results below are from a clean `npm ci`.

## What kind of test each one is

| Kind | Meaning | Where |
|---|---|---|
| **Unit / mocked** | Pure logic or a hand-made fake client | adapter, validation, health (mock client), tracking, recovery, persistence, config, routes, docs, openapi |
| **Local integration** | The **real genlayer-js 2.0.0 client** talking HTTP/JSON-RPC to a **local** server that speaks its wire format | `rpc-wire`, `calldata`, `relay`, `sdk`, `api` |
| **Production-build smoke** | `next start` of the production build over real HTTP against the local RPC, plus the runnable examples | `npm run smoke` |
| **Network** | Real Studionet | **none executed** |

## Commands and exact results

| Command | Result |
|---|---|
| `npm ci` | installed |
| `npm audit` | 0 vulnerabilities (with `overrides`: `ws ^8.23.1`, `cross-spawn ^7.1.0`) |
| `npm run typecheck` (strict, `noUncheckedIndexedAccess`) | pass |
| `npm run lint` (ESLint, Next core-web-vitals + typescript) | pass, 0 problems |
| `npm test` | 16 files, **156 tests pass** |
| `npm run build` (Next 16.4.6) | compiled; 26 static pages; all `/api/v1/*` handlers dynamic |
| `npm run smoke` | **30/30 checks pass** (13 pages, 404 page, OpenAPI, deep health, network, contract verify, limits, compute-id, commitment, prepare, 403 for wrong signer, transaction status, relay disabled, JSON 405, CORS, `examples/quickstart.mjs`, `examples/curl.sh`) |

## Coverage by file

| File | Tests | Covers |
|---|---|---|
| `api.test.ts` | 34 | Every endpoint over the real Route Handlers: envelope, CORS, invalid/empty/oversized JSON, deep health (pass, wrong chain, broken schema, different code, RPC down), contract verify, limits, compute-id, commitment (found, final/latest, viewer role, 404, 400, UNCONTESTED note), submission/challenge/adjudication, malformed contract response → 502 without stack text, RPC down → 503, transaction status (success needs decided AND returned value; ACCEPTED with error = failure; pending, undetermined, canceled; unknown → 404 with do-not-resend hint; EVM hash → receipt logs), `prepare` for all 8 methods (encoding once, derived id, existing id, roles, statuses, evidence kinds, bytes, adjudication pre-check/HASH_MISMATCH, unknown fields, `checkState:false`, RPC down), relay (disabled, forwards exact bytes, refuses invalid, maps nonce/funds, RPC down) |
| `relay.test.ts` | 17 | All 8 transactions produced by the **real SDK** pass with the right signer/method/args; negatives: malformed, other chain, plain transfer, other contract, spoofed sender, other recipient, `userValue`, leader-only, other method, wrong args, tampered signature; fee deposit as EVM value is accepted |
| `calldata.test.ts` | 3 | Decoder round trip; truncated/trailing/oversized input; decodes calldata from the real SDK (including CRLF, emoji, quotes) |
| `sdk.test.ts` | 4 | prepare → sign with the caller's own account (real client) → send once → retry reuses the hash → track to finalized; timeouts are not failures; accepted-with-error and undetermined; typed API errors |
| `openapi.test.ts` | 6 | Valid OpenAPI 3.1; documented endpoints and methods equal the implemented ones; unique operation ids; error enum equals server codes; every prepare example accepted by the endpoint; served as JSON |
| `docs.test.ts` | 8 | 15 sections; nav list equals pages; client code never imports server-only docs; every page renders; every `/api/v1` path in the docs exists in the spec; error codes documented; use cases cite real methods; no overclaiming |
| `contract-source.test.ts` | 8 | Parses the real `agent_recall.py`: methods, argument order, limit keys and values, vocabularies, wording |
| `rpc-wire.test.ts`, `health.test.ts`, `adapter.test.ts`, `tracking.test.ts`, `persistence.test.ts`, `recovery.test.ts`, `validation.test.ts`, `config.test.ts`, `routes.test.ts` | 60 | Wire path, deployment checks, adapter, success rule, UTF-8 limits (accents, emoji, CRLF), recovery round trip, address resolution, links |

## Verified examples

`examples/quickstart.mjs` and `examples/curl.sh` are executed by the smoke test. `examples/lifecycle.ts` is **type-checked only**: it needs funded Studio accounts and real fee estimation, which the local RPC cannot simulate. Its building blocks (`prepare`, `sendPrepared`, `waitForTransaction`) are covered by `sdk.test.ts` with a stand-in for fee estimation.

## Not executed (said plainly)

- Anything against the real Studionet: RPC reads, schema/source comparison (`gen_getContractCode`), `get_limits`, fee estimation, writes, finality, adjudication, the relay forwarding to the real RPC. **`npm run verify:rpc` fails from here with a DNS error.**
- A real Vercel deployment and a real VPS deployment (the configuration is provided and the Node production server is smoke-tested locally).
- Any browser: landing, docs portal and Scalar reference were only fetched as HTML (HTTP 200). No screenshots, no 360/390/768/1024/1440 px review, no keyboard/contrast/screen-reader check.
- MetaMask / wallet flows in the web app.
- Load or abuse testing; there is no rate limiter in the app (by design, see the security review).
