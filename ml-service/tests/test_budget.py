from __future__ import annotations

from app.utils import add_months, current_month


def test_budget_recommendations_are_bounded(client):
    target = add_months(current_month(), -1)
    response = client.get(f"/api/v1/budgets/recommendations?month={target}")
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["month"] == target
    assert data["recommendations"]
    assert data["currency"] == "रू"
    for item in data["recommendations"]:
        assert item["recommended_amount"] >= 0
        assert item["rationale"]
    if data["total_income"] > 0:
        assert data["total_recommended"] <= data["total_income"]


def test_budget_ignores_single_large_purchase(client):
    target = add_months(current_month(), -1)
    data = client.get(f"/api/v1/budgets/recommendations?month={target}").json()["data"]
    shopping = next(
        (item for item in data["recommendations"] if item["category_name"] == "Shopping"),
        None,
    )
    assert shopping is not None
    # The synthetic laptop purchase is ~62k; a robust recommendation stays low.
    assert shopping["recommended_amount"] < 10_000


def test_current_budgets_are_compared(client):
    # Synthetic budgets exist for the six months ending with the last complete month.
    target = add_months(current_month(), -1)
    data = client.get(f"/api/v1/budgets/recommendations?month={target}").json()["data"]
    assert any(item["current_budget_exists"] for item in data["recommendations"])


def test_empty_history_returns_empty_recommendations():
    from app.models.budget import BudgetRecommender

    result = BudgetRecommender().recommend(
        [],
        [{"id": "food", "name": "Food", "kind": "expense"}],
        [],
        target_month="2026-12",
    )
    assert result.insufficient_data is True
    assert result.recommendations == []
    assert result.warnings
