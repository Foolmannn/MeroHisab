export function toDateString(date = new Date()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function parseDate(dateString) {
  if (!dateString) return new Date()
  return new Date(`${dateString}T12:00:00`)
}

export function addFrequency(dateString, frequency) {
  const date = parseDate(dateString)
  const day = date.getDate()

  switch (frequency) {
    case 'daily':
      date.setDate(date.getDate() + 1)
      break
    case 'weekly':
      date.setDate(date.getDate() + 7)
      break
    case 'monthly': {
      const targetMonth = date.getMonth() + 1
      date.setDate(1)
      date.setMonth(targetMonth)
      const daysInMonth = new Date(
        date.getFullYear(),
        date.getMonth() + 1,
        0,
      ).getDate()
      date.setDate(Math.min(day, daysInMonth))
      break
    }
    case 'yearly':
      date.setFullYear(date.getFullYear() + 1)
      break
    default:
      date.setMonth(date.getMonth() + 1)
  }

  return toDateString(date)
}
