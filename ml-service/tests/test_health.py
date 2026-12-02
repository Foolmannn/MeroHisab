from __future__ import annotations


def test_health_has_no_secrets(client):
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["service"] == "merohisab-ml"
    assert "database_configured" in body
    assert "service_role" not in response.text.lower()
    assert "password" not in response.text.lower()


def test_readyz_without_database(client):
    response = client.get("/api/v1/readyz")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["database"] == "not_configured"


def test_model_status(client):
    response = client.get("/api/v1/model-status?source=synthetic")
    assert response.status_code == 200
    body = response.json()
    assert body["source"] == "synthetic"
    assert body["thresholds"]["forecast_min_months"] == 6
    assert body["thresholds"]["cluster_min_months"] == 6
    assert body["thresholds"]["health_min_months"] == 3
    assert body["data_rows"] > 0
    assert body["cache"]["ttl_seconds"] == 900
