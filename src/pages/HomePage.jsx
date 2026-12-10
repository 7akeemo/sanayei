import { useNavigate } from 'react-router-dom'
import CraftsmanCard from '../components/CraftsmanCard.jsx'
import HowItWorks from '../components/HowItWorks.jsx'
import TradeGrid from '../components/TradeGrid.jsx'
import { useLang } from '../LanguageContext.jsx'
import { roleOf } from '../lib/roles.js'

export default function HomePage({ craftsmen, requests, reviews, user, favorites, onToggleFavorite, onBook }) {
  const { t } = useLang()
  const navigate = useNavigate()

  let finishedJobs = 0
  for (const r of requests) {
    if (r.status === 'done') finishedJobs += 1
  }

  const rated = []
  for (const c of craftsmen) {
    const count = c.rating ? c.rating.count || 0 : 0
    if (count > 0) rated.push(c)
  }
  rated.sort((a, b) => {
    const ra = a.rating ? a.rating.average || 0 : 0
    const rb = b.rating ? b.rating.average || 0 : 0
    return rb - ra
  })
  const topCraftsmen = rated.slice(0, 4)

  const goToGeneralBooking = () => {
    if (!user) {
      navigate('/auth', { state: { notice: 'booking.needLogin' } })
      return
    }
    navigate('/book')
  }

  const featuredCards = topCraftsmen.map((c) => (
    <CraftsmanCard
      key={c.id}
      craftsman={c}
      user={user}
      isFavorite={favorites.includes(c.id)}
      onToggleFavorite={onToggleFavorite}
      onBook={onBook}
    />
  ))

  return (
    <>
      <section className="hero">
        <h2>{t('home.heroTitle')}</h2>
        <p>{t('home.heroSubtitle')}</p>
        {roleOf(user) !== 'admin' && (
          <button className="btn-primary" onClick={goToGeneralBooking}>
            {t('home.generalRequestBtn')}
          </button>
        )}
        <div className="stats-bar">
          <div className="stat">
            <strong>{craftsmen.length}</strong>
            <span>{t('home.statsCraftsmen')}</span>
          </div>
          <div className="stat">
            <strong>{finishedJobs}</strong>
            <span>{t('home.statsJobs')}</span>
          </div>
          <div className="stat">
            <strong>{reviews.length}</strong>
            <span>{t('home.statsReviews')}</span>
          </div>
        </div>
      </section>

      <HowItWorks />
      <TradeGrid />

      <section className="section">
        <h2>{t('home.featuredTitle')}</h2>
        {topCraftsmen.length === 0 ? (
          <p className="empty">{t('home.noFeatured')}</p>
        ) : (
          <div className="cards-grid">{featuredCards}</div>
        )}
      </section>
    </>
  )
}
