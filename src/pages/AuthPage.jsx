import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import SelfieCapture from '../components/SelfieCapture.jsx'
import * as api from '../lib/api.js'
import { TRADES, tradeName } from '../data/trades.js'
import { useLang } from '../LanguageContext.jsx'

function isEmailValid(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
}

function isPhoneValid(value) {
  const compact = value.replace(/\s/g, '')
  return /^01[0-9]{9}$/.test(compact)
}

function readEndedSession() {
  try {
    const kind = sessionStorage.getItem(api.SESSION_ENDED_KEY)
    if (kind === 'deleted' || kind === 'banned') {
      const reason = sessionStorage.getItem(api.SESSION_END_REASON_KEY) || ''
      sessionStorage.removeItem(api.SESSION_ENDED_KEY)
      sessionStorage.removeItem(api.SESSION_END_REASON_KEY)
      return { kind, reason }
    }
  } catch {
  }
  return null
}

export default function AuthPage({ onAuth }) {
  const { lang, t } = useLang()
  const navigate = useNavigate()
  const location = useLocation()
  const noticeCode = (location.state && location.state.notice) || ''

  const [endedSession] = useState(readEndedSession)

  const [screen, setScreen] = useState('login')
  const [formError, setFormError] = useState('')
  const [notice, setNotice] = useState('')
  const [working, setWorking] = useState(false)

  const [loginId, setLoginId] = useState('')
  const [fullName, setFullName] = useState('')
  const [phoneNumber, setPhoneNumber] = useState('')
  const [emailAddress, setEmailAddress] = useState('')
  const [pass, setPass] = useState('')
  const [accountRole, setAccountRole] = useState('client')
  const [chosenTrade, setChosenTrade] = useState('plumbing')
  const [areaText, setAreaText] = useState('')
  const [yearsExperience, setYearsExperience] = useState(1)

  const [code, setCode] = useState('')
  const [codePurpose, setCodePurpose] = useState('verify')
  const [sampleCode, setSampleCode] = useState('')
  const [resetKey, setResetKey] = useState('')
  const [freshPassword, setFreshPassword] = useState('')
  const [newAccount, setNewAccount] = useState(null)

  const [frontId, setFrontId] = useState(null)
  const [backId, setBackId] = useState(null)
  const [selfieShot, setSelfieShot] = useState(null)

  const goToScreen = (next) => {
    setScreen(next)
    setFormError('')
    setNotice('')
    setCode('')
    setSampleCode('')
  }

  const submitLogin = async (e) => {
    e.preventDefault()
    setFormError('')
    if (!loginId.trim() || !pass) {
      setFormError(t('error.fillAll'))
      return
    }
    setWorking(true)
    try {
      const user = await api.login(loginId.trim(), pass)
      onAuth(user)
    } catch (err) {
      setFormError(err.message || t('error.loginFailed'))
    } finally {
      setWorking(false)
    }
  }

  const submitRegister = async (e) => {
    e.preventDefault()
    setFormError('')
    if (!fullName.trim() || !phoneNumber.trim() || !emailAddress.trim() || !pass) {
      setFormError(t('error.fillAll'))
      return
    }
    if (!isPhoneValid(phoneNumber)) {
      setFormError(t('error.invalidPhone'))
      return
    }
    if (!isEmailValid(emailAddress)) {
      setFormError(t('error.invalidEmail'))
      return
    }
    if (pass.length < 6) {
      setFormError(t('error.passwordShort'))
      return
    }
    setWorking(true)
    const payload = {
      name: fullName.trim(),
      phone: phoneNumber.trim(),
      email: emailAddress.trim(),
      password: pass,
      role: accountRole,
    }
    if (accountRole === 'craftsman') {
      payload.trade = chosenTrade
      payload.area = areaText.trim()
      payload.experienceYears = Number(yearsExperience)
    } else if (areaText.trim()) {
      payload.area = areaText.trim()
    }
    try {
      const res = await api.register(payload)
      setNewAccount(res.user)
      setCodePurpose('verify')
      if (res.demoMode && res.demoCode) setSampleCode(res.demoCode)
      setScreen('verify')
    } catch (err) {
      setFormError(err.message || t('error.generic'))
    } finally {
      setWorking(false)
    }
  }

  const submitOtp = async (e) => {
    e.preventDefault()
    setFormError('')
    if (!code.trim()) {
      setFormError(t('error.otpRequired'))
      return
    }
    const purpose = codePurpose
    setWorking(true)
    try {
      const res = await api.verifyOtp(emailAddress.trim(), code.trim(), purpose)
      if (purpose === 'reset') {
        setResetKey(res.resetToken)
        setScreen('reset')
      } else {
        const user = res.user || newAccount
        if (user && user.craftsmanId) {
          setNewAccount(user)
          setScreen('identity')
        } else if (user) {
          onAuth(user)
        }
      }
    } catch {
      setFormError(t('error.otpFailed'))
    } finally {
      setWorking(false)
    }
  }

  const resendCode = async () => {
    setFormError('')
    setWorking(true)
    try {
      const res = await api.requestOtp(emailAddress.trim(), codePurpose)
      if (res.demoMode && res.demoCode) setSampleCode(res.demoCode)
    } catch (err) {
      setFormError(err.message || t('error.generic'))
    } finally {
      setWorking(false)
    }
  }

  const submitForgot = async (e) => {
    e.preventDefault()
    setFormError('')
    if (!isEmailValid(emailAddress)) {
      setFormError(t('error.invalidEmail'))
      return
    }
    setWorking(true)
    try {
      const res = await api.forgotPassword(emailAddress.trim())
      if (res.demoMode && res.demoCode) setSampleCode(res.demoCode)
      setNewAccount(null)
      setCodePurpose('reset')
      setScreen('verify')
      setNotice(t('auth.otpHint'))
    } catch (err) {
      setFormError(err.message || t('error.generic'))
    } finally {
      setWorking(false)
    }
  }

  const submitReset = async (e) => {
    e.preventDefault()
    setFormError('')
    if (freshPassword.length < 6) {
      setFormError(t('error.passwordShort'))
      return
    }
    setWorking(true)
    try {
      await api.resetPassword(emailAddress.trim(), resetKey, freshPassword)
      setNotice(t('auth.resetSuccess'))
      setScreen('login')
      setResetKey('')
    } catch (err) {
      setFormError(err.message || t('error.generic'))
    } finally {
      setWorking(false)
    }
  }

  const sendIdentityDocs = async () => {
    setFormError('')
    if (!frontId || !backId || !selfieShot) {
      setFormError(t('error.fileRequired'))
      return
    }
    setWorking(true)
    try {
      const formData = new FormData()
      formData.append('craftsmanId', newAccount.craftsmanId)
      formData.append('idFront', frontId)
      formData.append('idBack', backId)
      formData.append('selfie', selfieShot)
      await api.submitVerification(formData)
      onAuth(newAccount)
      navigate('/dashboard')
    } catch (err) {
      setFormError(err.message || t('error.generic'))
    } finally {
      setWorking(false)
    }
  }

  const skipIdentity = () => {
    if (newAccount) {
      onAuth(newAccount)
      navigate('/dashboard')
    }
  }

  const onOtpChange = (e) => {
    const digits = e.target.value.replace(/\D/g, '').slice(0, 6)
    setCode(digits)
  }

  const tradeOptions = TRADES.map((tr) => (
    <option key={tr.id} value={tr.id}>
      {tradeName(tr.id, lang)}
    </option>
  ))

  let sampleBox = null
  if (sampleCode) {
    sampleBox = (
      <div className="demo-box">
        <h3>{t('auth.demoBox')}</h3>
        <p>
          <strong dir="ltr" style={{ fontSize: 20, letterSpacing: 4 }}>
            {sampleCode}
          </strong>
        </p>
        <p className="muted">{t('auth.demoNote')}</p>
      </div>
    )
  }

  return (
    <section className="card auth-card">
      {noticeCode && <p className="auth-notice">{t(noticeCode)}</p>}
      {endedSession && endedSession.kind === 'deleted' && (
        <p className="auth-notice">{t('auth.accountDeleted')}</p>
      )}
      {endedSession && endedSession.kind === 'banned' && (
        <p className="auth-notice">
          {t('auth.accountBanned')}
          {endedSession.reason ? ': ' + endedSession.reason : ''}
        </p>
      )}
      {notice && <p className="form-success">{notice}</p>}
      {formError && <p className="auth-error">{formError}</p>}

      {screen === 'login' && (
        <>
          <h2>{t('auth.loginTitle')}</h2>
          <form className="form" onSubmit={submitLogin}>
            <label>
              {t('auth.identifier')}
              <input
                value={loginId}
                onChange={(e) => setLoginId(e.target.value)}
                placeholder="01xxxxxxxxx"
                dir="ltr"
              />
            </label>
            <label>
              {t('auth.password')}
              <input
                type="password"
                value={pass}
                onChange={(e) => setPass(e.target.value)}
              />
            </label>
            <div className="form-actions">
              <button type="submit" className="btn-primary" disabled={working}>
                {t('auth.loginBtn')}
              </button>
              <button type="button" className="link-btn" onClick={() => goToScreen('forgot')}>
                {t('auth.forgot')}
              </button>
            </div>
          </form>
          <p>
            <button type="button" className="link-btn" onClick={() => goToScreen('register')}>
              {t('auth.noAccount')}
            </button>
          </p>
        </>
      )}

      {screen === 'register' && (
        <>
          <h2>{t('auth.registerTitle')}</h2>
          <form className="form" onSubmit={submitRegister}>
            <label>
              {t('auth.name')}
              <input value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </label>
            <label>
              {t('auth.phone')}
              <input
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="01xxxxxxxxx"
                dir="ltr"
              />
            </label>
            <label>
              {t('auth.email')}
              <input
                type="email"
                value={emailAddress}
                onChange={(e) => setEmailAddress(e.target.value)}
                dir="ltr"
              />
            </label>
            <label>
              {t('auth.password')}
              <input
                type="password"
                value={pass}
                onChange={(e) => setPass(e.target.value)}
              />
            </label>
            <div>
              <strong>{t('auth.roleLabel')}</strong>
              <div className="role-picker">
                <button
                  type="button"
                  className={accountRole === 'client' ? 'role-option selected' : 'role-option'}
                  onClick={() => setAccountRole('client')}
                >
                  {t('auth.client')}
                  <small>{t('auth.clientDesc')}</small>
                </button>
                <button
                  type="button"
                  className={accountRole === 'craftsman' ? 'role-option selected' : 'role-option'}
                  onClick={() => setAccountRole('craftsman')}
                >
                  {t('auth.craftsman')}
                  <small>{t('auth.craftsmanDesc')}</small>
                </button>
              </div>
            </div>
            {accountRole === 'craftsman' && (
              <>
                <label>
                  {t('auth.tradeLabel')}
                  <select value={chosenTrade} onChange={(e) => setChosenTrade(e.target.value)}>
                    {tradeOptions}
                  </select>
                </label>
                <label>
                  {t('auth.areaLabel')}
                  <input value={areaText} onChange={(e) => setAreaText(e.target.value)} />
                </label>
                <label>
                  {t('auth.experienceLabel')}
                  <input
                    type="number"
                    min="0"
                    max="50"
                    value={yearsExperience}
                    onChange={(e) => setYearsExperience(e.target.value)}
                  />
                </label>
              </>
            )}
            {accountRole === 'client' && (
              <label>
                {t('auth.areaLabel')}
                <input value={areaText} onChange={(e) => setAreaText(e.target.value)} />
              </label>
            )}
            <div className="form-actions">
              <button type="submit" className="btn-primary" disabled={working}>
                {t('auth.registerBtn')}
              </button>
            </div>
          </form>
          <p>
            <button type="button" className="link-btn" onClick={() => goToScreen('login')}>
              {t('auth.hasAccount')}
            </button>
          </p>
        </>
      )}

      {screen === 'verify' && (
        <>
          <h2>{t('auth.verifyTitle')}</h2>
          <p className="muted">{t('auth.otpHint')}</p>
          {sampleBox}
          <form className="form" onSubmit={submitOtp}>
            <label>
              {t('auth.otpLabel')}
              <input
                className="otp-input"
                value={code}
                onChange={onOtpChange}
                dir="ltr"
                inputMode="numeric"
                placeholder="••••••"
              />
            </label>
            <div className="form-actions">
              <button type="submit" className="btn-primary" disabled={working}>
                {t('auth.verifyBtn')}
              </button>
              <button type="button" className="btn-secondary" onClick={resendCode} disabled={working}>
                {t('auth.resend')}
              </button>
            </div>
          </form>
        </>
      )}

      {screen === 'forgot' && (
        <>
          <h2>{t('auth.forgotTitle')}</h2>
          <p className="muted">{t('auth.forgotHint')}</p>
          <form className="form" onSubmit={submitForgot}>
            <label>
              {t('auth.email')}
              <input
                type="email"
                value={emailAddress}
                onChange={(e) => setEmailAddress(e.target.value)}
                dir="ltr"
              />
            </label>
            <div className="form-actions">
              <button type="submit" className="btn-primary" disabled={working}>
                {t('auth.sendCode')}
              </button>
              <button type="button" className="btn-secondary" onClick={() => goToScreen('login')}>
                {t('common.back')}
              </button>
            </div>
          </form>
        </>
      )}

      {screen === 'reset' && (
        <>
          <h2>{t('auth.resetTitle')}</h2>
          <form className="form" onSubmit={submitReset}>
            <label>
              {t('auth.newPassword')}
              <input
                type="password"
                value={freshPassword}
                onChange={(e) => setFreshPassword(e.target.value)}
              />
            </label>
            <div className="form-actions">
              <button type="submit" className="btn-primary" disabled={working}>
                {t('auth.resetBtn')}
              </button>
            </div>
          </form>
        </>
      )}

      {screen === 'identity' && (
        <>
          <h2>{t('auth.verifyIdentityTitle')}</h2>
          <p className="muted">{t('auth.verifyIdentityHint')}</p>
          <div className="form">
            <label>
              {t('auth.idFront')}
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setFrontId(e.target.files && e.target.files[0] ? e.target.files[0] : null)}
              />
            </label>
            <label>
              {t('auth.idBack')}
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setBackId(e.target.files && e.target.files[0] ? e.target.files[0] : null)}
              />
            </label>
            <div>
              <strong>{t('auth.selfie')}</strong>
              <SelfieCapture onCapture={(blob) => setSelfieShot(blob)} />
            </div>
            <div className="form-actions">
              <button
                type="button"
                className="btn-primary"
                onClick={sendIdentityDocs}
                disabled={working}
              >
                {t('auth.submitVerification')}
              </button>
              <button type="button" className="btn-secondary" onClick={skipIdentity}>
                {t('auth.skipVerification')}
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  )
}
