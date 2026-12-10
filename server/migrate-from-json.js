import 'dotenv/config'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { connectDB, disconnectDB, importDB } from './db.js'

const SOURCE_FILE = join(dirname(fileURLToPath(import.meta.url)), 'db.json')

const TABLE_LIST = [
  'users',
  'craftsmen',
  'requests',
  'reviews',
  'messages',
  'complaints',
  'notifications',
  'coupons',
  'support',
  'homeProfiles',
  'quotes',
]

function readJsonFile(path) {
  return JSON.parse(readFileSync(path, 'utf-8'))
}

async function main() {
  let raw
  try {
    raw = readJsonFile(SOURCE_FILE)
  } catch (err) {
    console.error(`[migrate] مش قادر أقرأ ${SOURCE_FILE}: ${err.message}`)
    process.exit(1)
  }
  const db = {}
  for (const table of TABLE_LIST) {
    const rows = raw[table]
    db[table] = Array.isArray(rows) ? rows : []
  }
  let rowCount = 0
  for (const table of TABLE_LIST) rowCount += db[table].length
  console.log(`[migrate] هاستورد ${rowCount} صف من db.json...`)

  await connectDB()
  await importDB(db)

  for (const table of TABLE_LIST) {
    console.log(`[migrate] ${table}: ${db[table].length} صف`)
  }
  let superCount = 0
  for (const user of db.users) {
    if (user.role === 'super_admin') superCount++
  }
  console.log(`[migrate] منهم ${superCount} سوبر أدمن (اتحفظ دوره زي ما هو)`)
  console.log('[migrate] تم الاستيراد بنجاح ✅ — ملف db.json متلمسش.')

  await disconnectDB()
}

main().catch(async (err) => {
  console.error('[migrate] فشل الاستيراد:', err.message || err)
  try {
    await disconnectDB()
  } catch {
  }
  process.exit(1)
})
