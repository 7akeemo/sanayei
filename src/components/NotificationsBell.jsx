import { useCallback, useEffect, useRef, useState } from 'react'
import * as api from '../lib/api.js'
import { formatDate } from '../lib/helpers.js'
import { useLang } from '../LanguageContext.jsx'
import { BellIcon } from './icons.jsx'

export default function NotificationsBell({ user }) {
  const { lang, t } = useLang()
  const [items, setItems] = useState([])
  const [isOpen, setIsOpen] = useState(false)
  const boxRef = useRef(null)

  const fetchItems = useCallback(async () => {
    if (!user) return
    let data = []
    try {
      data = await api.getNotifications(user.id)
    } catch {
      return
    }
    if (Array.isArray(data)) {
      setItems(data)
    } else {
      setItems([])
    }
  }, [user])

  useEffect(() => {
    fetchItems()
    const timer = setInterval(fetchItems, 20000)
    return () => clearInterval(timer)
  }, [fetchItems])

  useEffect(() => {
    const closeOnOutsideClick = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) setIsOpen(false)
    }
    document.addEventListener('mousedown', closeOnOutsideClick)
    return () => document.removeEventListener('mousedown', closeOnOutsideClick)
  }, [])

  let unreadTotal = 0
  for (const item of items) {
    if (!item.read) unreadTotal += 1
  }

  const markAllAsRead = async () => {
    try {
      await api.markAllNotificationsRead(user.id)
      setItems((list) => {
        const updated = []
        for (const n of list) {
          const copy = { ...n }
          copy.read = true
          updated.push(copy)
        }
        return updated
      })
    } catch {
    }
  }

  const toggleDropdown = () => {
    setIsOpen((prev) => !prev)
    fetchItems()
  }

  if (!user) return null

  const renderedItems = items.map((n) => {
    const cls = n.read ? 'notification-item' : 'notification-item unread'
    return (
      <div key={n.id} className={cls}>
        <p>{t('notif.' + n.type)}</p>
        <small>{formatDate(n.createdAt, lang)}</small>
      </div>
    )
  })

  return (
    <div className="bell-wrap" ref={boxRef}>
      <button className="icon-btn" onClick={toggleDropdown} aria-label={t('notif.title')}>
        <BellIcon size={20} />
        {unreadTotal > 0 && <span className="bell-badge">{unreadTotal}</span>}
      </button>

      {isOpen && (
        <div className="bell-dropdown">
          <div className="bell-head">
            <strong>{t('notif.title')}</strong>
            {unreadTotal > 0 && (
              <button className="link-btn" onClick={markAllAsRead}>
                {t('notif.markAllRead')}
              </button>
            )}
          </div>
          {items.length === 0 ? (
            <p className="muted">{t('notif.noNotifications')}</p>
          ) : (
            renderedItems
          )}
        </div>
      )}
    </div>
  )
}
