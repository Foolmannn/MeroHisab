"""The ML catalogue must never drift away from the React app's catalogue."""

from __future__ import annotations

import re
from pathlib import Path

from app.categories import (
    CATEGORY_KEYWORDS,
    DEFAULT_CATEGORIES,
    DEFAULT_EXPENSE_CATEGORIES,
    DEFAULT_INCOME_CATEGORIES,
    is_default_category,
    keywords_for,
    seed_texts,
)

FRONTEND_CATALOGUE = (
    Path(__file__).resolve().parents[2] / "src" / "services" / "defaultCategories.js"
)


def _frontend_categories() -> list[tuple[str, str]]:
    source = FRONTEND_CATALOGUE.read_text(encoding="utf-8")
    pairs = re.findall(r"\[\s*'([^']+)'\s*,\s*'(expense|income)'\s*\]", source)
    assert pairs, "no categories parsed from the frontend catalogue"
    return pairs


def test_ml_catalogue_matches_the_frontend_catalogue():
    assert list(DEFAULT_CATEGORIES) == _frontend_categories()


def test_the_catalogue_has_twenty_expense_and_twelve_income_categories():
    assert len(DEFAULT_EXPENSE_CATEGORIES) == 20
    assert len(DEFAULT_INCOME_CATEGORIES) == 12
    assert len(set(DEFAULT_EXPENSE_CATEGORIES)) == 20
    assert len(set(DEFAULT_INCOME_CATEGORIES)) == 12


def test_every_default_category_has_keyword_rules():
    for name, kind in DEFAULT_CATEGORIES:
        keywords = keywords_for(kind, name)
        assert keywords, f"{kind}/{name} has no keyword rules"
        assert all(keyword.strip() for keyword in keywords)
        assert is_default_category(kind, name)


def test_every_default_category_has_seed_examples():
    for name, kind in DEFAULT_CATEGORIES:
        seeds = seed_texts(kind, name)
        assert seeds, f"{kind}/{name} has no seeded training examples"
        assert len(seeds) == len(set(seeds))


def test_keyword_tables_only_cover_known_categories():
    for kind, names in CATEGORY_KEYWORDS.items():
        for name in names:
            assert (name, kind) in DEFAULT_CATEGORIES
