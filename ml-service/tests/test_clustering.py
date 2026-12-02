from __future__ import annotations

from app.models.clustering import SpendingClusterer


def _transaction(
    month: str,
    *,
    amount: float,
    category_id: str,
    category_name: str,
    tx_type: str = "expense",
    day: int = 10,
) -> dict:
    return {
        "id": f"{month}-{category_id}-{tx_type}-{amount}",
        "type": tx_type,
        "amount": amount,
        "category_id": category_id,
        "category_name": category_name,
        "date": f"{month}-{day:02d}",
        "note": "",
        "source": "",
    }


def test_api_returns_patterns_and_assignments(client):
    response = client.get("/api/v1/insights/spending-patterns")
    assert response.status_code == 200
    payload = response.json()
    assert set(payload) == {"data", "meta"}
    data = payload["data"]
    assert data["months_used"] >= 6
    assert data["patterns"]
    assert data["assignments"]
    assert data["currency"] == "रू"
    assert data["current_pattern_id"] is not None
    assert data["current_pattern_label"]
    pattern_ids = {pattern["id"] for pattern in data["patterns"]}
    assert data["current_pattern_id"] in pattern_ids
    for pattern in data["patterns"]:
        assert pattern["months_count"] > 0
        assert pattern["label"]
        assert pattern["description"]
        assert pattern["top_categories"]


def test_explicit_cluster_count_is_respected(client):
    response = client.get("/api/v1/insights/spending-patterns?clusters=2")
    assert response.status_code == 200
    data = response.json()["data"]
    assert len(data["patterns"]) == 2
    assert data["silhouette"] is not None


def test_insufficient_months_use_the_overall_mix():
    transactions = [
        _transaction("2026-10", amount=5000, category_id="food", category_name="Food"),
        _transaction("2026-11", amount=9000, category_id="rent", category_name="Rent"),
    ]
    result = SpendingClusterer().analyze(
        transactions,
        [{"id": "food", "name": "Food"}, {"id": "rent", "name": "Rent"}],
        months=12,
        min_months=6,
        end_month="2026-12",
    )
    assert result.insufficient_data is True
    assert len(result.patterns) == 1
    assert result.patterns[0].label == "Current spending mix"
    assert result.months_used == 2
    assert result.current_month == "2026-11"
    assert result.warnings


def test_no_expenses_returns_an_empty_result():
    result = SpendingClusterer().analyze([], [], months=12, end_month="2026-12")
    assert result.insufficient_data is True
    assert result.patterns == []
    assert result.assignments == []
    assert result.current_month is None
    assert result.warnings


def test_clustering_is_deterministic():
    transactions = []
    for index in range(8):
        transactions.append(
            _transaction(
                f"2026-{index + 1:02d}",
                amount=10000,
                category_id="rent",
                category_name="Rent",
            )
        )
        transactions.append(
            _transaction(
                f"2026-{index + 1:02d}",
                amount=1000,
                category_id="food",
                category_name="Food",
            )
        )
        if index % 2 == 0:
            transactions.append(
                _transaction(
                    f"2026-{index + 1:02d}",
                    amount=6000,
                    category_id="shopping",
                    category_name="Shopping",
                )
            )

    categories = [
        {"id": "rent", "name": "Rent"},
        {"id": "food", "name": "Food"},
        {"id": "shopping", "name": "Shopping"},
    ]
    first = SpendingClusterer().analyze(transactions, categories, months=8, end_month="2026-09")
    second = SpendingClusterer().analyze(transactions, categories, months=8, end_month="2026-09")

    assert first.current_pattern_label == second.current_pattern_label
    assert [item.pattern_id for item in first.assignments] == [
        item.pattern_id for item in second.assignments
    ]
    assert [pattern.label for pattern in first.patterns] == [
        pattern.label for pattern in second.patterns
    ]
