"""Deterministic synthetic household data.

This is the bootstrap source: it lets every model endpoint be built and
tested before any personal financial history exists. Nothing here is ever
written to Supabase — the generated rows live in memory only.
"""

from __future__ import annotations

import uuid
from datetime import date, datetime, time
from functools import lru_cache
from typing import Any

import numpy as np

from ..categories import DEFAULT_CATEGORIES
from ..utils import (
    add_months,
    add_months_to_date,
    month_range,
    parse_month,
    round_amount,
)

# (name, kind, color) — mirrors the default catalogue of the React app.
CATEGORY_SPECS: tuple[tuple[str, str, str], ...] = (
    ("Food", "expense", "#C2593F"),
    ("Transport", "expense", "#2E7D5B"),
    ("Rent", "expense", "#6E6359"),
    ("Utilities", "expense", "#9C8F82"),
    ("Shopping", "expense", "#A97216"),
    ("Health", "expense", "#B83B3B"),
    ("Education", "expense", "#3F6C9B"),
    ("Entertainment", "expense", "#8C4FA3"),
    ("Subscriptions", "expense", "#5A7D9A"),
    ("Household", "expense", "#7E7166"),
    ("Communication", "expense", "#4F8A8B"),
    ("Personal Care", "expense", "#B56576"),
    ("Travel", "expense", "#2C6E9B"),
    ("Insurance", "expense", "#5F6B7A"),
    ("Gifts & Donations", "expense", "#A97216"),
    ("Loan Repayment", "expense", "#6E6359"),
    ("Bank Charges", "expense", "#9C8F82"),
    ("Taxes", "expense", "#8A6A3B"),
    ("Pets", "expense", "#7A8B3F"),
    ("Other", "expense", "#7E7166"),
    ("Salary", "income", "#2E7D5B"),
    ("Freelance", "income", "#52B788"),
    ("Business", "income", "#3F8F5B"),
    ("Investments", "income", "#6E6359"),
    ("Interest", "income", "#7E7166"),
    ("Rental Income", "income", "#4F8A8B"),
    ("Gift", "income", "#A97216"),
    ("Scholarship", "income", "#3F6C9B"),
    ("Allowance", "income", "#B56576"),
    ("Refund", "income", "#C2593F"),
    ("Selling", "income", "#8C4FA3"),
    ("Other", "income", "#9C8F82"),
)

NOTES: dict[str, tuple[str, ...]] = {
    "Food": (
        "momo and tea",
        "lunch at office",
        "groceries",
        "vegetables and fruit",
        "दाल भात",
        "खाजा",
        "चिया",
        "morning breakfast",
        "dinner with family",
        "snacks",
    ),
    "Transport": (
        "bus fare",
        "taxi ride",
        "petrol",
        "bike fuel",
        "भाडा",
        "बस भाडा",
        "auto rickshaw",
        "metro card",
    ),
    "Rent": ("house rent", "घर भाडा", "monthly rent"),
    "Utilities": ("electricity bill", "water bill", "internet", "बिजुली बिल", "इन्टरनेट"),
    "Shopping": (
        "clothes",
        "shoe purchase",
        "electronics",
        "online order",
        "किनमेल",
        "नयाँ लुगा",
        "gift shopping",
    ),
    "Health": (
        "medicine",
        "doctor visit",
        "pharmacy",
        "lab test",
        "औषधि",
        "डाक्टर",
        "hospital checkup",
    ),
    "Education": (
        "school fees",
        "tuition class",
        "course fee",
        "exam fee",
        "textbook purchase",
        "स्कूल फीस",
        "ट्यूशन कक्षा",
    ),
    "Entertainment": (
        "movie ticket",
        "concert tickets",
        "weekend gaming",
        "festival entry",
        "फिल्म टिकट",
        "त्योहार",
    ),
    "Subscriptions": (
        "netflix subscription",
        "spotify subscription",
        "youtube premium",
        "hotstar subscription",
    ),
    "Household": (
        "household furniture",
        "kitchen appliance",
        "washing machine repair",
        "cleaning supplies",
        "घरेलू सामान",
    ),
    "Communication": (
        "mobile recharge",
        "phone bill",
        "internet bill",
        "sim card",
        "मोबाइल रिचार्ज",
    ),
    "Personal Care": (
        "haircut",
        "salon visit",
        "gym membership",
        "skincare products",
        "सलून",
    ),
    "Travel": (
        "family trip",
        "flight tickets",
        "hotel booking",
        "holiday luggage",
        "यात्रा बुकिंग",
    ),
    "Insurance": (
        "life insurance premium",
        "vehicle insurance policy",
        "health insurance renewal",
        "बीमा प्रीमियम",
    ),
    "Gifts & Donations": (
        "gift for cousin",
        "temple donation",
        "charity contribution",
        "उपहार",
        "मन्दिर दान",
    ),
    "Loan Repayment": (
        "loan emi",
        "monthly installment",
        "bank loan repayment",
        "ईएमआई किस्त",
    ),
    "Bank Charges": (
        "bank service charge",
        "atm withdrawal fee",
        "account maintenance charge",
        "बैंक शुल्क",
    ),
    "Taxes": (
        "income tax payment",
        "property tax",
        "gst payment",
        "जीएसटी भुक्तानी",
    ),
    "Pets": (
        "pet food",
        "vet visit for puppy",
        "cat litter",
        "कुत्ता दाना",
    ),
    "Other": ("miscellaneous", "cash withdrawal", "unknown expense", "विविध खर्च"),
    "Salary": ("monthly salary", "तलब"),
    "Freelance": ("freelance project", "side gig", "फ्रिल्यान्स"),
    "Business": (
        "business income",
        "shop revenue",
        "client invoice payment",
        "व्यापार आय",
    ),
    "Investments": ("dividend", "mutual fund return", "लगानी प्रतिफल"),
    "Interest": ("bank interest", "interest earned", "ब्याज"),
    "Rental Income": ("rent received from tenant", "rental income", "किराया आय"),
    "Gift": ("gift received", "उपहार"),
    "Scholarship": ("scholarship grant", "stipend", "छात्रवृत्ति"),
    "Allowance": ("monthly allowance", "pocket money", "भत्ता"),
    "Refund": ("refund", "फिर्ता"),
    "Selling": ("sold old laptop", "sale proceeds", "बिक्री"),
}

BUDGET_BASE = {
    "Food": 7000,
    "Transport": 3000,
    "Shopping": 5000,
    "Health": 2000,
    "Rent": 16000,
    "Utilities": 3000,
    "Education": 2500,
    "Entertainment": 1500,
    "Subscriptions": 800,
    "Household": 2000,
    "Communication": 1000,
    "Personal Care": 1500,
    "Travel": 4000,
    "Insurance": 2500,
    "Gifts & Donations": 1000,
    "Loan Repayment": 4500,
    "Bank Charges": 500,
    "Taxes": 2000,
    "Pets": 1500,
    "Other": 4000,
}


def _category_id(seed: int, kind: str, name: str) -> str:
    return str(uuid.uuid5(uuid.NAMESPACE_URL, f"merohisab:synthetic:{seed}:{kind}:{name}"))


def _default_end_month() -> str:
    """The exclusive first day of the current month (data through last month)."""
    today = date.today()
    return f"{today.year:04d}-{today.month:02d}"


def _days_in_month(month: str) -> int:
    first = date.fromisoformat(f"{month}-01")
    if first.month == 12:
        following = date(first.year + 1, 1, 1)
    else:
        following = date(first.year, first.month + 1, 1)
    return (following - first).days


@lru_cache(maxsize=32)
def _generate_cached(seed: int, months: int, end_month: str) -> dict[str, Any]:
    rng = np.random.default_rng(seed)
    # Months are [end_month - months, end_month); end_month is exclusive.
    all_months = month_range(_subtract_months(end_month, months), end_month)
    if not all_months:
        all_months = [end_month]

    categories: list[dict[str, Any]] = []
    # "Other" exists for both kinds, so categories are keyed by kind *and* name.
    category_by_key: dict[tuple[str, str], dict[str, Any]] = {}
    for name, kind, color in CATEGORY_SPECS:
        category = {
            "id": _category_id(seed, kind, name),
            "name": name,
            "kind": kind,
            "color": color,
            "icon": None,
            "is_default": (name, kind) in set(DEFAULT_CATEGORIES),
        }
        categories.append(category)
        category_by_key[(kind, name)] = category

    transactions: list[dict[str, Any]] = []
    anomaly_ids: list[str] = []
    sequence = 0

    def add(
        day: date,
        *,
        tx_type: str,
        amount: float,
        category_name: str,
        note: str,
        source: str = "",
        rng_hour: int | None = None,
    ) -> dict[str, Any]:
        nonlocal sequence
        sequence += 1
        category = category_by_key[(tx_type, category_name)]
        hour = rng_hour if rng_hour is not None else int(rng.integers(7, 22))
        minute = int(rng.integers(0, 60))
        created = datetime.combine(day, time(hour=hour, minute=minute)).isoformat()
        tx = {
            "id": str(uuid.uuid5(uuid.NAMESPACE_URL, f"merohisab:synthetic:{seed}:tx:{sequence}")),
            "user_id": "synthetic",
            "type": tx_type,
            "amount": round(float(amount), 2),
            "category_id": category["id"],
            "category_name": category["name"],
            "category_kind": category["kind"],
            "date": day.isoformat(),
            "note": note,
            "source": source,
            "created_at": created,
        }
        transactions.append(tx)
        return tx

    def random_day(month: str, *, day: int | None = None) -> date:
        days = _days_in_month(month)
        chosen = day if day is not None else int(rng.integers(1, days + 1))
        chosen = min(max(chosen, 1), days)
        return date.fromisoformat(f"{month}-{chosen:02d}")

    for month in all_months:
        # Income -------------------------------------------------------------
        salary = float(rng.normal(58000, 3500))
        add(
            random_day(month, day=1),
            tx_type="income",
            amount=max(25000, salary),
            category_name="Salary",
            note=str(rng.choice(NOTES["Salary"])),
            source="salary",
            rng_hour=9,
        )
        if rng.random() < 0.62:
            add(
                random_day(month),
                tx_type="income",
                amount=float(rng.uniform(3000, 18000)),
                category_name="Freelance",
                note=str(rng.choice(NOTES["Freelance"])),
                source="freelance",
            )
        if rng.random() < 0.22:
            add(
                random_day(month),
                tx_type="income",
                amount=float(rng.uniform(1000, 6000)),
                category_name="Gift",
                note=str(rng.choice(NOTES["Gift"])),
                source="gift",
            )
        if rng.random() < 0.15:
            add(
                random_day(month),
                tx_type="income",
                amount=float(rng.uniform(500, 2500)),
                category_name="Refund",
                note=str(rng.choice(NOTES["Refund"])),
                source="refund",
            )
        if rng.random() < 0.25:
            add(
                random_day(month),
                tx_type="income",
                amount=float(rng.uniform(800, 4000)),
                category_name="Investments",
                note=str(rng.choice(NOTES["Investments"])),
                source="investment",
            )
        if rng.random() < 0.30:
            add(
                random_day(month),
                tx_type="income",
                amount=float(rng.uniform(2500, 15000)),
                category_name="Business",
                note=str(rng.choice(NOTES["Business"])),
                source="business",
            )
        if rng.random() < 0.35:
            add(
                random_day(month),
                tx_type="income",
                amount=float(rng.uniform(150, 1800)),
                category_name="Interest",
                note=str(rng.choice(NOTES["Interest"])),
                source="interest",
            )
        if rng.random() < 0.18:
            add(
                random_day(month),
                tx_type="income",
                amount=float(rng.uniform(8000, 22000)),
                category_name="Rental Income",
                note=str(rng.choice(NOTES["Rental Income"])),
                source="rental",
            )
        if rng.random() < 0.08:
            add(
                random_day(month),
                tx_type="income",
                amount=float(rng.uniform(3000, 25000)),
                category_name="Scholarship",
                note=str(rng.choice(NOTES["Scholarship"])),
                source="scholarship",
            )
        if rng.random() < 0.20:
            add(
                random_day(month),
                tx_type="income",
                amount=float(rng.uniform(1000, 6000)),
                category_name="Allowance",
                note=str(rng.choice(NOTES["Allowance"])),
                source="allowance",
            )
        if rng.random() < 0.12:
            add(
                random_day(month),
                tx_type="income",
                amount=float(rng.uniform(500, 9000)),
                category_name="Selling",
                note=str(rng.choice(NOTES["Selling"])),
                source="selling",
            )

        # Fixed monthly expenses --------------------------------------------
        add(
            random_day(month, day=2),
            tx_type="expense",
            amount=float(rng.normal(15500, 700)),
            category_name="Rent",
            note=str(rng.choice(NOTES["Rent"])),
        )
        add(
            random_day(month, day=5),
            tx_type="expense",
            amount=float(rng.normal(2400, 500)),
            category_name="Utilities",
            note=str(rng.choice(NOTES["Utilities"])),
        )
        add(
            random_day(month, day=8),
            tx_type="expense",
            amount=float(rng.normal(650, 60)),
            category_name="Subscriptions",
            note=str(rng.choice(NOTES["Subscriptions"])),
        )
        add(
            random_day(month, day=12),
            tx_type="expense",
            amount=float(rng.normal(800, 120)),
            category_name="Communication",
            note=str(rng.choice(NOTES["Communication"])),
        )
        if rng.random() < 0.5:
            add(
                random_day(month, day=14),
                tx_type="expense",
                amount=float(rng.normal(4500, 400)),
                category_name="Insurance",
                note=str(rng.choice(NOTES["Insurance"])),
            )
        if rng.random() < 0.35:
            add(
                random_day(month, day=16),
                tx_type="expense",
                amount=float(rng.normal(9000, 700)),
                category_name="Loan Repayment",
                note=str(rng.choice(NOTES["Loan Repayment"])),
            )

        # Variable expenses --------------------------------------------------
        for _ in range(int(rng.integers(9, 15))):
            add(
                random_day(month),
                tx_type="expense",
                amount=float(rng.lognormal(mean=5.6, sigma=0.45)),
                category_name="Food",
                note=str(rng.choice(NOTES["Food"])),
            )
        for _ in range(int(rng.integers(10, 18))):
            add(
                random_day(month),
                tx_type="expense",
                amount=float(rng.lognormal(mean=5.0, sigma=0.5)),
                category_name="Transport",
                note=str(rng.choice(NOTES["Transport"])),
            )
        for _ in range(int(rng.integers(2, 5))):
            add(
                random_day(month),
                tx_type="expense",
                amount=float(rng.lognormal(mean=7.0, sigma=0.5)),
                category_name="Shopping",
                note=str(rng.choice(NOTES["Shopping"])),
            )
        for _ in range(int(rng.integers(0, 3))):
            add(
                random_day(month),
                tx_type="expense",
                amount=float(rng.lognormal(mean=6.2, sigma=0.5)),
                category_name="Health",
                note=str(rng.choice(NOTES["Health"])),
            )
        for _ in range(int(rng.integers(2, 5))):
            add(
                random_day(month),
                tx_type="expense",
                amount=float(rng.lognormal(mean=6.8, sigma=0.5)),
                category_name="Other",
                note=str(rng.choice(NOTES["Other"])),
            )
        for _ in range(int(rng.integers(0, 3))):
            add(
                random_day(month),
                tx_type="expense",
                amount=float(rng.lognormal(mean=7.8, sigma=0.5)),
                category_name="Education",
                note=str(rng.choice(NOTES["Education"])),
            )
        for _ in range(int(rng.integers(1, 4))):
            add(
                random_day(month),
                tx_type="expense",
                amount=float(rng.lognormal(mean=6.8, sigma=0.5)),
                category_name="Entertainment",
                note=str(rng.choice(NOTES["Entertainment"])),
            )
        if rng.random() < 0.5:
            add(
                random_day(month),
                tx_type="expense",
                amount=float(rng.lognormal(mean=8.5, sigma=0.5)),
                category_name="Household",
                note=str(rng.choice(NOTES["Household"])),
            )
        for _ in range(int(rng.integers(0, 3))):
            add(
                random_day(month),
                tx_type="expense",
                amount=float(rng.lognormal(mean=7.0, sigma=0.5)),
                category_name="Personal Care",
                note=str(rng.choice(NOTES["Personal Care"])),
            )
        if rng.random() < 0.35:
            add(
                random_day(month),
                tx_type="expense",
                amount=float(rng.lognormal(mean=9.4, sigma=0.5)),
                category_name="Travel",
                note=str(rng.choice(NOTES["Travel"])),
            )
        if rng.random() < 0.4:
            add(
                random_day(month),
                tx_type="expense",
                amount=float(rng.lognormal(mean=7.6, sigma=0.5)),
                category_name="Gifts & Donations",
                note=str(rng.choice(NOTES["Gifts & Donations"])),
            )
        if rng.random() < 0.5:
            add(
                random_day(month),
                tx_type="expense",
                amount=float(rng.lognormal(mean=5.7, sigma=0.4)),
                category_name="Bank Charges",
                note=str(rng.choice(NOTES["Bank Charges"])),
            )
        if rng.random() < 0.25:
            add(
                random_day(month),
                tx_type="expense",
                amount=float(rng.lognormal(mean=8.5, sigma=0.5)),
                category_name="Taxes",
                note=str(rng.choice(NOTES["Taxes"])),
            )
        if rng.random() < 0.35:
            add(
                random_day(month),
                tx_type="expense",
                amount=float(rng.lognormal(mean=7.3, sigma=0.5)),
                category_name="Pets",
                note=str(rng.choice(NOTES["Pets"])),
            )

    # Injected anomalies in the last three months --------------------------
    anomaly_specs = [
        ("Health", 22000, "Emergency hospital visit", -2),
        ("Shopping", 62000, "New laptop purchase", -2),
        ("Gifts & Donations", 15000, "Wedding gift contribution", -1),
        ("Travel", 48000, "Family trip flight tickets", -1),
    ]
    for category_name, base_amount, note, month_offset in anomaly_specs:
        target_month = all_months[max(0, len(all_months) + month_offset)]
        tx = add(
            random_day(target_month),
            tx_type="expense",
            amount=float(base_amount * rng.uniform(0.85, 1.15)),
            category_name=category_name,
            note=note,
        )
        anomaly_ids.append(tx["id"])

    # Budgets ---------------------------------------------------------------
    budgets: list[dict[str, Any]] = []
    budget_months = all_months[-6:]
    for month in budget_months:
        total = 0.0
        for name, base in BUDGET_BASE.items():
            amount = round_amount(float(base * rng.uniform(0.9, 1.15)), step=100)
            total += amount
            budgets.append(
                {
                    "id": str(
                        uuid.uuid5(
                            uuid.NAMESPACE_URL,
                            f"merohisab:synthetic:{seed}:budget:{month}:{name}",
                        )
                    ),
                    "month": month,
                    "category_id": category_by_key[("expense", name)]["id"],
                    "category_name": name,
                    "amount": amount,
                }
            )
        budgets.append(
            {
                "id": str(
                    uuid.uuid5(
                        uuid.NAMESPACE_URL,
                        f"merohisab:synthetic:{seed}:budget:{month}:overall",
                    )
                ),
                "month": month,
                "category_id": None,
                "category_name": None,
                "amount": round_amount(total, step=100),
            }
        )

    # Savings goals and contributions --------------------------------------
    goal_specs = (
        {
            "key": "emergency",
            "name": "Emergency fund",
            "target": 180000.0,
            "target_offset": 6,
            "monthly": 5000.0,
            "stop_offset": 0,
            "jitter": 0.15,
        },
        {
            "key": "laptop",
            "name": "New laptop",
            "target": 120000.0,
            "target_offset": 3,
            "monthly": 3500.0,
            "stop_offset": -4,
            "jitter": 0.10,
        },
        {
            "key": "trip",
            "name": "Family trip",
            "target": 50000.0,
            "target_offset": 1,
            "monthly": 6000.0,
            "stop_offset": 0,
            "jitter": 0.10,
        },
    )
    savings_goals: list[dict[str, Any]] = []
    savings_contributions: list[dict[str, Any]] = []
    target_base = date.fromisoformat(f"{end_month}-01")

    for spec in goal_specs:
        goal_id = str(
            uuid.uuid5(uuid.NAMESPACE_URL, f"merohisab:synthetic:{seed}:goal:{spec['key']}")
        )
        goal_target = float(spec["target"])
        last_month = add_months(end_month, int(spec["stop_offset"]))
        saved = 0.0
        contribution_number = 0

        for month in all_months:
            if month > last_month:
                continue
            amount = round(
                float(spec["monthly"]) * rng.uniform(1.0 - spec["jitter"], 1.0 + spec["jitter"]),
                2,
            )
            amount = min(amount, max(goal_target - saved, 0.0))
            if amount <= 0:
                break
            saved += amount
            contribution_number += 1
            savings_contributions.append(
                {
                    "id": str(
                        uuid.uuid5(
                            uuid.NAMESPACE_URL,
                            f"merohisab:synthetic:{seed}:contribution:{spec['key']}:"
                            f"{contribution_number}",
                        )
                    ),
                    "goal_id": goal_id,
                    "amount": round(amount, 2),
                    "date": random_day(month).isoformat(),
                }
            )

        savings_goals.append(
            {
                "id": goal_id,
                "name": spec["name"],
                "target_amount": goal_target,
                "target_date": add_months_to_date(
                    target_base, int(spec["target_offset"])
                ).isoformat(),
                "status": "completed" if saved >= goal_target else "active",
                "created_at": f"{all_months[0]}-01T09:00:00",
            }
        )

    # Loans and repayments --------------------------------------------------
    loan_specs = (
        {
            "key": "home-renovation",
            "direction": "borrow",
            "counterparty": "Sita Bank",
            "principal": 200000.0,
            "status": "partially_repaid",
            "start_offset": -8,
            "due_offset": 6,
            "repayment_months": 5,
            "monthly_repayment": 9000.0,
        },
        {
            "key": "friend-loan",
            "direction": "lend",
            "counterparty": "Ramesh",
            "principal": 50000.0,
            "status": "pending",
            "start_offset": -3,
            "due_offset": 4,
            "repayment_months": 0,
            "monthly_repayment": 0.0,
        },
        {
            "key": "office-advance",
            "direction": "borrow",
            "counterparty": "Office credit union",
            "principal": 30000.0,
            "status": "repaid",
            "start_offset": -14,
            "due_offset": -2,
            "repayment_months": 6,
            "monthly_repayment": 5000.0,
        },
    )
    loans: list[dict[str, Any]] = []
    loan_repayments: list[dict[str, Any]] = []

    for spec in loan_specs:
        loan_id = str(
            uuid.uuid5(uuid.NAMESPACE_URL, f"merohisab:synthetic:{seed}:loan:{spec['key']}")
        )
        start_month = add_months(end_month, int(spec["start_offset"]))
        due_month = add_months(end_month, int(spec["due_offset"]))
        loans.append(
            {
                "id": loan_id,
                "direction": spec["direction"],
                "principal_amount": float(spec["principal"]),
                "status": spec["status"],
                "date": f"{start_month}-01",
                "due_date": f"{due_month}-01",
            }
        )

        repayment_count = int(spec["repayment_months"])
        if repayment_count <= 0:
            continue
        repayment_months = all_months[-repayment_count:]
        for index, month in enumerate(repayment_months, start=1):
            amount = float(spec["monthly_repayment"]) * rng.uniform(0.95, 1.05)
            loan_repayments.append(
                {
                    "id": str(
                        uuid.uuid5(
                            uuid.NAMESPACE_URL,
                            f"merohisab:synthetic:{seed}:repayment:{spec['key']}:{index}",
                        )
                    ),
                    "loan_id": loan_id,
                    "amount": round(amount, 2),
                    "date": random_day(month).isoformat(),
                }
            )

    transactions.sort(key=lambda row: (row["date"], row["created_at"]))
    return {
        "transactions": transactions,
        "categories": categories,
        "budgets": budgets,
        "savings_goals": savings_goals,
        "savings_contributions": savings_contributions,
        "loans": loans,
        "loan_repayments": loan_repayments,
        "known_anomaly_ids": anomaly_ids,
        "months": months,
        "seed": seed,
        "end_month": end_month,
    }


def _subtract_months(month: str, delta: int) -> str:
    year, month_number = (int(part) for part in parse_month(month).split("-"))
    year += (month_number - 1 - delta) // 12
    month_number = (month_number - 1 - delta) % 12 + 1
    return f"{year:04d}-{month_number:02d}"


def generate_dataset(
    *,
    seed: int = 42,
    months: int = 18,
    end_month: str | None = None,
) -> dict[str, Any]:
    """Return a deterministic, in-memory dataset.

    ``end_month`` is the exclusive upper bound (``YYYY-MM``). By default it is
    the first day of the current month, so only complete months are generated.
    """
    resolved_end = parse_month(end_month) if end_month else _default_end_month()
    return _generate_cached(int(seed), max(1, int(months)), resolved_end)


def clear_cache() -> None:
    _generate_cached.cache_clear()
