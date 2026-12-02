# Frontend security review

Scope: the `frontend/` source. Method: reading, grep checks, automated tests. No penetration test, no browser, no network.

| Check | Result |
|---|---|
| Private keys / seed phrases requested or stored | None. Signing is delegated to the wallet. Only the injected EIP-1193 provider is used. |
| Secrets in `NEXT_PUBLIC_*` | The only one is the contract address, which is public. |
| Unsafe HTML / `eval` / `innerHTML` | None (grep). All text is rendered by React. |
| External links | All `target="_blank"` links carry `rel="noreferrer"`. |
| Third-party data flows | No analytics, beacons or `fetch` in the app code (test `routes.test.ts`). The only network calls are GenLayer RPC through the SDK. Fonts load from Google Fonts in the browser (a third party sees the visitor's IP). |
| Recovery file import | Size guard (2 MB), JSON parse in try/catch, strict shape, chain id, contract address, limit and evidence-shape validation. Imported text is never executed. |
| Untrusted local data | `localStorage` is parsed without schema validation on read. Tampering is self-inflicted; before `adjudicate`, saved material is compared with on-chain metadata (byte size, item counts, statement, disputed ids) and sending is blocked on mismatch. The contract checks the hashes regardless. |
| Accidental double submission | Guard by method and exact record id while a transaction is unfinished; a thrown submission is never retried; timeouts keep the hash and the guard. |
| Wrong network | `eth_chainId` re-read before every estimate and signature. The SDK's own guard is skipped for Studio chains. |
| Privacy claims | The UI says submissions are public transaction data, that browser storage is not private or a secure backup, and that recovery files are plain text. |
| Calldata exposure | Delivery, evidence and challenge text are public, twice if adjudicated. Shown in every review dialog, on `/app/recovery`, FAQ and how-it-works. |
| Fabricated state | None in the app. Illustrative data exists only on the public preview, labelled, and cannot reach the app. |

## Residual risks

- Any script on the page can read `localStorage`. There is no confidentiality for stored material.
- A malicious or compromised wallet extension is out of scope.
- The deployment panel and `verify:rpc` read the schema from the same RPC the app uses; they detect a mismatch with this app, not a malicious RPC.
- Dependencies were installed from npm and not audited beyond `npm audit` reporting 0 vulnerabilities at install time.
