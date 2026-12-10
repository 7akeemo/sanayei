import { createHash } from 'node:crypto'
import bcrypt from 'bcryptjs'

const SALT_ROUNDS = 10

const BCRYPT_RE = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/

const SHA256_RE = /^[0-9a-f]{64}$/

export function hashPassword(password: string): string {
  return bcrypt.hashSync(password, SALT_ROUNDS)
}

function looksBcrypt(hash: string): boolean {
  return BCRYPT_RE.test(hash)
}

export function isLegacyHash(hash: string): boolean {
  return SHA256_RE.test(hash)
}

export function verifyPassword(password: string, hash: string): boolean {
  if (!hash) return false
  if (looksBcrypt(hash)) {
    let matches = false
    try {
      matches = bcrypt.compareSync(password, hash)
    } catch {
      matches = false
    }
    return matches
  }
  if (isLegacyHash(hash)) {
    const digest = createHash('sha256').update(password).digest('hex')
    return digest === hash
  }
  return false
}
