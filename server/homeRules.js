export const HOME_ITEM_TYPES = ['ac', 'water_tank', 'water_heater', 'other']

export const DEFAULT_INTERVAL_MONTHS = {
  ac: 6,
  water_tank: 6,
  water_heater: 12,
  other: 12,
}

export const DUE_SOON_WINDOW_MS = 30 * 24 * 60 * 60 * 1000

function monthsAgo(now, months) {
  const threshold = new Date(now.getTime())
  threshold.setMonth(threshold.getMonth() - months)
  return threshold
}

function servicedLongAgo(item, now, months) {
  if (!item.lastServiceDate) return true
  const last = new Date(item.lastServiceDate + 'T00:00:00')
  if (Number.isNaN(last.getTime())) return true
  return last.getTime() < monthsAgo(now, months).getTime()
}

export function nextServiceDate(item) {
  if (!item.lastServiceDate) return null
  const last = new Date(item.lastServiceDate + 'T00:00:00')
  if (Number.isNaN(last.getTime())) return null
  const next = new Date(last.getTime())
  next.setMonth(next.getMonth() + item.intervalMonths)
  return next
}

export function itemStatus(item, now) {
  if (!item.lastServiceDate) return 'noDate'
  const next = nextServiceDate(item)
  if (!next) return 'noDate'
  if (next.getTime() < now.getTime()) return 'overdue'
  if (next.getTime() - now.getTime() <= DUE_SOON_WINDOW_MS) return 'dueSoon'
  return 'ok'
}

export function seasonalHint(item, now) {
  const month = now.getMonth()
  if (item.type === 'ac' && (month === 3 || month === 4) && servicedLongAgo(item, now, 6)) {
    return 'acSummer'
  }
  if (
    item.type === 'water_heater' &&
    (month === 9 || month === 10) &&
    servicedLongAgo(item, now, 12)
  ) {
    return 'heaterWinter'
  }
  return null
}
