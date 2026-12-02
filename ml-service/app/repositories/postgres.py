"""Live data repository backed by the Supabase Postgres pooler."""

from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
from typing import Any

from ..db import Database
from ..utils import parse_month


def _iso(value: Any) -> str | None:
    if value is None:
        return None
    if isinstance(value, datetime):
        return value.isoformat()
    if isinstance(value, date):
        return value.isoformat()
    return str(value)


def _float(value: Any) -> float:
    if isinstance(value, Decimal):
        return float(value)
    return float(value or 0)


class PostgresRepository:
    source = "live"

    def __init__(self, database: Database) -> None:
        self._db = database

    def get_transactions(
        self,
        user_id: str,
        *,
        start: str | None = None,
        end: str | None = None,
    ) -> list[dict[str, Any]]:
        where = ["t.user_id = %s"]
        params: list[Any] = [user_id]
        if start:
            where.append("t.date >= %s")
            params.append(start)
        if end:
            where.append("t.date <= %s")
            params.append(end)
        query = f"""
            select t.id, t.user_id, t.type, t.amount, t.category_id,
                   c.name as category_name, c.kind as category_kind,
                   t.date, t.note, t.source, t.created_at
            from public.transactions t
            left join public.categories c on c.id = t.category_id
            where {" and ".join(where)}
            order by t.date asc, t.created_at asc
        """
        rows = self._db.fetch_all(query, tuple(params))
        return [self._map_transaction(row) for row in rows]

    @staticmethod
    def _map_transaction(row: dict[str, Any]) -> dict[str, Any]:
        return {
            "id": str(row["id"]),
            "user_id": str(row["user_id"]),
            "type": row["type"],
            "amount": _float(row["amount"]),
            "category_id": str(row["category_id"]) if row["category_id"] else None,
            "category_name": row.get("category_name"),
            "category_kind": row.get("category_kind"),
            "date": _iso(row["date"]),
            "note": row.get("note") or "",
            "source": row.get("source") or "",
            "created_at": _iso(row.get("created_at")),
        }

    def get_categories(self, user_id: str) -> list[dict[str, Any]]:
        rows = self._db.fetch_all(
            """
            select id, name, kind, color, icon, is_default
            from public.categories
            where user_id = %s
            order by kind asc, name asc
            """,
            (user_id,),
        )
        return [
            {
                "id": str(row["id"]),
                "name": row["name"],
                "kind": row["kind"],
                "color": row.get("color"),
                "icon": row.get("icon"),
                "is_default": bool(row.get("is_default")),
            }
            for row in rows
        ]

    def get_budgets(self, user_id: str, *, month: str | None = None) -> list[dict[str, Any]]:
        query = "select id, month, category_id, amount from public.budgets where user_id = %s"
        params: list[Any] = [user_id]
        if month:
            query += " and month = %s"
            params.append(f"{parse_month(month)}-01")
        query += " order by month asc"
        rows = self._db.fetch_all(query, tuple(params))
        return [
            {
                "id": str(row["id"]),
                "month": _iso(row["month"])[:7],
                "category_id": str(row["category_id"]) if row["category_id"] else None,
                "amount": _float(row["amount"]),
            }
            for row in rows
        ]

    def get_savings_goals(self, user_id: str) -> list[dict[str, Any]]:
        rows = self._db.fetch_all(
            """
            select id, name, target_amount, target_date, status, created_at
            from public.savings_goals
            where user_id = %s
            order by created_at asc, id asc
            """,
            (user_id,),
        )
        return [
            {
                "id": str(row["id"]),
                "name": row["name"],
                "target_amount": _float(row["target_amount"]),
                "target_date": _iso(row.get("target_date")),
                "status": row.get("status") or "active",
                "created_at": _iso(row.get("created_at")),
            }
            for row in rows
        ]

    def get_savings_contributions(
        self,
        user_id: str,
        *,
        goal_id: str | None = None,
    ) -> list[dict[str, Any]]:
        query = """
            select id, goal_id, amount, date
            from public.savings_contributions
            where user_id = %s
        """
        params: list[Any] = [user_id]
        if goal_id:
            query += " and goal_id = %s"
            params.append(goal_id)
        query += " order by date asc, id asc"
        rows = self._db.fetch_all(query, tuple(params))
        return [
            {
                "id": str(row["id"]),
                "goal_id": str(row["goal_id"]),
                "amount": _float(row["amount"]),
                "date": _iso(row["date"]),
            }
            for row in rows
        ]

    def get_loans(self, user_id: str) -> list[dict[str, Any]]:
        rows = self._db.fetch_all(
            """
            select id, direction, principal_amount, status, date, due_date
            from public.loans
            where user_id = %s
            order by date asc, id asc
            """,
            (user_id,),
        )
        return [
            {
                "id": str(row["id"]),
                "direction": row["direction"],
                "principal_amount": _float(row["principal_amount"]),
                "status": row.get("status") or "pending",
                "date": _iso(row.get("date")),
                "due_date": _iso(row.get("due_date")),
            }
            for row in rows
        ]

    def get_loan_repayments(self, user_id: str) -> list[dict[str, Any]]:
        rows = self._db.fetch_all(
            """
            select id, loan_id, amount, date
            from public.loan_repayments
            where user_id = %s
            order by date asc, id asc
            """,
            (user_id,),
        )
        return [
            {
                "id": str(row["id"]),
                "loan_id": str(row["loan_id"]),
                "amount": _float(row["amount"]),
                "date": _iso(row["date"]),
            }
            for row in rows
        ]

    def get_profile(self, user_id: str) -> dict[str, Any]:
        row = self._db.fetch_one(
            "select id, currency from public.profiles where id = %s",
            (user_id,),
        )
        return {"id": user_id, "currency": (row or {}).get("currency") or "रू"}

    def get_data_version(self, user_id: str) -> str:
        row = self._db.fetch_one(
            """
            select
              (select count(*) from public.transactions where user_id = %s) as tx_count,
              (
                select coalesce(max(updated_at), to_timestamp(0))
                from public.transactions where user_id = %s
              ) as tx_updated,
              (select count(*) from public.budgets where user_id = %s) as budget_count,
              (
                select coalesce(max(updated_at), to_timestamp(0))
                from public.budgets where user_id = %s
              ) as budget_updated,
              (select count(*) from public.savings_goals where user_id = %s) as goal_count,
              (
                select coalesce(max(updated_at), to_timestamp(0))
                from public.savings_goals where user_id = %s
              ) as goal_updated,
              (
                select count(*) from public.savings_contributions where user_id = %s
              ) as contribution_count,
              (select count(*) from public.loans where user_id = %s) as loan_count,
              (
                select coalesce(max(updated_at), to_timestamp(0))
                from public.loans where user_id = %s
              ) as loan_updated,
              (
                select count(*) from public.loan_repayments where user_id = %s
              ) as repayment_count
            """,
            (user_id,) * 10,
        )
        if not row:
            return "empty"
        return ":".join(
            [
                str(row.get("tx_count", 0)),
                _iso(row.get("tx_updated")) or "",
                str(row.get("budget_count", 0)),
                _iso(row.get("budget_updated")) or "",
                str(row.get("goal_count", 0)),
                _iso(row.get("goal_updated")) or "",
                str(row.get("contribution_count", 0)),
                str(row.get("loan_count", 0)),
                _iso(row.get("loan_updated")) or "",
                str(row.get("repayment_count", 0)),
            ]
        )
