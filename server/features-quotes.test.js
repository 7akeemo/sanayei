import { describe, test, expect, beforeAll, afterAll } from 'vitest'
import request from 'supertest'
import { MongoMemoryServer } from 'mongodb-memory-server'
import { registerUser, tokenFor, promoteToSuperAdmin } from './testAuth.ts'

const ROOT = { name: 'مسؤول أول', phone: '01099991001', email: 'root-quotes@sanayei.test', password: '123456' }
const CLIENT_A = { name: 'عميل العروض', phone: '01099991002', email: 'client-a-quotes@sanayei.test', password: '123456' }
const CLIENT_B = { name: 'عميل غريب', phone: '01099991003', email: 'client-b-quotes@sanayei.test', password: '123456' }
const UNVERIFIED = {
  name: 'حرفي غير موثّق',
  phone: '01099991004',
  email: 'unverified-quotes@sanayei.test',
  password: '123456',
  trade: 'plumbing',
  area: 'المعادي',
}
const CRAFTSMAN_2 = {
  name: 'سباك تاني',
  phone: '01099991005',
  email: 'craftsman2-quotes@sanayei.test',
  password: '123456',
  trade: 'plumbing',
  area: 'المعادي',
}

const SEED_PLUMBER_ID = 'seed-2'
const SEED_PLUMBER_USER_ID = 'seed-user-3'

let app
let mongo
let dbApi
let modelsApi
let rootId
let clientAId
let clientBId
let unverifiedUserId
let craftsman2UserId
let craftsman2Id

beforeAll(async () => {
  mongo = await MongoMemoryServer.create()
  process.env.MONGO_URI = mongo.getUri()

  process.env.EMAIL_USER = ''
  process.env.EMAIL_PASS = ''

  ;({ default: app } = await import('./server.js'))
  dbApi = await import('./db.ts')
  modelsApi = await import('./models.ts')

  await dbApi.connectDB(process.env.MONGO_URI)
  await dbApi.seedIfEmpty()

  const root = await registerUser(app, { ...ROOT, role: 'client' })
  expect(root.status).toBe(201)
  await promoteToSuperAdmin(root.body.user.id)
  rootId = root.body.user.id

  const clientA = await registerUser(app, { ...CLIENT_A, role: 'client' })
  expect(clientA.status).toBe(201)
  clientAId = clientA.body.user.id

  const clientB = await registerUser(app, { ...CLIENT_B, role: 'client' })
  expect(clientB.status).toBe(201)
  clientBId = clientB.body.user.id

  const unverified = await registerUser(app, { ...UNVERIFIED, role: 'craftsman' })
  expect(unverified.status).toBe(201)
  unverifiedUserId = unverified.body.user.id

  const craftsman2 = await registerUser(app, { ...CRAFTSMAN_2, role: 'craftsman' })
  expect(craftsman2.status).toBe(201)
  craftsman2UserId = craftsman2.body.user.id
  craftsman2Id = craftsman2.body.user.craftsmanId
}, 180000)

afterAll(async () => {
  if (dbApi) await dbApi.disconnectDB()
  if (mongo) await mongo.stop()
})

function auth(userId) {
  return { Authorization: 'Bearer ' + tokenFor(userId) }
}

async function createRequest(ownerId, trade, description) {
  const created = await request(app)
    .post('/api/requests')
    .set(auth(ownerId))
    .send({
      customerId: ownerId,
      customerName: 'عميل العروض',
      customerPhone: CLIENT_A.phone,
      trade,
      area: 'المعادي',
      description: description || 'تسريب في حنفية المطبخ.',
    })
  expect(created.status).toBe(201)
  return created.body
}

async function approveCraftsman(craftsmanId) {
  const approved = await request(app)
    .post('/api/admin/verifications/' + craftsmanId + '/approve')
    .set(auth(rootId))
    .send({})
  expect(approved.status).toBe(200)
  return approved.body
}

async function getNotifications(userId) {
  const res = await request(app)
    .get('/api/notifications?userId=' + userId)
    .set(auth(userId))
  expect(res.status).toBe(200)
  return res.body
}

async function getRequestById(ownerId, requestId) {
  const res = await request(app)
    .get('/api/requests?customerId=' + ownerId)
    .set(auth(ownerId))
  expect(res.status).toBe(200)
  return res.body.find((r) => r.id === requestId)
}

describe('مقارنة عروض الأسعار (Feature 6)', () => {
  test('البث من صاحب الطلب: 200 وبيبلّغ السباك الموثّق وبيسجّل broadcastAt', async () => {
    const req = await createRequest(clientAId, 'plumbing')
    const res = await request(app)
      .post('/api/requests/' + req.id + '/broadcast')
      .set(auth(clientAId))
      .send({})
    expect(res.status).toBe(200)
    expect(res.body.notified).toContain(SEED_PLUMBER_ID)

    const notes = await getNotifications(SEED_PLUMBER_USER_ID)
    const found = notes.find((n) => n.type === 'quote_request' && n.requestId === req.id)
    expect(found).toBeTruthy()

    const stored = await getRequestById(clientAId, req.id)
    expect(stored.broadcastAt).toBeTruthy()
  })

  test('البث من غير صاحب الطلب: 403', async () => {
    const req = await createRequest(clientAId, 'plumbing')
    const res = await request(app)
      .post('/api/requests/' + req.id + '/broadcast')
      .set(auth(clientBId))
      .send({})
    expect(res.status).toBe(403)
  })

  test('البث على طلب مقبول: 400', async () => {
    const req = await createRequest(clientAId, 'plumbing')
    const accepted = await request(app)
      .patch('/api/requests/' + req.id)
      .set(auth(SEED_PLUMBER_USER_ID))
      .send({ status: 'accepted', price: 500, craftsmanId: SEED_PLUMBER_ID })
    expect(accepted.status).toBe(200)

    const res = await request(app)
      .post('/api/requests/' + req.id + '/broadcast')
      .set(auth(clientAId))
      .send({})
    expect(res.status).toBe(400)
  })

  test('إعادة البث مش بتبعت إشعار تاني للي بعت عرض قبل كده', async () => {
    const req = await createRequest(clientAId, 'plumbing')
    await request(app)
      .post('/api/requests/' + req.id + '/broadcast')
      .set(auth(clientAId))
      .send({})
    const quoted = await request(app)
      .post('/api/requests/' + req.id + '/quotes')
      .set(auth(SEED_PLUMBER_USER_ID))
      .send({ price: 400, note: 'هاجي بكرة الصبح' })
    expect(quoted.status).toBe(201)

    const again = await request(app)
      .post('/api/requests/' + req.id + '/broadcast')
      .set(auth(clientAId))
      .send({})
    expect(again.status).toBe(200)
    expect(again.body.notified).not.toContain(SEED_PLUMBER_ID)
  })

  test('إرسال عرض من حرفي موثّق: 201 وexpiresAt بعد 24 ساعة وبيانات الحرفي موجودة', async () => {
    const req = await createRequest(clientAId, 'plumbing')
    const res = await request(app)
      .post('/api/requests/' + req.id + '/quotes')
      .set(auth(SEED_PLUMBER_USER_ID))
      .send({ price: 350, note: 'شامل قطع الغيار' })
    expect(res.status).toBe(201)
    expect(res.body.requestId).toBe(req.id)
    expect(res.body.craftsmanId).toBe(SEED_PLUMBER_ID)
    expect(res.body.status).toBe('pending')
    expect(res.body.displayStatus).toBe('pending')
    const ttl = new Date(res.body.expiresAt).getTime() - new Date(res.body.createdAt).getTime()
    expect(Math.abs(ttl - 24 * 60 * 60 * 1000)).toBeLessThan(5000)
    expect(res.body.craftsman.name).toBe('محمود عبد الله')
    expect(res.body.craftsman.rating).toBeTruthy()
    expect(typeof res.body.craftsman.completedJobs).toBe('number')
    expect('reliabilityScore' in res.body.craftsman).toBe(true)

    const notes = await getNotifications(clientAId)
    const found = notes.find((n) => n.type === 'quote_received' && n.requestId === req.id)
    expect(found).toBeTruthy()
  })

  test('عرض تاني من نفس الحرفي على نفس الطلب: 400', async () => {
    const req = await createRequest(clientAId, 'plumbing')
    const first = await request(app)
      .post('/api/requests/' + req.id + '/quotes')
      .set(auth(SEED_PLUMBER_USER_ID))
      .send({ price: 300 })
    expect(first.status).toBe(201)

    const second = await request(app)
      .post('/api/requests/' + req.id + '/quotes')
      .set(auth(SEED_PLUMBER_USER_ID))
      .send({ price: 250 })
    expect(second.status).toBe(400)
  })

  test('عرض من حرفي مش موثّق: 403', async () => {
    const req = await createRequest(clientAId, 'plumbing')
    const res = await request(app)
      .post('/api/requests/' + req.id + '/quotes')
      .set(auth(unverifiedUserId))
      .send({ price: 300 })
    expect(res.status).toBe(403)
  })

  test('عرض من عميل مش حرفي: 403', async () => {
    const req = await createRequest(clientAId, 'plumbing')
    const res = await request(app)
      .post('/api/requests/' + req.id + '/quotes')
      .set(auth(clientBId))
      .send({ price: 300 })
    expect(res.status).toBe(403)
  })

  test('عرض بسعر صفر: 400', async () => {
    const req = await createRequest(clientAId, 'plumbing')
    const res = await request(app)
      .post('/api/requests/' + req.id + '/quotes')
      .set(auth(SEED_PLUMBER_USER_ID))
      .send({ price: 0 })
    expect(res.status).toBe(400)
  })

  test('عرض على طلب مقبول: 400', async () => {
    const req = await createRequest(clientAId, 'plumbing')
    const accepted = await request(app)
      .patch('/api/requests/' + req.id)
      .set(auth(SEED_PLUMBER_USER_ID))
      .send({ status: 'accepted', price: 500, craftsmanId: SEED_PLUMBER_ID })
    expect(accepted.status).toBe(200)

    const res = await request(app)
      .post('/api/requests/' + req.id + '/quotes')
      .set(auth(SEED_PLUMBER_USER_ID))
      .send({ price: 300 })
    expect(res.status).toBe(400)
  })

  test('قايمة العروض: صاحب الطلب بيشوف الكل مرتبين بالسعر، والحرفي بيشوف عرضه بس، والغريب 404', async () => {
    await approveCraftsman(craftsman2Id)
    const req = await createRequest(clientAId, 'plumbing')
    const expensive = await request(app)
      .post('/api/requests/' + req.id + '/quotes')
      .set(auth(SEED_PLUMBER_USER_ID))
      .send({ price: 600 })
    expect(expensive.status).toBe(201)
    const cheap = await request(app)
      .post('/api/requests/' + req.id + '/quotes')
      .set(auth(craftsman2UserId))
      .send({ price: 450 })
    expect(cheap.status).toBe(201)

    const asOwner = await request(app)
      .get('/api/requests/' + req.id + '/quotes')
      .set(auth(clientAId))
    expect(asOwner.status).toBe(200)
    expect(asOwner.body).toHaveLength(2)
    expect(asOwner.body[0].price).toBe(450)
    expect(asOwner.body[1].price).toBe(600)
    expect(asOwner.body[0].id).toBe(cheap.body.id)

    const asCraftsman = await request(app)
      .get('/api/requests/' + req.id + '/quotes')
      .set(auth(SEED_PLUMBER_USER_ID))
    expect(asCraftsman.status).toBe(200)
    expect(asCraftsman.body).toHaveLength(1)
    expect(asCraftsman.body[0].id).toBe(expensive.body.id)

    const asStranger = await request(app)
      .get('/api/requests/' + req.id + '/quotes')
      .set(auth(clientBId))
    expect(asStranger.status).toBe(404)
  })

  test('قبول عرض: الطلب بيتقبل بالسعر والحرفي، وباقي العروض بتترفض، والحرفي بيتبلّغ', async () => {
    const req = await createRequest(clientAId, 'plumbing')
    const first = await request(app)
      .post('/api/requests/' + req.id + '/quotes')
      .set(auth(SEED_PLUMBER_USER_ID))
      .send({ price: 500 })
    expect(first.status).toBe(201)
    const second = await request(app)
      .post('/api/requests/' + req.id + '/quotes')
      .set(auth(craftsman2UserId))
      .send({ price: 420 })
    expect(second.status).toBe(201)

    const res = await request(app)
      .post('/api/requests/' + req.id + '/quotes/' + second.body.id + '/accept')
      .set(auth(clientAId))
      .send({})
    expect(res.status).toBe(200)
    expect(res.body.request.status).toBe('accepted')
    expect(res.body.request.craftsmanId).toBe(craftsman2Id)
    expect(res.body.request.price).toBe(420)
    expect(res.body.quote.status).toBe('accepted')

    const list = await request(app)
      .get('/api/requests/' + req.id + '/quotes')
      .set(auth(clientAId))
    expect(list.status).toBe(200)
    const byId = {}
    for (const q of list.body) byId[q.id] = q
    expect(byId[second.body.id].status).toBe('accepted')
    expect(byId[first.body.id].status).toBe('rejected')

    const notes = await getNotifications(craftsman2UserId)
    const found = notes.find((n) => n.type === 'quote_accepted' && n.requestId === req.id)
    expect(found).toBeTruthy()
  })

  test('قبول عرض من غير صاحب الطلب: 403', async () => {
    const req = await createRequest(clientAId, 'plumbing')
    const quoted = await request(app)
      .post('/api/requests/' + req.id + '/quotes')
      .set(auth(SEED_PLUMBER_USER_ID))
      .send({ price: 500 })
    expect(quoted.status).toBe(201)

    const res = await request(app)
      .post('/api/requests/' + req.id + '/quotes/' + quoted.body.id + '/accept')
      .set(auth(clientBId))
      .send({})
    expect(res.status).toBe(403)
  })

  test('رفض عرض: بيبقى rejected، ورفضه تاني: 400', async () => {
    const req = await createRequest(clientAId, 'plumbing')
    const quoted = await request(app)
      .post('/api/requests/' + req.id + '/quotes')
      .set(auth(SEED_PLUMBER_USER_ID))
      .send({ price: 500 })
    expect(quoted.status).toBe(201)

    const res = await request(app)
      .post('/api/requests/' + req.id + '/quotes/' + quoted.body.id + '/reject')
      .set(auth(clientAId))
      .send({})
    expect(res.status).toBe(200)
    expect(res.body.status).toBe('rejected')

    const again = await request(app)
      .post('/api/requests/' + req.id + '/quotes/' + quoted.body.id + '/reject')
      .set(auth(clientAId))
      .send({})
    expect(again.status).toBe(400)
  })

  test('قبول عرض منتهي: 400 وdisplayStatus بتبقى expired', async () => {
    const req = await createRequest(clientAId, 'plumbing')
    const quoted = await request(app)
      .post('/api/requests/' + req.id + '/quotes')
      .set(auth(SEED_PLUMBER_USER_ID))
      .send({ price: 500 })
    expect(quoted.status).toBe(201)

    const past = new Date(Date.now() - 60 * 60 * 1000).toISOString()
    await modelsApi.QuoteModel.updateOne({ id: quoted.body.id }, { $set: { expiresAt: past } })

    const list = await request(app)
      .get('/api/requests/' + req.id + '/quotes')
      .set(auth(clientAId))
    expect(list.status).toBe(200)
    expect(list.body).toHaveLength(1)
    expect(list.body[0].status).toBe('pending')
    expect(list.body[0].displayStatus).toBe('expired')

    const res = await request(app)
      .post('/api/requests/' + req.id + '/quotes/' + quoted.body.id + '/accept')
      .set(auth(clientAId))
      .send({})
    expect(res.status).toBe(400)
  })

  test('GET /api/quotes/open: بيعرض طلبات البث في مهنة الحرفي مع myQuote، ومن غير بيانات العميل', async () => {
    const plumbingReq = await createRequest(clientAId, 'plumbing', 'حنفية بتسرب.')
    await request(app)
      .post('/api/requests/' + plumbingReq.id + '/broadcast')
      .set(auth(clientAId))
      .send({})
    const carpentryReq = await createRequest(clientAId, 'carpentry', 'باب خشب مكسور.')
    await request(app)
      .post('/api/requests/' + carpentryReq.id + '/broadcast')
      .set(auth(clientAId))
      .send({})

    const before = await request(app)
      .get('/api/quotes/open')
      .set(auth(SEED_PLUMBER_USER_ID))
    expect(before.status).toBe(200)
    const mine = before.body.requests.find((r) => r.id === plumbingReq.id)
    expect(mine).toBeTruthy()
    expect(mine.myQuote).toBeNull()
    expect(mine.trade).toBe('plumbing')
    expect(mine.description).toBe('حنفية بتسرب.')
    expect('customerPhone' in mine).toBe(false)
    expect('customerName' in mine).toBe(false)
    expect('customerId' in mine).toBe(false)
    const otherTrade = before.body.requests.find((r) => r.id === carpentryReq.id)
    expect(otherTrade).toBeUndefined()

    const quoted = await request(app)
      .post('/api/requests/' + plumbingReq.id + '/quotes')
      .set(auth(SEED_PLUMBER_USER_ID))
      .send({ price: 380 })
    expect(quoted.status).toBe(201)

    const after = await request(app)
      .get('/api/quotes/open')
      .set(auth(SEED_PLUMBER_USER_ID))
    expect(after.status).toBe(200)
    const withQuote = after.body.requests.find((r) => r.id === plumbingReq.id)
    expect(withQuote.myQuote).toBeTruthy()
    expect(withQuote.myQuote.price).toBe(380)
    expect(withQuote.myQuote.displayStatus).toBe('pending')
  })

  test('GET /api/quotes/open كعميل: 403', async () => {
    const res = await request(app)
      .get('/api/quotes/open')
      .set(auth(clientAId))
    expect(res.status).toBe(403)
  })
})
