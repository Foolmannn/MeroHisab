from __future__ import annotations

from app.models.health import FinancialHealthScorer

MONTHS = ("2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11")


def _entry(
    month: str,
    *,
    amount: float,
    tx_type: str,
    category_id: str,
    category_name: str,
) -> dict:
    return {
        "id": f"{month}-{tx_type}-{category_id}",
        "type": tx_type,
        "amount": amount,
        "category_id": category_id,
        "category_name": category_name,
        "date": f"{month}-01" if tx_type == "income" else f"{month}-10",
        "note": "",
        "source": "",
    }


def _transactions(income: float, expense: float) -> list[dict]:
    rows: list[dict] = []
    for month in MONTHS:
        rows.append(
            _entry(
                month,
                amount=income,
                tx_type="income",
                category_id="salary",
                category_name="Salary",
            )
        )
        rows.append(
            _entry(
                month,
                amount=expense,
                tx_type="expense",
                category_id="food",
                category_name="Food",
            )
        )
    return rows


def _score(transactions, **overrides):
    options = {
        "budgets": [],
        "savings_goals": [],
        "savings_contributions": [],
        "loans": [],
        "loan_repayments": [],
    }
    options.update(overrides)
    return FinancialHealthScorer().score(
        transactions,
        options["budgets"],
        options["savings_goals"],
        options["savings_contributions"],
        options["loans"],
        options["loan_repayments"],
        months=6,
        end_month="2026-12",
    )


def test_api_returns_a_bounded_score(client):
    response = client.get("/api/v1/insights/health-score")
    assert response.status_code == 200
    payload = response.json()
    assert set(payload) == {"data", "meta"}
    data = payload["data"]
    assert 0 <= data["score"] <= 100
    assert data["grade"] in {"A", "B", "C", "D", "F"}
    assert data["components"]
    assert data["period_months"] == 6
    assert data["currency"] == "रू"
    for component in data["components"]:
        assert 0 <= component["score"] <= 100
        assert 0 < component["weight_used"] <= 1
        assert component["explanation"]


def test_a_strong_profile_scores_well():
    result = _score(
        _transactions(100000, 40000),
        budgets=[{"month": "2026-11", "category_id": "food", "amount": 50000}],
        savings_goals=[
            {
                "id": "goal-1",
                "name": "Emergency fund",
                "target_amount": 100000,
                "target_date": "2027-12-01",
                "status": "active",
            }
        ],
        savings_contributions=[
            {"id": f"c-{i}", "goal_id": "goal-1", "amount": 10000, "date": f"{month}-05"}
            for i, month in enumerate(MONTHS)
        ],
    )
    assert result.score >= 85
    assert result.grade == "A"
    assert result.insufficient_data is False
    keys = {component.key for component in result.components}
    assert {"savings_rate", "budget_adherence", "expense_stability"} <= keys
    assert "debt_service" not in keys


def test_an_overspending_profile_scores_poorly():
    result = _score(
        _transactions(50000, 60000),
        budgets=[{"month": "2026-11", "category_id": "food", "amount": 10000}],
        savings_goals=[
            {
                "id": "goal-1",
                "name": "Emergency fund",
                "target_amount": 100000,
                "status": "active",
            }
        ],
        loans=[
            {
                "id": "loan-1",
                "direction": "borrow",
                "principal_amount": 200000,
                "status": "partially_repaid",
            }
        ],
        loan_repayments=[
            {"id": f"r-{i}", "loan_id": "loan-1", "amount": 10000, "date": f"{month}-05"}
            for i, month in enumerate(MONTHS)
        ],
    )
    assert result.score < 50
    assert result.grade in {"D", "F"}
    assert result.status in {"Needs attention", "At risk"}


def test_missing_data_is_reweighted_not_penalised():
    result = _score(_transactions(100000, 40000))
    keys = {component.key for component in result.components}
    assert keys == {"savings_rate", "expense_stability"}
    assert abs(sum(component.weight_used for component in result.components) - 1.0) < 0.01
    assert any("Not enough data for" in warning for warning in result.warnings)


def test_no_transactions_returns_no_data():
    result = _score([])
    assert result.score == 0
    assert result.status == "No data"
    assert result.components == []
    assert result.insufficient_data is True
    assert result.warnings


def test_short_history_is_flagged():
    transactions = _transactions(100000, 40000)[:4]
    result = _score(transactions)
    assert result.insufficient_data is True
    assert any("complete month" in warning for warning in result.warnings)
