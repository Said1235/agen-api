# Frontend architecture

See `PRODUCT_AND_INFORMATION_ARCHITECTURE.md` for routes, layouts and data flow, and `FRONTEND_CONTRACT_MAP.md` for the verified interface.

## GenLayerJS and the wallet

- Reads: `createClient({ chain: studionet, endpoint })`. Writes add `account` and `provider: window.ethereum`.
- **`client.connect()` is not used.** In `genlayer-js` 2.0.0 it also installs the GenLayer MetaMask Snap and re-adds the chain with the SDK's stale explorer URL. The app adds or switches the chain itself with the owner-supplied RPC and explorer.
- **The SDK's chain guard is skipped for Studio chains** (`assertChainMatch` returns early when `chain.isStudio`), so the app re-reads `eth_chainId` before every estimate and signature and blocks otherwise.
- The SDK's `studionet` explorer is `genlayer-explorer.vercel.app`; the app uses `https://explorer-studio.genlayer.com` (transactions at `/tx/<hash>`). `tests/config.test.ts` pins the difference.

## Fees and transactions

Every write: validate → `estimateTransactionFeesForWrite` → review dialog with fee in GEN → `writeContract` once with `fees` → hash saved immediately → `getTransaction` polled for that hash. Success requires ACCEPTED/FINALIZED **and** `isSuccessful` (FINISHED_WITH_RETURN). ACCEPTED is shown as provisional. A timeout keeps the hash and the duplicate guard; the user can resume. Records are never matched by wallet transaction-list differences.

## Recovery

Exact strings are saved before signing (`agentcall.records.v1`), exported as `agentcall.recovery` v1, and validated on import. Before `adjudicate`, saved material is compared with on-chain metadata and sending is blocked on mismatch.

## Deviations from the brief

- No Transaction Kit (release candidates only; Studionet support unverified).
- Fonts via `<link>` to Google Fonts (`next/font` needs build-time access to Google Fonts).
- No DOM/component test runner; link integrity and logic are tested without jsdom.
