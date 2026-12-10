// اختبارات الأمان الجديدة: جلسات موقّعة، صلاحيات ملكية، مستندات خاصة، وكود التحقق.
import { describe, test, expect, beforeAll, afterAll } from 'vitest'
import request from 'supertest'
import { MongoMemoryServer } from 'mongodb-memory-server'
import { registerUser, tokenFor, authFor, promoteToSuperAdmin } from './testAuth.ts'

const SUPER = { name: 'سوبر أمان', phone: '01090000001', email: 'harden-super@sanayei.test', password: '123456' }
const OWNER = { name: 'صاحب الطلب', phone: '01090000002', email: 'harden-owner@sanayei.test', password: '123456' }
const STRANGER = { name: 'غريب', phone: '01090000003', email: 'harden-stranger@sanayei.test', password: '123456' }
const CRAFT = { name: 'حرفي أمان', phone: '01090000004', email: 'harden-craft@sanayei.test', password: '123456' }

const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)

let app
let mongo
let dbApi
let superId
let ownerId
let strangerId
let craftUserId
let craftId
let requestId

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
  superId = superRes.body.user.id
  await promoteToSuperAdmin(superId)

  const ownerRes = await registerUser(app, { ...OWNER, role: 'client' })
  expect(ownerRes.status).toBe(201)
  ownerId = ownerRes.body.user.id

  const strangerRes = await registerUser(app, { ...STRANGER, role: 'client' })
  expect(strangerRes.status).toBe(201)
  strangerId = strangerRes.body.user.id

  const craftRes = await registerUser(app, { ...CRAFT, role: 'craftsman', trade: 'carpentry', area: 'المعادي', experienceYears: 5 })
  expect(craftRes.status).toBe(201)
  craftUserId = craftRes.body.user.id
  craftId = craftRes.body.user.craftsmanId

  const reqRes = await request(app)
    .post('/api/requests')
    .set(authFor(ownerId))
    .send({
      trade: 'carpentry',
      description: 'باب مش بيقفل',
      area: 'المعادي',
      craftsmanId: craftId,
      customerName: OWNER.name,
      customerPhone: OWNER.phone,
    })
  expect(reqRes.status).toBe(201)
  requestId = reqRes.body.id
}, 180000)

afterAll(async () => {
  if (dbApi) await dbApi.disconnectDB()
  if (mongo) await mongo.stop()
})

describe('الجلسات: توكن موقّع بس', () => {
  test('هيدر x-user-id القديم مبيلزمش — 401', async () => {
    const res = await request(app).get('/api/me').set('x-user-id', ownerId)
    expect(res.status).toBe(401)
  })

  test('توكن مغشوش أو توقيعه غلط → 401', async () => {
    const forged = await request(app).get('/api/me').set('Authorization', 'Bearer ' + tokenFor(ownerId) + 'x')
    expect(forged.status).toBe(401)
    const garbage = await request(app).get('/api/me').set('Authorization', 'Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.zzzz')
    expect(garbage.status).toBe(401)
    const none = await request(app).get('/api/me')
    expect(none.status).toBe(401)
  })

  test('تسجيل حساب جديد مبيديش صلاحيات ومبيرجّعش الهاش', async () => {
    const res = await registerUser(app, { name: 'تسجيل عادي', phone: '01090000009', email: 'harden-plain@sanayei.test', password: '123456', role: 'client' })
    expect(res.status).toBe(201)
    expect(res.body.user.role).toBe('client')
    expect(res.body.user.permissions).toEqual([])
    expect(res.body.user.password).toBeUndefined()
    expect(res.body.token).toBeTruthy()
  })

  test('تسجيل بدور super_admin مرفوض', async () => {
    const res = await registerUser(app, { name: 'متسلل', phone: '01090000010', email: 'harden-evil@sanayei.test', password: '123456', role: 'super_admin' })
    expect(res.status).toBe(400)
  })

  test('الدخول بيرجّع توكن بيشتغل على /api/me', async () => {
    const login = await request(app).post('/api/auth/login').send({ identifier: OWNER.email, password: '123456' })
    expect(login.status).toBe(200)
    const me = await request(app).get('/api/me').set('Authorization', 'Bearer ' + login.body.token)
    expect(me.status).toBe(200)
    expect(me.body.id).toBe(ownerId)
  })
})

describe('صلاحيات الملكية على الطلبات', () => {
  test('قايمة الطلبات محتاجة تسجيل دخول وبتعرض بتاعة صاحبها بس', async () => {
    const anon = await request(app).get('/api/requests')
    expect(anon.status).toBe(401)

    const ownerList = await request(app).get('/api/requests').set(authFor(ownerId))
    expect(ownerList.status).toBe(200)
    expect(ownerList.body.map((r) => r.id)).toContain(requestId)

    const strangerList = await request(app).get('/api/requests').set(authFor(strangerId))
    expect(strangerList.status).toBe(200)
    expect(strangerList.body.map((r) => r.id)).not.toContain(requestId)
  })

  test('غريب ميقدرش يعدّل الطلب — 403', async () => {
    const res = await request(app)
      .patch(`/api/requests/${requestId}`)
      .set(authFor(strangerId))
      .send({ status: 'cancelled' })
    expect(res.status).toBe(403)
  })

  test('غريب ميقدرش يقرا الشات ولا يدفع ولا يشوف إشعارات غيره', async () => {
    const chat = await request(app).get(`/api/requests/${requestId}/messages`).set(authFor(strangerId))
    expect(chat.status).toBe(403)

    const pay = await request(app).post(`/api/requests/${requestId}/pay`).set(authFor(strangerId)).send({ paymentMethod: 'cash' })
    expect(pay.status).toBe(403)

    const notifs = await request(app).get(`/api/notifications?userId=${ownerId}`).set(authFor(strangerId))
    expect(notifs.status).toBe(200)
    expect(notifs.body.every((n) => n.userId === strangerId)).toBe(true)
  })

  test('غريب ميقدرش يضيف حرفي ولا يرقّي نفسه', async () => {
    const craft = await request(app)
      .post('/api/craftsmen')
      .set(authFor(strangerId))
      .send({ name: 'حرفي مزيف', trade: 'plumbing', area: 'المعادي', phone: '01090000011' })
    expect(craft.status).toBe(403)

    const promote = await request(app)
      .post(`/api/admin/users/${strangerId}/promote`)
      .set(authFor(strangerId))
      .send({ permissions: ['users'] })
    expect([401, 403]).toContain(promote.status)
  })
})

describe('مستندات التحقق خاصة', () => {
  test('الرفع محتاج جلسة صاحب الحساب، والمستند مش متاح لغير صاحبه', async () => {
    const anon = await request(app)
      .post('/api/verification')
      .field('craftsmanId', craftId)
      .attach('idFront', PNG_1X1, 'front.png')
      .attach('idBack', PNG_1X1, 'back.png')
      .attach('selfie', PNG_1X1, 'selfie.png')
    expect(anon.status).toBe(401)

    const upload = await request(app)
      .post('/api/verification')
      .set(authFor(craftUserId))
      .field('craftsmanId', craftId)
      .attach('idFront', PNG_1X1, 'front.png')
      .attach('idBack', PNG_1X1, 'back.png')
      .attach('selfie', PNG_1X1, 'selfie.png')
    expect(upload.status).toBe(200)
    expect(upload.body.idFront).toMatch(/^\/api\/verifications\//)
    expect(upload.body.idFront).not.toMatch(/^\/uploads\//)

    const anonymous = await request(app).get(upload.body.idFront)
    expect(anonymous.status).toBe(401)

    const stranger = await request(app).get(upload.body.idFront).set(authFor(strangerId))
    expect(stranger.status).toBe(403)

    const owner = await request(app).get(upload.body.idFront).set(authFor(craftUserId))
    expect(owner.status).toBe(200)
  })

  test('الملف اللي مش صورة حقيقية بيترفض', async () => {
    const res = await request(app)
      .post('/api/verification')
      .set(authFor(craftUserId))
      .field('craftsmanId', craftId)
      .attach('idFront', Buffer.from('<svg>مش صورة</svg>'), 'front.png')
      .attach('idBack', PNG_1X1, 'back.png')
      .attach('selfie', PNG_1X1, 'selfie.png')
    expect(res.status).toBe(400)
  })
})

describe('كود التحقق (OTP)', () => {
  test('بعد 5 محاولات غلط الكود بيتقفل حتى لو الكود الصح', async () => {
    const asked = await request(app).post('/api/auth/request-otp').send({ email: OWNER.email, purpose: 'verify' })
    expect(asked.status).toBe(200)
    const code = asked.body.demoCode
    expect(code).toBeTruthy()

    for (let i = 0; i < 5; i += 1) {
      const wrong = await request(app)
        .post('/api/auth/verify-otp')
        .send({ email: OWNER.email, code: '000000', purpose: 'verify' })
      expect(wrong.status).toBe(400)
    }

    const locked = await request(app)
      .post('/api/auth/verify-otp')
      .send({ email: OWNER.email, code, purpose: 'verify' })
    expect(locked.status).toBe(400)
  })

  test('طلب كود لإيميل مش مسجل بيرد بنفس الرد من غير ما يكشف', async () => {
    const res = await request(app).post('/api/auth/request-otp').send({ email: 'nobody@sanayei.test', purpose: 'verify' })
    expect(res.status).toBe(200)
    expect(res.body.ok).toBe(true)
    expect(res.body.demoCode).toBeUndefined()
  })
})
