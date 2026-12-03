"""Smart expense and income categorisation: TF-IDF + logistic regression.

The model is trained per user from that user's own labelled transactions and
*seeded* with the built-in keyword catalogue (``app.categories``). Seeding
means every category the account owns — including the twenty default expense
and twelve default income categories — is represented in the training set even
when the user has only a handful of notes, so the model can suggest a brand
new category such as ``Travel`` or ``Education`` straight away.

When there is not enough labelled history for a model at all, a keyword
fallback derived from the same catalogue still returns a useful suggestion and
falls back to the matching ``Other`` category when nothing is recognised.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import cross_val_score
from sklearn.pipeline import FeatureUnion, Pipeline

from ..categories import (
    SEED_MIN_PERSONAL_ROWS,
    keyword_distribution,
    keyword_score,
    seed_texts,
)
from ..features.transforms import normalize_text

# How much weight the keyword distribution gets when it is blended with the
# trained model. The personal model keeps the final say; the keywords only
# close the gap for categories the model has never seen.
KEYWORD_BLEND_WEIGHT = 0.25
# Confidence assigned to the ``Other`` category when nothing at all matched.
OTHER_CONFIDENCE = 0.25
# Confidence of a keyword match that wins outright.
SINGLE_MATCH_CONFIDENCE = 0.75
KINDS = ("expense", "income")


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


@dataclass
class _KindModel:
    """A trained pipeline for one transaction kind."""

    kind: str
    pipeline: Pipeline
    classes: list[str]
    samples: int
    personal_rows: int
    seeded_rows: int
    train_accuracy: float | None = None
    cv_accuracy: float | None = None
    trained_at: datetime | None = None


def _build_pipeline() -> Pipeline:
    return Pipeline(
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


class Categorizer:
    version = "categorizer-v2"

    def __init__(self, *, min_samples: int = 50) -> None:
        self.min_samples = min_samples
        self.samples = 0
        self.classes: list[str] = []
        self.train_accuracy: float | None = None
        self.cv_accuracy: float | None = None
        self.trained_at: datetime | None = None
        self._id_to_name: dict[str, str] = {}
        self._id_to_kind: dict[str, str] = {}
        self._models: dict[str, _KindModel] = {}
        self._personal_counts: dict[str, int] = {kind: 0 for kind in KINDS}

    # -- introspection ----------------------------------------------------
    @property
    def trained(self) -> bool:
        """``True`` when at least one kind has a trained model."""
        return bool(self._models)

    def has_model(self, kind: str) -> bool:
        return kind in self._models

    def personal_samples(self, kind: str) -> int:
        """Number of the user's own labelled rows used for ``kind``."""
        model = self._models.get(kind)
        if model is not None:
            return model.personal_rows
        return self._personal_counts.get(kind, 0)

    def seeded_samples(self, kind: str) -> int:
        model = self._models.get(kind)
        return model.seeded_rows if model is not None else 0

    def trained_at_for(self, kind: str) -> datetime | None:
        model = self._models.get(kind)
        return model.trained_at if model is not None else None

    # -- training ---------------------------------------------------------
    def fit(
        self,
        transactions: list[dict[str, Any]],
        categories: list[dict[str, Any]],
        *,
        cross_validate: bool = False,
    ) -> Categorizer:
        """Train the categorizer.

        ``cross_validate`` is opt-in because it re-fits the pipeline several
        times; the prediction path does not need it, while the explicit
        training endpoint reports the metrics.
        """
        self._id_to_name = {str(c["id"]): str(c["name"]) for c in categories}
        self._id_to_kind = {str(c["id"]): str(c.get("kind") or "expense") for c in categories}
        self._models = {}
        self._personal_counts = {kind: 0 for kind in KINDS}

        personal: dict[str, list[tuple[str, str]]] = {kind: [] for kind in KINDS}
        for row in transactions:
            category_id = row.get("category_id")
            if not category_id:
                continue
            text = normalize_text(row.get("note"), row.get("source"))
            if not text:
                continue
            kind = self._row_kind(row, category_id)
            if kind is None:
                continue
            personal[kind].append((text, str(category_id)))
            self._personal_counts[kind] += 1

        self.samples = sum(len(rows) for rows in personal.values())
        seeded = self._seed_rows(categories, personal)

        for kind in KINDS:
            rows = personal[kind] + seeded[kind]
            classes = sorted({label for _, label in rows})
            if len(classes) < 2 or len(rows) < self.min_samples:
                continue
            # A model built only from the built-in keyword catalogue adds
            # nothing over the keyword fallback, which already knows how to
            # fall back to "Other" when a note is not recognised.
            if not personal[kind]:
                continue
            model = self._fit_kind(
                kind,
                rows,
                classes,
                personal_rows=len(personal[kind]),
                cross_validate=cross_validate,
            )
            self._models[kind] = model

        fitted = [model for model in self._models.values() if model.trained_at]
        if fitted:
            self.trained_at = max(model.trained_at for model in fitted)
        labels: set[str] = set()
        for kind in KINDS:
            labels.update(label for _, label in personal[kind])
            labels.update(label for _, label in seeded[kind])
        self.classes = sorted(labels)
        self.train_accuracy = self._weighted_mean("train_accuracy")
        self.cv_accuracy = self._weighted_mean("cv_accuracy")
        return self

    def _row_kind(self, row: dict[str, Any], category_id: Any) -> str | None:
        for candidate in (
            row.get("category_kind"),
            self._id_to_kind.get(str(category_id)),
            row.get("type"),
        ):
            kind = str(candidate or "").strip()
            if kind in KINDS:
                return kind
        return None

    def _seed_rows(
        self,
        categories: list[dict[str, Any]],
        personal: dict[str, list[tuple[str, str]]],
    ) -> dict[str, list[tuple[str, str]]]:
        """Return keyword examples for every thinly populated category."""
        counts: dict[tuple[str, str], int] = {}
        for kind, rows in personal.items():
            for _, label in rows:
                counts[(kind, label)] = counts.get((kind, label), 0) + 1

        seeded: dict[str, list[tuple[str, str]]] = {kind: [] for kind in KINDS}
        for category in categories:
            kind = str(category.get("kind") or "expense")
            if kind not in seeded:
                continue
            category_id = str(category["id"])
            if counts.get((kind, category_id), 0) >= SEED_MIN_PERSONAL_ROWS:
                continue
            for text in seed_texts(kind, str(category.get("name") or "")):
                seeded[kind].append((text, category_id))
        return seeded

    def _fit_kind(
        self,
        kind: str,
        rows: list[tuple[str, str]],
        classes: list[str],
        *,
        personal_rows: int,
        cross_validate: bool,
    ) -> _KindModel:
        texts = [text for text, _ in rows]
        labels = [label for _, label in rows]
        pipeline = _build_pipeline()
        pipeline.fit(texts, labels)

        # Report the accuracy on the user's own rows; the seeded keyword
        # examples are trivially predictable and would flatter the score.
        if personal_rows >= 2:
            personal_texts = texts[:personal_rows]
            personal_labels = labels[:personal_rows]
            train_accuracy = float(pipeline.score(personal_texts, personal_labels))
        else:
            train_accuracy = float(pipeline.score(texts, labels))

        model = _KindModel(
            kind=kind,
            pipeline=pipeline,
            classes=classes,
            samples=len(rows),
            personal_rows=personal_rows,
            seeded_rows=len(rows) - personal_rows,
            train_accuracy=train_accuracy,
            trained_at=datetime.now(UTC),
        )

        # Cross-validation is diagnostic only; never block prediction on it.
        class_counts = {label: labels.count(label) for label in classes}
        folds = min(3, min(class_counts.values()))
        if cross_validate and folds >= 2:
            try:
                scores = cross_val_score(pipeline, texts, labels, cv=folds)
                model.cv_accuracy = float(scores.mean())
            except Exception:
                model.cv_accuracy = None
        return model

    def _weighted_mean(self, attribute: str) -> float | None:
        """Average a per-kind metric, weighted by the user's own rows."""
        total = 0.0
        weight = 0.0
        for model in self._models.values():
            value = getattr(model, attribute)
            if value is None:
                continue
            total += float(value) * model.personal_rows
            weight += model.personal_rows
        if weight <= 0:
            return None
        return total / weight

    # -- prediction -------------------------------------------------------
    def predict(
        self,
        *,
        note: str,
        source: str = "",
        categories: list[dict[str, Any]],
        kind: str = "expense",
    ) -> CategoryPrediction:
        text = normalize_text(note, source)
        model = self._models.get(kind)
        if model is None:
            return self._keyword_prediction(text, categories, kind=kind)

        # Never suggest a category the account no longer owns.
        allowed = {
            str(category["id"])
            for category in categories
            if str(category.get("kind") or "expense") == kind
        }
        probabilities = model.pipeline.predict_proba([text])[0]
        model_scores = {
            str(class_id): float(probability)
            for class_id, probability in zip(model.pipeline.classes_, probabilities, strict=True)
            if str(class_id) in allowed
        }
        if not model_scores:
            return self._keyword_prediction(text, categories, kind=kind)

        keyword_scores = keyword_distribution(text, categories, kind)
        scores = self._blend(model_scores, keyword_scores)
        return self._ranked(scores, method="tfidf_logreg")

    def predict_keywords(
        self,
        *,
        note: str,
        source: str = "",
        categories: list[dict[str, Any]],
        kind: str = "expense",
    ) -> CategoryPrediction:
        """Keyword-only prediction, used when no model is available."""
        return self._keyword_prediction(normalize_text(note, source), categories, kind=kind)

    @staticmethod
    def _blend(
        model_scores: dict[str, float],
        keyword_scores: dict[str, float],
    ) -> dict[str, float]:
        """Combine the model probabilities with the keyword distribution."""
        combined = dict(model_scores)
        for category_id, score in keyword_scores.items():
            combined[category_id] = combined.get(category_id, 0.0) + (score * KEYWORD_BLEND_WEIGHT)
        total = sum(combined.values())
        if total <= 0:
            return {}
        return {category_id: score / total for category_id, score in combined.items()}

    def _ranked(self, scores: dict[str, float], *, method: str) -> CategoryPrediction:
        if not scores:
            return CategoryPrediction(
                category_id=None,
                category_name=None,
                confidence=0.0,
                method=method,
            )
        order = sorted(scores.items(), key=lambda item: item[1], reverse=True)
        ranked = [
            CategoryAlternative(
                category_id=category_id,
                category_name=self._id_to_name.get(category_id, "Unknown"),
                confidence=round(float(confidence), 4),
            )
            for category_id, confidence in order[:3]
        ]
        best = ranked[0]
        return CategoryPrediction(
            category_id=best.category_id,
            category_name=best.category_name,
            confidence=best.confidence,
            method=method,
            alternatives=ranked[1:],
        )

    def _keyword_prediction(
        self,
        text: str,
        categories: list[dict[str, Any]],
        *,
        kind: str = "expense",
    ) -> CategoryPrediction:
        by_id: dict[str, dict[str, Any]] = {}
        for category in categories:
            category_kind = str(category.get("kind") or "expense")
            if category_kind != kind:
                continue
            by_id[str(category["id"])] = category

        matches: list[tuple[float, str, dict[str, Any]]] = []
        for category_id, category in by_id.items():
            score = keyword_score(text, kind, str(category.get("name") or ""))
            if score > 0:
                matches.append((score, category_id, category))
        matches.sort(key=lambda item: item[0], reverse=True)

        if not matches:
            other = next(
                (
                    category
                    for category_id, category in by_id.items()
                    if str(category.get("name") or "").strip().lower() == "other"
                ),
                None,
            )
            if other is None:
                return CategoryPrediction(
                    category_id=None,
                    category_name=None,
                    confidence=0.0,
                    method="keyword_fallback",
                )
            return CategoryPrediction(
                category_id=str(other["id"]),
                category_name=str(other["name"]),
                confidence=OTHER_CONFIDENCE,
                method="keyword_fallback",
            )

        total = sum(score for score, _, _ in matches)
        best_score, best_id, best = matches[0]
        share = best_score / max(total, 1)
        confidence = SINGLE_MATCH_CONFIDENCE if len(matches) == 1 else round(0.35 + 0.4 * share, 4)
        alternatives = [
            CategoryAlternative(
                category_id=category_id,
                category_name=str(category.get("name") or "Unknown"),
                confidence=round(score / max(total, 1), 4),
            )
            for score, category_id, category in matches[1:3]
        ]
        return CategoryPrediction(
            category_id=best_id,
            category_name=str(best.get("name") or "Unknown"),
            confidence=confidence,
            method="keyword_fallback",
            alternatives=alternatives,
        )
