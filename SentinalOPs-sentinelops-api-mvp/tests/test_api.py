from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

def test_health():
    assert client.get("/health").json()["status"] == "ok"

def test_database_and_network_analysis():
    response = client.post("/api/v1/analyze", json={
        "service_id": "checkout",
        "error_rate": 0.32,
        "logs": [
            {"message": "Database connection pool exhausted"},
            {"message": "Network timeout calling payment service"},
            {"message": "HTTP 504 gateway timeout"}
        ]
    })
    assert response.status_code == 200
    data = response.json()
    assert data["severity"] == "CRITICAL"
    assert data["category_counts"]["database"] >= 1
    assert data["category_counts"]["network"] >= 1
    assert len(data["recommendations"]) > 0
    assert data["evidence"]

def test_no_matching_logs_still_returns_safe_checks():
    response = client.post("/api/v1/analyze", json={
        "service_id": "catalog", "error_rate": 0.0,
        "logs": [{"message": "routine startup complete"}]
    })
    assert response.status_code == 200
    assert response.json()["recommendations"]
