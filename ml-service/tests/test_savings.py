from __future__ import annotations

from datetime import date

from app.models.savings import SavingsGoalPredictor

AS_OF = date(2026, 12, 1)


def _transaction(month: str, *, amount: float, tx_type: str) -> dict:
    return {
        "id": f"{month}-{tx_type}-{amount}",
        "type": tx_type,
        "amount": amount,
        "category_id": "salary" if tx_type == "income" else "food",
        "category_name": "Salary" if tx_type == "income" else "Food",
        "date": f"{month}-01",
        "note": "",
        "source": "",
    }


def _goal(**overrides) -> dict:
    values = {
        "id": "goal-1",
        "name": "Emergency fund",
        "target_amount": 60000.0,
        "target_date": "2027-12-01",
        "status": "active",
    }
    values.update(overrides)
    return values


def _contribution(month: str, amount: float) -> dict:
    return {
        "id": f"contribution-{month}",
        "goal_id": "goal-1",
        "amount": amount,
        "date": f"{month}-05",
    }


def test_api_returns_goal_predictions(client):
    response = client.get("/api/v1/insights/savings-goals")
    assert response.status_code == 200
    payload = response.json()
    assert set(payload) == {"data", "meta"}
    data = payload["data"]
    assert data["goals"]
    assert data["currency"] == "रू"
    for goal in data["goals"]:
        assert goal["goal_id"]
        assert goal["status"] in {
            "completed",
            "on_track",
            "at_risk",
            "overdue",
            "stalled",
        }
        assert 0 <= goal["percent_complete"] <= 100
        assert goal["rationale"]


def test_goal_id_filter_and_unknown_goal(client):
    first = client.get("/api/v1/insights/savings-goals").json()["data"]["goals"][0]
    filtered = client.get(f"/api/v1/insights/savings-goals?goal_id={first['goal_id']}")
    assert filtered.status_code == 200
    assert len(filtered.json()["data"]["goals"]) == 1
    assert filtered.json()["data"]["goals"][0]["goal_id"] == first["goal_id"]

    missing = client.get("/api/v1/insights/savings-goals?goal_id=does-not-exist")
    assert missing.status_code == 404
    assert missing.json()["error"]["code"] == "NOT_FOUND"


def test_steady_contributions_project_the_completion_date():
    result = SavingsGoalPredictor().predict(
        [_goal(target_amount=60000, target_date="2027-12-01")],
        [
            _contribution("2026-10", 5000),
            _contribution("2026-11", 5000),
            _contribution("2026-12", 5000),
        ],
        [],
        as_of=AS_OF,
        lookback_months=3,
    )
    goal = result.goals[0]
    assert goal.saved_amount == 15000
    assert goal.remaining_amount == 45000
    assert goal.monthly_rate == 5000
    assert goal.rate_source == "contributions"
    assert goal.projected_months == 9
    assert goal.projected_date == "2027-09-01"
    assert goal.status == "on_track"
    assert goal.confidence == "high"


def test_completed_goal_has_no_projection():
    result = SavingsGoalPredictor().predict(
        [_goal(target_amount=60000)],
        [_contribution(month, 20000) for month in ("2026-10", "2026-11", "2026-12")],
        [],
        as_of=AS_OF,
        lookback_months=3,
    )
    goal = result.goals[0]
    assert goal.status == "completed"
    assert goal.remaining_amount == 0
    assert goal.percent_complete == 100
    assert goal.projected_date is None
    assert goal.on_track is True


def test_no_contributions_fall_back_to_cash_flow():
    transactions = []
    for month in ("2026-09", "2026-10", "2026-11"):
        transactions.append(_transaction(month, amount=60000, tx_type="income"))
        transactions.append(_transaction(month, amount=40000, tx_type="expense"))
    result = SavingsGoalPredictor().predict(
        [_goal(target_amount=60000)],
        [],
        transactions,
        as_of=AS_OF,
        lookback_months=3,
    )
    goal = result.goals[0]
    assert result.monthly_capacity == 20000
    assert goal.rate_source == "capacity"
    assert goal.confidence == "low"
    assert goal.projected_months == 3


def test_no_contributions_and_no_cash_flow_is_stalled():
    result = SavingsGoalPredictor().predict(
        [_goal()],
        [],
        [],
        as_of=AS_OF,
        lookback_months=3,
    )
    goal = result.goals[0]
    assert goal.rate_source == "none"
    assert goal.status == "stalled"
    assert goal.projected_date is None
    assert goal.confidence == "low"


def test_past_target_date_is_overdue():
    result = SavingsGoalPredictor().predict(
        [_goal(target_date="2026-06-01")],
        [_contribution("2026-10", 1000)],
        [],
        as_of=AS_OF,
        lookback_months=3,
    )
    goal = result.goals[0]
    assert goal.status == "overdue"
    assert goal.required_monthly is None
    assert any("past its target date" in warning for warning in result.warnings)


def test_no_goals_returns_an_empty_result():
    result = SavingsGoalPredictor().predict([], [], [], as_of=AS_OF)
    assert result.goals == []
    assert result.insufficient_data is True
    assert result.warnings
