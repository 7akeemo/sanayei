const WEEKDAY_IDS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']

export const STATUS_LABELS = {
  new: 'جديدة',
  accepted: 'تم القبول',
  in_progress: 'شغال عليها',
  done: 'تمت',
  cancelled: 'ملغية',
  rejected: 'مرفوضة',
}

export const DAYS = [
  { id: 'sat', ar: 'السبت', en: 'Saturday' },
  { id: 'sun', ar: 'الأحد', en: 'Sunday' },
  { id: 'mon', ar: 'الاثنين', en: 'Monday' },
  { id: 'tue', ar: 'الثلاثاء', en: 'Tuesday' },
  { id: 'wed', ar: 'الأربعاء', en: 'Wednesday' },
  { id: 'thu', ar: 'الخميس', en: 'Thursday' },
  { id: 'fri', ar: 'الجمعة', en: 'Friday' },
]

export function dayLabel(dayId, lang = 'ar') {
  let found = null
  for (const entry of DAYS) {
    if (entry.id === dayId) {
      found = entry
      break
    }
  }
  if (!found) return dayId
  if (lang === 'ar') return found.ar
  return found.en
}

export function dayIdOfDate(dateString) {
  if (!dateString) return ''
  const parsed = new Date(dateString)
  return WEEKDAY_IDS[parsed.getDay()]
}

export function formatDate(iso, lang = 'ar') {
  if (!iso) return ''
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) return ''
  let locale = 'en-GB'
  if (lang === 'ar') locale = 'ar-EG'
  return parsed.toLocaleDateString(locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

export function isWithinWarranty(request) {
  if (!request) return false
  if (!request.warrantyUntil) return false
  const expiry = new Date(request.warrantyUntil).getTime()
  return expiry >= Date.now()
}

export function warrantyUntilLabel(request, lang = 'ar') {
  if (!request || !request.warrantyUntil) return ''
  let prefix = 'Warranty until '
  if (lang === 'ar') prefix = 'ضمان حتى '
  return prefix + formatDate(request.warrantyUntil, lang)
}
