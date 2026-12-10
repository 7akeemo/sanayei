import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import * as api from '../lib/api.js'
import {
  buildTimeline,
  dayLabel,
  formatTime,
  initialOf,
  isNearBottom,
  latestTimestamp,
  readSeen,
  trySend,
  unreadCount,
  writeSeen,
} from '../lib/chat.js'
import { useLang } from '../LanguageContext.jsx'
import { ChatIcon } from './icons.jsx'

const POLL_MS = 10000

function storageOrNull() {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

// زرار «محادثة» + مؤشر الرسايل الجديدة + نافذة المحادثة. بيتحط في كارت الطلب.
// الـpolling هنا واحد بس (كل ١٠ ثواني) ومتوقف لما التبويب مخفي، وبيغذّي المؤشر والنافذة.
export default function ChatBox({ request, user, craftsmanName, customerName }) {
  const { t, lang } = useLang()
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)
  const [lastSeen, setLastSeen] = useState(() => readSeen(storageOrNull(), user.id, request.id))

  const iAmCraftsman = Boolean(user.craftsmanId && user.craftsmanId === request.craftsmanId)
  const otherName = (iAmCraftsman ? customerName : craftsmanName) || t('chat.otherParty')

  const fetchMessages = useCallback(async () => {
    try {
      const data = await api.getMessages(request.id)
      setMessages(Array.isArray(data) ? data : [])
      setLoadFailed(false)
    } catch {
      // بنسيب الرسايل القديمة زي ما هي ونعرض تنبيه صغير بدل ما نمسحها.
      setLoadFailed(true)
    }
    setLoaded(true)
  }, [request.id])

  useEffect(() => {
    fetchMessages()
    const tick = () => {
      if (typeof document === 'undefined' || !document.hidden) fetchMessages()
    }
    const timer = setInterval(tick, POLL_MS)
    return () => clearInterval(timer)
  }, [fetchMessages])

  // لما النافذة تكون مفتوحة، أي رسالة توصل بتتعلّم إنها اتشافت.
  useEffect(() => {
    if (!open) return
    const latest = latestTimestamp(messages)
    if (latest && latest > lastSeen) {
      writeSeen(storageOrNull(), user.id, request.id, latest)
      setLastSeen(latest)
    }
  }, [open, messages, lastSeen, user.id, request.id])

  const unread = open ? 0 : unreadCount(messages, user.id, lastSeen)
  let launchLabel = t('chat.open')
  if (unread > 0) launchLabel += ' (' + unread + ')'

  return (
    <>
      <div className="form-actions chat-launch-row">
        <button
          type="button"
          className="btn-secondary chat-launch"
          onClick={() => setOpen(true)}
          aria-label={launchLabel}
        >
          <ChatIcon size={16} /> {t('chat.open')}
          {unread > 0 && (
            <span className="chat-unread" aria-hidden="true">
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </button>
      </div>
      {open && (
        <ChatPanel
          request={request}
          user={user}
          lang={lang}
          t={t}
          otherName={otherName}
          nameOfSender={(msg) => (msg.senderRole === 'craftsman' ? craftsmanName : customerName)}
          messages={messages}
          loaded={loaded}
          loadFailed={loadFailed}
          onSent={fetchMessages}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  )
}

function ChatPanel({ request, user, lang, t, otherName, nameOfSender, messages, loaded, loadFailed, onSent, onClose }) {
  const [draft, setDraft] = useState('')
  const [isSending, setIsSending] = useState(false)
  const [sendError, setSendError] = useState('')
  const scrollRef = useRef(null)
  const inputRef = useRef(null)
  const stickToBottom = useRef(true)

  const closeRef = useRef(onClose)
  closeRef.current = onClose

  // قفل الإغلاق بـEsc، ومنع تمرير الصفحة اللي ورا (من غير ما نغيّر مكانها)، وتركيز على خانة الكتابة.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') closeRef.current()
    }
    document.addEventListener('keydown', onKey)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    if (inputRef.current) inputRef.current.focus()
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previousOverflow
    }
  }, [])

  // ننزل لآخر الشات بس لو هو أصلًا قريب من الآخر (أو أول فتح).
  useLayoutEffect(() => {
    const list = scrollRef.current
    if (list && stickToBottom.current) list.scrollTop = list.scrollHeight
  }, [messages, sendError, loaded])

  const submit = async () => {
    if (isSending) return
    setIsSending(true)
    setSendError('')
    const result = await trySend(
      (text) => api.sendMessage(request.id, { senderId: user.id, text }),
      draft,
      t,
    )
    if (result.ok) {
      setDraft('')
      stickToBottom.current = true
      await onSent()
    } else if (!result.empty) {
      setSendError(result.error)
    }
    setIsSending(false)
  }

  const timeline = buildTimeline(messages).map((item) => {
    if (item.type === 'day') {
      return (
        <div key={item.key} className="chat-day">
          <span>{dayLabel(item.iso, lang)}</span>
        </div>
      )
    }
    const msg = item.msg
    const mine = msg.senderId === user.id
    const name = mine ? t('chat.you') : nameOfSender(msg)
    return (
      <div key={msg.id} className={mine ? 'chat-row mine' : 'chat-row'}>
        <span className="chat-avatar" aria-hidden="true">
          {initialOf(mine ? user.name : nameOfSender(msg))}
        </span>
        <div className={mine ? 'chat-msg mine' : 'chat-msg'}>
          <span className="chat-sender">{name}</span>
          <span className="chat-text">{msg.text}</span>
          <small className="chat-time">{formatTime(msg.createdAt, lang)}</small>
        </div>
      </div>
    )
  })

  return (
    <div className="chat-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="chat-panel" role="dialog" aria-modal="true" aria-label={t('requests.chatTitle')}>
        <div className="chat-panel-head">
          <span className="chat-avatar big" aria-hidden="true">
            {initialOf(otherName)}
          </span>
          <div className="chat-panel-title">
            <strong>{otherName}</strong>
            <small>{request.trade ? t('chat.aboutRequest') : ''}</small>
          </div>
          <button type="button" className="icon-btn chat-close" onClick={onClose} aria-label={t('chat.close')}>
            ×
          </button>
        </div>
        {loadFailed && <p className="chat-warning">{t('chat.loadFailed')}</p>}
        <div
          className="chat-messages"
          ref={scrollRef}
          onScroll={() => {
            stickToBottom.current = isNearBottom(scrollRef.current)
          }}
        >
          {!loaded ? (
            <p className="muted">{t('common.loading')}</p>
          ) : messages.length === 0 ? (
            <div className="chat-empty">
              <ChatIcon size={28} />
              <strong>{t('chat.emptyTitle')}</strong>
              <span>{t('chat.emptyHint')}</span>
            </div>
          ) : (
            timeline
          )}
        </div>
        {sendError && (
          <div className="chat-error" role="alert">
            <span>{sendError}</span>
            <button type="button" className="btn-secondary" onClick={submit} disabled={isSending}>
              {t('chat.retry')}
            </button>
          </div>
        )}
        <form
          className="chat-input-row"
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          <input
            ref={inputRef}
            type="text"
            placeholder={t('chat.placeholder')}
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value)
              if (sendError) setSendError('')
            }}
            disabled={isSending}
          />
          <button type="submit" className="btn-primary" disabled={isSending || !draft.trim()}>
            {isSending ? t('chat.sending') : t('chat.send')}
          </button>
        </form>
      </div>
    </div>
  )
}
