import { useState } from 'react'
import * as api from '../lib/api.js'
import { useLang } from '../LanguageContext.jsx'

const QUESTION_KEYS = ['q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7', 'q8']

export default function FaqPage() {
  const { t } = useLang()
  const [expandedKey, setExpandedKey] = useState(null)
  const [senderName, setSenderName] = useState('')
  const [senderContact, setSenderContact] = useState('')
  const [senderMessage, setSenderMessage] = useState('')
  const [formError, setFormError] = useState('')
  const [wasSent, setWasSent] = useState(false)
  const [isSending, setIsSending] = useState(false)

  const submitSupport = async (e) => {
    e.preventDefault()
    setFormError('')
    const cleanName = senderName.trim()
    const cleanContact = senderContact.trim()
    const cleanMessage = senderMessage.trim()
    if (!cleanName || !cleanContact || !cleanMessage) {
      setFormError(t('error.fillAll'))
      return
    }
    setIsSending(true)
    try {
      const payload = { name: cleanName, contact: cleanContact, message: cleanMessage }
      await api.sendSupport(payload)
      setWasSent(true)
      setSenderName('')
      setSenderContact('')
      setSenderMessage('')
    } catch (err) {
      setFormError(err.message || t('error.generic'))
    } finally {
      setIsSending(false)
    }
  }

  const toggleQuestion = (key) => {
    if (expandedKey === key) {
      setExpandedKey(null)
    } else {
      setExpandedKey(key)
    }
  }

  const faqItems = QUESTION_KEYS.map((key) => {
    const open = expandedKey === key
    const answerKey = 'faq.a' + key.slice(1)
    return (
      <div key={key} className="faq-item">
        <button
          className="faq-question"
          onClick={() => toggleQuestion(key)}
          aria-expanded={open}
        >
          {t('faq.' + key)}
          <span>{open ? '−' : '+'}</span>
        </button>
        {open && <p className="faq-answer">{t(answerKey)}</p>}
      </div>
    )
  })

  return (
    <div className="section">
      <h2>{t('faq.title')}</h2>
      <div className="faq-list">{faqItems}</div>

      <section className="card auth-card">
        <h2>{t('faq.supportTitle')}</h2>
        {wasSent && <p className="form-success">{t('faq.supportSent')}</p>}
        <form className="form" onSubmit={submitSupport}>
          <label>
            {t('faq.supportName')}
            <input value={senderName} onChange={(e) => setSenderName(e.target.value)} />
          </label>
          <label>
            {t('faq.supportContact')}
            <input value={senderContact} onChange={(e) => setSenderContact(e.target.value)} />
          </label>
          <label>
            {t('faq.supportMessage')}
            <textarea value={senderMessage} onChange={(e) => setSenderMessage(e.target.value)} rows={4} />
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
