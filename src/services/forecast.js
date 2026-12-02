import { mlGet } from '../lib/mlApi'
import { mapMeta } from './mlShared'

export async function getExpenseForecast({
  signal,
  periods = 3,
  categoryId,
} = {}) {
  const response = await mlGet('/api/v1/forecast/expenses', {
    signal,
    params: { periods, category_id: categoryId },
  })
  const data = response.data || {}

  return {
    data: {
      categoryId: data.category_id || null,
      categoryName: data.category_name || null,
      periods: Number(data.periods || 0),
      history: (data.history || []).map((point) => ({
        month: point.month,
        amount: Number(point.amount || 0),
      })),
      forecast: (data.forecast || []).map((point) => ({
        month: point.month,
        amount: Number(point.amount || 0),
        lower: Number(point.lower || 0),
        upper: Number(point.upper || 0),
      })),
      mae: data.mae == null ? null : Number(data.mae),
      model: data.model || '',
    },
    meta: mapMeta(response.meta),
  }
}
