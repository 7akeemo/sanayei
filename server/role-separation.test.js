import { describe, test, expect, beforeAll, afterAll } from 'vitest'
import request from 'supertest'
import { MongoMemoryServer } from 'mongodb-memory-server'
import { registerUser, authFor } from './testAuth.ts'

const CLIENT = { name: 'عميل الفصل', phone: '01088880001', email: 'client-roles@sanayei.test', password: '123456' }
const CRAFTSMAN = {
  name: 'حرفي الفصل', phone: '01088880002', email: 'craftsman-roles@sanayei.test', password: '123456',
  trade: 'plumbing', area: 'المعادي',
}
const BODY = { trade: 'plumbing', area: 'المعادي', description: 'تسريب في الحوض' }

let app, mongo, dbApi, clientId, craftsmanUserId

beforeAll(async () => {
  mongo = await MongoMemoryServer.create()
  process.env.MONGO_URI = mongo.getUri()
  process.env.EMAIL_USER = ''
  process.env.EMAIL_PASS = ''
  ;({ default: app } = await import('./server.js'))
  dbApi = await import('./db.ts')
  await dbApi.connectDB(process.env.MONGO_URI)
  await dbApi.seedIfEmpty()
  const c = await registerUser(app, { ...CLIENT, role: 'client' })
  expect(c.status).toBe(201)
  clientId = c.body.user.id
  const w = await registerUser(app, { ...CRAFTSMAN, role: 'craftsman' })
  expect(w.status).toBe(201)
  craftsmanUserId = w.body.user.id
}, 180000)

afterAll(async () => {
  if (dbApi) await dbApi.disconnectDB()
  if (mongo) await mongo.stop()
})

describe('فصل الأدوار في السيرفر', () => {
  test('العميل يعمل طلب عادي', async () => {
    const res = await request(app).post('/api/requests').set(authFor(clientId)).send(BODY)
    expect(res.status).toBe(201)
  })

  test('حساب الحرفي مينفعش يعمل طلب (403)', async () => {
    const res = await request(app).post('/api/requests').set(authFor(craftsmanUserId)).send(BODY)
    expect(res.status).toBe(403)
  })

  test('الزائر من غير توكن مرفوض (401)', async () => {
    const res = await request(app).post('/api/requests').send(BODY)
    expect(res.status).toBe(401)
  })
})
