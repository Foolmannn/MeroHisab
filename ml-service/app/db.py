"""Postgres access through the Supabase session pooler.

The ML service uses a server-only connection string. Every repository query is
explicitly scoped to the authenticated ``user_id``; this is essential because
the service credentials bypass Row Level Security.
"""

from __future__ import annotations

import logging
from typing import Any

from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

logger = logging.getLogger(__name__)


class Database:
    def __init__(self, conninfo: str) -> None:
        # The pool opens lazily in the background and retries failed
        # connections, so a temporarily unreachable database does not crash the
        # process at import time.
        self._pool = ConnectionPool(
            conninfo=conninfo,
            min_size=1,
            max_size=5,
            timeout=10,
            kwargs={"row_factory": dict_row},
        )

    def fetch_all(self, query: str, params: tuple[Any, ...] = ()) -> list[dict[str, Any]]:
        with self._pool.connection() as conn:
            with conn.cursor() as cur:
                cur.execute(query, params)
                return list(cur.fetchall())

    def fetch_one(self, query: str, params: tuple[Any, ...] = ()) -> dict[str, Any] | None:
        rows = self.fetch_all(query, params)
        return rows[0] if rows else None

    def ping(self) -> bool:
        try:
            row = self.fetch_one("select 1 as ok")
            return bool(row and row.get("ok") == 1)
        except Exception:  # pragma: no cover - depends on external service
            logger.warning("Database ping failed", exc_info=True)
            return False

    def close(self) -> None:
        self._pool.close()
