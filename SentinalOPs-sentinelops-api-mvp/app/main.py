from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.schemas import IncidentInput
from app.detector import detect_incident
from app.log_analyzer import analyze_logs
from app.diagnosis import diagnose_issues
from app.retriever import retrieve_documents

app = FastAPI(
    title="SentinelOps AI Analysis API",
    version="1.0.0",
    description="Rule-based incident triage and knowledge-base recommendations."
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

RECOMMENDATIONS = {
    "database": [
        "Confirm the database is reachable and accepting connections.",
        "Check host, port, credentials, TLS settings and recent database restarts.",
        "Inspect connection-pool active/idle counts and pool exhaustion.",
        "Review slow queries, locks and database-side timeout logs."
    ],
    "network": [
        "Check the destination service health and network path from the caller.",
        "Verify DNS resolution, firewall rules, routes and service endpoints.",
        "Compare request latency with configured connect/read timeouts.",
        "Inspect gateway or load-balancer logs for 502/503/504 responses."
    ],
    "memory": [
        "Inspect process/container memory and recent OOM-kill events.",
        "Check heap usage, garbage-collection pauses and memory growth over time.",
        "Review recent deployments for leaks or increased payload sizes."
    ],
    "cpu": [
        "Inspect CPU utilization, load average and top processes/threads.",
        "Check thread pools, request concurrency and expensive loops/queries.",
        "Compare CPU metrics with traffic volume and recent deployments."
    ],
    "disk": [
        "Check filesystem usage and inode availability on the affected host.",
        "Identify oversized logs, temporary files and container volumes.",
        "Expand capacity or safely rotate/archive files after confirming retention rules."
    ],
    "authentication": [
        "Verify token expiry, issuer, audience and signing-key configuration.",
        "Check service credentials and recent secret/key rotations.",
        "Confirm the caller has the required role and scope."
    ],
    "application": [
        "Inspect the full stack trace and identify the first application-owned frame.",
        "Correlate the exception with the request ID, deployment and recent code changes.",
        "Check dependency versions, input validation and downstream responses."
    ],
}

@app.get("/health")
def health():
    return {"status": "ok", "service": "sentinelops-ai"}

@app.post("/api/v1/analyze")
@app.post("/Incident")
def analyze_incident(incident: IncidentInput):
    logs = [entry.message for entry in incident.logs]
    analysis = analyze_logs(logs)
    counts = analysis["category_counts"]
    categories = [name for name, count in counts.items() if count > 0]
    incident_type, rate_severity = detect_incident(incident.error_rate)
    diagnosis = diagnose_issues(counts)
    documents = retrieve_documents(categories)
    recommendations = []
    for category in categories:
        recommendations.extend(RECOMMENDATIONS.get(category, []))
    if not recommendations:
        recommendations = [
            "Collect the application stack trace and request/correlation ID.",
            "Compare service metrics and logs against a known-good time window.",
            "Check recent deployments and dependency health before changing configuration."
        ]
    severity = rate_severity
    if len(categories) >= 2 and severity in ("LOW", "MEDIUM"):
        severity = "HIGH"
    elif len(categories) == 1 and severity == "LOW":
        severity = "MEDIUM"
    if incident.error_rate >= 0.25:
        severity = "CRITICAL"
    confidence = "low" if not categories else ("medium" if len(categories) == 1 else "medium-high")
    return {
        "service_id": incident.service_id,
        "error_rate": incident.error_rate,
        "incident_type": incident_type,
        "severity": severity,
        "diagnosis": diagnosis,
        "summary": f"Analyzed {analysis['total_logs']} log entries; found {sum(counts.values())} category matches across {len(categories)} signal categories.",
        "category_counts": counts,
        "evidence": analysis["evidence"],
        "recommendations": recommendations,
        "knowledge_base_matches": documents,
        "confidence": confidence,
        "limitations": "This MVP uses deterministic log signatures and a small local knowledge base. Findings are hypotheses, not confirmed root causes. Verify evidence before applying changes."
    }
