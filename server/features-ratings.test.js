import { describe, test, expect, beforeAll, afterAll } from 'vitest'
import request from 'supertest'
import { MongoMemoryServer } from 'mongodb-memory-server'
import { registerUser, tokenFor, promoteToSuperAdmin, authFor, authForRequestCustomer, authForRequestCraftsman } from './testAuth.ts'

const CLIENT = { name: 'عميل تقييمات', phone: '01099993333', email: 'test-ratings@sanayei.test', password: '123456' }

let app
let mongo
let dbApi
let clientId
let jobAId
let jobBId
let jobCId

async function finishJob(craftsmanId, trade, description) {
  const made = await request(app)
    .post('/api/requests')
      .set(authFor(clientId))
    .send({
      trade,
      description,
      area: 'المعادي',
      craftsmanId,
      customerId: clientId,
      customerName: CLIENT.name,
      customerPhone: CLIENT.phone,
    })
  expect(made.status).toBe(201)
  const id = made.body.id
  const accepted = await request(app)
    .patch(`/api/requests/${id}`)
      .set(await authForRequestCraftsman(id))
    .send({ status: 'accepted', price: 300 })
  expect(accepted.status).toBe(200)
  const paid = await request(app)
    .post(`/api/requests/${id}/pay`)
      .set(await authForRequestCustomer(id))
    .send({ paymentMethod: 'cash' })
  expect(paid.status).toBe(200)
  const started = await request(app)
    .patch(`/api/requests/${id}`)
      .set(await authForRequestCraftsman(id))
    .send({ status: 'in_progress' })
  expect(started.status).toBe(200)
  const done = await request(app)
    .patch(`/api/requests/${id}`)
      .set(await authForRequestCraftsman(id))
    .send({ status: 'done' })
  expect(done.status).toBe(200)
  return id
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

  const registered = await registerUser(app, { ...CLIENT, role: 'client' })
  expect(registered.status).toBe(201)
  await promoteToSuperAdmin(registered.body.user.id)
  clientId = registered.body.user.id
}, 180000)

afterAll(async () => {
  if (dbApi) await dbApi.disconnectDB()
  if (mongo) await mongo.stop()
})

describe('تقييمات موثّقة بأبعاد تفصيلية (Feature 2)', () => {
  test('شغلانة منتهية مع حرفي موثّق تتجهز للتقييم', async () => {
    jobAId = await finishJob('seed-1', 'carpentry', 'باب أوضة النوم مش بيقفل')
    expect(jobAId).toBeTruthy()
  })

  test('درجة بُعد خارج 1-5 تترفض بـ 400', async () => {
    const reply = await request(app)
      .post('/api/reviews')
        .set(authFor(clientId))
      .send({
        requestId: jobAId,
        craftsmanId: 'seed-1',
        customerName: CLIENT.name,
        rating: 4,
        dimensions: { tidiness: 6 },
      })
    expect(reply.status).toBe(400)
  })

  test('درجة بُعد مش رقم تترفض بـ 400', async () => {
    const reply = await request(app)
      .post('/api/reviews')
        .set(authFor(clientId))
      .send({
        requestId: jobAId,
        craftsmanId: 'seed-1',
        customerName: CLIENT.name,
        rating: 4,
        dimensions: { reliability: 'عالي' },
      })
    expect(reply.status).toBe(400)
  })

  test('تقييم بأبعاد تفصيلية بيتحفظ بالأبعاد الأربعة', async () => {
    const reply = await request(app)
      .post('/api/reviews')
        .set(authFor(clientId))
      .send({
        requestId: jobAId,
        craftsmanId: 'seed-1',
        customerName: CLIENT.name,
        rating: 4,
        comment: 'شغل نضيف ومواعيد مظبوطة',
        dimensions: { tidiness: 5, reliability: 4, courtesy: 5, quality: 3 },
      })
    expect(reply.status).toBe(201)
    expect(reply.body.rating).toBe(4)
    expect(reply.body.dimensions).toEqual({ tidiness: 5, reliability: 4, courtesy: 5, quality: 3 })
  })

  test('تقييم من غير أبعاد لسه بيشتغل زي قبل كده', async () => {
    jobBId = await finishJob('seed-1', 'carpentry', 'ترابيزة مكسورة محتاجة تصليح')
    const reply = await request(app)
      .post('/api/reviews')
        .set(authFor(clientId))
      .send({
        requestId: jobBId,
        craftsmanId: 'seed-1',
        customerName: CLIENT.name,
        rating: 5,
        comment: 'ممتاز',
      })
    expect(reply.status).toBe(201)
    expect(reply.body.rating).toBe(5)
    expect(reply.body.dimensions).toBeUndefined()
  })

  test('ملخص تقييم الحرفي بيرجّع متوسط كل بُعد من التقييمات اللي فيها البُعد بس', async () => {
    const reply = await request(app).get('/api/craftsmen/seed-1')
    expect(reply.status).toBe(200)
    expect(reply.body.rating.average).toBe(4.5)
    expect(reply.body.rating.count).toBe(2)
    expect(reply.body.rating.dimensions).toEqual({
      tidiness: 5,
      reliability: 4,
      courtesy: 5,
      quality: 3,
    })
  })

  test('تقييم بأبعاد جزئية بيتحفظ والأبعاد الناقصة بتفضل صفر في المتوسط', async () => {
    jobCId = await finishJob('seed-2', 'plumbing', 'حنفية بتسرب')
    const reply = await request(app)
      .post('/api/reviews')
        .set(authFor(clientId))
      .send({
        requestId: jobCId,
        craftsmanId: 'seed-2',
        customerName: CLIENT.name,
        rating: 4,
        dimensions: { tidiness: 3, quality: 5 },
      })
    expect(reply.status).toBe(201)
    expect(reply.body.dimensions).toEqual({ tidiness: 3, quality: 5 })

    const list = await request(app).get('/api/craftsmen')
    expect(list.status).toBe(200)
    const craftsman = list.body.find((c) => c.id === 'seed-2')
    expect(craftsman.rating.average).toBe(4)
    expect(craftsman.rating.count).toBe(1)
    expect(craftsman.rating.dimensions).toEqual({
      tidiness: 3,
      reliability: 0,
      courtesy: 0,
      quality: 5,
    })
  })

  test('قايمة التقييمات بترجّع verifiedJob: true لكل تقييم من شغلانة منتهية', async () => {
    const reply = await request(app).get('/api/reviews?craftsmanId=seed-1')
    expect(reply.status).toBe(200)
    expect(reply.body).toHaveLength(2)
    for (const review of reply.body) {
      expect(review.verifiedJob).toBe(true)
    }
    const dimensioned = reply.body.find((r) => r.requestId === jobAId)
    expect(dimensioned.dimensions).toEqual({ tidiness: 5, reliability: 4, courtesy: 5, quality: 3 })
  })

  test('كل التقييمات في القايمة العامة موثّقة بشغلانات منتهية', async () => {
    const reply = await request(app).get('/api/reviews')
    expect(reply.status).toBe(200)
    expect(reply.body).toHaveLength(3)
    for (const review of reply.body) {
      expect(review.verifiedJob).toBe(true)
    }
  })
})
