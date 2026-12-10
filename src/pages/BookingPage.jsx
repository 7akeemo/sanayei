import { useEffect, useState } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import BookingForm from '../components/BookingForm.jsx'
import { TRADES } from '../data/trades.js'
import * as api from '../lib/api.js'
import { useLang } from '../LanguageContext.jsx'

export default function BookingPage({ user }) {
  const { craftsmanId } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const { t } = useLang()
  const [target, setTarget] = useState(null)
  const [isLoading, setIsLoading] = useState(Boolean(craftsmanId))
  const [missing, setMissing] = useState(false)

  let initialTrade = null
  const stateTrade = location.state && location.state.trade
  if (stateTrade && TRADES.some((tr) => tr.id === stateTrade)) initialTrade = stateTrade

  useEffect(() => {
    if (!craftsmanId) return
    let cancelled = false
    const fetchTarget = async () => {
      setIsLoading(true)
      try {
        const data = await api.getCraftsman(craftsmanId)
        if (!cancelled) setTarget(data)
      } catch {
        if (!cancelled) setMissing(true)
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }
    fetchTarget()
    return () => {
      cancelled = true
    }
  }, [craftsmanId])

  const createBooking = async (data) => {
    await api.createRequest(data)
    navigate('/my-requests')
  }

  const goBackToDirectory = () => navigate('/craftsmen')

  if (!user) {
    return <Navigate to="/auth" state={{ notice: 'booking.needLogin' }} replace />
  }

  if (isLoading) return <p className="empty">{t('common.loading')}</p>
  if (missing) return <p className="empty">{t('craftsmen.notFound')}</p>

  if (craftsmanId && target && !target.verified) {
    return (
      <section className="section">
        <p className="empty">{t('craftsmen.bookDisabledUnverified')}</p>
        <div className="form-actions">
          <button type="button" className="btn-secondary" onClick={goBackToDirectory}>
            {t('nav.craftsmen')}
          </button>
        </div>
      </section>
    )
  }

  return (
    <BookingForm
      craftsman={target}
      user={user}
      initialTrade={initialTrade}
      onSubmit={createBooking}
      onCancel={() => navigate(-1)}
    />
  )
}
