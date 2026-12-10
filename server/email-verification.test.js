// تأكيد الإيميل إجباري: الحساب اللي لسه مأكّدش إيميله ميقدرش يستخدم مزايا
// الموقع (حجز، عروض، شات، مفضلة، ملف البيت...) — بس يقدر يدخل، يشوف حالته في
// /api/me، ويطلب كود ويأكّد. حسابات الـ seed والسوبر أدمن مؤكدة أصلًا.
import { describe, test, expect, beforeAll, afterAll } from 'vitest'
import request from 'supertest'
import { MongoMemoryServer } from 'mongodb-memory-server'
import { tokenFor, authFor, promoteToSuperAdmin } from './testAuth.ts'

const PENDING_CLIENT = {
  name: 'عميل لسه مأكّدش',
  phone: '01088880001',
  email: 'pending-client@sanayei.test',
  password: '123456',
}

const PENDING_CRAFTSMAN = {
  name: 'حرفي لسه مأكّدش',
  phone: '01088880002',
  email: 'pending-craft@sanayei.test',
  password: '123456',
  trade: 'plumbing',
  area: 'المعادي',
  experienceYears: 3,
}

const SEED_CLIENT_ID = 'seed-user-1'

const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)

let app
let mongo
let dbApi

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
  if (dbApi) await dbApi.disconnectDB()
  if (mongo) await mongo.stop()
})

describe('تأكيد الإيميل إجباري قبل استخدام مزايا الموقع', () => {
  let pendingUserId
  let pendingCraftsmanUserId
  let registerCode

  test('التسجيل بيرجّع الحساب غير مؤكد + كود تجريبي', async () => {
    const reply = await request(app)
      .post('/api/auth/register')
      .send({ ...PENDING_CLIENT, role: 'client' })
    expect(reply.status).toBe(201)
    expect(reply.body.user.emailVerified).toBe(false)
    expect(reply.body.demoCode).toMatch(/^\d{6}$/)
    pendingUserId = reply.body.user.id
    registerCode = reply.body.demoCode

    const craft = await request(app)
      .post('/api/auth/register')
      .send({ ...PENDING_CRAFTSMAN, role: 'craftsman' })
    expect(craft.status).toBe(201)
    expect(craft.body.user.emailVerified).toBe(false)
    pendingCraftsmanUserId = craft.body.user.id
  })

  test('/api/me بيفضل شغال عشان الشاشة تعرف حالة الحساب', async () => {
    const reply = await request(app).get('/api/me').set(authFor(pendingUserId))
    expect(reply.status).toBe(200)
    expect(reply.body.emailVerified).toBe(false)
    expect(reply.body.email).toBe(PENDING_CLIENT.email)
  })

  test('تسجيل الدخول بيفضل شغال عشان الحساب يقدر يأكد إيميله', async () => {
    const reply = await request(app)
      .post('/api/auth/login')
      .send({ identifier: PENDING_CLIENT.phone, password: PENDING_CLIENT.password })
    expect(reply.status).toBe(200)
    expect(reply.body.emailVerified).toBe(false)
    expect(reply.body.token).toBeTruthy()
  })

  test('الحجز مقفول قبل التأكيد ← 403', async () => {
    const reply = await request(app)
      .post('/api/requests')
      .set(authFor(pendingUserId))
      .send({ trade: 'plumbing', description: 'سيفون بيقطر', area: 'المعادي' })
    expect(reply.status).toBe(403)
    expect(reply.body.code).toBe('email_verification_required')
    expect(reply.body.emailVerified).toBe(false)
  })

  test('قائمة الطلبات والشات والعروض والمفضلة وملف البيت مقفولة كلها ← 403', async () => {
    const calls = [
      request(app).get('/api/requests').set(authFor(pendingUserId)),
      request(app).get('/api/requests/req-any/messages').set(authFor(pendingUserId)),
      request(app).get('/api/quotes/open').set(authFor(pendingUserId)),
      request(app).get('/api/home-profiles').set(authFor(pendingUserId)),
      request(app).get('/api/notifications').set(authFor(pendingUserId)),
      request(app)
        .post(`/api/users/${pendingUserId}/favorites`)
        .set(authFor(pendingUserId))
        .send({ craftsmanId: 'seed-1' }),
    ]
    const replies = await Promise.all(calls)
    for (const reply of replies) {
      expect(reply.status).toBe(403)
      expect(reply.body.code).toBe('email_verification_required')
    }
  })

  test('الحرفي اللي مأكّدش إيميله ميقدرش يرفع مستندات التحقق ← 403', async () => {
    const reply = await request(app)
      .post('/api/verification')
      .set(authFor(pendingCraftsmanUserId))
    expect(reply.status).toBe(403)
    expect(reply.body.code).toBe('email_verification_required')
  })

  test('رفع الصور مقفول قبل التأكيد ← 403', async () => {
    const reply = await request(app)
      .post('/api/upload')
      .set(authFor(pendingCraftsmanUserId))
      .attach('file', PNG_1X1, 'photo.png')
    expect(reply.status).toBe(403)
    expect(reply.body.code).toBe('email_verification_required')
  })

  test('من غير تسجيل دخول لسه 401 مش 403', async () => {
    const reply = await request(app).get('/api/requests')
    expect(reply.status).toBe(401)
  })

  test('التصفح العام (قائمة الحرفيين) شغال من غير تأكيد', async () => {
    const reply = await request(app).get('/api/craftsmen')
    expect(reply.status).toBe(200)
    expect(Array.isArray(reply.body)).toBe(true)
  })

  test('بعد إدخال الكود الصح كل المزايا بتفتح', async () => {
    const asked = await request(app)
      .post('/api/auth/request-otp')
      .send({ email: PENDING_CLIENT.email, purpose: 'verify' })
    expect(asked.status).toBe(200)
    const code = asked.body.demoCode || registerCode
    expect(code).toMatch(/^\d{6}$/)

    const verified = await request(app)
      .post('/api/auth/verify-otp')
      .send({ email: PENDING_CLIENT.email, code, purpose: 'verify' })
    expect(verified.status).toBe(200)
    expect(verified.body.user.emailVerified).toBe(true)

    const list = await request(app).get('/api/requests').set(authFor(pendingUserId))
    expect(list.status).toBe(200)

    const booking = await request(app)
      .post('/api/requests')
      .set(authFor(pendingUserId))
      .send({ trade: 'plumbing', description: 'سيفون بيقطر', area: 'المعادي' })
    expect(booking.status).toBe(201)
    expect(booking.body.customerId).toBe(pendingUserId)

    const favorites = await request(app)
      .post(`/api/users/${pendingUserId}/favorites`)
      .set(authFor(pendingUserId))
      .send({ craftsmanId: 'seed-1' })
    expect(favorites.status).toBe(200)
    expect(favorites.body.favorites).toContain('seed-1')
  })

  test('حساب الـ seed مؤكد وجاهز للعرض من غير أي خطوة زيادة', async () => {
    const me = await request(app).get('/api/me').set(authFor(SEED_CLIENT_ID))
    expect(me.status).toBe(200)
    expect(me.body.emailVerified).toBe(true)

    const list = await request(app).get('/api/requests').set(authFor(SEED_CLIENT_ID))
    expect(list.status).toBe(200)
  })

  test('السوبر أدمن مش محتاج تأكيد إيميل — الحساب بيتعمل من إعدادات السيرفر', async () => {
    const reply = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'أدمن جديد',
        phone: '01088880003',
        email: 'fresh-admin@sanayei.test',
        password: '123456',
        role: 'client',
      })
    expect(reply.status).toBe(201)
    const adminId = reply.body.user.id
    await promoteToSuperAdmin(adminId)

    const list = await request(app).get('/api/requests').set(authFor(adminId))
    expect(list.status).toBe(200)

    const admins = await request(app).get('/api/admin/users').set('Authorization', 'Bearer ' + tokenFor(adminId))
    expect(admins.status).toBe(200)
  })
})
