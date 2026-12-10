// أدوات مساعدة للاختبارات: توقيع توكن جلسة لمستخدم معيّن، وترقية مستخدم لسوبر أدمن.
// الاختبارات بتمشي على نفس مسار المصادقة الحقيقي (Bearer token) بدل هيدر x-user-id القديم.
import request from 'supertest'
import { signSession } from './auth.js'
import { loadDB, saveDB } from './db.js'
import type { AdminPermission } from './types.js'

const ALL_PERMISSIONS: AdminPermission[] = ['verify', 'users', 'requests', 'chats']

export function tokenFor(userId: string): string {
  return signSession(userId)
}

export function authFor(userId: string): { Authorization: string } {
  return { Authorization: 'Bearer ' + tokenFor(userId) }
}

export async function authForRequestCustomer(requestId: string): Promise<{ Authorization: string }> {
  const db = await loadDB()
  const request = db.requests.find((r) => r.id === requestId)
  if (!request) throw new Error('مفيش طلب بالمعرّف ' + requestId)
  const customerId = request.customerId || (db.users.find((u) => u.phone === request.customerPhone) || {}).id
  if (!customerId) throw new Error('مفيش عميل على الطلب ' + requestId)
  return authFor(customerId)
}

export async function authForRequestCraftsman(requestId: string): Promise<{ Authorization: string }> {
  const db = await loadDB()
  const request = db.requests.find((r) => r.id === requestId)
  if (!request || !request.craftsmanId) throw new Error('مفيش حرفي على الطلب ' + requestId)
  const user = db.users.find((u) => u.craftsmanId === request.craftsmanId)
  if (!user) throw new Error('مفيش حساب للحرفي ' + request.craftsmanId)
  return authFor(user.id)
}

export async function promoteToSuperAdmin(userId: string): Promise<void> {
  const db = await loadDB()
  const user = db.users.find((u) => u.id === userId)
  if (!user) throw new Error('promoteToSuperAdmin: مفيش مستخدم بالمعرّف ' + userId)
  user.role = 'super_admin'
  user.permissions = [...ALL_PERMISSIONS]
  await saveDB(db)
}

// كل مستخدم حقيقي بيكمّل تأكيد الإيميل قبل ما يستخدم مزايا الموقع، فالاختبارات
// بتعمل نفس الخطوة: تسجيل، وبعدين تأكيد الكود اللي السيرفر بيرجّعه في وضع
// التطوير (demoCode). الرد بيرجع زي ما هو عشان الاختبارات تفحص حالة التسجيل.
export async function registerUser(app: unknown, payload: Record<string, unknown>) {
  const reply = await request(app as never).post('/api/auth/register').send(payload)
  if (reply.status !== 201 || !reply.body || !reply.body.user) return reply
  if (reply.body.user.emailVerified === true) return reply
  let code = reply.body.demoCode
  if (!code) {
    const asked = await request(app as never)
      .post('/api/auth/request-otp')
      .send({ email: payload.email, purpose: 'verify' })
    code = asked.body ? asked.body.demoCode : null
  }
  if (code) {
    await request(app as never)
      .post('/api/auth/verify-otp')
      .send({ email: payload.email, code, purpose: 'verify' })
  }
  return reply
}
