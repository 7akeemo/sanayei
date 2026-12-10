import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import Header from './components/Header.jsx'
import BannedScreen from './components/BannedScreen.jsx'
import EmailVerificationScreen from './components/EmailVerificationScreen.jsx'
import HomePage from './pages/HomePage.jsx'
import CraftsmenPage from './pages/CraftsmenPage.jsx'
import CraftsmanProfilePage from './pages/CraftsmanProfilePage.jsx'
import BookingPage from './pages/BookingPage.jsx'
import MyRequestsPage from './pages/MyRequestsPage.jsx'
import HomeProfilePage from './pages/HomeProfilePage.jsx'
import WorkerDashboardPage from './pages/WorkerDashboardPage.jsx'
import AdminPage from './pages/AdminPage.jsx'
import AuthPage from './pages/AuthPage.jsx'
import FaqPage from './pages/FaqPage.jsx'
import { useLang } from './LanguageContext.jsx'
import * as api from './lib/api.js'
import { guardRoute, homePathFor, roleOf } from './lib/roles.js'

const THEME_STORAGE_KEY = 'sanayei_theme'

function readStoredUser() {
  let raw = null
  try {
    raw = localStorage.getItem(api.USER_KEY)
  } catch {
    return null
  }
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw)
    return parsed || null
  } catch {
    return null
  }
}

function readStoredTheme() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY)
    return saved || 'light'
  } catch {
    return 'light'
  }
}

function saveStoredUser(nextUser) {
  try {
    localStorage.setItem(api.USER_KEY, JSON.stringify(nextUser))
  } catch {
  }
}

export default function App() {
  const { t } = useLang()
  const navigate = useNavigate()

  const [currentUser, setCurrentUser] = useState(readStoredUser)
  const [appearance, setAppearance] = useState(readStoredTheme)
  const [catalog, setCatalog] = useState({ craftsmen: [], requests: [], reviews: [] })
  const [ownCraftsman, setOwnCraftsman] = useState(null)
  const [ownCraftsmanBusy, setOwnCraftsmanBusy] = useState(() => {
    const saved = readStoredUser()
    return Boolean(saved && saved.craftsmanId)
  })
  const [isLoading, setIsLoading] = useState(true)
  const [loadFailure, setLoadFailure] = useState('')

  const userSnapshotRef = useRef(currentUser)
  userSnapshotRef.current = currentUser

  // الحساب اللي لسه مأكّدش إيميله بيشوف شاشة التأكيد بس، ومفيش داعي نطلب منه
  // بيانات الموقع (السيرفر بيرفضها أصلًا).
  const pendingVerification = Boolean(
    currentUser &&
      currentUser.role !== 'admin' &&
      currentUser.role !== 'super_admin' &&
      currentUser.emailVerified !== true,
  )
  const pendingVerificationRef = useRef(pendingVerification)
  pendingVerificationRef.current = pendingVerification

  useEffect(() => {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, appearance)
    } catch {
    }
    document.documentElement.dataset.theme = appearance
  }, [appearance])

  async function fetchOwnCraftsman(craftsmanId) {
    if (!craftsmanId) {
      setOwnCraftsman(null)
      setOwnCraftsmanBusy(false)
      return
    }
    setOwnCraftsmanBusy(true)
    let detail = null
    try {
      detail = await api.getCraftsman(craftsmanId)
    } catch {
      detail = null
    }
    setOwnCraftsman(detail)
    setOwnCraftsmanBusy(false)
  }

  const reloadData = useCallback(async () => {
    let loaded = null
    try {
      const craftsmen = await api.getCraftsmen()
      const canLoadRequests = Boolean(userSnapshotRef.current) && !pendingVerificationRef.current
      const requests = canLoadRequests ? await api.getRequests() : []
      const reviews = await api.getReviews()
      loaded = { craftsmen, requests, reviews }
    } catch {
      loaded = null
    }
    if (loaded) {
      setCatalog(loaded)
      setLoadFailure('')
    } else {
      setLoadFailure(t('common.serverError'))
    }
    setIsLoading(false)
    fetchOwnCraftsman(userSnapshotRef.current && userSnapshotRef.current.craftsmanId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t])

  const syncSession = useCallback(async () => {
    const current = userSnapshotRef.current
    if (!current) return
    let me = null
    try {
      me = await api.getMe()
    } catch (err) {
      if (err.status === 401) setCurrentUser(null)
      return
    }
    if (JSON.stringify(me) !== JSON.stringify(current)) {
      setCurrentUser(me)
      saveStoredUser(me)
    }
  }, [])

  useEffect(() => {
    reloadData()
    syncSession()
    const timer = setInterval(() => {
      reloadData()
      syncSession()
    }, 20000)
    return () => clearInterval(timer)
  }, [reloadData, syncSession])

  useEffect(() => {
    const onSessionEnded = () => setCurrentUser(null)
    window.addEventListener('sanayei:session-ended', onSessionEnded)
    return () => window.removeEventListener('sanayei:session-ended', onSessionEnded)
  }, [])

  useEffect(() => {
    fetchOwnCraftsman(currentUser && currentUser.craftsmanId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser && currentUser.craftsmanId])

  function handleSignedIn(loggedUser) {
    setCurrentUser(loggedUser)
    if (loggedUser.craftsmanId) setOwnCraftsmanBusy(true)
    saveStoredUser(loggedUser)
    reloadData()
    navigate(homePathFor(loggedUser))
  }

  function handleVerified(verifiedUser) {
    const nextUser = { ...(verifiedUser || currentUser), emailVerified: true }
    // بنحدّث المرجعين فورًا قبل إعادة التحميل، وإلا الطلب هيتبني على حالة
    // «لسه مأكّدش» القديمة والبيانات مش هتوصل غير بعد الـ polling.
    userSnapshotRef.current = nextUser
    pendingVerificationRef.current = false
    setCurrentUser(nextUser)
    saveStoredUser(nextUser)
    reloadData()
    if (roleOf(nextUser) === 'craftsman') navigate('/dashboard')
  }

  function signOut() {
    setCurrentUser(null)
    try {
      localStorage.removeItem(api.USER_KEY)
    } catch {
    }
    api.logout()
    navigate('/')
  }

  const favoriteIds = (currentUser && currentUser.favorites) || []

  async function toggleFavorite(craftsmanId) {
    if (!currentUser) {
      navigate('/auth')
      return
    }
    const alreadyFavorite = favoriteIds.includes(craftsmanId)
    try {
      if (alreadyFavorite) {
        await api.removeFavorite(currentUser.id, craftsmanId)
      } else {
        await api.addFavorite(currentUser.id, craftsmanId)
      }
      let updatedFavorites
      if (alreadyFavorite) {
        updatedFavorites = favoriteIds.filter((id) => id !== craftsmanId)
      } else {
        updatedFavorites = favoriteIds.concat(craftsmanId)
      }
      const updatedUser = { ...currentUser, favorites: updatedFavorites }
      setCurrentUser(updatedUser)
      saveStoredUser(updatedUser)
    } catch {
    }
  }

  function startBooking(craftsman) {
    if (!currentUser) {
      navigate('/auth', { state: { notice: 'booking.needLogin' } })
      return
    }
    navigate('/book/' + craftsman.id)
  }

  function flipAppearance() {
    if (appearance === 'dark') {
      setAppearance('light')
    } else {
      setAppearance('dark')
    }
  }

  function retryLoad() {
    setIsLoading(true)
    reloadData()
  }

  // حارس الدور: لو الدور مش مسموح له بالمسار بنحوّله لصفحته (أو لصفحة الدخول للزائر).
  function guarded(path, element) {
    const verdict = guardRoute(currentUser, path)
    if (verdict.allow) return element
    if (verdict.notice) {
      return <Navigate to={verdict.redirect} state={{ notice: verdict.notice }} replace />
    }
    return <Navigate to={verdict.redirect} replace />
  }

  function dashboardElement() {
    if (currentUser && ownCraftsman) {
      return (
        <WorkerDashboardPage
          user={currentUser}
          craftsman={ownCraftsman}
          requests={catalog.requests}
          reviews={catalog.reviews}
          onRefresh={reloadData}
        />
      )
    }
    if (currentUser && currentUser.craftsmanId && ownCraftsmanBusy) {
      return <p className="empty">{t('common.loading')}</p>
    }
    return <Navigate to="/auth" state={{ notice: 'dash.loginRequired' }} replace />
  }

  function adminElement() {
    return <AdminPage user={currentUser} />
  }

  // صفحات العميل: الأدمن يقدر يفتحها (تصفّح) بس بيشوف رسالة بدل المحتوى.
  function clientOnly(element) {
    if (roleOf(currentUser) !== 'admin') return element
    return (
      <div className="card">
        <h2>{t('admin.clientOnlyTitle')}</h2>
        <p className="muted">{t('admin.clientOnlyBody')}</p>
        <button className="btn-primary" onClick={() => navigate('/admin')}>
          {t('admin.title')}
        </button>
      </div>
    )
  }

  function myRequestsElement() {
    return (
      <MyRequestsPage
        user={currentUser}
        craftsmen={catalog.craftsmen}
        requests={catalog.requests}
        reviews={catalog.reviews}
        onRefresh={reloadData}
      />
    )
  }

  function homeProfileElement() {
    return <HomeProfilePage user={currentUser} />
  }

  let mainContent
  if (currentUser && currentUser.banned) {
    mainContent = <BannedScreen user={currentUser} onLogout={signOut} />
  } else if (pendingVerification) {
    mainContent = (
      <EmailVerificationScreen user={currentUser} onVerified={handleVerified} onLogout={signOut} />
    )
  } else if (isLoading) {
    mainContent = <p className="empty">{t('common.loading')}</p>
  } else if (loadFailure) {
    mainContent = (
      <div className="card">
        <h2>{t('common.serverError')}</h2>
        <button className="btn-primary" onClick={retryLoad}>
          {t('common.retry')}
        </button>
      </div>
    )
  } else {
    mainContent = (
      <Routes>
        <Route
          path="/"
          element={guarded('/',
            <HomePage
              craftsmen={catalog.craftsmen}
              requests={catalog.requests}
              reviews={catalog.reviews}
              user={currentUser}
              favorites={favoriteIds}
              onToggleFavorite={toggleFavorite}
              onBook={startBooking}
            />
          )}
        />
        <Route
          path="/craftsmen"
          element={guarded('/craftsmen',
            <CraftsmenPage
              craftsmen={catalog.craftsmen}
              user={currentUser}
              favorites={favoriteIds}
              onToggleFavorite={toggleFavorite}
            />
          )}
        />
        <Route
          path="/craftsmen/:id"
          element={guarded('/craftsmen/x',
            <CraftsmanProfilePage
              user={currentUser}
              favorites={favoriteIds}
              onToggleFavorite={toggleFavorite}
            />
          )}
        />
        <Route path="/book" element={guarded('/book', clientOnly(<BookingPage user={currentUser} />))} />
        <Route
          path="/book/:craftsmanId"
          element={guarded('/book/x', clientOnly(<BookingPage user={currentUser} />))}
        />
        <Route path="/my-requests" element={guarded('/my-requests', clientOnly(myRequestsElement()))} />
        <Route path="/home-profile" element={guarded('/home-profile', clientOnly(homeProfileElement()))} />
        <Route path="/dashboard" element={guarded('/dashboard', dashboardElement())} />
        <Route path="/admin" element={guarded('/admin', adminElement())} />
        <Route path="/auth" element={<AuthPage onAuth={handleSignedIn} />} />
        <Route path="/faq" element={<FaqPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    )
  }

  return (
    <div className={'app role-' + roleOf(currentUser)}>
      <Header
        user={currentUser}
        hasCraftsman={ownCraftsman !== null}
        onLogout={signOut}
        theme={appearance}
        onToggleTheme={flipAppearance}
      />

      <main className="container">{mainContent}</main>
    </div>
  )
}
