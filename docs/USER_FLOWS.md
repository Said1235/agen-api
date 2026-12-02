# User flows

## Requester
1. Connect wallet (Studionet). Open **New commitment** (`/app/create`): executor, description, criteria (atomic), evidence kinds, nonce (random, editable).
2. Review: derived commitment id (`compute_commitment_id`), fee, public-data notice. Sign. The app opens the dossier and shows the transaction; the commitment appears once the network has decided it.
3. While `OPEN`: withdraw. After `SUBMITTED`: **challenge** (disputed criteria, statement, optional evidence) or **close without adjudication** (explicit confirmation: not a verdict).
4. Export the recovery file after submitting a challenge.

## Executor
1. Open the commitment by id. While `OPEN`: accept or decline.
2. After accepting: submit one delivery (text + optional evidence of accepted kinds). The exact text is saved in this browser first. Export the recovery file.

## Relayer (any wallet)
1. Open a `CHALLENGED` commitment. If the browser has no saved material, import a recovery file.
2. Send the adjudication transaction. It may take minutes and can end `UNDETERMINED` or with `[LLM_ERROR]`: nothing is saved and it can be retried.
3. When `get_commitment` reports `ADJUDICATED`, the stored record is shown. It is provisional until final.

## Lifecycle
`OPEN → ACCEPTED → SUBMITTED → CHALLENGED → ADJUDICATED`; exits: `REJECTED`, `CANCELLED` (from OPEN), `UNCONTESTED` (from SUBMITTED, not a verdict).

## Recovery
Lost browser data: open the commitment by id, import the recovery file (checked against network, contract and limits), then relay. Without the file the original material cannot be rebuilt by the app.
