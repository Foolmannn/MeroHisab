from __future__ import annotations

import pytest

from app.categories import DEFAULT_CATEGORIES
from app.models.categorizer import Categorizer

from .conftest import client_for, make_settings

# One representative note per default category. The suggestions have to land on
# the right category for the whole expanded catalogue, not just for the seven
# categories the service used to know about.
DEFAULT_CATEGORY_NOTES: list[tuple[str, str, str]] = [
    ("expense", "Food", "momo and tea"),
    ("expense", "Transport", "bus fare to office"),
    ("expense", "Rent", "monthly rent payment"),
    ("expense", "Utilities", "electricity bill"),
    ("expense", "Shopping", "new shoes online order"),
    ("expense", "Health", "doctor visit and medicine"),
    ("expense", "Education", "school fees for tuition class"),
    ("expense", "Entertainment", "movie ticket at the cinema"),
    ("expense", "Subscriptions", "netflix subscription renewal"),
    ("expense", "Household", "kitchen appliance for the household"),
    ("expense", "Communication", "mobile recharge and phone bill"),
    ("expense", "Personal Care", "haircut at the salon"),
    ("expense", "Travel", "flight tickets and hotel booking"),
    ("expense", "Insurance", "life insurance premium"),
    ("expense", "Gifts & Donations", "gift and temple donation"),
    ("expense", "Loan Repayment", "loan emi installment"),
    ("expense", "Bank Charges", "bank service charge"),
    ("expense", "Taxes", "income tax payment"),
    ("expense", "Pets", "vet visit and pet food"),
    ("expense", "Other", "miscellaneous expense"),
    ("income", "Salary", "monthly salary"),
    ("income", "Freelance", "freelance project payment"),
    ("income", "Business", "business income from the shop"),
    ("income", "Investments", "dividend from mutual fund"),
    ("income", "Interest", "bank interest earned"),
    ("income", "Rental Income", "rent received from tenant"),
    ("income", "Gift", "gift received from relatives"),
    ("income", "Scholarship", "scholarship grant"),
    ("income", "Allowance", "monthly allowance"),
    ("income", "Refund", "refund from the shop"),
    ("income", "Selling", "sold old laptop"),
]


def _default_categories() -> list[dict[str, str]]:
    return [
        {"id": f"{kind}-{index}", "name": name, "kind": kind}
        for index, (name, kind) in enumerate(DEFAULT_CATEGORIES)
    ]


def test_categorize_food_note(client):
    response = client.post(
        "/api/v1/categorize",
        json={"note": "momo and tea", "type": "expense"},
    )
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["category_name"] == "Food"
    assert data["confidence"] > 0.5
    assert data["method"] == "tfidf_logreg"
    assert data["alternatives"]


def test_categorize_devanagari_note(client):
    response = client.post(
        "/api/v1/categorize",
        json={"note": "औषधि किने", "type": "expense"},
    )
    assert response.status_code == 200
    assert response.json()["data"]["category_name"] in {"Health", "Other"}


def test_train_reports_metrics(client):
    response = client.post("/api/v1/categorize/train")
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["trained"] is True
    assert data["samples"] > 100
    assert data["train_accuracy"] is not None
    assert data["train_accuracy"] >= 0.7
    assert data["cv_accuracy"] is not None


def test_train_reports_every_default_category(client):
    response = client.post("/api/v1/categorize/train")
    assert response.status_code == 200
    classes = set(response.json()["data"]["classes"])
    for name, kind in DEFAULT_CATEGORIES:
        assert name in classes, f"{kind}/{name} is missing from the trained classes"


@pytest.mark.parametrize(("kind", "expected", "note"), DEFAULT_CATEGORY_NOTES)
def test_every_default_category_can_be_suggested(kind, expected, note):
    """The keyword fallback knows the whole default catalogue."""
    model = Categorizer(min_samples=50).fit([], _default_categories())
    prediction = model.predict(note=note, categories=_default_categories(), kind=kind)
    assert prediction.category_name == expected
    assert prediction.method == "keyword_fallback"
    assert prediction.confidence >= 0.25


@pytest.mark.parametrize(("kind", "expected", "note"), DEFAULT_CATEGORY_NOTES)
def test_every_default_category_is_learned_by_the_model(kind, expected, note):
    """A thin history still produces the right suggestion for every category."""
    categories = _default_categories()
    transactions = [
        {
            "id": "tx-1",
            "type": "expense",
            "amount": 100.0,
            "category_id": "expense-0",
            "category_name": "Food",
            "category_kind": "expense",
            "date": "2026-01-05",
            "note": "momo",
            "source": "",
        },
        {
            "id": "tx-2",
            "type": "income",
            "amount": 100.0,
            "category_id": "income-20",
            "category_name": "Salary",
            "category_kind": "income",
            "date": "2026-01-06",
            "note": "salary",
            "source": "",
        },
    ]
    model = Categorizer(min_samples=50).fit(transactions, categories)
    prediction = model.predict(note=note, categories=categories, kind=kind)
    assert prediction.category_name == expected
    assert prediction.method == "tfidf_logreg"


def test_income_categorization_uses_the_trained_model(client):
    response = client.post(
        "/api/v1/categorize",
        json={"note": "monthly salary", "type": "income"},
    )
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["category_name"] == "Salary"
    assert data["method"] == "tfidf_logreg"
    assert response.json()["meta"]["insufficient_data"] is False


def test_income_categorization_falls_back_to_keywords_without_history():
    settings = make_settings(ml_min_categorizer_samples=10_000)
    with client_for(settings) as client:
        response = client.post(
            "/api/v1/categorize",
            json={"note": "monthly salary", "type": "income"},
        )
    assert response.status_code == 200
    body = response.json()
    assert body["data"]["category_name"] == "Salary"
    assert body["data"]["method"] == "keyword_fallback"
    assert body["meta"]["insufficient_data"] is True
    assert body["meta"]["warnings"]


def test_cold_start_falls_back_to_keywords():
    settings = make_settings(
        ml_synthetic_months=1,
        ml_min_categorizer_samples=10_000,
    )
    with client_for(settings) as client:
        response = client.post(
            "/api/v1/categorize",
            json={"note": "bus fare", "type": "expense"},
        )
    assert response.status_code == 200
    body = response.json()
    assert body["data"]["method"] == "keyword_fallback"
    assert body["meta"]["insufficient_data"] is True
    assert body["meta"]["warnings"]


def test_unmatched_note_falls_back_to_other():
    categories = _default_categories()
    model = Categorizer(min_samples=50).fit([], categories)
    prediction = model.predict(
        note="qzxv wkjf",
        categories=categories,
        kind="expense",
    )
    assert prediction.category_name == "Other"
    assert prediction.confidence == 0.25


def test_keywords_do_not_match_inside_other_words():
    categories = _default_categories()
    model = Categorizer(min_samples=50).fit([], categories)
    # "business" contains "bus" and "recharge" contains "charge"; neither may
    # pull the suggestion towards Transport or Bank Charges.
    prediction = model.predict(
        note="business revenue",
        categories=categories,
        kind="income",
    )
    assert prediction.category_name == "Business"

    prediction = model.predict(
        note="mobile recharge",
        categories=categories,
        kind="expense",
    )
    assert prediction.category_name == "Communication"


def test_expense_suggestions_never_return_an_income_category():
    categories = _default_categories()
    model = Categorizer(min_samples=50).fit([], categories)
    for _, expected, note in DEFAULT_CATEGORY_NOTES:
        if expected not in {"Salary", "Freelance"}:
            continue
        prediction = model.predict(note=note, categories=categories, kind="expense")
        assert prediction.category_name not in {
            "Salary",
            "Freelance",
            "Business",
            "Investments",
            "Interest",
            "Rental Income",
            "Scholarship",
            "Allowance",
            "Selling",
        }


def test_a_deleted_category_is_never_suggested():
    """The model must not answer with a category the account dropped."""
    categories = _default_categories()
    transactions = [
        {
            "id": "tx-1",
            "type": "expense",
            "amount": 100.0,
            "category_id": "expense-0",
            "category_name": "Food",
            "category_kind": "expense",
            "date": "2026-01-05",
            "note": "momo",
            "source": "",
        }
    ]
    model = Categorizer(min_samples=50).fit(transactions, categories)
    remaining = [category for category in categories if category["name"] != "Food"]
    prediction = model.predict(note="momo and tea", categories=remaining, kind="expense")
    assert prediction.category_name != "Food"
    assert prediction.category_id in {category["id"] for category in remaining}
