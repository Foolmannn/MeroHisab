from __future__ import annotations

from .conftest import client_for, make_settings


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


def test_income_categorization_uses_keywords(client):
    response = client.post(
        "/api/v1/categorize",
        json={"note": "monthly salary", "type": "income"},
    )
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["category_name"] == "Salary"
    assert data["method"] == "keyword_fallback"
    assert response.json()["meta"]["insufficient_data"] is True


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
