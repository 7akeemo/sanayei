import { closeSync, openSync, readSync, renameSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { randomBytes } from 'node:crypto'

// ---------------------------------------------------------------------------
// فحص حقيقي لنوع الصورة من أول بايتات الملف، مش من الـ mimetype اللي العميل بيقوله.
// كده ملف HTML متسمّى "صورة" مينفعش يتحفظ كصورة ويتخدم من نفس الدومين (stored XSS).
// ---------------------------------------------------------------------------

export type ImageType = 'jpg' | 'png' | 'webp'

const IMAGE_EXTENSIONS: Record<ImageType, string> = { jpg: '.jpg', png: '.png', webp: '.webp' }

export function sniffImageType(head: Buffer): ImageType | null {
  if (head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return 'jpg'
  if (
    head.length >= 8 &&
    head[0] === 0x89 &&
    head[1] === 0x50 &&
    head[2] === 0x4e &&
    head[3] === 0x47 &&
    head[4] === 0x0d &&
    head[5] === 0x0a &&
    head[6] === 0x1a &&
    head[7] === 0x0a
  ) {
    return 'png'
  }
  if (
    head.length >= 12 &&
    head.toString('ascii', 0, 4) === 'RIFF' &&
    head.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'webp'
  }
  return null
}

export function readFileHead(path: string, bytes = 16): Buffer {
  const buffer = Buffer.alloc(bytes)
  const fd = openSync(path, 'r')
  try {
    const read = readSync(fd, buffer, 0, bytes, 0)
    return buffer.subarray(0, read)
  } finally {
    closeSync(fd)
  }
}

export interface UploadedImageFile {
  path: string
  filename: string
}

// بيرجّع الاسم الجديد بعد ما يتأكد إن الملف صورة حقيقية، أو null لو مش صورة.
export function finalizeUploadedImage(file: UploadedImageFile): string | null {
  const type = sniffImageType(readFileHead(file.path))
  if (!type) return null
  const extension = IMAGE_EXTENSIONS[type]
  const base = file.filename.replace(/\.[^.]*$/, '') || randomBytes(8).toString('hex')
  const nextName = base + extension
  if (nextName === file.filename) return nextName
  const nextPath = join(dirname(file.path), nextName)
  renameSync(file.path, nextPath)
  file.path = nextPath
  file.filename = nextName
  return nextName
}

// معرّف آمن للاستخدام في مسار على القرص (يمنع ../ والرموز الغريبة).
export function safeSegment(value: unknown): string | null {
  if (typeof value !== 'string') return null
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(value)) return null
  return value
}
