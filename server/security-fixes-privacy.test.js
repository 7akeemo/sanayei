import { describe, test, expect, beforeAll, afterAll } from 'vitest'
import request from 'supertest'
import { MongoMemoryServer } from 'mongodb-memory-server'
import { registerUser, tokenFor, promoteToSuperAdmin, authFor, authForRequestCraftsman } from './testAuth.ts'
import { existsSync, unlinkSync, rmdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const SERVER_DIR = dirname(fileURLToPath(import.meta.url))

const SUPER = { name: 'سوبر أدمن خصوصية', phone: '01011110000', email: 'test-privacy-super@sanayei.test', password: '123456' }
const CRAFTSMAN = { name: 'حرفي خصوصية', phone: '01011112222', email: 'test-privacy-craftsman@sanayei.test', password: '123456' }
const CLIENT = { name: 'عميل خصوصية', phone: '01011113333', email: 'test-privacy-client@sanayei.test', password: '123456' }
const OTHER = { name: 'عميل غريب', phone: '01011114444', email: 'test-privacy-other@sanayei.test', password: '123456' }

let app
let mongo
let dbApi
let superId
let craftsmanUserId
let craftsmanId
let clientId
let otherId
let requestId
let uploadedDocs = []

const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)
const makeImage = () => PNG_1X1

beforeAll(async () => {
  mongo = await MongoMemoryServer.create()
  process.env.MONGO_URI = mongo.getUri()

  process.env.EMAIL_USER = ''
  process.env.EMAIL_PASS = ''

  ;({ default: app } = await import('./server.js'))
  dbApi = await import('./db.ts')

  await dbApi.connectDB(process.env.MONGO_URI)
  await dbApi.seedIfEmpty()
}, 180000)

afterAll(async () => {
  for (const docPath of uploadedDocs) {
    if (!docPath) continue
    const file = join(SERVER_DIR, docPath.replace(/^\//, ''))
    if (existsSync(file)) unlinkSync(file)
  }
  const dirs = new Set(
    uploadedDocs.filter(Boolean).map((d) => dirname(join(SERVER_DIR, d.replace(/^\//, '')))),
  )
  for (const dir of dirs) {
    if (dir !== join(SERVER_DIR, 'uploads') && existsSync(dir)) {
      try {
        rmdirSync(dir)
      } catch {
      }
    }
  }
  if (dbApi) await dbApi.disconnectDB()
  if (mongo) await mongo.stop()
})

describe('إصلاحات الخصوصية والرفع والمنطقة', () => {
  test('التسجيل بمنطقة يحفظ user.area', async () => {
    const superRes = await registerUser(app, { ...SUPER, role: 'client', area: 'مدينة نصر' })
    expect(superRes.status).toBe(201)
    await promoteToSuperAdmin(superRes.body.user.id)
    expect(superRes.body.user.area).toBe('مدينة نصر')
    superId = superRes.body.user.id

    const me = await request(app).get('/api/me').set('Authorization', 'Bearer ' + tokenFor(superId))
    expect(me.status).toBe(200)
    expect(me.body.area).toBe('مدينة نصر')

    const craftRes = await registerUser(app, { ...CRAFTSMAN, role: 'craftsman', trade: 'plumbing', area: 'المعادي', experienceYears: 4 })
    expect(craftRes.status).toBe(201)
    expect(craftRes.body.user.area).toBe('المعادي')
    craftsmanUserId = craftRes.body.user.id
    craftsmanId = craftRes.body.user.craftsmanId

    const clientRes = await registerUser(app, { ...CLIENT, role: 'client', area: 'الجيزة' })
    expect(clientRes.status).toBe(201)
    expect(clientRes.body.user.area).toBe('الجيزة')
    clientId = clientRes.body.user.id

    const otherRes = await registerUser(app, { ...OTHER, role: 'client' })
    expect(otherRes.status).toBe(201)
    expect(otherRes.body.user.area).toBeNull()
    otherId = otherRes.body.user.id
  })

  test('القايمة العامة للحرفيين مفيهاش البطاقة والسيلفي والتليفون', async () => {
    const reply = await request(app).get('/api/craftsmen')
    expect(reply.status).toBe(200)
    expect(reply.body.length).toBeGreaterThan(0)
    for (const c of reply.body) {
      expect(c).not.toHaveProperty('idFront')
      expect(c).not.toHaveProperty('idBack')
      expect(c).not.toHaveProperty('selfie')
      expect(c).not.toHaveProperty('phone')
      expect(c.rating).toBeDefined()
      expect(c.completedJobs).toBeDefined()
    }
    expect(JSON.stringify(reply.body)).not.toContain('01000000001')
  })

  test('تفاصيل حرفي عامة من غير دخول مفيهاش الحقول الحساسة', async () => {
    const reply = await request(app).get('/api/craftsmen/seed-1')
    expect(reply.status).toBe(200)
    expect(reply.body.name).toBeTruthy()
    expect(reply.body).not.toHaveProperty('idFront')
    expect(reply.body).not.toHaveProperty('idBack')
    expect(reply.body).not.toHaveProperty('selfie')
    expect(reply.body).not.toHaveProperty('phone')
  })

  test('رفع التحقق من غير دخول مرفوض بـ 401', async () => {
    const reply = await request(app)
      .post('/api/verification')
      .field('craftsmanId', craftsmanId)
      .attach('idFront', makeImage('front'), 'front.jpg')
      .attach('idBack', makeImage('back'), 'back.jpg')
      .attach('selfie', makeImage('selfie'), 'selfie.jpg')
    expect(reply.status).toBe(401)
  })

  test('رفع التحقق من حساب الحرفي نفسه شغال والمستندات في مجلد خاص مش على /uploads', async () => {
    const reply = await request(app)
      .post('/api/verification')
      .set('Authorization', 'Bearer ' + tokenFor(craftsmanUserId))
      .attach('idFront', makeImage('front'), 'front.jpg')
      .attach('idBack', makeImage('back'), 'back.jpg')
      .attach('selfie', makeImage('selfie'), 'selfie.jpg')
    expect(reply.status).toBe(200)
    expect(reply.body.verificationStatus).toBe('pending')
    expect(reply.body.idFront).toContain('/api/verifications/' + craftsmanId + '/documents/idFront')
    expect(reply.body.idFront).not.toContain('/uploads/')
  })

  test('مستندات التحقق محمية: من غير دخول 401، ولحساب تاني 403، وللأدمن 200', async () => {
    const docUrl = '/api/verifications/' + craftsmanId + '/documents/idFront'
    const anonymous = await request(app).get(docUrl)
    expect(anonymous.status).toBe(401)
    const stranger = await request(app).get(docUrl).set(authFor(otherId))
    expect(stranger.status).toBe(403)
    const owner = await request(app).get(docUrl).set(authFor(craftsmanUserId))
    expect(owner.status).toBe(200)
    const admin = await request(app).get(docUrl).set(authFor(superId))
    expect(admin.status).toBe(200)
  })

  test('نقطة تحقق الأدمن فيها الحقول الكاملة', async () => {
    const reply = await request(app).get('/api/admin/verifications').set('Authorization', 'Bearer ' + tokenFor(superId))
    expect(reply.status).toBe(200)
    const craftsman = reply.body.find((c) => c.id === craftsmanId)
    expect(craftsman).toBeDefined()
    expect(craftsman.idFront).toContain('/api/verifications/' + craftsmanId + '/documents/idFront')
    expect(craftsman.idBack).toContain('/api/verifications/' + craftsmanId + '/documents/idBack')
    expect(craftsman.selfie).toContain('/api/verifications/' + craftsmanId + '/documents/selfie')
    expect(craftsman.phone).toBe(CRAFTSMAN.phone)
  })

  test('تفاصيل الحرفي اللي رفع ورقه مفيهاش المستندات للعامة', async () => {
    const reply = await request(app).get(`/api/craftsmen/${craftsmanId}`)
    expect(reply.status).toBe(200)
    expect(reply.body).not.toHaveProperty('idFront')
    expect(reply.body).not.toHaveProperty('idBack')
    expect(reply.body).not.toHaveProperty('selfie')
    expect(reply.body).not.toHaveProperty('phone')
  })

  test('رفع ملف مش صورة مرفوض', async () => {
    const reply = await request(app)
      .post('/api/verification')
      .set('Authorization', 'Bearer ' + tokenFor(craftsmanUserId))
      .attach('idFront', Buffer.from('not an image'), 'note.txt')
      .attach('idBack', makeImage('back'), 'back.jpg')
      .attach('selfie', makeImage('selfie'), 'selfie.jpg')
    expect(reply.status).toBe(400)
  })

  test('رفع ملف أكبر من 5MB مرفوض', async () => {
    const big = Buffer.alloc(6 * 1024 * 1024, 1)
    const reply = await request(app)
      .post('/api/verification')
      .set('Authorization', 'Bearer ' + tokenFor(craftsmanUserId))
      .attach('idFront', big, 'big.jpg')
      .attach('idBack', makeImage('back'), 'back.jpg')
      .attach('selfie', makeImage('selfie'), 'selfie.jpg')
    expect(reply.status).toBe(400)
  })

  test('رفع تحقق لحرفي عنده مستندات من غير دخول مرفوض', async () => {
    const reply = await request(app)
      .post('/api/verification')
      .field('craftsmanId', craftsmanId)
      .attach('idFront', makeImage('front2'), 'front.jpg')
      .attach('idBack', makeImage('back2'), 'back.jpg')
      .attach('selfie', makeImage('selfie2'), 'selfie.jpg')
    expect(reply.status).toBe(401)
  })

  test('العميل يشوف تليفون الحرفي بعد قبول الطلب بس', async () => {
    const approve = await request(app)
      .post(`/api/admin/verifications/${craftsmanId}/approve`)
      .set('Authorization', 'Bearer ' + tokenFor(superId))
    expect(approve.status).toBe(200)
    expect(approve.body.verified).toBe(true)

    const reqRes = await request(app)
      .post('/api/requests')
        .set(authFor(clientId))
      .send({
        trade: 'plumbing',
        description: 'حنفية بتسرب',
        area: 'المعادي',
        craftsmanId,
        customerId: clientId,
        customerName: CLIENT.name,
        customerPhone: CLIENT.phone,
      })
    expect(reqRes.status).toBe(201)
    requestId = reqRes.body.id

    const beforeAccept = await request(app)
      .get(`/api/craftsmen/${craftsmanId}`)
      .set('Authorization', 'Bearer ' + tokenFor(clientId))
    expect(beforeAccept.status).toBe(200)
    expect(beforeAccept.body).not.toHaveProperty('phone')

    const accept = await request(app)
      .patch(`/api/requests/${requestId}`)
        .set(await authForRequestCraftsman(requestId))
      .send({ status: 'accepted', price: 200 })
    expect(accept.status).toBe(200)
    expect(accept.body.status).toBe('accepted')

    const forCustomer = await request(app)
      .get(`/api/craftsmen/${craftsmanId}`)
      .set('Authorization', 'Bearer ' + tokenFor(clientId))
    expect(forCustomer.status).toBe(200)
    expect(forCustomer.body.phone).toBe(CRAFTSMAN.phone)
    expect(forCustomer.body).not.toHaveProperty('idFront')
    expect(forCustomer.body).not.toHaveProperty('selfie')

    const forStranger = await request(app)
      .get(`/api/craftsmen/${craftsmanId}`)
      .set('Authorization', 'Bearer ' + tokenFor(otherId))
    expect(forStranger.body).not.toHaveProperty('phone')

    const forOwner = await request(app)
      .get(`/api/craftsmen/${craftsmanId}`)
      .set('Authorization', 'Bearer ' + tokenFor(craftsmanUserId))
    expect(forOwner.body.phone).toBe(CRAFTSMAN.phone)

    const list = await request(app).get('/api/craftsmen').set('Authorization', 'Bearer ' + tokenFor(clientId))
    const listed = list.body.find((c) => c.id === craftsmanId)
    expect(listed).toBeDefined()
    expect(listed).not.toHaveProperty('phone')
    expect(listed).not.toHaveProperty('idFront')
  })
})
