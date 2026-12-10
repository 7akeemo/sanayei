import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import Stars from '../components/Stars.jsx'
import { CheckIcon, HeartIcon, TradeIcon } from '../components/icons.jsx'
import * as api from '../lib/api.js'
import { dayLabel, formatDate } from '../lib/helpers.js'
import { tradeName } from '../data/trades.js'
import { useLang } from '../LanguageContext.jsx'
import { roleOf } from '../lib/roles.js'

const DIMENSION_KEYS = ['tidiness', 'reliability', 'courtesy', 'quality']

export default function CraftsmanProfilePage({ user, favorites = [], onToggleFavorite }) {
  const { id } = useParams()
  const navigate = useNavigate()
  const { lang, t } = useLang()
  const isAdminUser = roleOf(user) === 'admin'
  const [profile, setProfile] = useState(null)
  const [profileReviews, setProfileReviews] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [missing, setMissing] = useState(false)

  useEffect(() => {
    let cancelled = false
    const fetchProfile = async () => {
      setIsLoading(true)
      try {
        const data = await api.getCraftsman(id)
        const revs = await api.getReviews({ craftsmanId: id })
        if (cancelled) return
        setProfile(data)
        if (Array.isArray(revs)) {
          setProfileReviews(revs)
        } else {
          setProfileReviews([])
        }
      } catch {
        if (!cancelled) setMissing(true)
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }
    fetchProfile()
    return () => {
      cancelled = true
    }
  }, [id])

  const bookThisCraftsman = () => {
    if (!user) {
      navigate('/auth', { state: { notice: 'craftsmen.loginToBook' } })
      return
    }
    navigate('/book/' + id)
  }

  if (isLoading) return <p className="empty">{t('craftsmen.loadingProfile')}</p>
  if (missing || !profile) return <p className="empty">{t('craftsmen.notFound')}</p>

  const ratingInfo = profile.rating || { average: 0, count: 0 }
  const avg = ratingInfo.average
  const total = ratingInfo.count
  const dimensionAverages = ratingInfo.dimensions || {
    tidiness: 0,
    reliability: 0,
    courtesy: 0,
    quality: 0,
  }
  const hasDimensionData = DIMENSION_KEYS.some((key) => dimensionAverages[key] > 0)
  const faved = favorites.includes(profile.id)
  const workHours = profile.schedule || { days: [], from: '', to: '' }
  const canFavorite = user && user.role === 'client'

  let ratingText = t('common.noRating')
  if (avg > 0) {
    ratingText = avg + ' (' + total + ' ' + t('common.reviews') + ')'
  }

  let availabilityClass = 'availability off'
  let availabilityText = t('common.unavailable')
  if (profile.available) {
    availabilityClass = 'availability on'
    availabilityText = t('common.available')
  }

  let avatarContent = <TradeIcon trade={profile.trade} size={56} />
  if (profile.photo) {
    avatarContent = <img src={profile.photo} alt="" />
  }

  let daySeparator = ', '
  if (lang === 'ar') daySeparator = '، '
  const workingDaysText = workHours.days.map((d) => dayLabel(d, lang)).join(daySeparator)

  const portfolioItems = []
  if (profile.portfolio) {
    for (let i = 0; i < profile.portfolio.length; i++) {
      portfolioItems.push(<img key={i} src={profile.portfolio[i]} alt="" />)
    }
  }

  const reviewItems = profileReviews.map((r) => (
    <div key={r.id} className="review-item">
      <div className="review-stars-row">
        <Stars value={r.rating} />
        {r.verifiedJob && (
          <span className="verified-badge">
            <CheckIcon size={13} /> {t('ratings.verifiedJob')}
          </span>
        )}
      </div>
      <p>
        <strong>{r.customerName}</strong> • {formatDate(r.createdAt, lang)}
      </p>
      {r.comment && <p>{r.comment}</p>}
    </div>
  ))

  const dimensionRows = DIMENSION_KEYS.map((key) => (
    <div key={key} className="dimension-row">
      <span>{t('ratings.' + key)}</span>
      <Stars value={dimensionAverages[key]} />
      <span className="muted">{dimensionAverages[key]}</span>
    </div>
  ))

  const favClass = faved ? 'fav-btn active' : 'fav-btn'
  const favLabel = faved ? t('craftsmen.removeFavorite') : t('craftsmen.addFavorite')

  return (
    <div className="section">
      <section className="card">
        <div className="profile-head">
          <span className="profile-avatar">{avatarContent}</span>
          <div className="profile-info">
            <h2>
              {profile.name}
              {profile.verified && (
                <span className="verified-badge">
                  <CheckIcon size={13} /> {t('common.verified')}
                </span>
              )}
            </h2>
            <p className="muted">
              {tradeName(profile.trade, lang)} • {profile.area}
            </p>
            <div className="craftsman-meta">
              <span className="stars-row">
                <Stars value={avg} />
                {ratingText}
              </span>
              <span>
                {profile.completedJobs || 0} {t('common.completedJobs')}
              </span>
              <span>
                {t('common.experienceYears')} {profile.experienceYears}
              </span>
              <span className={availabilityClass}>{availabilityText}</span>
              {profile.availableNow && (
                <span className="availability on">{t('urgent.availableNowBadge')}</span>
              )}
              {profile.reliabilityScore !== null && profile.reliabilityScore !== undefined && (
                <span className="warranty-badge">
                  {t('reliability.badge')} {profile.reliabilityScore}%
                </span>
              )}
            </div>
            {hasDimensionData && (
              <div className="dimension-breakdown" style={{ marginTop: 12 }}>
                <strong>{t('ratings.breakdownTitle')}</strong>
                {dimensionRows}
              </div>
            )}
            <div className="card-actions" style={{ marginTop: 12 }}>
              {!isAdminUser && (
                <button
                  className="btn-primary"
                  disabled={!profile.available || !profile.verified}
                  onClick={bookThisCraftsman}
                >
                  {t('common.book')}
                </button>
              )}
              {canFavorite && (
                <button
                  className={favClass}
                  onClick={() => onToggleFavorite(profile.id)}
                  aria-label={favLabel}
                >
                  <HeartIcon size={26} filled={faved} />
                </button>
              )}
            </div>
            {!isAdminUser && !profile.available && <p className="muted">{t('craftsmen.bookDisabled')}</p>}
            {!isAdminUser && profile.available && !profile.verified && (
              <p className="muted">{t('craftsmen.bookDisabledUnverified')}</p>
            )}
          </div>
        </div>
      </section>

      {profile.bio && (
        <section className="card">
          <h2>{t('craftsmen.bio')}</h2>
          <p>{profile.bio}</p>
        </section>
      )}

      <section className="card">
        <h2>{t('craftsmen.schedule')}</h2>
        {workHours.days.length > 0 ? (
          <>
            <p>
              <strong>{t('craftsmen.workingDays')}:</strong>{' '}
              {workingDaysText}
            </p>
            <p>
              <strong>{t('craftsmen.workingHours')}:</strong> {workHours.from} - {workHours.to}
            </p>
          </>
        ) : (
          <p className="muted">{t('craftsmen.noSchedule')}</p>
        )}
      </section>

      <section className="card">
        <h2>{t('craftsmen.portfolio')}</h2>
        {profile.portfolio && profile.portfolio.length > 0 ? (
          <div className="portfolio-grid">{portfolioItems}</div>
        ) : (
          <p className="muted">{t('craftsmen.noPortfolio')}</p>
        )}
      </section>

      <section className="card">
        <h2>{t('craftsmen.reviewsTitle')}</h2>
        <p className="muted">{t('ratings.verifiedOnlyNote')}</p>
        {profileReviews.length === 0 ? (
          <p className="muted">{t('craftsmen.noReviews')}</p>
        ) : (
          reviewItems
        )}
      </section>
    </div>
  )
}
