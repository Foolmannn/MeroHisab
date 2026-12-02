from __future__ import annotations

from app.models.anomaly import AnomalyDetector


def test_seeded_outliers_are_flagged(client):
    response = client.get("/api/v1/anomalies?lookback_days=3650")
    assert response.status_code == 200
    data = response.json()["data"]
    assert len(data["anomalies"]) >= 4
    assert data["checked"] > 0
    severities = {item["severity"] for item in data["anomalies"]}
    assert "high" in severities
    for item in data["anomalies"]:
        assert "×" in item["reason"]
        assert item["transaction_id"]
        assert item["amount"] > 0


def test_lookback_filters_old_rows(client):
    recent = client.get("/api/v1/anomalies?lookback_days=30").json()["data"]
    everything = client.get("/api/v1/anomalies?lookback_days=3650").json()["data"]
    assert len(recent["anomalies"]) <= len(everything["anomalies"])
    assert recent["checked"] <= everything["checked"]


def test_small_dataset_uses_robust_fallback():
    transactions = []
    for index in range(10):
        transactions.append(
            {
                "id": f"tx-{index}",
                "type": "expense",
                "amount": 100.0,
                "category_id": "food",
                "category_name": "Food",
                "date": f"2026-01-{index + 1:02d}",
                "note": "lunch",
                "source": "",
            }
        )
    transactions.append(
        {
            "id": "outlier",
            "type": "expense",
            "amount": 5000.0,
            "category_id": "food",
            "category_name": "Food",
            "date": "2026-01-20",
            "note": "large purchase",
            "source": "",
        }
    )
    result = AnomalyDetector().detect(transactions, lookback_days=3650, min_samples=30)
    assert result.insufficient_data is True
    assert any(item.transaction_id == "outlier" for item in result.items)
