import { mlGet } from '../lib/mlApi'
import { mapMeta } from './mlShared'

export async function getBudgetRecommendations({ signal, month } = {}) {
  const response = await mlGet('/api/v1/budgets/recommendations', {
    signal,
    // The API accepts YYYY-MM; the rest of the app uses YYYY-MM-DD month starts.
    params: { month: month ? month.slice(0, 7) : undefined },
  })
  const data = response.data || {}

  return {
    data: {
      month: data.month || '',
      recommendations: (data.recommendations || []).map((item) => ({
        categoryId: item.category_id,
        categoryName: item.category_name,
        currentAmount: Number(item.current_amount || 0),
        currentBudgetExists: Boolean(item.current_budget_exists),
        recommendedAmount: Number(item.recommended_amount || 0),
        delta: Number(item.delta || 0),
        confidence: item.confidence || 'low',
        rationale: item.rationale,
      })),
      totalRecommended: Number(data.total_recommended || 0),
      totalIncome: Number(data.total_income || 0),
      capped: Boolean(data.capped),
      currency: data.currency || '',
    },
    meta: mapMeta(response.meta),
  }
}
