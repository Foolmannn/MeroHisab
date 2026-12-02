from __future__ import annotations

from datetime import date
from decimal import Decimal

from app.repositories.postgres import PostgresRepository


class FakeDatabase:
    def __init__(self, *, all_rows=None, one_row=None) -> None:
        self.all_rows = all_rows or []
        self.one_row = one_row
        self.queries: list[tuple[str, tuple]] = []

    def fetch_all(self, query, params=()):
        self.queries.append((query, params))
        return self.all_rows

    def fetch_one(self, query, params=()):
        self.queries.append((query, params))
        return self.one_row


def test_transactions_are_mapped_and_user_scoped():
    database = FakeDatabase(
        all_rows=[
            {
                "id": "tx-1",
                "user_id": "user-1",
                "type": "expense",
                "amount": Decimal("250.50"),
                "category_id": "cat-1",
                "category_name": "Food",
                "category_kind": "expense",
                "date": date(2026, 1, 2),
                "note": "momo",
                "source": "",
                "created_at": None,
            }
        ]
    )
    repository = PostgresRepository(database)
    rows = repository.get_transactions("user-1", start="2026-01-01", end="2026-01-31")

    assert rows[0]["amount"] == 250.5
    assert rows[0]["date"] == "2026-01-02"
    query, params = database.queries[0]
    assert "t.user_id = %s" in query
    assert params[0] == "user-1"
    assert params[1:] == ("2026-01-01", "2026-01-31")


def test_budgets_filter_by_month():
    database = FakeDatabase(
        all_rows=[
            {
                "id": "budget-1",
                "month": date(2026, 1, 1),
                "category_id": None,
                "amount": Decimal("5000"),
            }
        ]
    )
    repository = PostgresRepository(database)
    rows = repository.get_budgets("user-1", month="2026-01")

    assert rows[0]["month"] == "2026-01"
    assert rows[0]["amount"] == 5000.0
    query, params = database.queries[0]
    assert "user_id = %s" in query
    assert params == ("user-1", "2026-01-01")


def test_data_version_is_deterministic_string():
    database = FakeDatabase(
        one_row={
            "tx_count": 12,
            "tx_updated": None,
            "budget_count": 3,
            "budget_updated": None,
            "goal_count": 2,
            "goal_updated": None,
            "contribution_count": 7,
            "loan_count": 1,
            "loan_updated": None,
            "repayment_count": 4,
        }
    )
    repository = PostgresRepository(database)
    version = repository.get_data_version("user-1")

    assert version == "12::3::2::7:1::4"
    query, params = database.queries[0]
    assert query.count("user_id = %s") == 10
    assert params == ("user-1",) * 10


def test_profile_defaults_to_rupee():
    repository = PostgresRepository(FakeDatabase(one_row=None))
    assert repository.get_profile("user-1")["currency"] == "रू"


def test_savings_goals_are_user_scoped_and_mapped():
    database = FakeDatabase(
        all_rows=[
            {
                "id": "goal-1",
                "name": "Emergency fund",
                "target_amount": Decimal("180000"),
                "target_date": date(2027, 6, 1),
                "status": "active",
                "created_at": None,
            }
        ]
    )
    repository = PostgresRepository(database)
    goals = repository.get_savings_goals("user-1")

    assert goals[0]["target_amount"] == 180000.0
    assert goals[0]["target_date"] == "2027-06-01"
    query, params = database.queries[0]
    assert "where user_id = %s" in query
    assert params == ("user-1",)


def test_savings_contributions_filter_by_goal():
    database = FakeDatabase(
        all_rows=[
            {
                "id": "contribution-1",
                "goal_id": "goal-1",
                "amount": Decimal("5000"),
                "date": date(2026, 1, 3),
            }
        ]
    )
    repository = PostgresRepository(database)
    rows = repository.get_savings_contributions("user-1", goal_id="goal-1")

    assert rows[0]["amount"] == 5000.0
    assert rows[0]["date"] == "2026-01-03"
    query, params = database.queries[0]
    assert "user_id = %s" in query
    assert "goal_id = %s" in query
    assert params == ("user-1", "goal-1")


def test_loans_and_repayments_are_mapped():
    loan_database = FakeDatabase(
        all_rows=[
            {
                "id": "loan-1",
                "direction": "borrow",
                "principal_amount": Decimal("200000"),
                "status": "partially_repaid",
                "date": date(2026, 1, 1),
                "due_date": date(2026, 12, 1),
            }
        ]
    )
    loans = PostgresRepository(loan_database).get_loans("user-1")

    repayment_database = FakeDatabase(
        all_rows=[
            {
                "id": "repayment-1",
                "loan_id": "loan-1",
                "amount": Decimal("9000"),
                "date": date(2026, 2, 1),
            }
        ]
    )
    repayments = PostgresRepository(repayment_database).get_loan_repayments("user-1")

    assert loans[0]["direction"] == "borrow"
    assert loans[0]["principal_amount"] == 200000.0
    assert repayments[0]["loan_id"] == "loan-1"
    assert repayments[0]["amount"] == 9000.0
    for database in (loan_database, repayment_database):
        for query, params in database.queries:
            assert "where user_id = %s" in query
            assert params == ("user-1",)
