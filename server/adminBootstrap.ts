import { loadDB, newId, saveDB } from './db.js'
import type { AdminPermission } from './types.js'
import { hashPassword } from './password.js'

// ---------------------------------------------------------------------------
// إنشاء حساب السوبر أدمن من إعدادات السيرفر (env) — مش من شاشة التسجيل.
// بيتشغل تلقائيًا مع تشغيل السيرفر لو ADMIN_EMAIL و ADMIN_PASSWORD متظبطين
// ومفيش سوبر أدمن موجود، وبرضه من السكربت: npm run create-admin
// ---------------------------------------------------------------------------

const ALL_PERMISSIONS: AdminPermission[] = ['verify', 'users', 'requests', 'chats']
const MIN_PASSWORD_LENGTH = 8

export interface BootstrapResult {
  created: boolean
  promoted: boolean
  userId: string | null
  email: string | null
  reason?: string
}

function normalizeEmail(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLowerCase() : ''
}

export async function ensureBootstrapAdmin(options: { force?: boolean } = {}): Promise<BootstrapResult> {
  const email = normalizeEmail(process.env.ADMIN_EMAIL)
  const password = process.env.ADMIN_PASSWORD || ''
  const name = (process.env.ADMIN_NAME || '').trim() || 'مدير الموقع'
  const phone = (process.env.ADMIN_PHONE || '').trim()

  if (!email || !password) {
    return { created: false, promoted: false, userId: null, email: null, reason: 'ADMIN_EMAIL/ADMIN_PASSWORD مش متظبطين.' }
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new Error('ADMIN_PASSWORD لازم يكون ' + MIN_PASSWORD_LENGTH + ' حروف على الأقل.')
  }

  const db = await loadDB()
  const existingRoot = db.users.find((user) => user.role === 'super_admin')
  const sameEmail = db.users.find((user) => user.email === email)

  if (existingRoot && !options.force) {
    if (sameEmail && sameEmail.id === existingRoot.id) {
      return { created: false, promoted: false, userId: existingRoot.id, email }
    }
    return {
      created: false,
      promoted: false,
      userId: existingRoot.id,
      email: existingRoot.email,
      reason: 'فيه سوبر أدمن موجود بالفعل.',
    }
  }

  if (sameEmail) {
    sameEmail.role = 'super_admin'
    sameEmail.passwordHash = hashPassword(password)
    sameEmail.permissions = [...ALL_PERMISSIONS]
    sameEmail.banned = false
    sameEmail.banReason = null
    sameEmail.bannedAt = null
    sameEmail.bannedBy = null
    if (phone) sameEmail.phone = phone
    await saveDB(db)
    return { created: false, promoted: true, userId: sameEmail.id, email }
  }

  const user = {
    id: newId('user'),
    name,
    email,
    phone,
    passwordHash: hashPassword(password),
    role: 'super_admin' as const,
    craftsmanId: null,
    emailVerified: true,
    permissions: [...ALL_PERMISSIONS] as AdminPermission[],
    favorites: [] as string[],
    banned: false,
    banReason: null,
    bannedAt: null,
    bannedBy: null,
    area: null,
    createdAt: new Date().toISOString(),
  }
  db.users.unshift(user)
  await saveDB(db)
  return { created: true, promoted: false, userId: user.id, email }
}
