import { describe, test, expect, beforeAll, afterAll } from 'vitest'
import request from 'supertest'
import { MongoMemoryServer } from 'mongodb-memory-server'
import { registerUser, tokenFor, promoteToSuperAdmin, authFor, authForRequestCustomer, authForRequestCraftsman } from './testAuth.ts'
import { createHash } from 'node:crypto'
import { existsSync, unlinkSync, rmdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const SERVER_DIR = dirname(fileURLToPath(import.meta.url))

const CLIENT = { name: 'عميل اختبار', phone: '01099998888', email: 'test-client@sanayei.test', password: '123456' }
const CRAFTSMAN = { name: 'حرفي اختبار', phone: '01099997777', email: 'test-craftsman@sanayei.test', password: '123456' }
const OTHER = { name: 'عميل تاني', phone: '01099996666', email: 'test-other@sanayei.test', password: '123456' }
const AVAILABLE_CRAFTSMAN_ID = 'seed-1'
const UNAVAILABLE_CRAFTSMAN_ID = 'seed-3'

let app
let mongo
let dbApi
let clientId
let wipeSuperId
let craftsmanUserId
let otherId
let otpCode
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
}, 180000)

afterAll(async () => {
  if (dbApi) await dbApi.disconnectDB()
  if (mongo) await mongo.stop()
})

describe('التسجيل وتأكيد الإيميل (US-1)', () => {
  test('تسجيل عميل جديد يرجّع 201 وكود تجريبي', async () => {
    // هنا بنسجّل من غير تأكيد عن قصد: الاختبار ده بيفحص التسجيل نفسه وحالة
    // emailVerified = false قبل ما الكود يتأكد.
    const reply = await request(app)
      .post('/api/auth/register')
      .send({ ...CLIENT, role: 'client' })
    expect(reply.status).toBe(201)
    expect(reply.body.user.email).toBe(CLIENT.email)
    expect(reply.body.user.emailVerified).toBe(false)
    expect(reply.body.user.passwordHash).toBeUndefined()
    expect(reply.body.demoMode).toBe(true)
    expect(reply.body.demoCode).toMatch(/^\d{6}$/)
    // التسجيل بيدي الدور اللي المستخدم اختاره بس — مفيش سوبر أدمن من التسجيل.
    expect(reply.body.user.role).toBe('client')
    expect(reply.body.user.permissions).toEqual([])
    clientId = reply.body.user.id
    otpCode = reply.body.demoCode
  })

  test('طلب كود جديد يرجّع كود تاني', async () => {
    const reply = await request(app)
      .post('/api/auth/request-otp')
      .send({ email: CLIENT.email, purpose: 'verify' })
    expect(reply.status).toBe(200)
    expect(reply.body.demoMode).toBe(true)
    expect(reply.body.demoCode).toMatch(/^\d{6}$/)
    otpCode = reply.body.demoCode
  })

  test('كود غلط يترفض بـ 400', async () => {
    const badCode = '0' + otpCode.slice(1)
    const reply = await request(app)
      .post('/api/auth/verify-otp')
      .send({ email: CLIENT.email, code: badCode, purpose: 'verify' })
    expect(reply.status).toBe(400)
  })

  test('تأكيد الكود الصح يفعّل الإيميل', async () => {
    const reply = await request(app)
      .post('/api/auth/verify-otp')
      .send({ email: CLIENT.email, code: otpCode, purpose: 'verify' })
    expect(reply.status).toBe(200)
    expect(reply.body.user.emailVerified).toBe(true)
  })

  test('التسجيل بنفس الإيميل يترفض بـ 400', async () => {
    const reply = await request(app)
      .post('/api/auth/register')
      .send({ ...CLIENT, phone: '01000001111', role: 'client' })
    expect(reply.status).toBe(400)
  })
})

describe('تسجيل الدخول (US-1)', () => {
  test('الدخول بالتليفون وكلمة السر', async () => {
    const reply = await request(app)
      .post('/api/auth/login')
      .send({ identifier: CLIENT.phone, password: CLIENT.password })
    expect(reply.status).toBe(200)
    expect(reply.body.id).toBe(clientId)
  })

  test('الدخول بالإيميل وكلمة السر', async () => {
    const reply = await request(app)
      .post('/api/auth/login')
      .send({ identifier: CLIENT.email, password: CLIENT.password })
    expect(reply.status).toBe(200)
    expect(reply.body.id).toBe(clientId)
  })

  test('كلمة سر غلط تترفض بـ 401', async () => {
    const reply = await request(app)
      .post('/api/auth/login')
      .send({ identifier: CLIENT.email, password: 'غلط' })
    expect(reply.status).toBe(401)
  })
})

describe('دليل الحرفيين والحجز (US-2)', () => {
  test('دليل الحرفيين يرجّع البذور الثمانية بالتقييم وعدد الشغلانات', async () => {
    const reply = await request(app).get('/api/craftsmen')
    expect(reply.status).toBe(200)
    expect(reply.body).toHaveLength(8)
    for (const c of reply.body) {
      expect(c.rating).toEqual({
        average: 0,
        count: 0,
        dimensions: { tidiness: 0, reliability: 0, courtesy: 0, quality: 0 },
      })
      expect(typeof c.completedJobs).toBe('number')
    }
  })

  test('حجز طلب جديد مع حرفي متاح يرجّع 201 وحالته new', async () => {
    const reply = await request(app)
      .post('/api/requests')
        .set(authFor(clientId))
      .send({
        trade: 'carpentry',
        description: 'باب أوضة النوم مش بيقفل',
        area: 'المعادي',
        craftsmanId: AVAILABLE_CRAFTSMAN_ID,
        customerId: clientId,
        customerName: CLIENT.name,
        customerPhone: CLIENT.phone,
      })
    expect(reply.status).toBe(201)
    expect(reply.body.status).toBe('new')
    expect(reply.body.paymentStatus).toBe('unpaid')
    requestId = reply.body.id
  })

  test('الحجز مع حرفي غير متاح يترفض بـ 400', async () => {
    const reply = await request(app)
      .post('/api/requests')
        .set(authFor(clientId))
      .send({
        trade: 'electricity',
        description: 'فيشة محروقة',
        area: 'المعادي',
        craftsmanId: UNAVAILABLE_CRAFTSMAN_ID,
        customerId: clientId,
      })
    expect(reply.status).toBe(400)
  })

  test('الحجز من غير وصف المشكلة يترفض بـ 400', async () => {
    const reply = await request(app)
      .post('/api/requests')
        .set(authFor(clientId))
      .send({ trade: 'carpentry', area: 'المعادي', craftsmanId: AVAILABLE_CRAFTSMAN_ID })
    expect(reply.status).toBe(400)
  })
})

describe('دورة حياة الطلب والدفع (US-3 و US-4)', () => {
  let rejectedRequestId

  test('القبول من غير سعر يترفض بـ 400', async () => {
    const made = await request(app)
      .post('/api/requests')
        .set(authFor(clientId))
      .send({
        trade: 'plumbing',
        description: 'حنفية بتسرب',
        area: 'المعادي',
        craftsmanId: 'seed-2',
        customerId: clientId,
      })
    expect(made.status).toBe(201)
    rejectedRequestId = made.body.id

    const reply = await request(app)
      .patch(`/api/requests/${rejectedRequestId}`)
        .set(await authForRequestCraftsman(rejectedRequestId))
      .send({ status: 'accepted' })
    expect(reply.status).toBe(400)
  })

  test('انتقال غير منطقي (new → done) يترفض بـ 400', async () => {
    const reply = await request(app)
      .patch(`/api/requests/${rejectedRequestId}`)
        .set(await authForRequestCraftsman(rejectedRequestId))
      .send({ status: 'done' })
    expect(reply.status).toBe(400)
  })

  test('الحرفي يقبل الطلب بسعر 300', async () => {
    const reply = await request(app)
      .patch(`/api/requests/${requestId}`)
        .set(await authForRequestCraftsman(requestId))
      .send({ status: 'accepted', price: 300 })
    expect(reply.status).toBe(200)
    expect(reply.body.status).toBe('accepted')
    expect(reply.body.price).toBe(300)
  })

  test('الدفع يحسب العمولة 10%: سعر 300 ← عمولة 30 ومستحق 270', async () => {
    const reply = await request(app)
      .post(`/api/requests/${requestId}/pay`)
        .set(await authForRequestCustomer(requestId))
      .send({ paymentMethod: 'cash' })
    expect(reply.status).toBe(200)
    expect(reply.body.paymentStatus).toBe('paid')
    expect(reply.body.discount).toBe(0)
    expect(reply.body.commission).toBe(30)
    expect(reply.body.payout).toBe(270)
  })

  test('الدفع مرة تانية لنفس الطلب يترفض بـ 400', async () => {
    const reply = await request(app)
      .post(`/api/requests/${requestId}/pay`)
        .set(await authForRequestCustomer(requestId))
      .send({ paymentMethod: 'cash' })
    expect(reply.status).toBe(400)
  })

  test('بدء الشغلانة: accepted → in_progress', async () => {
    const reply = await request(app)
      .patch(`/api/requests/${requestId}`)
        .set(await authForRequestCraftsman(requestId))
      .send({ status: 'in_progress' })
    expect(reply.status).toBe(200)
    expect(reply.body.status).toBe('in_progress')
  })

  test('إنهاء الشغلانة: يحرّر الدفع ويحط ضمان 7 أيام', async () => {
    const reply = await request(app)
      .patch(`/api/requests/${requestId}`)
        .set(await authForRequestCraftsman(requestId))
      .send({ status: 'done' })
    expect(reply.status).toBe(200)
    expect(reply.body.status).toBe('done')
    expect(reply.body.paymentStatus).toBe('released')
    expect(reply.body.completedAt).toBeTruthy()
    const warrantyMs = Date.parse(reply.body.warrantyUntil) - Date.parse(reply.body.completedAt)
    expect(warrantyMs).toBe(7 * 24 * 60 * 60 * 1000)
  })
})

describe('التقييم (US-7)', () => {
  test('تقييم خارج 1-5 يترفض بـ 400', async () => {
    const reply = await request(app)
      .post('/api/reviews')
        .set(authFor(clientId))
      .send({ requestId, craftsmanId: AVAILABLE_CRAFTSMAN_ID, rating: 6, comment: 'ممتاز' })
    expect(reply.status).toBe(400)
  })

  test('العميل يقيّم الشغلانة المنتهية بـ 5 نجوم', async () => {
    const reply = await request(app)
      .post('/api/reviews')
        .set(authFor(clientId))
      .send({
        requestId,
        craftsmanId: AVAILABLE_CRAFTSMAN_ID,
        customerName: CLIENT.name,
        rating: 5,
        comment: 'شغل نضيف ومواعيد مظبوطة',
      })
    expect(reply.status).toBe(201)
    expect(reply.body.rating).toBe(5)
  })

  test('تقييم تاني لنفس الطلب يترفض بـ 400', async () => {
    const reply = await request(app)
      .post('/api/reviews')
        .set(authFor(clientId))
      .send({ requestId, craftsmanId: AVAILABLE_CRAFTSMAN_ID, rating: 4 })
    expect(reply.status).toBe(400)
  })

  test('دليل الحرفيين يعكس التقييم الجديد', async () => {
    const reply = await request(app).get('/api/craftsmen')
    expect(reply.status).toBe(200)
    const craftsman = reply.body.find((c) => c.id === AVAILABLE_CRAFTSMAN_ID)
    expect(craftsman.rating).toEqual({
      average: 5,
      count: 1,
      dimensions: { tidiness: 0, reliability: 0, courtesy: 0, quality: 0 },
    })
    expect(craftsman.completedJobs).toBe(1)
  })
})

describe('تسجيل حرفي جديد (US-5)', () => {
  test('تسجيل حرفي ينشئ ملف حرفي بحالة تحقق none', async () => {
    const reply = await registerUser(app, { ...CRAFTSMAN, role: 'craftsman', trade: 'painting', area: 'المعادي', experienceYears: 5 })
    expect(reply.status).toBe(201)
    expect(reply.body.user.craftsmanId).toBeTruthy()
    expect(reply.body.user.role).toBe('craftsman')
    craftsmanUserId = reply.body.user.id

    const hidden = await request(app).get('/api/craftsmen')
    expect(hidden.body.find((c) => c.id === reply.body.user.craftsmanId)).toBeUndefined()

    const one = await request(app).get(`/api/craftsmen/${reply.body.user.craftsmanId}`)
    expect(one.status).toBe(200)
    const craftsman = one.body
    expect(craftsman.verificationStatus).toBe('none')
    expect(craftsman.verified).toBe(false)
    expect(craftsman.available).toBe(true)
  })
})

describe('نموذج الأدمن بالحساب (السوبر أدمن من إعدادات السيرفر)', () => {
  // السوبر أدمن بيتعمل من ADMIN_EMAIL/ADMIN_PASSWORD أو npm run create-admin،
  // مش من التسجيل. هنا بنرقّي حساب الاختبار في قاعدة البيانات بنفس النتيجة.
  beforeAll(async () => {
    await promoteToSuperAdmin(clientId)
  })

  test('التسجيل بدور admin يترفض بـ 400 — مستحيل حد يطلب دور أدمن', async () => {
    const reply = await registerUser(app, { name: 'محاولة أدمن', phone: '01099995555', email: 'fake-admin@sanayei.test', password: '123456', role: 'admin' })
    expect(reply.status).toBe(400)
  })

  test('تسجيل مستخدم تالت بياخد دور عادي (مش سوبر أدمن)', async () => {
    const reply = await registerUser(app, { ...OTHER, role: 'client' })
    expect(reply.status).toBe(201)
    expect(reply.body.user.role).toBe('client')
    expect(reply.body.user.permissions).toEqual([])
    otherId = reply.body.user.id
  })

  test('غير الأدمن ياخد 403 على إندبوينتس الأدمن، ومن غير دخول ياخد 401', async () => {
    const forbidden = await request(app)
      .get('/api/admin/users')
      .set('Authorization', 'Bearer ' + tokenFor(otherId))
    expect(forbidden.status).toBe(403)

    const unauthorized = await request(app).get('/api/admin/users')
    expect(unauthorized.status).toBe(401)
  })

  test('السوبر أدمن يرقّي مستخدم عادي لأدمن بصلاحيات محددة', async () => {
    const reply = await request(app)
      .post(`/api/admin/users/${otherId}/promote`)
      .set('Authorization', 'Bearer ' + tokenFor(clientId))
      .send({ permissions: ['users', 'verify'] })
    expect(reply.status).toBe(200)
    expect(reply.body.role).toBe('admin')
    expect(reply.body.permissions).toEqual(['users', 'verify'])
  })

  test('الأدمن المرقّى يستخدم صلاحياته بس — users مسموح وrequests مرفوض', async () => {
    const allowed = await request(app)
      .get('/api/admin/users')
      .set('Authorization', 'Bearer ' + tokenFor(otherId))
    expect(allowed.status).toBe(200)
    expect(Array.isArray(allowed.body)).toBe(true)

    const denied = await request(app)
      .get('/api/admin/complaints')
      .set('Authorization', 'Bearer ' + tokenFor(otherId))
    expect(denied.status).toBe(403)
  })

  test('أدمن عادي مينفعش يرقّي حد — الترقية للسوبر أدمن بس', async () => {
    const reply = await request(app)
      .post(`/api/admin/users/${craftsmanUserId}/promote`)
      .set('Authorization', 'Bearer ' + tokenFor(otherId))
      .send({ permissions: ['users'] })
    expect(reply.status).toBe(403)
  })

  test('ترقية السوبر أدمن نفسه تترفض بـ 400', async () => {
    const reply = await request(app)
      .post(`/api/admin/users/${clientId}/promote`)
      .set('Authorization', 'Bearer ' + tokenFor(clientId))
      .send({ permissions: ['users'] })
    expect(reply.status).toBe(400)
  })

  test('ترقية مستخدم مش موجود تترفض بـ 404', async () => {
    const reply = await request(app)
      .post('/api/admin/users/no-such-user/promote')
      .set('Authorization', 'Bearer ' + tokenFor(clientId))
      .send({ permissions: ['users'] })
    expect(reply.status).toBe(404)
  })

  test('مينفعش تنزيل السوبر أدمن ولا حظره', async () => {
    const demote = await request(app)
      .post(`/api/admin/users/${clientId}/demote`)
      .set('Authorization', 'Bearer ' + tokenFor(clientId))
    expect(demote.status).toBe(400)

    const ban = await request(app)
      .post(`/api/admin/users/${clientId}/ban`)
      .set('Authorization', 'Bearer ' + tokenFor(clientId))
      .send({ reason: 'اختبار' })
    expect(ban.status).toBe(400)
  })

  test('مينفعش تعديل صلاحيات السوبر أدمن', async () => {
    const reply = await request(app)
      .patch(`/api/admin/admins/${clientId}`)
      .set('Authorization', 'Bearer ' + tokenFor(clientId))
      .send({ permissions: [] })
    expect(reply.status).toBe(400)
  })

  test('السوبر أدمن يرقّي الحرفي لأدمن تاني (عشان نختبر إدارة الأدمنز)', async () => {
    const reply = await request(app)
      .post(`/api/admin/users/${craftsmanUserId}/promote`)
      .set('Authorization', 'Bearer ' + tokenFor(clientId))
      .send({ permissions: ['users'] })
    expect(reply.status).toBe(200)
    expect(reply.body.role).toBe('admin')
  })

  test('صلاحيات كل أدمن مستقلة: أدمن بصلاحية users بس يترفض من إندبوينت verify', async () => {
    const allowed = await request(app)
      .get('/api/admin/users')
      .set('Authorization', 'Bearer ' + tokenFor(craftsmanUserId))
    expect(allowed.status).toBe(200)

    const denied = await request(app)
      .get('/api/admin/verifications')
      .set('Authorization', 'Bearer ' + tokenFor(craftsmanUserId))
    expect(denied.status).toBe(403)
  })

  test('السوبر أدمن يقدر يعدّل صلاحيات أدمن موجود بعد الترقية', async () => {
    const reply = await request(app)
      .patch(`/api/admin/admins/${craftsmanUserId}`)
      .set('Authorization', 'Bearer ' + tokenFor(clientId))
      .send({ permissions: ['users', 'verify'] })
    expect(reply.status).toBe(200)
    expect(reply.body.permissions).toEqual(['users', 'verify'])

    const nowAllowed = await request(app)
      .get('/api/admin/verifications')
      .set('Authorization', 'Bearer ' + tokenFor(craftsmanUserId))
    expect(nowAllowed.status).toBe(200)
  })

  test('أدمن عادي مينفعش ينزّل أدمن تاني — التنزيل للسوبر أدمن بس', async () => {
    const reply = await request(app)
      .post(`/api/admin/users/${craftsmanUserId}/demote`)
      .set('Authorization', 'Bearer ' + tokenFor(otherId))
    expect(reply.status).toBe(403)
  })

  test('أدمن عادي مينفعش يحظر أدمن تاني — حتى لو عنده صلاحية users', async () => {
    const reply = await request(app)
      .post(`/api/admin/users/${craftsmanUserId}/ban`)
      .set('Authorization', 'Bearer ' + tokenFor(otherId))
      .send({ reason: 'اختبار' })
    expect(reply.status).toBe(403)
  })

  test('أدمن عادي مينفعش يحظر السوبر أدمن (مرفوضة للكل أصلًا)', async () => {
    const reply = await request(app)
      .post(`/api/admin/users/${clientId}/ban`)
      .set('Authorization', 'Bearer ' + tokenFor(otherId))
      .send({ reason: 'اختبار' })
    expect(reply.status).toBe(400)
  })

  test('السوبر أدمن يقدر يحظر أدمن عادي ويفك حظره — والقاعدة على المتصل مش على الفعل', async () => {
    const ban = await request(app)
      .post(`/api/admin/users/${craftsmanUserId}/ban`)
      .set('Authorization', 'Bearer ' + tokenFor(clientId))
      .send({ reason: 'مخالفة قواعد المنصة' })
    expect(ban.status).toBe(200)
    expect(ban.body.banned).toBe(true)
    expect(ban.body.banReason).toBe('مخالفة قواعد المنصة')
    expect(ban.body.bannedAt).toBeTruthy()
    expect(ban.body.bannedBy).toBe(clientId)

    const login = await request(app)
      .post('/api/auth/login')
      .send({ identifier: CRAFTSMAN.phone, password: CRAFTSMAN.password })
    expect(login.status).toBe(200)
    expect(login.body.banned).toBe(true)
    expect(login.body.banReason).toBe('مخالفة قواعد المنصة')

    const authed = await request(app).get('/api/me').set('Authorization', 'Bearer ' + tokenFor(craftsmanUserId))
    expect(authed.status).toBe(200)
    expect(authed.body.banned).toBe(true)
    expect(authed.body.banReason).toBe('مخالفة قواعد المنصة')

    const unban = await request(app)
      .post(`/api/admin/users/${craftsmanUserId}/unban`)
      .set('Authorization', 'Bearer ' + tokenFor(clientId))
    expect(unban.status).toBe(200)
    expect(unban.body.banned).toBe(false)
    expect(unban.body.banReason).toBeNull()

    const loginAgain = await request(app)
      .post('/api/auth/login')
      .send({ identifier: CRAFTSMAN.phone, password: CRAFTSMAN.password })
    expect(loginAgain.status).toBe(200)
  })

  test('تنزيل أدمن عادي يرجّعه لدوره العادي من غير صلاحيات', async () => {
    const reply = await request(app)
      .post(`/api/admin/users/${otherId}/demote`)
      .set('Authorization', 'Bearer ' + tokenFor(clientId))
    expect(reply.status).toBe(200)
    expect(reply.body.role).toBe('client')
    expect(reply.body.permissions).toEqual([])

    const denied = await request(app)
      .get('/api/admin/users')
      .set('Authorization', 'Bearer ' + tokenFor(otherId))
    expect(denied.status).toBe(403)
  })
})

describe('خصوصية السوبر أدمن ومشاهدة المحادثات والجلسة والحظر', () => {
  const SUPER = { name: 'سوبر حرفي', phone: '01022221111', email: 'super2@sanayei.test', password: '123456' }
  const ADMIN = { name: 'أدمن كامل', phone: '01022222222', email: 'admin2@sanayei.test', password: '123456' }
  const LIMITED = { name: 'أدمن محدود', phone: '01022223333', email: 'limited2@sanayei.test', password: '123456' }
  const CLIENT2 = { name: 'عميل تاني', phone: '01022224444', email: 'client2@sanayei.test', password: '123456' }
  const CRAFT2 = { name: 'حرفي تاني', phone: '01022225555', email: 'craft2@sanayei.test', password: '123456' }

  let superId
  let superCraftsmanId
  let adminId
  let limitedId
  let client2Id
  let craft2UserId
  let craft2Id
  let requestAId
  let requestBId
  let complaintId
  let uploadedDocs = []

  const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)
const makeFile = () => PNG_1X1

  beforeAll(async () => {
    await request(app).delete('/api/data').set('Authorization', 'Bearer ' + tokenFor(clientId))

    const superRes = await registerUser(app, { ...SUPER, role: 'craftsman', trade: 'painting', area: 'المعادي', experienceYears: 10 })
    expect(superRes.status).toBe(201)
    await promoteToSuperAdmin(superRes.body.user.id)
    superId = superRes.body.user.id
    wipeSuperId = superId
    superCraftsmanId = superRes.body.user.craftsmanId

    const adminRes = await registerUser(app, { ...ADMIN, role: 'client' })
    adminId = adminRes.body.user.id
    await request(app)
      .post(`/api/admin/users/${adminId}/promote`)
      .set('Authorization', 'Bearer ' + tokenFor(superId))
      .send({ permissions: ['verify', 'users', 'requests', 'chats'] })

    const limitedRes = await registerUser(app, { ...LIMITED, role: 'client' })
    limitedId = limitedRes.body.user.id
    await request(app)
      .post(`/api/admin/users/${limitedId}/promote`)
      .set('Authorization', 'Bearer ' + tokenFor(superId))
      .send({ permissions: ['users'] })

    const clientRes = await registerUser(app, { ...CLIENT2, role: 'client' })
    client2Id = clientRes.body.user.id

    const craftRes = await registerUser(app, { ...CRAFT2, role: 'craftsman', trade: 'plumbing', area: 'المعادي', experienceYears: 3 })
    craft2UserId = craftRes.body.user.id
    craft2Id = craftRes.body.user.craftsmanId

    for (const [craftsmanId, ownerId] of [[superCraftsmanId, superId], [craft2Id, craft2UserId]]) {
      const upload = await request(app)
        .post('/api/verification')
        .set('Authorization', 'Bearer ' + tokenFor(ownerId))
        .field('craftsmanId', craftsmanId)
        .attach('idFront', makeFile('front'), 'front.jpg')
        .attach('idBack', makeFile('back'), 'back.jpg')
        .attach('selfie', makeFile('selfie'), 'selfie.jpg')
      expect(upload.status).toBe(200)
      uploadedDocs.push(upload.body.idFront, upload.body.idBack, upload.body.selfie)
    }

    for (const craftsmanId of [superCraftsmanId, craft2Id]) {
      const approve = await request(app)
        .post(`/api/admin/verifications/${craftsmanId}/approve`)
        .set('Authorization', 'Bearer ' + tokenFor(superId))
      expect(approve.status).toBe(200)
      expect(approve.body.verified).toBe(true)
    }

    const reqA = await request(app)
      .post('/api/requests')
        .set(authFor(client2Id))
      .send({
        trade: 'plumbing',
        description: 'حنفية بتسرب',
        area: 'المعادي',
        craftsmanId: craft2Id,
        customerId: client2Id,
        customerName: CLIENT2.name,
        customerPhone: CLIENT2.phone,
      })
    requestAId = reqA.body.id
    await request(app)
      .patch(`/api/requests/${requestAId}`)
      .set(await authForRequestCraftsman(requestAId))
      .send({ status: 'accepted', price: 200 })
    const payA = await request(app)
      .post(`/api/requests/${requestAId}/pay`)
      .set('Authorization', 'Bearer ' + tokenFor(client2Id))
      .send({ paymentMethod: 'cash' })
    expect(payA.status).toBe(200)
    await request(app)
      .post(`/api/requests/${requestAId}/messages`)
        .set(authFor(client2Id))
      .send({ senderId: client2Id, text: 'أهلًا، الحنفية بتسرب' })
    await request(app)
      .post(`/api/requests/${requestAId}/messages`)
        .set(authFor(craft2UserId))
      .send({ senderId: craft2UserId, text: 'تمام، هاجي بكرة' })

    const reqB = await request(app)
      .post('/api/requests')
        .set(authFor(client2Id))
      .send({
        trade: 'painting',
        description: 'دهان أوضة',
        area: 'المعادي',
        craftsmanId: superCraftsmanId,
        customerId: client2Id,
        customerName: CLIENT2.name,
        customerPhone: CLIENT2.phone,
      })
    requestBId = reqB.body.id
    await request(app).patch(`/api/requests/${requestBId}`).set(await authForRequestCraftsman(requestBId)).send({ status: 'accepted', price: 300 })
    await request(app)
      .post(`/api/requests/${requestBId}/messages`)
        .set(authFor(client2Id))
      .send({ senderId: client2Id, text: 'إمتى تقدر تبدأ؟' })

    const reqC = await request(app)
      .post('/api/requests')
        .set(authFor(superId))
      .send({
        trade: 'plumbing',
        description: 'مواسير مسدودة',
        area: 'المعادي',
        craftsmanId: craft2Id,
        customerId: superId,
        customerName: SUPER.name,
        customerPhone: SUPER.phone,
      })
    await request(app).patch(`/api/requests/${reqC.body.id}`).set(await authForRequestCraftsman(reqC.body.id)).send({ status: 'accepted', price: 150 })
    const comp = await request(app)
      .post('/api/complaints')
        .set(await authForRequestCustomer(reqC.body.id))
      .send({ requestId: reqC.body.id, customerId: superId, text: 'شكوى اختبار من السوبر أدمن' })
    expect(comp.status).toBe(201)
    complaintId = comp.body.id
  })

  afterAll(async () => {
    for (const docPath of uploadedDocs) {
      const file = join(SERVER_DIR, (docPath || '').replace(/^\//, ''))
      try {
        if (docPath && existsSync(file)) unlinkSync(file)
      } catch {
      }
    }
    const dirs = new Set(
      uploadedDocs.filter(Boolean).map((d) => dirname(join(SERVER_DIR, d.replace(/^\//, '')))),
    )
    for (const dir of dirs) {
      try {
        if (dir !== join(SERVER_DIR, 'uploads')) rmdirSync(dir)
      } catch {
      }
    }
  })

  describe('خصوصية السوبر أدمن', () => {
    test('أدمن عادي يطلب قايمة المستخدمين → السوبر أدمن مش موجود فيها', async () => {
      const reply = await request(app).get('/api/admin/users').set('Authorization', 'Bearer ' + tokenFor(limitedId))
      expect(reply.status).toBe(200)
      const ids = reply.body.map((u) => u.id)
      expect(ids).not.toContain(superId)
      expect(ids).toContain(client2Id)
      expect(ids).toContain(adminId)
      expect(ids).toContain(limitedId)
    })

    test('أدمن عادي يطلب تفاصيل السوبر أدمن → 403، ومستخدم عادي → 200', async () => {
      const forbidden = await request(app)
        .get(`/api/admin/users/${superId}`)
        .set('Authorization', 'Bearer ' + tokenFor(limitedId))
      expect(forbidden.status).toBe(403)

      const allowed = await request(app)
        .get(`/api/admin/users/${client2Id}`)
        .set('Authorization', 'Bearer ' + tokenFor(limitedId))
      expect(allowed.status).toBe(200)
      expect(allowed.body.id).toBe(client2Id)
      expect(allowed.body.passwordHash).toBeUndefined()
    })

    test('السوبر أدمن يطلب القايمة → شايف الكل بما فيه نفسه', async () => {
      const reply = await request(app).get('/api/admin/users').set('Authorization', 'Bearer ' + tokenFor(superId))
      expect(reply.status).toBe(200)
      const ids = reply.body.map((u) => u.id)
      expect(ids).toContain(superId)
      expect(ids).toContain(client2Id)

      const self = await request(app).get(`/api/admin/users/${superId}`).set('Authorization', 'Bearer ' + tokenFor(superId))
      expect(self.status).toBe(200)
    })

    test('ملف تحقق السوبر أدمن متظهرش للأدمن العادي — بس الحرفي العادي يظهر', async () => {
      const adminList = await request(app).get('/api/admin/verifications').set('Authorization', 'Bearer ' + tokenFor(adminId))
      expect(adminList.status).toBe(200)
      const adminIds = adminList.body.map((c) => c.id)
      expect(adminIds).toContain(craft2Id)
      expect(adminIds).not.toContain(superCraftsmanId)

      const superList = await request(app).get('/api/admin/verifications').set('Authorization', 'Bearer ' + tokenFor(superId))
      expect(superList.status).toBe(200)
      const superIds = superList.body.map((c) => c.id)
      expect(superIds).toContain(superCraftsmanId)
      expect(superList.body.find((c) => c.id === superCraftsmanId).verificationStatus).toBe('approved')
    })

    test('الأدمن العادي مينفعش يقبل تحقق السوبر أدمن → 403', async () => {
      const reply = await request(app)
        .post(`/api/admin/verifications/${superCraftsmanId}/approve`)
        .set('Authorization', 'Bearer ' + tokenFor(adminId))
      expect(reply.status).toBe(403)
    })

    test('شكاوى السوبر أدمن متظهرش للأدمن العادي', async () => {
      const adminList = await request(app).get('/api/admin/complaints').set('Authorization', 'Bearer ' + tokenFor(adminId))
      expect(adminList.status).toBe(200)
      expect(adminList.body.map((c) => c.id)).not.toContain(complaintId)

      const superList = await request(app).get('/api/admin/complaints').set('Authorization', 'Bearer ' + tokenFor(superId))
      expect(superList.body.map((c) => c.id)).toContain(complaintId)
    })

    test('اسم السوبر أدمن مبيظهرش في «أفضل الحرفيين» قدام الأدمن العادي', async () => {
      const adminRes = await request(app).get('/api/admin/reports').set('Authorization', 'Bearer ' + tokenFor(adminId))
      expect(adminRes.status).toBe(200)
      const adminTop = adminRes.body.topCraftsmen.map((c) => c.id)
      expect(adminTop).toContain(craft2Id)
      expect(adminTop).not.toContain(superCraftsmanId)

      const superRes = await request(app).get('/api/admin/reports').set('Authorization', 'Bearer ' + tokenFor(superId))
      expect(superRes.body.topCraftsmen.map((c) => c.id)).toContain(superCraftsmanId)
    })
  })

  describe('مشاهدة المحادثات للإدارة (صلاحية chats)', () => {
    test('أدمن من غير صلاحية chats → 403 على القايمة والمحادثة', async () => {
      const list = await request(app).get('/api/admin/chats').set('Authorization', 'Bearer ' + tokenFor(limitedId))
      expect(list.status).toBe(403)

      const one = await request(app).get(`/api/admin/chats/${requestAId}`).set('Authorization', 'Bearer ' + tokenFor(limitedId))
      expect(one.status).toBe(403)
    })

    test('غير الأدمن → 403، ومن غير دخول → 401', async () => {
      const forbidden = await request(app).get('/api/admin/chats').set('Authorization', 'Bearer ' + tokenFor(client2Id))
      expect(forbidden.status).toBe(403)

      const unauthorized = await request(app).get('/api/admin/chats')
      expect(unauthorized.status).toBe(401)
    })

    test('أدمن بصلاحية chats → 200: المحادثة العادية ظاهرة ومحادثة السوبر أدمن مخفية', async () => {
      const reply = await request(app).get('/api/admin/chats').set('Authorization', 'Bearer ' + tokenFor(adminId))
      expect(reply.status).toBe(200)
      const ids = reply.body.map((c) => c.requestId)
      expect(ids).toContain(requestAId)
      expect(ids).not.toContain(requestBId)

      const chat = reply.body.find((c) => c.requestId === requestAId)
      expect(chat.customerName).toBe(CLIENT2.name)
      expect(chat.craftsmanName).toBe(CRAFT2.name)
      expect(chat.messageCount).toBe(2)
      expect(chat.lastMessage.text).toBe('تمام، هاجي بكرة')
      expect(chat.email).toBeUndefined()
      expect(chat.phone).toBeUndefined()
      expect(chat.customerPhone).toBeUndefined()
      const raw = JSON.stringify(reply.body)
      expect(raw).not.toContain(CLIENT2.email)
      expect(raw).not.toContain(CLIENT2.phone)
      expect(raw).not.toContain(CRAFT2.phone)
    })

    test('أدمن بصلاحية chats يفتح محادثة عادية → 200 بالرسايل والأسماء', async () => {
      const reply = await request(app).get(`/api/admin/chats/${requestAId}`).set('Authorization', 'Bearer ' + tokenFor(adminId))
      expect(reply.status).toBe(200)
      expect(reply.body.request.requestId).toBe(requestAId)
      expect(reply.body.messages).toHaveLength(2)
      expect(reply.body.messages[0].senderName).toBe(CLIENT2.name)
      expect(reply.body.messages[1].senderName).toBe(CRAFT2.name)
      const raw = JSON.stringify(reply.body)
      expect(raw).not.toContain(CLIENT2.email)
      expect(raw).not.toContain(CLIENT2.phone)
    })

    test('أدمن بصلاحية chats يفتح محادثة السوبر أدمن → 403', async () => {
      const reply = await request(app).get(`/api/admin/chats/${requestBId}`).set('Authorization', 'Bearer ' + tokenFor(adminId))
      expect(reply.status).toBe(403)
    })

    test('السوبر أدمن → 200: شايف كل المحادثات', async () => {
      const reply = await request(app).get('/api/admin/chats').set('Authorization', 'Bearer ' + tokenFor(superId))
      expect(reply.status).toBe(200)
      const ids = reply.body.map((c) => c.requestId)
      expect(ids).toContain(requestAId)
      expect(ids).toContain(requestBId)

      const one = await request(app).get(`/api/admin/chats/${requestBId}`).set('Authorization', 'Bearer ' + tokenFor(superId))
      expect(one.status).toBe(200)
      expect(one.body.messages).toHaveLength(1)
    })

    test('محادثة مش موجودة → 404', async () => {
      const reply = await request(app).get('/api/admin/chats/no-such-request').set('Authorization', 'Bearer ' + tokenFor(superId))
      expect(reply.status).toBe(404)
    })
  })

  describe('التحقق من الجلسة (GET /api/me)', () => {
    test('GET /api/me لمستخدم موجود → 200 ببياناته من غير كلمة السر', async () => {
      const reply = await request(app).get('/api/me').set('Authorization', 'Bearer ' + tokenFor(client2Id))
      expect(reply.status).toBe(200)
      expect(reply.body.id).toBe(client2Id)
      expect(reply.body.passwordHash).toBeUndefined()
    })

    test('GET /api/me من غير هيدر → 401', async () => {
      const reply = await request(app).get('/api/me')
      expect(reply.status).toBe(401)
    })

    test('طلب بهيدر مستخدم مش موجود (اتحذف) → 401', async () => {
      const me = await request(app).get('/api/me').set('Authorization', 'Bearer ' + tokenFor('user-deleted'))
      expect(me.status).toBe(401)

      const admin = await request(app)
        .get('/api/admin/users')
        .set('Authorization', 'Bearer ' + tokenFor('user-deleted'))
      expect(admin.status).toBe(401)
    })
  })

  describe('حظر المستخدمين بدل حذفهم', () => {
    let bannedSupportTicketId

    test('حظر من غير سبب → 400، ومستخدم مش موجود → 404', async () => {
      const noReason = await request(app)
        .post(`/api/admin/users/${client2Id}/ban`)
        .set('Authorization', 'Bearer ' + tokenFor(adminId))
        .send({})
      expect(noReason.status).toBe(400)

      const emptyReason = await request(app)
        .post(`/api/admin/users/${client2Id}/ban`)
        .set('Authorization', 'Bearer ' + tokenFor(adminId))
        .send({ reason: '   ' })
      expect(emptyReason.status).toBe(400)

      const missing = await request(app)
        .post('/api/admin/users/no-such-user/ban')
        .set('Authorization', 'Bearer ' + tokenFor(adminId))
        .send({ reason: 'اختبار' })
      expect(missing.status).toBe(404)
    })

    test('حظر السوبر أدمن → 400', async () => {
      const reply = await request(app)
        .post(`/api/admin/users/${superId}/ban`)
        .set('Authorization', 'Bearer ' + tokenFor(adminId))
        .send({ reason: 'اختبار' })
      expect(reply.status).toBe(400)
    })

    test('أدمن عادي يحظر أدمن أو يفك حظره → 403', async () => {
      const ban = await request(app)
        .post(`/api/admin/users/${adminId}/ban`)
        .set('Authorization', 'Bearer ' + tokenFor(limitedId))
        .send({ reason: 'اختبار' })
      expect(ban.status).toBe(403)

      const unban = await request(app)
        .post(`/api/admin/users/${adminId}/unban`)
        .set('Authorization', 'Bearer ' + tokenFor(limitedId))
      expect(unban.status).toBe(403)
    })

    test('حظر مستخدم → دخوله شغال مع banned وbanReason، و/api/me يرجّع 200 مع banned', async () => {
      const ban = await request(app)
        .post(`/api/admin/users/${client2Id}/ban`)
        .set('Authorization', 'Bearer ' + tokenFor(adminId))
        .send({ reason: 'سلوك غير لائق' })
      expect(ban.status).toBe(200)
      expect(ban.body.banned).toBe(true)
      expect(ban.body.banReason).toBe('سلوك غير لائق')
      expect(ban.body.bannedAt).toBeTruthy()
      expect(ban.body.bannedBy).toBe(adminId)

      const login = await request(app)
        .post('/api/auth/login')
        .send({ identifier: CLIENT2.phone, password: CLIENT2.password })
      expect(login.status).toBe(200)
      expect(login.body.banned).toBe(true)
      expect(login.body.banReason).toBe('سلوك غير لائق')

      const me = await request(app).get('/api/me').set('Authorization', 'Bearer ' + tokenFor(client2Id))
      expect(me.status).toBe(200)
      expect(me.body.banned).toBe(true)
      expect(me.body.banReason).toBe('سلوك غير لائق')
    })

    test('فك الحظر → الدخول يرجع شغال', async () => {
      const unban = await request(app)
        .post(`/api/admin/users/${client2Id}/unban`)
        .set('Authorization', 'Bearer ' + tokenFor(adminId))
      expect(unban.status).toBe(200)
      expect(unban.body.banned).toBe(false)
      expect(unban.body.banReason).toBeNull()
      expect(unban.body.bannedAt).toBeNull()
      expect(unban.body.bannedBy).toBeNull()

      const login = await request(app)
        .post('/api/auth/login')
        .send({ identifier: CLIENT2.phone, password: CLIENT2.password })
      expect(login.status).toBe(200)

      const me = await request(app).get('/api/me').set('Authorization', 'Bearer ' + tokenFor(client2Id))
      expect(me.status).toBe(200)
    })

    test('السوبر أدمن يقدر يحظر أدمن ويفك حظره', async () => {
      const ban = await request(app)
        .post(`/api/admin/users/${adminId}/ban`)
        .set('Authorization', 'Bearer ' + tokenFor(superId))
        .send({ reason: 'مراجعة' })
      expect(ban.status).toBe(200)
      expect(ban.body.banned).toBe(true)

      const authed = await request(app).get('/api/me').set('Authorization', 'Bearer ' + tokenFor(adminId))
      expect(authed.status).toBe(200)
      expect(authed.body.banned).toBe(true)
      expect(authed.body.banReason).toBe('مراجعة')

      const unban = await request(app)
        .post(`/api/admin/users/${adminId}/unban`)
        .set('Authorization', 'Bearer ' + tokenFor(superId))
      expect(unban.status).toBe(200)
      expect(unban.body.banned).toBe(false)
    })

    test('المحظور يسجّل دخول بنجاح وbanned وbanReason في الرد', async () => {
      const ban = await request(app)
        .post(`/api/admin/users/${client2Id}/ban`)
        .set('Authorization', 'Bearer ' + tokenFor(adminId))
        .send({ reason: 'سلوك غير لائق' })
      expect(ban.status).toBe(200)
      expect(ban.body.banned).toBe(true)

      const login = await request(app)
        .post('/api/auth/login')
        .send({ identifier: CLIENT2.phone, password: CLIENT2.password })
      expect(login.status).toBe(200)
      expect(login.body.banned).toBe(true)
      expect(login.body.banReason).toBe('سلوك غير لائق')

      const me = await request(app).get('/api/me').set('Authorization', 'Bearer ' + tokenFor(client2Id))
      expect(me.status).toBe(200)
      expect(me.body.banned).toBe(true)
      expect(me.body.banReason).toBe('سلوك غير لائق')
    })

    test('المحظور يترد 403 مع banned على إنشاء طلب ودفع وتقييم وشات ومفضلة', async () => {
      const create = await request(app)
        .post('/api/requests')
        .set('Authorization', 'Bearer ' + tokenFor(client2Id))
        .send({
          trade: 'plumbing',
          description: 'حنفية بتسرب',
          area: 'المعادي',
          craftsmanId: craft2Id,
          customerId: client2Id,
          customerName: CLIENT2.name,
          customerPhone: CLIENT2.phone,
        })
      expect(create.status).toBe(403)
      expect(create.body.banned).toBe(true)
      expect(create.body.error).toContain('سلوك غير لائق')

      const pay = await request(app)
        .post(`/api/requests/${requestAId}/pay`)
        .set('Authorization', 'Bearer ' + tokenFor(client2Id))
        .send({ paymentMethod: 'cash' })
      expect(pay.status).toBe(403)
      expect(pay.body.banned).toBe(true)

      const message = await request(app)
        .post(`/api/requests/${requestAId}/messages`)
        .set('Authorization', 'Bearer ' + tokenFor(client2Id))
        .send({ senderId: client2Id, text: 'رسالة من حساب محظور' })
      expect(message.status).toBe(403)
      expect(message.body.banned).toBe(true)

      const favorite = await request(app)
        .post(`/api/users/${client2Id}/favorites`)
        .set('Authorization', 'Bearer ' + tokenFor(client2Id))
        .send({ craftsmanId: craft2Id })
      expect(favorite.status).toBe(403)
      expect(favorite.body.banned).toBe(true)

      const start = await request(app)
        .patch(`/api/requests/${requestAId}`)
          .set(await authForRequestCraftsman(requestAId))
        .send({ status: 'in_progress' })
      expect(start.status).toBe(200)
      const finish = await request(app)
        .patch(`/api/requests/${requestAId}`)
          .set(await authForRequestCraftsman(requestAId))
        .send({ status: 'done' })
      expect(finish.status).toBe(200)

      const review = await request(app)
        .post('/api/reviews')
        .set('Authorization', 'Bearer ' + tokenFor(client2Id))
        .send({ requestId: requestAId, craftsmanId: craft2Id, rating: 5, comment: 'ممتاز' })
      expect(review.status).toBe(403)
      expect(review.body.banned).toBe(true)
    })

    test('المحظور يقدر يبعت رسالة دعم ويطلب /api/me', async () => {
      const ticket = await request(app)
        .post('/api/support')
        .set('Authorization', 'Bearer ' + tokenFor(client2Id))
        .send({ name: CLIENT2.name, contact: CLIENT2.phone, message: 'عايز أتظلم من الحظر' })
      expect(ticket.status).toBe(201)
      expect(ticket.body.userId).toBe(client2Id)
      bannedSupportTicketId = ticket.body.id

      const me = await request(app).get('/api/me').set('Authorization', 'Bearer ' + tokenFor(client2Id))
      expect(me.status).toBe(200)
      expect(me.body.banned).toBe(true)
    })

    test('الأدمن يشوف رسائل الدعم مع senderBanned للمحظور', async () => {
      const reply = await request(app).get('/api/admin/support').set('Authorization', 'Bearer ' + tokenFor(adminId))
      expect(reply.status).toBe(200)
      const ticket = reply.body.find((t) => t.id === bannedSupportTicketId)
      expect(ticket).toBeTruthy()
      expect(ticket.userId).toBe(client2Id)
      expect(ticket.senderBanned).toBe(true)
    })

    test('الحرفي المحظور مخفي من الدليل ومرفوض من القبول', async () => {
      const before = await request(app).get('/api/craftsmen')
      expect(before.body.map((c) => c.id)).toContain(craft2Id)

      const ban = await request(app)
        .post(`/api/admin/users/${craft2UserId}/ban`)
        .set('Authorization', 'Bearer ' + tokenFor(superId))
        .send({ reason: 'مخالفة' })
      expect(ban.status).toBe(200)
      expect(ban.body.banned).toBe(true)

      const after = await request(app).get('/api/craftsmen')
      expect(after.body.map((c) => c.id)).not.toContain(craft2Id)

      const made = await request(app)
        .post('/api/requests')
          .set(authFor(superId))
        .send({
          trade: 'plumbing',
          description: 'مواسير مسدودة',
          area: 'المعادي',
          craftsmanId: craft2Id,
          customerId: superId,
          customerName: SUPER.name,
          customerPhone: SUPER.phone,
        })
      expect(made.status).toBe(201)

      const accept = await request(app)
        .patch(`/api/requests/${made.body.id}`)
        .set('Authorization', 'Bearer ' + tokenFor(craft2UserId))
        .send({ status: 'accepted', price: 150 })
      expect(accept.status).toBe(403)
      expect(accept.body.banned).toBe(true)

      const unban = await request(app)
        .post(`/api/admin/users/${craft2UserId}/unban`)
        .set('Authorization', 'Bearer ' + tokenFor(superId))
      expect(unban.status).toBe(200)
      expect(unban.body.banned).toBe(false)

      const restored = await request(app).get('/api/craftsmen')
      expect(restored.body.map((c) => c.id)).toContain(craft2Id)
    })

    test('فك الحظر بيرجّع الخدمات', async () => {
      const unban = await request(app)
        .post(`/api/admin/users/${client2Id}/unban`)
        .set('Authorization', 'Bearer ' + tokenFor(adminId))
      expect(unban.status).toBe(200)
      expect(unban.body.banned).toBe(false)
      expect(unban.body.banReason).toBeNull()

      const login = await request(app)
        .post('/api/auth/login')
        .send({ identifier: CLIENT2.phone, password: CLIENT2.password })
      expect(login.status).toBe(200)
      expect(login.body.banned).toBe(false)

      const create = await request(app)
        .post('/api/requests')
        .set('Authorization', 'Bearer ' + tokenFor(client2Id))
        .send({
          trade: 'plumbing',
          description: 'حنفية بتسرب',
          area: 'المعادي',
          craftsmanId: craft2Id,
          customerId: client2Id,
          customerName: CLIENT2.name,
          customerPhone: CLIENT2.phone,
        })
      expect(create.status).toBe(201)
    })
  })

  describe('تعديل بيانات المستخدم والحرفي من لوحة الأدمن', () => {
    test('أدمن بصلاحية users يقدر يغيّر الاسم', async () => {
      const reply = await request(app)
        .put(`/api/admin/users/${client2Id}`)
        .set('Authorization', 'Bearer ' + tokenFor(adminId))
        .send({ name: 'عميل باسم جديد' })
      expect(reply.status).toBe(200)
      expect(reply.body.id).toBe(client2Id)
      expect(reply.body.name).toBe('عميل باسم جديد')

      const me = await request(app).get('/api/me').set('Authorization', 'Bearer ' + tokenFor(client2Id))
      expect(me.body.name).toBe('عميل باسم جديد')
    })

    test('أدمن من غير صلاحية users ← 403', async () => {
      const registered = await registerUser(app, { name: 'أدمن تحقق بس', phone: '01022226666', email: 'verify-only2@sanayei.test', password: '123456', role: 'client' })
      expect(registered.status).toBe(201)
      const verifyOnlyId = registered.body.user.id

      const promoted = await request(app)
        .post(`/api/admin/users/${verifyOnlyId}/promote`)
        .set('Authorization', 'Bearer ' + tokenFor(superId))
        .send({ permissions: ['verify'] })
      expect(promoted.status).toBe(200)
      expect(promoted.body.role).toBe('admin')

      const reply = await request(app)
        .put(`/api/admin/users/${client2Id}`)
        .set('Authorization', 'Bearer ' + tokenFor(verifyOnlyId))
        .send({ name: 'اسم مش هيتغير' })
      expect(reply.status).toBe(403)
    })

    test('اسم فاضي أو مش موجود ← 400', async () => {
      const empty = await request(app)
        .put(`/api/admin/users/${client2Id}`)
        .set('Authorization', 'Bearer ' + tokenFor(adminId))
        .send({ name: '   ' })
      expect(empty.status).toBe(400)

      const missing = await request(app)
        .put(`/api/admin/users/${client2Id}`)
        .set('Authorization', 'Bearer ' + tokenFor(adminId))
        .send({})
      expect(missing.status).toBe(400)
    })

    test('مستخدم مش موجود ← 404', async () => {
      const reply = await request(app)
        .put('/api/admin/users/no-such-user')
        .set('Authorization', 'Bearer ' + tokenFor(adminId))
        .send({ name: 'اسم جديد' })
      expect(reply.status).toBe(404)
    })

    test('أدمن عادي ميقدرش يعدّل اسم السوبر أدمن ← 403', async () => {
      const reply = await request(app)
        .put(`/api/admin/users/${superId}`)
        .set('Authorization', 'Bearer ' + tokenFor(adminId))
        .send({ name: 'اسم مش هيتغير' })
      expect(reply.status).toBe(403)

      const me = await request(app).get('/api/me').set('Authorization', 'Bearer ' + tokenFor(superId))
      expect(me.body.name).toBe(SUPER.name)
    })

    test('اسم الحرفي يتحدث في سجل المستخدم وسجل الحرفي معًا', async () => {
      const reply = await request(app)
        .put(`/api/admin/users/${craft2UserId}`)
        .set('Authorization', 'Bearer ' + tokenFor(adminId))
        .send({ name: 'حرفي باسم جديد' })
      expect(reply.status).toBe(200)
      expect(reply.body.name).toBe('حرفي باسم جديد')

      const craftsman = await request(app).get(`/api/craftsmen/${craft2Id}`)
      expect(craftsman.status).toBe(200)
      expect(craftsman.body.name).toBe('حرفي باسم جديد')
    })

    test('تعديل بيانات المستخدم: إيميل وتليفون ومنطقة بيتحدثوا', async () => {
      const reply = await request(app)
        .put(`/api/admin/users/${client2Id}`)
        .set('Authorization', 'Bearer ' + tokenFor(adminId))
        .send({
          name: CLIENT2.name,
          email: 'client2-new@sanayei.test',
          phone: '01022229999',
          area: 'الزمالك',
        })
      expect(reply.status).toBe(200)
      expect(reply.body.email).toBe('client2-new@sanayei.test')
      expect(reply.body.phone).toBe('01022229999')
      expect(reply.body.area).toBe('الزمالك')
    })

    test('إيميل أو تليفون متسجل لحساب تاني ← 400', async () => {
      const emailTaken = await request(app)
        .put(`/api/admin/users/${client2Id}`)
        .set('Authorization', 'Bearer ' + tokenFor(adminId))
        .send({ name: CLIENT2.name, email: SUPER.email })
      expect(emailTaken.status).toBe(400)

      const phoneTaken = await request(app)
        .put(`/api/admin/users/${client2Id}`)
        .set('Authorization', 'Bearer ' + tokenFor(adminId))
        .send({ name: CLIENT2.name, phone: CRAFT2.phone })
      expect(phoneTaken.status).toBe(400)
    })

    test('تعديل بيانات الحرفي: مهنة ونبذة وخبرة ومنطقة بيتحدثوا وبيتزامنوا مع حسابه', async () => {
      const reply = await request(app)
        .put(`/api/admin/craftsmen/${craft2Id}`)
        .set('Authorization', 'Bearer ' + tokenFor(adminId))
        .send({
          name: 'حرفي معدل',
          email: 'craft2-new@sanayei.test',
          phone: '01022228888',
          area: 'حلوان',
          trade: 'electricity',
          bio: 'نبذة معدلة من الأدمن',
          experienceYears: 7,
        })
      expect(reply.status).toBe(200)
      expect(reply.body.name).toBe('حرفي معدل')
      expect(reply.body.area).toBe('حلوان')
      expect(reply.body.trade).toBe('electricity')
      expect(reply.body.bio).toBe('نبذة معدلة من الأدمن')
      expect(reply.body.experienceYears).toBe(7)
      expect(reply.body.phone).toBe('01022228888')

      const me = await request(app).get('/api/me').set('Authorization', 'Bearer ' + tokenFor(craft2UserId))
      expect(me.body.name).toBe('حرفي معدل')
      expect(me.body.phone).toBe('01022228888')
      expect(me.body.email).toBe('craft2-new@sanayei.test')
      expect(me.body.area).toBe('حلوان')
    })

    test('مهنة مش صحيحة أو خبرة بره المدى ← 400', async () => {
      const badTrade = await request(app)
        .put(`/api/admin/craftsmen/${craft2Id}`)
        .set('Authorization', 'Bearer ' + tokenFor(adminId))
        .send({ trade: 'not-a-trade' })
      expect(badTrade.status).toBe(400)

      const badYears = await request(app)
        .put(`/api/admin/craftsmen/${craft2Id}`)
        .set('Authorization', 'Bearer ' + tokenFor(adminId))
        .send({ experienceYears: 99 })
      expect(badYears.status).toBe(400)
    })

    test('تعديل إيميل الحرفي لإيميل متسجل ← 400', async () => {
      const reply = await request(app)
        .put(`/api/admin/craftsmen/${craft2Id}`)
        .set('Authorization', 'Bearer ' + tokenFor(adminId))
        .send({ email: SUPER.email })
      expect(reply.status).toBe(400)
    })

    test('حرفي مش موجود ← 404', async () => {
      const reply = await request(app)
        .put('/api/admin/craftsmen/no-such-craftsman')
        .set('Authorization', 'Bearer ' + tokenFor(adminId))
        .send({ name: 'اسم جديد' })
      expect(reply.status).toBe(404)
    })

    test('أدمن من غير صلاحية users ميقدرش يعدّل حرفي ← 403', async () => {
      const registered = await registerUser(app, { name: 'أدمن تحقق تاني', phone: '01022227777', email: 'verify-only3@sanayei.test', password: '123456', role: 'client' })
      expect(registered.status).toBe(201)
      const verifyOnlyId = registered.body.user.id

      const promoted = await request(app)
        .post(`/api/admin/users/${verifyOnlyId}/promote`)
        .set('Authorization', 'Bearer ' + tokenFor(superId))
        .send({ permissions: ['verify'] })
      expect(promoted.status).toBe(200)

      const reply = await request(app)
        .put(`/api/admin/craftsmen/${craft2Id}`)
        .set('Authorization', 'Bearer ' + tokenFor(verifyOnlyId))
        .send({ name: 'اسم مش هيتغير' })
      expect(reply.status).toBe(403)
    })
  })
})

describe('نظام التحقق على طريقة خمسات (بوابة + مستحقات + إعادة تحقق)', () => {
  const SUPER = { name: 'سوبر خمسات', phone: '01033331111', email: 'super3@sanayei.test', password: '123456' }
  const CUSTOMER = { name: 'عميل خمسات', phone: '01033332222', email: 'client3@sanayei.test', password: '123456' }
  const CRAFT = { name: 'حرفي خمسات', phone: '01033333333', email: 'craft3@sanayei.test', password: '123456' }

  let superId
  let customerId
  let craftsmanUserId
  let craftsmanId
  let request1Id
  let request2Id
  let uploadedDocs = []

  const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)
const makeFile = () => PNG_1X1

  async function uploadDocs(id, userId) {
    const req = request(app).post('/api/verification')
    if (userId) req.set('Authorization', 'Bearer ' + tokenFor(userId))
    const upload = await req
      .field('craftsmanId', id)
      .attach('idFront', makeFile('front'), 'front.jpg')
      .attach('idBack', makeFile('back'), 'back.jpg')
      .attach('selfie', makeFile('selfie'), 'selfie.jpg')
    expect(upload.status).toBe(200)
    uploadedDocs.push(upload.body.idFront, upload.body.idBack, upload.body.selfie)
    return upload.body
  }

  beforeAll(async () => {
    await request(app).delete('/api/data').set('Authorization', 'Bearer ' + tokenFor(wipeSuperId))

    const superRes = await registerUser(app, { ...SUPER, role: 'client' })
    expect(superRes.status).toBe(201)
    await promoteToSuperAdmin(superRes.body.user.id)
    superId = superRes.body.user.id

    const customerRes = await registerUser(app, { ...CUSTOMER, role: 'client' })
    customerId = customerRes.body.user.id

    const craftRes = await registerUser(app, { ...CRAFT, role: 'craftsman', trade: 'plumbing', area: 'المعادي', experienceYears: 4 })
    expect(craftRes.status).toBe(201)
    craftsmanUserId = craftRes.body.user.id
    craftsmanId = craftRes.body.user.craftsmanId

    const docs = await uploadDocs(craftsmanId, craftsmanUserId)
    expect(docs.verificationStatus).toBe('pending')
    expect(docs.verified).toBe(false)

    const req1 = await request(app)
      .post('/api/requests')
        .set(authFor(customerId))
      .send({
        trade: 'plumbing',
        description: 'حنفية بتسرب',
        area: 'المعادي',
        craftsmanId,
        customerId,
        customerName: CUSTOMER.name,
        customerPhone: CUSTOMER.phone,
      })
    expect(req1.status).toBe(201)
    request1Id = req1.body.id
  })

  afterAll(async () => {
    for (const docPath of uploadedDocs) {
      const file = join(SERVER_DIR, (docPath || '').replace(/^\//, ''))
      try {
        if (docPath && existsSync(file)) unlinkSync(file)
      } catch {
      }
    }
    const dirs = new Set(
      uploadedDocs.filter(Boolean).map((d) => dirname(join(SERVER_DIR, d.replace(/^\//, '')))),
    )
    for (const dir of dirs) {
      try {
        if (dir !== join(SERVER_DIR, 'uploads')) rmdirSync(dir)
      } catch {
      }
    }
  })

  test('الدليل العام مفيهوش غير الموثّق — الحرفي غير الموثّق مخفي تمامًا', async () => {
    const reply = await request(app).get('/api/craftsmen')
    expect(reply.status).toBe(200)
    expect(reply.body).toHaveLength(0)
    expect(reply.body.map((c) => c.id)).not.toContain(craftsmanId)

    const one = await request(app).get(`/api/craftsmen/${craftsmanId}`)
    expect(one.status).toBe(200)
    expect(one.body.verified).toBe(false)
  })

  test('حرفي مسجّل من غير ورق (none) يظهر في تاب التحقق، واللي رفع ورقه يظهر pending', async () => {
    const noneRes = await registerUser(app, { name: 'حرفي من غير ورق', phone: '01033334444', email: 'craftnone@sanayei.test', password: '123456', role: 'craftsman', trade: 'electrical', area: 'الزقازيق', experienceYears: 2 })
    expect(noneRes.status).toBe(201)
    const noneId = noneRes.body.user.craftsmanId

    const pendingRes = await registerUser(app, { name: 'حرفي رفع ورقه', phone: '01033335555', email: 'craftpend@sanayei.test', password: '123456', role: 'craftsman', trade: 'carpentry', area: 'الزقازيق', experienceYears: 3 })
    expect(pendingRes.status).toBe(201)
    const pendingId = pendingRes.body.user.craftsmanId
    const pendingUserId = pendingRes.body.user.id
    const docs = await uploadDocs(pendingId, pendingUserId)
    expect(docs.verificationStatus).toBe('pending')

    const list = await request(app).get('/api/admin/verifications').set('Authorization', 'Bearer ' + tokenFor(superId))
    expect(list.status).toBe(200)
    const byId = Object.fromEntries(list.body.map((c) => [c.id, c]))
    expect(byId[noneId]).toBeTruthy()
    expect(byId[noneId].verificationStatus).toBe('none')
    expect(byId[pendingId]).toBeTruthy()
    expect(byId[pendingId].verificationStatus).toBe('pending')
  })

  test('حرفي غير موثّق يقبل طلب → 403 بالرسالة العربية، والطلب يفضل new', async () => {
    const reply = await request(app)
      .patch(`/api/requests/${request1Id}`)
        .set(await authForRequestCraftsman(request1Id))
      .send({ status: 'accepted', price: 200 })
    expect(reply.status).toBe(403)
    expect(reply.body.error).toBe('لازم توثّق هويتك الأول عشان تقبل طلبات.')

    const list = await request(app).get(`/api/requests?craftsmanId=${craftsmanId}`).set('Authorization', 'Bearer ' + tokenFor(superId))
    expect(list.body.find((r) => r.id === request1Id).status).toBe('new')
  })

  test('موافقة الأدمن على التحقق → الحرفي يظهر في الدليل ويقدر يقبل', async () => {
    const approve = await request(app)
      .post(`/api/admin/verifications/${craftsmanId}/approve`)
      .set('Authorization', 'Bearer ' + tokenFor(superId))
    expect(approve.status).toBe(200)
    expect(approve.body.verified).toBe(true)
    expect(approve.body.verificationStatus).toBe('approved')

    const list = await request(app).get('/api/craftsmen')
    expect(list.body.map((c) => c.id)).toContain(craftsmanId)

    const accept = await request(app)
      .patch(`/api/requests/${request1Id}`)
        .set(await authForRequestCraftsman(request1Id))
      .send({ status: 'accepted', price: 200 })
    expect(accept.status).toBe(200)
    expect(accept.body.status).toBe('accepted')

    const pay = await request(app)
      .post(`/api/requests/${request1Id}/pay`)
        .set(await authForRequestCustomer(request1Id))
      .send({ paymentMethod: 'cash' })
    expect(pay.status).toBe(200)
    expect(pay.body.paymentStatus).toBe('paid')
    expect(pay.body.commission).toBe(20)
    expect(pay.body.payout).toBe(180)

    const start = await request(app)
      .patch(`/api/requests/${request1Id}`)
        .set(await authForRequestCraftsman(request1Id))
      .send({ status: 'in_progress' })
    expect(start.status).toBe(200)
  })

  test('طلب إعادة تحقق → الحرفي مخفي من الدليل ومرفوض من القبول', async () => {
    const forbidden = await request(app)
      .post(`/api/admin/craftsmen/${craftsmanId}/request-reverification`)
      .set('Authorization', 'Bearer ' + tokenFor(customerId))
    expect(forbidden.status).toBe(403)

    const reply = await request(app)
      .post(`/api/admin/craftsmen/${craftsmanId}/request-reverification`)
      .set('Authorization', 'Bearer ' + tokenFor(superId))
    expect(reply.status).toBe(200)
    expect(reply.body.verificationStatus).toBe('reverification_required')
    expect(reply.body.verified).toBe(false)

    const notifs = await request(app).get(`/api/notifications?userId=${craftsmanUserId}`)
      .set(authFor(craftsmanUserId))
    expect(notifs.body.map((n) => n.type)).toContain('reverification_required')

    const list = await request(app).get('/api/craftsmen')
    expect(list.body.map((c) => c.id)).not.toContain(craftsmanId)

    const req2 = await request(app)
      .post('/api/requests')
        .set(authFor(customerId))
      .send({
        trade: 'plumbing',
        description: 'مواسير مسدودة',
        area: 'المعادي',
        craftsmanId,
        customerId,
        customerName: CUSTOMER.name,
        customerPhone: CUSTOMER.phone,
      })
    expect(req2.status).toBe(201)
    request2Id = req2.body.id

    const accept = await request(app)
      .patch(`/api/requests/${request2Id}`)
        .set(await authForRequestCraftsman(request2Id))
      .send({ status: 'accepted', price: 150 })
    expect(accept.status).toBe(403)
    expect(accept.body.error).toBe('لازم توثّق هويتك الأول عشان تقبل طلبات.')

    const again = await request(app)
      .post(`/api/admin/craftsmen/${craftsmanId}/request-reverification`)
      .set('Authorization', 'Bearer ' + tokenFor(superId))
    expect(again.status).toBe(400)
  })

  test('إنهاء شغلانة وحرفيها مش موثّق → المستحق محجوز (paid مش released)', async () => {
    const reply = await request(app)
      .patch(`/api/requests/${request1Id}`)
        .set(await authForRequestCraftsman(request1Id))
      .send({ status: 'done' })
    expect(reply.status).toBe(200)
    expect(reply.body.status).toBe('done')
    expect(reply.body.paymentStatus).toBe('paid')
    expect(reply.body.payout).toBe(180)
    expect(reply.body.completedAt).toBeTruthy()
    expect(reply.body.warrantyUntil).toBeTruthy()

    const notifs = await request(app).get(`/api/notifications?userId=${craftsmanUserId}`)
      .set(authFor(craftsmanUserId))
    const held = notifs.body.find((n) => n.type === 'payout_held')
    expect(held).toBeTruthy()
    expect(held.requestId).toBe(request1Id)
  })

  test('إعادة رفع + موافقة → موثّق تاني والمستحق المحجوز يتحرر', async () => {
    const docs = await uploadDocs(craftsmanId, craftsmanUserId)
    expect(docs.verificationStatus).toBe('pending')
    expect(docs.verified).toBe(false)

    const approve = await request(app)
      .post(`/api/admin/verifications/${craftsmanId}/approve`)
      .set('Authorization', 'Bearer ' + tokenFor(superId))
    expect(approve.status).toBe(200)
    expect(approve.body.verified).toBe(true)
    expect(approve.body.verificationStatus).toBe('approved')

    const list = await request(app).get(`/api/requests?craftsmanId=${craftsmanId}`).set('Authorization', 'Bearer ' + tokenFor(superId))
    const req1 = list.body.find((r) => r.id === request1Id)
    expect(req1.status).toBe('done')
    expect(req1.paymentStatus).toBe('released')
    expect(req1.payout).toBe(180)

    const directory = await request(app).get('/api/craftsmen')
    expect(directory.body.map((c) => c.id)).toContain(craftsmanId)

    const accept = await request(app)
      .patch(`/api/requests/${request2Id}`)
        .set(await authForRequestCraftsman(request2Id))
      .send({ status: 'accepted', price: 150 })
    expect(accept.status).toBe(200)
    expect(accept.body.status).toBe('accepted')
  })

  test('المستحقات اللي اتحررت مبتتسحبش — إعادة تحقق تانية متلغيش التحرير', async () => {
    const reply = await request(app)
      .post(`/api/admin/craftsmen/${craftsmanId}/request-reverification`)
      .set('Authorization', 'Bearer ' + tokenFor(superId))
    expect(reply.status).toBe(200)
    expect(reply.body.verified).toBe(false)

    const list = await request(app).get(`/api/requests?craftsmanId=${craftsmanId}`).set('Authorization', 'Bearer ' + tokenFor(superId))
    const req1 = list.body.find((r) => r.id === request1Id)
    expect(req1.paymentStatus).toBe('released')
  })

  test('إلغاء طلب إعادة التحقق → الأدمن يوثّق الحرفي تاني من غير رفع ورق جديد', async () => {
    const approve = await request(app)
      .post(`/api/admin/verifications/${craftsmanId}/approve`)
      .set('Authorization', 'Bearer ' + tokenFor(superId))
    expect(approve.status).toBe(200)
    expect(approve.body.verified).toBe(true)
    expect(approve.body.verificationStatus).toBe('approved')

    const directory = await request(app).get('/api/craftsmen')
    expect(directory.body.map((c) => c.id)).toContain(craftsmanId)
  })
})

describe('تشفير كلمات السر بـ bcrypt والترقية الشفافة', () => {
  const BCRYPT_USER = { name: 'عميل bcrypt', phone: '01099994444', email: 'bcrypt-client@sanayei.test', password: '123456' }
  const LEGACY_1 = { id: 'legacy-user-1', email: 'legacy-1@sanayei.test', phone: '01099995555', password: '123456' }
  const LEGACY_2 = { id: 'legacy-user-2', email: 'legacy-2@sanayei.test', phone: '01099993333', password: '123456' }

  const oldHash = (password) => createHash('sha256').update(password).digest('hex')

  async function addLegacyUser({ id, email, phone, password }) {
    const db = await dbApi.loadDB()
    db.users.unshift({
      id,
      name: 'مستخدم قديم',
      phone,
      email,
      passwordHash: oldHash(password),
      role: 'client',
      craftsmanId: null,
      emailVerified: true,
      permissions: [],
      favorites: [],
      banned: false,
      banReason: null,
      bannedAt: null,
      bannedBy: null,
      createdAt: new Date().toISOString(),
    })
    await dbApi.saveDB(db)
  }

  async function savedHash(email) {
    const db = await dbApi.loadDB()
    return db.users.find((u) => u.email === email)?.passwordHash
  }

  test('تسجيل مستخدم جديد → الهاش المحفوظ بصيغة bcrypt ($2b$)', async () => {
    const reply = await registerUser(app, { ...BCRYPT_USER, role: 'client' })
    expect(reply.status).toBe(201)

    const hash = await savedHash(BCRYPT_USER.email)
    expect(hash).toMatch(/^\$2b\$10\$/)
    expect(hash).toHaveLength(60)
    expect(hash).not.toBe(oldHash(BCRYPT_USER.password))
  })

  test('مستخدم بهاش SHA-256 قديم يدخل بنجاح، وبعد الدخول الهاش يبقى bcrypt', async () => {
    await addLegacyUser(LEGACY_1)
    expect(await savedHash(LEGACY_1.email)).toBe(oldHash(LEGACY_1.password))

    const reply = await request(app)
      .post('/api/auth/login')
      .send({ identifier: LEGACY_1.email, password: LEGACY_1.password })
    expect(reply.status).toBe(200)
    expect(reply.body.id).toBe(LEGACY_1.id)

    const hash = await savedHash(LEGACY_1.email)
    expect(hash).toMatch(/^\$2b\$10\$/)
    expect(hash).toHaveLength(60)

    const again = await request(app)
      .post('/api/auth/login')
      .send({ identifier: LEGACY_1.email, password: LEGACY_1.password })
    expect(again.status).toBe(200)
  })

  test('دخول بكلمة سر غلط يترفض بـ 401 لحساب bcrypt', async () => {
    const reply = await request(app)
      .post('/api/auth/login')
      .send({ identifier: BCRYPT_USER.email, password: 'غلط-تمامًا' })
    expect(reply.status).toBe(401)
  })

  test('دخول بكلمة سر غلط يترفض بـ 401 لحساب SHA-256 قديم، والهاش يفضل قديم', async () => {
    await addLegacyUser(LEGACY_2)
    const before = await savedHash(LEGACY_2.email)
    expect(before).toBe(oldHash(LEGACY_2.password))

    const reply = await request(app)
      .post('/api/auth/login')
      .send({ identifier: LEGACY_2.email, password: 'غلط-تمامًا' })
    expect(reply.status).toBe(401)

    expect(await savedHash(LEGACY_2.email)).toBe(before)
  })
})
