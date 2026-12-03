"""The default category catalogue and the keyword rules that back it.

The catalogue mirrors ``src/services/defaultCategories.js`` in the React app:
20 expense categories and 12 income categories. The ML service needs the same
list for two reasons:

* the keyword fallback must be able to suggest *any* default category, even
  for an account whose transaction history is far too small to train a model;
* the training set is *seeded* with keyword examples for every category the
  account owns, so a freshly created account still gets useful suggestions.

``tests/test_categories.py`` asserts that this list and the frontend list stay
in sync, and the keyword rules below are the single source of truth for both
the fallback and the seeded training rows.
"""

from __future__ import annotations

import re
from functools import lru_cache

DEFAULT_EXPENSE_CATEGORIES: tuple[str, ...] = (
    "Food",
    "Transport",
    "Rent",
    "Utilities",
    "Shopping",
    "Health",
    "Education",
    "Entertainment",
    "Subscriptions",
    "Household",
    "Communication",
    "Personal Care",
    "Travel",
    "Insurance",
    "Gifts & Donations",
    "Loan Repayment",
    "Bank Charges",
    "Taxes",
    "Pets",
    "Other",
)

DEFAULT_INCOME_CATEGORIES: tuple[str, ...] = (
    "Salary",
    "Freelance",
    "Business",
    "Investments",
    "Interest",
    "Rental Income",
    "Gift",
    "Scholarship",
    "Allowance",
    "Refund",
    "Selling",
    "Other",
)

DEFAULT_CATEGORIES: tuple[tuple[str, str], ...] = tuple(
    [(name, "expense") for name in DEFAULT_EXPENSE_CATEGORIES]
    + [(name, "income") for name in DEFAULT_INCOME_CATEGORIES]
)

# Keywords are matched case-insensitively on word boundaries, so "bus" never
# matches "business" and "charge" never matches "recharge". Multi-word phrases
# score higher than a single word because they are the more specific signal.
CATEGORY_KEYWORDS: dict[str, dict[str, tuple[str, ...]]] = {
    "expense": {
        "Food": (
            "food",
            "foods",
            "momo",
            "momos",
            "noodles",
            "lunch",
            "dinner",
            "breakfast",
            "tea",
            "coffee",
            "groceries",
            "grocery",
            "vegetable",
            "vegetables",
            "fruit",
            "fruits",
            "snack",
            "snacks",
            "tiffin",
            "restaurant",
            "cafe",
            "bakery",
            "bread",
            "khana",
            "khaja",
            "chai",
            "bhat",
            "thali",
            "sabzi",
            "खाना",
            "खाने",
            "खाजा",
            "चिया",
            "दाल",
            "भात",
            "रोटी",
            "सब्जी",
            "भोजन",
        ),
        "Transport": (
            "bus",
            "taxi",
            "transport",
            "petrol",
            "fuel",
            "diesel",
            "ride",
            "auto rickshaw",
            "rickshaw",
            "metro",
            "train fare",
            "parking",
            "toll",
            "bike fuel",
            "scooter",
            "bike",
            "बस",
            "टैक्सी",
            "भाडा",
            "पेट्रोल",
            "मेट्रो",
            "ऑटो",
            "रिक्शा",
        ),
        "Rent": (
            "rent",
            "rents",
            "rental",
            "house rent",
            "room rent",
            "rent payment",
            "monthly rent",
            "kharaya",
            "ghar bhada",
            "किराया",
            "घर भाडा",
            "मकान किराया",
        ),
        "Utilities": (
            "electricity",
            "electricity bill",
            "water",
            "water bill",
            "internet",
            "wifi",
            "utility bill",
            "gas bill",
            "bijuli",
            "pani bill",
            "बिजुली",
            "इन्टरनेट",
            "पानी बिल",
            "गैस बिल",
        ),
        "Shopping": (
            "shop",
            "shopping",
            "clothes",
            "clothing",
            "shoe",
            "shoes",
            "electronics",
            "online order",
            "mall",
            "dress",
            "shirt",
            "kapde",
            "कपड़े",
            "किनमेल",
            "लुगा",
            "जूता",
        ),
        "Health": (
            "health",
            "medicine",
            "medical",
            "doctor",
            "pharmacy",
            "hospital",
            "lab test",
            "clinic",
            "dental",
            "prescription",
            "checkup",
            "aushadhi",
            "doktar",
            "औषधि",
            "डाक्टर",
            "दवा",
            "अस्पताल",
            "लैब",
        ),
        "Education": (
            "education",
            "school",
            "school fees",
            "college",
            "tuition",
            "course",
            "textbook",
            "books",
            "book",
            "fees",
            "fee",
            "university",
            "exam",
            "coaching",
            "padhai",
            "पढ़ाई",
            "स्कूल",
            "कॉलेज",
            "फीस",
            "किताब",
            "ट्यूशन",
            "परीक्षा",
        ),
        "Entertainment": (
            "entertainment",
            "movie",
            "movies",
            "cinema",
            "concert",
            "party",
            "game",
            "gaming",
            "festival",
            "खेल",
            "फिल्म",
            "सिनेमा",
            "मनोरंजन",
            "पार्टी",
            "त्योहार",
        ),
        "Subscriptions": (
            "subscription",
            "subscriptions",
            "netflix",
            "spotify",
            "youtube premium",
            "hotstar",
            "prime video",
            "disney",
            "apple music",
            "google one",
            "membership fee",
            "सदस्यता",
            "सब्सक्रिप्शन",
        ),
        "Household": (
            "household",
            "furniture",
            "appliance",
            "fridge",
            "washing machine",
            "kitchen",
            "home decor",
            "cookware",
            "bedsheet",
            "mattress",
            "cleaning supplies",
            "सफ़ाई",
            "फर्नीचर",
            "घरेलू",
            "रसोई",
            "बर्तन",
        ),
        "Communication": (
            "mobile",
            "mobile recharge",
            "mobile bill",
            "phone bill",
            "airtime",
            "recharge",
            "sim card",
            "postpaid",
            "prepaid",
            "internet bill",
            "broadband",
            "communication",
            "मोबाइल",
            "रिचार्ज",
            "फोन बिल",
            "ब्रॉडबैंड",
        ),
        "Personal Care": (
            "personal care",
            "haircut",
            "barber",
            "salon",
            "beauty",
            "spa",
            "skincare",
            "cosmetics",
            "toothpaste",
            "gym",
            "gym membership",
            "grooming",
            "सलून",
            "हेयरकट",
            "जिम",
            "सौंदर्य",
        ),
        "Travel": (
            "travel",
            "trip",
            "flight",
            "airline",
            "air ticket",
            "hotel",
            "hotel booking",
            "holiday",
            "vacation",
            "luggage",
            "tourism",
            "visa fee",
            "yatra",
            "यात्रा",
            "ट्रिप",
            "फ्लाइट",
            "होटल",
            "टिकट",
            "छुट्टी",
        ),
        "Insurance": (
            "insurance",
            "premium",
            "policy",
            "lic",
            "life insurance",
            "vehicle insurance",
            "health insurance",
            "bima",
            "बीमा",
            "प्रीमियम",
        ),
        "Gifts & Donations": (
            "gift",
            "gifts",
            "donation",
            "donations",
            "charity",
            "present",
            "temple donation",
            "giving",
            "उपहार",
            "दान",
            "सहयोग",
            "भेंट",
            "मन्दिर दान",
        ),
        "Loan Repayment": (
            "loan",
            "loans",
            "emi",
            "loan repayment",
            "installment",
            "instalment",
            "repayment",
            "repay",
            "कर्ज",
            "कर्ज़",
            "ईएमआई",
            "किस्त",
            "लोन",
        ),
        "Bank Charges": (
            "bank charge",
            "bank fee",
            "service charge",
            "atm fee",
            "atm withdrawal",
            "maintenance charge",
            "surcharge",
            "transaction charge",
            "charge",
            "शुल्क",
            "बैंक चार्ज",
        ),
        "Taxes": (
            "tax",
            "taxes",
            "tax payment",
            "income tax",
            "property tax",
            "road tax",
            "vat",
            "gst",
            "कर",
            "टैक्स",
            "जीएसटी",
            "पेशागत कर",
        ),
        "Pets": (
            "pet",
            "pets",
            "dog",
            "cat",
            "puppy",
            "kitten",
            "vet",
            "veterinary",
            "pet food",
            "litter",
            "पालतू",
            "कुत्ता",
            "बिल्ली",
            "पशु",
        ),
        "Other": (
            "miscellaneous",
            "misc",
            "other",
            "unknown",
            "general expense",
            "unclassified",
            "विविध",
            "अन्य",
            "खर्च",
        ),
    },
    "income": {
        "Salary": (
            "salary",
            "salaries",
            "wages",
            "monthly salary",
            "paycheque",
            "paycheck",
            "payroll",
            "वेतन",
            "तलब",
            "मजदुरी",
        ),
        "Freelance": (
            "freelance",
            "freelance project",
            "freelancing",
            "side gig",
            "gig",
            "contract work",
            "client project",
            "फ्रिल्यान्स",
        ),
        "Business": (
            "business",
            "business income",
            "shop revenue",
            "turnover",
            "business sale",
            "client invoice",
            "invoice payment",
            "व्यापार",
            "दुकान",
            "बिजनेस",
        ),
        "Investments": (
            "investment",
            "investments",
            "dividend",
            "mutual fund",
            "share",
            "shares",
            "stock",
            "portfolio",
            "capital gain",
            "लगानी",
            "म्यूचुअल फंड",
            "डिविडेंड",
        ),
        "Interest": (
            "interest",
            "interest earned",
            "bank interest",
            "savings interest",
            "interest income",
            "ब्याज",
        ),
        "Rental Income": (
            "rental income",
            "rent received",
            "rent income",
            "tenant rent",
            "property rent",
            "house rent received",
            "rental",
            "किराया आय",
            "किराया प्राप्ति",
        ),
        "Gift": (
            "gift received",
            "gift income",
            "cash gift",
            "उपहार",
            "उपहार मिला",
        ),
        "Scholarship": (
            "scholarship",
            "stipend",
            "grant",
            "bursary",
            "fellowship",
            "छात्रवृत्ति",
            "वजीफा",
            "अनुदान",
        ),
        "Allowance": (
            "allowance",
            "pocket money",
            "maintenance allowance",
            "child allowance",
            "भत्ता",
            "गृह भत्ता",
            "पॉकेट मनी",
        ),
        "Refund": (
            "refund",
            "refunded",
            "refund received",
            "cashback",
            "money back",
            "reimbursement",
            "फिर्ता",
            "रिफंड",
            "वापसी",
        ),
        "Selling": (
            "selling",
            "sold",
            "sale proceeds",
            "selling old items",
            "resale",
            "scrap sale",
            "bechna",
            "बिक्री",
            "बेचा",
        ),
        "Other": (
            "other income",
            "miscellaneous income",
            "bonus",
            "incentive",
            "prize",
            "award",
            "अन्य आय",
            "बोनस",
        ),
    },
}

# A category with at least this many personal rows is trained from the user's
# own history alone; thinner categories are topped up with keyword examples.
SEED_MIN_PERSONAL_ROWS = 4
# Upper bound on the keyword examples used to seed one category.
SEED_MAX_EXAMPLES = 16


@lru_cache(maxsize=512)
def _keyword_pattern(keyword: str) -> re.Pattern[str]:
    """Compile a keyword into a word-boundary aware regular expression."""
    escaped = re.escape(keyword.strip())
    # Allow a simple plural suffix so "pet" also matches "pets".
    suffix = "" if escaped.endswith("s") else "(?:es)?"
    return re.compile(rf"(?<!\w){escaped}{suffix}(?!\w)")


@lru_cache(maxsize=512)
def _keyword_weight(keyword: str) -> int:
    """Multi-word phrases are a stronger signal than a single word."""
    return max(1, len(keyword.split()))


def normalized_name(name: str) -> str:
    """Return a comparable form of a category name (``&`` and spaces collapse)."""
    cleaned = "".join(char if char.isalnum() else " " for char in name.lower())
    return " ".join(cleaned.split())


def name_tokens(name: str) -> tuple[str, ...]:
    """Return the meaningful words of a category name."""
    return tuple(token for token in normalized_name(name).split() if len(token) >= 3)


def is_default_category(kind: str, name: str) -> bool:
    """Return ``True`` when ``name`` is part of the default catalogue."""
    return name in CATEGORY_KEYWORDS.get(kind, {})


def keywords_for(kind: str, name: str) -> tuple[str, ...]:
    """Return the keyword rules that describe a category.

    Default categories use the curated table. Categories a user created
    themselves fall back to the words of their own name, so a custom
    "School Fees" category is still learnable.
    """
    curated = CATEGORY_KEYWORDS.get(kind, {}).get(name)
    if curated:
        return curated
    return name_tokens(name)


def seed_texts(kind: str, name: str) -> tuple[str, ...]:
    """Return the short example texts used to seed a category in training."""
    texts: list[str] = []
    curated = CATEGORY_KEYWORDS.get(kind, {}).get(name)
    if curated:
        texts.extend(curated)
        whole = normalized_name(name)
        if whole:
            texts.append(whole)
    else:
        whole = normalized_name(name)
        if whole:
            texts.append(whole)
        texts.extend(name_tokens(name))
    # Preserve order while removing duplicates.
    unique = list(dict.fromkeys(text for text in texts if text))
    return tuple(unique[:SEED_MAX_EXAMPLES])


def keyword_score(text: str, kind: str, name: str) -> float:
    """Return how strongly ``text`` matches the keyword rules of a category."""
    if not text:
        return 0.0
    score = 0.0
    for keyword in keywords_for(kind, name):
        if _keyword_pattern(keyword).search(text):
            score += _keyword_weight(keyword)
    return score


def keyword_distribution(
    text: str,
    categories: list[dict[str, object]],
    kind: str,
) -> dict[str, float]:
    """Return the keyword match distribution over the user's categories.

    The result maps category ids to a probability-like weight that sums to
    one. Categories without any keyword hit are omitted.
    """
    scores: dict[str, float] = {}
    for category in categories:
        category_kind = str(category.get("kind") or "expense")
        if category_kind != kind:
            continue
        score = keyword_score(text, kind, str(category.get("name") or ""))
        if score > 0:
            scores[str(category["id"])] = score
    total = sum(scores.values())
    if total <= 0:
        return {}
    return {category_id: score / total for category_id, score in scores.items()}
