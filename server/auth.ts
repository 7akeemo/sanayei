import { createHmac, timingSafeEqual } from 'node:crypto'

// ---------------------------------------------------------------------------
// جلسات الدخول: توكن JWT موقّع بـ HMAC-SHA256 (HS256).
// السيرفر هو الوحيد اللي معاه السر، فأي توكن مش موقّع منه بيترفض.
// التوكن بيتحط كمان في كوكي HttpOnly عشان المتصفح يبعته لوحده.
// ---------------------------------------------------------------------------

const TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60
const MIN_SECRET_LENGTH = 16
const DEV_FALLBACK_SECRET = 'sanayei-dev-only-secret-change-me-before-production'

export const SESSION_COOKIE = 'sanayei_session'

export interface SessionClaims {
  sub: string
  iat: number
  exp: number
}

export function authSecret(): string {
  const fromEnv = (process.env.AUTH_SECRET || '').trim()
  if (fromEnv.length >= MIN_SECRET_LENGTH) return fromEnv
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'AUTH_SECRET مش متظبط. لازم تحط سر عشوائي 32 حرف على الأقل في .env قبل التشغيل في الإنتاج.',
    )
  }
  return DEV_FALLBACK_SECRET
}

function toBase64Url(value: Buffer): string {
  return value.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(value: string): Buffer {
  return Buffer.from(value.replace(/-/g, '+').replace(/_/g, '/'), 'base64')
}

function signatureFor(body: string): Buffer {
  return createHmac('sha256', authSecret()).update(body).digest()
}

export function signSession(userId: string, ttlSeconds: number = TOKEN_TTL_SECONDS): string {
  if (!userId) throw new Error('signSession: مفيش معرّف مستخدم.')
  const header = toBase64Url(Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' }), 'utf8'))
  const now = Math.floor(Date.now() / 1000)
  const payload = toBase64Url(
    Buffer.from(JSON.stringify({ sub: userId, iat: now, exp: now + ttlSeconds }), 'utf8'),
  )
  const body = header + '.' + payload
  return body + '.' + toBase64Url(signatureFor(body))
}

export function verifySession(token: string | null | undefined): SessionClaims | null {
  if (!token || typeof token !== 'string') return null
  const parts = token.split('.')
  if (parts.length !== 3) return null
  const [headerPart, payloadPart, signaturePart] = parts
  if (!headerPart || !payloadPart || !signaturePart) return null

  let header: { alg?: string } | null = null
  try {
    header = JSON.parse(fromBase64Url(headerPart).toString('utf8'))
  } catch {
    return null
  }
  if (!header || header.alg !== 'HS256') return null

  const expected = signatureFor(headerPart + '.' + payloadPart)
  const received = fromBase64Url(signaturePart)
  if (received.length !== expected.length) return null
  if (!timingSafeEqual(received, expected)) return null

  let claims: { sub?: unknown; iat?: unknown; exp?: unknown } | null = null
  try {
    claims = JSON.parse(fromBase64Url(payloadPart).toString('utf8'))
  } catch {
    return null
  }
  if (!claims || typeof claims.sub !== 'string' || claims.sub.length === 0) return null
  if (typeof claims.exp !== 'number') return null
  if (claims.exp <= Math.floor(Date.now() / 1000)) return null

  return {
    sub: claims.sub,
    iat: typeof claims.iat === 'number' ? claims.iat : 0,
    exp: claims.exp,
  }
}

function useSecureCookies(): boolean {
  if (process.env.COOKIE_SECURE === 'true') return true
  if (process.env.COOKIE_SECURE === 'false') return false
  return process.env.NODE_ENV === 'production'
}

export function sessionCookie(token: string, ttlSeconds: number = TOKEN_TTL_SECONDS): string {
  const parts = [
    SESSION_COOKIE + '=' + token,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=' + ttlSeconds,
  ]
  if (useSecureCookies()) parts.push('Secure')
  return parts.join('; ')
}

export function clearSessionCookie(): string {
  const parts = [SESSION_COOKIE + '=', 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0']
  if (useSecureCookies()) parts.push('Secure')
  return parts.join('; ')
}

export function readSessionToken(headers: Record<string, unknown> | undefined): string | null {
  if (!headers) return null
  const authorization = headers['authorization']
  if (typeof authorization === 'string') {
    const match = /^Bearer\s+(.+)$/i.exec(authorization.trim())
    if (match) return match[1].trim()
  }
  const cookieHeader = headers['cookie']
  if (typeof cookieHeader === 'string' && cookieHeader.length > 0) {
    for (const part of cookieHeader.split(';')) {
      const index = part.indexOf('=')
      if (index === -1) continue
      if (part.slice(0, index).trim() !== SESSION_COOKIE) continue
      const raw = part.slice(index + 1).trim()
      try {
        return decodeURIComponent(raw)
      } catch {
        return raw
      }
    }
  }
  return null
}
