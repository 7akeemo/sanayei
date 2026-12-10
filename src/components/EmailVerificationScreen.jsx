import { useState } from 'react'
import * as api from '../lib/api.js'
import { useLang } from '../LanguageContext.jsx'

// شاشة إجبارية لأي حساب لسه مأكّدش إيميله: مفيش وصول لمزايا الموقع غير بعد
// إدخال الكود اللي بيتبعت على الإيميل. الكود في وضع التطوير بيظهر في الصندوق
// الأصفر (نفس صندوق التسجيل) عشان التجربة تقدر تتأكد قدام الناس.
export default function EmailVerificationScreen({ user, onVerified, onLogout }) {
  const { t } = useLang()
  const [code, setCode] = useState('')
  const [demoCode, setDemoCode] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [working, setWorking] = useState(false)

  const onCodeChange = (e) => {
    setCode(e.target.value.replace(/\D/g, '').slice(0, 6))
  }

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setNotice('')
    if (!code.trim()) {
      setError(t('error.otpRequired'))
      return
    }
    setWorking(true)
    try {
      const res = await api.verifyOtp(user.email, code.trim(), 'verify')
      const verified = res && res.user ? res.user : { ...user, emailVerified: true }
      onVerified(verified)
    } catch (err) {
      setError(err.message || t('error.otpFailed'))
    } finally {
      setWorking(false)
    }
  }

  const resend = async () => {
    setError('')
    setNotice('')
    setWorking(true)
    try {
      const res = await api.requestOtp(user.email, 'verify')
      if (res.demoMode && res.demoCode) setDemoCode(res.demoCode)
      setNotice(t('verify.resent'))
    } catch (err) {
      setError(err.message || t('error.generic'))
    } finally {
      setWorking(false)
    }
  }

  let demoBox = null
  if (demoCode) {
    demoBox = (
      <div className="demo-box">
        <h3>{t('auth.demoBox')}</h3>
        <p>
          <strong dir="ltr" style={{ fontSize: 20, letterSpacing: 4 }}>
            {demoCode}
          </strong>
        </p>
        <p className="muted">{t('auth.demoNote')}</p>
      </div>
    )
  }

  return (
    <section className="card auth-card">
      <h2>{t('verify.title')}</h2>
      <p className="muted">
        {t('verify.hint')} <strong dir="ltr">{user.email}</strong>
      </p>
      <p className="auth-notice">{t('verify.blocked')}</p>
      {notice && <p className="form-success">{notice}</p>}
      {error && <p className="auth-error">{error}</p>}
      {demoBox}
      <form className="form" onSubmit={submit}>
        <label>
          {t('verify.codeLabel')}
          <input
            className="otp-input"
            value={code}
            onChange={onCodeChange}
            dir="ltr"
            inputMode="numeric"
            placeholder="••••••"
          />
        </label>
        <div className="form-actions">
          <button type="submit" className="btn-primary" disabled={working}>
            {t('verify.submit')}
          </button>
          <button type="button" className="btn-secondary" onClick={resend} disabled={working}>
            {t('verify.resend')}
          </button>
        </div>
      </form>
      <p>
        <button type="button" className="link-btn" onClick={onLogout}>
          {t('verify.logout')}
        </button>
      </p>
    </section>
  )
}
