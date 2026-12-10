import { randomInt, timingSafeEqual } from 'node:crypto'
import type { OtpPurpose } from './types.js'

const CODE_VALID_FOR_MS = 10 * 60 * 1000
const MAX_ATTEMPTS_PER_CODE = 5

interface StoredCode {
  code: string
  expiresAt: number
  attempts: number
}

const pendingCodes = new Map<string, StoredCode>()

function keyFor(email: string, purpose: OtpPurpose): string {
  return email.trim().toLowerCase() + ':' + purpose
}

// الكود بيتولد بمولّد عشوائي آمن (crypto) مش Math.random.
export function createOtp(email: string, purpose: OtpPurpose): string {
  const code = String(randomInt(100000, 1000000))
  pendingCodes.set(keyFor(email, purpose), {
    code,
    expiresAt: Date.now() + CODE_VALID_FOR_MS,
    attempts: 0,
  })
  return code
}

// بعد 5 محاولات غلط الكود بيتبطّل، فلازم كود جديد — كده تخمين 6 أرقام مستحيل عمليًا.
export function verifyOtp(email: string, code: string | number, purpose: OtpPurpose): boolean {
  const key = keyFor(email, purpose)
  const record = pendingCodes.get(key)
  if (!record) return false
  if (Date.now() > record.expiresAt) {
    pendingCodes.delete(key)
    return false
  }
  if (record.attempts >= MAX_ATTEMPTS_PER_CODE) {
    pendingCodes.delete(key)
    return false
  }
  const given = String(code).trim()
  const same =
    given.length === record.code.length &&
    timingSafeEqual(Buffer.from(given, 'utf8'), Buffer.from(record.code, 'utf8'))
  if (!same) {
    record.attempts += 1
    if (record.attempts >= MAX_ATTEMPTS_PER_CODE) pendingCodes.delete(key)
    return false
  }
  pendingCodes.delete(key)
  return true
}

export function clearOtp(email: string, purpose: OtpPurpose): void {
  pendingCodes.delete(keyFor(email, purpose))
}
