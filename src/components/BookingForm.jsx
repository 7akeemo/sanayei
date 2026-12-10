import { useMemo, useState } from 'react'
import { DAYS, dayIdOfDate, dayLabel } from '../lib/helpers.js'
import { TRADES, tradeName } from '../data/trades.js'
import { useLang } from '../LanguageContext.jsx'

function hourlySlots(from, to) {
  const startText = from || '09:00'
  const endText = to || '18:00'
  const startHour = parseInt(startText.slice(0, 2), 10)
  const endHour = parseInt(endText.slice(0, 2), 10)
  const slots = []
  let h = startHour
  while (h <= endHour) {
    const label = String(h).padStart(2, '0') + ':00'
    slots.push(label)
    h += 1
  }
  return slots
}

function defaultSchedule() {
  const allDays = DAYS.map((d) => d.id)
  return { days: allDays, from: '09:00', to: '18:00' }
}

export default function BookingForm({ craftsman, user, initialTrade, onSubmit, onCancel }) {
  const { lang, t } = useLang()
  const [chosenTrade, setChosenTrade] = useState(
    craftsman ? craftsman.trade : initialTrade || 'plumbing',
  )
  const [areaText, setAreaText] = useState(user && user.area ? user.area : '')
  const [addressText, setAddressText] = useState('')
  const [details, setDetails] = useState('')
  const [dateChoice, setDateChoice] = useState('')
  const [timeChoice, setTimeChoice] = useState('')
  const [isUrgent, setIsUrgent] = useState(false)
  const [formError, setFormError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const workSchedule = craftsman && craftsman.schedule ? craftsman.schedule : defaultSchedule()
  const slots = useMemo(
    () => hourlySlots(workSchedule.from, workSchedule.to),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [workSchedule.from, workSchedule.to],
  )

  const pickedDayId = dayIdOfDate(dateChoice)
  let offDay = false
  if (dateChoice && pickedDayId && !workSchedule.days.includes(pickedDayId)) offDay = true

  const submitBooking = async (e) => {
    e.preventDefault()
    setFormError('')
    if (!areaText.trim() || !details.trim()) {
      setFormError(t('booking.fillRequired'))
      return
    }
    if (offDay) {
      setFormError(t('booking.dayNotWorking'))
      return
    }
    setIsSubmitting(true)
    const payload = {}
    payload.customerId = user.id
    payload.customerName = user.name
    payload.customerPhone = user.phone
    payload.trade = chosenTrade
    payload.area = areaText.trim()
    payload.address = addressText.trim()
    payload.description = details.trim()
    payload.craftsmanId = craftsman ? craftsman.id : null
    payload.preferredDate = dateChoice || null
    payload.preferredTime = timeChoice || null
    payload.urgent = isUrgent
    try {
      await onSubmit(payload)
    } catch (err) {
      setFormError(err.message || t('error.generic'))
    } finally {
      setIsSubmitting(false)
    }
  }

  const heading = craftsman
    ? t('booking.title') + ' ' + craftsman.name
    : t('booking.generalTitle')

  const tradeOptions = TRADES.map((tr) => (
    <option key={tr.id} value={tr.id}>
      {tradeName(tr.id, lang)}
    </option>
  ))

  const slotOptions = slots.map((slot) => (
    <option key={slot} value={slot}>
      {slot}
    </option>
  ))

  let daySeparator = ', '
  if (lang === 'ar') daySeparator = '، '
  const workingDaysText = workSchedule.days.map((d) => dayLabel(d, lang)).join(daySeparator)

  return (
    <section className="section card">
      <h2>{heading}</h2>
      {!craftsman && <p className="muted">{t('booking.generalHint')}</p>}
      <form className="form" onSubmit={submitBooking}>
        <div className="form-row">
          <label>
            {t('booking.nameLabel')}
            <input value={user ? user.name || '' : ''} readOnly />
          </label>
          <label>
            {t('booking.phoneLabel')}
            <input value={user ? user.phone || '' : ''} readOnly />
          </label>
        </div>

        <label>
          {t('booking.tradeLabel')}
          <select
            value={chosenTrade}
            onChange={(e) => setChosenTrade(e.target.value)}
            disabled={Boolean(craftsman)}
          >
            {tradeOptions}
          </select>
        </label>

        <label>
          {t('booking.areaLabel')}
          <input
            value={areaText}
            onChange={(e) => setAreaText(e.target.value)}
            placeholder={t('booking.areaPlaceholder')}
          />
        </label>

        <label>
          {t('booking.addressLabel')}
          <input
            value={addressText}
            onChange={(e) => setAddressText(e.target.value)}
            placeholder={t('booking.addressPlaceholder')}
          />
        </label>

        <label>
          {t('booking.descLabel')}
          <textarea
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder={t('booking.descPlaceholder')}
            rows={3}
          />
        </label>

        <div className="form-row">
          <label>
            {t('booking.dateLabel')}
            <input
              type="date"
              value={dateChoice}
              onChange={(e) => setDateChoice(e.target.value)}
            />
          </label>
          <label>
            {t('booking.timeLabel')}
            <select value={timeChoice} onChange={(e) => setTimeChoice(e.target.value)}>
              <option value="">{t('booking.selectTime')}</option>
              {slotOptions}
            </select>
          </label>
        </div>

        {craftsman && (
          <p className="muted">
            {t('booking.workingDaysHint')}{' '}
            {workingDaysText}
            {' (' + workSchedule.from + ' - ' + workSchedule.to + ')'}
          </p>
        )}
        {offDay && <p className="form-error">{t('booking.dayNotWorking')}</p>}

        <label className="checkbox-row">
          <input type="checkbox" checked={isUrgent} onChange={(e) => setIsUrgent(e.target.checked)} />
          {t('booking.urgentLabel')}
          <span className="muted">({t('booking.urgentHint')})</span>
        </label>

        {isUrgent && <p className="muted">{t('urgent.bookingHint')}</p>}

        {formError && <p className="form-error">{formError}</p>}

        <div className="form-actions">
          <button type="submit" className="btn-primary" disabled={isSubmitting}>
            {t('booking.submit')}
          </button>
          <button type="button" className="btn-secondary" onClick={onCancel}>
            {t('common.cancel')}
          </button>
        </div>
      </form>
    </section>
  )
}
