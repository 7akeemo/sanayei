import { describe, test, expect, beforeAll, afterAll } from 'vitest'
import request from 'supertest'
import { MongoMemoryServer } from 'mongodb-memory-server'
import { registerUser, tokenFor, promoteToSuperAdmin, authFor, authForRequestCustomer, authForRequestCraftsman } from './testAuth.ts'

const SUPER = { name: 'سوبر أدمن أمني', phone: '01100001111', email: 'sec-super@sanayei.test', password: '123456' }
const ADMIN = { name: 'أدمن أمني', phone: '01100002222', email: 'sec-admin@sanayei.test', password: '123456' }
const CUSTOMER = { name: 'عميل أمني', phone: '01100003333', email: 'sec-customer@sanayei.test', password: '123456' }
const BANNED = { name: 'محظور أمني', phone: '01100004444', email: 'sec-banned@sanayei.test', password: '123456' }
const NEW_CRAFTSMAN = { name: 'حرفي جديد غير موثّق', phone: '01100005555', email: 'sec-craftsman@sanayei.test', password: '123456' }
const VERIFIED_CRAFTSMAN_ID = 'seed-1'

let app
let mongo
let dbApi
let superId
let adminId
let customerId
let bannedId
let unverifiedCraftsmanId
let verifiedCraftsmanUserId

async function createRequest(craftsmanId) {
  const reply = await request(app)
    .post('/api/requests')
      .set(authFor(customerId))
    .send({
      trade: 'carpentry',
      description: 'باب مش بيقفل',
      area: 'المعادي',
      craftsmanId,
      customerId,
      customerName: CUSTOMER.name,
      customerPhone: CUSTOMER.phone,
    })
  expect(reply.status).toBe(201)
  return reply.body
}

async function acceptRequest(requestId, craftsmanId, price) {
  const reply = await request(app)
    .patch(`/api/requests/${requestId}`)
      .set(await authForRequestCraftsman(requestId))
    .send({ status: 'accepted', price, craftsmanId })
  expect(reply.status).toBe(200)
  return reply.body
}

async function payRequest(requestId) {
  const reply = await request(app)
    .post(`/api/requests/${requestId}/pay`)
      .set(await authForRequestCustomer(requestId))
    .send({ paymentMethod: 'cash' })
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

  const superRes = await registerUser(app, { ...SUPER, role: 'client' })
  expect(superRes.status).toBe(201)
  await promoteToSuperAdmin(superRes.body.user.id)
  superId = superRes.body.user.id

  const adminRes = await registerUser(app, { ...ADMIN, role: 'client' })
  expect(adminRes.status).toBe(201)
  adminId = adminRes.body.user.id
  const promoted = await request(app)
    .post(`/api/admin/users/${adminId}/promote`)
    .set('Authorization', 'Bearer ' + tokenFor(superId))
    .send({ permissions: ['users'] })
  expect(promoted.status).toBe(200)
  expect(promoted.body.role).toBe('admin')

  const customerRes = await registerUser(app, { ...CUSTOMER, role: 'client' })
  expect(customerRes.status).toBe(201)
  customerId = customerRes.body.user.id

  const bannedRes = await registerUser(app, { ...BANNED, role: 'client' })
  expect(bannedRes.status).toBe(201)
  bannedId = bannedRes.body.user.id

  const craftsmanRes = await registerUser(app, { ...NEW_CRAFTSMAN, role: 'craftsman', trade: 'carpentry', area: 'المعادي', experienceYears: 3 })
  expect(craftsmanRes.status).toBe(201)
  unverifiedCraftsmanId = craftsmanRes.body.user.craftsmanId

  const usersRes = await request(app)
    .get('/api/admin/users')
    .set('Authorization', 'Bearer ' + tokenFor(superId))
  expect(usersRes.status).toBe(200)
  const seedCraftsmanUser = usersRes.body.find((u) => u.craftsmanId === VERIFIED_CRAFTSMAN_ID)
  expect(seedCraftsmanUser).toBeTruthy()
  verifiedCraftsmanUserId = seedCraftsmanUser.id
}, 180000)

afterAll(async () => {
  if (dbApi) await dbApi.disconnectDB()
  if (mongo) await mongo.stop()
})

describe('حماية نقطتي مسح البيانات (سوبر أدمن بس)', () => {
  test('مسح البيانات من غير دخول يترفض بـ 401', async () => {
    const data = await request(app).delete('/api/data')
    expect(data.status).toBe(401)
    const seed = await request(app).delete('/api/seed')
    expect(seed.status).toBe(401)
  })

  test('مسح البيانات بأدمن عادي يترفض بـ 403', async () => {
    const data = await request(app)
      .delete('/api/data')
      .set('Authorization', 'Bearer ' + tokenFor(adminId))
    expect(data.status).toBe(403)
    const seed = await request(app)
      .delete('/api/seed')
      .set('Authorization', 'Bearer ' + tokenFor(adminId))
    expect(seed.status).toBe(403)
  })

  test('محاولات المسح المرفوضة ممسحتش حاجة', async () => {
    const reply = await request(app).get('/api/craftsmen')
    expect(reply.status).toBe(200)
    expect(reply.body.length).toBeGreaterThanOrEqual(4)
  })
})

describe('تجاوز PATCH /api/requests/:id — السعر والحرفي وقت القبول بس', () => {
  test('PATCH بالسعر من غير status مش بيغيّر السعر', async () => {
    const made = await createRequest(VERIFIED_CRAFTSMAN_ID)
    expect(made.price).toBeNull()
    const reply = await request(app)
      .patch(`/api/requests/${made.id}`)
        .set(authFor(customerId))
      .send({ price: 999 })
    expect(reply.status).toBe(200)
    expect(reply.body.price).toBeNull()
    expect(reply.body.status).toBe('new')
  })

  test('PATCH بالحرفي من غير status مش بيغيّر الحرفي', async () => {
    const made = await createRequest(VERIFIED_CRAFTSMAN_ID)
    const reply = await request(app)
      .patch(`/api/requests/${made.id}`)
        .set(authFor(customerId))
      .send({ craftsmanId: 'seed-2' })
    expect(reply.status).toBe(200)
    expect(reply.body.craftsmanId).toBe(VERIFIED_CRAFTSMAN_ID)
  })

  test('القبول بحرفي غير موثّق يترفض والطلب يفضل new', async () => {
    const made = await createRequest(unverifiedCraftsmanId)
    const reply = await request(app)
      .patch(`/api/requests/${made.id}`)
        .set(await authForRequestCraftsman(made.id))
      .send({ status: 'accepted', price: 100, craftsmanId: unverifiedCraftsmanId })
    expect(reply.status).toBe(403)
    const list = await request(app).get(`/api/requests?craftsmanId=${unverifiedCraftsmanId}`).set(authFor(customerId))
    const stillThere = list.body.find((r) => r.id === made.id)
    expect(stillThere.status).toBe('new')
    expect(stillThere.price).toBeNull()
  })

  test('القبول العادي بالسعر شغال', async () => {
    const made = await createRequest(VERIFIED_CRAFTSMAN_ID)
    const reply = await request(app)
      .patch(`/api/requests/${made.id}`)
        .set(await authForRequestCraftsman(made.id))
      .send({ status: 'accepted', price: 300, craftsmanId: VERIFIED_CRAFTSMAN_ID })
    expect(reply.status).toBe(200)
    expect(reply.body.status).toBe('accepted')
    expect(reply.body.price).toBe(300)
    expect(reply.body.craftsmanId).toBe(VERIFIED_CRAFTSMAN_ID)
  })

  test('PATCH بالسعر على طلب مقبول مش بيغيّر السعر', async () => {
    const made = await createRequest(VERIFIED_CRAFTSMAN_ID)
    await acceptRequest(made.id, VERIFIED_CRAFTSMAN_ID, 300)
    const reply = await request(app)
      .patch(`/api/requests/${made.id}`)
        .set(authFor(customerId))
      .send({ price: 999 })
    expect(reply.status).toBe(200)
    expect(reply.body.price).toBe(300)
    expect(reply.body.status).toBe('accepted')
  })
})

describe('منع ترقية المحظور', () => {
  test('ترقية مستخدم محظور تترفض بـ 400 ودوره ميتغيرش', async () => {
    const ban = await request(app)
      .post(`/api/admin/users/${bannedId}/ban`)
      .set('Authorization', 'Bearer ' + tokenFor(superId))
      .send({ reason: 'اختبار أمني' })
    expect(ban.status).toBe(200)
    expect(ban.body.banned).toBe(true)

    const reply = await request(app)
      .post(`/api/admin/users/${bannedId}/promote`)
      .set('Authorization', 'Bearer ' + tokenFor(superId))
      .send({ permissions: ['users'] })
    expect(reply.status).toBe(400)

    const usersRes = await request(app)
      .get('/api/admin/users')
      .set('Authorization', 'Bearer ' + tokenFor(superId))
    const stillClient = usersRes.body.find((u) => u.id === bannedId)
    expect(stillClient.role).toBe('client')
  })
})

describe('بدء الشغل بعد الدفع، وإلغاء الطلب المدفوع = استرداد', () => {
  test('بدء الشغل قبل الدفع يترفض بـ 400', async () => {
    const made = await createRequest(VERIFIED_CRAFTSMAN_ID)
    await acceptRequest(made.id, VERIFIED_CRAFTSMAN_ID, 300)
    const reply = await request(app)
      .patch(`/api/requests/${made.id}`)
        .set(await authForRequestCraftsman(made.id))
      .send({ status: 'in_progress' })
    expect(reply.status).toBe(400)
    const list = await request(app).get(`/api/requests?craftsmanId=${VERIFIED_CRAFTSMAN_ID}`).set(authFor(customerId))
    const stillAccepted = list.body.find((r) => r.id === made.id)
    expect(stillAccepted.status).toBe('accepted')
  })

  test('بدء الشغل بعد الدفع شغال', async () => {
    const made = await createRequest(VERIFIED_CRAFTSMAN_ID)
    await acceptRequest(made.id, VERIFIED_CRAFTSMAN_ID, 300)
    await payRequest(made.id)
    const reply = await request(app)
      .patch(`/api/requests/${made.id}`)
        .set(await authForRequestCraftsman(made.id))
      .send({ status: 'in_progress' })
    expect(reply.status).toBe(200)
    expect(reply.body.status).toBe('in_progress')
    expect(reply.body.paymentStatus).toBe('paid')
  })

  test('إلغاء طلب مدفوع يحوّله لـ refunded ويبعت إشعار للطرفين', async () => {
    const made = await createRequest(VERIFIED_CRAFTSMAN_ID)
    await acceptRequest(made.id, VERIFIED_CRAFTSMAN_ID, 300)
    await payRequest(made.id)
    const reply = await request(app)
      .patch(`/api/requests/${made.id}`)
        .set(authFor(customerId))
      .send({ status: 'cancelled' })
    expect(reply.status).toBe(200)
    expect(reply.body.status).toBe('cancelled')
    expect(reply.body.paymentStatus).toBe('refunded')

    const customerNotifs = await request(app)
      .get(`/api/notifications?userId=${customerId}`)
        .set(authFor(customerId))
    expect(customerNotifs.status).toBe(200)
    expect(customerNotifs.body.some((n) => n.type === 'payment_refunded' && n.requestId === made.id)).toBe(true)

    const craftsmanNotifs = await request(app)
      .get(`/api/notifications?userId=${verifiedCraftsmanUserId}`)
        .set(authFor(verifiedCraftsmanUserId))
    expect(craftsmanNotifs.status).toBe(200)
    expect(craftsmanNotifs.body.some((n) => n.type === 'payment_refunded' && n.requestId === made.id)).toBe(true)
  })

  test('إلغاء طلب غير مدفوع مش بيعمل استرداد', async () => {
    const made = await createRequest(VERIFIED_CRAFTSMAN_ID)
    await acceptRequest(made.id, VERIFIED_CRAFTSMAN_ID, 300)
    const reply = await request(app)
      .patch(`/api/requests/${made.id}`)
        .set(authFor(customerId))
      .send({ status: 'cancelled' })
    expect(reply.status).toBe(200)
    expect(reply.body.status).toBe('cancelled')
    expect(reply.body.paymentStatus).toBe('unpaid')
  })
})

describe('مسح البيانات بالسوبر أدمن — لازم يفضل آخر اختبارات الملف', () => {
  test('السوبر أدمن يمسح البيانات التجريبية بنجاح', async () => {
    const reply = await request(app)
      .delete('/api/seed')
      .set('Authorization', 'Bearer ' + tokenFor(superId))
    expect(reply.status).toBe(200)
    expect(reply.body.removed.craftsmen).toBe(8)
    expect(reply.body.removed.users).toBe(11)
  })

  test('السوبر أدمن يمسح كل البيانات بنجاح', async () => {
    const reply = await request(app)
      .delete('/api/data')
      .set('Authorization', 'Bearer ' + tokenFor(superId))
    expect(reply.status).toBe(200)
    expect(reply.body.cleared).toBe(true)
    const craftsmen = await request(app).get('/api/craftsmen')
    expect(craftsmen.body).toEqual([])
  })
})
