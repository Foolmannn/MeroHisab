from __future__ import annotations


def test_model_endpoints_share_the_envelope(client):
    requests = [
        ("POST", "/api/v1/categorize", {"note": "bus fare"}),
        ("GET", "/api/v1/forecast/expenses?periods=1", None),
        ("GET", "/api/v1/anomalies?lookback_days=3650", None),
        ("GET", "/api/v1/budgets/recommendations", None),
        ("GET", "/api/v1/insights/spending-patterns", None),
        ("GET", "/api/v1/insights/health-score", None),
        ("GET", "/api/v1/insights/savings-goals", None),
        ("GET", "/api/v1/insights/summary", None),
    ]
    for method, path, body in requests:
        response = client.request(method, path, json=body)
        assert response.status_code == 200, (path, response.text)
        payload = response.json()
        assert set(payload) == {"data", "meta"}
        meta = payload["meta"]
        assert meta["source"] == "synthetic"
        assert isinstance(meta["warnings"], list)
        assert "model_version" in meta
        assert "sample_size" in meta


def test_invalid_source_is_rejected(client):
    response = client.get("/api/v1/forecast/expenses?source=carrier-pigeon")
    assert response.status_code == 422


def test_invalid_month_is_rejected(client):
    response = client.get("/api/v1/budgets/recommendations?month=2026-13")
    assert response.status_code == 422


def test_empty_note_is_rejected(client):
    response = client.post("/api/v1/categorize", json={"note": ""})
    assert response.status_code == 422


def test_cors_allows_the_vite_origin(client):
    response = client.get(
        "/api/v1/health",
        headers={"Origin": "http://127.0.0.1:5500"},
    )
    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "http://127.0.0.1:5500"


def test_cors_rejects_unknown_origin(client):
    response = client.get(
        "/api/v1/health",
        headers={"Origin": "https://evil.example.com"},
    )
    assert "access-control-allow-origin" not in response.headers
