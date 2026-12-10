import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import ChatBox from '../components/ChatBox.jsx'
import Receipt from '../components/Receipt.jsx'
import Stars from '../components/Stars.jsx'
import TrackingMap from '../components/TrackingMap.jsx'
import * as api from '../lib/api.js'
import { formatDate, isWithinWarranty } from '../lib/helpers.js'
import { tradeName } from '../data/trades.js'
import { useLang } from '../LanguageContext.jsx'

const STEP_ORDER = ['new', 'accepted', 'in_progress', 'done']

const STEP_LABELS = {
  new: 'requests.timelineSent',
  accepted: 'requests.timelineAccepted',
  in_progress: 'requests.timelineWorking',
  done: 'requests.timelineDone',
}

const DIMENSION_KEYS = ['tidiness', 'reliability', 'courtesy', 'quality']

function lateCancelFee(request) {
  if (request.paymentStatus !== 'paid') return 0
  if (!request.preferredDate) return 0
  const time = request.preferredTime || '00:00'
  const scheduled = new Date(request.preferredDate + 'T' + time + ':00')
  if (Number.isNaN(scheduled.getTime())) return 0
  if (scheduled.getTime() >= Date.now() + 24 * 60 * 60 * 1000) return 0
  const total = (request.price || 0) - (request.discount || 0)
  return Math.round(total * 0.2 * 100) / 100
}

function quoteExpiryText(quote, t) {
  if (quote.displayStatus === 'expired') return t('quotes.expired')
  const left = new Date(quote.expiresAt).getTime() - Date.now()
  if (left <= 0) return t('quotes.expired')
  const hours = Math.ceil(left / (60 * 60 * 1000))
  return t('quotes.expiresIn') + ' ' + hours + ' ' + t('quotes.hours')
}

function Timeline({ status }) {
  const { t } = useLang()
  const activeIndex = STEP_ORDER.indexOf(status)
  const steps = []
  for (let i = 0; i < STEP_ORDER.length; i++) {
    const step = STEP_ORDER[i]
    const stepClass = i <= activeIndex ? 'timeline-step done' : 'timeline-step'
    const dotText = i <= activeIndex ? '✓' : i + 1
    let line = null
    if (i < STEP_ORDER.length - 1) {
      const lineClass = i < activeIndex ? 'timeline-line done' : 'timeline-line'
      line = <div className={lineClass} />
    }
    steps.push(
      <div key={step} style={{ display: 'contents' }}>
        <div className={stepClass}>
          <span className="timeline-dot">{dotText}</span>
          {t(STEP_LABELS[step])}
        </div>
        {line}
      </div>,
    )
  }
  return <div className="timeline">{steps}</div>
}

function PaymentBox({ request, onPaid }) {
  const { t } = useLang()
  const [payMethod, setPayMethod] = useState('cash')
  const [couponCode, setCouponCode] = useState('')
  const [discountPercent, setDiscountPercent] = useState(0)
  const [couponNote, setCouponNote] = useState('')
  const [payError, setPayError] = useState('')
  const [isPaying, setIsPaying] = useState(false)

  const base = request.price || 0
  const off = Math.round((base * discountPercent) / 100)
  const due = base - off
  const fee = Math.round(due * 0.1)
  const net = due - fee

  const checkCoupon = async () => {
    setCouponNote('')
    if (!couponCode.trim()) return
    let res = null
    try {
      res = await api.validateCoupon(couponCode.trim())
    } catch {
      res = null
    }
    if (res && res.valid) {
      setDiscountPercent(res.percent)
      setCouponNote(t('requests.couponValid') + ' ' + res.percent + '%')
    } else {
      setDiscountPercent(0)
      setCouponNote(t('requests.couponInvalid'))
    }
  }

  const submitPayment = async () => {
    setPayError('')
    setIsPaying(true)
    const payload = { paymentMethod: payMethod }
    if (discountPercent > 0) payload.couponCode = couponCode.trim()
    try {
      await api.payRequest(request.id, payload)
      onPaid()
    } catch (err) {
      setPayError(err.message || t('error.generic'))
    } finally {
      setIsPaying(false)
    }
  }

  const onCouponChange = (e) => {
    setCouponCode(e.target.value)
    setDiscountPercent(0)
    setCouponNote('')
  }

  return (
    <div className="payment-box">
      <h4>{t('requests.paymentTitle')}</h4>
      <label>
        {t('requests.paymentMethod')}
        <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)}>
          <option value="cash">{t('requests.payCash')}</option>
          <option value="vodafone">{t('requests.payVodafone')}</option>
          <option value="card">{t('requests.payCard')}</option>
        </select>
      </label>
      <label>
        {t('requests.couponLabel')}
        <div className="coupon-row">
          <input
            value={couponCode}
            onChange={onCouponChange}
            placeholder={t('requests.couponPlaceholder')}
          />
          <button type="button" className="btn-secondary" onClick={checkCoupon}>
            {t('requests.couponApply')}
          </button>
        </div>
      </label>
      {couponNote && <p className="muted">{couponNote}</p>}
      <div className="price-lines">
        <div className="price-line">
          <span>{t('requests.price')}</span>
          <strong>
            {base} {t('common.currency')}
          </strong>
        </div>
        {off > 0 && (
          <div className="price-line">
            <span>{t('requests.discount')}</span>
            <strong>
              -{off} {t('common.currency')}
            </strong>
          </div>
        )}
        <div className="price-line total">
          <span>{t('requests.total')}</span>
          <strong>
            {due} {t('common.currency')}
          </strong>
        </div>
        <div className="price-line">
          <span>{t('requests.commission')}</span>
          <span>
            {fee} {t('common.currency')}
          </span>
        </div>
        <div className="price-line">
          <span>{t('requests.payout')}</span>
          <span>
            {net} {t('common.currency')}
          </span>
        </div>
      </div>
      {payError && <p className="form-error">{payError}</p>}
      <button className="btn-primary" onClick={submitPayment} disabled={isPaying}>
        {t('requests.payNow')}
      </button>
    </div>
  )
}

function RequestCard({ request, craftsman, hasReview, user, onRefresh }) {
  const { lang, t } = useLang()
  const navigate = useNavigate()
  const [stars, setStars] = useState(5)
  const [dimensionStars, setDimensionStars] = useState({})
  const [reviewText, setReviewText] = useState('')
  const [complaintBody, setComplaintBody] = useState('')
  const [complaintOpen, setComplaintOpen] = useState(false)
  const [complaintDone, setComplaintDone] = useState(false)
  const [cardError, setCardError] = useState('')
  const [working, setWorking] = useState(false)
  const [uploadingPhotos, setUploadingPhotos] = useState(false)
  const [phoneNumber, setPhoneNumber] = useState(null)
  const [confirmingCancel, setConfirmingCancel] = useState(false)
  const [quotes, setQuotes] = useState(null)
  const [broadcasting, setBroadcasting] = useState(false)
  const [suggestions, setSuggestions] = useState(null)
  const [assigning, setAssigning] = useState(false)

  const finished = request.status === 'done'
  const settled = request.paymentStatus === 'paid' || request.paymentStatus === 'released'
  const chatAllowed = ['accepted', 'in_progress', 'done'].includes(request.status)
  const cancelAllowed = ['new', 'accepted'].includes(request.status)
  const quotesOpen = request.status === 'new' && !request.craftsmanId

  const loadQuotes = async () => {
    try {
      const list = await api.getRequestQuotes(request.id)
      setQuotes(list)
    } catch {
      setQuotes([])
    }
  }

  const loadSuggestions = async () => {
    try {
      const res = await api.getRequestSuggestions(request.id)
      setSuggestions(res.suggestions || [])
    } catch {
      setSuggestions([])
    }
  }

  useEffect(() => {
    if (!quotesOpen) {
      setQuotes(null)
      return undefined
    }
    let abandoned = false
    api
      .getRequestQuotes(request.id)
      .then((list) => {
        if (!abandoned) setQuotes(list)
      })
      .catch(() => {
        if (!abandoned) setQuotes([])
      })
    return () => {
      abandoned = true
    }
  }, [quotesOpen, request.id])

  useEffect(() => {
    if (!quotesOpen) {
      setSuggestions(null)
      return undefined
    }
    let abandoned = false
    api
      .getRequestSuggestions(request.id)
      .then((res) => {
        if (!abandoned) setSuggestions(res.suggestions || [])
      })
      .catch(() => {
        if (!abandoned) setSuggestions([])
      })
    return () => {
      abandoned = true
    }
  }, [quotesOpen, request.id])
  const complaintAllowed =
    ['accepted', 'in_progress'].includes(request.status) ||
    (finished && isWithinWarranty(request))
  const phoneVisible = ['accepted', 'in_progress', 'done'].includes(request.status)

  useEffect(() => {
    let abandoned = false
    if (!phoneVisible || !request.craftsmanId) {
      setPhoneNumber(null)
      return undefined
    }
    api
      .getCraftsman(request.craftsmanId)
      .then((detail) => {
        if (!abandoned) setPhoneNumber(detail.phone || null)
      })
      .catch(() => {
        if (!abandoned) setPhoneNumber(null)
      })
    return () => {
      abandoned = true
    }
  }, [phoneVisible, request.craftsmanId])

  const cancelRequest = async () => {
    setWorking(true)
    try {
      await api.updateRequest(request.id, { status: 'cancelled' })
      setConfirmingCancel(false)
      onRefresh()
    } catch (err) {
      setCardError(err.message || t('error.generic'))
    } finally {
      setWorking(false)
    }
  }

  const askCancel = () => {
    if (request.paymentStatus === 'paid') {
      setConfirmingCancel(true)
      return
    }
    cancelRequest()
  }

  const sendBroadcast = async () => {
    setCardError('')
    setBroadcasting(true)
    try {
      await api.broadcastRequestQuotes(request.id)
      onRefresh()
      loadQuotes()
    } catch (err) {
      setCardError(err.message || t('error.generic'))
    } finally {
      setBroadcasting(false)
    }
  }

  const canAutoAssign = quotesOpen && request.urgent

  const runAutoAssign = async () => {
    setCardError('')
    setAssigning(true)
    try {
      await api.autoAssignRequest(request.id)
      onRefresh()
    } catch (err) {
      setCardError(err.message || t('error.generic'))
      if (err.status === 409) loadSuggestions()
    } finally {
      setAssigning(false)
    }
  }

  const decideQuote = async (quoteId, accept) => {
    setCardError('')
    setWorking(true)
    try {
      if (accept) {
        await api.acceptQuote(request.id, quoteId)
      } else {
        await api.rejectQuote(request.id, quoteId)
      }
      onRefresh()
      loadQuotes()
    } catch (err) {
      setCardError(err.message || t('error.generic'))
    } finally {
      setWorking(false)
    }
  }

  const setDimension = (key, value) => {
    setDimensionStars((prev) => ({ ...prev, [key]: value }))
  }

  const sendReview = async () => {
    if (!stars) {
      setCardError(t('error.reviewRequired'))
      return
    }
    setWorking(true)
    try {
      const payload = {
        requestId: request.id,
        craftsmanId: request.craftsmanId,
        customerName: request.customerName,
        rating: stars,
        comment: reviewText.trim(),
      }
      if (Object.keys(dimensionStars).length > 0) payload.dimensions = dimensionStars
      await api.createReview(payload)
      onRefresh()
    } catch (err) {
      setCardError(err.message || t('error.generic'))
    } finally {
      setWorking(false)
    }
  }

  const sendComplaint = async () => {
    if (!complaintBody.trim()) {
      setCardError(t('error.complaintRequired'))
      return
    }
    setWorking(true)
    try {
      const payload = {
        requestId: request.id,
        customerId: user.id,
        text: complaintBody.trim(),
      }
      await api.createComplaint(payload)
      setComplaintDone(true)
      setComplaintOpen(false)
      setComplaintBody('')
    } catch (err) {
      setCardError(err.message || t('error.generic'))
    } finally {
      setWorking(false)
    }
  }

  const toggleComplaint = () => setComplaintOpen((prev) => !prev)
  const bookAgain = () => navigate('/book/' + request.craftsmanId)

  const uploadProblemPhotos = async (e) => {
    const files = e.target.files
    if (!files || files.length === 0) return
    setCardError('')
    setUploadingPhotos(true)
    try {
      await api.uploadRequestPhotos(request.id, files)
      onRefresh()
    } catch (err) {
      setCardError(err.message || t('error.generic'))
    } finally {
      setUploadingPhotos(false)
      e.target.value = ''
    }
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

  const showTimeline = request.status !== 'cancelled' && request.status !== 'rejected'
  const craftsmanLabel = craftsman ? craftsman.name : t('requests.generalRequest')
  const paidTotal = (request.price || 0) - (request.discount || 0)
  const expectedFee = lateCancelFee(request)
  const expectedRefund = Math.round((paidTotal - expectedFee) * 100) / 100
  const refunded = request.status === 'cancelled' && request.paymentStatus === 'refunded'

  let addressSuffix = ''
  if (request.address) addressSuffix = ' — ' + request.address
  let timeSuffix = ''
  if (request.preferredTime) timeSuffix = ' — ' + request.preferredTime

  const quoteRows = (quotes || []).map((quote) => {
    const quoted = quote.craftsman || {}
    const ratingValue = quoted.rating ? quoted.rating.average : 0
    let reliabilityText = '—'
    if (quoted.reliabilityScore !== null && quoted.reliabilityScore !== undefined) {
      reliabilityText = quoted.reliabilityScore + '%'
    }
    return (
      <tr key={quote.id}>
        <td>{quoted.name || ''}</td>
        <td>
          <Stars value={ratingValue} />
        </td>
        <td>{reliabilityText}</td>
        <td>
          {quote.price} {t('common.currency')}
        </td>
        <td>{quote.note || '—'}</td>
        <td>{quoteExpiryText(quote, t)}</td>
        <td>
          {quote.displayStatus === 'pending' ? (
            <div className="table-actions">
              <button
                className="btn-primary"
                onClick={() => decideQuote(quote.id, true)}
                disabled={working}
              >
                {t('quotes.accept')}
              </button>
              <button
                className="btn-danger"
                onClick={() => decideQuote(quote.id, false)}
                disabled={working}
              >
                {t('quotes.reject')}
              </button>
            </div>
          ) : (
            t('quotes.' + quote.displayStatus)
          )}
        </td>
      </tr>
    )
  })

  const suggestionItems = (suggestions || []).map((entry) => {
    const suggested = entry.craftsman || {}
    const cost = entry.cost || { total: 0, area: 0, rating: 0, availability: 0 }
    const ratingValue = suggested.rating ? suggested.rating.average : 0
    const areaLabel = cost.area === 0 ? t('matching.sameArea') : t('matching.otherArea')
    return (
      <div key={suggested.id} className="review-item">
        <p>
          <Link to={'/craftsmen/' + suggested.id}>{suggested.name}</Link>
          {' • '}
          {tradeName(suggested.trade, lang)} • {suggested.area}
        </p>
        <div className="craftsman-meta">
          <span className="stars-row">
            <Stars value={ratingValue} />
            {ratingValue > 0 ? ratingValue : t('common.noRating')}
          </span>
          {suggested.availableNow && (
            <span className="availability on">{t('urgent.availableNowBadge')}</span>
          )}
        </div>
        <div className="price-lines">
          <div className="price-line">
            <span>
              {t('matching.areaCost')} ({areaLabel})
            </span>
            <span>{cost.area}</span>
          </div>
          <div className="price-line">
            <span>{t('matching.ratingCost')}</span>
            <span>{cost.rating}</span>
          </div>
          <div className="price-line">
            <span>{t('matching.availabilityCost')}</span>
            <span>{cost.availability}</span>
          </div>
          <div className="price-line total">
            <span>{t('matching.totalCost')}</span>
            <strong>{cost.total}</strong>
          </div>
        </div>
      </div>
    )
  })

  return (
    <article className="request-card">
      <div className="request-head">
        <strong>
          {tradeName(request.trade, lang)} — {craftsmanLabel}
        </strong>
        <span className={'status status-' + request.status}>{t('status.' + request.status)}</span>
      </div>

      {showTimeline && <Timeline status={request.status} />}

      <p>{request.description}</p>

      {problemPhotos.length > 0 && (
        <div>
          <p className="muted">{t('photos.problemTitle')}</p>
          <div className="portfolio-grid">{problemThumbs}</div>
        </div>
      )}

      {request.status === 'new' && problemPhotos.length < 5 && (
        <div>
          <label className="btn-secondary file-label">
            {uploadingPhotos ? t('photos.uploading') : t('photos.addProblemPhotos')}
            <input
              type="file"
              accept="image/*"
              multiple
              onChange={uploadProblemPhotos}
              hidden
              disabled={uploadingPhotos}
            />
          </label>
          <p className="muted">{t('photos.maxHint')}</p>
        </div>
      )}

      {completionPhotos.length > 0 && (
        <div>
          <p className="muted">{t('photos.completionTitle')}</p>
          <div className="portfolio-grid">{completionThumbs}</div>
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

      {request.status === 'accepted' &&
        (request.trackingStatus === 'on_my_way' || request.trackingStatus === 'arrived') && (
          <TrackingMap request={request} />
        )}

      {request.price > 0 && (
        <p>
          {t('requests.agreedPrice')}: {request.price} {t('common.currency')} •{' '}
          {settled ? t('requests.paid') : t('requests.unpaid')}
        </p>
      )}

      {quotesOpen && (
        <div className="review-box">
          <h4>{t('quotes.title')}</h4>
          {request.broadcastAt ? (
            <p className="muted">
              {t('quotes.broadcastSent')} — {formatDate(request.broadcastAt, lang)}
            </p>
          ) : (
            <p className="muted">{t('quotes.broadcastHint')}</p>
          )}
          <div className="form-actions">
            <button
              className="btn-secondary"
              onClick={sendBroadcast}
              disabled={broadcasting || working}
            >
              {request.broadcastAt ? t('quotes.broadcastAgain') : t('quotes.requestQuotes')}
            </button>
          </div>
          {quotes === null ? (
            <p className="muted">{t('common.loading')}</p>
          ) : quotes.length === 0 ? (
            <p className="muted">{t('quotes.noQuotes')}</p>
          ) : (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>{t('quotes.craftsman')}</th>
                    <th>{t('quotes.rating')}</th>
                    <th>{t('quotes.reliability')}</th>
                    <th>{t('quotes.price')}</th>
                    <th>{t('quotes.note')}</th>
                    <th>{t('quotes.expiresIn')}</th>
                    <th>{t('quotes.actions')}</th>
                  </tr>
                </thead>
                <tbody>{quoteRows}</tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {quotesOpen && (
        <div className="review-box">
          <h4>{t('matching.title')}</h4>
          <p className="muted">{t('matching.hint')}</p>
          {canAutoAssign && (
            <div className="form-actions">
              <button
                className="btn-primary"
                onClick={runAutoAssign}
                disabled={assigning || working}
              >
                {t('urgent.autoAssign')}
              </button>
            </div>
          )}
          {suggestions === null ? (
            <p className="muted">{t('common.loading')}</p>
          ) : suggestions.length === 0 ? (
            <p className="muted">{t('matching.noSuggestions')}</p>
          ) : (
            suggestionItems
          )}
        </div>
      )}

      {refunded && request.refundAmount !== null && request.refundAmount !== undefined && (
        <p>
          {t('cancel.refund')}: {request.refundAmount} {t('common.currency')}
          {request.cancellationFee > 0 && (
            <span>
              {' '}• {t('cancel.fee')}: {request.cancellationFee} {t('common.currency')}
            </span>
          )}
        </p>
      )}

      {phoneVisible && phoneNumber && (
        <p>
          {t('requests.craftsmanPhone')}: <strong dir="ltr">{phoneNumber}</strong>
        </p>
      )}
      {!phoneVisible && request.craftsmanId && <p className="muted">{t('requests.noPhoneYet')}</p>}

      {finished && request.warrantyUntil && (
        <span className="warranty-badge">
          {t('requests.warrantyUntil')} {formatDate(request.warrantyUntil, lang)}
        </span>
      )}

      {cardError && <p className="form-error">{cardError}</p>}
      {complaintDone && <p className="form-success">{t('requests.complaintSent')}</p>}

      <div className="form-actions">
        {cancelAllowed && (
          <button className="btn-danger" onClick={askCancel} disabled={working}>
            {t('requests.cancel')}
          </button>
        )}
        {finished && request.craftsmanId && (
          <button className="btn-secondary" onClick={bookAgain}>
            {t('requests.bookAgain')}
          </button>
        )}
        {complaintAllowed && !complaintDone && (
          <button className="btn-secondary" onClick={toggleComplaint}>
            {t('requests.complaintTitle')}
          </button>
        )}
      </div>

      {confirmingCancel && (
        <div className="review-box">
          <p>{t('cancel.confirmTitle')}</p>
          {expectedFee > 0 ? <p>{t('cancel.lateWarning')}</p> : <p>{t('cancel.fullRefund')}</p>}
          <div className="price-lines">
            {expectedFee > 0 && (
              <div className="price-line">
                <span>{t('cancel.fee')}</span>
                <strong>
                  {expectedFee} {t('common.currency')}
                </strong>
              </div>
            )}
            <div className="price-line total">
              <span>{t('cancel.refund')}</span>
              <strong>
                {expectedRefund} {t('common.currency')}
              </strong>
            </div>
          </div>
          <div className="form-actions">
            <button className="btn-danger" onClick={cancelRequest} disabled={working}>
              {t('cancel.confirmButton')}
            </button>
            <button className="btn-secondary" onClick={() => setConfirmingCancel(false)}>
              {t('common.back')}
            </button>
          </div>
        </div>
      )}

      {complaintOpen && (
        <div className="review-box">
          <textarea
            value={complaintBody}
            onChange={(e) => setComplaintBody(e.target.value)}
            placeholder={t('requests.complaintPlaceholder')}
            rows={3}
          />
          <button className="btn-primary" onClick={sendComplaint} disabled={working}>
            {t('requests.submitComplaint')}
          </button>
        </div>
      )}

      {request.status === 'accepted' && !settled && request.price > 0 && (
        <PaymentBox request={request} onPaid={onRefresh} />
      )}

      {chatAllowed && (
        <ChatBox
          request={request}
          user={user}
          craftsmanName={craftsman ? craftsman.name : ''}
          customerName={request.customerName}
        />
      )}

      {finished && settled && <Receipt request={request} craftsman={craftsman} />}

      {finished && request.craftsmanId && !hasReview && (
        <div className="review-box">
          <p>{t('requests.reviewTitle')}</p>
          <Stars value={stars} onChange={setStars} />
          <p>{t('ratings.dimensionsTitle')}</p>
          <div className="dimension-breakdown">
            {DIMENSION_KEYS.map((key) => (
              <div key={key} className="dimension-row">
                <span>{t('ratings.' + key)}</span>
                <Stars
                  value={dimensionStars[key] || 0}
                  onChange={(value) => setDimension(key, value)}
                />
              </div>
            ))}
          </div>
          <input
            type="text"
            placeholder={t('requests.reviewPlaceholder')}
            value={reviewText}
            onChange={(e) => setReviewText(e.target.value)}
          />
          <button className="btn-primary" onClick={sendReview} disabled={working}>
            {t('requests.submitReview')}
          </button>
        </div>
      )}
      {finished && hasReview && <p className="muted">{t('requests.reviewedThanks')}</p>}
    </article>
  )
}

export default function MyRequestsPage({ user, craftsmen, requests, reviews, onRefresh }) {
  const { t } = useLang()

  const ownRequests = useMemo(() => {
    if (!user) return []
    const mine = []
    for (const r of requests) {
      if (r.customerId === user.id || r.customerPhone === user.phone) mine.push(r)
    }
    mine.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    return mine
  }, [requests, user])

  const alreadyReviewed = (requestId) => {
    for (const r of reviews) {
      if (r.requestId === requestId) return true
    }
    return false
  }

  const lookupCraftsman = (id) => {
    if (!id) return null
    for (const c of craftsmen) {
      if (c.id === id) return c
    }
    return null
  }

  if (!user) return <p className="empty">{t('requests.loginRequired')}</p>

  const cards = ownRequests.map((r) => (
    <RequestCard
      key={r.id}
      request={r}
      craftsman={lookupCraftsman(r.craftsmanId)}
      hasReview={alreadyReviewed(r.id)}
      user={user}
      onRefresh={onRefresh}
    />
  ))

  return (
    <section className="section" id="my-requests">
      <h2>{t('requests.title')}</h2>
      {ownRequests.length === 0 ? (
        <p className="empty">{t('requests.noRequests')}</p>
      ) : (
        <div className="requests-list">{cards}</div>
      )}
    </section>
  )
}
