export function formatInsightMonth(value) {
  if (!value) return null
  const normalized = value.length === 7 ? `${value}-01` : value
  const date = new Date(`${normalized}T00:00:00`)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString(undefined, {
    month: 'short',
    year: 'numeric',
  })
}

export function healthGradeTone(grade) {
  if (grade === 'A' || grade === 'B') return 'income'
  if (grade === 'C') return 'warning'
  if (grade === 'D' || grade === 'F') return 'expense'
  return 'neutral'
}

export function healthScoreTone(score) {
  if (score >= 75) return 'income'
  if (score >= 50) return 'accent'
  if (score >= 30) return 'warning'
  return 'expense'
}

export const GOAL_STATUS = {
  completed: { label: 'Completed', tone: 'income' },
  on_track: { label: 'On track', tone: 'income' },
  at_risk: { label: 'At risk', tone: 'warning' },
  overdue: { label: 'Overdue', tone: 'expense' },
  stalled: { label: 'Stalled', tone: 'expense' },
}

export function goalStatus(status) {
  return GOAL_STATUS[status] || { label: status || 'Unknown', tone: 'neutral' }
}

export function rateSourceLabel(source) {
  if (source === 'contributions') return 'Based on recent contributions'
  if (source === 'capacity') return 'Estimated from available cash flow'
  return 'No recent saving rate available'
}
