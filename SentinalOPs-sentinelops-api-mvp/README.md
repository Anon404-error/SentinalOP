# SentinelOps AI Analysis API

A deterministic MVP incident-triage service. It classifies common log signatures, returns matched evidence, assigns a triage severity, and suggests verification/remediation steps from a small local knowledge base.

## Run locally
```bash
cd SentinalOPs-sentinelops-api-mvp
python -m venv .venv
# Windows: .venv\\Scripts\\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8001
```
Open http://localhost:8001/docs.

## Analyze
`POST /api/v1/analyze`
```json
{
  "service_id": "checkout-api",
  "error_rate": 0.32,
  "logs": [
    {"message": "Database connection pool exhausted"},
    {"message": "Network timeout calling payment service"}
  ]
}
```
The result includes severity, diagnosis, category counts, matched log evidence, recommended checks, knowledge-base matches, confidence and limitations.

This is not an autonomous repair system. It does not execute commands or modify customer infrastructure.
