// فصل الأدوار في الواجهة: كل الدوال هنا نقية (من غير React) عشان نختبرها بسهولة.
// App.jsx بيستعملها للتوجيه والحراسة، والـHeader بيستعملها للقايمة.
//
// الأدوار: guest (زائر) | client (عميل) | craftsman (حرفي) | admin (أدمن/سوبر أدمن)

export function roleOf(user) {
  if (!user) return 'guest'
  if (user.role === 'admin' || user.role === 'super_admin') return 'admin'
  if (user.craftsmanId || user.role === 'craftsman') return 'craftsman'
  return 'client'
}

// الصفحة الرئيسية الحقيقية لكل دور
export function homePathFor(user) {
  const role = roleOf(user)
  if (role === 'craftsman') return '/dashboard'
  if (role === 'admin') return '/admin'
  return '/'
}

// مين مسموح له يدخل كل مسار. public = أي حد.
const ROUTE_ACCESS = [
  { match: (p) => p === '/', roles: ['guest', 'client', 'admin'] },
  { match: (p) => p === '/craftsmen' || p.startsWith('/craftsmen/'), roles: ['guest', 'client', 'admin'] },
  { match: (p) => p === '/book' || p.startsWith('/book/'), roles: ['client', 'admin'] },
  { match: (p) => p === '/my-requests', roles: ['client', 'admin'] },
  { match: (p) => p === '/home-profile', roles: ['client', 'admin'] },
  { match: (p) => p === '/dashboard', roles: ['craftsman'] },
  { match: (p) => p === '/admin', roles: ['admin'] },
  { match: (p) => p === '/faq', roles: ['guest', 'client', 'craftsman', 'admin'] },
  { match: (p) => p === '/auth', roles: ['guest', 'client', 'craftsman', 'admin'] },
]

// الحراسة: بترجّع { allow: true } أو { allow: false, redirect, notice? }
export function guardRoute(user, path) {
  const rule = ROUTE_ACCESS.find((r) => r.match(path))
  if (!rule) return { allow: true }
  const role = roleOf(user)
  if (rule.roles.includes(role)) return { allow: true }
  if (role === 'guest') {
    const notice =
      path === '/dashboard'
        ? 'dash.loginRequired'
        : path === '/admin'
          ? 'admin.noPermission'
          : path === '/my-requests'
            ? 'requests.loginRequired'
            : path === '/home-profile'
              ? 'home.loginRequired'
              : 'booking.needLogin'
    return { allow: false, redirect: '/auth', notice }
  }
  return { allow: false, redirect: homePathFor(user) }
}

// قايمة الهيدر لكل دور (المفتاح = مفتاح الترجمة)
export function navLinksFor(user) {
  const role = roleOf(user)
  if (role === 'craftsman') {
    return [
      { to: '/dashboard', labelKey: 'nav.dashboard', exact: true },
      { to: '/faq', labelKey: 'nav.faq' },
    ]
  }
  if (role === 'admin') {
    return [
      { to: '/', labelKey: 'nav.home', exact: true },
      { to: '/craftsmen', labelKey: 'nav.craftsmen' },
      { to: '/admin', labelKey: 'admin.title', exact: true },
      { to: '/faq', labelKey: 'nav.faq' },
    ]
  }
  const links = [
    { to: '/', labelKey: 'nav.home', exact: true },
    { to: '/craftsmen', labelKey: 'nav.craftsmen' },
    { to: '/my-requests', labelKey: 'nav.myRequests' },
  ]
  if (role === 'client') links.push({ to: '/home-profile', labelKey: 'nav.homeProfile' })
  links.push({ to: '/faq', labelKey: 'nav.faq' })
  return links
}
