"""Small thread-safe TTL cache used for per-user trained models."""

from __future__ import annotations

import threading
import time
from collections.abc import Callable
from typing import Any


class TTLCache:
    def __init__(self, ttl_seconds: int = 900) -> None:
        self.ttl_seconds = ttl_seconds
        self._items: dict[str, tuple[float, Any]] = {}
        self._lock = threading.Lock()
        # One build lock per key so concurrent requests (including a client
        # retry while the first build is still running) wait for the same
        # computation instead of duplicating expensive model training.
        self._build_locks: dict[str, threading.Lock] = {}
        self._build_locks_guard = threading.Lock()

    def get(self, key: str) -> Any | None:
        now = time.monotonic()
        with self._lock:
            item = self._items.get(key)
            if item is None:
                return None
            expires_at, value = item
            if expires_at <= now:
                self._items.pop(key, None)
                return None
            return value

    def set(self, key: str, value: Any) -> None:
        expires_at = time.monotonic() + self.ttl_seconds
        with self._lock:
            self._items[key] = (expires_at, value)

    def get_or_create(self, key: str, factory: Callable[[], Any]) -> Any:
        cached = self.get(key)
        if cached is not None:
            return cached

        with self._build_locks_guard:
            build_lock = self._build_locks.setdefault(key, threading.Lock())

        with build_lock:
            # Another request may have finished the build while we waited.
            cached = self.get(key)
            if cached is not None:
                return cached

            try:
                value = factory()
                self.set(key, value)
                return value
            finally:
                with self._build_locks_guard:
                    if self._build_locks.get(key) is build_lock:
                        self._build_locks.pop(key, None)

    def invalidate_user(self, user_id: str) -> None:
        with self._lock:
            for key in [key for key in self._items if f":{user_id}:" in key]:
                self._items.pop(key, None)

    def clear(self) -> None:
        with self._lock:
            self._items.clear()

    def describe(self) -> dict[str, int]:
        with self._lock:
            now = time.monotonic()
            live = {key: value for key, (expires, value) in self._items.items() if expires > now}
        return {"entries": len(live), "ttl_seconds": self.ttl_seconds}
