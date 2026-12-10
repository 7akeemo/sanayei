import mongoose, { Schema, type Model } from 'mongoose'
import type {
  ChatMessage,
  Complaint,
  Coupon,
  Craftsman,
  HomeProfile,
  Notification,
  Quote,
  Request,
  Review,
  SupportMessage,
  User,
} from './types.js'

type WithSequence<T> = T & { _order?: number }

const schemaOpts = { versionKey: false } as const

const orderColumn = { _order: { type: Number, default: 0 } }

const scheduleSchema = new Schema(
  {
    days: { type: [String], default: undefined },
    from: { type: String },
    to: { type: String },
  },
  { _id: false },
)

const clientRatingSchema = new Schema(
  {
    rating: { type: Number },
    comment: { type: String },
  },
  { _id: false },
)

const homeItemSchema = new Schema(
  {
    id: { type: String },
    type: { type: String },
    label: { type: String },
    lastServiceDate: { type: String, default: null },
    intervalMonths: { type: Number },
    lastReminderAt: { type: String, default: null },
  },
  { _id: false },
)

const quoteSchema = new Schema<WithSequence<Quote>>(
  {
    id: { type: String, required: true, unique: true },
    requestId: { type: String },
    craftsmanId: { type: String },
    price: { type: Number },
    note: { type: String },
    status: { type: String },
    expiresAt: { type: String },
    createdAt: { type: String },
    ...orderColumn,
  },
  schemaOpts,
)

const homeProfileSchema = new Schema<WithSequence<HomeProfile>>(
  {
    id: { type: String, required: true, unique: true },
    userId: { type: String },
    name: { type: String },
    items: { type: [homeItemSchema], default: undefined },
    ...orderColumn,
  },
  schemaOpts,
)

const supportSchema = new Schema<WithSequence<SupportMessage>>(
  {
    id: { type: String, required: true, unique: true },
    name: { type: String },
    contact: { type: String },
    message: { type: String },
    userId: { type: String },
    status: { type: String },
    createdAt: { type: String },
    ...orderColumn,
  },
  schemaOpts,
)

const couponSchema = new Schema<WithSequence<Coupon>>(
  {
    id: { type: String, required: true, unique: true },
    code: { type: String },
    percent: { type: Number },
    active: { type: Boolean },
    createdAt: { type: String },
    ...orderColumn,
  },
  schemaOpts,
)

const notificationSchema = new Schema<WithSequence<Notification>>(
  {
    id: { type: String, required: true, unique: true },
    userId: { type: String },
    type: { type: String },
    requestId: { type: String, default: null },
    read: { type: Boolean },
    createdAt: { type: String },
    ...orderColumn,
  },
  schemaOpts,
)

const complaintSchema = new Schema<WithSequence<Complaint>>(
  {
    id: { type: String, required: true, unique: true },
    requestId: { type: String },
    customerId: { type: String, default: null },
    customerName: { type: String },
    text: { type: String },
    status: { type: String },
    createdAt: { type: String },
    ...orderColumn,
  },
  schemaOpts,
)

const messageSchema = new Schema<WithSequence<ChatMessage>>(
  {
    id: { type: String, required: true, unique: true },
    requestId: { type: String },
    senderId: { type: String },
    senderRole: { type: String },
    text: { type: String },
    createdAt: { type: String },
    ...orderColumn,
  },
  schemaOpts,
)

const dimensionsSchema = new Schema(
  {
    tidiness: { type: Number },
    reliability: { type: Number },
    courtesy: { type: Number },
    quality: { type: Number },
  },
  { _id: false },
)

const reviewSchema = new Schema<WithSequence<Review>>(
  {
    id: { type: String, required: true, unique: true },
    requestId: { type: String },
    craftsmanId: { type: String },
    customerName: { type: String },
    rating: { type: Number },
    comment: { type: String },
    dimensions: { type: dimensionsSchema },
    createdAt: { type: String },
    ...orderColumn,
  },
  schemaOpts,
)

const requestSchema = new Schema<WithSequence<Request>>(
  {
    id: { type: String, required: true, unique: true },
    customerId: { type: String, default: null },
    customerName: { type: String },
    customerPhone: { type: String },
    trade: { type: String },
    area: { type: String },
    address: { type: String },
    description: { type: String },
    photos: { type: [String], default: undefined },
    completionPhotos: { type: [String], default: undefined },
    craftsmanId: { type: String, default: null },
    status: { type: String },
    price: { type: Number, default: null },
    paymentMethod: { type: String, default: null },
    paymentStatus: { type: String },
    couponCode: { type: String, default: null },
    discount: { type: Number },
    commission: { type: Number },
    payout: { type: Number },
    preferredDate: { type: String, default: null },
    preferredTime: { type: String, default: null },
    urgent: { type: Boolean },
    autoAssigned: { type: Boolean, default: false },
    clientRating: { type: clientRatingSchema, default: null },
    completedAt: { type: String, default: null },
    warrantyUntil: { type: String, default: null },
    rejectedBy: { type: [String], default: undefined },
    cancelledBy: { type: String, default: null },
    cancelledAt: { type: String, default: null },
    cancellationFee: { type: Number, default: 0 },
    refundAmount: { type: Number, default: null },
    broadcastAt: { type: String, default: null },
    trackingStatus: { type: String, default: 'none' },
    trackingStartedAt: { type: String, default: null },
    trackingEtaMinutes: { type: Number, default: null },
    createdAt: { type: String },
    isSeed: { type: Boolean },
    ...orderColumn,
  },
  schemaOpts,
)

const craftsmanSchema = new Schema<WithSequence<Craftsman>>(
  {
    id: { type: String, required: true, unique: true },
    name: { type: String },
    trade: { type: String },
    area: { type: String },
    phone: { type: String },
    bio: { type: String },
    experienceYears: { type: Number },
    available: { type: Boolean },
    availableNow: { type: Boolean, default: false },
    photo: { type: String, default: null },
    portfolio: { type: [String], default: undefined },
    schedule: { type: scheduleSchema },
    verificationStatus: { type: String },
    verified: { type: Boolean },
    idFront: { type: String, default: null },
    idBack: { type: String, default: null },
    selfie: { type: String, default: null },
    createdAt: { type: String },
    isSeed: { type: Boolean },
    ...orderColumn,
  },
  schemaOpts,
)

const userSchema = new Schema<WithSequence<User>>(
  {
    id: { type: String, required: true, unique: true },
    name: { type: String },
    email: { type: String },
    passwordHash: { type: String },
    phone: { type: String },
    area: { type: String, default: null },
    role: { type: String },
    emailVerified: { type: Boolean },
    craftsmanId: { type: String, default: null },
    permissions: { type: [String], default: undefined },
    favorites: { type: [String], default: undefined },
    banned: { type: Boolean },
    banReason: { type: String, default: null },
    bannedAt: { type: String, default: null },
    bannedBy: { type: String, default: null },
    createdAt: { type: String },
    isSeed: { type: Boolean },
    ...orderColumn,
  },
  schemaOpts,
)

export const SupportModel = mongoose.model<WithSequence<SupportMessage>>('SupportMessage', supportSchema, 'support')
export const CouponModel = mongoose.model<WithSequence<Coupon>>('Coupon', couponSchema, 'coupons')
export const NotificationModel = mongoose.model<WithSequence<Notification>>(
  'Notification',
  notificationSchema,
  'notifications',
)
export const ComplaintModel = mongoose.model<WithSequence<Complaint>>('Complaint', complaintSchema, 'complaints')
export const MessageModel = mongoose.model<WithSequence<ChatMessage>>('ChatMessage', messageSchema, 'messages')
export const ReviewModel = mongoose.model<WithSequence<Review>>('Review', reviewSchema, 'reviews')
export const RequestModel = mongoose.model<WithSequence<Request>>('Request', requestSchema, 'requests')
export const CraftsmanModel = mongoose.model<WithSequence<Craftsman>>('Craftsman', craftsmanSchema, 'craftsmen')
export const UserModel = mongoose.model<WithSequence<User>>('User', userSchema, 'users')
export const HomeProfileModel = mongoose.model<WithSequence<HomeProfile>>(
  'HomeProfile',
  homeProfileSchema,
  'homeProfiles',
)
export const QuoteModel = mongoose.model<WithSequence<Quote>>('Quote', quoteSchema, 'quotes')

export const models = {
  users: UserModel,
  craftsmen: CraftsmanModel,
  requests: RequestModel,
  reviews: ReviewModel,
  messages: MessageModel,
  complaints: ComplaintModel,
  notifications: NotificationModel,
  coupons: CouponModel,
  support: SupportModel,
  homeProfiles: HomeProfileModel,
  quotes: QuoteModel,
} as const

export type TableName = keyof typeof models

export type AnyModel = Model<Record<string, unknown>>

export function modelFor(table: TableName): AnyModel {
  return models[table] as unknown as AnyModel
}
