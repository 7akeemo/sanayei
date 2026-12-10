import { describe, test, expect, beforeAll, afterAll } from 'vitest'
import request from 'supertest'
import { MongoMemoryServer } from 'mongodb-memory-server'
import { registerUser, tokenFor, promoteToSuperAdmin, authForRequestCraftsman, authForRequestCustomer } from './testAuth.ts'

const ROOT = { name: 'مسؤول أول', phone: '01099993001', email: 'root-tracking@sanayei.test', password: '123456' }
const CLIENT_A = { name: 'عميل التتبّع', phone: '01099993002', email: 'client-a-tracking@sanayei.test', password: '123456' }
const OTHER_CRAFTSMAN = {
  name: 'سباك تاني',
  phone: '01099993003',
  email: 'craftsman-other-tracking@sanayei.test',
  password: '123456',
  trade: 'plumbing',
  area: 'الجيزة',
}

const SEED_PLUMBER_ID = 'seed-2'
const SEED_PLUMBER_USER_ID = 'seed-user-3'

let app
let mongo
let dbApi
let rootId
let clientAId
let otherCraftsmanUserId
let otherCraftsmanId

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
  rootId = root.body.user.id

  const clientA = await registerUser(app, { ...CLIENT_A, role: 'client' })
  expect(clientA.status).toBe(201)
  clientAId = clientA.body.user.id

  const other = await registerUser(app, { ...OTHER_CRAFTSMAN, role: 'craftsman' })
  expect(other.status).toBe(201)
  otherCraftsmanUserId = other.body.user.id
  otherCraftsmanId = other.body.user.craftsmanId

  const approved = await request(app)
    .post('/api/admin/verifications/' + otherCraftsmanId + '/approve')
    .set(auth(rootId))
    .send({})
  expect(approved.status).toBe(200)
}, 180000)

afterAll(async () => {
  if (dbApi) await dbApi.disconnectDB()
  if (mongo) await mongo.stop()
})

function auth(userId) {
  return { Authorization: 'Bearer ' + tokenFor(userId) }
}

async function createRequest(ownerId) {
  const created = await request(app)
    .post('/api/requests')
    .set(auth(ownerId))
    .send({
      customerId: ownerId,
      customerName: 'عميل التتبّع',
      customerPhone: CLIENT_A.phone,
      trade: 'plumbing',
      area: 'المعادي',
      description: 'حنفية بتسرب ومحتاجة تغيير.',
      craftsmanId: SEED_PLUMBER_ID,
    })
  expect(created.status).toBe(201)
  expect(created.body.trackingStatus).toBe('none')
  expect(created.body.trackingStartedAt).toBeNull()
  expect(created.body.trackingEtaMinutes).toBeNull()
  return created.body
}

async function acceptRequest(requestId) {
  const accepted = await request(app)
    .patch('/api/requests/' + requestId)
      .set(await authForRequestCraftsman(requestId))
    .send({ status: 'accepted', price: 300 })
  expect(accepted.status).toBe(200)
  expect(accepted.body.status).toBe('accepted')
  expect(accepted.body.price).toBe(300)
  return accepted.body
}

async function acceptedRequest() {
  const req = await createRequest(clientAId)
  return acceptRequest(req.id)
}

async function getNotifications(userId) {
  const res = await request(app)
    .get('/api/notifications?userId=' + userId)
    .set(auth(userId))
  expect(res.status).toBe(200)
  return res.body
}

describe('التتبّع المباشر ووقت الوصول (Feature 8)', () => {
  test('بدء التتبّع من الحرفي المعيّن: 200 وحالة on_my_way والوقت المتوقع 25 وإشعار للعميل', async () => {
    const req = await acceptedRequest()
    const res = await request(app)
      .post('/api/requests/' + req.id + '/tracking/start')
      .set(auth(SEED_PLUMBER_USER_ID))
      .send({ etaMinutes: 25 })
    expect(res.status).toBe(200)
    expect(res.body.trackingStatus).toBe('on_my_way')
    expect(res.body.trackingEtaMinutes).toBe(25)
    expect(res.body.trackingStartedAt).toBeTruthy()
    expect(Date.parse(res.body.trackingStartedAt)).not.toBeNaN()

    const notes = await getNotifications(clientAId)
    const found = notes.find((n) => n.type === 'craftsman_on_way' && n.requestId === req.id)
    expect(found).toBeTruthy()
  })

  test('بدء التتبّع من غير وقت متوقع: الافتراضي 30 دقيقة', async () => {
    const req = await acceptedRequest()
    const res = await request(app)
      .post('/api/requests/' + req.id + '/tracking/start')
      .set(auth(SEED_PLUMBER_USER_ID))
      .send({})
    expect(res.status).toBe(200)
    expect(res.body.trackingStatus).toBe('on_my_way')
    expect(res.body.trackingEtaMinutes).toBe(30)
  })

  test('بدء التتبّع بوقت صفر: 400', async () => {
    const req = await acceptedRequest()
    const res = await request(app)
      .post('/api/requests/' + req.id + '/tracking/start')
      .set(auth(SEED_PLUMBER_USER_ID))
      .send({ etaMinutes: 0 })
    expect(res.status).toBe(400)
  })

  test('بدء التتبّع بوقت 200 دقيقة: 400', async () => {
    const req = await acceptedRequest()
    const res = await request(app)
      .post('/api/requests/' + req.id + '/tracking/start')
      .set(auth(SEED_PLUMBER_USER_ID))
      .send({ etaMinutes: 200 })
    expect(res.status).toBe(400)
  })

  test('بدء التتبّع من العميل: 403', async () => {
    const req = await acceptedRequest()
    const res = await request(app)
      .post('/api/requests/' + req.id + '/tracking/start')
      .set(auth(clientAId))
      .send({ etaMinutes: 25 })
    expect(res.status).toBe(403)
  })

  test('بدء التتبّع من حرفي تاني مش المعيّن على الطلب: 403', async () => {
    const req = await acceptedRequest()
    const res = await request(app)
      .post('/api/requests/' + req.id + '/tracking/start')
      .set(auth(otherCraftsmanUserId))
      .send({ etaMinutes: 25 })
    expect(res.status).toBe(403)
  })

  test('بدء التتبّع على طلب لسه جديد (مش مقبول): 400', async () => {
    const req = await createRequest(clientAId)
    const res = await request(app)
      .post('/api/requests/' + req.id + '/tracking/start')
      .set(auth(SEED_PLUMBER_USER_ID))
      .send({ etaMinutes: 25 })
    expect(res.status).toBe(400)
  })

  test('بدء التتبّع مرتين: التانية 400', async () => {
    const req = await acceptedRequest()
    const first = await request(app)
      .post('/api/requests/' + req.id + '/tracking/start')
      .set(auth(SEED_PLUMBER_USER_ID))
      .send({ etaMinutes: 25 })
    expect(first.status).toBe(200)
    const second = await request(app)
      .post('/api/requests/' + req.id + '/tracking/start')
      .set(auth(SEED_PLUMBER_USER_ID))
      .send({ etaMinutes: 25 })
    expect(second.status).toBe(400)
  })

  test('بدء التتبّع من غير تسجيل دخول: 401', async () => {
    const req = await acceptedRequest()
    const res = await request(app)
      .post('/api/requests/' + req.id + '/tracking/start')
      .send({ etaMinutes: 25 })
    expect(res.status).toBe(401)
  })

  test('بدء التتبّع على طلب مش موجود: 404', async () => {
    const res = await request(app)
      .post('/api/requests/req-missing/tracking/start')
      .set(auth(SEED_PLUMBER_USER_ID))
      .send({ etaMinutes: 25 })
    expect(res.status).toBe(404)
  })

  test('تأكيد الوصول بعد البدء: arrived وإشعار للعميل', async () => {
    const req = await acceptedRequest()
    const started = await request(app)
      .post('/api/requests/' + req.id + '/tracking/start')
      .set(auth(SEED_PLUMBER_USER_ID))
      .send({ etaMinutes: 25 })
    expect(started.status).toBe(200)
    const res = await request(app)
      .post('/api/requests/' + req.id + '/tracking/arrive')
      .set(auth(SEED_PLUMBER_USER_ID))
      .send({})
    expect(res.status).toBe(200)
    expect(res.body.trackingStatus).toBe('arrived')
    expect(res.body.trackingEtaMinutes).toBe(25)

    const notes = await getNotifications(clientAId)
    const found = notes.find((n) => n.type === 'craftsman_arrived' && n.requestId === req.id)
    expect(found).toBeTruthy()
  })

  test('تأكيد الوصول من غير ما يبدأ التتبّع: 400', async () => {
    const req = await acceptedRequest()
    const res = await request(app)
      .post('/api/requests/' + req.id + '/tracking/arrive')
      .set(auth(SEED_PLUMBER_USER_ID))
      .send({})
    expect(res.status).toBe(400)
  })

  test('تأكيد الوصول من حرفي تاني: 403', async () => {
    const req = await acceptedRequest()
    const started = await request(app)
      .post('/api/requests/' + req.id + '/tracking/start')
      .set(auth(SEED_PLUMBER_USER_ID))
      .send({ etaMinutes: 25 })
    expect(started.status).toBe(200)
    const res = await request(app)
      .post('/api/requests/' + req.id + '/tracking/arrive')
      .set(auth(otherCraftsmanUserId))
      .send({})
    expect(res.status).toBe(403)
  })

  test('تصفير التتبّع: بعد البدء، بدء الشغلانة بيرجّع الحالة none ويمسح الوقت', async () => {
    const req = await acceptedRequest()
    const paid = await request(app)
      .post('/api/requests/' + req.id + '/pay')
      .set(await authForRequestCustomer(req.id))
      .send({ paymentMethod: 'cash' })
    expect(paid.status).toBe(200)
    const started = await request(app)
      .post('/api/requests/' + req.id + '/tracking/start')
      .set(auth(SEED_PLUMBER_USER_ID))
      .send({ etaMinutes: 25 })
    expect(started.status).toBe(200)
    expect(started.body.trackingStatus).toBe('on_my_way')
    const res = await request(app)
      .patch('/api/requests/' + req.id)
        .set(await authForRequestCraftsman(req.id))
      .send({ status: 'in_progress' })
    expect(res.status).toBe(200)
    expect(res.body.status).toBe('in_progress')
    expect(res.body.trackingStatus).toBe('none')
    expect(res.body.trackingStartedAt).toBeNull()
    expect(res.body.trackingEtaMinutes).toBeNull()
  })

  test('تصفير التتبّع: إلغاء الطلب بعد البدء بيرجّع الحالة none ويمسح الوقت', async () => {
    const req = await acceptedRequest()
    const started = await request(app)
      .post('/api/requests/' + req.id + '/tracking/start')
      .set(auth(SEED_PLUMBER_USER_ID))
      .send({ etaMinutes: 25 })
    expect(started.status).toBe(200)
    const res = await request(app)
      .patch('/api/requests/' + req.id)
      .set(auth(clientAId))
      .send({ status: 'cancelled' })
    expect(res.status).toBe(200)
    expect(res.body.status).toBe('cancelled')
    expect(res.body.trackingStatus).toBe('none')
    expect(res.body.trackingStartedAt).toBeNull()
    expect(res.body.trackingEtaMinutes).toBeNull()
  })
})
