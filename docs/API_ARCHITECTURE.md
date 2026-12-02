# API architecture

```
Route Handlers  app/api/v1/**/route.ts        (Node runtime; thin: handle(handler))
      |
lib/server/http.ts      envelope, error mapping, CORS, body limit, request id
lib/server/handlers.ts  one function per endpoint
lib/server/prepare.ts   validate + encode + role/state checks
lib/server/relay.ts     strict validation of a signed transaction
lib/server/calldata.ts  GenVM calldata decoder (checked against the real SDK)
lib/server/chain.ts     read client, transaction lookup, raw forward
lib/server/openapi.ts   OpenAPI 3.1 document
      |
lib/contracts/*  lib/validation/*  lib/health.ts   (shared with the web app)
      |
genlayer-js 2.0.0 -> Studionet RPC -> AgentRecall V1
```

## Endpoints (`/api/v1`)

`GET /` · `GET /health[?deep=true]` · `GET /network` · `GET /contract[?verify=true]` · `GET /limits` · `POST /commitments/compute-id` · `GET /commitments/{id}[?finality&viewer]` · `GET /submissions/{id}` · `GET /challenges/{id}` · `GET /adjudications/{id}` · `GET /transactions/{hash}` · `POST /transactions/prepare` · `POST /transactions/relay` (off by default) · `GET /openapi.json`. Unknown paths return a JSON 404; wrong methods a JSON 405. There is no listing endpoint (the contract has none).

## Response format

`{ success, data, meta: { network: "studionet", chainId: 61999, requestId } }`, and on failure `{ success: false, error: { code, message, details? }, meta }`. 20 error codes with fixed HTTP statuses (documented at `/docs/errors`). The `requestId` ties a response to the server log; internals are never returned.

## Write flows

**Direct send (supported).** `POST /transactions/prepare` (validates against live limits, accepted evidence kinds, caller role and commitment status; JSON-encodes once; returns `args`, `argNames`, `idempotencyKey`) → caller estimates fees and `writeContract` with its own account → caller stores the hash → `GET /transactions/{hash}` until `finalized`. `sdk/agentcall.ts` implements `sendPrepared` (sends once, remembers the hash) and `waitForTransaction`.

**Relay (optional).** `POST /transactions/relay { signedTransaction }`: decode, require chain 61999, `to` = consensus contract, `addTransaction`, recipient = AgentRecall, sender = recovered signer, `userValue` 0, no messages, not leader-only, one of 8 methods with exact string args → `eth_sendRawTransaction` → 202 with the hash.

## Transaction semantics

`phase`: submitted, queued, consensus, decided, finalized, undetermined, canceled. `success` is true only for ACCEPTED/FINALIZED with `FINISHED_WITH_RETURN`; `finalized` only for FINALIZED. Codes `TRANSACTION_PENDING`, `CONSENSUS_UNDETERMINED`, `EXECUTION_FAILED` describe the view. A 404 right after sending means "not indexed yet": the docs and the SDK say never to re-send.

## Configuration

Environment only (`frontend/.env.example`): contract address, RPC URL, CORS origins, relay switch, body limit. Defaults serve the Studionet contract with no file.

## Portability

One build, two targets: Vercel (native Next.js, Node runtime, `maxDuration`) and VPS (`npm ci && npm run build && npm start`, PM2/systemd/nginx files in `deploy/`). No filesystem writes, no background work.
