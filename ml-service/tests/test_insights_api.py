from __future__ import annotations


def test_summary_composes_the_three_features(client):
    summary = client.get("/api/v1/insights/summary")
    assert summary.status_code == 200
    payload = summary.json()
    assert set(payload) == {"data", "meta"}
    data = payload["data"]
    assert set(data) == {"health", "spending_patterns", "savings_goals"}
    assert payload["meta"]["model_version"] == "insights-v1"
    assert payload["meta"]["source"] == "synthetic"
    assert isinstance(payload["meta"]["warnings"], list)

    health = client.get("/api/v1/insights/health-score").json()["data"]
    patterns = client.get("/api/v1/insights/spending-patterns").json()["data"]
    savings = client.get("/api/v1/insights/savings-goals").json()["data"]

    assert data["health"] == health
    assert data["spending_patterns"] == patterns
    assert data["savings_goals"] == savings


def test_summary_accepts_cluster_override(client):
    response = client.get("/api/v1/insights/summary?clusters=2")
    assert response.status_code == 200
    data = response.json()["data"]
    assert len(data["spending_patterns"]["patterns"]) == 2


def test_invalid_insight_parameters_are_rejected(client):
    for path in (
        "/api/v1/insights/spending-patterns?months=2",
        "/api/v1/insights/spending-patterns?clusters=1",
        "/api/v1/insights/spending-patterns?clusters=6",
        "/api/v1/insights/health-score?months=2",
        "/api/v1/insights/savings-goals?lookback_months=0",
        "/api/v1/insights/summary?months=40",
    ):
        response = client.get(path)
        assert response.status_code == 422, (path, response.text)
