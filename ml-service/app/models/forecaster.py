"""Monthly expense forecasting.

Model choice is driven by how much history is available and by a time-based
hold-out backtest:

* fewer than 6 months     -> insufficient data
* 6–11 months             -> linear trend
* 12–23 months            -> linear trend + annual seasonality
* 24+ months              -> the above compared with a simple ARIMA

The backtest MAE is always returned so the caller can judge reliability.
"""

from __future__ import annotations

import warnings
from dataclasses import dataclass, field

import numpy as np
import pandas as pd
from sklearn.linear_model import LinearRegression

try:  # statsmodels is optional at import time so models stay usable without it.
    from statsmodels.tsa.arima.model import ARIMA
except Exception:  # pragma: no cover - exercised only when statsmodels is absent
    ARIMA = None  # type: ignore[assignment]


@dataclass
class ForecastPoint:
    month: str
    amount: float
    lower: float
    upper: float


@dataclass
class ForecastResult:
    history: list[dict[str, float | str]] = field(default_factory=list)
    forecast: list[ForecastPoint] = field(default_factory=list)
    mae: float | None = None
    model: str = "none"
    months_used: int = 0
    insufficient_data: bool = False
    warnings: list[str] = field(default_factory=list)


def _month_number(month: str) -> int:
    return pd.Period(month, freq="M").month


def _seasonal_features(months: list[str]) -> np.ndarray:
    angles = np.array([2 * np.pi * (_month_number(month) - 1) / 12 for month in months])
    return np.column_stack([np.sin(angles), np.cos(angles)])


def _future_months(last_month: str, periods: int) -> list[str]:
    start = pd.Period(last_month, freq="M")
    return [str(start + offset) for offset in range(1, periods + 1)]


def _linear_predict(
    train_values: np.ndarray,
    train_months: list[str],
    future_months: list[str],
    *,
    seasonal: bool,
) -> np.ndarray:
    train_t = np.arange(len(train_values), dtype=float).reshape(-1, 1)
    future_t = np.arange(
        len(train_values), len(train_values) + len(future_months), dtype=float
    ).reshape(-1, 1)
    if seasonal:
        train_x = np.hstack([train_t, _seasonal_features(train_months)])
        future_x = np.hstack([future_t, _seasonal_features(future_months)])
    else:
        train_x = train_t
        future_x = future_t
    model = LinearRegression().fit(train_x, train_values)
    return np.clip(model.predict(future_x), 0.0, None)


def _arima_predict(
    train_values: np.ndarray,
    future_months: list[str],
) -> tuple[np.ndarray, np.ndarray, np.ndarray] | None:
    if ARIMA is None:
        return None
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            result = ARIMA(train_values, order=(1, 1, 1)).fit()
            forecast = result.get_forecast(steps=len(future_months))
            mean = np.asarray(forecast.predicted_mean, dtype=float)
            interval = np.asarray(forecast.conf_int(alpha=0.05), dtype=float)
        return (
            np.clip(mean, 0.0, None),
            np.clip(interval[:, 0], 0.0, None),
            np.clip(interval[:, 1], 0.0, None),
        )
    except Exception:
        return None


def _backtest_mae(
    values: np.ndarray,
    months: list[str],
    *,
    seasonal: bool,
) -> float | None:
    n = len(values)
    if n < 4:
        return None
    holdout = min(3, max(1, n // 4))
    train_n = n - holdout
    if train_n < 3:
        return None
    predicted = _linear_predict(
        values[:train_n],
        months[:train_n],
        months[train_n:],
        seasonal=seasonal,
    )
    return float(np.mean(np.abs(predicted - values[train_n:])))


def _arima_backtest_mae(values: np.ndarray, months: list[str]) -> float | None:
    n = len(values)
    if n < 8:
        return None
    holdout = min(3, max(1, n // 4))
    train_n = n - holdout
    prediction = _arima_predict(values[:train_n], months[train_n:])
    if prediction is None:
        return None
    mean, _, _ = prediction
    return float(np.mean(np.abs(mean - values[train_n:])))


class ExpenseForecaster:
    version = "forecaster-v1"

    def forecast(
        self,
        series: pd.Series,
        *,
        periods: int = 3,
        min_months: int = 6,
    ) -> ForecastResult:
        series = series.sort_index()
        values = series.to_numpy(dtype=float)
        months = [str(month) for month in series.index]
        n = len(values)

        if n < min_months:
            return ForecastResult(
                months_used=n,
                insufficient_data=True,
                warnings=[f"Need at least {min_months} complete months of expenses; found {n}."],
            )

        future_months = _future_months(months[-1], periods)
        candidates: list[tuple[str, float, np.ndarray, np.ndarray | None, np.ndarray | None]] = []

        linear_seasonal = n >= 12
        linear_name = "linear_seasonal" if linear_seasonal else "linear_trend"
        linear_prediction = _linear_predict(
            values,
            months,
            future_months,
            seasonal=linear_seasonal,
        )
        linear_mae = _backtest_mae(values, months, seasonal=linear_seasonal)
        candidates.append(
            (
                linear_name,
                linear_mae if linear_mae is not None else float("inf"),
                linear_prediction,
                None,
                None,
            )
        )

        if n >= 24:
            arima_prediction = _arima_predict(values, future_months)
            arima_mae = _arima_backtest_mae(values, months)
            if arima_prediction is not None:
                mean, lower, upper = arima_prediction
                candidates.append(
                    (
                        "arima",
                        arima_mae if arima_mae is not None else float("inf"),
                        mean,
                        lower,
                        upper,
                    )
                )

        chosen = min(candidates, key=lambda item: item[1])
        name, mae, prediction, lower, upper = chosen

        if lower is None or upper is None:
            # Residual-based interval for the linear models.
            train_t = np.arange(n, dtype=float).reshape(-1, 1)
            if linear_seasonal:
                train_x = np.hstack([train_t, _seasonal_features(months)])
            else:
                train_x = train_t
            fitted = LinearRegression().fit(train_x, values).predict(train_x)
            residual_std = float(np.std(values - fitted, ddof=1)) if n > 1 else 0.0
            horizon = np.arange(1, periods + 1, dtype=float)
            margin = 1.96 * residual_std * np.sqrt(1 + horizon)
            lower = np.clip(prediction - margin, 0.0, None)
            upper = prediction + margin

        points = [
            ForecastPoint(
                month=month,
                amount=round(float(amount), 2),
                lower=round(float(low), 2),
                upper=round(float(high), 2),
            )
            for month, amount, low, high in zip(
                future_months, prediction, lower, upper, strict=False
            )
        ]
        history = [
            {"month": month, "amount": round(float(value), 2)}
            for month, value in list(zip(months, values, strict=False))[-12:]
        ]
        warnings_out: list[str] = []
        if mae is None or not np.isfinite(mae):
            warnings_out.append(
                "Not enough history for a reliable backtest; treat the forecast as indicative."
            )
        median_value = float(np.median(values))
        if median_value > 0 and values[-1] > 2 * median_value:
            warnings_out.append(
                "The most recent month was more than twice the typical month; "
                "the forecast may be elevated by one-off spending."
            )
        return ForecastResult(
            history=history,
            forecast=points,
            mae=None if mae is None or not np.isfinite(mae) else round(float(mae), 2),
            model=name,
            months_used=n,
            warnings=warnings_out,
        )
