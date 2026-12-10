import type { Craftsman, CraftsmanSchedule, Database, Request, User } from './types.js'
import { hashPassword } from './password.js'

const SEED_PASSWORD = '123456'

function freshSchedule(): CraftsmanSchedule {
  return { days: ['sat', 'sun', 'mon', 'tue', 'wed', 'thu'], from: '09:00', to: '18:00' }
}

function mkCraftsman(
  id: string,
  name: string,
  trade: Craftsman['trade'],
  area: string,
  phone: string,
  bio: string,
  experienceYears: number,
  available: boolean,
  availableNow: boolean,
  createdAt: string,
): Craftsman {
  return {
    id,
    name,
    trade,
    area,
    phone,
    bio,
    experienceYears,
    available,
    availableNow,
    photo: null,
    portfolio: [],
    schedule: freshSchedule(),
    verificationStatus: 'approved',
    verified: true,
    idFront: null,
    idBack: null,
    selfie: null,
    createdAt,
    isSeed: true,
  }
}

function mkUser(
  id: string,
  name: string,
  email: string,
  phone: string,
  role: User['role'],
  craftsmanId: string | null,
  createdAt: string,
): User {
  return {
    id,
    name,
    email,
    passwordHash: hashPassword(SEED_PASSWORD),
    phone,
    role,
    emailVerified: true,
    craftsmanId,
    permissions: [],
    favorites: [],
    createdAt,
    isSeed: true,
  }
}

const seedCraftsmen: Craftsman[] = [
  mkCraftsman(
    'seed-1',
    'عمر إبراهيم',
    'carpentry',
    'مدينة نصر',
    '01000000001',
    'نجار خبرة 12 سنة — أبواب وشبابيك وأثاث عمولة وإصلاحات خشب، وشغل نضيف في المعاد.',
    12,
    true,
    false,
    '2026-11-01T10:00:00',
  ),
  mkCraftsman(
    'seed-2',
    'محمود عبد الله',
    'plumbing',
    'المعادي',
    '01000000002',
    'سباك خبرة 9 سنين — تسريبات وتأسيس حمامات ومطابخ وصيانة مواسير.',
    9,
    true,
    true,
    '2026-11-02T10:00:00',
  ),
  mkCraftsman(
    'seed-3',
    'كريم عادل',
    'electricity',
    'الجيزة',
    '01000000003',
    'كهربائي منازل خبرة 8 سنين — توصيلات وإضاءة ولوحات مفاتيح وأعطال.',
    8,
    false,
    false,
    '2026-11-03T10:00:00',
  ),
  mkCraftsman(
    'seed-4',
    'حسن علي',
    'painting',
    'مصر الجديدة',
    '01000000004',
    'نقاش ودهانات ديكور خبرة 14 سنة — شقق كاملة وتشطيبات ومعجون.',
    14,
    true,
    false,
    '2026-11-04T10:00:00',
  ),
  mkCraftsman(
    'seed-5',
    'مصطفى سعيد',
    'ac',
    'أكتوبر',
    '01000000005',
    'فني تكييف خبرة 7 سنين — تركيب وصيانة وشحن فريون لجميع الأنواع.',
    7,
    true,
    true,
    '2026-11-05T10:00:00',
  ),
  mkCraftsman(
    'seed-6',
    'طارق محمود',
    'blacksmith',
    'شبرا',
    '01000000006',
    'حداد خبرة 18 سنة — أبواب حديد وسلالم وبرجولات وشغل فورجيه.',
    18,
    true,
    false,
    '2026-11-06T10:00:00',
  ),
  mkCraftsman(
    'seed-7',
    'إسلام أحمد',
    'aluminum',
    'حلوان',
    '01000000007',
    'فني ألوميتال خبرة 6 سنين — شبابيك وأبواب ومطابخ ألوميتال.',
    6,
    true,
    false,
    '2026-11-07T10:00:00',
  ),
  mkCraftsman(
    'seed-8',
    'يوسف خالد',
    'appliances',
    'الزمالك',
    '01000000008',
    'فني صيانة أجهزة خبرة 11 سنة — غسالات وتلاجات وبوتاجازات وسخانات.',
    11,
    true,
    true,
    '2026-11-08T10:00:00',
  ),
]

const seedUsers: User[] = [
  mkUser('seed-user-1', 'أحمد محمد', 'client@sanayei.local', '01111111111', 'client', null, '2026-11-15T09:00:00'),
  mkUser('seed-user-2', 'عمر إبراهيم', 'omar@sanayei.local', '01000000001', 'craftsman', 'seed-1', '2026-11-01T10:00:00'),
  mkUser('seed-user-3', 'محمود عبد الله', 'mahmoud@sanayei.local', '01000000002', 'craftsman', 'seed-2', '2026-11-02T10:00:00'),
  mkUser('seed-user-4', 'كريم عادل', 'karim@sanayei.local', '01000000003', 'craftsman', 'seed-3', '2026-11-03T10:00:00'),
  mkUser('seed-user-5', 'حسن علي', 'hassan@sanayei.local', '01000000004', 'craftsman', 'seed-4', '2026-11-04T10:00:00'),
  mkUser('seed-user-6', 'مصطفى سعيد', 'mostafa@sanayei.local', '01000000005', 'craftsman', 'seed-5', '2026-11-05T10:00:00'),
  mkUser('seed-user-7', 'طارق محمود', 'tarek@sanayei.local', '01000000006', 'craftsman', 'seed-6', '2026-11-06T10:00:00'),
  mkUser('seed-user-8', 'إسلام أحمد', 'eslam@sanayei.local', '01000000007', 'craftsman', 'seed-7', '2026-11-07T10:00:00'),
  mkUser('seed-user-9', 'يوسف خالد', 'youssef@sanayei.local', '01000000008', 'craftsman', 'seed-8', '2026-11-08T10:00:00'),
  mkUser('seed-user-10', 'سارة أحمد', 'sara@sanayei.local', '01111111112', 'client', null, '2026-11-16T09:00:00'),
  mkUser('seed-user-11', 'علي حسن', 'ali@sanayei.local', '01111111113', 'client', null, '2026-11-17T09:00:00'),
]

const seedRequests: Request[] = [
  {
    id: 'seed-req-1',
    customerId: 'seed-user-1',
    customerName: 'أحمد محمد',
    customerPhone: '01111111111',
    trade: 'plumbing',
    area: 'المعادي',
    address: 'شارع 9، المعادي',
    description: 'حنفية المطبخ بتسرب مياه ومحتاجة تغيير الجلدة.',
    photos: [],
    completionPhotos: [],
    craftsmanId: 'seed-2',
    status: 'new',
    price: null,
    paymentMethod: null,
    paymentStatus: 'unpaid',
    couponCode: null,
    discount: 0,
    commission: 0,
    payout: 0,
    preferredDate: null,
    preferredTime: null,
    urgent: false,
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
    createdAt: '2026-11-15T09:00:00',
    isSeed: true,
  },
]

function copyUser(user: User): User {
  return { ...user, permissions: [...user.permissions], favorites: [...user.favorites] }
}

function copyCraftsman(craftsman: Craftsman): Craftsman {
  return {
    ...craftsman,
    portfolio: [...craftsman.portfolio],
    schedule: { ...craftsman.schedule, days: [...craftsman.schedule.days] },
  }
}

function copyRequest(req: Request): Request {
  return {
    ...req,
    photos: [...req.photos],
    completionPhotos: [...req.completionPhotos],
    rejectedBy: [...req.rejectedBy],
  }
}

export function getSeedDB(): Database {
  return {
    users: seedUsers.map(copyUser),
    craftsmen: seedCraftsmen.map(copyCraftsman),
    requests: seedRequests.map(copyRequest),
    reviews: [],
    messages: [],
    complaints: [],
    notifications: [],
    coupons: [],
    support: [],
    homeProfiles: [],
    quotes: [],
  }
}
