from __future__ import annotations

from app.repositories.synthetic import SyntheticRepository
from app.services.synthetic import generate_dataset


def test_synthetic_endpoint_is_deterministic(client):
    payload = {"months": 18, "seed": 7, "end_month": "2026-12"}
    first = client.post("/api/v1/synthetic/transactions", json=payload)
    second = client.post("/api/v1/synthetic/transactions", json=payload)
    assert first.status_code == 200
    assert first.json()["data"]["transactions"] == second.json()["data"]["transactions"]
    assert len(first.json()["data"]["known_anomaly_ids"]) == 4


def test_generator_is_stable_and_complete():
    dataset = generate_dataset(seed=11, months=18, end_month="2026-12")
    assert len(dataset["transactions"]) > 300
    assert {category["kind"] for category in dataset["categories"]} == {"income", "expense"}
    assert dataset["budgets"]
    assert dataset["savings_goals"]
    assert dataset["savings_contributions"]
    assert dataset["loans"]
    assert dataset["loan_repayments"]
    assert all(tx["amount"] > 0 for tx in dataset["transactions"])
    assert dataset["transactions"] == sorted(
        dataset["transactions"],
        key=lambda row: (row["date"], row["created_at"]),
    )

    goal_ids = {goal["id"] for goal in dataset["savings_goals"]}
    assert all(item["goal_id"] in goal_ids for item in dataset["savings_contributions"])
    loan_ids = {loan["id"] for loan in dataset["loans"]}
    assert all(item["loan_id"] in loan_ids for item in dataset["loan_repayments"])


def test_synthetic_repository_exposes_savings_and_loans():
    repository = SyntheticRepository("user-a", seed=42, months=12, end_month="2026-12")
    goals = repository.get_savings_goals("user-a")
    contributions = repository.get_savings_contributions("user-a", goal_id=goals[0]["id"])
    assert goals
    assert contributions
    assert all(item["goal_id"] == goals[0]["id"] for item in contributions)
    assert repository.get_loans("user-a")
    assert repository.get_loan_repayments("user-a")


def test_synthetic_users_get_different_data():
    first = SyntheticRepository("user-a", seed=42, months=12, end_month="2026-12")
    second = SyntheticRepository("user-b", seed=42, months=12, end_month="2026-12")
    first_rows = first.get_transactions("user-a")
    second_rows = second.get_transactions("user-b")
    assert first_rows[0]["id"] != second_rows[0]["id"]
    assert first_rows[0]["amount"] != second_rows[0]["amount"]


def test_synthetic_repository_date_filtering():
    repository = SyntheticRepository("user-a", seed=42, months=12, end_month="2026-12")
    rows = repository.get_transactions("user-a", start="2026-01-01", end="2026-01-31")
    assert rows
    assert all(row["date"].startswith("2026-01") for row in rows)
