import { describe, test, expect, vi } from 'vitest'
import { trySend, sendErrorText, buildTimeline, dayLabel, initialOf, isNearBottom, formatTime } from './chat.js'

const t = (k) => k
const fail = (status, message) => Object.assign(new Error(message), { status })

describe('إرسال الشات وحالة الفشل', () => {
  test('النجاح بيبعت النص بعد trim', async () => {
    const send = vi.fn().mockResolvedValue({})
    expect(await trySend(send, '  أهلا  ', t)).toEqual({ ok: true })
    expect(send).toHaveBeenCalledWith('أهلا')
  })

  test('رسالة فاضية متتبعتش', async () => {
    const send = vi.fn()
    const r = await trySend(send, '   ', t)
    expect(r.ok).toBe(false)
    expect(r.empty).toBe(true)
    expect(send).not.toHaveBeenCalled()
  })

  test('فشل الشبكة بيرجّع رسالة عامة، مش صمت', async () => {
    const send = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))
    expect(await trySend(send, 'مرحبا', t)).toEqual({ ok: false, error: 'chat.sendFailed' })
  })

  test('رسالة السيرفر العربي بتظهر زي ما هي', async () => {
    const send = vi.fn().mockRejectedValue(fail(403, 'الشات بيتفتح بعد ما الحرفي يقبل الطلب.'))
    const r = await trySend(send, 'مرحبا', t)
    expect(r).toEqual({ ok: false, error: 'الشات بيتفتح بعد ما الحرفي يقبل الطلب.' })
  })

  test('رسالة السيرفر الإنجليزي بتتبدل بنص عربي عام', () => {
    expect(sendErrorText(fail(500, 'Could not reach the server'), t)).toBe('chat.sendFailed')
  })

  test('401 بيدّي رسالة الجلسة', () => {
    expect(sendErrorText(fail(401, 'Unauthorized'), t)).toBe('chat.sendFailedSession')
  })

  test('إعادة المحاولة بعد الفشل بتنجح بنفس النص', async () => {
    const send = vi.fn().mockRejectedValueOnce(new TypeError('x')).mockResolvedValueOnce({})
    expect((await trySend(send, 'تمام', t)).ok).toBe(false)
    expect((await trySend(send, 'تمام', t)).ok).toBe(true)
    expect(send).toHaveBeenCalledTimes(2)
  })
})

describe('تنسيق الشات', () => {
  const NOW = new Date(2026, 11, 5, 15, 0)
  test('فواصل الأيام والترتيب', () => {
    const msgs = [
      { id: 'b', createdAt: new Date(2026, 11, 5, 10, 0).toISOString() },
      { id: 'a', createdAt: new Date(2026, 11, 3, 9, 0).toISOString() },
      { id: 'c', createdAt: new Date(2026, 11, 5, 10, 5).toISOString() },
    ]
    const tl = buildTimeline(msgs)
    expect(tl.map((i) => (i.type === 'day' ? 'D' : i.msg.id)).join('')).toBe('DaDbc')
  })
  test('النهارده وامبارح', () => {
    expect(dayLabel(new Date(2026, 11, 5, 8).toISOString(), 'ar', NOW)).toBe('النهارده')
    expect(dayLabel(new Date(2026, 11, 4, 8).toISOString(), 'ar', NOW)).toBe('امبارح')
    expect(dayLabel(new Date(2026, 11, 1, 8).toISOString(), 'ar', NOW)).toMatch(/2026|٢٠٢٦/)
  })
  test('الحرف الأول ووقت فاضي ومدخلات غريبة', () => {
    expect(initialOf('محمود عبد الله')).toBe('م')
    expect(initialOf('')).toBe('?')
    expect(formatTime('bad')).toBe('')
    expect(buildTimeline(null)).toEqual([])
  })
  test('isNearBottom', () => {
    expect(isNearBottom({ scrollHeight: 500, scrollTop: 190, clientHeight: 260 })).toBe(true)
    expect(isNearBottom({ scrollHeight: 500, scrollTop: 0, clientHeight: 260 })).toBe(false)
  })
})

import { unreadCount, latestTimestamp, readSeen, writeSeen, seenKey } from './chat.js'

describe('الرسايل غير المقروءة', () => {
  const me = 'u-me'
  const msgs = [
    { id: '1', senderId: 'other', createdAt: '2026-12-04T10:00:00.000Z' },
    { id: '2', senderId: me, createdAt: '2026-12-04T10:05:00.000Z' },
    { id: '3', senderId: 'other', createdAt: '2026-12-05T08:00:00.000Z' },
  ]
  test('من غير آخر مشاهدة: كل رسايل الطرف التاني غير مقروءة، ورسايلي لا', () => {
    expect(unreadCount(msgs, me, '')).toBe(2)
  })
  test('بعد المشاهدة بيتصفّر لحد أحدث رسالة', () => {
    expect(unreadCount(msgs, me, '2026-12-05T08:00:00.000Z')).toBe(0)
  })
  test('رسالة جديدة بعد المشاهدة بتتعد', () => {
    expect(unreadCount(msgs, me, '2026-12-04T10:00:00.000Z')).toBe(1)
  })
  test('رسايلي أنا مبتتعدش حتى لو بعد المشاهدة', () => {
    expect(unreadCount([{ id: 'x', senderId: me, createdAt: '2026-12-06T00:00:00.000Z' }], me, '2026-12-01T00:00:00.000Z')).toBe(0)
  })
  test('مدخلات غريبة', () => {
    expect(unreadCount(null, me, '')).toBe(0)
    expect(unreadCount([null, undefined], me, '')).toBe(0)
    expect(latestTimestamp(msgs)).toBe('2026-12-05T08:00:00.000Z')
    expect(latestTimestamp(undefined)).toBe('')
  })
  test('التخزين بيفصل بين المستخدمين والطلبات وبيتحمّل التخزين المقفول', () => {
    const store = new Map()
    const storage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, v) }
    writeSeen(storage, 'a', 'r1', '2026-12-05T08:00:00.000Z')
    expect(readSeen(storage, 'a', 'r1')).toBe('2026-12-05T08:00:00.000Z')
    expect(readSeen(storage, 'b', 'r1')).toBe('')
    expect(readSeen(storage, 'a', 'r2')).toBe('')
    expect(seenKey('a', 'r1')).not.toBe(seenKey('a', 'r2'))
    const broken = { getItem: () => { throw new Error('denied') }, setItem: () => { throw new Error('denied') } }
    expect(readSeen(broken, 'a', 'r1')).toBe('')
    expect(() => writeSeen(broken, 'a', 'r1', 'x')).not.toThrow()
  })
})
