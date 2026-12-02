import { mlGet } from '../lib/mlApi'
import { mapMeta } from './mlShared'

export async function getAnomalies({ signal, lookbackDays = 90 } = {}) {
  const response = await mlGet('/api/v1/anomalies', {
    signal,
    params: { lookback_days: lookbackDays },
  })
  const data = response.data || {}

  return {
    data: {
      anomalies: (data.anomalies || []).map((item) => ({
        transactionId: item.transaction_id,
        date: item.date,
        amount: Number(item.amount || 0),
        categoryId: item.category_id || null,
        categoryName: item.category_name || 'Other',
        score: Number(item.score || 0),
        severity: item.severity || 'low',
        reason: item.reason,
      })),
      checked: Number(data.checked || 0),
      lookbackDays: Number(data.lookback_days || lookbackDays),
    },
    meta: mapMeta(response.meta),
  }
}
