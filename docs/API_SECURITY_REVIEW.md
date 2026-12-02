# API security review

Scope: `frontend/lib/server`, `frontend/app/api`, `frontend/sdk`. Method: reading, targeted tests, dependency audit. No penetration test, no browser, no live network.

| Check | Result |
|---|---|
| Private keys or seed phrases requested, stored or logged | None. The server never signs. The SDK helper signs with a key the caller passes in-process. |
| Central signer / identity substitution | None. The relay requires `sender == recovered signer` and rejects forged senders (test). |
| Open proxy | No generic `/rpc`. The relay accepts one exact shape; plain transfers, other contracts, other methods, other chains, value to the contract, messages and leader-only execution are rejected (17 relay tests, using transactions made by the real SDK and hand-crafted negatives). |
| Relay default | Disabled. `RELAY_DISABLED` until `AGENTCALL_ENABLE_RELAY=true`. |
| Input handling | Body size limit before parsing, strict JSON, unknown fields rejected, ids and addresses validated, UTF-8 byte limits, no regex over untrusted data with backtracking risk in handlers. |
| Error exposure | Central mapping; only the contract's `[EXPECTED] …` rule text is forwarded; a malformed contract response becomes a generic 502; unknown errors a generic 500 (test asserts no stack/path text). |
| CORS | `*` by default for reads (no cookies or credentials); restrict with `AGENTCALL_CORS_ORIGINS` (test). |
| Caching | `no-store` on API responses. |
| SSRF | The only outbound URL is the configured RPC. Request data never selects a host. |
| Dependencies | `npm audit`: 0 vulnerabilities after overriding `ws` (>=8.23.1) and `cross-spawn` (>=7.1.0). `ws` is reachable only through viem's WebSocket transport, which is not used. |
| Replay / double send | The server never sends on its own. `idempotencyKey` and the SDK's `TxStore` prevent re-sending; the relay forwards the caller's own signed transaction (nonce is theirs). |
| Privacy | Everything submitted is public transaction data; stated in the docs and returned warnings. The API stores nothing. |

## Not provided, by design

- **Rate limiting and quotas.** Stateless app; an in-memory limiter is meaningless on Vercel. Use Vercel Firewall or nginx `limit_req` (`deploy/nginx.conf`). Without one, the API can be hammered and will call the RPC for each request.
- **API keys.** Would need an external store; not added.

## Residual risks

1. Relay and the live network: validated against transactions produced locally by the real SDK; **not** against the live Studio. A transaction shape the real network expects but the SDK did not produce here would be rejected (fail closed).
2. A malicious or misconfigured `GENLAYER_RPC_URL` can lie; `health?deep=true` checks chain id and schema but cannot detect a deliberately faithful-looking proxy.
3. Reads depend on the public RPC's availability and rate limits.
4. The contract's own limitations (AR-01..AR-04) are unchanged and documented to API users.
