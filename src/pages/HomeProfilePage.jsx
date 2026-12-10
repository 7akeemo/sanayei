import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import * as api from '../lib/api.js'
import { formatDate } from '../lib/helpers.js'
import { useLang } from '../LanguageContext.jsx'

const ITEM_TYPES = ['ac', 'water_tank', 'water_heater', 'other']

const DEFAULT_INTERVALS = { ac: 6, water_tank: 6, water_heater: 12, other: 12 }

const ITEM_TRADE = { ac: 'ac', water_tank: 'plumbing', water_heater: 'plumbing' }

function plainItems(items) {
  return items.map((item) => ({
    id: item.id,
    type: item.type,
    label: item.label,
    lastServiceDate: item.lastServiceDate,
    intervalMonths: item.intervalMonths,
  }))
}

export default function HomeProfilePage({ user }) {
  const { lang, t } = useLang()
  const navigate = useNavigate()
  const [profiles, setProfiles] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [pageError, setPageError] = useState('')
  const [newProfileName, setNewProfileName] = useState('')
  const [addingTo, setAddingTo] = useState(null)
  const [itemType, setItemType] = useState('ac')
  const [itemLabel, setItemLabel] = useState('')
  const [itemDate, setItemDate] = useState('')
  const [itemInterval, setItemInterval] = useState('6')
  const remindersStarted = useRef(false)

  useEffect(() => {
    let cancelled = false
    const loadProfiles = async () => {
      setIsLoading(true)
      try {
        const data = await api.getHomeProfiles()
        if (cancelled) return
        const list = Array.isArray(data) ? data : []
        setProfiles(list)
        if (!remindersStarted.current) {
          remindersStarted.current = true
          for (const profile of list) {
            api.runHomeReminders(profile.id).catch(() => {})
          }
        }
      } catch (err) {
        if (!cancelled) setPageError(err.message || t('error.generic'))
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }
    loadProfiles()
    return () => {
      cancelled = true
    }
  }, [t])

  const replaceProfile = (updated) => {
    setProfiles((list) => list.map((p) => (p.id === updated.id ? updated : p)))
  }

  const createProfile = async (e) => {
    e.preventDefault()
    setPageError('')
    if (!newProfileName.trim()) {
      setPageError(t('error.fillAll'))
      return
    }
    try {
      const created = await api.createHomeProfile({ name: newProfileName.trim() })
      setProfiles((list) => [created, ...list])
      setNewProfileName('')
    } catch (err) {
      setPageError(err.message || t('error.generic'))
    }
  }

  const beginAddItem = (profileId) => {
    setAddingTo(profileId)
    setItemType('ac')
    setItemLabel('')
    setItemDate('')
    setItemInterval('6')
  }

  const changeItemType = (nextType) => {
    setItemType(nextType)
    setItemInterval(String(DEFAULT_INTERVALS[nextType]))
  }

  const saveItem = async (e, profile) => {
    e.preventDefault()
    setPageError('')
    const interval = Number(itemInterval)
    if (!itemLabel.trim() || !Number.isInteger(interval) || interval < 1 || interval > 24) {
      setPageError(t('error.fillAll'))
      return
    }
    const nextItems = plainItems(profile.items)
    nextItems.push({
      type: itemType,
      label: itemLabel.trim(),
      lastServiceDate: itemDate || null,
      intervalMonths: interval,
    })
    try {
      const updated = await api.updateHomeProfile(profile.id, { items: nextItems })
      replaceProfile(updated)
      setAddingTo(null)
    } catch (err) {
      setPageError(err.message || t('error.generic'))
    }
  }

  const removeItem = async (profile, itemId) => {
    setPageError('')
    const nextItems = plainItems(profile.items).filter((item) => item.id !== itemId)
    try {
      const updated = await api.updateHomeProfile(profile.id, { items: nextItems })
      replaceProfile(updated)
    } catch (err) {
      setPageError(err.message || t('error.generic'))
    }
  }

  const markServiced = async (profile, itemId) => {
    setPageError('')
    try {
      const updated = await api.markHomeItemServiced(profile.id, itemId)
      replaceProfile(updated)
    } catch (err) {
      setPageError(err.message || t('error.generic'))
    }
  }

  const removeProfile = async (profileId) => {
    setPageError('')
    try {
      await api.deleteHomeProfile(profileId)
      setProfiles((list) => list.filter((p) => p.id !== profileId))
    } catch (err) {
      setPageError(err.message || t('error.generic'))
    }
  }

  const bookMaintenance = (item) => {
    const trade = ITEM_TRADE[item.type]
    if (trade) {
      navigate('/book', { state: { trade } })
    } else {
      navigate('/book')
    }
  }

  if (!user) return <p className="empty">{t('home.loginRequired')}</p>
  if (isLoading) return <p className="empty">{t('common.loading')}</p>

  const profileCards = profiles.map((profile) => {
    const itemRows = profile.items.map((item) => (
      <div key={item.id} className="home-item">
        <p>
          <strong>{item.label}</strong>
          <span className="muted"> ({t('home.type.' + item.type)})</span>{' '}
          <span className={'status-badge status-' + item.status}>{t('home.status.' + item.status)}</span>
        </p>
        <p className="muted">
          {t('home.nextService')}:{' '}
          {item.nextServiceDate ? formatDate(item.nextServiceDate, lang) : t('home.neverServiced')}
        </p>
        {item.seasonalHint && <p>{t('home.hint.' + item.seasonalHint)}</p>}
        <div className="home-item-actions">
          <button type="button" className="btn-primary" onClick={() => markServiced(profile, item.id)}>
            {t('home.serviceDone')}
          </button>
          <button type="button" className="btn-secondary" onClick={() => bookMaintenance(item)}>
            {t('home.bookMaintenance')}
          </button>
          <button type="button" className="link-btn" onClick={() => removeItem(profile, item.id)}>
            {t('home.deleteItem')}
          </button>
        </div>
      </div>
    ))

    return (
      <section key={profile.id} className="card">
        <h3>{profile.name}</h3>
        {profile.items.length === 0 ? <p className="muted">{t('home.noItems')}</p> : itemRows}
        {addingTo === profile.id ? (
          <form className="form" onSubmit={(e) => saveItem(e, profile)}>
            <div className="form-row">
              <label>
                {t('home.itemType')}
                <select value={itemType} onChange={(e) => changeItemType(e.target.value)}>
                  {ITEM_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {t('home.type.' + type)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t('home.itemLabel')}
                <input
                  value={itemLabel}
                  onChange={(e) => setItemLabel(e.target.value)}
                  placeholder={t('home.itemLabelPlaceholder')}
                />
              </label>
            </div>
            <div className="form-row">
              <label>
                {t('home.lastService')}
                <input type="date" value={itemDate} onChange={(e) => setItemDate(e.target.value)} />
              </label>
              <label>
                {t('home.interval')}
                <input
                  type="number"
                  min="1"
                  max="24"
                  step="1"
                  value={itemInterval}
                  onChange={(e) => setItemInterval(e.target.value)}
                />
              </label>
            </div>
            <div className="form-actions">
              <button type="submit" className="btn-primary">
                {t('home.saveItem')}
              </button>
              <button type="button" className="btn-secondary" onClick={() => setAddingTo(null)}>
                {t('common.cancel')}
              </button>
            </div>
          </form>
        ) : (
          <div className="form-actions">
            <button type="button" className="btn-secondary" onClick={() => beginAddItem(profile.id)}>
              {t('home.addItem')}
            </button>
            <button type="button" className="btn-danger" onClick={() => removeProfile(profile.id)}>
              {t('home.deleteProfile')}
            </button>
          </div>
        )}
      </section>
    )
  })

  return (
    <section className="section">
      <h2>{t('home.title')}</h2>
      <p className="muted">{t('home.hint')}</p>
      {pageError && <p className="form-error">{pageError}</p>}

      <form className="form card" onSubmit={createProfile}>
        <label>
          {t('home.profileName')}
          <input
            value={newProfileName}
            onChange={(e) => setNewProfileName(e.target.value)}
            placeholder={t('home.profileNamePlaceholder')}
          />
        </label>
        <div className="form-actions">
          <button type="submit" className="btn-primary">
            {t('home.createProfile')}
          </button>
        </div>
      </form>

      {profiles.length === 0 ? <p className="empty">{t('home.noProfiles')}</p> : profileCards}
    </section>
  )
}
