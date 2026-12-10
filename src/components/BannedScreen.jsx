import { useState } from 'react'
import * as api from '../lib/api.js'
import { useLang } from '../LanguageContext.jsx'

export default function BannedScreen({ user, onLogout }) {
  const { t } = useLang()
  const [fullName, setFullName] = useState(user ? user.name || '' : '')
  const [contactInfo, setContactInfo] = useState(
    user ? user.email || user.phone || '' : '',
  )
  const [appealText, setAppealText] = useState('')
  const [formError, setFormError] = useState('')
  const [appealSent, setAppealSent] = useState(false)
  const [isSending, setIsSending] = useState(false)

  const hasReason = user && user.banReason && user.banReason.trim()
  const reasonText = hasReason ? user.banReason : t('banned.noReason')

  const submitAppeal = async (e) => {
    e.preventDefault()
    setFormError('')
    const cleanName = fullName.trim()
    const cleanContact = contactInfo.trim()
    const cleanMessage = appealText.trim()
    if (!cleanName || !cleanContact || !cleanMessage) {
      setFormError(t('error.fillAll'))
      return
    }
    setIsSending(true)
    try {
      const payload = { name: cleanName, contact: cleanContact, message: cleanMessage }
      await api.sendSupport(payload)
      setAppealSent(true)
      setAppealText('')
    } catch (err) {
      setFormError(err.message || t('error.generic'))
    } finally {
      setIsSending(false)
    }
  }

  return (
    <div className="section">
      <section className="card auth-card">
        <h2>{t('banned.title')}</h2>
        <p className="auth-error">
          <strong>{t('banned.reason')}: </strong>
          {reasonText}
        </p>
        <p className="muted">{t('banned.suspended')}</p>
        <div className="form-actions">
          <button type="button" className="btn-secondary" onClick={onLogout}>
            {t('nav.logout')}
          </button>
        </div>
      </section>

      <section className="card auth-card">
        <h2>{t('banned.appealTitle')}</h2>
        <p className="muted">{t('banned.appealHint')}</p>
        {appealSent && <p className="form-success">{t('faq.supportSent')}</p>}
        <form className="form" onSubmit={submitAppeal}>
          <label>
            {t('faq.supportName')}
            <input value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </label>
          <label>
            {t('faq.supportContact')}
            <input value={contactInfo} onChange={(e) => setContactInfo(e.target.value)} dir="ltr" />
          </label>
          <label>
            {t('faq.supportMessage')}
            <textarea value={appealText} onChange={(e) => setAppealText(e.target.value)} rows={4} />
          </label>
          {formError && <p className="form-error">{formError}</p>}
          <div className="form-actions">
            <button type="submit" className="btn-primary" disabled={isSending}>
              {t('faq.supportSend')}
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}
