# Product and information architecture

## Purpose

AgentCall lets two participants record a commitment with explicit criteria, submit one delivery with evidence, and, on dispute, obtain a validator-consensus adjudication stored as an immutable record. It is not a marketplace, escrow, payment or reputation system.

## Two experiences

| | Public website | Application |
|---|---|---|
| Audience | Visitors evaluating AgentCall | Requesters, executors, relayers |
| Routes | `/`, `/how-it-works`, `/protocol`, `/faq` | `/app`, `/app/create`, `/app/commitments/[id]`, `/app/recovery` |
| Layout | `app/(site)/layout.tsx`: site nav + footer, no wallet code | `app/app/layout.tsx`: providers (React Query, wallet, transactions) + top bar |
| Data | Static. Illustrative preview data is isolated in `lib/illustrative.ts` and labelled | Contract reads and writes through one adapter |

## Navigation

Site: brand, How it works, Protocol, FAQ, Launch application (mobile: `<details>` menu, no JavaScript state). App: Workspace, New commitment, Recovery files, About AgentCall; network indicator and wallet on the right. Footer links to the contract repository, its documentation, the deployed contract and the explorer.

## Page responsibilities

- `/` landing: what it is, the problem, lifecycle, capabilities, preview (real components, illustrative data), distinctions, limitations, CTA.
- `/how-it-works`: each step with who, undo, next (from `ACTION_FACTS`), costs, original material.
- `/protocol`: stored data, adjudication process, limits, validator limits, open questions from the audit, network and contract.
- `/faq`: 14 answers that follow the contract.
- `/app`: deployment check, exact-id lookup, saved list (labelled as local), create, import.
- `/app/create`: form, derived id via `compute_commitment_id`, review and fee dialog.
- `/app/commitments/[id]`: dossier with lifecycle rail, role-based action panel, transactions, recovery export, share link.
- `/app/recovery`: saved material, export, import, removal with confirmation, storage warnings.

## Data flow

`useAdapter` → `AgentRecallAdapter` (only module that knows method names and argument order) → GenLayerJS clients. Writes go through `useWriteFlow` (validate, fee estimate, review, sign once) → `TxProvider` (persist hash, follow that hash, resume after reload). Reads: React Query; the commitment is read at `latest-nonfinal` and `latest-final`.

## Contract boundaries

Nothing outside `lib/contracts/` names a contract method. `interface.ts` is the single declaration of the contract interface and is checked against the source (tests) and the deployed schema (`lib/health.ts`).

## Local persistence

`agentcall.records.v1` (exact material), `agentcall.transactions.v1` (hashes and phases). Not private, not encrypted. Wallet keys are never stored.

## States

Empty, loading, not-found, error and configuration-missing states exist for the workspace, create, dossier and recovery pages. Mobile: single column, horizontal collapse of the action panel under the dossier, 44 px targets.
