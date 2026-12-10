import { describe, test, expect, beforeAll, afterAll } from 'vitest'
import request from 'supertest'
import { MongoMemoryServer } from 'mongodb-memory-server'
import { registerUser, tokenFor, promoteToSuperAdmin, authFor, authForRequestCustomer, authForRequestCraftsman } from './testAuth.ts'

const CLIENT = { name: 'عميل إلغاء', phone: '01099993333', email: 'test-noshow@sanayei.test', password: '123456' }
const CRAFTSMAN_ID = 'seed-2'
const CRAFTSMAN_USER_ID = 'seed-user-3'
const RELIABILITY_CRAFTSMAN_ID = 'seed-1'
const RELIABILITY_CRAFTSMAN_USER_ID = 'seed-user-2'
const PRICE = 300

let app
let mongo
let dbApi
let clientId

beforeAll(async () => {
  mongo = await MongoMemoryServer.create()
  process.env.MONGO_URI = mongo.getUri()

  process.env.EMAIL_USER = ''
  process.env.EMAIL_PASS = ''

  ;({ default: app } = await import('./server.js'))
  dbApi = await import('./db.ts')

  await dbApi.connectDB(process.env.MONGO_URI)
  await dbApi.seedIfEmpty()

  const registered = await registerUser(app, { ...CLIENT, role: 'client' })
  expect(registered.status).toBe(201)
  clientId = registered.body.user.id
}, 180000)

afterAll(async () => {
  if (dbApi) await dbApi.disconnectDB()
  if (mongo) await mongo.stop()
})

function dateInDays(days) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
}

function timeInHours(hours) {
  const soon = new Date(Date.now() + hours * 60 * 60 * 1000)
  return { date: soon.toISOString().slice(0, 10), time: soon.toISOString().slice(11, 16) }
}

async function makeRequest(craftsmanId, preferredDate, preferredTime) {
  const payload = {
    trade: 'plumbing',
    description: 'حنفية بتسرب',
    area: 'المعادي',
    craftsmanId,
    customerId: clientId,
    customerName: CLIENT.name,
    customerPhone: CLIENT.phone,
  }
  if (preferredDate) payload.preferredDate = preferredDate
  if (preferredTime) payload.preferredTime = preferredTime
  const made = await request(app).post('/api/requests').set(authFor(clientId)).send(payload)
  expect(made.status).toBe(201)
  return made.body.id
}

async function acceptAndPay(requestId) {
  const accepted = await request(app)
    .patch(`/api/requests/${requestId}`)
      .set(await authForRequestCraftsman(requestId))
    .send({ status: 'accepted', price: PRICE })
  expect(accepted.status).toBe(200)
  const paid = await request(app)
    .post(`/api/requests/${requestId}/pay`)
      .set(await authForRequestCustomer(requestId))
    .send({ paymentMethod: 'cash' })
  expect(paid.status).toBe(200)
  expect(paid.body.paymentStatus).toBe('paid')
}

async function finishRequest(requestId) {
  const started = await request(app)
    .patch(`/api/requests/${requestId}`)
      .set(await authForRequestCraftsman(requestId))
    .send({ status: 'in_progress' })
  expect(started.status).toBe(200)
  const finished = await request(app)
    .patch(`/api/requests/${requestId}`)
      .set(await authForRequestCraftsman(requestId))
    .send({ status: 'done' })
  expect(finished.status).toBe(200)
}

async function cancelRequest(requestId, userId) {
  const call = request(app)
    .patch(`/api/requests/${requestId}`)
    .send({ status: 'cancelled' })
  if (userId) call.set('Authorization', 'Bearer ' + tokenFor(userId))
  const cancelled = await call
  expect(cancelled.status).toBe(200)
  expect(cancelled.body.status).toBe('cancelled')
  return cancelled.body
}

describe('رسوم الإلغاء (Feature 4)', () => {
  test('إلغاء مجاني قبل المعاد بـ 3 أيام: رسوم صفر واسترداد كامل', async () => {
    const requestId = await makeRequest(CRAFTSMAN_ID, dateInDays(3), '10:00')
    await acceptAndPay(requestId)
    const body = await cancelRequest(requestId, clientId)
    expect(body.cancelledBy).toBe('client')
    expect(body.cancelledAt).toBeTruthy()
    expect(body.cancellationFee).toBe(0)
    expect(body.refundAmount).toBe(PRICE)
    expect(body.paymentStatus).toBe('refunded')
  })

  test('إلغاء متأخر (المعاد بعد ساعتين): رسوم 20% والباقي يتردّ', async () => {
    const soon = timeInHours(2)
    const requestId = await makeRequest(CRAFTSMAN_ID, soon.date, soon.time)
    await acceptAndPay(requestId)
    const body = await cancelRequest(requestId, clientId)
    expect(body.cancelledBy).toBe('client')
    expect(body.cancellationFee).toBe(60)
    expect(body.refundAmount).toBe(240)
    expect(body.paymentStatus).toBe('refunded')
    const notes = await request(app).get(`/api/notifications?userId=${CRAFTSMAN_USER_ID}`)
      .set(authFor(CRAFTSMAN_USER_ID))
    expect(notes.status).toBe(200)
    const feeNote = notes.body.find((n) => n.type === 'cancellation_fee' && n.requestId === requestId)
    expect(feeNote).toBeTruthy()
  })

  test('إلغاء طلب مدفوع من غير معاد محدد: مجاني والاسترداد كامل', async () => {
    const requestId = await makeRequest(CRAFTSMAN_ID, null, null)
    await acceptAndPay(requestId)
    const body = await cancelRequest(requestId, clientId)
    expect(body.cancellationFee).toBe(0)
    expect(body.refundAmount).toBe(PRICE)
    expect(body.paymentStatus).toBe('refunded')
  })

  test('إلغاء طلب مش مدفوع: رسوم صفر ومن غير مبلغ مسترد', async () => {
    const soon = timeInHours(2)
    const requestId = await makeRequest(CRAFTSMAN_ID, soon.date, soon.time)
    const accepted = await request(app)
      .patch(`/api/requests/${requestId}`)
        .set(await authForRequestCraftsman(requestId))
      .send({ status: 'accepted', price: PRICE })
    expect(accepted.status).toBe(200)
    const body = await cancelRequest(requestId, clientId)
    expect(body.cancellationFee).toBe(0)
    expect(body.refundAmount).toBeNull()
    expect(body.paymentStatus).toBe('unpaid')
  })

  test('إلغاء الحرفي لطلب مدفوع: من غير رسوم وcancelledBy بتاعته', async () => {
    const soon = timeInHours(2)
    const requestId = await makeRequest(CRAFTSMAN_ID, soon.date, soon.time)
    await acceptAndPay(requestId)
    const body = await cancelRequest(requestId, CRAFTSMAN_USER_ID)
    expect(body.cancelledBy).toBe('craftsman')
    expect(body.cancellationFee).toBe(0)
    expect(body.refundAmount).toBe(PRICE)
    expect(body.paymentStatus).toBe('refunded')
  })
})

describe('درجة الموثوقية (Feature 4)', () => {
  test('حرفي من غير تاريخ شغل: reliabilityScore بـ null', async () => {
    const reply = await request(app).get(`/api/craftsmen/${RELIABILITY_CRAFTSMAN_ID}`)
    expect(reply.status).toBe(200)
    expect(reply.body.reliabilityScore).toBeNull()
  })

  test('شغلانتين منتهيتين + إلغاء واحد من الحرفي = 67', async () => {
    for (let i = 0; i < 2; i++) {
      const requestId = await makeRequest(RELIABILITY_CRAFTSMAN_ID, dateInDays(3), '10:00')
      await acceptAndPay(requestId)
      await finishRequest(requestId)
    }
    const cancelledId = await makeRequest(RELIABILITY_CRAFTSMAN_ID, dateInDays(3), '10:00')
    await acceptAndPay(cancelledId)
    await cancelRequest(cancelledId, RELIABILITY_CRAFTSMAN_USER_ID)

    const reply = await request(app).get(`/api/craftsmen/${RELIABILITY_CRAFTSMAN_ID}`)
    expect(reply.status).toBe(200)
    expect(reply.body.completedJobs).toBe(2)
    expect(reply.body.reliabilityScore).toBe(67)
  })
})
