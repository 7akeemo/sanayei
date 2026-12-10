export interface Database {
  users: User[]
  craftsmen: Craftsman[]
  requests: Request[]
  reviews: Review[]
  messages: ChatMessage[]
  complaints: Complaint[]
  notifications: Notification[]
  coupons: Coupon[]
  support: SupportMessage[]
  homeProfiles: HomeProfile[]
  quotes: Quote[]
}

export interface Quote {
  id: string
  requestId: string
  craftsmanId: string
  price: number
  note: string
  status: QuoteStatus
  expiresAt: string
  createdAt: string
}

export interface HomeItem {
  id: string
  type: HomeItemType
  label: string
  lastServiceDate: string | null
  intervalMonths: number
  lastReminderAt: string | null
}

export interface HomeProfile {
  id: string
  userId: string
  name: string
  items: HomeItem[]
}

export interface Request {
  id: string
  customerId: string | null
  customerName: string
  customerPhone: string
  trade: Trade
  area: string
  address: string
  description: string
  photos: string[]
  completionPhotos: string[]
  craftsmanId: string | null
  status: RequestStatus
  price: number | null
  paymentMethod: string | null
  paymentStatus: PaymentStatus
  couponCode: string | null
  discount: number
  commission: number
  payout: number
  preferredDate: string | null
  preferredTime: string | null
  urgent: boolean
  autoAssigned: boolean
  clientRating: ClientRating | null
  completedAt: string | null
  warrantyUntil: string | null
  rejectedBy: string[]
  cancelledBy: 'client' | 'craftsman' | null
  cancelledAt: string | null
  cancellationFee: number
  refundAmount: number | null
  broadcastAt: string | null
  trackingStatus: TrackingStatus
  trackingStartedAt: string | null
  trackingEtaMinutes: number | null
  createdAt: string
  isSeed?: boolean
}

export interface CraftsmanSchedule {
  days: WeekDay[]
  from: string
  to: string
}

export interface Craftsman {
  id: string
  name: string
  trade: Trade
  area: string
  phone: string
  bio: string
  experienceYears: number
  available: boolean
  availableNow: boolean
  photo: string | null
  portfolio: string[]
  schedule: CraftsmanSchedule
  verificationStatus: VerificationStatus
  verified: boolean
  idFront: string | null
  idBack: string | null
  selfie: string | null
  createdAt: string
  isSeed?: boolean
}

export interface User {
  id: string
  name: string
  email: string
  passwordHash: string
  phone: string
  area?: string | null
  role: UserRole
  emailVerified: boolean
  craftsmanId: string | null
  permissions: AdminPermission[]
  favorites: string[]
  banned?: boolean
  banReason?: string | null
  bannedAt?: string | null
  bannedBy?: string | null
  createdAt: string
  isSeed?: boolean
}

export interface ClientRating {
  rating: number
  comment: string
}

export interface ReviewDimensions {
  tidiness?: number
  reliability?: number
  courtesy?: number
  quality?: number
}

export interface DimensionAverages {
  tidiness: number
  reliability: number
  courtesy: number
  quality: number
}

export interface Review {
  id: string
  requestId: string
  craftsmanId: string
  customerName: string
  rating: number
  comment: string
  dimensions?: ReviewDimensions
  createdAt: string
}

export interface ChatMessage {
  id: string
  requestId: string
  senderId: string
  senderRole: 'client' | 'craftsman'
  text: string
  createdAt: string
}

export interface Complaint {
  id: string
  requestId: string
  customerId: string | null
  customerName: string
  text: string
  status: TicketStatus
  createdAt: string
}

export interface Notification {
  id: string
  userId: string
  type: NotificationType
  requestId: string | null
  read: boolean
  createdAt: string
}

export interface Coupon {
  id: string
  code: string
  percent: number
  active: boolean
  createdAt: string
}

export interface SupportMessage {
  id: string
  name: string
  contact: string
  message: string
  userId: string | null
  status: TicketStatus
  createdAt: string
}

export interface RatingSummary {
  average: number
  count: number
  dimensions: DimensionAverages
}

export interface CraftsmanWithStats extends Craftsman {
  rating: RatingSummary
  completedJobs: number
  reliabilityScore: number | null
}

export interface SendOtpResult {
  demoMode: boolean
}

export type UserRole = 'admin' | 'client' | 'craftsman' | 'super_admin'

export type HomeItemType = 'ac' | 'other' | 'water_heater' | 'water_tank'

export type AdminPermission = 'chats' | 'requests' | 'users' | 'verify'

export type Trade =
  | 'ac'
  | 'aluminum'
  | 'appliances'
  | 'blacksmith'
  | 'carpentry'
  | 'electricity'
  | 'painting'
  | 'plumbing'

export type RequestStatus =
  | 'accepted'
  | 'cancelled'
  | 'done'
  | 'in_progress'
  | 'new'
  | 'rejected'

export type TrackingStatus = 'arrived' | 'none' | 'on_my_way'

export type PaymentStatus = 'paid' | 'released' | 'unpaid'

export type VerificationStatus =
  | 'approved'
  | 'none'
  | 'pending'
  | 'rejected'
  | 'reverification_required'

export type TicketStatus = 'open' | 'resolved'

export type NotificationType =
  | 'accepted'
  | 'auto_assigned'
  | 'cancellation_fee'
  | 'craftsman_arrived'
  | 'craftsman_on_way'
  | 'done'
  | 'maintenance_due'
  | 'new_message'
  | 'new_request'
  | 'payment_received'
  | 'payout_held'
  | 'quote_accepted'
  | 'quote_received'
  | 'quote_request'
  | 'reverification_required'
  | 'started'
  | 'verification_rejected'
  | 'verified'

export type QuoteStatus = 'accepted' | 'expired' | 'pending' | 'rejected'

export type OtpPurpose = 'reset' | 'verify'

export type WeekDay = 'fri' | 'mon' | 'sat' | 'sun' | 'thu' | 'tue' | 'wed'
