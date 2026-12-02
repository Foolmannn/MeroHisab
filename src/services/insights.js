import { mlGet } from '../lib/mlApi'
import { mapMeta } from './mlShared'

function mapHealth(data = {}) {
  return {
    score: Number(data.score || 0),
    grade: data.grade || 'F',
    status: data.status || 'No data',
    periodMonths: Number(data.period_months || 0),
    components: (data.components || []).map((item) => ({
      key: item.key,
      label: item.label,
      score: Number(item.score || 0),
      weight: Number(item.weight || 0),
      weightUsed: Number(item.weight_used || 0),
      value: Number(item.value || 0),
      status: item.status,
      explanation: item.explanation,
    })),
    currency: data.currency || '',
  }
}

function mapPatterns(data = {}) {
  return {
    currentMonth: data.current_month || null,
    currentPatternId: data.current_pattern_id,
    currentPatternLabel: data.current_pattern_label || null,
    currentTotalExpense: Number(data.current_total_expense || 0),
    patterns: (data.patterns || []).map((pattern) => ({
      id: pattern.id,
      label: pattern.label,
      description: pattern.description,
      monthsCount: Number(pattern.months_count || 0),
      averageMonthlySpend: Number(pattern.average_monthly_spend || 0),
      topCategories: (pattern.top_categories || []).map((category) => ({
        categoryId: category.category_id,
        categoryName: category.category_name,
        share: Number(category.share || 0),
      })),
    })),
    assignments: (data.assignments || []).map((item) => ({
      month: item.month,
      patternId: item.pattern_id,
      totalExpense: Number(item.total_expense || 0),
    })),
    monthsUsed: Number(data.months_used || 0),
    silhouette: data.silhouette == null ? null : Number(data.silhouette),
    currency: data.currency || '',
  }
}

function mapSavings(data = {}) {
  return {
    goals: (data.goals || []).map((goal) => ({
      goalId: goal.goal_id,
      name: goal.name,
      targetAmount: Number(goal.target_amount || 0),
      savedAmount: Number(goal.saved_amount || 0),
      remainingAmount: Number(goal.remaining_amount || 0),
      percentComplete: Number(goal.percent_complete || 0),
      monthlyRate: Number(goal.monthly_rate || 0),
      rateSource: goal.rate_source,
      projectedDate: goal.projected_date || null,
      projectedMonths: goal.projected_months,
      targetDate: goal.target_date || null,
      requiredMonthly:
        goal.required_monthly == null ? null : Number(goal.required_monthly),
      status: goal.status,
      onTrack: Boolean(goal.on_track),
      confidence: goal.confidence,
      rationale: goal.rationale,
    })),
    activeGoals: Number(data.active_goals || 0),
    totalTarget: Number(data.total_target || 0),
    totalSaved: Number(data.total_saved || 0),
    totalRemaining: Number(data.total_remaining || 0),
    monthlyCapacity: Number(data.monthly_capacity || 0),
    totalRequiredMonthly: Number(data.total_required_monthly || 0),
    currency: data.currency || '',
  }
}

export function mapInsightsSummary(data = {}) {
  return {
    health: mapHealth(data.health),
    patterns: mapPatterns(data.spending_patterns),
    savings: mapSavings(data.savings_goals),
  }
}

export async function getInsightsSummary({
  signal,
  months = 12,
  clusters,
  healthMonths,
  savingsLookbackMonths,
} = {}) {
  const response = await mlGet('/api/v1/insights/summary', {
    signal,
    // The summary composes three models; allow more time than a single
    // feature endpoint, especially on a free host that may be waking up.
    timeoutMs: 120000,
    params: {
      months,
      clusters,
      health_months: healthMonths,
      savings_lookback_months: savingsLookbackMonths,
    },
  })

  return {
    data: mapInsightsSummary(response.data),
    meta: mapMeta(response.meta),
  }
}
