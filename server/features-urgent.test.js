import { describe, test, expect, beforeAll, afterAll } from 'vitest'
import request from 'supertest'
import { MongoMemoryServer } from 'mongodb-memory-server'
import { registerUser, tokenFor, promoteToSuperAdmin } from './testAuth.ts'
import { rankCraftsmen, suggestionCost } from './matching.js'

const ROOT = { name: 'مسؤول أول', phone: '01099992001', email: 'root-urgent@sanayei.test', password: '123456' }
const CLIENT_A = { name: 'عميل المستعجل', phone: '01099992002', email: 'client-a-urgent@sanayei.test', password: '123456' }
const CLIENT_B = { name: 'عميل غريب', phone: '01099992003', email: 'client-b-urgent@sanayei.test', password: '123456' }
const CRAFTSMAN_B = {
  name: 'سباك المعادي',
  phone: '01099992004',
  email: 'craftsman-b-urgent@sanayei.test',
  password: '123456',
  trade: 'plumbing',
  area: 'المعادي',
}
const CRAFTSMAN_C = {
  name: 'سباك الجيزة',
  phone: '01099992005',
  email: 'craftsman-c-urgent@sanayei.test',
  password: '123456',
  trade: 'plumbing',
  area: 'الجيزة',
}
const UNVERIFIED = {
  name: 'سباك غير موثّق',
  phone: '01099992006',
  email: 'unverified-urgent@sanayei.test',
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
let craftsmanBUserId
let craftsmanBId
let craftsmanCUserId
let craftsmanCId
let unverifiedId
let unverifiedUserId
let assignedRequestId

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

  const craftsmanB = await registerUser(app, { ...CRAFTSMAN_B, role: 'craftsman' })
  expect(craftsmanB.status).toBe(201)
  craftsmanBUserId = craftsmanB.body.user.id
  craftsmanBId = craftsmanB.body.user.craftsmanId

  const craftsmanC = await registerUser(app, { ...CRAFTSMAN_C, role: 'craftsman' })
  expect(craftsmanC.status).toBe(201)
  craftsmanCUserId = craftsmanC.body.user.id
  craftsmanCId = craftsmanC.body.user.craftsmanId

  const unverified = await registerUser(app, { ...UNVERIFIED, role: 'craftsman' })
  expect(unverified.status).toBe(201)
  unverifiedId = unverified.body.user.craftsmanId
  unverifiedUserId = unverified.body.user.id

  await approveCraftsman(craftsmanBId)
  await approveCraftsman(craftsmanCId)

  await modelsApi.ReviewModel.create({
    id: 'rev-urgent-b',
    requestId: 'req-urgent-b',
    craftsmanId: craftsmanBId,
    customerName: 'عميل سابق',
    rating: 5,
    comment: 'ممتاز',
    createdAt: new Date().toISOString(),
  })
  await modelsApi.ReviewModel.create({
    id: 'rev-urgent-c',
    requestId: 'req-urgent-c',
    craftsmanId: craftsmanCId,
    customerName: 'عميل سابق',
    rating: 5,
    comment: 'ممتاز',
    createdAt: new Date().toISOString(),
  })
  await modelsApi.ReviewModel.create({
    id: 'rev-urgent-unverified',
    requestId: 'req-urgent-unverified',
    craftsmanId: unverifiedId,
    customerName: 'عميل سابق',
    rating: 5,
    comment: 'ممتاز',
    createdAt: new Date().toISOString(),
  })

  await setAvailableNow(craftsmanCId, craftsmanCUserId, true)
  await setAvailableNow(unverifiedId, unverifiedUserId, true)
}, 180000)

afterAll(async () => {
  if (dbApi) await dbApi.disconnectDB()
  if (mongo) await mongo.stop()
})

function auth(userId) {
  return { Authorization: 'Bearer ' + tokenFor(userId) }
}

async function approveCraftsman(craftsmanId) {
  const approved = await request(app)
    .post('/api/admin/verifications/' + craftsmanId + '/approve')
    .set(auth(rootId))
    .send({})
  expect(approved.status).toBe(200)
  return approved.body
}

async function setAvailableNow(craftsmanId, userId, value) {
  const req = request(app).patch('/api/craftsmen/' + craftsmanId)
  if (userId) req.set(auth(userId))
  const res = await req.send({ availableNow: value })
  expect(res.status).toBe(200)
  return res.body
}

async function createRequest(ownerId, options = {}) {
  const payload = {
    customerId: ownerId,
    customerName: 'عميل المستعجل',
    customerPhone: CLIENT_A.phone,
    trade: options.trade || 'plumbing',
    area: options.area || 'المعادي',
    description: options.description || 'ماسورة مكسورة والمياه مغرقة المطبخ.',
    urgent: options.urgent === undefined ? true : options.urgent,
  }
  const created = await request(app)
    .post('/api/requests')
    .set(auth(ownerId))
    .send(payload)
  expect(created.status).toBe(201)
  return created.body
}

async function getNotifications(userId) {
  const res = await request(app)
    .get('/api/notifications?userId=' + userId)
    .set(auth(userId))
  expect(res.status).toBe(200)
  return res.body
}

function mkCraft(overrides) {
  return {
    id: 'craft-x',
    trade: 'plumbing',
    area: 'المعادي',
    verified: true,
    availableNow: false,
    rating: { average: 0, count: 0 },
    completedJobs: 0,
    ...overrides,
  }
}

describe('محرك الترشيح بالتكلفة (server/matching.js)', () => {
  test('نفس المنطقة أرخص من منطقة مختلفة', () => {
    const req = { trade: 'plumbing', area: 'المعادي' }
    const same = suggestionCost(mkCraft({ area: 'المعادي' }), req)
    const other = suggestionCost(mkCraft({ area: 'الجيزة' }), req)
    expect(same.area).toBe(0)
    expect(other.area).toBe(30)
    expect(same.total).toBeLessThan(other.total)
  })

  test('التقييم الأعلى أرخص من التقييم الأقل', () => {
    const req = { trade: 'plumbing', area: 'المعادي' }
    const high = suggestionCost(mkCraft({ rating: { average: 5, count: 3 } }), req)
    const low = suggestionCost(mkCraft({ rating: { average: 3, count: 3 } }), req)
    expect(high.rating).toBe(0)
    expect(low.rating).toBe(20)
    expect(high.total).toBeLessThan(low.total)
  })

  test('المتاح الآن أرخص من غير المتاح، ومن غير تقييم تكلفة التقييم 50', () => {
    const req = { trade: 'plumbing', area: 'المعادي' }
    const now = suggestionCost(mkCraft({ availableNow: true }), req)
    const later = suggestionCost(mkCraft({ availableNow: false }), req)
    expect(now.availability).toBe(0)
    expect(later.availability).toBe(25)
    expect(now.rating).toBe(50)
    expect(now.total).toBeLessThan(later.total)
  })

  test('rankCraftsmen بيرجع 3 بحد أقصى مرتبين بالتكلفة وبيستبعد غير الموثّق ومختلف المهنة', () => {
    const req = { trade: 'plumbing', area: 'المعادي' }
    const list = [
      mkCraft({ id: 'a', area: 'الجيزة', rating: { average: 5, count: 1 }, availableNow: true }),
      mkCraft({ id: 'b', rating: { average: 5, count: 1 }, availableNow: false }),
      mkCraft({ id: 'c', rating: { average: 4, count: 1 }, availableNow: true }),
      mkCraft({ id: 'd', rating: { average: 1, count: 1 }, availableNow: false }),
      mkCraft({ id: 'unverified', verified: false, rating: { average: 5, count: 1 }, availableNow: true }),
      mkCraft({ id: 'carpenter', trade: 'carpentry', rating: { average: 5, count: 1 }, availableNow: true }),
    ]
    const ranked = rankCraftsmen(req, list)
    expect(ranked.length).toBe(3)
    expect(ranked.map((r) => r.craftsman.id)).toEqual(['c', 'b', 'a'])
    expect(ranked[0].cost.total).toBe(10)
    expect(ranked[1].cost.total).toBe(25)
    expect(ranked[2].cost.total).toBe(30)
    for (let i = 1; i < ranked.length; i++) {
      expect(ranked[i].cost.total).toBeGreaterThanOrEqual(ranked[i - 1].cost.total)
    }
  })

  test('تعادل التكلفة: عدد الشغلانات المنتهية الأعلى بييجي الأول', () => {
    const req = { trade: 'plumbing', area: 'المعادي' }
    const list = [
      mkCraft({ id: 'few', completedJobs: 1 }),
      mkCraft({ id: 'many', completedJobs: 9 }),
    ]
    const ranked = rankCraftsmen(req, list)
    expect(ranked.map((r) => r.craftsman.id)).toEqual(['many', 'few'])
  })
})

describe('الحجز المستعجل والترشيح الذكي (Feature 7)', () => {
  test('ترتيب الترشيحات المتوقع: سباك المعادي (25) ثم سباك الجيزة (30) ثم سباك البذور (50)', async () => {
    const req = await createRequest(clientAId)
    const res = await request(app)
      .get('/api/requests/' + req.id + '/suggestions')
      .set(auth(clientAId))
    expect(res.status).toBe(200)
    expect(res.body.suggestions.length).toBe(3)
    const ids = res.body.suggestions.map((s) => s.craftsman.id)
    expect(ids).toEqual([craftsmanBId, craftsmanCId, SEED_PLUMBER_ID])
    expect(ids).not.toContain(unverifiedId)
    const costs = res.body.suggestions.map((s) => s.cost.total)
    expect(costs).toEqual([25, 30, 50])
    const first = res.body.suggestions[0]
    expect(first.cost.area).toBe(0)
    expect(first.cost.rating).toBe(0)
    expect(first.cost.availability).toBe(25)
    expect(first.craftsman.rating.average).toBe(5)
    expect(first.craftsman.completedJobs).toBe(0)
    expect(first.craftsman.reliabilityScore).toBeNull()
    expect(first.craftsman.idFront).toBeUndefined()
  })

  test('الترشيحات لغير صاحب الطلب: 404', async () => {
    const req = await createRequest(clientAId)
    const res = await request(app)
      .get('/api/requests/' + req.id + '/suggestions')
      .set(auth(clientBId))
    expect(res.status).toBe(404)
  })

  test('الترشيحات لطلب مش موجود: 404', async () => {
    const res = await request(app)
      .get('/api/requests/req-missing/suggestions')
      .set(auth(clientAId))
    expect(res.status).toBe(404)
  })

  test('الترشيحات لمهنة مفيهاش حرفي موثّق: قايمة فاضية', async () => {
    await modelsApi.CraftsmanModel.updateOne(
      { id: 'seed-5' },
      { verified: false, verificationStatus: 'pending' },
    )
    const req = await createRequest(clientAId, { trade: 'ac' })
    const res = await request(app)
      .get('/api/requests/' + req.id + '/suggestions')
      .set(auth(clientAId))
    expect(res.status).toBe(200)
    expect(res.body.suggestions).toEqual([])
  })

  test('التعيين التلقائي: بيفوّت الأول غير المتاح وبيعين التاني، والطلب بيفضل جديد من غير سعر', async () => {
    const req = await createRequest(clientAId)
    const res = await request(app)
      .post('/api/requests/' + req.id + '/auto-assign')
      .set(auth(clientAId))
      .send({})
    expect(res.status).toBe(200)
    expect(res.body.status).toBe('new')
    expect(res.body.craftsmanId).toBe(craftsmanCId)
    expect(res.body.price).toBeNull()
    expect(res.body.autoAssigned).toBe(true)
    assignedRequestId = req.id

    const notes = await getNotifications(craftsmanCUserId)
    const found = notes.find((n) => n.type === 'auto_assigned' && n.requestId === req.id)
    expect(found).toBeTruthy()
  })

  test('التعيين التلقائي على طلب اتعيّن قبل كده: 400', async () => {
    const res = await request(app)
      .post('/api/requests/' + assignedRequestId + '/auto-assign')
      .set(auth(clientAId))
      .send({})
    expect(res.status).toBe(400)
  })

  test('القبول من حرفي غير المعيّن تلقائيًا: 403', async () => {
    const res = await request(app)
      .patch('/api/requests/' + assignedRequestId)
      .set(auth(craftsmanBUserId))
      .send({ status: 'accepted', price: 500, craftsmanId: craftsmanBId })
    expect(res.status).toBe(403)
  })

  test('القبول من الحرفي المعيّن تلقائيًا شغال وبيحدد السعر', async () => {
    const res = await request(app)
      .patch('/api/requests/' + assignedRequestId)
      .set(auth(craftsmanCUserId))
      .send({ status: 'accepted', price: 500, craftsmanId: craftsmanCId })
    expect(res.status).toBe(200)
    expect(res.body.status).toBe('accepted')
    expect(res.body.price).toBe(500)
    expect(res.body.craftsmanId).toBe(craftsmanCId)
  })

  test('التعيين التلقائي من غير صاحب الطلب: 403', async () => {
    const req = await createRequest(clientAId)
    const res = await request(app)
      .post('/api/requests/' + req.id + '/auto-assign')
      .set(auth(clientBId))
      .send({})
    expect(res.status).toBe(403)
  })

  test('البديل: لما التاني يبقى مش متاح بيتعيّن التالت (سباك البذور)', async () => {
    await setAvailableNow(craftsmanCId, craftsmanCUserId, false)
    const req = await createRequest(clientAId)
    const res = await request(app)
      .post('/api/requests/' + req.id + '/auto-assign')
      .set(auth(clientAId))
      .send({})
    expect(res.status).toBe(200)
    expect(res.body.craftsmanId).toBe(SEED_PLUMBER_ID)
    await setAvailableNow(craftsmanCId, craftsmanCUserId, true)
  })

  test('مفيش حد متاح: 409 مع الترشيحات التلاتة', async () => {
    await setAvailableNow(craftsmanCId, craftsmanCUserId, false)
    await setAvailableNow(SEED_PLUMBER_ID, SEED_PLUMBER_USER_ID, false)
    const req = await createRequest(clientAId)
    const res = await request(app)
      .post('/api/requests/' + req.id + '/auto-assign')
      .set(auth(clientAId))
      .send({})
    expect(res.status).toBe(409)
    expect(res.body.error).toBeTruthy()
    expect(res.body.suggestions.length).toBe(3)
    await setAvailableNow(craftsmanCId, craftsmanCUserId, true)
    await setAvailableNow(SEED_PLUMBER_ID, SEED_PLUMBER_USER_ID, true)
  })

  test('التعيين التلقائي لطلب مش مستعجل: 400', async () => {
    const req = await createRequest(clientAId, { urgent: false })
    const res = await request(app)
      .post('/api/requests/' + req.id + '/auto-assign')
      .set(auth(clientAId))
      .send({})
    expect(res.status).toBe(400)
  })

  test('قبول عرض سعر بيلغي التعيين التلقائي — اختيار العميل هو اللي يمشي', async () => {
    const req = await createRequest(clientAId)
    const quoted = await request(app)
      .post('/api/requests/' + req.id + '/quotes')
      .set(auth(craftsmanBUserId))
      .send({ price: 400 })
    expect(quoted.status).toBe(201)
    const assigned = await request(app)
      .post('/api/requests/' + req.id + '/auto-assign')
      .set(auth(clientAId))
      .send({})
    expect(assigned.status).toBe(200)
    expect(assigned.body.craftsmanId).toBe(craftsmanCId)
    expect(assigned.body.autoAssigned).toBe(true)
    const accepted = await request(app)
      .post('/api/requests/' + req.id + '/quotes/' + quoted.body.id + '/accept')
      .set(auth(clientAId))
      .send({})
    expect(accepted.status).toBe(200)
    expect(accepted.body.request.craftsmanId).toBe(craftsmanBId)
    expect(accepted.body.request.price).toBe(400)
    expect(accepted.body.request.status).toBe('accepted')
    expect(accepted.body.request.autoAssigned).toBe(false)
  })

  test('تبديل «متاح الآن» من ملف الحرفي بينعكس في GET /api/craftsmen/:id', async () => {
    const before = await request(app).get('/api/craftsmen/' + craftsmanBId)
    expect(before.status).toBe(200)
    expect(before.body.availableNow).toBe(false)

    const patched = await request(app)
      .patch('/api/craftsmen/' + craftsmanBId)
      .set(auth(craftsmanBUserId))
      .send({ availableNow: true })
    expect(patched.status).toBe(200)
    expect(patched.body.availableNow).toBe(true)

    const after = await request(app).get('/api/craftsmen/' + craftsmanBId)
    expect(after.status).toBe(200)
    expect(after.body.availableNow).toBe(true)

    await setAvailableNow(craftsmanBId, craftsmanBUserId, false)
  })
})
