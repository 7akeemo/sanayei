import { useEffect, useMemo, useState } from 'react'
import ChatBox from '../components/ChatBox.jsx'
import SelfieCapture from '../components/SelfieCapture.jsx'
import Stars from '../components/Stars.jsx'
import { CheckIcon } from '../components/icons.jsx'
import * as api from '../lib/api.js'
import { DAYS, dayLabel, formatDate } from '../lib/helpers.js'
import { TRADES, tradeName } from '../data/trades.js'
import { useLang } from '../LanguageContext.jsx'

function initialProfileValues(craftsman) {
  const values = {}
  values.name = craftsman.name || ''
  values.trade = craftsman.trade || 'plumbing'
  values.area = craftsman.area || ''
  values.phone = craftsman.phone || ''
  if (craftsman.experienceYears === null || craftsman.experienceYears === undefined) {
    values.experienceYears = 0
  } else {
    values.experienceYears = craftsman.experienceYears
  }
  values.bio = craftsman.bio || ''
  return values
}

function initialScheduleValues(craftsman) {
  const schedule = craftsman.schedule || {}
  const days = schedule.days ? schedule.days.slice() : []
  return {
    days,
    from: schedule.from || '09:00',
    to: schedule.to || '18:00',
  }
}

function quoteExpiryText(quote, t) {
  if (quote.displayStatus === 'expired') return t('quotes.expired')
  const left = new Date(quote.expiresAt).getTime() - Date.now()
  if (left <= 0) return t('quotes.expired')
  const hours = Math.ceil(left / (60 * 60 * 1000))
  return t('quotes.expiresIn') + ' ' + hours + ' ' + t('quotes.hours')
}

function QuoteRequestCard({ request, craftsman, onQuoted }) {
  const { lang, t } = useLang()
  const [price, setPrice] = useState('')
  const [note, setNote] = useState('')
  const [working, setWorking] = useState(false)
  const [cardError, setCardError] = useState('')

  const myQuote = request.myQuote || null
  const problemPhotos = request.photos || []
  const problemThumbs = problemPhotos.map((url) => (
    <a key={url} href={url} target="_blank" rel="noreferrer">
      <img src={url} alt="" />
    </a>
  ))

  const submitQuote = async () => {
    const value = Number(price)
    if (!value || value <= 0) {
      setCardError(t('quotes.priceRequired'))
      return
    }
    setCardError('')
    setWorking(true)
    try {
      await api.submitQuote(request.id, { price: value, note: note.trim() })
      onQuoted()
    } catch (err) {
      setCardError(err.message || t('error.generic'))
    } finally {
      setWorking(false)
    }
  }

  let addressSuffix = ''
  if (request.address) addressSuffix = ' — ' + request.address
  let timeSuffix = ''
  if (request.preferredTime) timeSuffix = ' — ' + request.preferredTime

  return (
    <article className="request-card">
      <div className="request-head">
        <strong>{tradeName(request.trade, lang)}</strong>
        <span className="status status-new">{t('status.new')}</span>
      </div>

      <p>{request.description}</p>

      {problemPhotos.length > 0 && (
        <div>
          <p className="muted">{t('photos.problemTitle')}</p>
          <div className="portfolio-grid">{problemThumbs}</div>
        </div>
      )}

      <p className="muted">
        {request.area}
        {addressSuffix}
      </p>
      <p className="muted">
        {t('requests.createdAt')}: {formatDate(request.createdAt, lang)}
      </p>
      {request.preferredDate && (
        <p className="muted">
          {t('requests.preferredDate')}: {formatDate(request.preferredDate, lang)}
          {timeSuffix}
        </p>
      )}
      {request.urgent && <span className="status status-accepted">{t('requests.urgent')}</span>}

      {cardError && <p className="form-error">{cardError}</p>}

      {myQuote ? (
        <p>
          {t('quotes.yourQuote')}: {myQuote.price} {t('common.currency')} •{' '}
          {t('quotes.' + myQuote.displayStatus)} • {quoteExpiryText(myQuote, t)}
        </p>
      ) : (
        <div className="review-box">
          <div className="accept-row">
            <input
              type="number"
              min="1"
              placeholder={t('quotes.priceLabel')}
              value={price}
              onChange={(e) => setPrice(e.target.value)}
            />
            <button
              className="btn-primary"
              onClick={submitQuote}
              disabled={working || !craftsman.verified}
            >
              {t('quotes.sendQuote')}
            </button>
          </div>
          <input
            type="text"
            placeholder={t('quotes.notePlaceholder')}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
      )}
    </article>
  )
}

function RateClientForm({ request, onRated }) {
  const { t } = useLang()
  const [stars, setStars] = useState(5)
  const [note, setNote] = useState('')
  const [formError, setFormError] = useState('')
  const [working, setWorking] = useState(false)

  const submitRating = async () => {
    if (!stars) {
      setFormError(t('error.reviewRequired'))
      return
    }
    setWorking(true)
    try {
      await api.rateClient(request.id, { rating: stars, comment: note.trim() })
      onRated()
    } catch (err) {
      setFormError(err.message || t('error.generic'))
    } finally {
      setWorking(false)
    }
  }

  return (
    <div className="review-box">
      <p>{t('dash.rateClient')}</p>
      <Stars value={stars} onChange={setStars} />
      <input
        type="text"
        placeholder={t('dash.rateComment')}
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      {formError && <p className="form-error">{formError}</p>}
      <button className="btn-primary" onClick={submitRating} disabled={working}>
        {t('common.send')}
      </button>
    </div>
  )
}

function RequestCard({ request, craftsman, user, prices: priceDrafts, setPrice: updatePrice, onAction: afterAction, onRated: afterRated }) {
  const { lang, t } = useLang()
  const [working, setWorking] = useState(false)
  const [cardError, setCardError] = useState('')
  const [uploadingPhotos, setUploadingPhotos] = useState(false)
  const [etaMinutes, setEtaMinutes] = useState(30)

  const fresh = request.status === 'new'
  const accepted = request.status === 'accepted'
  const inProgress = request.status === 'in_progress'
  const finished = request.status === 'done'
  const trackingState = request.trackingStatus || 'none'
  const trackingStateKey =
    trackingState === 'on_my_way'
      ? 'tracking.stateOnWay'
      : trackingState === 'arrived'
        ? 'tracking.stateArrived'
        : 'tracking.stateNone'
  const chatAllowed = ['accepted', 'in_progress', 'done'].includes(request.status)
  const settled = request.paymentStatus === 'paid' || request.paymentStatus === 'released'

  const perform = async (action) => {
    setCardError('')
    setWorking(true)
    try {
      await action()
      afterAction()
    } catch (err) {
      setCardError(err.message || t('error.generic'))
    } finally {
      setWorking(false)
    }
  }

  const acceptRequest = () => {
    const price = Number(priceDrafts[request.id])
    if (!price || price <= 0) {
      setCardError(t('dash.priceRequired'))
      return
    }
    perform(() =>
      api.updateRequest(request.id, { status: 'accepted', price, craftsmanId: craftsman.id }),
    )
  }

  const rejectRequest = () => {
    if (!request.craftsmanId) {
      perform(() => api.updateRequest(request.id, { rejectBy: craftsman.id }))
    } else {
      perform(() => api.updateRequest(request.id, { status: 'rejected' }))
    }
  }

  const startJob = () => perform(() => api.updateRequest(request.id, { status: 'in_progress' }))
  const finishJob = () => perform(() => api.updateRequest(request.id, { status: 'done' }))

  const startTracking = () => {
    perform(() => api.startTracking(request.id, { etaMinutes: Number(etaMinutes) }))
  }
  const arriveTracking = () => perform(() => api.arriveTracking(request.id))

  const uploadCompletionPhotos = (e) => {
    const files = e.target.files
    if (!files || files.length === 0) return
    setUploadingPhotos(true)
    perform(() => api.uploadCompletionPhotos(request.id, files)).finally(() => {
      setUploadingPhotos(false)
      e.target.value = ''
    })
  }

  const problemPhotos = request.photos || []
  const completionPhotos = request.completionPhotos || []

  const problemThumbs = problemPhotos.map((url) => (
    <a key={url} href={url} target="_blank" rel="noreferrer">
      <img src={url} alt="" />
    </a>
  ))

  const completionThumbs = completionPhotos.map((url) => (
    <a key={url} href={url} target="_blank" rel="noreferrer">
      <img src={url} alt="" />
    </a>
  ))

  let addressSuffix = ''
  if (request.address) addressSuffix = ' — ' + request.address
  let timeSuffix = ''
  if (request.preferredTime) timeSuffix = ' — ' + request.preferredTime

  return (
    <article className="request-card">
      <div className="request-head">
        <strong>
          {tradeName(request.trade, lang)} — {request.customerName}
        </strong>
        <span className={'status status-' + request.status}>{t('status.' + request.status)}</span>
      </div>

      <p>{request.description}</p>

      {problemPhotos.length > 0 && (
        <div>
          <p className="muted">{t('photos.problemTitle')}</p>
          <div className="portfolio-grid">{problemThumbs}</div>
        </div>
      )}

      {completionPhotos.length > 0 && (
        <div>
          <p className="muted">{t('photos.completionTitle')}</p>
          <div className="portfolio-grid">{completionThumbs}</div>
        </div>
      )}

      {inProgress && completionPhotos.length < 5 && (
        <div>
          <label className="btn-secondary file-label">
            {uploadingPhotos ? t('photos.uploading') : t('photos.addCompletionPhotos')}
            <input
              type="file"
              accept="image/*"
              multiple
              onChange={uploadCompletionPhotos}
              hidden
              disabled={uploadingPhotos}
            />
          </label>
          <p className="muted">{t('photos.maxHint')}</p>
        </div>
      )}

      <p className="muted">
        {request.area}
        {addressSuffix}
      </p>
      <p className="muted">
        {t('requests.createdAt')}: {formatDate(request.createdAt, lang)}
      </p>
      {request.preferredDate && (
        <p className="muted">
          {t('requests.preferredDate')}: {formatDate(request.preferredDate, lang)}
          {timeSuffix}
        </p>
      )}
      {request.urgent && <span className="status status-accepted">{t('requests.urgent')}</span>}

      <p>
        {t('dash.clientPhone')}: <strong dir="ltr">{request.customerPhone}</strong>
      </p>

      {request.price > 0 && (
        <p>
          {t('requests.agreedPrice')}: {request.price} {t('common.currency')} •{' '}
          {settled ? t('requests.paid') : t('requests.unpaid')}
        </p>
      )}
      {finished && request.payout > 0 && (
        <p>
          {t('requests.payout')}: {request.payout} {t('common.currency')}
        </p>
      )}
      {request.status === 'cancelled' &&
        request.paymentStatus === 'refunded' &&
        request.cancellationFee > 0 && (
          <p>
            {t('cancel.fee')}: {request.cancellationFee} {t('common.currency')}
          </p>
        )}

      {cardError && <p className="form-error">{cardError}</p>}

      {fresh && (
        <div className="accept-row">
          <input
            type="number"
            min="1"
            placeholder={t('dash.priceLabel')}
            value={priceDrafts[request.id] || ''}
            onChange={(e) => updatePrice(request.id, e.target.value)}
          />
          <button
            className="btn-primary"
            onClick={acceptRequest}
            disabled={working || !craftsman.verified}
          >
            {t('dash.accept')}
          </button>
          <button className="btn-danger" onClick={rejectRequest} disabled={working}>
            {t('dash.reject')}
          </button>
        </div>
      )}

      {accepted && (
        <div>
          <p className="muted">
            {t('tracking.title')}: {t(trackingStateKey)}
          </p>
          {trackingState === 'none' && (
            <div className="accept-row">
              <input
                type="number"
                min="5"
                max="120"
                placeholder={t('tracking.etaLabel')}
                value={etaMinutes}
                onChange={(e) => setEtaMinutes(e.target.value)}
              />
              <button className="btn-secondary" onClick={startTracking} disabled={working}>
                {t('tracking.start')}
              </button>
            </div>
          )}
          {trackingState === 'on_my_way' && (
            <div className="form-actions">
              <button className="btn-secondary" onClick={arriveTracking} disabled={working}>
                {t('tracking.arrive')}
              </button>
            </div>
          )}
          <div className="form-actions">
            <button className="btn-primary" onClick={startJob} disabled={working || !settled}>
              {t('dash.start')}
            </button>
          </div>
        </div>
      )}

      {inProgress && (
        <div className="form-actions">
          <button className="btn-primary" onClick={finishJob} disabled={working}>
            {t('dash.finish')}
          </button>
        </div>
      )}

      {chatAllowed && (
        <ChatBox
          request={request}
          user={user}
          craftsmanName={craftsman.name}
          customerName={request.customerName}
        />
      )}

      {finished && !request.clientRating && <RateClientForm request={request} onRated={afterRated} />}
      {finished && request.clientRating && (
        <div className="review-item">
          <Stars value={request.clientRating.rating} />
          {request.clientRating.comment && <p>{request.clientRating.comment}</p>}
        </div>
      )}
    </article>
  )
}

export default function WorkerDashboardPage({ user, craftsman, requests, reviews, onRefresh }) {
  const { lang, t } = useLang()
  const [activeTab, setActiveTab] = useState('new')
  const [priceDrafts, setPriceDrafts] = useState({})
  const [notice, setNotice] = useState('')
  const [pageError, setPageError] = useState('')
  const [working, setWorking] = useState(false)

  const [isEditing, setIsEditing] = useState(false)
  const [profileDraft, setProfileDraft] = useState(() => initialProfileValues(craftsman))
  const [scheduleDraft, setScheduleDraft] = useState(() => initialScheduleValues(craftsman))

  const [frontIdFile, setFrontIdFile] = useState(null)
  const [backIdFile, setBackIdFile] = useState(null)
  const [selfieFile, setSelfieFile] = useState(null)
  const [openRequests, setOpenRequests] = useState(null)
  const [openError, setOpenError] = useState('')

  const [isUploading, setIsUploading] = useState(false)

  const loadOpenRequests = async () => {
    try {
      const result = await api.getOpenQuoteRequests()
      setOpenRequests(result.requests || [])
    } catch (err) {
      setOpenError(err.message || t('error.generic'))
      setOpenRequests([])
    }
  }

  useEffect(() => {
    if (activeTab !== 'quotes') return undefined
    let abandoned = false
    api
      .getOpenQuoteRequests()
      .then((result) => {
        if (!abandoned) setOpenRequests(result.requests || [])
      })
      .catch((err) => {
        if (!abandoned) {
          setOpenError(err.message || t('error.generic'))
          setOpenRequests([])
        }
      })
    return () => {
      abandoned = true
    }
  }, [activeTab])

  const relevantRequests = useMemo(() => {
    const mine = []
    for (const r of requests) {
      const assignedToMe = r.craftsmanId === craftsman.id
      const openForMyTrade =
        r.craftsmanId === null && r.trade === craftsman.trade && r.status === 'new'
      const rejectedByMe = (r.rejectedBy || []).includes(craftsman.id)
      if ((assignedToMe || openForMyTrade) && !rejectedByMe) mine.push(r)
    }
    return mine
  }, [requests, craftsman])

  const freshList = []
  const busyList = []
  const finishedList = []
  const cancelledList = []
  for (const r of relevantRequests) {
    if (r.status === 'new') freshList.push(r)
    if (r.status === 'accepted' || r.status === 'in_progress') busyList.push(r)
    if (r.status === 'done') finishedList.push(r)
    if (r.status === 'cancelled') cancelledList.push(r)
  }

  let visibleList = finishedList
  if (activeTab === 'new') visibleList = freshList
  if (activeTab === 'active') visibleList = busyList
  if (activeTab === 'cancelled') visibleList = cancelledList

  let earnings = 0
  for (const r of finishedList) {
    if (r.paymentStatus === 'released') earnings += r.payout || 0
  }

  let feeIncome = 0
  for (const r of cancelledList) {
    if (r.paymentStatus === 'refunded') feeIncome += r.cancellationFee || 0
  }
  const totalEarnings = Math.round((earnings + feeIncome) * 100) / 100

  const receivedReviews = useMemo(() => {
    const mine = []
    for (const r of reviews) {
      if (r.craftsmanId === craftsman.id) mine.push(r)
    }
    return mine
  }, [reviews, craftsman])

  let averageScore = 0
  if (craftsman.rating && craftsman.rating.average !== null && craftsman.rating.average !== undefined) {
    averageScore = craftsman.rating.average
  } else if (receivedReviews.length > 0) {
    let total = 0
    for (const r of receivedReviews) total += r.rating
    averageScore = total / receivedReviews.length
  }

  const updatePriceDraft = (requestId, value) => {
    setPriceDrafts((prev) => {
      const next = { ...prev }
      next[requestId] = value
      return next
    })
  }

  const resetNotices = () => {
    setNotice('')
    setPageError('')
  }

  const flipAvailability = async () => {
    resetNotices()
    setWorking(true)
    try {
      await api.updateCraftsman(craftsman.id, { available: !craftsman.available })
      onRefresh()
    } catch (err) {
      setPageError(err.message || t('error.generic'))
    } finally {
      setWorking(false)
    }
  }

  const flipAvailableNow = async () => {
    resetNotices()
    setWorking(true)
    try {
      await api.updateCraftsman(craftsman.id, { availableNow: !craftsman.availableNow })
      onRefresh()
    } catch (err) {
      setPageError(err.message || t('error.generic'))
    } finally {
      setWorking(false)
    }
  }

  const beginEdit = () => {
    setProfileDraft(initialProfileValues(craftsman))
    setScheduleDraft(initialScheduleValues(craftsman))
    setIsEditing(true)
  }

  const toggleEdit = () => {
    if (isEditing) {
      setIsEditing(false)
    } else {
      beginEdit()
    }
  }

  const saveProfile = async (e) => {
    e.preventDefault()
    resetNotices()
    setWorking(true)
    const payload = { ...profileDraft }
    payload.experienceYears = Number(profileDraft.experienceYears)
    payload.schedule = scheduleDraft
    try {
      await api.updateCraftsman(craftsman.id, payload)
      setIsEditing(false)
      setNotice(t('dash.profileSaved'))
      onRefresh()
    } catch (err) {
      setPageError(err.message || t('error.generic'))
    } finally {
      setWorking(false)
    }
  }

  const flipDay = (dayId) => {
    setScheduleDraft((prev) => {
      let days
      if (prev.days.includes(dayId)) {
        days = prev.days.filter((d) => d !== dayId)
      } else {
        days = prev.days.concat(dayId)
      }
      return { ...prev, days }
    })
  }

  const updateProfileField = (field, value) => {
    setProfileDraft((prev) => {
      const next = { ...prev }
      next[field] = value
      return next
    })
  }

  const updateScheduleField = (field, value) => {
    setScheduleDraft((prev) => {
      const next = { ...prev }
      next[field] = value
      return next
    })
  }

  const uploadPortfolioPhoto = async (e) => {
    const files = e.target.files
    const file = files && files.length > 0 ? files[0] : null
    if (!file) return
    resetNotices()
    setIsUploading(true)
    try {
      const result = await api.uploadFile(file)
      const portfolio = (craftsman.portfolio || []).concat(result.url)
      await api.updateCraftsman(craftsman.id, { portfolio })
      setNotice(t('dash.photoAdded'))
      onRefresh()
    } catch (err) {
      setPageError(err.message || t('error.generic'))
    } finally {
      setIsUploading(false)
      e.target.value = ''
    }
  }

  const removePortfolioPhoto = async (url) => {
    resetNotices()
    try {
      const portfolio = (craftsman.portfolio || []).filter((u) => u !== url)
      await api.updateCraftsman(craftsman.id, { portfolio })
      onRefresh()
    } catch (err) {
      setPageError(err.message || t('error.generic'))
    }
  }

  const sendVerification = async () => {
    resetNotices()
    if (!frontIdFile || !backIdFile || !selfieFile) {
      setPageError(t('error.fileRequired'))
      return
    }
    setWorking(true)
    try {
      const formData = new FormData()
      formData.append('craftsmanId', craftsman.id)
      formData.append('idFront', frontIdFile)
      formData.append('idBack', backIdFile)
      formData.append('selfie', selfieFile)
      await api.submitVerification(formData)
      setNotice(t('auth.verificationSent'))
      onRefresh()
    } catch (err) {
      setPageError(err.message || t('error.generic'))
    } finally {
      setWorking(false)
    }
  }

  const onRated = () => {
    setNotice(t('dash.clientRated'))
    onRefresh()
  }

  const verifyState = craftsman.verificationStatus || 'none'

  let verificationHint = t('dash.verificationNone')
  if (verifyState === 'rejected') verificationHint = t('dash.verificationRejected')
  if (verifyState === 'reverification_required') verificationHint = t('dash.verificationReverification')

  let gateBanner = t('dash.verificationGateBanner')
  if (verifyState === 'reverification_required') gateBanner = t('dash.reverificationBanner')

  let emptyJobsText = t('dash.noDoneJobs')
  if (activeTab === 'new') emptyJobsText = t('dash.noNewRequests')
  if (activeTab === 'active') emptyJobsText = t('dash.noActiveJobs')
  if (activeTab === 'cancelled') emptyJobsText = t('cancel.noCancelledJobs')

  const tradeOptions = TRADES.map((tr) => (
    <option key={tr.id} value={tr.id}>
      {tradeName(tr.id, lang)}
    </option>
  ))

  const dayCheckboxes = DAYS.map((day) => (
    <label key={day.id} className="checkbox-row">
      <input
        type="checkbox"
        checked={scheduleDraft.days.includes(day.id)}
        onChange={() => flipDay(day.id)}
      />
      {dayLabel(day.id, lang)}
    </label>
  ))

  const jobCards = visibleList.map((r) => (
    <RequestCard
      key={r.id}
      request={r}
      craftsman={craftsman}
      user={user}
      prices={priceDrafts}
      setPrice={updatePriceDraft}
      onAction={onRefresh}
      onRated={onRated}
    />
  ))

  const quoteCards = (openRequests || []).map((r) => (
    <QuoteRequestCard
      key={r.id}
      request={r}
      craftsman={craftsman}
      onQuoted={loadOpenRequests}
    />
  ))

  const portfolio = craftsman.portfolio || []
  const portfolioItems = portfolio.map((url) => (
    <div key={url} className="portfolio-item">
      <img src={url} alt="" />
      <button
        type="button"
        className="btn-danger"
        onClick={() => removePortfolioPhoto(url)}
        aria-label={t('dash.removePhoto')}
      >
        ✕
      </button>
    </div>
  ))

  const reviewItems = receivedReviews.map((review) => (
    <div key={review.id} className="review-item">
      <strong>{review.customerName}</strong> — <Stars value={review.rating} />
      <p>{review.comment}</p>
      <small className="muted">{formatDate(review.createdAt, lang)}</small>
    </div>
  ))

  const ratingDisplay = averageScore ? averageScore.toFixed(1) : '—'
  const availabilityClass = craftsman.available ? 'btn-toggle on' : 'btn-toggle off'
  const availabilityLabel = craftsman.available
    ? t('dash.availableNow')
    : t('dash.notAvailableNow')
  const availableNowClass = craftsman.availableNow ? 'btn-toggle on' : 'btn-toggle off'
  const availableNowLabel = craftsman.availableNow
    ? t('urgent.availableNowOn')
    : t('urgent.availableNowOff')

  return (
    <section className="section">
      <div className="dashboard-head">
        <div>
          <h2>
            {t('dash.welcome')} {craftsman.name}
            {craftsman.verified && (
              <span className="verified-badge">
                <CheckIcon size={14} /> {t('common.verified')}
              </span>
            )}
          </h2>
          <p className="muted">
            {tradeName(craftsman.trade, lang)} • {craftsman.area} •{' '}
            <span dir="ltr">{craftsman.phone}</span>
          </p>
        </div>
        <div className="dashboard-actions">
          <button className={availabilityClass} onClick={flipAvailability} disabled={working}>
            {availabilityLabel}
          </button>
          <button className={availableNowClass} onClick={flipAvailableNow} disabled={working}>
            {availableNowLabel}
          </button>
          <button className="btn-secondary" onClick={toggleEdit}>
            {isEditing ? t('dash.cancelEdit') : t('dash.editProfile')}
          </button>
        </div>
      </div>

      <p className="muted">{t('urgent.availableNowHint')}</p>

      {notice && <p className="form-success">{notice}</p>}
      {pageError && <p className="form-error">{pageError}</p>}

      {!craftsman.verified && <p className="form-error">{gateBanner}</p>}

      <div className="stats-grid">
        <div className="stat">
          <strong>{freshList.length}</strong>
          <span>{t('dash.newRequests')}</span>
        </div>
        <div className="stat">
          <strong>{busyList.length}</strong>
          <span>{t('dash.activeJobs')}</span>
        </div>
        <div className="stat">
          <strong>{finishedList.length}</strong>
          <span>{t('dash.doneJobs')}</span>
        </div>
        <div className="stat">
          <strong>
            {totalEarnings} {t('common.currency')}
          </strong>
          <span>{t('dash.earnings')}</span>
        </div>
        {feeIncome > 0 && (
          <div className="stat">
            <strong>
              {feeIncome} {t('common.currency')}
            </strong>
            <span>{t('cancel.feeIncome')}</span>
          </div>
        )}
        <div className="stat">
          <strong>{ratingDisplay}</strong>
          <span>{t('dash.rating')}</span>
        </div>
        {craftsman.reliabilityScore !== null && craftsman.reliabilityScore !== undefined && (
          <div className="stat">
            <strong>{craftsman.reliabilityScore}%</strong>
            <span>{t('reliability.label')}</span>
          </div>
        )}
      </div>

      <div className="card">
        <h3>{t('dash.verificationStatus')}</h3>
        {verifyState === 'approved' ? (
          <p className="form-success">
            <CheckIcon size={16} /> {t('dash.verificationApproved')}
          </p>
        ) : verifyState === 'pending' ? (
          <p className="muted">{t('dash.verificationPending')}</p>
        ) : (
          <>
            <p className="muted">{verificationHint}</p>
            <div className="form">
              <label>
                {t('auth.idFront')}
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setFrontIdFile(e.target.files && e.target.files[0] ? e.target.files[0] : null)}
                />
              </label>
              <label>
                {t('auth.idBack')}
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setBackIdFile(e.target.files && e.target.files[0] ? e.target.files[0] : null)}
                />
              </label>
              <div>
                <strong>{t('auth.selfie')}</strong>
                <SelfieCapture onCapture={(blob) => setSelfieFile(blob)} />
              </div>
              <div className="form-actions">
                <button
                  type="button"
                  className="btn-primary"
                  onClick={sendVerification}
                  disabled={working}
                >
                  {t('dash.uploadVerification')}
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {isEditing && (
        <form className="card form" onSubmit={saveProfile}>
          <h3>{t('dash.profile')}</h3>
          <div className="form-row">
            <label>
              {t('auth.name')}
              <input
                value={profileDraft.name}
                onChange={(e) => updateProfileField('name', e.target.value)}
              />
            </label>
            <label>
              {t('auth.tradeLabel')}
              <select
                value={profileDraft.trade}
                onChange={(e) => updateProfileField('trade', e.target.value)}
              >
                {tradeOptions}
              </select>
            </label>
          </div>
          <div className="form-row">
            <label>
              {t('auth.areaLabel')}
              <input
                value={profileDraft.area}
                onChange={(e) => updateProfileField('area', e.target.value)}
              />
            </label>
            <label>
              {t('auth.phone')}
              <input
                value={profileDraft.phone}
                onChange={(e) => updateProfileField('phone', e.target.value)}
                dir="ltr"
              />
            </label>
          </div>
          <div className="form-row">
            <label>
              {t('auth.experienceLabel')}
              <input
                type="number"
                min="0"
                max="50"
                value={profileDraft.experienceYears}
                onChange={(e) => updateProfileField('experienceYears', e.target.value)}
              />
            </label>
          </div>
          <label>
            {t('dash.bioLabel')}
            <textarea
              rows={3}
              value={profileDraft.bio}
              onChange={(e) => updateProfileField('bio', e.target.value)}
            />
          </label>

          <h3>{t('dash.schedule')}</h3>
          <p className="muted">{t('craftsmen.workingDays')}</p>
          <div className="form-row">{dayCheckboxes}</div>
          <div className="form-row">
            <label>
              {t('common.from')}
              <input
                type="time"
                value={scheduleDraft.from}
                onChange={(e) => updateScheduleField('from', e.target.value)}
              />
            </label>
            <label>
              {t('common.to')}
              <input
                type="time"
                value={scheduleDraft.to}
                onChange={(e) => updateScheduleField('to', e.target.value)}
              />
            </label>
          </div>

          <div className="form-actions">
            <button type="submit" className="btn-primary" disabled={working}>
              {t('dash.saveProfile')}
            </button>
          </div>
        </form>
      )}

      <h3>{t('dash.myJobs')}</h3>
      <div className="tabs">
        <button className={activeTab === 'new' ? 'active' : ''} onClick={() => setActiveTab('new')}>
          {t('dash.newRequests')} ({freshList.length})
        </button>
        <button className={activeTab === 'active' ? 'active' : ''} onClick={() => setActiveTab('active')}>
          {t('dash.activeJobs')} ({busyList.length})
        </button>
        <button className={activeTab === 'done' ? 'active' : ''} onClick={() => setActiveTab('done')}>
          {t('dash.doneJobs')} ({finishedList.length})
        </button>
        <button
          className={activeTab === 'cancelled' ? 'active' : ''}
          onClick={() => setActiveTab('cancelled')}
        >
          {t('cancel.cancelledJobs')} ({cancelledList.length})
        </button>
        <button
          className={activeTab === 'quotes' ? 'active' : ''}
          onClick={() => setActiveTab('quotes')}
        >
          {t('quotes.openRequests')} ({openRequests ? openRequests.length : 0})
        </button>
      </div>

      {activeTab === 'quotes' ? (
        <>
          {openError && <p className="form-error">{openError}</p>}
          {openRequests === null ? (
            <p className="empty">{t('common.loading')}</p>
          ) : openRequests.length === 0 ? (
            <p className="empty">{t('quotes.noOpenRequests')}</p>
          ) : (
            <div className="requests-list">{quoteCards}</div>
          )}
        </>
      ) : visibleList.length === 0 ? (
        <p className="empty">{emptyJobsText}</p>
      ) : (
        <div className="requests-list">{jobCards}</div>
      )}

      <div className="reviews-section">
        <h3>{t('dash.portfolio')}</h3>
        <label className="btn-secondary file-label">
          {isUploading ? t('dash.uploadingPhoto') : t('dash.addPhoto')}
          <input type="file" accept="image/*" onChange={uploadPortfolioPhoto} hidden disabled={isUploading} />
        </label>
        {portfolio.length === 0 ? (
          <p className="muted">{t('craftsmen.noPortfolio')}</p>
        ) : (
          <div className="portfolio-grid" style={{ marginTop: 12 }}>
            {portfolioItems}
          </div>
        )}
      </div>

      <div className="reviews-section">
        <h3>{t('dash.reviewsReceived')}</h3>
        {receivedReviews.length === 0 ? (
          <p className="muted">{t('craftsmen.noReviews')}</p>
        ) : (
          reviewItems
        )}
      </div>
    </section>
  )
}
