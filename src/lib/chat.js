// منطق الشات (نقي، من غير React) عشان نختبره: التنسيق، فواصل الأيام، وحالة الإرسال.

const NEAR_BOTTOM_PX = 60

export function localeOf(lang) {
  return lang === 'ar' ? 'ar-EG' : 'en-GB'
}

export function formatTime(iso, lang = 'ar') {
  const d = new Date(iso)
  if (!iso || Number.isNaN(d.getTime())) return ''
  return d.toLocaleTimeString(localeOf(lang), { hour: 'numeric', minute: '2-digit' })
}

function dayKey(d) {
  return d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate()
}

// عنوان الفاصل: النهارده / امبارح / تاريخ كامل
export function dayLabel(iso, lang = 'ar', now = new Date()) {
  const d = new Date(iso)
  if (!iso || Number.isNaN(d.getTime())) return ''
  if (dayKey(d) === dayKey(now)) return lang === 'ar' ? 'النهارده' : 'Today'
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (dayKey(d) === dayKey(yesterday)) return lang === 'ar' ? 'امبارح' : 'Yesterday'
  return d.toLocaleDateString(localeOf(lang), { day: 'numeric', month: 'long', year: 'numeric' })
}

// بترجّع قايمة عناصر مرتّبة بالوقت: { type: 'day', key, iso } و { type: 'msg', msg }
export function buildTimeline(messages) {
  const sorted = (Array.isArray(messages) ? messages : [])
    .filter(Boolean)
    .slice()
    .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))
  const items = []
  let lastDay = null
  for (const msg of sorted) {
    const d = new Date(msg.createdAt)
    if (!Number.isNaN(d.getTime())) {
      const k = dayKey(d)
      if (k !== lastDay) {
        items.push({ type: 'day', key: 'day-' + k, iso: msg.createdAt })
        lastDay = k
      }
    }
    items.push({ type: 'msg', msg })
  }
  return items
}

export function initialOf(name) {
  const trimmed = String(name || '').trim()
  if (!trimmed) return '?'
  return Array.from(trimmed)[0].toUpperCase()
}

// بنسحب لتحت بس لو كان قريب من الآخر، عشان الـpolling مياخدوش من وسط القراءة.
export function isNearBottom(el, threshold = NEAR_BOTTOM_PX) {
  if (!el) return true
  return el.scrollHeight - el.scrollTop - el.clientHeight <= threshold
}

// نص الخطأ بالعربي: رسالة السيرفر لو ردّ (وهي بالعربي)، وإلا رسالة عامة.
export function sendErrorText(err, t) {
  if (err && err.status && typeof err.message === 'string' && /[\u0600-\u06FF]/.test(err.message)) {
    return err.message
  }
  if (err && err.status === 401) return t('chat.sendFailedSession')
  return t('chat.sendFailed')
}

// الإرسال بحالته: بترجّع { ok: true } أو { ok: false, error }. محدش بيبلع الخطأ.
export async function trySend(sendFn, text, t) {
  const trimmed = String(text || '').trim()
  if (!trimmed) return { ok: false, error: '' , empty: true }
  try {
    await sendFn(trimmed)
    return { ok: true }
  } catch (err) {
    return { ok: false, error: sendErrorText(err, t) }
  }
}

// ---- الرسايل غير المقروءة ----
// بنخزّن آخر وقت رسالة شافها المستخدم في الطلب ده (في المتصفح بس، من غير تغيير في الـAPI).
export function seenKey(userId, requestId) {
  return 'sanayei_chat_seen_' + userId + '_' + requestId
}

export function readSeen(storage, userId, requestId) {
  try {
    return (storage && storage.getItem(seenKey(userId, requestId))) || ''
  } catch {
    return ''
  }
}

export function writeSeen(storage, userId, requestId, iso) {
  try {
    if (storage && iso) storage.setItem(seenKey(userId, requestId), iso)
  } catch {
    // التخزين ممنوع (وضع خاص مثلًا): المؤشر هيفضل بس مش هيتحفظ.
  }
}

// عدد رسايل الطرف التاني اللي أحدث من آخر مرة شافها المستخدم. رسايله هو عمره ما تتعد.
export function unreadCount(messages, userId, lastSeenIso) {
  if (!Array.isArray(messages)) return 0
  let count = 0
  for (const m of messages) {
    if (!m || m.senderId === userId) continue
    if (!lastSeenIso || String(m.createdAt) > String(lastSeenIso)) count += 1
  }
  return count
}

// أحدث وقت رسالة في القايمة (أي طرف)، علشان نعلّم «شفت لحد هنا» لما يفتح الشات.
export function latestTimestamp(messages) {
  if (!Array.isArray(messages)) return ''
  let latest = ''
  for (const m of messages) {
    if (m && m.createdAt && String(m.createdAt) > latest) latest = String(m.createdAt)
  }
  return latest
}
