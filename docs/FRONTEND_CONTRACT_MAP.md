# Frontend contract map

Verified against the real contract source: `contracts/agent_recall.py` at commit `eda9bb56d69424ecd960841432f4836d40a8b8f0` (see `contracts/SOURCE.md`) and `contract-docs/docs/FRONTEND_INTEGRATION.md` (byte-identical to the file supplied earlier).
The checks are automated: `frontend/tests/contract-source.test.ts` parses the source and compares it with `frontend/lib/contracts/interface.ts`. **Not verified against the deployed schema** (no network access from the build environment): run `npm run verify:rpc`.

- Contract: `0x7CD84d7c5075f55F76C15f80C9d0306C5a4F4225`, Studionet (chain 61999, `0xf22f`). The Studio explorer shows this address with one transaction, a deploy, status FINALIZED, GenVM result SUCCESS, consensus Accepted (page read 2026-11-25).
- SDK: `genlayer-js` 2.0.0 (exact), chain `studionet`.

## Writes (argument order is the contract's)

| Method | Parameters | Caller (source) | Required status | UI |
|---|---|---|---|---|
| `create_commitment` | `nonce, executor, description, criteria_json, accepted_evidence_kinds_json` | anyone | none | `/app/create` |
| `accept_commitment` | `commitment_id` | executor | OPEN | dossier |
| `reject_commitment` | `commitment_id` | executor | OPEN | dossier |
| `cancel_commitment` | `commitment_id` | requester | OPEN | dossier |
| `submit_delivery` | `commitment_id, content, evidence_json` | executor | ACCEPTED | dossier |
| `create_challenge` | `commitment_id, statement, disputed_criterion_ids_json, challenge_evidence_json` | requester | SUBMITTED | dossier |
| `close_uncontested` | `commitment_id` | requester | SUBMITTED | dossier |
| `adjudicate` | `commitment_id, content, evidence_json, challenge_statement, disputed_criterion_ids_json, challenge_evidence_json` | anyone | CHALLENGED | dossier |

## Views

`compute_commitment_id(requester, nonce)`, `get_limits()`, `get_commitment(commitment_id)`, `get_submission(submission_id)`, `get_challenge(challenge_id)`, `get_adjudication(adjudication_id)`.

`get_limits` keys (all present in the source and used): `max_id_len, max_nonce_len, max_description_bytes, max_criteria, max_criterion_text_bytes, max_content_bytes, max_evidence_items, max_evidence_item_bytes, max_evidence_total_bytes, max_challenge_statement_bytes, max_challenge_evidence_items, max_challenge_evidence_total_bytes, evidence_kinds, outcomes, overall_outcomes, reason_codes, schema_version`.

## Encoding

Structured arguments are JSON strings produced once in `lib/contracts/codec.ts`. The contract computes every hash; the app never hashes. Commitment ids come from `compute_commitment_id`. Addresses are sent in lowercase (same bytes; avoids checksum-case ambiguity). Original material for `adjudicate` comes from the saved record, never from re-rendered text.

## Behaviour confirmed in the source

- Evaluation covers **every** criterion (`ctx["criteria"] = criteria`): a challenge on one criterion can change another (audit AR-01).
- Status lives in one map; records are never mutated after creation.
- `adjudicate` has no caller restriction; a hash mismatch fails before any LLM call.
- Technical failures raise `[LLM_ERROR]` or fail consensus and persist nothing.
- `CHALLENGED` has no exit (AR-02). The prompt size is not bounded (AR-03).

## Unsupported by the contract (so not built)

Listing a wallet's commitments, events, notifications, resubmission, withdrawing a challenge, deadlines, payments.
