from __future__ import annotations

import math

import pandas as pd

from app.models.forecaster import ExpenseForecaster


def test_forecast_returns_points_and_history(client):
    response = client.get("/api/v1/forecast/expenses?periods=3")
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["model"] != "none"
    assert data["periods"] == 3
    assert len(data["forecast"]) == 3
    assert data["history"]
    for point in data["forecast"]:
        assert math.isfinite(point["amount"])
        assert point["amount"] >= 0
        assert point["lower"] <= point["amount"] <= point["upper"]
    assert response.json()["meta"]["sample_size"] >= 6


def test_forecast_for_single_category(client):
    synthetic = client.post(
        "/api/v1/synthetic/transactions",
        json={"months": 18, "seed": 42},
    ).json()["data"]
    food = next(category for category in synthetic["categories"] if category["name"] == "Food")
    response = client.get(f"/api/v1/forecast/expenses?periods=2&category_id={food['id']}")
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["category_name"] == "Food"
    assert len(data["forecast"]) == 2


def test_forecaster_reports_insufficient_history():
    series = pd.Series([100.0, 120.0, 90.0], index=["2026-01", "2026-02", "2026-03"])
    result = ExpenseForecaster().forecast(series, periods=3, min_months=6)
    assert result.insufficient_data is True
    assert result.forecast == []
    assert result.warnings


def test_forecaster_handles_sparse_series():
    series = pd.Series(
        [0.0, 100.0, 0.0, 200.0, 0.0, 150.0, 0.0, 250.0],
        index=[
            "2026-01",
            "2026-02",
            "2026-03",
            "2026-04",
            "2026-05",
            "2026-06",
            "2026-07",
            "2026-08",
        ],
    )
    result = ExpenseForecaster().forecast(series, periods=3, min_months=6)
    assert result.insufficient_data is False
    assert len(result.forecast) == 3
    assert all(point.amount >= 0 for point in result.forecast)
