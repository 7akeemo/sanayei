import { Link } from 'react-router-dom'
import Stars from './Stars.jsx'
import { CheckIcon, HeartIcon, TradeIcon } from './icons.jsx'
import { tradeName } from '../data/trades.js'
import { useLang } from '../LanguageContext.jsx'
import { roleOf } from '../lib/roles.js'

export default function CraftsmanCard({ craftsman, user, isFavorite, onToggleFavorite, onBook }) {
  const { lang, t } = useLang()
  const isAdmin = roleOf(user) === 'admin'
  const ratingInfo = craftsman.rating || { average: 0, count: 0 }
  const ratingAvg = ratingInfo.average
  const ratingCount = ratingInfo.count
  const doneJobs = craftsman.completedJobs || 0
  const mayFavorite = user && user.role === 'client'

  let ratingText = t('common.noRating')
  if (ratingAvg > 0) {
    ratingText = ratingAvg + ' (' + ratingCount + ' ' + t('common.reviews') + ')'
  }

  let availabilityClass = 'availability off'
  let availabilityText = t('common.unavailable')
  if (craftsman.available) {
    availabilityClass = 'availability on'
    availabilityText = t('common.available')
  }

  let avatarContent = <TradeIcon trade={craftsman.trade} size={32} />
  if (craftsman.photo) {
    avatarContent = <img src={craftsman.photo} alt="" />
  }

  const favClass = isFavorite ? 'fav-btn active' : 'fav-btn'
  const favLabel = isFavorite ? t('craftsmen.removeFavorite') : t('craftsmen.addFavorite')

  return (
    <article className="craftsman-card">
      <div className="craftsman-top">
        <span className="craftsman-avatar">{avatarContent}</span>
        <div>
          <h3>
            {craftsman.name}
            {craftsman.verified && (
              <span className="verified-badge">
                <CheckIcon size={13} /> {t('common.verified')}
              </span>
            )}
          </h3>
          <p className="muted">
            {tradeName(craftsman.trade, lang)} • {craftsman.area}
          </p>
        </div>
        <span className={availabilityClass}>{availabilityText}</span>
      </div>

      <p className="craftsman-bio">{craftsman.bio}</p>

      <div className="craftsman-meta">
        <span className="stars-row">
          <Stars value={ratingAvg} />
          {ratingText}
        </span>
        <span>
          {doneJobs} {t('common.completedJobs')}
        </span>
        <span>
          {t('common.experienceYears')} {craftsman.experienceYears}
        </span>
        {craftsman.availableNow && (
          <span className="availability on">{t('urgent.availableNowBadge')}</span>
        )}
        {craftsman.reliabilityScore !== null && craftsman.reliabilityScore !== undefined && (
          <span className="warranty-badge">
            {t('reliability.badge')} {craftsman.reliabilityScore}%
          </span>
        )}
      </div>

      <div className="card-actions">
        {!isAdmin && (
          <button
            className="btn-primary"
            disabled={!craftsman.available}
            onClick={() => onBook(craftsman)}
          >
            {t('common.book')}
          </button>
        )}
        <Link to={'/craftsmen/' + craftsman.id} className="btn-secondary" style={{ textDecoration: 'none' }}>
          {t('common.viewProfile')}
        </Link>
        {mayFavorite && (
          <button className={favClass} onClick={() => onToggleFavorite(craftsman.id)} aria-label={favLabel}>
            <HeartIcon size={24} filled={isFavorite} />
          </button>
        )}
      </div>
      {!isAdmin && !craftsman.available && <p className="muted">{t('craftsmen.bookDisabled')}</p>}
    </article>
  )
}
