import { useCallback, useEffect, useRef, useState } from 'react'
import { useTransactions } from '../contexts/TransactionContext'
import { clearMlCache, isPreviewMode } from '../lib/mlApi'

const EMPTY_STATE = { data: null, meta: null, loading: false, error: null }
const PERSIST_TTL_MS = 24 * 60 * 60 * 1000
const SLOW_AFTER_MS = 4000

/**
 * Reads the last successful result for a key. Session storage keeps the data
 * tab-local and lets the page paint immediately on a reload while the fresh
 * request runs in the background.
 */
function readPersisted(persistKey) {
  if (!persistKey || typeof window === 'undefined') return null

  try {
    const raw = window.sessionStorage.getItem(persistKey)
    if (!raw) return null

    const parsed = JSON.parse(raw)
    if (!parsed?.data) return null
    if (parsed.savedAt && Date.now() - parsed.savedAt > PERSIST_TTL_MS) {
      window.sessionStorage.removeItem(persistKey)
      return null
    }

    return { data: parsed.data, meta: parsed.meta ?? null }
  } catch {
    return null
  }
}

function writePersisted(persistKey, data, meta) {
  if (!persistKey || typeof window === 'undefined') return

  try {
    window.sessionStorage.setItem(
      persistKey,
      JSON.stringify({ data, meta, savedAt: Date.now() }),
    )
  } catch {
    // Quota or strict-privacy failures must never break the query.
  }
}

/**
 * Small query helper for page-scoped ML endpoints. The request function is
 * held in a ref, so callers can use inline closures without retriggering it.
 * `key` must contain every input that changes the request.
 *
 * Pass `persistKey` to keep the last successful result in sessionStorage; the
 * hook then starts with that data and refreshes it in the background.
 */
export default function useMlQuery({
  key,
  request,
  enabled = true,
  persistKey = null,
}) {
  const { dataRevision } = useTransactions()
  const requestRef = useRef(request)
  const previousRevision = useRef(dataRevision)
  const previousPersistKey = useRef(persistKey)
  const [attempt, setAttempt] = useState(0)
  const [slow, setSlow] = useState(false)
  const [state, setState] = useState(() => {
    const persisted = readPersisted(persistKey)
    return persisted ? { ...persisted, loading: false, error: null } : EMPTY_STATE
  })

  const active = enabled && !isPreviewMode()

  // A free-tier cold start can take a minute. Once a request has been waiting
  // for a few seconds, callers can explain the delay instead of showing a
  // spinner that looks stuck.
  useEffect(() => {
    if (!state.loading) {
      setSlow(false)
      return undefined
    }

    const timer = window.setTimeout(() => setSlow(true), SLOW_AFTER_MS)
    return () => window.clearTimeout(timer)
  }, [state.loading])

  useEffect(() => {
    requestRef.current = request
  })

  useEffect(() => {
    if (previousRevision.current === dataRevision) return
    previousRevision.current = dataRevision
    clearMlCache()
  }, [dataRevision])

  // Auth resolves after the first render, so rehydrate when the key changes
  // (for example from the signed-out placeholder to the real user).
  useEffect(() => {
    if (previousPersistKey.current === persistKey) return
    previousPersistKey.current = persistKey

    const persisted = readPersisted(persistKey)
    if (!persisted) return
    setState((previous) =>
      previous.data ? previous : { ...persisted, loading: true, error: null },
    )
  }, [persistKey])

  useEffect(() => {
    if (!active) {
      setState(EMPTY_STATE)
      return undefined
    }

    let mounted = true
    const controller = new AbortController()

    setState((previous) => ({ ...previous, loading: true, error: null }))

    Promise.resolve(requestRef.current(controller.signal))
      .then((result) => {
        if (!mounted) return
        setState({
          data: result.data,
          meta: result.meta,
          loading: false,
          error: null,
        })
        writePersisted(persistKey, result.data, result.meta)
      })
      .catch((error) => {
        if (!mounted || error.code === 'ML_ABORTED') return
        setState((previous) => ({ ...previous, loading: false, error }))
      })

    return () => {
      mounted = false
      controller.abort()
    }
  }, [active, key, dataRevision, attempt, persistKey])

  const refresh = useCallback(() => {
    clearMlCache()
    setAttempt((value) => value + 1)
  }, [])

  return { ...state, slow, refresh }
}
