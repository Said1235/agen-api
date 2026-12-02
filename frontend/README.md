# AgentCall

A non-custodial HTTP API (and web app) for the **AgentRecall V1** Intelligent Contract on GenLayer Studionet. Record a bilateral commitment, read records by id, get the exact arguments for every contract call, and track each transaction to finality. The API never holds or asks for keys: every participant signs with their own account.

```
contracts/agent_recall.py   the Intelligent Contract, unmodified (provenance: contracts/SOURCE.md)
contract-docs/              the contract's own documentation and audit, unmodified
frontend/                   Next.js 16: API (/api/v1), landing, docs (/docs), web app (/app)
deploy/                     PM2, systemd and nginx files
docs/                       API audit, architecture, security review, test report, deployment guide
```

## Run it

```bash
cd frontend
npm ci
npm run dev            # http://localhost:3000   (no .env needed)
npm run check          # typecheck, lint, tests, build, production smoke test
```

- Landing: `/` · Docs: `/docs` · Interactive reference: `/docs/api-reference` · OpenAPI 3.1: `/api/v1/openapi.json` · Web app: `/app`.

## API at a glance

| | |
|---|---|
| Status | `GET /api/v1/health[?deep=true]`, `/network`, `/contract[?verify=true]`, `/limits` |
| Records | `POST /commitments/compute-id`, `GET /commitments/{id}`, `/submissions/{id}`, `/challenges/{id}`, `/adjudications/{id}` |
| Writes | `POST /transactions/prepare` (validate + exact args), then sign and send with your own `genlayer-js` account; `GET /transactions/{hash}` to track; `POST /transactions/relay` (off by default) |

```bash
curl -sS "$BASE/api/v1/health?deep=true"
```

The contract has no listing and emits no events, so there is no endpoint that lists commitments.

## Deploy

Vercel (root directory `frontend`) or a VPS with `npm ci && npm run build && npm start`: see `docs/DEPLOYMENT.md`. Optional environment variables: `frontend/.env.example`.

## Verify the network connection (run this first, from a machine with internet access)

```bash
cd frontend && npm run verify:rpc
curl -sS "https://<your-host>/api/v1/health?deep=true"
```

## Status

Typecheck, lint, **156 tests**, the production build and a **30-check production smoke test** pass. Tests use the real `genlayer-js` 2.0.0 client against a **local** RPC. **Not verified in the build environment: the live Studionet RPC, real writes and adjudication, a Vercel/VPS deployment, and any browser rendering.** See `docs/API_TEST_REPORT.md` and `docs/API_SECURITY_REVIEW.md`.
