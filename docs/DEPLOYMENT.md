# Deployment

One Next.js 16 application serves the API (`/api/v1`), the public website, the documentation (`/docs`) and the web app (`/app`). There is a single backend implementation. No database, queue or background process is required: the API is stateless and every request is short (adjudication is sent and then polled, never awaited).

Requirements: Node.js 22 (verified with 22.23.5; `engines` requires >= 20), npm.

## Environment

All optional; see `frontend/.env.example`. With no variables the app serves the Studionet contract `0x7CD84d7c5075f55F76C15f80C9d0306C5a4F4225`.

| Variable | Default | Notes |
|---|---|---|
| `AGENTCALL_CONTRACT_ADDRESS` | built-in | Invalid value disables contract calls. |
| `NEXT_PUBLIC_AGENTCALL_CONTRACT_ADDRESS` | built-in | Browser web app; inlined at build time. |
| `GENLAYER_RPC_URL` | `https://studio.genlayer.com/api` | `health?deep=true` verifies the chain id. |
| `AGENTCALL_CORS_ORIGINS` | `*` | Comma-separated origins. |
| `AGENTCALL_ENABLE_RELAY` | off | `true` enables `POST /transactions/relay`. |
| `AGENTCALL_MAX_BODY_BYTES` | 262144 | Request body limit. |

## Vercel

1. Import the repository, set **Root Directory** to `frontend`. Framework preset: Next.js (also set in `vercel.json`).
2. Add environment variables if you need to override defaults.
3. Deploy. Route Handlers run on the Node.js runtime (`export const runtime = "nodejs"`, `maxDuration = 30`).
4. Check: `curl https://<deployment>/api/v1/health?deep=true`.

Nothing writes to local disk and nothing needs a long-lived process, so it fits serverless. **Rate limiting:** an in-memory limiter would not be shared between invocations, so none is shipped. Use Vercel Firewall rate-limit rules. API keys or per-user quotas would need an external store (for example a Redis service); that dependency was deliberately not added.

## VPS

```bash
git clone https://github.com/Said1235/Agentcall.git /opt/agentcall
cd /opt/agentcall/frontend
npm ci
cp .env.example .env        # edit if needed
npm run build
npm start                   # http://127.0.0.1:3000
```

**PM2:** `pm2 start deploy/ecosystem.config.cjs && pm2 save && pm2 startup`.
**systemd:** copy `deploy/agentcall.service` to `/etc/systemd/system/`, create the `agentcall` user, then `systemctl enable --now agentcall`.
**HTTPS reverse proxy:** `deploy/nginx.conf` (with `limit_req`, body limit and `certbot --nginx`).

Health check for a load balancer or uptime monitor: `GET /api/v1/health` (shallow, no RPC) and, less often, `GET /api/v1/health?deep=true` (503 when RPC, schema, limits or source checks fail).

## Verifying a deployment

```bash
npm run verify:rpc                      # from a machine with internet access
curl -sS https://<host>/api/v1/health?deep=true
curl -sS "https://<host>/api/v1/contract?verify=true"
```

`npm run smoke` starts the production build against a local mock RPC and exercises every route and the runnable examples. It is a local test, not a network test.
