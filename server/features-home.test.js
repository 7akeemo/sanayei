import { describe, test, expect, beforeAll, afterAll } from 'vitest'
import request from 'supertest'
import { MongoMemoryServer } from 'mongodb-memory-server'
import { registerUser, tokenFor, promoteToSuperAdmin } from './testAuth.ts'
import { itemStatus, nextServiceDate, seasonalHint } from './homeRules.js'

const ROOT = { name: 'مسؤول أول', phone: '01099990001', email: 'root-home@sanayei.test', password: '123456' }
const CLIENT_A = { name: 'عميل البيت', phone: '01099990002', email: 'client-a-home@sanayei.test', password: '123456' }
const CLIENT_B = { name: 'عميل تاني', phone: '01099990003', email: 'client-b-home@sanayei.test', password: '123456' }
const CRAFTSMAN = {
  name: 'حرفي البيت',
  phone: '01099990004',
  email: 'craftsman-home@sanayei.test',
  password: '123456',
  trade: 'plumbing',
  area: 'المعادي',
}

let app
let mongo
let dbApi
let clientAId
let clientBId
let craftsmanUserId

beforeAll(async () => {
  mongo = await MongoMemoryServer.create()
  process.env.MONGO_URI = mongo.getUri()

  process.env.EMAIL_USER = ''
  process.env.EMAIL_PASS = ''

  ;({ default: app } = await import('./server.js'))
  dbApi = await import('./db.ts')

  await dbApi.connectDB(process.env.MONGO_URI)
  await dbApi.seedIfEmpty()

  const root = await registerUser(app, { ...ROOT, role: 'client' })
  expect(root.status).toBe(201)
  await promoteToSuperAdmin(root.body.user.id)

  const clientA = await registerUser(app, { ...CLIENT_A, role: 'client' })
  expect(clientA.status).toBe(201)
  expect(clientA.body.user.role).toBe('client')
  clientAId = clientA.body.user.id

  const clientB = await registerUser(app, { ...CLIENT_B, role: 'client' })
  expect(clientB.status).toBe(201)
  clientBId = clientB.body.user.id

  const craftsman = await registerUser(app, { ...CRAFTSMAN, role: 'craftsman' })
  expect(craftsman.status).toBe(201)
  craftsmanUserId = craftsman.body.user.id
}, 180000)

afterAll(async () => {
  if (dbApi) await dbApi.disconnectDB()
  if (mongo) await mongo.stop()
})

function dateOnly(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return year + '-' + month + '-' + day
}

function monthsAgoDate(months, extraDays = 0) {
  const date = new Date()
  date.setMonth(date.getMonth() - months)
  date.setDate(date.getDate() + extraDays)
  return dateOnly(date)
}

function addMonthsTo(dateText, months) {
  const date = new Date(dateText + 'T00:00:00')
  date.setMonth(date.getMonth() + months)
  return dateOnly(date)
}

function auth(userId) {
  return { Authorization: 'Bearer ' + tokenFor(userId) }
}

async function createProfile(userId, name, items) {
  const body = { name }
  if (items !== undefined) body.items = items
  const created = await request(app).post('/api/home-profiles').set(auth(userId)).send(body)
  expect(created.status).toBe(201)
  return created.body
}

describe('ملف البيت (Feature 5)', () => {
  test('إنشاء ملف بأجهزة: 201 وكل جهاز بياخد id وlastReminderAt null', async () => {
    const profile = await createProfile(clientAId, 'شقتي', [
      { type: 'ac', label: 'تكييف أوضة النوم', lastServiceDate: null, intervalMonths: 6 },
      { type: 'water_heater', label: 'سخان الحمام', lastServiceDate: monthsAgoDate(1), intervalMonths: 12 },
    ])
    expect(profile.userId).toBe(clientAId)
    expect(profile.name).toBe('شقتي')
    expect(profile.items).toHaveLength(2)
    for (const item of profile.items) {
      expect(item.id).toBeTruthy()
      expect(item.lastReminderAt).toBeNull()
    }
  })

  test('GET بيرجع الحالات المحسوبة: متأخر وقرب وتمام ولسه متعملوش', async () => {
    const overdueDate = monthsAgoDate(7)
    const dueSoonDate = monthsAgoDate(6, 10)
    const okDate = monthsAgoDate(1)
    const profile = await createProfile(clientAId, 'بيت الحالات', [
      { type: 'ac', label: 'تكييف متأخر', lastServiceDate: overdueDate, intervalMonths: 6 },
      { type: 'ac', label: 'تكييف قرب', lastServiceDate: dueSoonDate, intervalMonths: 6 },
      { type: 'water_tank', label: 'خزان تمام', lastServiceDate: okDate, intervalMonths: 6 },
      { type: 'other', label: 'جهاز جديد', lastServiceDate: null, intervalMonths: 12 },
    ])
    const fetched = await request(app).get('/api/home-profiles').set(auth(clientAId))
    expect(fetched.status).toBe(200)
    const found = fetched.body.find((p) => p.id === profile.id)
    expect(found).toBeTruthy()
    const byLabel = {}
    for (const item of found.items) byLabel[item.label] = item
    expect(byLabel['تكييف متأخر'].status).toBe('overdue')
    expect(byLabel['تكييف قرب'].status).toBe('dueSoon')
    expect(byLabel['خزان تمام'].status).toBe('ok')
    expect(byLabel['جهاز جديد'].status).toBe('noDate')
    expect(byLabel['خزان تمام'].nextServiceDate).toBe(addMonthsTo(okDate, 6))
    expect(byLabel['جهاز جديد'].nextServiceDate).toBeNull()
  })

  test('PATCH بيستبدل الأجهزة كلها وبيحافظ على lastReminderAt للأجهزة اللي اتبقت', async () => {
    const profile = await createProfile(clientAId, 'بيت التعديل', [
      { type: 'ac', label: 'تكييف قديم', lastServiceDate: monthsAgoDate(8), intervalMonths: 6 },
    ])
    const reminded = await request(app)
      .post(`/api/home-profiles/${profile.id}/reminders`)
      .set(auth(clientAId))
      .send({})
    expect(reminded.body.sent).toBe(1)
    const before = await request(app).get('/api/home-profiles').set(auth(clientAId))
    const kept = before.body.find((p) => p.id === profile.id).items[0]
    expect(kept.lastReminderAt).toBeTruthy()

    const updated = await request(app)
      .patch(`/api/home-profiles/${profile.id}`)
      .set(auth(clientAId))
      .send({
        items: [
          {
            id: kept.id,
            type: 'ac',
            label: 'تكييف قديم باسم جديد',
            lastServiceDate: kept.lastServiceDate,
            intervalMonths: 6,
          },
          { type: 'water_tank', label: 'خزان جديد', lastServiceDate: null, intervalMonths: 6 },
        ],
      })
    expect(updated.status).toBe(200)
    expect(updated.body.items).toHaveLength(2)
    const keptAfter = updated.body.items.find((i) => i.id === kept.id)
    expect(keptAfter.lastReminderAt).toBe(kept.lastReminderAt)
    expect(keptAfter.label).toBe('تكييف قديم باسم جديد')
    const added = updated.body.items.find((i) => i.id !== kept.id)
    expect(added.lastReminderAt).toBeNull()
  })

  test('service-done بيحط تاريخ النهاردة كآخر صيانة والحالة بتبقى تمام', async () => {
    const profile = await createProfile(clientAId, 'بيت الصيانة', [
      { type: 'ac', label: 'تكييف متأخر', lastServiceDate: monthsAgoDate(9), intervalMonths: 6 },
    ])
    const itemId = profile.items[0].id
    const done = await request(app)
      .post(`/api/home-profiles/${profile.id}/items/${itemId}/service-done`)
      .set(auth(clientAId))
      .send({})
    expect(done.status).toBe(200)
    const item = done.body.items.find((i) => i.id === itemId)
    expect(item.lastServiceDate).toBe(dateOnly(new Date()))
    expect(item.lastReminderAt).toBeNull()
    expect(item.status).toBe('ok')
  })

  test('التذكير بيبعت إشعار للأجهزة المستحقة بس، والنداء التاني فورًا بيبعت صفر', async () => {
    const profile = await createProfile(clientAId, 'بيت التذكير', [
      { type: 'ac', label: 'تكييف متأخر', lastServiceDate: monthsAgoDate(8), intervalMonths: 6 },
      { type: 'water_tank', label: 'خزان تمام', lastServiceDate: monthsAgoDate(1), intervalMonths: 6 },
    ])
    const overdueId = profile.items[0].id
    const first = await request(app)
      .post(`/api/home-profiles/${profile.id}/reminders`)
      .set(auth(clientAId))
      .send({})
    expect(first.status).toBe(200)
    expect(first.body.sent).toBe(1)
    expect(first.body.due).toEqual([overdueId])

    const second = await request(app)
      .post(`/api/home-profiles/${profile.id}/reminders`)
      .set(auth(clientAId))
      .send({})
    expect(second.body.sent).toBe(0)
    expect(second.body.due).toEqual([])

    const notes = await request(app)
      .get('/api/notifications?userId=' + clientAId)
      .set(auth(clientAId))
    const maintenance = notes.body.filter((n) => n.type === 'maintenance_due')
    expect(maintenance.length).toBeGreaterThan(0)
    expect(maintenance[0].requestId).toBeNull()
  })

  test('التذكير مبيبعتش حاجة لما مفيش جهاز مستحق', async () => {
    const profile = await createProfile(clientAId, 'بيت مفيهوش مستحق', [
      { type: 'water_tank', label: 'خزان تمام', lastServiceDate: monthsAgoDate(1), intervalMonths: 6 },
    ])
    const result = await request(app)
      .post(`/api/home-profiles/${profile.id}/reminders`)
      .set(auth(clientAId))
      .send({})
    expect(result.body.sent).toBe(0)
    expect(result.body.due).toEqual([])
  })

  test('الملكية: عميل تاني مبيشوفش ملفاتي وبياخد 404 على كل عملياتها', async () => {
    const profile = await createProfile(clientAId, 'بيت خاص', [
      { type: 'ac', label: 'تكييف خاص', lastServiceDate: null, intervalMonths: 6 },
    ])
    const itemId = profile.items[0].id
    const list = await request(app).get('/api/home-profiles').set(auth(clientBId))
    expect(list.body.some((p) => p.id === profile.id)).toBe(false)

    const patched = await request(app)
      .patch(`/api/home-profiles/${profile.id}`)
      .set(auth(clientBId))
      .send({ name: 'محاولة سرقة' })
    expect(patched.status).toBe(404)

    const reminded = await request(app)
      .post(`/api/home-profiles/${profile.id}/reminders`)
      .set(auth(clientBId))
      .send({})
    expect(reminded.status).toBe(404)

    const serviced = await request(app)
      .post(`/api/home-profiles/${profile.id}/items/${itemId}/service-done`)
      .set(auth(clientBId))
      .send({})
    expect(serviced.status).toBe(404)

    const deleted = await request(app)
      .delete(`/api/home-profiles/${profile.id}`)
      .set(auth(clientBId))
    expect(deleted.status).toBe(404)

    const mine = await request(app).get('/api/home-profiles').set(auth(clientAId))
    expect(mine.body.some((p) => p.id === profile.id)).toBe(true)
  })

  test('حذف ملف بيمسحه من القايمة', async () => {
    const profile = await createProfile(clientAId, 'بيت هيتمسح', [])
    const deleted = await request(app)
      .delete(`/api/home-profiles/${profile.id}`)
      .set(auth(clientAId))
    expect(deleted.status).toBe(200)
    const list = await request(app).get('/api/home-profiles').set(auth(clientAId))
    expect(list.body.some((p) => p.id === profile.id)).toBe(false)
  })

  test('التحقق: نوع جهاز غلط وفترة صفر واسم فاضي بيرجعوا 400', async () => {
    const badType = await request(app)
      .post('/api/home-profiles')
      .set(auth(clientAId))
      .send({
        name: 'بيت غلط',
        items: [{ type: 'fridge', label: 'تلاجة', lastServiceDate: null, intervalMonths: 6 }],
      })
    expect(badType.status).toBe(400)

    const badInterval = await request(app)
      .post('/api/home-profiles')
      .set(auth(clientAId))
      .send({
        name: 'بيت غلط',
        items: [{ type: 'ac', label: 'تكييف', lastServiceDate: null, intervalMonths: 0 }],
      })
    expect(badInterval.status).toBe(400)

    const emptyName = await request(app)
      .post('/api/home-profiles')
      .set(auth(clientAId))
      .send({ name: '   ', items: [] })
    expect(emptyName.status).toBe(400)
  })

  test('الدور: الحرفي بيترفض 403 ومن غير دخول 401', async () => {
    const craftsmanCall = await request(app).get('/api/home-profiles').set(auth(craftsmanUserId))
    expect(craftsmanCall.status).toBe(403)

    const noAuth = await request(app).get('/api/home-profiles')
    expect(noAuth.status).toBe(401)
  })
})

describe('محرك قواعد الصيانة (homeRules.js)', () => {
  test('nextServiceDate: آخر صيانة + الفترة، وnull لما مفيش تاريخ', () => {
    const next = nextServiceDate({
      type: 'ac',
      lastServiceDate: '2026-01-15',
      intervalMonths: 6,
    })
    expect(next.getFullYear()).toBe(2026)
    expect(next.getMonth()).toBe(6)
    expect(next.getDate()).toBe(15)
    expect(nextServiceDate({ type: 'ac', lastServiceDate: null, intervalMonths: 6 })).toBeNull()
  })

  test('itemStatus: noDate من غير تاريخ وoverdue بعد المعاد', () => {
    const now = new Date('2026-11-24T12:00:00')
    expect(itemStatus({ lastServiceDate: null, intervalMonths: 6 }, now)).toBe('noDate')
    expect(
      itemStatus({ lastServiceDate: '2026-01-01', intervalMonths: 6 }, now),
    ).toBe('overdue')
    expect(
      itemStatus({ lastServiceDate: '2026-11-01', intervalMonths: 6 }, now),
    ).toBe('ok')
  })

  test('تكييف في مايو وآخر صيانة من 7 شهور: تلميح صيف', () => {
    const now = new Date('2026-05-15T12:00:00')
    const hint = seasonalHint(
      { type: 'ac', lastServiceDate: '2025-10-15', intervalMonths: 6 },
      now,
    )
    expect(hint).toBe('acSummer')
  })

  test('سخان في نوفمبر وآخر صيانة من 13 شهر: تلميح شتا', () => {
    const now = new Date('2026-11-15T12:00:00')
    const hint = seasonalHint(
      { type: 'water_heater', lastServiceDate: '2025-10-15', intervalMonths: 12 },
      now,
    )
    expect(hint).toBe('heaterWinter')
  })

  test('تكييف في يناير: مفيش تلميح موسمي', () => {
    const now = new Date('2026-01-15T12:00:00')
    const hint = seasonalHint(
      { type: 'ac', lastServiceDate: '2025-06-15', intervalMonths: 6 },
      now,
    )
    expect(hint).toBeNull()
  })
})
