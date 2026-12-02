"""Smart expense categorisation: TF-IDF + logistic regression.

The model is trained per user from that user's own labelled transactions. When
there is not enough labelled history, a keyword fallback derived from the
user's category names still returns a useful suggestion.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import cross_val_score
from sklearn.pipeline import FeatureUnion, Pipeline

from ..features.transforms import normalize_text

KEYWORDS: dict[str, tuple[str, ...]] = {
    "Food": (
        "food",
        "momo",
        "lunch",
        "dinner",
        "breakfast",
        "tea",
        "coffee",
        "groceries",
        "vegetable",
        "fruit",
        "snack",
        "tiffin",
        "खाना",
        "खाजा",
        "चिया",
        "दाल",
        "भात",
    ),
    "Transport": (
        "bus",
        "taxi",
        "transport",
        "petrol",
        "fuel",
        "ride",
        "auto",
        "metro",
        "भाडा",
        "बस",
    ),
    "Shopping": ("shop", "shopping", "clothes", "shoe", "electronics", "order", "किनमेल", "लुगा"),
    "Health": ("health", "medicine", "doctor", "pharmacy", "hospital", "lab", "औषधि", "डाक्टर"),
    "Rent": ("rent", "घर भाडा"),
    "Utilities": ("electricity", "water", "internet", "bill", "बिजुली", "इन्टरनेट"),
    "Salary": ("salary", "तलब"),
    "Freelance": ("freelance", "project", "फ्रिल्यान्स"),
    "Gift": ("gift", "उपहार"),
    "Refund": ("refund", "फिर्ता"),
    "Investments": ("dividend", "interest", "investment", "लगानी"),
    "Other": ("miscellaneous", "donation", "temple", "मन्दिर"),
}


@dataclass
class CategoryAlternative:
    category_id: str
    category_name: str
    confidence: float


@dataclass
class CategoryPrediction:
    category_id: str | None
    category_name: str | None
    confidence: float
    method: str
    alternatives: list[CategoryAlternative] = field(default_factory=list)


class Categorizer:
    version = "categorizer-v1"

    def __init__(self, *, min_samples: int = 50) -> None:
        self.min_samples = min_samples
        self.samples = 0
        self.classes: list[str] = []
        self.train_accuracy: float | None = None
        self.cv_accuracy: float | None = None
        self.trained_at: datetime | None = None
        self._id_to_name: dict[str, str] = {}
        self._pipeline: Pipeline | None = None

    @property
    def trained(self) -> bool:
        return self._pipeline is not None

    def fit(
        self,
        transactions: list[dict[str, Any]],
        categories: list[dict[str, Any]],
    ) -> Categorizer:
        self._id_to_name = {str(c["id"]): str(c["name"]) for c in categories}
        rows = [
            row
            for row in transactions
            if row.get("type") == "expense"
            and row.get("category_id")
            and normalize_text(row.get("note"), row.get("source"))
        ]
        self.samples = len(rows)
        if self.samples < self.min_samples:
            return self

        texts = [normalize_text(row.get("note"), row.get("source")) for row in rows]
        labels = [str(row["category_id"]) for row in rows]
        self.classes = sorted(set(labels))
        if len(self.classes) < 2:
            return self

        pipeline = Pipeline(
            [
                (
                    "features",
                    FeatureUnion(
                        [
                            (
                                "word",
                                TfidfVectorizer(
                                    ngram_range=(1, 2),
                                    min_df=1,
                                    sublinear_tf=True,
                                    token_pattern=r"(?u)\b\w+\b",
                                ),
                            ),
                            (
                                "char",
                                TfidfVectorizer(
                                    analyzer="char_wb",
                                    ngram_range=(3, 5),
                                    min_df=1,
                                    sublinear_tf=True,
                                ),
                            ),
                        ]
                    ),
                ),
                (
                    "classifier",
                    LogisticRegression(
                        max_iter=2000,
                        class_weight="balanced",
                        C=4.0,
                    ),
                ),
            ]
        )
        pipeline.fit(texts, labels)
        self._pipeline = pipeline
        self.trained_at = datetime.now(UTC)
        self.train_accuracy = float(pipeline.score(texts, labels))

        # Cross-validation is diagnostic only; never block prediction on it.
        class_counts = {label: labels.count(label) for label in self.classes}
        folds = min(3, min(class_counts.values()))
        if folds >= 2:
            try:
                scores = cross_val_score(pipeline, texts, labels, cv=folds)
                self.cv_accuracy = float(scores.mean())
            except Exception:
                self.cv_accuracy = None
        return self

    def predict(
        self,
        *,
        note: str,
        source: str = "",
        categories: list[dict[str, Any]],
    ) -> CategoryPrediction:
        text = normalize_text(note, source)
        if self._pipeline is not None:
            probabilities = self._pipeline.predict_proba([text])[0]
            classes = list(self._pipeline.classes_)
            order = probabilities.argsort()[::-1]
            top = [
                CategoryAlternative(
                    category_id=str(classes[index]),
                    category_name=self._id_to_name.get(str(classes[index]), "Unknown"),
                    confidence=round(float(probabilities[index]), 4),
                )
                for index in order[:3]
            ]
            best = top[0]
            return CategoryPrediction(
                category_id=best.category_id,
                category_name=best.category_name,
                confidence=best.confidence,
                method="tfidf_logreg",
                alternatives=top[1:],
            )

        fallback = self._keyword_prediction(text, categories)
        return fallback

    def predict_keywords(
        self,
        *,
        note: str,
        source: str = "",
        categories: list[dict[str, Any]],
    ) -> CategoryPrediction:
        """Keyword-only prediction, used for income labels and cold starts."""
        return self._keyword_prediction(normalize_text(note, source), categories)

    def _keyword_prediction(
        self,
        text: str,
        categories: list[dict[str, Any]],
    ) -> CategoryPrediction:
        by_name = {str(c["name"]).lower(): c for c in categories}
        matches: list[tuple[int, dict[str, Any]]] = []
        for name, keywords in KEYWORDS.items():
            category = by_name.get(name.lower())
            if category is None:
                continue
            score = sum(1 for keyword in keywords if keyword in text)
            if score:
                matches.append((score, category))
        matches.sort(key=lambda item: item[0], reverse=True)

        if not matches:
            other = by_name.get("other")
            if other is not None:
                return CategoryPrediction(
                    category_id=str(other["id"]),
                    category_name=str(other["name"]),
                    confidence=0.25,
                    method="keyword_fallback",
                )
            return CategoryPrediction(
                category_id=None,
                category_name=None,
                confidence=0.0,
                method="keyword_fallback",
            )

        best_score, best = matches[0]
        total = sum(score for score, _ in matches)
        confidence = round(0.35 + 0.4 * (best_score / max(total, 1)), 4)
        alternatives = [
            CategoryAlternative(
                category_id=str(category["id"]),
                category_name=str(category["name"]),
                confidence=round(0.4 * (score / max(total, 1)), 4),
            )
            for score, category in matches[1:3]
        ]
        return CategoryPrediction(
            category_id=str(best["id"]),
            category_name=str(best["name"]),
            confidence=confidence,
            method="keyword_fallback",
            alternatives=alternatives,
        )
