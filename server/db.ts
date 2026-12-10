import mongoose from 'mongoose'
import { modelFor, models, type AnyModel, type TableName } from './models.js'
import { getSeedDB } from './seed.js'
import type {
  Craftsman,
  CraftsmanWithStats,
  Database,
  DimensionAverages,
  RatingSummary,
  Request,
  Review,
} from './types.js'

export const DEFAULT_MONGO_URI = 'mongodb://localhost:27017/sanayei'

const MAX_CONNECT_TRIES = 5
const RETRY_WAIT_MS = 2000

const DIMENSION_KEYS: (keyof DimensionAverages)[] = ['tidiness', 'reliability', 'courtesy', 'quality']

const TABLES = Object.keys(models) as TableName[]

export function newId(prefix: string): string {
  const stamp = Date.now()
  const salt = Math.floor(Math.random() * 10000)
  return prefix + '-' + stamp + '-' + salt
}

export function craftsmanRating(craftsmanId: string, reviews: Review[]): RatingSummary {
  let total = 0
  let count = 0
  const sums: DimensionAverages = { tidiness: 0, reliability: 0, courtesy: 0, quality: 0 }
  const counts: DimensionAverages = { tidiness: 0, reliability: 0, courtesy: 0, quality: 0 }
  for (const review of reviews) {
    if (review.craftsmanId !== craftsmanId) continue
    total += review.rating
    count++
    if (!review.dimensions) continue
    for (const key of DIMENSION_KEYS) {
      const value = review.dimensions[key]
      if (typeof value !== 'number') continue
      sums[key] += value
      counts[key]++
    }
  }
  const dimensions: DimensionAverages = { tidiness: 0, reliability: 0, courtesy: 0, quality: 0 }
  for (const key of DIMENSION_KEYS) {
    if (counts[key] > 0) dimensions[key] = Math.round((sums[key] / counts[key]) * 10) / 10
  }
  if (count === 0) return { average: 0, count: 0, dimensions }
  return { average: Math.round((total / count) * 10) / 10, count, dimensions }
}

export function completedJobsCount(craftsmanId: string, requests: Request[]): number {
  let done = 0
  for (const req of requests) {
    if (req.craftsmanId === craftsmanId && req.status === 'done') done++
  }
  return done
}

export function craftsmanReliability(craftsmanId: string, requests: Request[]): number | null {
  let completed = 0
  let cancelledByCraftsman = 0
  for (const req of requests) {
    if (req.craftsmanId !== craftsmanId) continue
    if (req.status === 'done') completed++
    if (req.status === 'cancelled' && req.cancelledBy === 'craftsman') cancelledByCraftsman++
  }
  const total = completed + cancelledByCraftsman
  if (total === 0) return null
  return Math.round((completed / total) * 100)
}

export function withStats(craftsman: Craftsman, db: Database): CraftsmanWithStats {
  const rating = craftsmanRating(craftsman.id, db.reviews)
  const completedJobs = completedJobsCount(craftsman.id, db.requests)
  const reliabilityScore = craftsmanReliability(craftsman.id, db.requests)
  return { ...craftsman, rating, completedJobs, reliabilityScore }
}

function dropInternalFields<T extends Record<string, unknown>>(doc: T): T {
  const copy = { ...doc } as T & { _id?: unknown; _order?: number }
  delete copy._id
  delete copy._order
  return copy as T
}

async function loadTable(table: TableName): Promise<[TableName, Record<string, unknown>[]]> {
  const model = modelFor(table)
  const docs = await model.find().sort({ _order: 1 }).lean()
  const rows = docs.map((d) => dropInternalFields(d as Record<string, unknown>))
  return [table, rows]
}

export async function loadDB(): Promise<Database> {
  const entries = await Promise.all(TABLES.map(loadTable))
  return Object.fromEntries(entries) as unknown as Database
}

async function upsertRows(model: AnyModel, rows: Record<string, unknown>[]): Promise<void> {
  if (rows.length === 0) return
  const ops = rows.map((row, index) => ({
    replaceOne: {
      filter: { id: row.id },
      replacement: { ...row, _order: index },
      upsert: true,
    },
  }))
  await model.bulkWrite(ops)
}

async function writeTable(table: TableName, db: Database, pruneMissing: boolean): Promise<void> {
  const model = modelFor(table)
  const rows = db[table] as unknown as Record<string, unknown>[]
  if (pruneMissing) {
    const ids = rows.map((row) => row.id)
    await model.deleteMany({ id: { $nin: ids } })
  }
  await upsertRows(model, rows)
}

export async function saveDB(db: Database): Promise<void> {
  await Promise.all(TABLES.map((table) => writeTable(table, db, true)))
}

export async function importDB(db: Database): Promise<void> {
  await Promise.all(TABLES.map((table) => writeTable(table, db, false)))
}

export async function connectDB(uri: string = process.env.MONGO_URI || DEFAULT_MONGO_URI): Promise<void> {
  if (mongoose.connection.readyState === 1) return
  let attempt = 0
  let lastError: unknown
  while (attempt < MAX_CONNECT_TRIES) {
    attempt++
    try {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 })
      return
    } catch (err) {
      lastError = err
      console.error(
        `[db] فشل الاتصال بـ MongoDB (محاولة ${attempt}/${MAX_CONNECT_TRIES}) — إعادة المحاولة بعد ${RETRY_WAIT_MS / 1000} ثواني...`,
      )
      if (attempt < MAX_CONNECT_TRIES) {
        await new Promise((resolve) => setTimeout(resolve, RETRY_WAIT_MS))
      }
    }
  }
  throw lastError
}

export async function disconnectDB(): Promise<void> {
  await mongoose.disconnect()
}

export function isConnected(): boolean {
  return mongoose.connection.readyState === 1
}

export async function seedIfEmpty(): Promise<boolean> {
  const counts = await Promise.all(
    TABLES.map((table) => modelFor(table).estimatedDocumentCount()),
  )
  let total = 0
  for (const count of counts) total += count
  if (total > 0) return false
  await saveDB(getSeedDB())
  return true
}
