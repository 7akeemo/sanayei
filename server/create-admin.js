import 'dotenv/config'
import { connectDB, disconnectDB } from './db.js'
import { ensureBootstrapAdmin } from './adminBootstrap.js'

// الاستخدام:
//   npm run create-admin -- admin@example.com "كلمة-سر-قوية"
// أو حط ADMIN_EMAIL و ADMIN_PASSWORD في .env وشغّل: npm run create-admin

const emailArg = process.argv[2]
const passwordArg = process.argv[3]

if (emailArg) process.env.ADMIN_EMAIL = emailArg
if (passwordArg) process.env.ADMIN_PASSWORD = passwordArg

try {
  await connectDB()
  const result = await ensureBootstrapAdmin({ force: true })
  if (!result.userId) {
    console.error('مش قدرت أعمل الأدمن: ' + (result.reason || 'بيانات ناقصة.'))
    process.exitCode = 1
  } else if (result.created) {
    console.log('اتعمل سوبر أدمن جديد: ' + result.email + ' (id: ' + result.userId + ')')
  } else {
    console.log('الحساب ده بقى سوبر أدمن: ' + result.email + ' (id: ' + result.userId + ')')
  }
} catch (err) {
  console.error('فشل إنشاء الأدمن:', err.message || err)
  process.exitCode = 1
} finally {
  await disconnectDB()
}
