import { createContext, useContext, useMemo } from 'react'
import { useAuth } from './AuthContext'
import useMlQuery from '../hooks/useMlQuery'
import { getMlSource } from '../lib/mlApi'
import { getInsightsSummary } from '../services/insights'

const InsightsContext = createContext(null)

export function InsightsProvider({ children }) {
  const { user } = useAuth()
  const source = getMlSource()

  const query = useMlQuery({
    key: `insights-summary:${user?.id || 'signed-out'}:${source}`,
    enabled: Boolean(user),
    persistKey: user ? `ml-insights-summary:v1:${user.id}:${source}` : null,
    request: (signal) => getInsightsSummary({ signal }),
  })

  const value = useMemo(
    () => ({
      summary: query.data,
      meta: query.meta,
      loading: query.loading,
      slow: query.slow,
      error: query.error,
      lastUpdated: query.meta?.trainedAt || null,
      isDemo: query.meta?.source === 'synthetic',
      refresh: query.refresh,
    }),
    [
      query.data,
      query.meta,
      query.loading,
      query.slow,
      query.error,
      query.refresh,
    ],
  )

  return (
    <InsightsContext.Provider value={value}>
      {children}
    </InsightsContext.Provider>
  )
}

export function useInsights() {
  const context = useContext(InsightsContext)
  if (!context) {
    throw new Error('useInsights must be used inside InsightsProvider')
  }
  return context
}
