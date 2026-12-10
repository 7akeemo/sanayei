// ---------------------------------------------------------------------------
// حد بسيط لعدد المحاولات في الذاكرة (in-memory).
// كفاية لسيرفر واحد؛ لو المشروع كبر واتوزّع على أكتر من عملية، اتحوّل لـ Redis.
// ---------------------------------------------------------------------------

interface Bucket {
  count: number
  resetAt: number
}

const buckets = new Map<string, Bucket>()
const MAX_KEYS = 20000

export interface RateLimitResult {
  allowed: boolean
  retryAfterSeconds: number
  remaining: number
}

function prune(now: number): void {
  if (buckets.size <= MAX_KEYS) return
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key)
  }
}

export function takeToken(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now()
  const existing = buckets.get(key)
  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs })
    prune(now)
    return { allowed: true, retryAfterSeconds: 0, remaining: Math.max(0, limit - 1) }
  }
  existing.count += 1
  if (existing.count > limit) {
    const waitMs = Math.max(0, existing.resetAt - now)
    return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil(waitMs / 1000)), remaining: 0 }
  }
  return { allowed: true, retryAfterSeconds: 0, remaining: Math.max(0, limit - existing.count) }
}

export function resetRateLimits(): void {
  buckets.clear()
}
