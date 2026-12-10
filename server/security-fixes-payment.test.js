import { describe, test, expect, beforeAll, afterAll } from 'vitest'
import request from 'supertest'
import { MongoMemoryServer } from 'mongodb-memory-server'
import { registerUser, tokenFor, promoteToSuperAdmin } from './testAuth.ts'

const ADMIN = { name: 'أدمن اختبار', phone: '01099995555', email: 'test-admin@sanayei.test', password: '123456' }

let app
let mongo
let dbApi
let adminId

function buildRequest(overrides) {
  return {
    id: 'payfix-req-' + Math.random().toString(36).slice(2, 8),
    customerId: 'seed-user-1',
    customerName: 'أحمد محمد',
    customerPhone: '01111111111',
    trade: 'plumbing',
    area: 'المعادي',
    address: 'شارع 9، المعادي',
    description: 'طلب اختبار للتقارير.',
    craftsmanId: 'seed-2',
    status: 'done',
    price: 1000,
    paymentMethod: 'cash',
    paymentStatus: 'paid',
    couponCode: null,
    discount: 0,
    commission: 100,
    payout: 900,
    preferredDate: null,
    preferredTime: null,
    urgent: false,
    clientRating: null,
    completedAt: null,
    warrantyUntil: null,
    rejectedBy: [],
    createdAt: new Date().toISOString(),
    ...overrides,
  }
}

async function fetchReports() {
  const reply = await request(app).get('/api/admin/reports').set('Authorization', 'Bearer ' + tokenFor(adminId))
  expect(reply.status).toBe(200)
  return reply.body
}

beforeAll(async () => {
  mongo = await MongoMemoryServer.create()
  process.env.MONGO_URI = mongo.getUri()

  process.env.EMAIL_USER = ''
  process.env.EMAIL_PASS = ''

  ;({ default: app } = await import('./server.js'))
  dbApi = await import('./db.ts')

  await dbApi.connectDB(process.env.MONGO_URI)
  await dbApi.seedIfEmpty()

  const reply = await registerUser(app, { ...ADMIN, role: 'client' })
  expect(reply.status).toBe(201)
  await promoteToSuperAdmin(reply.body.user.id)
  adminId = reply.body.user.id

  const db = await dbApi.loadDB()
  db.requests.push(
    buildRequest({
      id: 'payfix-paid',
      status: 'accepted',
      paymentStatus: 'paid',
      price: 1000,
      discount: 0,
      commission: 100,
      payout: 900,
    }),
    buildRequest({
      id: 'payfix-released',
      status: 'done',
      paymentStatus: 'released',
      price: 500,
      discount: 0,
      commission: 50,
      payout: 450,
    }),
  )
  await dbApi.saveDB(db)
}, 180000)

afterAll(async () => {
  if (dbApi) await dbApi.disconnectDB()
  if (mongo) await mongo.stop()
})

describe('تقارير الإيرادات واستثناء المسترد (إصلاح 9ب)', () => {
  test('طلب مدفوع ومُحرَّر يتعدّوا في الإيرادات والعمولة ومستحقات الحرفي', async () => {
    const reports = await fetchReports()
    expect(reports.totalRevenue).toBe(1500)
    expect(reports.totalCommission).toBe(150)
    expect(reports.totalPayout).toBe(1350)
  })

  test('طلب مسترد (refunded) مستثنى من الإيرادات ودخل الحرفي', async () => {
    const db = await dbApi.loadDB()
    db.requests.push(
      buildRequest({
        id: 'payfix-refunded',
        status: 'cancelled',
        paymentStatus: 'refunded',
        price: 2000,
        discount: 0,
        commission: 200,
        payout: 1800,
      }),
    )
    await dbApi.saveDB(db)
    const reports = await fetchReports()
    expect(reports.totalRevenue).toBe(1500)
    expect(reports.totalCommission).toBe(150)
    expect(reports.totalPayout).toBe(1350)
  })

  test('طلب غير مدفوع مستثنى من الإيرادات', async () => {
    const db = await dbApi.loadDB()
    db.requests.push(
      buildRequest({
        id: 'payfix-unpaid',
        status: 'accepted',
        paymentStatus: 'unpaid',
        price: 3000,
        discount: 0,
        commission: 0,
        payout: 0,
      }),
    )
    await dbApi.saveDB(db)
    const reports = await fetchReports()
    expect(reports.totalRevenue).toBe(1500)
    expect(reports.totalCommission).toBe(150)
    expect(reports.totalPayout).toBe(1350)
  })
})
