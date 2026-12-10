import 'dotenv/config'
import express from 'express'
import multer from 'multer'
import { randomBytes } from 'node:crypto'
import { mkdirSync, unlinkSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { completedJobsCount, connectDB, craftsmanRating, loadDB, newId, saveDB, seedIfEmpty, withStats } from './db.js'
import { HOME_ITEM_TYPES, itemStatus, nextServiceDate, seasonalHint } from './homeRules.js'
import { rankCraftsmen } from './matching.js'
import { sendOtpEmail } from './email.js'
import { createOtp, verifyOtp } from './otp.js'
import {
  authSecret,
  clearSessionCookie,
  readSessionToken,
  sessionCookie,
  signSession,
  verifySession,
} from './auth.js'
import { takeToken } from './ratelimit.js'
import { ensureBootstrapAdmin } from './adminBootstrap.js'
import { finalizeUploadedImage, safeSegment } from './imageCheck.js'
import { hashPassword, isLegacyHash, verifyPassword } from './password.js'

const app = express()
const PORT = Number(process.env.PORT) || 3001

app.use(express.json({ limit: '1mb' }))

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'no-referrer')
  next()
})

const UPLOAD_ROOT = join(dirname(fileURLToPath(import.meta.url)), 'uploads')
// صور البورتفوليو وصور الطلبات بتتخدم من /uploads (مجلد public).
// مستندات التحقق (البطاقة والسيلفي) بتتحفظ في مجلد private مش بيتخدم على الويب
// خالص — بتوصل بس من /api/verifications/:id/documents/:kind لصاحب الحساب أو
// أدمن عنده صلاحية التحقق.
const PUBLIC_UPLOAD_ROOT = join(UPLOAD_ROOT, 'public')
const PRIVATE_UPLOAD_ROOT = join(UPLOAD_ROOT, 'private')
mkdirSync(PUBLIC_UPLOAD_ROOT, { recursive: true })
mkdirSync(PRIVATE_UPLOAD_ROOT, { recursive: true })
app.use(
  '/uploads',
  express.static(PUBLIC_UPLOAD_ROOT, {
    index: false,
    dotfiles: 'deny',
    setHeaders: (res) => {
      res.setHeader('X-Content-Type-Options', 'nosniff')
      res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self' data:")
      res.setHeader('Cache-Control', 'public, max-age=3600')
    },
  }),
)

const DOC_FIELDS = new Set(['idFront', 'idBack', 'selfie'])

const DOC_KINDS = { idFront: 'idFront', idBack: 'idBack', selfie: 'selfie' }

const IMAGE_EXTENSIONS = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' }

function imageFileFilter(req, file, done) {
  if (IMAGE_EXTENSIONS[file.mimetype]) {
    done(null, true)
    return
  }
  const err = new Error('الملف لازم يكون صورة (JPEG أو PNG أو WebP).')
  err.code = 'UPLOAD_NOT_IMAGE'
  done(err)
}

function randomImageName(file) {
  const ext = IMAGE_EXTENSIONS[file.mimetype] || '.bin'
  return randomBytes(16).toString('hex') + ext
}

// بيتأكد إن اللي اترفع صورة حقيقية (من أول بايتات الملف) مش مجرد اسم صورة.
function finalizeImages(files) {
  for (const file of files) {
    const name = finalizeUploadedImage(file)
    if (!name) return false
  }
  return true
}

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, done) => {
      uploadOwnerId(req)
        .then((craftsmanId) => {
          if (!craftsmanId) {
            const err = new Error('مفيش سجل حرفي مرتبط بحسابك — سجّل كحرفي الأول.')
            err.code = 'UPLOAD_NO_CRAFTSMAN'
            done(err)
            return
          }
          let dir = join(PUBLIC_UPLOAD_ROOT, craftsmanId, 'portfolio')
          if (DOC_FIELDS.has(file.fieldname)) {
            dir = join(PRIVATE_UPLOAD_ROOT, 'verifications', craftsmanId)
          }
          mkdirSync(dir, { recursive: true })
          req.uploadCraftsmanId = craftsmanId
          done(null, dir)
        })
        .catch(done)
    },
    filename: (req, file, done) => {
      done(null, randomImageName(file))
    },
  }),
  fileFilter: imageFileFilter,
  limits: { fileSize: 5 * 1024 * 1024, files: 3 },
})

const requestPhotoUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, done) => {
      const requestId = safeSegment(req.params.id)
      if (!requestId) {
        const err = new Error('رقم الطلب مش صحيح.')
        err.code = 'UPLOAD_BAD_PATH'
        done(err)
        return
      }
      const dir = join(PUBLIC_UPLOAD_ROOT, 'requests', requestId)
      mkdirSync(dir, { recursive: true })
      done(null, dir)
    },
    filename: (req, file, done) => {
      done(null, randomImageName(file))
    },
  }),
  fileFilter: imageFileFilter,
  limits: { fileSize: 5 * 1024 * 1024 },
})

const PERMISSION_LIST = ['verify', 'users', 'requests', 'chats']

const TRADE_IDS = ['ac', 'aluminum', 'appliances', 'blacksmith', 'carpentry', 'electricity', 'painting', 'plumbing']

const MAX_REQUEST_PHOTOS = 5

const CANCELLATION_FEE_PERCENT = 20
const FREE_CANCEL_WINDOW_MS = 24 * 60 * 60 * 1000
const REMINDER_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000
const QUOTE_TTL_MS = 24 * 60 * 60 * 1000
const QUOTE_BROADCAST_LIMIT = 5

const STATUS_FLOW = {
  new: ['accepted', 'cancelled', 'rejected'],
  accepted: ['in_progress', 'cancelled'],
  in_progress: ['done'],
  done: [],
  cancelled: [],
  rejected: [],
}

const CRAFTSMAN_EDITABLE = [
  'name', 'trade', 'area', 'phone', 'experienceYears',
  'bio', 'available', 'availableNow', 'photo', 'portfolio', 'schedule',
]

const REQUEST_EDITABLE = [
  'status', 'price', 'craftsmanId', 'description', 'address',
  'preferredDate', 'preferredTime', 'paymentMethod',
]

const passwordResetTokens = new Map()

app.post('/api/auth/register', async (req, res) => {
  const { name, phone, password, role, area, trade, experienceYears } = req.body
  const email = normalizeEmail(req.body.email)
  if (!name || !phone || !email || !password || !role) {
    return res.status(400).json({ error: 'من فضلك املأ الاسم ورقم التليفون والإيميل وكلمة السر واختار الدور.' })
  }
  if (!['client', 'craftsman'].includes(role)) {
    return res.status(400).json({ error: 'الدور لازم يكون عميل أو صنايعي.' })
  }
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    return res.status(400).json({ error: 'كلمة السر لازم تكون ' + MIN_PASSWORD_LENGTH + ' حروف على الأقل.' })
  }
  if (!allowRate('register:' + clientIp(req), 50, 60 * 60 * 1000)) {
    return res.status(429).json({ error: 'محاولات تسجيل كتير من نفس الجهاز. جرّب بعد شوية.' })
  }

  const db = await loadDB()

  const phoneTaken = db.users.some((u) => u.phone === phone)
  if (phoneTaken) {
    return res.status(400).json({ error: 'رقم التليفون ده متسجل قبل كده. جرّب تسجيل الدخول.' })
  }
  const emailTaken = db.users.some((u) => u.email === email)
  if (emailTaken) {
    return res.status(400).json({ error: 'الإيميل ده متسجل قبل كده. جرّب تسجيل الدخول.' })
  }

  let craftsmanId = null
  if (role === 'craftsman') {
    if (!trade || !area) {
      return res.status(400).json({ error: 'الحرفي لازم يختار المهنة والمنطقة.' })
    }
    const craftsman = buildCraftsmanRecord({ name, phone, trade, area, experienceYears })
    db.craftsmen.unshift(craftsman)
    craftsmanId = craftsman.id
  }

  // الدور بييجي من اللي المستخدم اختاره بس. السوبر أدمن بيتعمل من إعدادات
  // السيرفر (ADMIN_EMAIL / ADMIN_PASSWORD أو npm run create-admin) — مش من التسجيل.
  const finalRole = role
  const user = {
    id: newId('user'),
    name,
    phone,
    email,
    area: area || null,
    passwordHash: hashPassword(password),
    role: finalRole,
    craftsmanId,
    emailVerified: false,
    permissions: finalRole === 'super_admin' ? [...PERMISSION_LIST] : [],
    favorites: [],
    banned: false,
    banReason: null,
    bannedAt: null,
    bannedBy: null,
    createdAt: new Date().toISOString(),
  }
  db.users.unshift(user)
  await saveDB(db)

  const token = startSession(res, user)
  const otp = await sendOtpCode(email, 'verify')
  const payload = { user: safeUser(user), token, demoMode: otp.demoMode }
  if (otp.demoCode) payload.demoCode = otp.demoCode
  res.status(201).json(payload)
})

app.post('/api/auth/request-otp', async (req, res) => {
  const email = normalizeEmail(req.body.email)
  const purpose = req.body.purpose
  if (!email || (purpose !== 'verify' && purpose !== 'reset')) {
    return res.status(400).json({ error: 'ابعت الإيميل والغرض (verify أو reset).' })
  }
  if (!allowRate('otp-ip:' + clientIp(req), 20, OTP_WINDOW_MS) || !allowRate('otp-mail:' + email, 20, OTP_WINDOW_MS)) {
    return res.status(429).json({ error: 'طلبات كود كتير. استنى شوية وجرّب تاني.' })
  }
  const db = await loadDB()
  const exists = db.users.some((u) => u.email === email)
  // الرد واحد سواء الإيميل متسجل أو لأ، عشان محدش يعرف مين عنده حساب.
  if (!exists) return res.json({ ok: true, demoMode: false })
  const otp = await sendOtpCode(email, purpose)
  if (otp.blocked) {
    return res.status(503).json({ error: 'إرسال الإيميلات مش متظبط على السيرفر — كلّم الأدمن.' })
  }
  const payload = { ok: true, demoMode: otp.demoMode }
  if (otp.demoCode) payload.demoCode = otp.demoCode
  res.json(payload)
})

app.post('/api/auth/verify-otp', async (req, res) => {
  const email = normalizeEmail(req.body.email)
  const { code, purpose } = req.body
  if (!email || !code || (purpose !== 'verify' && purpose !== 'reset')) {
    return res.status(400).json({ error: 'ابعت الإيميل والكود والغرض.' })
  }
  if (!allowRate('otp-verify-ip:' + clientIp(req), 30, OTP_WINDOW_MS) || !allowRate('otp-verify-mail:' + email, 30, OTP_WINDOW_MS)) {
    return res.status(429).json({ error: 'محاولات كتير. استنى شوية وجرّب تاني.' })
  }
  if (!verifyOtp(email, code, purpose)) {
    return res.status(400).json({ error: 'الكود غلط أو انتهت صلاحيته. اطلب كود جديد.' })
  }
  const db = await loadDB()
  const user = db.users.find((u) => u.email === email)
  if (!user) return res.status(404).json({ error: 'مفيش حساب بالإيميل ده.' })

  if (purpose === 'verify') {
    user.emailVerified = true
    await saveDB(db)
    return res.json({ user: safeUser(user) })
  }
  const resetToken = randomBytes(16).toString('hex')
  passwordResetTokens.set(email, { token: resetToken, expiresAt: Date.now() + 10 * 60 * 1000 })
  res.json({ resetToken })
})

app.post('/api/auth/forgot-password', async (req, res) => {
  const email = normalizeEmail(req.body.email)
  if (!email) return res.status(400).json({ error: 'ابعت الإيميل.' })
  if (!allowRate('otp-ip:' + clientIp(req), 20, OTP_WINDOW_MS) || !allowRate('otp-mail:' + email, 20, OTP_WINDOW_MS)) {
    return res.status(429).json({ error: 'طلبات كود كتير. استنى شوية وجرّب تاني.' })
  }
  const db = await loadDB()
  const exists = db.users.some((u) => u.email === email)
  if (!exists) return res.json({ ok: true, demoMode: false })
  const otp = await sendOtpCode(email, 'reset')
  if (otp.blocked) {
    return res.status(503).json({ error: 'إرسال الإيميلات مش متظبط على السيرفر — كلّم الأدمن.' })
  }
  const payload = { ok: true, demoMode: otp.demoMode }
  if (otp.demoCode) payload.demoCode = otp.demoCode
  res.json(payload)
})

app.post('/api/auth/reset-password', async (req, res) => {
  const email = normalizeEmail(req.body.email)
  const { resetToken, newPassword } = req.body
  if (!email || !resetToken || !newPassword) {
    return res.status(400).json({ error: 'ابعت الإيميل والتوكن وكلمة السر الجديدة.' })
  }
  if (typeof newPassword !== 'string' || newPassword.length < MIN_PASSWORD_LENGTH) {
    return res.status(400).json({ error: 'كلمة السر الجديدة لازم تكون ' + MIN_PASSWORD_LENGTH + ' حروف على الأقل.' })
  }
  if (!allowRate('reset:' + clientIp(req), 20, OTP_WINDOW_MS)) {
    return res.status(429).json({ error: 'محاولات كتير. استنى شوية وجرّب تاني.' })
  }
  const record = passwordResetTokens.get(email)
  const tokenBad = !record || record.token !== resetToken || Date.now() > record.expiresAt
  if (tokenBad) {
    return res.status(400).json({ error: 'التوكن غلط أو انتهت صلاحيته. اطلب كود استعادة جديد.' })
  }
  passwordResetTokens.delete(email)
  const db = await loadDB()
  const user = db.users.find((u) => u.email === email)
  if (!user) return res.status(404).json({ error: 'مفيش حساب بالإيميل ده.' })
  user.passwordHash = hashPassword(newPassword)
  await saveDB(db)
  res.json({ ok: true })
})

app.post('/api/auth/login', async (req, res) => {
  const identifierRaw = req.body.identifier || req.body.phone || ''
  const identifier = typeof identifierRaw === 'string' ? identifierRaw.trim() : ''
  const emailIdentifier = identifier.toLowerCase()
  const password = typeof req.body.password === 'string' ? req.body.password : ''
  if (!identifier || !password) {
    return res.status(400).json({ error: 'ابعت رقم التليفون أو الإيميل وكلمة السر.' })
  }
  const limit = takeToken('login:' + clientIp(req) + ':' + emailIdentifier, 30, 15 * 60 * 1000)
  if (!limit.allowed) {
    return res.status(429).json({
      error: 'محاولات دخول كتير. استنى ' + limit.retryAfterSeconds + ' ثانية وجرّب تاني.',
    })
  }
  const db = await loadDB()
  const user = db.users.find((u) => u.phone === identifier || u.email === emailIdentifier)
  if (!user || !verifyPassword(password, user.passwordHash)) {
    return res.status(401).json({ error: 'بيانات الدخول غلط.' })
  }
  if (isLegacyHash(user.passwordHash)) {
    user.passwordHash = hashPassword(password)
    await saveDB(db)
  }
  const token = startSession(res, user)
  res.json({ ...safeUser(user), token })
})

app.post('/api/auth/logout', (req, res) => {
  res.setHeader('Set-Cookie', clearSessionCookie())
  res.json({ ok: true })
})

app.get('/api/me', async (req, res) => {
  const db = await loadDB()
  // /api/me بيفضل شغال للحساب اللي لسه مأكّدش إيميله، عشان الشاشة تعرف حالته.
  const user = authGuard(req, res, db, { allowBanned: true, allowUnverified: true })
  if (!user) return
  res.json(safeUser(user))
})

app.get('/api/craftsmen', async (req, res) => {
  const db = await loadDB()
  const bannedIds = new Set()
  for (const u of db.users) {
    if (u.banned && u.craftsmanId) bannedIds.add(u.craftsmanId)
  }
  const visible = []
  for (const c of db.craftsmen) {
    if (!c.verified) continue
    if (bannedIds.has(c.id)) continue
    visible.push(safeCraftsman(c, db))
  }
  res.json(visible)
})

app.get('/api/craftsmen/:id', async (req, res) => {
  const db = await loadDB()
  const craftsman = db.craftsmen.find((c) => c.id === req.params.id)
  if (!craftsman) return res.status(404).json({ error: 'الحرفي مش موجود' })
  const caller = requestUser(req, db)
  const body = safeCraftsman(craftsman, db)
  if (phoneVisibleTo(db, caller, craftsman.id)) body.phone = craftsman.phone
  res.json(body)
})

app.post('/api/craftsmen', async (req, res) => {
  const db = await loadDB()
  const caller = authGuard(req, res, db)
  if (!caller) return
  if (!hasAdminPermission(caller, 'users')) {
    return res.status(403).json({ error: 'إضافة حرفي من غير حساب بتتم من لوحة الأدمن بس.' })
  }
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : ''
  const phone = typeof req.body.phone === 'string' ? req.body.phone.trim() : ''
  const area = typeof req.body.area === 'string' ? req.body.area.trim() : ''
  if (!name || !phone || !area || !TRADE_IDS.includes(req.body.trade)) {
    return res.status(400).json({ error: 'اكتب الاسم والتليفون والمنطقة والمهنة.' })
  }
  const craftsman = {
    id: newId('craft'),
    name,
    phone,
    area,
    trade: req.body.trade,
    bio: typeof req.body.bio === 'string' ? req.body.bio : '',
    experienceYears: Number(req.body.experienceYears) || 0,
    available: req.body.available === undefined ? true : Boolean(req.body.available),
    availableNow: Boolean(req.body.availableNow),
    verified: false,
    verificationStatus: 'none',
    idFront: null,
    idBack: null,
    selfie: null,
    portfolio: [],
    schedule: req.body.schedule || blankSchedule(),
    photo: typeof req.body.photo === 'string' ? req.body.photo : null,
    createdAt: new Date().toISOString(),
  }
  db.craftsmen.unshift(craftsman)
  await saveDB(db)
  res.status(201).json(withStats(craftsman, db))
})

app.patch('/api/craftsmen/:id', async (req, res) => {
  const db = await loadDB()
  const caller = authGuard(req, res, db)
  if (!caller) return
  const craftsman = db.craftsmen.find((c) => c.id === req.params.id)
  if (!craftsman) return res.status(404).json({ error: 'الحرفي مش موجود' })
  const isOwner = Boolean(caller.craftsmanId && caller.craftsmanId === craftsman.id)
  if (!isOwner && !hasAdminPermission(caller, 'users')) {
    return res.status(403).json({ error: 'تقدر تعدّل بروفايلك انت بس.' })
  }
  const ownerId = userIdOfCraftsman(db, craftsman.id)
  if (ownerId && refuseBanned(res, db.users.find((u) => u.id === ownerId))) return
  for (const field of CRAFTSMAN_EDITABLE) {
    const value = req.body[field]
    if (value !== undefined) craftsman[field] = value
  }
  await saveDB(db)
  res.json(withStats(craftsman, db))
})

app.post(
  '/api/verification',
  upload.fields([
    { name: 'idFront', maxCount: 1 },
    { name: 'idBack', maxCount: 1 },
    { name: 'selfie', maxCount: 1 },
  ]),
  async (req, res) => {
    const db = await loadDB()
    const caller = authGuard(req, res, db)
    const uploaded = [].concat(
      (req.files && req.files.idFront) || [],
      (req.files && req.files.idBack) || [],
      (req.files && req.files.selfie) || [],
    )
    if (!caller) {
      removeUploadedFiles(uploaded)
      return
    }
    const craftsmanId = caller.craftsmanId
    const craftsman = craftsmanId ? db.craftsmen.find((c) => c.id === craftsmanId) : null
    if (!craftsman) {
      removeUploadedFiles(uploaded)
      return res.status(403).json({ error: 'مفيش سجل حرفي مرتبط بحسابك — سجّل كحرفي الأول.' })
    }
    const files = req.files || {}
    if (!files.idFront || !files.idBack || !files.selfie) {
      removeUploadedFiles(uploaded)
      return res.status(400).json({ error: 'ارفع صورة البطاقة وش وضهر وصورة سيلفي.' })
    }
    if (!finalizeImages(uploaded)) {
      removeUploadedFiles(uploaded)
      return res.status(400).json({ error: 'الملفات لازم تكون صور حقيقية (JPEG أو PNG أو WebP).' })
    }
    craftsman.idFront = 'private/verifications/' + craftsman.id + '/' + files.idFront[0].filename
    craftsman.idBack = 'private/verifications/' + craftsman.id + '/' + files.idBack[0].filename
    craftsman.selfie = 'private/verifications/' + craftsman.id + '/' + files.selfie[0].filename
    craftsman.verificationStatus = 'pending'
    craftsman.verified = false
    await saveDB(db)
    res.json(withDocUrls(craftsman, db))
  },
)

// مستندات التحقق محمية: صاحب الحساب أو أدمن عنده صلاحية verify بس.
app.get('/api/verifications/:craftsmanId/documents/:kind', async (req, res) => {
  const db = await loadDB()
  const caller = requestUser(req, db)
  if (!caller) return res.status(401).json({ error: 'لازم تسجّل دخول الأول.' })
  if (refuseBanned(res, caller)) return
  const kind = DOC_KINDS[req.params.kind]
  if (!kind) return res.status(404).json({ error: 'المستند مش موجود.' })
  const craftsman = db.craftsmen.find((c) => c.id === req.params.craftsmanId)
  if (!craftsman) return res.status(404).json({ error: 'الحرفي مش موجود.' })
  const isOwner = Boolean(caller.craftsmanId && caller.craftsmanId === craftsman.id)
  if (!isOwner && !hasAdminPermission(caller, 'verify')) {
    return res.status(403).json({ error: 'المستندات دي لصاحب الحساب أو أدمن التحقق بس.' })
  }
  const stored = craftsman[kind]
  if (!stored) return res.status(404).json({ error: 'المستند مش موجود.' })
  const relative = String(stored).replace(/^private\//, '')
  const absolute = resolve(PRIVATE_UPLOAD_ROOT, relative)
  if (!absolute.startsWith(PRIVATE_UPLOAD_ROOT + sep)) {
    return res.status(400).json({ error: 'مسار المستند مش صحيح.' })
  }
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'")
  res.sendFile(absolute, (err) => {
    if (err && !res.headersSent) res.status(404).json({ error: 'المستند مش موجود على السيرفر.' })
  })
})

app.get('/api/admin/verifications', async (req, res) => {
  const db = await loadDB()
  const caller = adminGuard(req, res, db, 'verify')
  if (!caller) return
  let visible = db.craftsmen
  if (!isRoot(caller)) visible = visible.filter((c) => !craftsmanOwnedByRoot(db, c))
  res.json(visible.map((c) => withDocUrls(c, db)))
})

app.post('/api/admin/verifications/:craftsmanId/approve', async (req, res) => {
  const db = await loadDB()
  const caller = adminGuard(req, res, db, 'verify')
  if (!caller) return
  const craftsman = loadCraftsmanForAdmin(db, caller, req.params.craftsmanId, res)
  if (!craftsman) return
  craftsman.verificationStatus = 'approved'
  craftsman.verified = true
  releaseHeldMoney(db, craftsman.id)
  addNotification(db, userIdOfCraftsman(db, craftsman.id), 'verified', null)
  await saveDB(db)
  res.json(withDocUrls(craftsman, db))
})

app.post('/api/admin/verifications/:craftsmanId/reject', async (req, res) => {
  const db = await loadDB()
  const caller = adminGuard(req, res, db, 'verify')
  if (!caller) return
  const craftsman = loadCraftsmanForAdmin(db, caller, req.params.craftsmanId, res)
  if (!craftsman) return
  craftsman.verificationStatus = 'rejected'
  craftsman.verified = false
  addNotification(db, userIdOfCraftsman(db, craftsman.id), 'verification_rejected', null)
  await saveDB(db)
  res.json(withDocUrls(craftsman, db))
})

app.post('/api/admin/craftsmen/:id/request-reverification', async (req, res) => {
  const db = await loadDB()
  const caller = adminGuard(req, res, db, 'verify')
  if (!caller) return
  const craftsman = loadCraftsmanForAdmin(db, caller, req.params.id, res)
  if (!craftsman) return
  if (!craftsman.verified) {
    return res.status(400).json({ error: 'الحرفي ده مش موثّق أصلًا — إعادة التحقق للموثّقين بس.' })
  }
  craftsman.verificationStatus = 'reverification_required'
  craftsman.verified = false
  addNotification(db, userIdOfCraftsman(db, craftsman.id), 'reverification_required', null)
  await saveDB(db)
  res.json(withStats(craftsman, db))
})

app.get('/api/requests', async (req, res) => {
  const db = await loadDB()
  const caller = authGuard(req, res, db)
  if (!caller) return
  const filters = req.query
  let list
  if (hasAdminPermission(caller, 'requests')) {
    list = db.requests.slice()
  } else if (caller.craftsmanId) {
    // الحرفي بيشوف طلباته هو + الطلبات الجديدة المفتوحة في مهنته (من غير بيانات
    // العميل: مفيش اسم ولا تليفون ولا عنوان قبل ما يقبل).
    const open = []
    const mine = []
    const myCraftsman = db.craftsmen.find((c) => c.id === caller.craftsmanId)
    for (const request of db.requests) {
      if (request.craftsmanId === caller.craftsmanId) {
        mine.push(request)
        continue
      }
      if (request.status === 'new' && !request.craftsmanId) {
        if (myCraftsman && request.trade === myCraftsman.trade) open.push(publicRequest(request))
      }
    }
    list = mine.concat(open)
  } else {
    list = db.requests.filter((request) => requestOwnerId(db, request) === caller.id)
  }
  if (filters.craftsmanId) list = list.filter((r) => r.craftsmanId === filters.craftsmanId)
  if (filters.customerId) {
    const wanted = String(filters.customerId)
    if (hasAdminPermission(caller, 'requests') || wanted === caller.id) {
      list = list.filter((r) => r.customerId === wanted)
    } else {
      list = []
    }
  }
  if (filters.status) list = list.filter((r) => r.status === filters.status)
  const requestedLimit = Number(filters.limit)
  const limit = Number.isFinite(requestedLimit) && requestedLimit > 0
    ? Math.min(Math.floor(requestedLimit), 500)
    : 200
  res.json(list.slice(0, limit))
})

app.post('/api/requests', async (req, res) => {
  const { trade, description, area, craftsmanId } = req.body
  if (!trade || !description || !area) {
    return res.status(400).json({ error: 'المهنة ووصف المشكلة والمنطقة مطلوبين.' })
  }
  const db = await loadDB()
  const caller = authGuard(req, res, db)
  if (!caller) return

  if (craftsmanId) {
    const craftsman = db.craftsmen.find((c) => c.id === craftsmanId)
    if (!craftsman) return res.status(400).json({ error: 'الحرفي مش موجود.' })
    if (!craftsman.available) {
      return res.status(400).json({ error: 'الحرفي ده مش متاح حاليًا. اختار حرفي تاني.' })
    }
  }

  // صاحب الطلب هو اللي داخل بس — مينفعش حد يعمل طلب باسم حد تاني.
  // الأدمن بس هو اللي يقدر يسجّل طلب لعميل تاني (مثلًا من التليفون).
  const adminBooking = hasAdminPermission(caller, 'requests') && Boolean(req.body.customerId)
  // الحرفي مبيعملش طلبات: صفحة الحجز للعميل بس (الأدمن مستثنى فوق).
  if (caller.craftsmanId && !adminBooking) {
    return res.status(403).json({ error: 'حساب الحرفي مينفعش يعمل طلبات. الطلبات للعملاء بس.' })
  }
  const customerId = adminBooking ? req.body.customerId : caller.id
  const customerName = adminBooking ? req.body.customerName || '' : caller.name || ''
  const customerPhone = adminBooking ? req.body.customerPhone || '' : caller.phone || ''
  const request = {
    id: newId('req'),
    customerId,
    customerName,
    customerPhone,
    trade,
    area,
    address: req.body.address || '',
    description,
    photos: [],
    completionPhotos: [],
    craftsmanId: craftsmanId || null,
    status: 'new',
    price: null,
    paymentMethod: req.body.paymentMethod || null,
    paymentStatus: 'unpaid',
    couponCode: null,
    discount: 0,
    commission: 0,
    payout: 0,
    preferredDate: req.body.preferredDate || null,
    preferredTime: req.body.preferredTime || null,
    urgent: Boolean(req.body.urgent),
    autoAssigned: false,
    clientRating: null,
    completedAt: null,
    warrantyUntil: null,
    rejectedBy: [],
    cancelledBy: null,
    cancelledAt: null,
    cancellationFee: 0,
    refundAmount: null,
    broadcastAt: null,
    trackingStatus: 'none',
    trackingStartedAt: null,
    trackingEtaMinutes: null,
    createdAt: new Date().toISOString(),
  }
  db.requests.unshift(request)

  if (craftsmanId) {
    addNotification(db, userIdOfCraftsman(db, craftsmanId), 'new_request', request.id)
  } else {
    const matches = db.craftsmen.filter((c) => c.trade === trade && c.available)
    for (const c of matches) {
      addNotification(db, userIdOfCraftsman(db, c.id), 'new_request', request.id)
    }
  }
  await saveDB(db)
  res.status(201).json(request)
})

app.patch('/api/requests/:id', async (req, res) => {
  const db = await loadDB()
  const caller = authGuard(req, res, db)
  if (!caller) return
  const request = db.requests.find((r) => r.id === req.params.id)
  if (!request) return res.status(404).json({ error: 'الطلب مش موجود' })
  const requestCustomerId = requestOwnerId(db, request)
  const isCustomer = Boolean(requestCustomerId) && requestCustomerId === caller.id
  const isAssignedCraftsman = Boolean(
    caller.craftsmanId && request.craftsmanId && caller.craftsmanId === request.craftsmanId,
  )
  const isAdmin = hasAdminPermission(caller, 'requests')
  // حرفي يقدر يقبل طلب جديد لسه مش متعيّن لحد — ده مش تعديل في طلب حد تاني.
  const canTakeOpenRequest = Boolean(caller.craftsmanId) && !request.craftsmanId && request.status === 'new'
  if (!isCustomer && !isAssignedCraftsman && !isAdmin && !canTakeOpenRequest) {
    return res.status(403).json({ error: 'الطلب ده مش بتاعك.' })
  }

  if (req.body.rejectBy) {
    if (!caller.craftsmanId || caller.craftsmanId !== req.body.rejectBy) {
      return res.status(403).json({ error: 'الرفض بيتسجل للحرفي صاحب الحساب بس.' })
    }
    if (!request.rejectedBy.includes(req.body.rejectBy)) {
      request.rejectedBy.push(req.body.rejectBy)
    }
    await saveDB(db)
    return res.json(request)
  }

  if (req.body.status && req.body.status !== request.status) {
    const next = req.body.status
    if (!STATUS_FLOW[request.status].includes(next)) {
      return res.status(400).json({
        error: `مينفعش يتحول الطلب من ${request.status} لـ ${next}.`,
      })
    }
    if (next === 'accepted') {
      if (!caller.craftsmanId) {
        return res.status(403).json({ error: 'قبول الطلب بيتعمل من حساب الحرفي نفسه بس.' })
      }
      // الحرفي بيقبل لنفسه بس — مينفعش يقبل باسم حرفي تاني.
      const check = acceptChecks(db, request, { ...req.body, craftsmanId: caller.craftsmanId })
      if (!check.ok) return res.status(check.status).json({ error: check.error })
      request.price = check.price
      request.craftsmanId = check.craftsmanId
    }
    if ((next === 'in_progress' || next === 'done') && !isAssignedCraftsman && !isAdmin) {
      return res.status(403).json({ error: 'تغيير حالة الشغل بيتعمل من الحرفي المعيّن على الطلب بس.' })
    }
    if (next === 'rejected' && !isCustomer && !isAdmin) {
      return res.status(403).json({ error: 'رفض الطلب بيتعمل من صاحب الطلب بس.' })
    }
    if (next === 'in_progress' && request.paymentStatus !== 'paid') {
      return res.status(400).json({ error: 'مينفعش تبدأ الشغل قبل ما العميل يدفع.' })
    }
    request.status = next
    if (['in_progress', 'done', 'cancelled'].includes(next)) {
      request.trackingStatus = 'none'
      request.trackingStartedAt = null
      request.trackingEtaMinutes = null
    }

    if (next === 'done') finishRequest(db, request)

    const customerId = requestOwnerId(db, request)
    const statusNotice = { accepted: 'accepted', in_progress: 'started', done: 'done' }
    const noticeType = statusNotice[next]
    if (noticeType) addNotification(db, customerId, noticeType, request.id)
    if (next === 'cancelled') {
      let cancelledBy = null
      if (caller && caller.id === customerId) cancelledBy = 'client'
      if (caller && caller.craftsmanId && caller.craftsmanId === request.craftsmanId) {
        cancelledBy = 'craftsman'
      }
      request.cancelledBy = cancelledBy
      request.cancelledAt = new Date().toISOString()
      if (request.paymentStatus === 'paid') {
        const total = roundMoney((request.price || 0) - (request.discount || 0))
        let fee = 0
        if (cancelledBy === 'client' && isLateCancellation(request)) {
          fee = roundMoney((total * CANCELLATION_FEE_PERCENT) / 100)
        }
        request.cancellationFee = fee
        request.refundAmount = roundMoney(total - fee)
        request.paymentStatus = 'refunded'
        addNotification(db, customerId, 'payment_refunded', request.id)
        addNotification(db, userIdOfCraftsman(db, request.craftsmanId), 'payment_refunded', request.id)
        if (fee > 0) {
          addNotification(db, userIdOfCraftsman(db, request.craftsmanId), 'cancellation_fee', request.id)
        }
      } else {
        request.cancellationFee = 0
        request.refundAmount = null
      }
    }
  }

  const lockedFields = new Set(['status', 'price', 'craftsmanId'])
  const customerFields = new Set(['description', 'address', 'preferredDate', 'preferredTime', 'paymentMethod'])
  for (const field of REQUEST_EDITABLE) {
    if (lockedFields.has(field)) continue
    if (req.body[field] === undefined) continue
    if (customerFields.has(field) && !isCustomer && !isAdmin) {
      return res.status(403).json({ error: 'تفاصيل الطلب بيعدّلها صاحب الطلب بس.' })
    }
    request[field] = req.body[field]
  }
  await saveDB(db)
  res.json(request)
})

app.post('/api/requests/:id/broadcast', async (req, res) => {
  const db = await loadDB()
  const user = authGuard(req, res, db)
  if (!user) return
  if (refuseBannedCaller(req, res, db)) return
  const request = db.requests.find((r) => r.id === req.params.id)
  if (!request) return res.status(404).json({ error: 'الطلب مش موجود' })
  if (requestOwnerId(db, request) !== user.id) {
    return res.status(403).json({ error: 'الطلب ده مش بتاعك.' })
  }
  if (request.status !== 'new' || request.craftsmanId) {
    return res.status(400).json({ error: 'طلب عروض الأسعار متاح بس للطلبات الجديدة اللي لسه مفيهاش حرفي.' })
  }
  const alreadyQuoted = new Set()
  for (const q of db.quotes) {
    if (q.requestId === request.id) alreadyQuoted.add(q.craftsmanId)
  }
  const matches = []
  for (const c of db.craftsmen) {
    if (c.trade !== request.trade) continue
    if (!c.verified) continue
    if (alreadyQuoted.has(c.id)) continue
    matches.push(c)
  }
  matches.sort((a, b) => {
    const ratingA = craftsmanRating(a.id, db.reviews).average
    const ratingB = craftsmanRating(b.id, db.reviews).average
    if (ratingB !== ratingA) return ratingB - ratingA
    return completedJobsCount(b.id, db.requests) - completedJobsCount(a.id, db.requests)
  })
  const notified = []
  for (const c of matches.slice(0, QUOTE_BROADCAST_LIMIT)) {
    addNotification(db, userIdOfCraftsman(db, c.id), 'quote_request', request.id)
    notified.push(c.id)
  }
  request.broadcastAt = new Date().toISOString()
  await saveDB(db)
  res.json({ notified })
})

app.post('/api/requests/:id/quotes', async (req, res) => {
  const db = await loadDB()
  const user = authGuard(req, res, db)
  if (!user) return
  if (refuseBannedCaller(req, res, db)) return
  const request = db.requests.find((r) => r.id === req.params.id)
  if (!request) return res.status(404).json({ error: 'الطلب مش موجود' })
  if (!user.craftsmanId) {
    return res.status(403).json({ error: 'عروض الأسعار للحرفيين بس.' })
  }
  if (request.status !== 'new' || request.craftsmanId) {
    return res.status(400).json({ error: 'الطلب ده مبقاش مفتوح لعروض الأسعار.' })
  }
  const check = acceptChecks(db, request, { price: req.body.price, craftsmanId: user.craftsmanId })
  if (!check.ok) return res.status(check.status).json({ error: check.error })
  if (req.body.note !== undefined && typeof req.body.note !== 'string') {
    return res.status(400).json({ error: 'الملاحظة لازم تكون نص.' })
  }
  const existing = db.quotes.find(
    (q) => q.requestId === request.id && q.craftsmanId === check.craftsmanId,
  )
  if (existing) {
    return res.status(400).json({ error: 'بعت عرض سعر للطلب ده قبل كده.' })
  }
  const now = new Date()
  const quote = {
    id: newId('quote'),
    requestId: request.id,
    craftsmanId: check.craftsmanId,
    price: check.price,
    note: req.body.note ? req.body.note.trim() : '',
    status: 'pending',
    expiresAt: new Date(now.getTime() + QUOTE_TTL_MS).toISOString(),
    createdAt: now.toISOString(),
  }
  db.quotes.unshift(quote)
  addNotification(db, requestOwnerId(db, request), 'quote_received', request.id)
  await saveDB(db)
  res.status(201).json(enrichQuote(db, quote, now))
})

app.get('/api/requests/:id/quotes', async (req, res) => {
  const db = await loadDB()
  const user = authGuard(req, res, db)
  if (!user) return
  if (refuseBannedCaller(req, res, db)) return
  const request = db.requests.find((r) => r.id === req.params.id)
  if (!request) return res.status(404).json({ error: 'الطلب مش موجود' })
  const now = new Date()
  let list = null
  if (requestOwnerId(db, request) === user.id) {
    list = db.quotes.filter((q) => q.requestId === request.id)
  } else if (user.craftsmanId) {
    list = db.quotes.filter(
      (q) => q.requestId === request.id && q.craftsmanId === user.craftsmanId,
    )
  }
  if (list === null) return res.status(404).json({ error: 'الطلب مش موجود' })
  list.sort((a, b) => a.price - b.price)
  res.json(list.map((q) => enrichQuote(db, q, now)))
})

app.post('/api/requests/:id/quotes/:quoteId/accept', async (req, res) => {
  const db = await loadDB()
  const user = authGuard(req, res, db)
  if (!user) return
  if (refuseBannedCaller(req, res, db)) return
  const request = db.requests.find((r) => r.id === req.params.id)
  if (!request) return res.status(404).json({ error: 'الطلب مش موجود' })
  if (requestOwnerId(db, request) !== user.id) {
    return res.status(403).json({ error: 'الطلب ده مش بتاعك.' })
  }
  const quote = db.quotes.find(
    (q) => q.id === req.params.quoteId && q.requestId === request.id,
  )
  if (!quote) return res.status(404).json({ error: 'عرض السعر مش موجود' })
  if (request.status !== 'new') {
    return res.status(400).json({ error: 'الطلب ده مبقاش مفتوح.' })
  }
  if (quote.status !== 'pending' || quoteDisplayStatus(quote, new Date()) === 'expired') {
    return res.status(400).json({ error: 'عرض السعر ده مش متاح للقبول — ممكن يكون منتهي أو اتقرر عليه قبل كده.' })
  }
  request.craftsmanId = quote.craftsmanId
  request.price = quote.price
  request.status = 'accepted'
  request.autoAssigned = false
  quote.status = 'accepted'
  for (const other of db.quotes) {
    if (other.requestId === request.id && other.id !== quote.id && other.status === 'pending') {
      other.status = 'rejected'
    }
  }
  addNotification(db, userIdOfCraftsman(db, quote.craftsmanId), 'quote_accepted', request.id)
  await saveDB(db)
  res.json({ request, quote: enrichQuote(db, quote, new Date()) })
})

app.post('/api/requests/:id/quotes/:quoteId/reject', async (req, res) => {
  const db = await loadDB()
  const user = authGuard(req, res, db)
  if (!user) return
  if (refuseBannedCaller(req, res, db)) return
  const request = db.requests.find((r) => r.id === req.params.id)
  if (!request) return res.status(404).json({ error: 'الطلب مش موجود' })
  if (requestOwnerId(db, request) !== user.id) {
    return res.status(403).json({ error: 'الطلب ده مش بتاعك.' })
  }
  const quote = db.quotes.find(
    (q) => q.id === req.params.quoteId && q.requestId === request.id,
  )
  if (!quote) return res.status(404).json({ error: 'عرض السعر مش موجود' })
  if (quote.status !== 'pending' || quoteDisplayStatus(quote, new Date()) === 'expired') {
    return res.status(400).json({ error: 'عرض السعر ده مش متاح للرفض — ممكن يكون منتهي أو اتقرر عليه قبل كده.' })
  }
  quote.status = 'rejected'
  await saveDB(db)
  res.json(enrichQuote(db, quote, new Date()))
})

app.get('/api/requests/:id/suggestions', async (req, res) => {
  const db = await loadDB()
  const user = authGuard(req, res, db)
  if (!user) return
  if (refuseBannedCaller(req, res, db)) return
  const request = db.requests.find((r) => r.id === req.params.id)
  if (!request) return res.status(404).json({ error: 'الطلب مش موجود' })
  if (requestOwnerId(db, request) !== user.id) {
    return res.status(404).json({ error: 'الطلب مش موجود' })
  }
  res.json({ suggestions: suggestionsFor(db, request) })
})

app.post('/api/requests/:id/auto-assign', async (req, res) => {
  const db = await loadDB()
  const user = authGuard(req, res, db)
  if (!user) return
  if (refuseBannedCaller(req, res, db)) return
  const request = db.requests.find((r) => r.id === req.params.id)
  if (!request) return res.status(404).json({ error: 'الطلب مش موجود' })
  if (requestOwnerId(db, request) !== user.id) {
    return res.status(403).json({ error: 'الطلب ده مش بتاعك.' })
  }
  if (request.status !== 'new' || request.craftsmanId) {
    return res.status(400).json({ error: 'التعيين التلقائي متاح بس للطلبات الجديدة اللي لسه مفيهاش حرفي.' })
  }
  if (!request.urgent) {
    return res.status(400).json({ error: 'التعيين التلقائي للطلبات المستعجلة بس.' })
  }
  const ranked = suggestionsFor(db, request)
  const winner = ranked.find((entry) => entry.craftsman.availableNow)
  if (!winner) {
    return res.status(409).json({
      error: 'مفيش حرفي متاح دلوقتي — اختار واحد من الترشيحات بنفسك.',
      suggestions: ranked,
    })
  }
  request.craftsmanId = winner.craftsman.id
  request.autoAssigned = true
  addNotification(db, userIdOfCraftsman(db, winner.craftsman.id), 'auto_assigned', request.id)
  await saveDB(db)
  res.json(request)
})

app.post('/api/requests/:id/tracking/start', async (req, res) => {
  const db = await loadDB()
  const user = authGuard(req, res, db)
  if (!user) return
  if (refuseBannedCaller(req, res, db)) return
  const request = db.requests.find((r) => r.id === req.params.id)
  if (!request) return res.status(404).json({ error: 'الطلب مش موجود' })
  if (!user.craftsmanId || user.craftsmanId !== request.craftsmanId) {
    return res.status(403).json({ error: 'التتبّع للحرفي المعيّن على الطلب بس.' })
  }
  if (request.status !== 'accepted' || (request.trackingStatus || 'none') !== 'none') {
    return res.status(400).json({ error: 'التتبّع بيبدأ بس والطلب مقبول ولسه مبدأش تتبّعه.' })
  }
  let etaMinutes = 30
  if (req.body.etaMinutes !== undefined) {
    etaMinutes = Number(req.body.etaMinutes)
    if (!Number.isInteger(etaMinutes) || etaMinutes < 5 || etaMinutes > 120) {
      return res.status(400).json({ error: 'الوقت المتوقع للوصول لازم يكون من 5 لـ 120 دقيقة.' })
    }
  }
  request.trackingStatus = 'on_my_way'
  request.trackingStartedAt = new Date().toISOString()
  request.trackingEtaMinutes = etaMinutes
  addNotification(db, requestOwnerId(db, request), 'craftsman_on_way', request.id)
  await saveDB(db)
  res.json(request)
})

app.post('/api/requests/:id/tracking/arrive', async (req, res) => {
  const db = await loadDB()
  const user = authGuard(req, res, db)
  if (!user) return
  if (refuseBannedCaller(req, res, db)) return
  const request = db.requests.find((r) => r.id === req.params.id)
  if (!request) return res.status(404).json({ error: 'الطلب مش موجود' })
  if (!user.craftsmanId || user.craftsmanId !== request.craftsmanId) {
    return res.status(403).json({ error: 'التتبّع للحرفي المعيّن على الطلب بس.' })
  }
  if (request.status !== 'accepted' || request.trackingStatus !== 'on_my_way') {
    return res.status(400).json({ error: 'مينفعش تأكّد الوصول قبل ما تبدأ التتبّع.' })
  }
  request.trackingStatus = 'arrived'
  addNotification(db, requestOwnerId(db, request), 'craftsman_arrived', request.id)
  await saveDB(db)
  res.json(request)
})

app.get('/api/quotes/open', async (req, res) => {
  const db = await loadDB()
  const user = authGuard(req, res, db)
  if (!user) return
  if (refuseBannedCaller(req, res, db)) return
  if (!user.craftsmanId) {
    return res.status(403).json({ error: 'القايمة دي للحرفيين بس.' })
  }
  const craftsman = db.craftsmen.find((c) => c.id === user.craftsmanId)
  if (!craftsman) {
    return res.status(403).json({ error: 'مفيش سجل حرفي مرتبط بحسابك.' })
  }
  const now = new Date()
  const list = []
  for (const r of db.requests) {
    if (r.status !== 'new') continue
    if (r.craftsmanId) continue
    if (!r.broadcastAt) continue
    if (r.trade !== craftsman.trade) continue
    const mine = db.quotes.find(
      (q) => q.requestId === r.id && q.craftsmanId === craftsman.id,
    )
    list.push({ ...publicRequest(r), myQuote: mine ? enrichQuote(db, mine, now) : null })
  }
  res.json({ requests: list })
})

// ملاحظة: الدفع هنا محاكاة (بيتسجل paid من غير بوابة دفع حقيقية).
// لو المشروع هيستقبل فلوس فعلًا، لازم يتحوّل لـ Paymob/Fawry وميتمدش على المسار ده.
app.post('/api/requests/:id/pay', async (req, res) => {
  const db = await loadDB()
  const caller = authGuard(req, res, db)
  if (!caller) return
  const request = db.requests.find((r) => r.id === req.params.id)
  if (!request) return res.status(404).json({ error: 'الطلب مش موجود' })
  const requestCustomerId = requestOwnerId(db, request)
  if (requestCustomerId !== caller.id && !hasAdminPermission(caller, 'requests')) {
    return res.status(403).json({ error: 'الدفع بيتعمل من صاحب الطلب بس.' })
  }
  const customer = db.users.find((u) => u.id === requestCustomerId)
  if (refuseBanned(res, customer)) return
  if (request.status !== 'accepted') {
    return res.status(400).json({ error: 'الدفع متاح بس بعد ما الحرفي يقبل الطلب بسعر.' })
  }
  if (request.paymentStatus !== 'unpaid') {
    return res.status(400).json({ error: 'الطلب ده اتدفع قبل كده.' })
  }

  let percent = 0
  let couponCode = null
  const code = req.body.couponCode
  if (code) {
    const coupon = db.coupons.find((c) => c.code === code)
    if (!coupon || !coupon.active) {
      return res.status(400).json({ error: 'كود الخصم مش صحيح أو منتهي.' })
    }
    percent = coupon.percent
    couponCode = coupon.code
  }

  const amounts = paymentBreakdown(request.price, percent)

  request.paymentMethod = req.body.paymentMethod || request.paymentMethod || 'cash'
  request.paymentStatus = 'paid'
  request.couponCode = couponCode
  request.discount = amounts.discount
  request.commission = amounts.commission
  request.payout = amounts.payout

  addNotification(db, userIdOfCraftsman(db, request.craftsmanId), 'payment_received', request.id)
  await saveDB(db)
  res.json(request)
})

app.post('/api/requests/:id/client-rating', async (req, res) => {
  const { rating, comment } = req.body
  if (!rating || rating < 1 || rating > 5) {
    return res.status(400).json({ error: 'التقييم لازم يكون من 1 لـ 5 نجوم.' })
  }
  const db = await loadDB()
  const caller = authGuard(req, res, db)
  if (!caller) return
  const request = db.requests.find((r) => r.id === req.params.id)
  if (!request) return res.status(404).json({ error: 'الطلب مش موجود' })
  if (!caller.craftsmanId || caller.craftsmanId !== request.craftsmanId) {
    return res.status(403).json({ error: 'تقييم العميل بيكتبه الحرفي صاحب الطلب بس.' })
  }
  const craftsmanAccount = db.users.find((u) => u.id === userIdOfCraftsman(db, request.craftsmanId))
  if (refuseBanned(res, craftsmanAccount)) return
  if (request.status !== 'done') {
    return res.status(400).json({ error: 'تقييم العميل متاح بس بعد انتهاء الشغلانة.' })
  }
  if (request.clientRating) {
    return res.status(400).json({ error: 'العميل اتقيّم قبل كده في الطلب ده.' })
  }
  request.clientRating = { rating: Number(rating), comment: comment || '' }
  await saveDB(db)
  res.json(request)
})

app.post(
  '/api/requests/:id/photos',
  requestPhotoUpload.array('photos', MAX_REQUEST_PHOTOS),
  async (req, res) => {
    const db = await loadDB()
    const caller = requestUser(req, db)
    if (!caller || caller.banned) {
      removeUploadedFiles(req.files)
      if (caller) refuseBanned(res, caller)
      else res.status(401).json({ error: 'لازم تسجّل دخول الأول.' })
      return
    }
    if (refuseUnverified(res, caller)) {
      removeUploadedFiles(req.files)
      return
    }
    const request = db.requests.find((r) => r.id === req.params.id)
    if (!request) {
      removeUploadedFiles(req.files)
      return res.status(404).json({ error: 'الطلب مش موجود' })
    }
    if (requestOwnerId(db, request) !== caller.id) {
      removeUploadedFiles(req.files)
      return res.status(403).json({ error: 'صور المشكلة بيضيفها صاحب الطلب بس.' })
    }
    if (request.status !== 'new') {
      removeUploadedFiles(req.files)
      return res.status(400).json({ error: 'صور المشكلة بتتضاف والطلب لسه جديد بس.' })
    }
    const files = req.files || []
    if (files.length === 0) {
      return res.status(400).json({ error: 'مفيش ملف مرفوع.' })
    }
    if (!finalizeImages(files)) {
      removeUploadedFiles(files)
      return res.status(400).json({ error: 'الملفات لازم تكون صور حقيقية (JPEG أو PNG أو WebP).' })
    }
    const existing = request.photos || []
    if (existing.length + files.length > MAX_REQUEST_PHOTOS) {
      removeUploadedFiles(files)
      return res.status(400).json({ error: 'أقصى عدد لصور الطلب 5 صور.' })
    }
    request.photos = existing.concat(
      files.map((file) => '/uploads/requests/' + request.id + '/' + file.filename),
    )
    await saveDB(db)
    res.json(request)
  },
)

app.post(
  '/api/requests/:id/completion-photos',
  requestPhotoUpload.array('photos', MAX_REQUEST_PHOTOS),
  async (req, res) => {
    const db = await loadDB()
    if (refuseBannedCaller(req, res, db)) {
      removeUploadedFiles(req.files)
      return
    }
    if (refuseUnverified(res, requestUser(req, db))) {
      removeUploadedFiles(req.files)
      return
    }
    const request = db.requests.find((r) => r.id === req.params.id)
    if (!request) {
      removeUploadedFiles(req.files)
      return res.status(404).json({ error: 'الطلب مش موجود' })
    }
    const caller = requestUser(req, db)
    if (!caller || caller.craftsmanId !== request.craftsmanId) {
      removeUploadedFiles(req.files)
      return res.status(403).json({ error: 'صور انتهاء الشغل بيضيفها حرفي الطلب بس.' })
    }
    if (request.status !== 'in_progress' && request.status !== 'done') {
      removeUploadedFiles(req.files)
      return res.status(400).json({ error: 'صور انتهاء الشغل بتتضاف والشغل جاري أو خلص بس.' })
    }
    const files = req.files || []
    if (files.length === 0) {
      return res.status(400).json({ error: 'مفيش ملف مرفوع.' })
    }
    if (!finalizeImages(files)) {
      removeUploadedFiles(files)
      return res.status(400).json({ error: 'الملفات لازم تكون صور حقيقية (JPEG أو PNG أو WebP).' })
    }
    const existing = request.completionPhotos || []
    if (existing.length + files.length > MAX_REQUEST_PHOTOS) {
      removeUploadedFiles(files)
      return res.status(400).json({ error: 'أقصى عدد لصور انتهاء الشغل 5 صور.' })
    }
    request.completionPhotos = existing.concat(
      files.map((file) => '/uploads/requests/' + request.id + '/' + file.filename),
    )
    await saveDB(db)
    res.json(request)
  },
)

app.get('/api/reviews', async (req, res) => {
  const db = await loadDB()
  const { craftsmanId, requestId } = req.query
  let list = db.reviews
  if (craftsmanId) list = list.filter((r) => r.craftsmanId === craftsmanId)
  if (requestId) list = list.filter((r) => r.requestId === requestId)
  const withVerified = list.map((review) => {
    const linked = db.requests.find((r) => r.id === review.requestId)
    return { ...review, verifiedJob: !!linked && linked.status === 'done' }
  })
  res.json(withVerified)
})

app.post('/api/reviews', async (req, res) => {
  const { requestId, craftsmanId, customerName, rating, comment, dimensions } = req.body
  if (!rating || rating < 1 || rating > 5) {
    return res.status(400).json({ error: 'التقييم لازم يكون من 1 لـ 5 نجوم.' })
  }
  let cleanDimensions = null
  if (dimensions !== undefined && dimensions !== null) {
    if (typeof dimensions !== 'object' || Array.isArray(dimensions)) {
      return res.status(400).json({ error: 'درجات التفاصيل لازم تكون أرقام من 1 لـ 5.' })
    }
    cleanDimensions = {}
    for (const key of ['tidiness', 'reliability', 'courtesy', 'quality']) {
      const value = dimensions[key]
      if (value === undefined || value === null) continue
      if (typeof value !== 'number' || value < 1 || value > 5) {
        return res.status(400).json({ error: 'درجات التفاصيل لازم تكون أرقام من 1 لـ 5.' })
      }
      cleanDimensions[key] = value
    }
    if (Object.keys(cleanDimensions).length === 0) cleanDimensions = null
  }
  const db = await loadDB()
  const caller = authGuard(req, res, db)
  if (!caller) return
  const request = db.requests.find((r) => r.id === requestId)
  if (!request) return res.status(404).json({ error: 'الطلب مش موجود.' })
  if (requestOwnerId(db, request) !== caller.id) {
    return res.status(403).json({ error: 'التقييم بيتكتب من صاحب الطلب بس.' })
  }
  const customer = db.users.find((u) => u.id === requestOwnerId(db, request))
  if (refuseBanned(res, customer)) return
  if (request.status !== 'done') {
    return res.status(400).json({ error: 'التقييم متاح بس بعد انتهاء الشغلانة.' })
  }
  if (request.craftsmanId !== craftsmanId) {
    return res.status(400).json({ error: 'الحرفي مش مطابق للطلب ده.' })
  }
  const alreadyReviewed = db.reviews.some((r) => r.requestId === requestId)
  if (alreadyReviewed) {
    return res.status(400).json({ error: 'الطلب ده اتقيّم قبل كده.' })
  }
  const review = {
    id: newId('rev'),
    requestId,
    craftsmanId,
    customerName: customerName || request.customerName || '',
    rating: Number(rating),
    comment: comment || '',
    createdAt: new Date().toISOString(),
  }
  if (cleanDimensions) review.dimensions = cleanDimensions
  db.reviews.unshift(review)
  await saveDB(db)
  res.status(201).json(review)
})

app.get('/api/requests/:id/messages', async (req, res) => {
  const db = await loadDB()
  const caller = authGuard(req, res, db)
  if (!caller) return
  const request = db.requests.find((r) => r.id === req.params.id)
  if (!request) return res.status(404).json({ error: 'الطلب مش موجود' })
  if (!isRequestParty(db, caller, request) && !hasAdminPermission(caller, 'chats')) {
    return res.status(403).json({ error: 'الشات ده بين صاحب الطلب والحرفي بس.' })
  }
  if (!chatAvailable(request)) {
    return res.status(403).json({ error: 'الشات بيتفتح بعد ما الحرفي يقبل الطلب.' })
  }
  const thread = db.messages.filter((m) => m.requestId === request.id)
  res.json(thread)
})

app.post('/api/requests/:id/messages', async (req, res) => {
  const { text } = req.body
  if (!text || !text.trim()) {
    return res.status(400).json({ error: 'ابعت نص الرسالة.' })
  }
  const db = await loadDB()
  const caller = authGuard(req, res, db)
  if (!caller) return
  // المرسل هو صاحب الجلسة دايمًا — مينفعش تبعت رسالة باسم حد تاني.
  const senderId = caller.id
  const request = db.requests.find((r) => r.id === req.params.id)
  if (!request) return res.status(404).json({ error: 'الطلب مش موجود' })
  if (!chatAvailable(request)) {
    return res.status(403).json({ error: 'الشات بيتفتح بعد ما الحرفي يقبل الطلب.' })
  }
  const sender = db.users.find((u) => u.id === senderId)
  if (!sender) return res.status(404).json({ error: 'المرسل مش موجود.' })
  const isCustomer = requestOwnerId(db, request) === senderId
  const isCraftsman = sender.craftsmanId && sender.craftsmanId === request.craftsmanId
  if (!isCustomer && !isCraftsman) {
    return res.status(403).json({ error: 'انت مش طرف في الطلب ده.' })
  }
  const message = {
    id: newId('msg'),
    requestId: request.id,
    senderId,
    senderRole: isCustomer ? 'client' : 'craftsman',
    text: text.trim(),
    createdAt: new Date().toISOString(),
  }
  db.messages.push(message)
  let otherId = requestOwnerId(db, request)
  if (isCustomer) otherId = userIdOfCraftsman(db, request.craftsmanId)
  addNotification(db, otherId, 'new_message', request.id)
  await saveDB(db)
  res.status(201).json(message)
})

app.post('/api/complaints', async (req, res) => {
  const { requestId, text } = req.body
  if (!requestId || !text || !text.trim()) {
    return res.status(400).json({ error: 'ابعت رقم الطلب ونص الشكوى.' })
  }
  const db = await loadDB()
  const caller = authGuard(req, res, db)
  if (!caller) return
  const request = db.requests.find((r) => r.id === requestId)
  if (!request) return res.status(404).json({ error: 'الطلب مش موجود.' })
  if (!isRequestParty(db, caller, request)) {
    return res.status(403).json({ error: 'الشكوى بتتعمل من صاحب الطلب أو الحرفي بس.' })
  }
  const withinWarranty =
    request.status === 'done' &&
    request.warrantyUntil &&
    new Date(request.warrantyUntil) >= new Date()
  const ongoing = ['accepted', 'in_progress'].includes(request.status)
  if (!ongoing && !withinWarranty) {
    return res.status(400).json({ error: 'الشكوى متاحة للطلبات الجارية أو اللي لسه في الضمان.' })
  }
  const complaint = {
    id: newId('comp'),
    requestId,
    customerId: requestOwnerId(db, request) || caller.id,
    customerName: request.customerName || '',
    text: text.trim(),
    status: 'open',
    createdAt: new Date().toISOString(),
  }
  db.complaints.unshift(complaint)
  await saveDB(db)
  res.status(201).json(complaint)
})

app.get('/api/admin/complaints', async (req, res) => {
  const db = await loadDB()
  const caller = adminGuard(req, res, db, 'requests')
  if (!caller) return
  const visible = []
  for (const complaint of db.complaints) {
    if (isRoot(caller)) {
      visible.push(complaint)
      continue
    }
    const customer = db.users.find((u) => u.id === complaint.customerId)
    if (!isRoot(customer)) visible.push(complaint)
  }
  res.json(visible)
})

app.patch('/api/admin/complaints/:id', async (req, res) => {
  const db = await loadDB()
  const caller = adminGuard(req, res, db, 'requests')
  if (!caller) return
  const complaint = db.complaints.find((c) => c.id === req.params.id)
  if (!complaint) return res.status(404).json({ error: 'الشكوى مش موجودة' })
  const customer = db.users.find((u) => u.id === complaint.customerId)
  if (!isRoot(caller) && isRoot(customer)) {
    return res.status(403).json({ error: 'شكاوى السوبر أدمن مش متاحة ليك.' })
  }
  if (req.body.status !== 'resolved') {
    return res.status(400).json({ error: 'الحالة المسموحة هي resolved بس.' })
  }
  complaint.status = 'resolved'
  await saveDB(db)
  res.json(complaint)
})

app.get('/api/admin/chats', async (req, res) => {
  const db = await loadDB()
  const caller = adminGuard(req, res, db, 'chats')
  if (!caller) return
  const withMessages = []
  for (const r of db.requests) {
    const hasChat = db.messages.some((m) => m.requestId === r.id)
    if (hasChat) withMessages.push(r)
  }
  let visible = withMessages
  if (!isRoot(caller)) visible = visible.filter((r) => !requestTouchesRoot(db, r))
  const list = visible.map((r) => chatOverview(db, r))
  list.sort((a, b) => new Date(b.lastMessage.createdAt) - new Date(a.lastMessage.createdAt))
  res.json(list)
})

app.get('/api/admin/chats/:requestId', async (req, res) => {
  const db = await loadDB()
  const caller = adminGuard(req, res, db, 'chats')
  if (!caller) return
  const request = db.requests.find((r) => r.id === req.params.requestId)
  if (!request) return res.status(404).json({ error: 'المحادثة مش موجودة' })
  if (!isRoot(caller) && requestTouchesRoot(db, request)) {
    return res.status(403).json({ error: 'المحادثة دي مش متاحة ليك.' })
  }
  const messages = []
  for (const m of db.messages) {
    if (m.requestId !== request.id) continue
    const senderName =
      m.senderRole === 'craftsman'
        ? craftsmanName(db, request.craftsmanId)
        : request.customerName
    messages.push({
      id: m.id,
      senderRole: m.senderRole,
      senderName,
      text: m.text,
      createdAt: m.createdAt,
    })
  }
  res.json({ request: chatOverview(db, request), messages })
})

app.get('/api/notifications', async (req, res) => {
  const db = await loadDB()
  const caller = authGuard(req, res, db)
  if (!caller) return
  // الإشعارات بتاعة صاحب الجلسة بس — أي userId في الرابط بيتجاهل.
  const mine = db.notifications.filter((n) => n.userId === caller.id)
  res.json(mine)
})

app.patch('/api/notifications/:id/read', async (req, res) => {
  const db = await loadDB()
  const caller = authGuard(req, res, db)
  if (!caller) return
  const notification = db.notifications.find((n) => n.id === req.params.id)
  if (!notification) return res.status(404).json({ error: 'الإشعار مش موجود' })
  if (notification.userId !== caller.id) {
    return res.status(403).json({ error: 'الإشعار ده مش بتاعك.' })
  }
  const owner = db.users.find((u) => u.id === notification.userId)
  if (refuseBanned(res, owner)) return
  notification.read = true
  await saveDB(db)
  res.json(notification)
})

app.post('/api/notifications/read-all', async (req, res) => {
  const db = await loadDB()
  const caller = authGuard(req, res, db)
  if (!caller) return
  for (const n of db.notifications) {
    if (n.userId === caller.id) n.read = true
  }
  await saveDB(db)
  res.json({ ok: true })
})

app.get('/api/admin/coupons', async (req, res) => {
  const db = await loadDB()
  if (!adminGuard(req, res, db)) return
  res.json(db.coupons)
})

app.post('/api/admin/coupons', async (req, res) => {
  const db = await loadDB()
  if (!adminGuard(req, res, db, 'requests')) return
  const { code, percent } = req.body
  if (!code || !percent || percent <= 0 || percent > 100) {
    return res.status(400).json({ error: 'ابعت كود ونسبة خصم بين 1 و 100.' })
  }
  const exists = db.coupons.some((c) => c.code === code)
  if (exists) {
    return res.status(400).json({ error: 'الكود ده موجود قبل كده.' })
  }
  const coupon = {
    id: newId('coupon'),
    code,
    percent: Number(percent),
    active: true,
    createdAt: new Date().toISOString(),
  }
  db.coupons.unshift(coupon)
  await saveDB(db)
  res.status(201).json(coupon)
})

app.patch('/api/admin/coupons/:id', async (req, res) => {
  const db = await loadDB()
  if (!adminGuard(req, res, db, 'requests')) return
  const coupon = db.coupons.find((c) => c.id === req.params.id)
  if (!coupon) return res.status(404).json({ error: 'الكوبون مش موجود' })
  if (req.body.active !== undefined) coupon.active = Boolean(req.body.active)
  if (req.body.percent !== undefined) coupon.percent = Number(req.body.percent)
  await saveDB(db)
  res.json(coupon)
})

app.delete('/api/admin/coupons/:id', async (req, res) => {
  const db = await loadDB()
  if (!adminGuard(req, res, db, 'requests')) return
  const index = db.coupons.findIndex((c) => c.id === req.params.id)
  if (index === -1) return res.status(404).json({ error: 'الكوبون مش موجود' })
  db.coupons.splice(index, 1)
  await saveDB(db)
  res.json({ ok: true })
})

app.get('/api/coupons/validate', async (req, res) => {
  const db = await loadDB()
  const coupon = db.coupons.find((c) => c.code === req.query.code)
  if (!coupon || !coupon.active) return res.json({ valid: false })
  res.json({ valid: true, percent: coupon.percent })
})

app.post('/api/users/:id/favorites', async (req, res) => {
  const db = await loadDB()
  const caller = authGuard(req, res, db)
  if (!caller) return
  if (caller.id !== req.params.id) {
    return res.status(403).json({ error: 'المفضلة بتاعتك انت بس.' })
  }
  const user = db.users.find((u) => u.id === req.params.id)
  if (!user) return res.status(404).json({ error: 'المستخدم مش موجود' })
  const { craftsmanId } = req.body
  const exists = db.craftsmen.some((c) => c.id === craftsmanId)
  if (!exists) {
    return res.status(404).json({ error: 'الحرفي مش موجود' })
  }
  if (!user.favorites) user.favorites = []
  if (!user.favorites.includes(craftsmanId)) user.favorites.push(craftsmanId)
  await saveDB(db)
  res.json(safeUser(user))
})

app.delete('/api/users/:id/favorites/:craftsmanId', async (req, res) => {
  const db = await loadDB()
  const caller = authGuard(req, res, db)
  if (!caller) return
  if (caller.id !== req.params.id) {
    return res.status(403).json({ error: 'المفضلة بتاعتك انت بس.' })
  }
  const user = db.users.find((u) => u.id === req.params.id)
  if (!user) return res.status(404).json({ error: 'المستخدم مش موجود' })
  const kept = (user.favorites || []).filter((id) => id !== req.params.craftsmanId)
  user.favorites = kept
  await saveDB(db)
  res.json(safeUser(user))
})

app.get('/api/home-profiles', async (req, res) => {
  const db = await loadDB()
  const user = authGuard(req, res, db)
  if (!user) return
  if (refuseBannedCaller(req, res, db)) return
  if (user.role !== 'client') {
    return res.status(403).json({ error: 'الخدمة دي للعملاء بس.' })
  }
  const now = new Date()
  const mine = db.homeProfiles.filter((p) => p.userId === user.id)
  res.json(mine.map((p) => enrichHomeProfile(p, now)))
})

app.post('/api/home-profiles', async (req, res) => {
  const db = await loadDB()
  const user = authGuard(req, res, db)
  if (!user) return
  if (refuseBannedCaller(req, res, db)) return
  if (user.role !== 'client') {
    return res.status(403).json({ error: 'الخدمة دي للعملاء بس.' })
  }
  const name = req.body.name ? String(req.body.name).trim() : ''
  if (!name) return res.status(400).json({ error: 'اسم الملف مطلوب.' })
  const inputs = req.body.items === undefined ? [] : req.body.items
  const itemsError = validateHomeItems(inputs)
  if (itemsError) return res.status(400).json({ error: itemsError })
  const profile = {
    id: newId('home'),
    userId: user.id,
    name,
    items: inputs.map((input) => buildHomeItem(input, null)),
  }
  db.homeProfiles.unshift(profile)
  await saveDB(db)
  res.status(201).json(enrichHomeProfile(profile, new Date()))
})

app.patch('/api/home-profiles/:id', async (req, res) => {
  const db = await loadDB()
  const user = authGuard(req, res, db)
  if (!user) return
  if (refuseBannedCaller(req, res, db)) return
  if (user.role !== 'client') {
    return res.status(403).json({ error: 'الخدمة دي للعملاء بس.' })
  }
  const profile = ownHomeProfile(db, user, req.params.id, res)
  if (!profile) return
  if (req.body.name !== undefined) {
    const name = String(req.body.name).trim()
    if (!name) return res.status(400).json({ error: 'اسم الملف مطلوب.' })
    profile.name = name
  }
  if (req.body.items !== undefined) {
    const itemsError = validateHomeItems(req.body.items)
    if (itemsError) return res.status(400).json({ error: itemsError })
    profile.items = rebuildHomeItems(profile.items, req.body.items)
  }
  await saveDB(db)
  res.json(enrichHomeProfile(profile, new Date()))
})

app.delete('/api/home-profiles/:id', async (req, res) => {
  const db = await loadDB()
  const user = authGuard(req, res, db)
  if (!user) return
  if (refuseBannedCaller(req, res, db)) return
  if (user.role !== 'client') {
    return res.status(403).json({ error: 'الخدمة دي للعملاء بس.' })
  }
  const index = db.homeProfiles.findIndex((p) => p.id === req.params.id && p.userId === user.id)
  if (index === -1) return res.status(404).json({ error: 'ملف البيت مش موجود' })
  db.homeProfiles.splice(index, 1)
  await saveDB(db)
  res.json({ ok: true })
})

app.post('/api/home-profiles/:id/reminders', async (req, res) => {
  const db = await loadDB()
  const user = authGuard(req, res, db)
  if (!user) return
  if (refuseBannedCaller(req, res, db)) return
  if (user.role !== 'client') {
    return res.status(403).json({ error: 'الخدمة دي للعملاء بس.' })
  }
  const profile = ownHomeProfile(db, user, req.params.id, res)
  if (!profile) return
  const now = new Date()
  const due = []
  for (const item of profile.items) {
    const status = itemStatus(item, now)
    const hint = seasonalHint(item, now)
    const needsReminder =
      status === 'overdue' || status === 'dueSoon' || status === 'noDate' || hint !== null
    if (!needsReminder) continue
    if (item.lastReminderAt) {
      const last = new Date(item.lastReminderAt).getTime()
      if (Date.now() - last < REMINDER_COOLDOWN_MS) continue
    }
    addNotification(db, user.id, 'maintenance_due', null)
    item.lastReminderAt = now.toISOString()
    due.push(item.id)
  }
  await saveDB(db)
  res.json({ sent: due.length, due })
})

app.post('/api/home-profiles/:id/items/:itemId/service-done', async (req, res) => {
  const db = await loadDB()
  const user = authGuard(req, res, db)
  if (!user) return
  if (refuseBannedCaller(req, res, db)) return
  if (user.role !== 'client') {
    return res.status(403).json({ error: 'الخدمة دي للعملاء بس.' })
  }
  const profile = ownHomeProfile(db, user, req.params.id, res)
  if (!profile) return
  const item = profile.items.find((i) => i.id === req.params.itemId)
  if (!item) return res.status(404).json({ error: 'الجهاز مش موجود' })
  item.lastServiceDate = dateOnlyText(new Date())
  item.lastReminderAt = null
  await saveDB(db)
  res.json(enrichHomeProfile(profile, new Date()))
})

app.post('/api/support', async (req, res) => {
  const { name, contact, message } = req.body
  if (!name || !contact || !message) {
    return res.status(400).json({ error: 'ابعت الاسم وطريقة التواصل والرسالة.' })
  }
  const db = await loadDB()
  const sender = requestUser(req, db)
  const ticket = {
    id: newId('sup'),
    name,
    contact,
    message,
    userId: sender ? sender.id : null,
    status: 'open',
    createdAt: new Date().toISOString(),
  }
  db.support.unshift(ticket)
  await saveDB(db)
  res.status(201).json(ticket)
})

app.get('/api/admin/support', async (req, res) => {
  const db = await loadDB()
  if (!adminGuard(req, res, db)) return
  const tickets = db.support.map((ticket) => {
    let senderBanned = false
    if (ticket.userId) {
      const sender = db.users.find((u) => u.id === ticket.userId)
      senderBanned = Boolean(sender && sender.banned)
    }
    return { ...ticket, senderBanned }
  })
  res.json(tickets)
})

app.patch('/api/admin/support/:id', async (req, res) => {
  const db = await loadDB()
  if (!adminGuard(req, res, db)) return
  const ticket = db.support.find((s) => s.id === req.params.id)
  if (!ticket) return res.status(404).json({ error: 'رسالة الدعم مش موجودة' })
  if (req.body.status !== 'resolved' && req.body.status !== 'open') {
    return res.status(400).json({ error: 'الحالة لازم تكون open أو resolved.' })
  }
  ticket.status = req.body.status
  await saveDB(db)
  res.json(ticket)
})

app.get('/api/admin/users', async (req, res) => {
  const db = await loadDB()
  const caller = adminGuard(req, res, db, 'users')
  if (!caller) return
  res.json(usersShownTo(db, caller).map(safeUser))
})

app.get('/api/admin/users/:id', async (req, res) => {
  const db = await loadDB()
  const caller = adminGuard(req, res, db, 'users')
  if (!caller) return
  const user = db.users.find((u) => u.id === req.params.id)
  if (!user) return res.status(404).json({ error: 'المستخدم مش موجود' })
  if (isRoot(user) && !isRoot(caller)) {
    return res.status(403).json({ error: 'بيانات السوبر أدمن مش متاحة ليك.' })
  }
  res.json(safeUser(user))
})

app.put('/api/admin/users/:id', async (req, res) => {
  const db = await loadDB()
  const caller = adminGuard(req, res, db, 'users')
  if (!caller) return
  const name = (req.body.name || '').trim()
  if (!name) {
    return res.status(400).json({ error: 'اكتب اسم صحيح الأول.' })
  }
  const user = db.users.find((u) => u.id === req.params.id)
  if (!user) return res.status(404).json({ error: 'المستخدم مش موجود' })
  if (isRoot(user) && !isRoot(caller)) {
    return res.status(403).json({ error: 'بيانات السوبر أدمن مش متاحة ليك.' })
  }
  const email = req.body.email === undefined ? user.email : (req.body.email || '').trim()
  if (!email) {
    return res.status(400).json({ error: 'اكتب إيميل صحيح الأول.' })
  }
  if (db.users.some((u) => u.id !== user.id && u.email === email)) {
    return res.status(400).json({ error: 'الإيميل ده متسجل لحساب تاني.' })
  }
  const phone = req.body.phone === undefined ? user.phone : (req.body.phone || '').trim()
  if (!phone) {
    return res.status(400).json({ error: 'اكتب رقم تليفون صحيح الأول.' })
  }
  if (db.users.some((u) => u.id !== user.id && u.phone === phone)) {
    return res.status(400).json({ error: 'رقم التليفون ده متسجل لحساب تاني.' })
  }
  const area = req.body.area === undefined ? user.area : (req.body.area || '').trim() || null
  user.name = name
  user.email = email
  user.phone = phone
  user.area = area
  if (user.craftsmanId) {
    const craftsman = db.craftsmen.find((c) => c.id === user.craftsmanId)
    if (craftsman) {
      craftsman.name = name
      craftsman.phone = phone
      if (req.body.area !== undefined && area) craftsman.area = area
    }
  }
  await saveDB(db)
  res.json(safeUser(user))
})

app.put('/api/admin/craftsmen/:id', async (req, res) => {
  const db = await loadDB()
  const caller = adminGuard(req, res, db, 'users')
  if (!caller) return
  const craftsman = db.craftsmen.find((c) => c.id === req.params.id)
  if (!craftsman) return res.status(404).json({ error: 'الحرفي مش موجود' })
  const linkedUser = db.users.find((u) => u.craftsmanId === craftsman.id) || null
  if (linkedUser && isRoot(linkedUser) && !isRoot(caller)) {
    return res.status(403).json({ error: 'بيانات السوبر أدمن مش متاحة ليك.' })
  }
  const name = req.body.name === undefined ? craftsman.name : (req.body.name || '').trim()
  if (!name) {
    return res.status(400).json({ error: 'اكتب اسم صحيح الأول.' })
  }
  const area = req.body.area === undefined ? craftsman.area : (req.body.area || '').trim()
  if (!area) {
    return res.status(400).json({ error: 'اكتب منطقة صحيحة الأول.' })
  }
  const trade = req.body.trade === undefined ? craftsman.trade : req.body.trade
  if (!TRADE_IDS.includes(trade)) {
    return res.status(400).json({ error: 'اختار مهنة صحيحة.' })
  }
  const bio = req.body.bio === undefined ? craftsman.bio : (req.body.bio || '').trim()
  const experienceYears = req.body.experienceYears === undefined
    ? craftsman.experienceYears
    : Number(req.body.experienceYears)
  if (!Number.isInteger(experienceYears) || experienceYears < 0 || experienceYears > 60) {
    return res.status(400).json({ error: 'سنين الخبرة لازم تكون رقم من 0 لـ 60.' })
  }
  const email = req.body.email === undefined ? null : (req.body.email || '').trim()
  if (email !== null) {
    if (!email) {
      return res.status(400).json({ error: 'اكتب إيميل صحيح الأول.' })
    }
    if (linkedUser && db.users.some((u) => u.id !== linkedUser.id && u.email === email)) {
      return res.status(400).json({ error: 'الإيميل ده متسجل لحساب تاني.' })
    }
  }
  const phone = req.body.phone === undefined ? craftsman.phone : (req.body.phone || '').trim()
  if (!phone) {
    return res.status(400).json({ error: 'اكتب رقم تليفون صحيح الأول.' })
  }
  if (linkedUser && db.users.some((u) => u.id !== linkedUser.id && u.phone === phone)) {
    return res.status(400).json({ error: 'رقم التليفون ده متسجل لحساب تاني.' })
  }
  craftsman.name = name
  craftsman.area = area
  craftsman.trade = trade
  craftsman.bio = bio
  craftsman.experienceYears = experienceYears
  craftsman.phone = phone
  if (linkedUser) {
    linkedUser.name = name
    linkedUser.phone = phone
    linkedUser.area = area
    if (email !== null) linkedUser.email = email
  }
  await saveDB(db)
  res.json(craftsman)
})

app.post('/api/admin/users/:id/promote', async (req, res) => {
  const db = await loadDB()
  if (!superAdminGuard(req, res, db)) return
  const user = db.users.find((u) => u.id === req.params.id)
  if (!user) return res.status(404).json({ error: 'المستخدم مش موجود' })
  if (user.banned) {
    return res.status(400).json({ error: 'مينفعش ترقّي مستخدم محظور — فك حظره الأول.' })
  }
  if (user.role === 'super_admin') {
    return res.status(400).json({ error: 'المستخدم ده هو السوبر أدمن أصلًا.' })
  }
  if (user.role === 'admin') {
    return res.status(400).json({ error: 'المستخدم ده أدمن أصلًا — عدّل صلاحياته من تبويب الأدمنز.' })
  }
  user.role = 'admin'
  const wanted = req.body.permissions || []
  user.permissions = wanted.filter((p) => PERMISSION_LIST.includes(p))
  await saveDB(db)
  res.json(safeUser(user))
})

app.post('/api/admin/users/:id/demote', async (req, res) => {
  const db = await loadDB()
  if (!superAdminGuard(req, res, db)) return
  const user = db.users.find((u) => u.id === req.params.id)
  if (!user) return res.status(404).json({ error: 'المستخدم مش موجود' })
  if (user.role === 'super_admin') {
    return res.status(400).json({ error: 'مينفعش تنزّل السوبر أدمن — لازم يفضل فيه سوبر أدمن واحد.' })
  }
  if (user.role !== 'admin') {
    return res.status(400).json({ error: 'المستخدم ده مش أدمن أصلًا.' })
  }
  user.role = user.craftsmanId ? 'craftsman' : 'client'
  user.permissions = []
  await saveDB(db)
  res.json(safeUser(user))
})

app.patch('/api/admin/admins/:id', async (req, res) => {
  const db = await loadDB()
  if (!superAdminGuard(req, res, db)) return
  const admin = db.users.find((u) => u.id === req.params.id)
  if (!admin || admin.role !== 'admin') {
    if (admin && admin.role === 'super_admin') {
      return res.status(400).json({ error: 'مينفعش تعدّل صلاحيات السوبر أدمن.' })
    }
    return res.status(404).json({ error: 'الأدمن مش موجود' })
  }
  if (Array.isArray(req.body.permissions)) {
    admin.permissions = req.body.permissions.filter((p) => PERMISSION_LIST.includes(p))
  }
  await saveDB(db)
  res.json(safeUser(admin))
})

app.post('/api/admin/users/:id/ban', async (req, res) => {
  const db = await loadDB()
  const caller = adminGuard(req, res, db, 'users')
  if (!caller) return
  const user = db.users.find((u) => u.id === req.params.id)
  if (!user) return res.status(404).json({ error: 'المستخدم مش موجود' })
  const reason = (req.body.reason || '').trim()
  if (!reason) {
    return res.status(400).json({ error: 'اكتب سبب الحظر الأول.' })
  }
  if (user.role === 'super_admin') {
    return res.status(400).json({ error: 'مينفعش تحظر السوبر أدمن.' })
  }
  if (user.role === 'admin' && caller.role !== 'super_admin') {
    return res.status(403).json({ error: 'حظر الأدمنز للسوبر أدمن بس.' })
  }
  user.banned = true
  user.banReason = reason
  user.bannedAt = new Date().toISOString()
  user.bannedBy = caller.id
  await saveDB(db)
  res.json(safeUser(user))
})

app.post('/api/admin/users/:id/unban', async (req, res) => {
  const db = await loadDB()
  const caller = adminGuard(req, res, db, 'users')
  if (!caller) return
  const user = db.users.find((u) => u.id === req.params.id)
  if (!user) return res.status(404).json({ error: 'المستخدم مش موجود' })
  if (user.role === 'admin' && caller.role !== 'super_admin') {
    return res.status(403).json({ error: 'فك حظر الأدمنز للسوبر أدمن بس.' })
  }
  user.banned = false
  user.banReason = null
  user.bannedAt = null
  user.bannedBy = null
  await saveDB(db)
  res.json(safeUser(user))
})

app.get('/api/admin/reports', async (req, res) => {
  const db = await loadDB()
  const caller = adminGuard(req, res, db)
  if (!caller) return
  const paid = []
  for (const r of db.requests) {
    if (r.paymentStatus === 'paid' || r.paymentStatus === 'released') paid.push(r)
  }
  let revenue = 0
  let commissionSum = 0
  let payoutSum = 0
  for (const r of paid) {
    revenue += r.price - (r.discount || 0)
    commissionSum += r.commission || 0
    payoutSum += r.payout || 0
  }
  const totalRevenue = roundMoney(revenue)
  const totalCommission = roundMoney(commissionSum)
  const totalPayout = roundMoney(payoutSum)

  const jobsByTrade = {}
  for (const r of db.requests) {
    if (r.status !== 'done') continue
    jobsByTrade[r.trade] = (jobsByTrade[r.trade] || 0) + 1
  }

  const topCraftsmen = db.craftsmen
    .filter((c) => isRoot(caller) || !craftsmanOwnedByRoot(db, c))
    .map((c) => ({ id: c.id, name: c.name, completedJobs: completedJobsCount(c.id, db.requests) }))
    .sort((a, b) => b.completedJobs - a.completedJobs)
    .slice(0, 5)

  let doneCount = 0
  for (const r of db.requests) {
    if (r.status === 'done') doneCount++
  }

  res.json({
    totalRevenue,
    totalCommission,
    totalPayout,
    jobsByTrade,
    topCraftsmen,
    counts: {
      users: db.users.length,
      craftsmen: db.craftsmen.length,
      requests: db.requests.length,
      done: doneCount,
    },
  })
})

app.post('/api/upload', upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'مفيش ملف مرفوع.' })
  const db = await loadDB()
  const caller = requestUser(req, db)
  if (!caller || caller.banned) {
    removeUploadedFiles([req.file])
    if (caller) refuseBanned(res, caller)
    else res.status(401).json({ error: 'لازم تسجّل دخول الأول.' })
    return
  }
  if (refuseUnverified(res, caller)) {
    removeUploadedFiles([req.file])
    return
  }
  if (!finalizeImages([req.file])) {
    removeUploadedFiles([req.file])
    return res.status(400).json({ error: 'الملف لازم يكون صورة حقيقية (JPEG أو PNG أو WebP).' })
  }
  res.json({ url: '/uploads/' + req.uploadCraftsmanId + '/portfolio/' + req.file.filename })
})

app.delete('/api/seed', async (req, res) => {
  const db = await loadDB()
  if (!superAdminGuard(req, res, db)) return
  const removed = {}
  for (const table of Object.keys(db)) {
    const rows = db[table]
    const kept = []
    let count = 0
    for (const row of rows) {
      if (row.isSeed) count++
      else kept.push(row)
    }
    removed[table] = count
    db[table] = kept
  }
  await saveDB(db)
  res.json({ removed })
})

app.delete('/api/data', async (req, res) => {
  const db = await loadDB()
  if (!superAdminGuard(req, res, db)) return
  await saveDB({
    users: [],
    craftsmen: [],
    requests: [],
    reviews: [],
    messages: [],
    complaints: [],
    notifications: [],
    coupons: [],
    support: [],
    prices: [],
    homeProfiles: [],
    quotes: [],
  })
  res.json({ cleared: true })
})

// ---- يخدم واجهة React المبنية (dist) في نفس السيرفر (الرفع على استضافة واحدة) ----
const CLIENT_DIST = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist')
app.use(express.static(CLIENT_DIST, { index: false, dotfiles: 'deny' }))
app.get(/^(?!\/api|\/uploads).*/, (req, res, next) => {
  res.sendFile(join(CLIENT_DIST, 'index.html'), (err) => {
    if (err) next()
  })
})

app.use((err, req, res, next) => {
  const uploadCodes = [
    'UPLOAD_NO_CRAFTSMAN',
    'UPLOAD_NOT_IMAGE',
    'UPLOAD_BAD_PATH',
    'UPLOAD_UNAUTHENTICATED',
  ]
  const isUploadError = (err && uploadCodes.includes(err.code)) || err instanceof multer.MulterError
  if (isUploadError) {
    const message = err.message || 'حصل خطأ في رفع الملفات.'
    const status = err.code === 'UPLOAD_UNAUTHENTICATED' ? 401 : 400
    return res.status(status).json({ error: message })
  }
  return next(err)
})

export default app

const runDirectly = process.argv[1] === fileURLToPath(import.meta.url)
if (runDirectly) {
  try {
    authSecret()
    await connectDB()
    const seeded = await seedIfEmpty()
    if (seeded) console.log('Seeded demo data (5 users, 4 craftsmen, 1 request)')
    const bootstrap = await ensureBootstrapAdmin()
    if (bootstrap.created) console.log('Created super admin from ADMIN_EMAIL: ' + bootstrap.email)
    if (bootstrap.promoted) console.log('Promoted existing account to super admin: ' + bootstrap.email)
    if (!bootstrap.userId && bootstrap.reason) console.log('[admin] ' + bootstrap.reason)
  } catch (err) {
    console.error('Failed to connect to MongoDB:', err.message || err)
    process.exit(1)
  }
  app.listen(PORT, () => {
    console.log(`Sanayei server running on http://localhost:${PORT}`)
  })
}

async function uploadOwnerId(req) {
  const db = await loadDB()
  const user = requestUser(req, db)
  if (!user) {
    const err = new Error('لازم تسجّل دخول الأول.')
    err.code = 'UPLOAD_UNAUTHENTICATED'
    throw err
  }
  if (user.banned) return null
  const linked = user.craftsmanId && db.craftsmen.some((c) => c.id === user.craftsmanId)
  return linked ? user.craftsmanId : null
}

function removeUploadedFiles(files) {
  for (const file of files || []) {
    try {
      unlinkSync(file.path)
    } catch {
    }
  }
}

function buildCraftsmanRecord({ name, phone, trade, area, experienceYears }) {
  return {
    id: newId('craft'),
    name,
    trade,
    area,
    phone,
    experienceYears: Number(experienceYears) || 0,
    bio: '',
    available: true,
    availableNow: false,
    verified: false,
    verificationStatus: 'none',
    idFront: null,
    idBack: null,
    selfie: null,
    portfolio: [],
    schedule: blankSchedule(),
    photo: null,
    createdAt: new Date().toISOString(),
  }
}

function safeUser(user) {
  const copy = { ...user }
  delete copy.passwordHash
  return copy
}

function safeCraftsman(craftsman, db) {
  const full = withStats(craftsman, db)
  const copy = { ...full }
  delete copy.idFront
  delete copy.idBack
  delete copy.selfie
  delete copy.phone
  return copy
}

function phoneVisibleTo(db, caller, craftsmanId) {
  if (!caller) return false
  if (caller.craftsmanId === craftsmanId) return true
  if (caller.role === 'admin' || caller.role === 'super_admin') return true
  for (const r of db.requests) {
    if (r.craftsmanId !== craftsmanId) continue
    if (requestOwnerId(db, r) !== caller.id) continue
    if (['accepted', 'in_progress', 'done'].includes(r.status)) return true
  }
  return false
}

function roundMoney(value) {
  return Math.round(value * 100) / 100
}

const MIN_PASSWORD_LENGTH = 6
const OTP_WINDOW_MS = 15 * 60 * 1000

function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : ''
}

function clientIp(req) {
  return String(req.ip || (req.socket && req.socket.remoteAddress) || 'unknown')
}

function allowRate(key, limit, windowMs) {
  return takeToken(key, limit, windowMs).allowed
}

// أكواد الـ OTP بترجع في الرد في وضع التطوير بس (عشان التجربة من غير إيميل).
// في الإنتاج ممنوع تمامًا: لو الإيميل مش متظبط، الطلب بيرجع 503 مش كود.
function demoOtpAllowed() {
  if (process.env.DEMO_OTP === 'off') return false
  return process.env.NODE_ENV !== 'production'
}

async function sendOtpCode(email, purpose) {
  const code = createOtp(email, purpose)
  const { demoMode } = await sendOtpEmail(email, code, purpose)
  if (demoMode && !demoOtpAllowed()) return { blocked: true, demoMode: false, demoCode: null }
  return { blocked: false, demoMode, demoCode: demoMode ? code : null }
}

function startSession(res, user) {
  const token = signSession(user.id)
  res.setHeader('Set-Cookie', sessionCookie(token))
  return token
}

// الهوية بتيجي من توكن موقّع بس — أي هيدر بيقول "أنا المستخدم كذا" بيتم تجاهله.
function requestUser(req, db) {
  const claims = verifySession(readSessionToken(req.headers))
  if (!claims) return null
  const found = db.users.find((u) => u.id === claims.sub)
  return found || null
}

function isAdminRole(user) {
  return Boolean(user) && (user.role === 'admin' || user.role === 'super_admin')
}

function hasAdminPermission(user, permission) {
  if (!isAdminRole(user)) return false
  if (user.role === 'super_admin') return true
  return (user.permissions || []).includes(permission)
}

function isRequestParty(db, user, request) {
  if (!user || !request) return false
  if (requestOwnerId(db, request) === user.id) return true
  if (user.craftsmanId && request.craftsmanId && user.craftsmanId === request.craftsmanId) return true
  return false
}

function verificationDocUrl(craftsman, kind) {
  if (!craftsman || !craftsman[kind]) return null
  return '/api/verifications/' + craftsman.id + '/documents/' + kind
}

function withDocUrls(craftsman, db) {
  const full = withStats(craftsman, db)
  return {
    ...full,
    idFront: verificationDocUrl(craftsman, 'idFront'),
    idBack: verificationDocUrl(craftsman, 'idBack'),
    selfie: verificationDocUrl(craftsman, 'selfie'),
  }
}

function refuseBanned(res, user) {
  if (!user || !user.banned) return false
  const message = user.banReason ? `حسابك محظور: ${user.banReason}` : 'حسابك محظور.'
  res.status(403).json({ error: message, banned: true, banReason: user.banReason || '' })
  return true
}

function adminGuard(req, res, db, permission) {
  const user = requestUser(req, db)
  if (!user) {
    res.status(401).json({ error: 'لازم تسجّل دخول الأول.' })
    return null
  }
  if (refuseBanned(res, user)) return null
  const isAdmin = user.role === 'admin' || user.role === 'super_admin'
  if (!isAdmin) {
    res.status(403).json({ error: 'الصفحة دي للأدمنز بس.' })
    return null
  }
  if (permission && user.role !== 'super_admin') {
    const granted = (user.permissions || []).includes(permission)
    if (!granted) {
      res.status(403).json({ error: 'معندكش صلاحية للعملية دي.' })
      return null
    }
  }
  return user
}

function superAdminGuard(req, res, db) {
  const user = requestUser(req, db)
  if (!user) {
    res.status(401).json({ error: 'لازم تسجّل دخول الأول.' })
    return null
  }
  if (refuseBanned(res, user)) return null
  if (user.role !== 'super_admin') {
    res.status(403).json({ error: 'العملية دي للسوبر أدمن بس.' })
    return null
  }
  return user
}

// تأكيد الإيميل إجباري: الحساب اللي لسه مأكّدش إيميله ميقدرش يستخدم مزايا
// الموقع (حجز، عروض أسعار، شات، مفضلة، ملف البيت...). الحساب بيقدر بس يدخل
// ويشوف /api/me ويطلب كود ويتأكد — وبعدها كل حاجة تفتح.
// حسابات الأدمن اللي بيعملها السيرفر (create-admin / ADMIN_EMAIL) بتتولد مؤكدة،
// وحسابات الـ seed كمان مؤكدة، فالعرض التجريبي مبيتأثرش.
function emailVerificationPending(user) {
  if (!user) return false
  if (user.role === 'admin' || user.role === 'super_admin') return false
  return user.emailVerified !== true
}

function refuseUnverified(res, user) {
  if (!emailVerificationPending(user)) return false
  res.status(403).json({
    error: 'لازم تأكد إيميلك الأول قبل ما تستخدم الموقع. ابعت الكود على إيميلك وأدخله.',
    code: 'email_verification_required',
    emailVerified: false,
  })
  return true
}

function authGuard(req, res, db, options = {}) {
  const user = requestUser(req, db)
  if (!user) {
    res.status(401).json({ error: 'لازم تسجّل دخول الأول.' })
    return null
  }
  if (!options.allowBanned && refuseBanned(res, user)) return null
  if (!options.allowUnverified && refuseUnverified(res, user)) return null
  return user
}

function refuseBannedCaller(req, res, db, userId) {
  const caller = requestUser(req, db)
  if (refuseBanned(res, caller)) return true
  if (!userId) return false
  const target = db.users.find((u) => u.id === userId)
  return refuseBanned(res, target)
}

function addNotification(db, userId, type, requestId) {
  if (!userId) return
  const note = {
    id: newId('notif'),
    userId,
    type,
    requestId: requestId || null,
    read: false,
    createdAt: new Date().toISOString(),
  }
  db.notifications.unshift(note)
}

function requestOwnerId(db, request) {
  if (request.customerId) return request.customerId
  const match = db.users.find((u) => u.phone === request.customerPhone)
  return match ? match.id : null
}

function userIdOfCraftsman(db, craftsmanId) {
  const account = db.users.find((u) => u.craftsmanId === craftsmanId)
  return account ? account.id : null
}

function releaseHeldMoney(db, craftsmanId) {
  let released = 0
  for (const r of db.requests) {
    if (r.craftsmanId !== craftsmanId) continue
    if (r.status !== 'done') continue
    if (r.paymentStatus !== 'paid') continue
    r.paymentStatus = 'released'
    released++
  }
  return released
}

function isRoot(user) {
  return user !== null && user !== undefined && user.role === 'super_admin'
}

function usersShownTo(db, caller) {
  if (isRoot(caller)) return db.users
  const list = []
  for (const u of db.users) {
    if (u.role !== 'super_admin') list.push(u)
  }
  return list
}

function craftsmanOwnedByRoot(db, craftsman) {
  const account = db.users.find((u) => u.craftsmanId === craftsman.id)
  return isRoot(account)
}

function requestTouchesRoot(db, request) {
  const customer = db.users.find((u) => u.id === requestOwnerId(db, request))
  if (isRoot(customer)) return true
  const craftsman = db.craftsmen.find((c) => c.id === request.craftsmanId)
  if (!craftsman) return false
  return craftsmanOwnedByRoot(db, craftsman)
}

function craftsmanName(db, craftsmanId) {
  if (!craftsmanId) return null
  const craftsman = db.craftsmen.find((c) => c.id === craftsmanId)
  return craftsman ? craftsman.name : null
}

function blankSchedule() {
  return { days: ['sat', 'sun', 'mon', 'tue', 'wed', 'thu'], from: '09:00', to: '18:00' }
}

function chatAvailable(request) {
  const openStates = ['accepted', 'in_progress', 'done']
  return openStates.includes(request.status)
}

function chatOverview(db, request) {
  const messages = []
  for (const m of db.messages) {
    if (m.requestId === request.id) messages.push(m)
  }
  const last = messages[messages.length - 1]
  let lastMessage = null
  if (last) {
    const senderName =
      last.senderRole === 'craftsman'
        ? craftsmanName(db, request.craftsmanId)
        : request.customerName
    lastMessage = {
      text: last.text,
      senderRole: last.senderRole,
      senderName,
      createdAt: last.createdAt,
    }
  }
  return {
    requestId: request.id,
    trade: request.trade,
    area: request.area,
    status: request.status,
    customerName: request.customerName,
    craftsmanName: craftsmanName(db, request.craftsmanId),
    messageCount: messages.length,
    lastMessage,
  }
}

function loadCraftsmanForAdmin(db, caller, craftsmanId, res) {
  const craftsman = db.craftsmen.find((c) => c.id === craftsmanId)
  if (!craftsman) {
    res.status(404).json({ error: 'الحرفي مش موجود' })
    return null
  }
  if (!isRoot(caller) && craftsmanOwnedByRoot(db, craftsman)) {
    res.status(403).json({ error: 'تحقق السوبر أدمن مش متاح ليك.' })
    return null
  }
  return craftsman
}

function quoteDisplayStatus(quote, now) {
  if (quote.status === 'pending' && new Date(quote.expiresAt).getTime() <= now.getTime()) {
    return 'expired'
  }
  return quote.status
}

function enrichQuote(db, quote, now) {
  const craftsman = db.craftsmen.find((c) => c.id === quote.craftsmanId)
  const safe = craftsman ? safeCraftsman(craftsman, db) : null
  return {
    ...quote,
    displayStatus: quoteDisplayStatus(quote, now),
    craftsman: safe
      ? {
          id: safe.id,
          name: safe.name,
          trade: safe.trade,
          rating: safe.rating,
          completedJobs: safe.completedJobs,
          reliabilityScore: safe.reliabilityScore,
        }
      : null,
  }
}

function suggestionsFor(db, request) {
  const bannedIds = new Set()
  for (const u of db.users) {
    if (u.banned && u.craftsmanId) bannedIds.add(u.craftsmanId)
  }
  const enriched = []
  for (const c of db.craftsmen) {
    if (bannedIds.has(c.id)) continue
    enriched.push(withStats(c, db))
  }
  return rankCraftsmen(request, enriched).map((entry) => ({
    craftsman: safeCraftsman(entry.craftsman, db),
    cost: entry.cost,
  }))
}

function publicRequest(request) {
  return {
    id: request.id,
    trade: request.trade,
    area: request.area,
    address: request.address,
    description: request.description,
    photos: request.photos || [],
    preferredDate: request.preferredDate,
    preferredTime: request.preferredTime,
    urgent: request.urgent,
    broadcastAt: request.broadcastAt,
    createdAt: request.createdAt,
  }
}

function acceptChecks(db, request, body) {
  const price = body.price !== undefined ? body.price : request.price
  if (!price || Number(price) <= 0) {
    return { ok: false, status: 400, error: 'القبول لازم يكون بسعر أكبر من صفر.' }
  }
  const craftsmanId = body.craftsmanId || request.craftsmanId
  if (!craftsmanId) {
    return { ok: false, status: 400, error: 'القبول لازم يكون لحرفي محدد.' }
  }
  if (request.craftsmanId && body.craftsmanId && body.craftsmanId !== request.craftsmanId) {
    return { ok: false, status: 403, error: 'الطلب ده متعيّن على حرفي تاني.' }
  }
  const craftsman = db.craftsmen.find((c) => c.id === craftsmanId)
  if (!craftsman) {
    return { ok: false, status: 400, error: 'الحرفي مش موجود.' }
  }
  if (!craftsman.verified) {
    return { ok: false, status: 403, error: 'لازم توثّق هويتك الأول عشان تقبل طلبات.' }
  }
  return { ok: true, price: Number(price), craftsmanId }
}

function finishRequest(db, request) {
  const now = new Date()
  request.completedAt = now.toISOString()
  request.warrantyUntil = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString()
  if (request.paymentStatus !== 'paid') return
  const craftsman = db.craftsmen.find((c) => c.id === request.craftsmanId)
  if (craftsman && craftsman.verified) {
    request.paymentStatus = 'released'
  } else {
    addNotification(db, userIdOfCraftsman(db, request.craftsmanId), 'payout_held', request.id)
  }
}

function isLateCancellation(request) {
  if (!request.preferredDate) return false
  const time = request.preferredTime || '00:00'
  const scheduled = new Date(request.preferredDate + 'T' + time + ':00')
  if (Number.isNaN(scheduled.getTime())) return false
  return scheduled.getTime() < Date.now() + FREE_CANCEL_WINDOW_MS
}

function paymentBreakdown(price, percent) {
  const discount = roundMoney((price * percent) / 100)
  const total = roundMoney(price - discount)
  return {
    discount,
    total,
    commission: roundMoney(total * 0.1),
    payout: roundMoney(total * 0.9),
  }
}

function dateOnlyText(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return year + '-' + month + '-' + day
}

function isValidDateText(value) {
  if (typeof value !== 'string') return false
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(value + 'T00:00:00')
  if (Number.isNaN(parsed.getTime())) return false
  return dateOnlyText(parsed) === value
}

function validateHomeItems(items) {
  if (!Array.isArray(items)) return 'الأجهزة لازم تكون قايمة.'
  for (const item of items) {
    if (!item || typeof item !== 'object') return 'في جهاز بياناته مش مظبوطة.'
    if (!HOME_ITEM_TYPES.includes(item.type)) return 'نوع الجهاز مش صحيح.'
    if (!item.label || !String(item.label).trim()) return 'اسم الجهاز مطلوب.'
    if (
      item.lastServiceDate !== null &&
      item.lastServiceDate !== undefined &&
      !isValidDateText(item.lastServiceDate)
    ) {
      return 'تاريخ آخر صيانة مش صحيح.'
    }
    const interval = Number(item.intervalMonths)
    if (!Number.isInteger(interval) || interval < 1 || interval > 24) {
      return 'فترة الصيانة لازم تكون من شهر لـ 24 شهر.'
    }
  }
  return null
}

function buildHomeItem(input, keepFrom) {
  const item = {
    id: newId('item'),
    type: input.type,
    label: String(input.label).trim(),
    lastServiceDate: input.lastServiceDate || null,
    intervalMonths: Number(input.intervalMonths),
    lastReminderAt: null,
  }
  if (keepFrom) {
    item.id = keepFrom.id
    item.lastReminderAt = keepFrom.lastReminderAt
  }
  return item
}

function rebuildHomeItems(oldItems, inputs) {
  const rebuilt = []
  for (const input of inputs) {
    const existing = input.id ? oldItems.find((i) => i.id === input.id) : undefined
    rebuilt.push(buildHomeItem(input, existing || null))
  }
  return rebuilt
}

function enrichHomeItem(item, now) {
  const next = nextServiceDate(item)
  return {
    ...item,
    status: itemStatus(item, now),
    nextServiceDate: next ? dateOnlyText(next) : null,
    seasonalHint: seasonalHint(item, now),
  }
}

function enrichHomeProfile(profile, now) {
  return {
    ...profile,
    items: profile.items.map((item) => enrichHomeItem(item, now)),
  }
}

function ownHomeProfile(db, user, profileId, res) {
  const profile = db.homeProfiles.find((p) => p.id === profileId && p.userId === user.id)
  if (!profile) {
    res.status(404).json({ error: 'ملف البيت مش موجود' })
    return null
  }
  return profile
}
