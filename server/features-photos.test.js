import { describe, test, expect, beforeAll, afterAll } from 'vitest'
import request from 'supertest'
import { MongoMemoryServer } from 'mongodb-memory-server'
import { registerUser, tokenFor, promoteToSuperAdmin, authFor, authForRequestCustomer, authForRequestCraftsman } from './testAuth.ts'
import { existsSync, readdirSync, rmdirSync, rmSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const SERVER_DIR = dirname(fileURLToPath(import.meta.url))

const CLIENT = { name: 'عميل صور', phone: '01099992222', email: 'test-photos@sanayei.test', password: '123456' }
const OTHER = { name: 'عميل غريب صور', phone: '01099991111', email: 'test-photos-other@sanayei.test', password: '123456' }
const CRAFTSMAN_ID = 'seed-2'
const CRAFTSMAN_USER_ID = 'seed-user-3'
const MISSING_REQUEST_ID = 'req-does-not-exist'

const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)

let app
let mongo
let dbApi
let clientId
let otherId
let requestIds = []

async function makeRequest(description) {
  const made = await request(app)
    .post('/api/requests')
      .set(authFor(clientId))
    .send({
      trade: 'plumbing',
      description,
      area: 'المعادي',
      craftsmanId: CRAFTSMAN_ID,
      customerId: clientId,
      customerName: CLIENT.name,
      customerPhone: CLIENT.phone,
    })
  expect(made.status).toBe(201)
  expect(made.body.photos).toEqual([])
  expect(made.body.completionPhotos).toEqual([])
  requestIds.push(made.body.id)
  return made.body.id
}

async function driveToInProgress(requestId) {
  const accepted = await request(app)
    .patch(`/api/requests/${requestId}`)
      .set(await authForRequestCraftsman(requestId))
    .send({ status: 'accepted', price: 300 })
  expect(accepted.status).toBe(200)
  const paid = await request(app)
    .post(`/api/requests/${requestId}/pay`)
      .set(await authForRequestCustomer(requestId))
    .send({ paymentMethod: 'cash' })
  expect(paid.status).toBe(200)
  const started = await request(app)
    .patch(`/api/requests/${requestId}`)
      .set(await authForRequestCraftsman(requestId))
    .send({ status: 'in_progress' })
  expect(started.status).toBe(200)
}

function uploadPhotosCall(path, userId, count) {
  const call = request(app).post(path)
  if (userId) call.set('Authorization', 'Bearer ' + tokenFor(userId))
  for (let i = 0; i < count; i++) {
    call.attach('photos', PNG_1X1, `photo${i + 1}.png`)
  }
  return call
}

async function fetchRequest(requestId) {
  const list = await request(app).get(`/api/requests?customerId=${clientId}`)
    .set(authFor(clientId))
  expect(list.status).toBe(200)
  return list.body.find((r) => r.id === requestId)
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

  const other = await registerUser(app, { ...OTHER, role: 'client' })
  expect(other.status).toBe(201)
  otherId = other.body.user.id
}, 180000)

afterAll(async () => {
  for (const id of requestIds) {
    const dir = join(SERVER_DIR, 'uploads', 'requests', id)
    if (existsSync(dir)) rmSync(dir, { recursive: true, force: true })
  }
  const requestsDir = join(SERVER_DIR, 'uploads', 'requests')
  if (existsSync(requestsDir) && readdirSync(requestsDir).length === 0) {
    rmdirSync(requestsDir)
  }
  if (dbApi) await dbApi.disconnectDB()
  if (mongo) await mongo.stop()
})

describe('صور الطلبات وصور انتهاء الشغل (Feature 3)', () => {
  test('العميل بيرفع صور المشكلة لطلبه الجديد وبتتحفظ روابطها', async () => {
    const requestId = await makeRequest('حنفية بتسرب من عند القاعدة')
    const reply = await uploadPhotosCall(`/api/requests/${requestId}/photos`, clientId, 2)
    expect(reply.status).toBe(200)
    expect(reply.body.photos).toHaveLength(2)
    for (const url of reply.body.photos) {
      expect(url.startsWith(`/uploads/requests/${requestId}/`)).toBe(true)
      expect(url.endsWith('.png')).toBe(true)
    }
    const stored = await fetchRequest(requestId)
    expect(stored.photos).toHaveLength(2)
  })

  test('ملف مش صورة يترفض بـ 400', async () => {
    const requestId = await makeRequest('مواسير مسدودة في الحمام')
    const reply = await request(app)
      .post(`/api/requests/${requestId}/photos`)
      .set('Authorization', 'Bearer ' + tokenFor(clientId))
      .attach('photos', Buffer.from('not an image'), 'note.txt')
    expect(reply.status).toBe(400)
    const stored = await fetchRequest(requestId)
    expect(stored.photos).toHaveLength(0)
  })

  test('حد غير صاحب الطلب يرفع صور المشكلة يترفض بـ 403', async () => {
    const requestId = await makeRequest('سخان مش بيسخن')
    const reply = await uploadPhotosCall(`/api/requests/${requestId}/photos`, otherId, 1)
    expect(reply.status).toBe(403)
    const stored = await fetchRequest(requestId)
    expect(stored.photos).toHaveLength(0)
  })

  test('رفع صور المشكلة لطلب مش جديد يترفض بـ 400', async () => {
    const requestId = await makeRequest('دش مكسور محتاج تغيير')
    await driveToInProgress(requestId)
    const reply = await uploadPhotosCall(`/api/requests/${requestId}/photos`, clientId, 1)
    expect(reply.status).toBe(400)
    const stored = await fetchRequest(requestId)
    expect(stored.photos).toHaveLength(0)
  })

  test('تجاوز الحد الأقصى 5 صور للطلب يترفض بـ 400 والصور القديمة بتفضل', async () => {
    const requestId = await makeRequest('تسريب تحت الحوض')
    const first = await uploadPhotosCall(`/api/requests/${requestId}/photos`, clientId, 3)
    expect(first.status).toBe(200)
    expect(first.body.photos).toHaveLength(3)
    const second = await uploadPhotosCall(`/api/requests/${requestId}/photos`, clientId, 3)
    expect(second.status).toBe(400)
    const stored = await fetchRequest(requestId)
    expect(stored.photos).toHaveLength(3)
  })

  test('رفع 6 صور في مرة واحدة يترفض بـ 400', async () => {
    const requestId = await makeRequest('خلاط المطبخ بيقطّر')
    const reply = await uploadPhotosCall(`/api/requests/${requestId}/photos`, clientId, 6)
    expect(reply.status).toBe(400)
  })

  test('الحرفي بيرفع صور انتهاء الشغل لطلبه الجاري وبتتحفظ', async () => {
    const requestId = await makeRequest('تركيب حنفية جديدة')
    await driveToInProgress(requestId)
    const reply = await uploadPhotosCall(
      `/api/requests/${requestId}/completion-photos`,
      CRAFTSMAN_USER_ID,
      2,
    )
    expect(reply.status).toBe(200)
    expect(reply.body.completionPhotos).toHaveLength(2)
    for (const url of reply.body.completionPhotos) {
      expect(url.startsWith(`/uploads/requests/${requestId}/`)).toBe(true)
    }
    const stored = await fetchRequest(requestId)
    expect(stored.completionPhotos).toHaveLength(2)
  })

  test('العميل يرفع صور انتهاء شغل يترفض بـ 403', async () => {
    const requestId = await makeRequest('تغيير محبس رئيسي')
    await driveToInProgress(requestId)
    const reply = await uploadPhotosCall(
      `/api/requests/${requestId}/completion-photos`,
      clientId,
      1,
    )
    expect(reply.status).toBe(403)
    const stored = await fetchRequest(requestId)
    expect(stored.completionPhotos).toHaveLength(0)
  })

  test('رفع صور انتهاء شغل لطلب جديد يترفض بـ 400', async () => {
    const requestId = await makeRequest('صيانة سخان كهربا')
    const reply = await uploadPhotosCall(
      `/api/requests/${requestId}/completion-photos`,
      CRAFTSMAN_USER_ID,
      1,
    )
    expect(reply.status).toBe(400)
    const stored = await fetchRequest(requestId)
    expect(stored.completionPhotos).toHaveLength(0)
  })

  test('رفع صور لطلب مش موجود يرجّع 404 والملفات المرفوعة بتتمسح', async () => {
    requestIds.push(MISSING_REQUEST_ID)
    const reply = await uploadPhotosCall(
      `/api/requests/${MISSING_REQUEST_ID}/photos`,
      clientId,
      1,
    )
    expect(reply.status).toBe(404)
    const dir = join(SERVER_DIR, 'uploads', 'requests', MISSING_REQUEST_ID)
    if (existsSync(dir)) {
      expect(readdirSync(dir)).toHaveLength(0)
    }
  })
})
