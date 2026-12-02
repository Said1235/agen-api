# Contract provenance

`agent_recall.py` is a verbatim copy of `contracts/agent_recall.py` from the official contract repository.

| | |
|---|---|
| Repository | https://github.com/Said1235/Agentrecall-v1 |
| Commit inspected | `eda9bb56d69424ecd960841432f4836d40a8b8f0` ("v0", HEAD on 2026-11-25) |
| SHA-256 of the file | `64575c671b33ebb5d9ae0972a90ab296e7dbbe1ab3b8bc0f2984d3a0914b5e9d` |
| Contract changed since the audit baseline `4c50da7`? | No (`git diff 4c50da7 HEAD -- contracts/agent_recall.py` is empty) |
| Deployed at | `0x7CD84d7c5075f55F76C15f80C9d0306C5a4F4225` on GenLayer Studionet (address supplied by the owner) |

This repository does not modify the contract. The frontend tests read this file (`frontend/tests/contract-source.test.ts`).
Contract documentation and the independent audit are copied unchanged under `contract-docs/`.

The deployed bytecode was **not** compared with this file: no tool available here can read the deployed code. Use `npm run verify:rpc` (or the panel in the app) to compare the deployed schema with this interface.
