import { supabase } from './supabase'

const DEFAULT_BASE_URL = 'http://127.0.0.1:7000'
// The ML service runs on a free host that spins down when idle. A cold start
// can take close to a minute, so requests need a much longer budget than a
// local server would.
const DEFAULT_TIMEOUT_MS = 90000
const GET_CACHE_TTL_MS = 60000

const BASE_URL = (
  import.meta.env.VITE_ML_API_URL || DEFAULT_BASE_URL
).replace(/\/+$/, '')

const cache = new Map()

export class MlApiError extends Error {
  constructor(message, { code = 'ML_ERROR', status = 0, details = null } = {}) {
    super(message)
    this.name = 'MlApiError'
    this.code = code
    this.status = status
    this.details = details
  }
}

/** The temporary Supabase preview has no real access token for the ML service. */
export function isPreviewMode() {
  // The mock client is a development-only tool; never let a production build
  // switch to it from a query string.
  return (
    import.meta.env.DEV &&
    typeof window !== 'undefined' &&
    window.location.search.includes('mock=1')
  )
}

function readStoredSource() {
  try {
    return window.sessionStorage.getItem('ml_source')
  } catch {
    return null
  }
}

function storeSource(source) {
  try {
    if (source) {
      window.sessionStorage.setItem('ml_source', source)
    } else {
      window.sessionStorage.removeItem('ml_source')
    }
  } catch {
    // Storage can be unavailable in strict privacy modes; the URL still works.
  }
}

/** Live financial data by default; `?demo=1` opts into synthetic ML data. */
export function getMlSource() {
  if (typeof window === 'undefined') return 'live'

  const demo = new URLSearchParams(window.location.search).get('demo')
  if (demo === '1') {
    storeSource('synthetic')
    return 'synthetic'
  }
  if (demo === '0') {
    storeSource(null)
    return 'live'
  }

  return readStoredSource() === 'synthetic' ? 'synthetic' : 'live'
}

export function clearMlCache() {
  cache.clear()
}

async function getAuth({ refresh = false } = {}) {
  const { data, error } = refresh
    ? await supabase.auth.refreshSession()
    : await supabase.auth.getSession()

  if (error) {
    throw new MlApiError(error.message || 'Could not read your session.', {
      code: 'ML_UNAUTHORIZED',
      status: 401,
    })
  }

  const session = data?.session
  if (!session?.access_token) {
    throw new MlApiError('Sign in to use AI insights.', {
      code: 'ML_UNAUTHORIZED',
      status: 401,
    })
  }

  // Refresh just before expiry rather than letting a long ML request fail.
  if (
    !refresh &&
    session.expires_at &&
    session.expires_at * 1000 < Date.now() + 60000
  ) {
    return getAuth({ refresh: true })
  }

  return {
    token: session.access_token,
    userId: session.user?.id || 'unknown',
  }
}

function buildUrl(path, params) {
  const query = new URLSearchParams()
  const values = { ...params, source: getMlSource() }

  Object.entries(values).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      query.set(key, String(value))
    }
  })

  const suffix = query.toString()
  return `${BASE_URL}${path}${suffix ? `?${suffix}` : ''}`
}

async function execute(url, { method, body, signal, timeoutMs, auth }) {
  const controller = new AbortController()
  let timedOut = false

  const onAbort = () => controller.abort()
  signal?.addEventListener('abort', onAbort, { once: true })
  if (signal?.aborted) controller.abort()

  const timeout = window.setTimeout(() => {
    timedOut = true
    controller.abort()
  }, timeoutMs)

  try {
    const response = await fetch(url, {
      method,
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${auth.token}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    })

    const text = await response.text()
    let payload = null
    if (text) {
      try {
        payload = JSON.parse(text)
      } catch {
        throw new MlApiError('The ML service returned an invalid response.', {
          code: 'ML_INVALID_RESPONSE',
          status: response.status,
        })
      }
    }

    if (!response.ok) {
      const detail = payload?.error
      throw new MlApiError(
        detail?.message || `The ML service returned ${response.status}.`,
        {
          code: detail?.code || 'ML_HTTP_ERROR',
          status: response.status,
          details: detail?.details,
        },
      )
    }

    return payload
  } catch (error) {
    if (error instanceof MlApiError) throw error

    if (controller.signal.aborted) {
      if (signal?.aborted) {
        throw new MlApiError('Request cancelled.', { code: 'ML_ABORTED' })
      }
      if (timedOut) {
        throw new MlApiError(
          'The AI service took too long to respond. It may still be waking up — please try again in a moment.',
          { code: 'ML_TIMEOUT' },
        )
      }
    }

    throw new MlApiError(
      'Could not reach the AI service. It may be waking up — please try again in a moment.',
      {
        code: 'ML_UNAVAILABLE',
        details: { message: error.message },
      },
    )
  } finally {
    window.clearTimeout(timeout)
    signal?.removeEventListener('abort', onAbort)
  }
}

/**
 * Errors that are worth one automatic retry (transient network/server).
 * A timeout is excluded: with the free-tier cold-start budget it already
 * waited a long time, and a silent second wait would feel broken.
 */
function isTransient(error) {
  return (
    error?.code === 'ML_UNAVAILABLE' ||
    error?.status === 502 ||
    error?.status === 503 ||
    error?.status === 504
  )
}

function sleep(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

/**
 * Runs the request, refreshing the token once if the service rejects it.
 * `options.auth` is updated in place so a retry after a transient failure
 * reuses the refreshed token.
 */
async function executeWithAuth(url, options) {
  try {
    return await execute(url, options)
  } catch (error) {
    if (error.status !== 401) throw error

    // A token can expire between getSession() and the service reading it.
    options.auth = await getAuth({ refresh: true })
    return execute(url, options)
  }
}

function withAbort(promise, signal) {
  if (!signal) return promise
  if (signal.aborted) {
    return Promise.reject(new MlApiError('Request cancelled.', { code: 'ML_ABORTED' }))
  }

  return new Promise((resolve, reject) => {
    const onAbort = () => {
      reject(new MlApiError('Request cancelled.', { code: 'ML_ABORTED' }))
    }
    const cleanup = () => signal.removeEventListener('abort', onAbort)

    signal.addEventListener('abort', onAbort, { once: true })
    promise.then(
      (value) => {
        cleanup()
        resolve(value)
      },
      (error) => {
        cleanup()
        reject(error)
      },
    )
  })
}

async function request(
  path,
  {
    method = 'GET',
    params,
    body,
    signal,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    cacheTtlMs = 0,
    retries = method === 'GET' ? 1 : 0,
  } = {},
) {
  if (isPreviewMode()) {
    throw new MlApiError('AI insights are unavailable in preview mode.', {
      code: 'ML_UNAVAILABLE',
    })
  }

  const url = buildUrl(path, params)
  let auth = await getAuth()
  const cacheKey = `${auth.userId}:${method}:${url}`
  const cacheable = method === 'GET' && cacheTtlMs > 0

  if (cacheable) {
    const cached = cache.get(cacheKey)
    if (cached?.promise) return withAbort(cached.promise, signal)
    if (cached?.expiresAt > Date.now()) {
      return withAbort(Promise.resolve(cached.value), signal)
    }
  }

  const promise = (async () => {
    // Cached requests are shared, so one unmounted consumer must not abort
    // the request for every other consumer. Callers race it with their signal.
    const requestSignal = cacheable ? undefined : signal
    const options = { method, body, signal: requestSignal, timeoutMs, auth }
    let lastError

    for (let attempt = 0; attempt <= retries; attempt += 1) {
      if (requestSignal?.aborted) {
        throw new MlApiError('Request cancelled.', { code: 'ML_ABORTED' })
      }

      try {
        return await executeWithAuth(url, options)
      } catch (error) {
        lastError = error
        if (!isTransient(error) || attempt === retries) throw error
        // The first attempt usually warms the server-side model cache, so a
        // short pause is enough for the retry to return quickly.
        await sleep(500 * (attempt + 1))
      }
    }

    throw lastError
  })()

  if (cacheable) {
    cache.set(cacheKey, { promise })
    promise
      .then((value) => {
        // An older request must not overwrite a newer value after invalidation.
        if (cache.get(cacheKey)?.promise !== promise) return
        cache.set(cacheKey, {
          value,
          expiresAt: Date.now() + cacheTtlMs,
        })
      })
      .catch(() => {
        if (cache.get(cacheKey)?.promise === promise) {
          cache.delete(cacheKey)
        }
      })
  }

  return withAbort(promise, signal)
}

export function mlGet(path, { params, signal, timeoutMs } = {}) {
  return request(path, {
    params,
    signal,
    timeoutMs,
    cacheTtlMs: GET_CACHE_TTL_MS,
  })
}

export function mlPost(path, body, { params, signal, timeoutMs = 10000 } = {}) {
  return request(path, { method: 'POST', params, body, signal, timeoutMs })
}
