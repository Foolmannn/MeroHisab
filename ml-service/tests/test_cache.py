from __future__ import annotations

import threading
import time

from app.cache import TTLCache


def test_get_or_create_returns_cached_value():
    cache = TTLCache(ttl_seconds=60)
    calls: list[int] = []

    first = cache.get_or_create("key", lambda: calls.append(1) or "value")
    second = cache.get_or_create("key", lambda: calls.append(1) or "other")

    assert first == "value"
    assert second == "value"
    assert calls == [1]


def test_get_or_create_builds_once_for_concurrent_callers():
    cache = TTLCache(ttl_seconds=60)
    calls: list[int] = []
    started = threading.Event()
    release = threading.Event()
    results: list[str] = []

    def factory() -> str:
        calls.append(1)
        started.set()
        release.wait(timeout=2)
        return "value"

    def worker() -> None:
        results.append(cache.get_or_create("key", factory))

    first = threading.Thread(target=worker)
    first.start()
    assert started.wait(timeout=1)

    second = threading.Thread(target=worker)
    second.start()
    # Give the second caller time to reach the per-key build lock.
    time.sleep(0.05)
    release.set()

    first.join(timeout=2)
    second.join(timeout=2)

    assert calls == [1]
    assert results == ["value", "value"]
