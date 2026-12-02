#!/usr/bin/env bash
# Read-only tour of the AgentCall API. Usage: BASE=https://your-deployment ./examples/curl.sh [commitmentId]
set -euo pipefail
BASE="${BASE:-http://localhost:3000}"

echo "== service health (deep: checks RPC, schema, limits and deployed source)"
curl -sS "$BASE/api/v1/health?deep=true"; echo

echo "== network"
curl -sS "$BASE/api/v1/network"; echo

echo "== limits (UTF-8 bytes)"
curl -sS "$BASE/api/v1/limits"; echo

echo "== derive a commitment id from a requester address and a nonce"
curl -sS -X POST "$BASE/api/v1/commitments/compute-id" \
  -H 'content-type: application/json' \
  -d '{"requester":"0x2222222222222222222222222222222222222222","nonce":"ac-demo-001"}'; echo

echo "== validate a write and get the exact arguments to sign (nothing is sent)"
curl -sS -X POST "$BASE/api/v1/transactions/prepare" \
  -H 'content-type: application/json' \
  -d '{
    "method": "create_commitment",
    "sender": "0x2222222222222222222222222222222222222222",
    "checkState": false,
    "params": {
      "nonce": "ac-demo-001",
      "executor": "0x3f9a1c5e7b2d4f6a8c0e1b3d5f7a9c2e4b6d8f0a",
      "description": "Deliver a short risk report",
      "criteria": [{"id":"C1","text":"The report lists exactly three risks."}],
      "acceptedEvidenceKinds": ["TEXT"]
    }
  }'; echo

if [ "${1:-}" != "" ]; then
  echo "== read a commitment (finalized state only)"
  curl -sS "$BASE/api/v1/commitments/$1?finality=final"; echo
fi
