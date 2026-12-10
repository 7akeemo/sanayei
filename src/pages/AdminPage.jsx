import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Stars from '../components/Stars.jsx'
import * as api from '../lib/api.js'
import { formatDate } from '../lib/helpers.js'
import { TRADES, tradeName } from '../data/trades.js'
import { useLang } from '../LanguageContext.jsx'

const PERMISSION_DEFS = [
  { id: 'verify', key: 'admin.permVerify' },
  { id: 'users', key: 'admin.permUsers' },
  { id: 'requests', key: 'admin.permRequests' },
  { id: 'chats', key: 'admin.permChats' },
]

function pendingFirst(list) {
  const sorted = list.slice()
  sorted.sort((a, b) => {
    const aPending = a.verificationStatus === 'pending'
    const bPending = b.verificationStatus === 'pending'
    if (aPending && !bPending) return -1
    return 0
  })
  return sorted
}

export default function AdminPage({ user }) {
  const { lang, t } = useLang()

  const navigate = useNavigate()
  const [activeTab, setActiveTab] = useState('verifications')
  const [isLoading, setIsLoading] = useState(false)
  const [pageError, setPageError] = useState('')
  const [notice, setNotice] = useState('')

  const [verificationList, setVerificationList] = useState([])
  const [openDoc, setOpenDoc] = useState(null)
  const [allUsers, setAllUsers] = useState([])
  const [allCraftsmen, setAllCraftsmen] = useState([])
  const [allRequests, setAllRequests] = useState([])
  const [allReviews, setAllReviews] = useState([])
  const [complaintList, setComplaintList] = useState([])
  const [supportList, setSupportList] = useState([])
  const [couponList, setCouponList] = useState([])
  const [reportData, setReportData] = useState(null)
  const [chatList, setChatList] = useState([])
  const [openChat, setOpenChat] = useState(null)
  const [banUser, setBanUser] = useState(null)
  const [banNote, setBanNote] = useState('')
  const [editUser, setEditUser] = useState(null)
  const [userDraft, setUserDraft] = useState({ name: '', email: '', phone: '', area: '' })
  const [editCraftsman, setEditCraftsman] = useState(null)
  const [craftsmanDraft, setCraftsmanDraft] = useState({
    name: '',
    email: '',
    phone: '',
    area: '',
    trade: '',
    bio: '',
    experienceYears: 0,
  })

  const [codeInput, setCodeInput] = useState('')
  const [percentInput, setPercentInput] = useState('')

  const [searchText, setSearchText] = useState('')
  const [foundUser, setFoundUser] = useState(null)
  const [grantedPerms, setGrantedPerms] = useState([])

  const superAdmin = user && user.role === 'super_admin'

  const tabList = [
    { id: 'verifications', label: t('admin.verifications') },
    { id: 'users', label: t('admin.users') },
    { id: 'craftsmen', label: t('admin.craftsmen') },
    { id: 'requests', label: t('admin.requests') },
    { id: 'complaints', label: t('admin.complaints') },
    { id: 'support', label: t('admin.support') },
    { id: 'coupons', label: t('admin.coupons') },
    { id: 'reports', label: t('admin.reports') },
  ]
  const userPerms = (user && user.permissions) || []
  if (superAdmin || userPerms.includes('chats')) {
    tabList.push({ id: 'chats', label: t('admin.chats') })
  }
  if (superAdmin) tabList.push({ id: 'admins', label: t('admin.admins') })

  const fetchTabData = async (currentTab) => {
    setPageError('')
    setIsLoading(true)
    try {
      switch (currentTab) {
        case 'verifications': {
          const data = await api.getVerifications()
          setVerificationList(pendingFirst(data))
          break
        }
        case 'users':
        case 'admins': {
          const data = await api.getAdminUsers()
          setAllUsers(data)
          break
        }
        case 'chats': {
          setOpenChat(null)
          const data = await api.getAdminChats()
          setChatList(data)
          break
        }
        case 'craftsmen': {
          const crafts = await api.getCraftsmen()
          const adminUsers = await api.getAdminUsers()
          setAllCraftsmen(crafts)
          setAllUsers(adminUsers)
          break
        }
        case 'requests': {
          const reqs = await api.getRequests()
          const revs = await api.getReviews()
          const crafts = await api.getCraftsmen()
          setAllRequests(reqs)
          setAllReviews(revs)
          setAllCraftsmen(crafts)
          break
        }
        case 'complaints': {
          const data = await api.getAdminComplaints()
          setComplaintList(data)
          break
        }
        case 'support': {
          const data = await api.getAdminSupport()
          setSupportList(data)
          break
        }
        case 'coupons': {
          const data = await api.getAdminCoupons()
          setCouponList(data)
          break
        }
        case 'reports': {
          const data = await api.getAdminReports()
          setReportData(data)
          break
        }
        default:
          break
      }
    } catch (err) {
      setPageError(err.message || t('error.generic'))
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    fetchTabData(activeTab)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab])

  useEffect(() => {
    if (!openDoc) return
    const closeOnEscape = (e) => {
      if (e.key === 'Escape') setOpenDoc(null)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [openDoc])

  const showError = (err) => setPageError(err.message || t('error.generic'))

  const approve = async (id) => {
    try {
      await api.approveVerification(id)
      fetchTabData('verifications')
    } catch (err) {
      showError(err)
    }
  }

  const reject = async (id) => {
    try {
      await api.rejectVerification(id)
      fetchTabData('verifications')
    } catch (err) {
      showError(err)
    }
  }

  const askReverification = async (id) => {
    if (!confirm(t('admin.confirmReverification'))) return
    try {
      await api.requestReverification(id)
      fetchTabData('verifications')
    } catch (err) {
      showError(err)
    }
  }

  const openChatDetail = async (requestId) => {
    setPageError('')
    try {
      const detail = await api.getAdminChat(requestId)
      setOpenChat(detail)
    } catch (err) {
      showError(err)
    }
  }

  const beginBan = (u) => {
    setBanUser(u)
    setBanNote('')
    setPageError('')
    setNotice('')
  }

  const confirmBan = async () => {
    if (!banUser) return
    if (!banNote.trim()) {
      setPageError(t('admin.banReasonRequired'))
      return
    }
    try {
      await api.banUser(banUser.id, banNote.trim())
      setBanUser(null)
      setBanNote('')
      setNotice(t('admin.banSuccess'))
      fetchTabData('users')
    } catch (err) {
      showError(err)
    }
  }

  const liftBan = async (u) => {
    try {
      await api.unbanUser(u.id)
      setNotice(t('admin.unbanSuccess'))
      fetchTabData('users')
    } catch (err) {
      showError(err)
    }
  }

  const beginEditUser = (u) => {
    setEditUser(u)
    setUserDraft({ name: u.name, email: u.email, phone: u.phone, area: u.area || '' })
    setPageError('')
    setNotice('')
  }

  const beginEditCraftsman = (c) => {
    let linkedUser = null
    for (const u of allUsers) {
      if (u.craftsmanId === c.id) {
        linkedUser = u
        break
      }
    }
    setEditCraftsman({ craftsman: c, user: linkedUser })
    setCraftsmanDraft({
      name: c.name,
      email: linkedUser ? linkedUser.email : '',
      phone: linkedUser ? linkedUser.phone : '',
      area: c.area,
      trade: c.trade,
      bio: c.bio || '',
      experienceYears: c.experienceYears ?? 0,
    })
    setPageError('')
    setNotice('')
  }

  const confirmUserEdit = async () => {
    if (!editUser) return
    try {
      await api.updateUser(editUser.id, {
        name: userDraft.name.trim(),
        email: userDraft.email.trim(),
        phone: userDraft.phone.trim(),
        area: userDraft.area.trim(),
      })
      setEditUser(null)
      setNotice(t('admin.userUpdated'))
      fetchTabData(activeTab)
    } catch (err) {
      showError(err)
    }
  }

  const confirmCraftsmanEdit = async () => {
    if (!editCraftsman) return
    try {
      await api.updateCraftsmanAsAdmin(editCraftsman.craftsman.id, {
        name: craftsmanDraft.name.trim(),
        email: craftsmanDraft.email.trim(),
        phone: craftsmanDraft.phone.trim(),
        area: craftsmanDraft.area.trim(),
        trade: craftsmanDraft.trade,
        bio: craftsmanDraft.bio.trim(),
        experienceYears: Number(craftsmanDraft.experienceYears),
      })
      setEditCraftsman(null)
      setNotice(t('admin.craftsmanUpdated'))
      fetchTabData(activeTab)
    } catch (err) {
      showError(err)
    }
  }

  const flipCraftsmanAvailability = async (craftsman) => {
    try {
      await api.updateCraftsman(craftsman.id, { available: !craftsman.available })
      fetchTabData('craftsmen')
    } catch (err) {
      showError(err)
    }
  }

  const closeComplaint = async (id) => {
    try {
      await api.resolveComplaint(id)
      fetchTabData('complaints')
    } catch (err) {
      showError(err)
    }
  }

  const closeSupport = async (id) => {
    try {
      await api.updateSupportMessage(id, 'resolved')
      fetchTabData('support')
    } catch (err) {
      showError(err)
    }
  }

  const createNewCoupon = async (e) => {
    e.preventDefault()
    setPageError('')
    setNotice('')
    if (!codeInput.trim() || !percentInput) {
      setPageError(t('error.fillAll'))
      return
    }
    try {
      const payload = { code: codeInput.trim(), percent: Number(percentInput) }
      await api.createCoupon(payload)
      setCodeInput('')
      setPercentInput('')
      fetchTabData('coupons')
    } catch (err) {
      showError(err)
    }
  }

  const flipCoupon = async (coupon) => {
    try {
      await api.adminCall('/admin/coupons/' + coupon.id, {
        method: 'PATCH',
        body: JSON.stringify({ active: !coupon.active }),
      })
      fetchTabData('coupons')
    } catch (err) {
      showError(err)
    }
  }

  const removeCoupon = async (id) => {
    try {
      await api.adminCall('/admin/coupons/' + id, { method: 'DELETE' })
      fetchTabData('coupons')
    } catch (err) {
      showError(err)
    }
  }

  const searchForUser = (e) => {
    e.preventDefault()
    setPageError('')
    setNotice('')
    const query = searchText.trim().toLowerCase()
    if (!query) {
      setFoundUser(null)
      return
    }
    let match = false
    for (const u of allUsers) {
      if (
        u.phone === query ||
        u.email.toLowerCase() === query ||
        u.name.toLowerCase().includes(query)
      ) {
        match = u
        break
      }
    }
    setFoundUser(match)
    setGrantedPerms([])
  }

  const promoteFoundUser = async () => {
    if (!foundUser) return
    setPageError('')
    setNotice('')
    try {
      await api.promoteUser(foundUser.id, grantedPerms)
      setNotice(t('admin.promoteSuccess'))
      setSearchText('')
      setFoundUser(null)
      setGrantedPerms([])
      fetchTabData('admins')
    } catch (err) {
      showError(err)
    }
  }

  const demoteAdmin = async (targetAdmin) => {
    if (!confirm(t('admin.confirmDemote'))) return
    setPageError('')
    setNotice('')
    try {
      await api.demoteUser(targetAdmin.id)
      setNotice(t('admin.demoteSuccess'))
      fetchTabData('admins')
    } catch (err) {
      showError(err)
    }
  }

  const flipPermission = async (targetAdmin, permission) => {
    const current = targetAdmin.permissions || []
    let next
    if (current.includes(permission)) {
      next = current.filter((p) => p !== permission)
    } else {
      next = current.concat(permission)
    }
    try {
      await api.updateAdminPermissions(targetAdmin.id, next)
      fetchTabData('admins')
    } catch (err) {
      showError(err)
    }
  }

  const flipGrantedPerm = (permission) => {
    setGrantedPerms((prev) => {
      if (prev.includes(permission)) {
        return prev.filter((p) => p !== permission)
      }
      return prev.concat(permission)
    })
  }

  const labelForRole = (u) => {
    if (u.role === 'super_admin') return t('admin.superAdmin')
    if (u.role === 'admin') return t('admin.roleAdmin')
    if (u.role === 'craftsman') return t('auth.craftsman')
    return t('auth.client')
  }

  const nameOfCraftsman = (id) => {
    for (const c of allCraftsmen) {
      if (c.id === id) return c.name
    }
    return '—'
  }

  const listedUsers = []
  for (const u of allUsers) {
    if (u.role !== 'craftsman') listedUsers.push(u)
  }

  const switchTab = (id) => {
    setActiveTab(id)
    setPageError('')
    setNotice('')
  }

  const submitBanForm = (e) => {
    e.preventDefault()
    confirmBan()
  }

  const submitUserEditForm = (e) => {
    e.preventDefault()
    confirmUserEdit()
  }

  const submitCraftsmanEditForm = (e) => {
    e.preventDefault()
    confirmCraftsmanEdit()
  }

  const verificationStatusText = (status) => {
    if (status === 'pending') return t('dash.verificationPending')
    if (status === 'approved') return t('dash.verificationApproved')
    if (status === 'rejected') return t('dash.verificationRejected')
    if (status === 'reverification_required') return t('dash.verificationReverification')
    return t('dash.verificationNone')
  }

  const homeButton = (
    <button key="home" className="admin-home-link" onClick={() => navigate('/')}>
      {t('nav.home')}
    </button>
  )

  const tabButtons = [homeButton].concat(tabList.map((item) => (
    <button
      key={item.id}
      className={activeTab === item.id ? 'active' : ''}
      onClick={() => switchTab(item.id)}
    >
      {item.label}
    </button>
  )))

  const verificationCards = verificationList.map((c) => (
    <article key={c.id} className="request-card">
      <div className="request-head">
        <strong>
          {c.name} — {tradeName(c.trade, lang)}
        </strong>
        <span className="status status-new">{verificationStatusText(c.verificationStatus)}</span>
      </div>
      <p className="muted">
        {c.area} • <span dir="ltr">{c.phone}</span>
      </p>
      <div className="doc-grid">
        {c.idFront && (
          <div>
            <p className="muted">{t('admin.idFront')}</p>
            <img
              className="admin-doc-thumb"
              src={c.idFront}
              alt={t('admin.idFront')}
              onClick={() => setOpenDoc({ src: c.idFront, label: t('admin.idFront') })}
            />
          </div>
        )}
        {c.idBack && (
          <div>
            <p className="muted">{t('admin.idBack')}</p>
            <img
              className="admin-doc-thumb"
              src={c.idBack}
              alt={t('admin.idBack')}
              onClick={() => setOpenDoc({ src: c.idBack, label: t('admin.idBack') })}
            />
          </div>
        )}
        {c.selfie && (
          <div>
            <p className="muted">{t('admin.selfie')}</p>
            <img
              className="admin-doc-thumb"
              src={c.selfie}
              alt={t('admin.selfie')}
              onClick={() => setOpenDoc({ src: c.selfie, label: t('admin.selfie') })}
            />
          </div>
        )}
      </div>
      {c.verificationStatus === 'pending' && (
        <div className="form-actions">
          <button className="btn-primary" onClick={() => approve(c.id)}>
            {t('admin.approve')}
          </button>
          <button className="btn-danger" onClick={() => reject(c.id)}>
            {t('admin.reject')}
          </button>
        </div>
      )}
      {c.verificationStatus === 'reverification_required' && (
        <div className="form-actions">
          <button className="btn-primary" onClick={() => approve(c.id)}>
            {t('admin.cancelReverification')}
          </button>
        </div>
      )}
      {c.verified && (
        <div className="form-actions">
          <button className="btn-secondary" onClick={() => askReverification(c.id)}>
            {t('admin.requestReverification')}
          </button>
        </div>
      )}
    </article>
  ))

  const userRows = listedUsers.map((u) => {
    const canBan = u.role !== 'super_admin' && (u.role !== 'admin' || superAdmin)
    return (
      <tr key={u.id}>
        <td>
          {u.name}
          {u.banned && (
            <>
              <br />
              <span className="status status-cancelled">{t('admin.banned')}</span>
              {u.banReason && (
                <small className="muted">
                  <br />
                  {u.banReason}
                </small>
              )}
            </>
          )}
        </td>
        <td dir="ltr">{u.phone}</td>
        <td dir="ltr">{u.email}</td>
        <td>{labelForRole(u)}</td>
        <td>{u.emailVerified ? '✓' : '—'}</td>
        <td>
          <div className="table-actions">
            <button className="btn-secondary" onClick={() => beginEditUser(u)}>
              {t('admin.edit')}
            </button>
            {canBan &&
              (u.banned ? (
                <button className="btn-secondary" onClick={() => liftBan(u)}>
                  {t('admin.unban')}
                </button>
              ) : (
                <button className="btn-danger" onClick={() => beginBan(u)}>
                  {t('admin.ban')}
                </button>
              ))}
          </div>
        </td>
      </tr>
    )
  })

  const craftsmanRows = allCraftsmen.map((c) => {
    let linkedUser = null
    for (const u of allUsers) {
      if (u.craftsmanId === c.id) {
        linkedUser = u
        break
      }
    }
    const canBanCraftsman =
      linkedUser && linkedUser.role !== 'super_admin' && (linkedUser.role !== 'admin' || superAdmin)
    return (
      <tr key={c.id}>
        <td>
          {c.name}
          {linkedUser && linkedUser.banned && (
            <>
              <br />
              <span className="status status-cancelled">{t('admin.banned')}</span>
              {linkedUser.banReason && (
                <small className="muted">
                  <br />
                  {linkedUser.banReason}
                </small>
              )}
            </>
          )}
        </td>
        <td>{tradeName(c.trade, lang)}</td>
        <td>{c.area}</td>
        <td>{c.verified ? '✓' : '—'}</td>
        <td>{c.available ? t('common.available') : t('common.unavailable')}</td>
        <td>
          <div className="table-actions">
            <button className="btn-secondary" onClick={() => beginEditCraftsman(c)}>
              {t('admin.edit')}
            </button>
            {canBanCraftsman &&
              (linkedUser.banned ? (
                <button className="btn-secondary" onClick={() => liftBan(linkedUser)}>
                  {t('admin.unban')}
                </button>
              ) : (
                <button className="btn-danger" onClick={() => beginBan(linkedUser)}>
                  {t('admin.ban')}
                </button>
              ))}
            <button
              className={c.available ? 'btn-toggle on' : 'btn-toggle off'}
              onClick={() => flipCraftsmanAvailability(c)}
            >
              {c.available ? t('common.available') : t('common.unavailable')}
            </button>
          </div>
        </td>
      </tr>
    )
  })

  const requestRows = allRequests.map((r) => (
    <tr key={r.id}>
      <td>{r.customerName}</td>
      <td>{tradeName(r.trade, lang)}</td>
      <td>{r.craftsmanId ? nameOfCraftsman(r.craftsmanId) : t('requests.generalRequest')}</td>
      <td>{t('status.' + r.status)}</td>
      <td>
        {(r.price || 0) - (r.discount || 0)} {t('common.currency')}
        {(r.commission || 0) > 0 && (
          <small className="muted">
            <br />
            {t('requests.commission')}: {r.commission} • {t('requests.payout')}: {r.payout}
          </small>
        )}
      </td>
      <td>{r.paymentStatus === 'unpaid' ? t('requests.unpaid') : t('requests.paid')}</td>
    </tr>
  ))

  const reviewItems = allReviews.map((review) => (
    <div key={review.id} className="review-item">
      <strong>{review.customerName}</strong> — {nameOfCraftsman(review.craftsmanId)} —{' '}
      <Stars value={review.rating} />
      <p>{review.comment}</p>
      <small className="muted">{formatDate(review.createdAt, lang)}</small>
    </div>
  ))

  const complaintCards = complaintList.map((complaint) => {
    const open = complaint.status === 'open'
    const statusClass = open ? 'status status-new' : 'status status-done'
    const statusText = open ? t('admin.open') : t('admin.resolved')
    return (
      <article key={complaint.id} className="request-card">
        <div className="request-head">
          <strong>{complaint.customerName}</strong>
          <span className={statusClass}>{statusText}</span>
        </div>
        <p>{complaint.text}</p>
        <p className="muted">{formatDate(complaint.createdAt, lang)}</p>
        {open && (
          <div className="form-actions">
            <button className="btn-primary" onClick={() => closeComplaint(complaint.id)}>
              {t('admin.resolve')}
            </button>
          </div>
        )}
      </article>
    )
  })

  const supportCards = supportList.map((msg) => {
    const open = msg.status === 'open'
    const statusClass = open ? 'status status-new' : 'status status-done'
    const statusText = open ? t('admin.open') : t('admin.resolved')
    return (
      <article key={msg.id} className="request-card">
        <div className="request-head">
          <strong>
            {msg.name}
            {msg.senderBanned && (
              <>
                {' '}
                <span className="status status-cancelled">{t('admin.banned')}</span>
              </>
            )}
          </strong>
          <span className={statusClass}>{statusText}</span>
        </div>
        <p className="muted">
          {t('admin.contact')}: <span dir="ltr">{msg.contact}</span>
        </p>
        <p>{msg.message}</p>
        <p className="muted">{formatDate(msg.createdAt, lang)}</p>
        {open && (
          <div className="form-actions">
            <button className="btn-primary" onClick={() => closeSupport(msg.id)}>
              {t('admin.resolve')}
            </button>
          </div>
        )}
      </article>
    )
  })

  const couponRows = couponList.map((coupon) => (
    <tr key={coupon.id}>
      <td dir="ltr">
        <strong>{coupon.code}</strong>
      </td>
      <td>{coupon.percent}%</td>
      <td>{coupon.active ? t('admin.active') : t('admin.inactive')}</td>
      <td>
        <div className="table-actions">
          <button
            className={coupon.active ? 'btn-toggle on' : 'btn-toggle off'}
            onClick={() => flipCoupon(coupon)}
          >
            {t('admin.toggleActive')}
          </button>
          <button className="btn-danger" onClick={() => removeCoupon(coupon.id)}>
            {t('common.delete')}
          </button>
        </div>
      </td>
    </tr>
  ))

  const adminRows = allUsers
    .filter((u) => u.role === 'admin' || u.role === 'super_admin')
    .map((u) => (
      <tr key={u.id}>
        <td>{u.name}</td>
        <td dir="ltr">{u.email}</td>
        <td>{u.role === 'super_admin' ? t('admin.superAdmin') : t('admin.roleAdmin')}</td>
        <td>
          <div className="perm-list">
            {PERMISSION_DEFS.map((perm) => (
              <label key={perm.id} className="checkbox-row">
                <input
                  type="checkbox"
                  checked={
                    u.role === 'super_admin' || (u.permissions || []).includes(perm.id)
                  }
                  disabled={u.role === 'super_admin'}
                  onChange={() => flipPermission(u, perm.id)}
                />
                {t(perm.key)}
              </label>
            ))}
          </div>
        </td>
        <td>
          {u.role === 'admin' && (
            <button className="btn-danger" onClick={() => demoteAdmin(u)}>
              {t('admin.demoteBtn')}
            </button>
          )}
        </td>
      </tr>
    ))

  const chatCards = chatList.map((c) => (
    <article key={c.requestId} className="request-card">
      <div className="request-head">
        <strong>
          {c.customerName} — {c.craftsmanName || t('requests.generalRequest')}
        </strong>
        <span className={'status status-' + c.status}>{t('status.' + c.status)}</span>
      </div>
      <p className="muted">
        {tradeName(c.trade, lang)} • {c.area} • {t('admin.messagesCount')}: {c.messageCount}
      </p>
      {c.lastMessage && (
        <p>
          <span className="muted">{t('admin.lastMessage')}: </span>
          {c.lastMessage.text}
          <small className="muted"> — {formatDate(c.lastMessage.createdAt, lang)}</small>
        </p>
      )}
      <div className="form-actions">
        <button className="btn-primary" onClick={() => openChatDetail(c.requestId)}>
          {t('admin.viewChat')}
        </button>
      </div>
    </article>
  ))

  let jobsByTradeRows = null
  if (reportData) {
    const entries = Object.entries(reportData.jobsByTrade)
    if (entries.length === 0) {
      jobsByTradeRows = (
        <tr>
          <td colSpan="2">{t('admin.noData')}</td>
        </tr>
      )
    } else {
      jobsByTradeRows = entries.map(([trade, count]) => (
        <tr key={trade}>
          <td>{tradeName(trade, lang)}</td>
          <td>{count}</td>
        </tr>
      ))
    }
  }

  const topCraftsmanRows = reportData
    ? reportData.topCraftsmen.map((c) => (
        <tr key={c.id}>
          <td>{c.name}</td>
          <td>{c.completedJobs}</td>
        </tr>
      ))
    : []

  const promoteCheckboxes = PERMISSION_DEFS.map((perm) => (
    <label key={perm.id} className="checkbox-row">
      <input
        type="checkbox"
        checked={grantedPerms.includes(perm.id)}
        onChange={() => flipGrantedPerm(perm.id)}
      />
      {t(perm.key)}
    </label>
  ))

  const showUserEditForm = activeTab === 'users' && editUser && !isLoading
  const showCraftsmanEditForm = activeTab === 'craftsmen' && editCraftsman && !isLoading
  const showBanForm = (activeTab === 'users' || activeTab === 'craftsmen') && banUser && !isLoading

  return (
    <section className="section">
      <div className="dashboard-head">
        <div>
          <h2>{t('admin.title')}</h2>
          <p className="muted">
            {user && user.name}
            {superAdmin ? ' — ' + t('admin.superAdmin') : ''}
          </p>
        </div>
      </div>

      <div className="tabs">{tabButtons}</div>

      {pageError && <p className="form-error">{pageError}</p>}
      {notice && <p className="form-success">{notice}</p>}
      {isLoading && <p className="muted">{t('common.loading')}</p>}

      {showUserEditForm && (
        <form className="card form" onSubmit={submitUserEditForm}>
          <h3>
            {t('admin.editUser')} — {editUser.name}
          </h3>
          <div className="form-row">
            <label>
              {t('common.name')}
              <input
                value={userDraft.name}
                onChange={(e) => setUserDraft({ ...userDraft, name: e.target.value })}
              />
            </label>
          </div>
          <div className="form-row">
            <label>
              {t('common.email')}
              <input
                value={userDraft.email}
                onChange={(e) => setUserDraft({ ...userDraft, email: e.target.value })}
              />
            </label>
          </div>
          <div className="form-row">
            <label>
              {t('common.phone')}
              <input
                value={userDraft.phone}
                onChange={(e) => setUserDraft({ ...userDraft, phone: e.target.value })}
              />
            </label>
          </div>
          {editUser.role === 'client' && (
            <div className="form-row">
              <label>
                {t('common.area')}
                <input
                  value={userDraft.area}
                  onChange={(e) => setUserDraft({ ...userDraft, area: e.target.value })}
                />
              </label>
            </div>
          )}
          <div className="form-actions">
            <button type="submit" className="btn-primary">
              {t('common.save')}
            </button>
            <button type="button" className="btn-secondary" onClick={() => setEditUser(null)}>
              {t('common.cancel')}
            </button>
          </div>
        </form>
      )}

      {showCraftsmanEditForm && (
        <form className="card form" onSubmit={submitCraftsmanEditForm}>
          <h3>
            {t('admin.editCraftsman')} — {editCraftsman.craftsman.name}
          </h3>
          <div className="form-row">
            <label>
              {t('common.name')}
              <input
                value={craftsmanDraft.name}
                onChange={(e) => setCraftsmanDraft({ ...craftsmanDraft, name: e.target.value })}
              />
            </label>
          </div>
          <div className="form-row">
            <label>
              {t('common.email')}
              <input
                value={craftsmanDraft.email}
                onChange={(e) => setCraftsmanDraft({ ...craftsmanDraft, email: e.target.value })}
              />
            </label>
          </div>
          <div className="form-row">
            <label>
              {t('common.phone')}
              <input
                value={craftsmanDraft.phone}
                onChange={(e) => setCraftsmanDraft({ ...craftsmanDraft, phone: e.target.value })}
              />
            </label>
          </div>
          <div className="form-row">
            <label>
              {t('common.area')}
              <input
                value={craftsmanDraft.area}
                onChange={(e) => setCraftsmanDraft({ ...craftsmanDraft, area: e.target.value })}
              />
            </label>
          </div>
          <div className="form-row">
            <label>
              {t('common.trade')}
              <select
                value={craftsmanDraft.trade}
                onChange={(e) => setCraftsmanDraft({ ...craftsmanDraft, trade: e.target.value })}
              >
                {TRADES.map((tr) => (
                  <option key={tr.id} value={tr.id}>
                    {tradeName(tr.id, lang)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="form-row">
            <label>
              {t('craftsmen.bio')}
              <textarea
                value={craftsmanDraft.bio}
                onChange={(e) => setCraftsmanDraft({ ...craftsmanDraft, bio: e.target.value })}
                rows={2}
              />
            </label>
          </div>
          <div className="form-row">
            <label>
              {t('auth.experienceLabel')}
              <input
                type="number"
                min="0"
                max="60"
                value={craftsmanDraft.experienceYears}
                onChange={(e) =>
                  setCraftsmanDraft({ ...craftsmanDraft, experienceYears: e.target.value })
                }
              />
            </label>
          </div>
          <div className="form-actions">
            <button type="submit" className="btn-primary">
              {t('common.save')}
            </button>
            <button type="button" className="btn-secondary" onClick={() => setEditCraftsman(null)}>
              {t('common.cancel')}
            </button>
          </div>
        </form>
      )}

      {showBanForm && (
        <form className="card form" onSubmit={submitBanForm}>
          <h3>
            {t('admin.banTitle')} — {banUser.name}
          </h3>
          <div className="form-row">
            <label>
              {t('admin.banReason')}
              <textarea
                value={banNote}
                onChange={(e) => setBanNote(e.target.value)}
                placeholder={t('admin.banReasonPlaceholder')}
                rows={2}
              />
            </label>
          </div>
          <div className="form-actions">
            <button type="submit" className="btn-danger">
              {t('admin.ban')}
            </button>
            <button type="button" className="btn-secondary" onClick={() => setBanUser(null)}>
              {t('common.cancel')}
            </button>
          </div>
        </form>
      )}

      {activeTab === 'verifications' && !isLoading && (
        <>
          {verificationList.length === 0 ? (
            <p className="empty">{t('admin.noData')}</p>
          ) : (
            verificationCards
          )}
        </>
      )}

      {activeTab === 'users' && !isLoading && (
        <div className="admin-table-wrap">
            {listedUsers.length === 0 ? (
              <p className="empty">{t('admin.noData')}</p>
            ) : (
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>{t('common.name')}</th>
                    <th>{t('common.phone')}</th>
                    <th>{t('common.email')}</th>
                    <th>{t('admin.role')}</th>
                    <th>{t('admin.emailVerified')}</th>
                    <th>{t('admin.actions')}</th>
                  </tr>
                </thead>
                <tbody>{userRows}</tbody>
              </table>
            )}
        </div>
      )}

      {activeTab === 'craftsmen' && !isLoading && (
        <div className="admin-table-wrap">
          {allCraftsmen.length === 0 ? (
            <p className="empty">{t('admin.noData')}</p>
          ) : (
            <table className="admin-table">
              <thead>
                <tr>
                  <th>{t('common.name')}</th>
                  <th>{t('common.trade')}</th>
                  <th>{t('common.area')}</th>
                  <th>{t('common.verified')}</th>
                  <th>{t('common.available')}</th>
                  <th>{t('admin.actions')}</th>
                </tr>
              </thead>
              <tbody>{craftsmanRows}</tbody>
            </table>
          )}
        </div>
      )}

      {activeTab === 'requests' && !isLoading && (
        <>
          <h3>{t('requests.title')}</h3>
          <div className="admin-table-wrap">
            {allRequests.length === 0 ? (
              <p className="empty">{t('admin.noData')}</p>
            ) : (
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>{t('admin.customer')}</th>
                    <th>{t('common.trade')}</th>
                    <th>{t('admin.craftsman')}</th>
                    <th>{t('admin.status')}</th>
                    <th>{t('admin.amount')}</th>
                    <th>{t('admin.paymentStatus')}</th>
                  </tr>
                </thead>
                <tbody>{requestRows}</tbody>
              </table>
            )}
          </div>

          <h3 style={{ marginTop: 24 }}>{t('admin.reviews')}</h3>
          {allReviews.length === 0 ? (
            <p className="empty">{t('admin.noData')}</p>
          ) : (
            reviewItems
          )}
        </>
      )}

      {activeTab === 'complaints' && !isLoading && (
        <>
          {complaintList.length === 0 ? (
            <p className="empty">{t('admin.noData')}</p>
          ) : (
            complaintCards
          )}
        </>
      )}

      {activeTab === 'support' && !isLoading && (
        <>
          {supportList.length === 0 ? (
            <p className="empty">{t('admin.noData')}</p>
          ) : (
            supportCards
          )}
        </>
      )}

      {activeTab === 'coupons' && !isLoading && (
        <>
          <form className="card form" onSubmit={createNewCoupon}>
            <h3>{t('admin.addCoupon')}</h3>
            <div className="form-row">
              <label>
                {t('admin.code')}
                <input
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                  dir="ltr"
                />
              </label>
              <label>
                {t('admin.percent')}
                <input
                  type="number"
                  min="1"
                  max="100"
                  value={percentInput}
                  onChange={(e) => setPercentInput(e.target.value)}
                />
              </label>
            </div>
            <div className="form-actions">
              <button type="submit" className="btn-primary">
                {t('admin.addCoupon')}
              </button>
            </div>
          </form>

          <div className="admin-table-wrap">
            {couponList.length === 0 ? (
              <p className="empty">{t('admin.noData')}</p>
            ) : (
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>{t('admin.code')}</th>
                    <th>{t('admin.percent')}</th>
                    <th>{t('admin.status')}</th>
                    <th>{t('admin.actions')}</th>
                  </tr>
                </thead>
                <tbody>{couponRows}</tbody>
              </table>
            )}
          </div>
        </>
      )}

      {activeTab === 'reports' && !isLoading && reportData && (
        <>
          <div className="stats-grid">
            <div className="stat">
              <strong>
                {reportData.totalRevenue} {t('common.currency')}
              </strong>
              <span>{t('admin.totalRevenue')}</span>
            </div>
            <div className="stat">
              <strong>
                {reportData.totalCommission} {t('common.currency')}
              </strong>
              <span>{t('admin.totalCommission')}</span>
            </div>
            <div className="stat">
              <strong>
                {reportData.totalPayout} {t('common.currency')}
              </strong>
              <span>{t('admin.totalPayout')}</span>
            </div>
            <div className="stat">
              <strong>{reportData.counts.users}</strong>
              <span>{t('admin.countUsers')}</span>
            </div>
            <div className="stat">
              <strong>{reportData.counts.craftsmen}</strong>
              <span>{t('admin.countCraftsmen')}</span>
            </div>
            <div className="stat">
              <strong>{reportData.counts.requests}</strong>
              <span>{t('admin.countRequests')}</span>
            </div>
            <div className="stat">
              <strong>{reportData.counts.done}</strong>
              <span>{t('admin.countDone')}</span>
            </div>
          </div>

          <h3>{t('admin.jobsByTrade')}</h3>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>{t('common.trade')}</th>
                  <th>{t('admin.jobsCount')}</th>
                </tr>
              </thead>
              <tbody>{jobsByTradeRows}</tbody>
            </table>
          </div>

          <h3 style={{ marginTop: 24 }}>{t('admin.topCraftsmen')}</h3>
          {reportData.topCraftsmen.length === 0 ? (
            <p className="empty">{t('admin.noData')}</p>
          ) : (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>{t('common.name')}</th>
                    <th>{t('common.completedJobs')}</th>
                  </tr>
                </thead>
                <tbody>{topCraftsmanRows}</tbody>
              </table>
            </div>
          )}
        </>
      )}

      {activeTab === 'chats' && !isLoading && (
        <>
          <p className="muted">{t('admin.chatReadOnly')}</p>
          {openChat ? (
            <>
              <div className="form-actions">
                <button className="btn-secondary" onClick={() => setOpenChat(null)}>
                  {t('admin.backToChats')}
                </button>
              </div>
              <div className="chat-box">
                <h4>
                  {openChat.request.customerName} —{' '}
                  {openChat.request.craftsmanName || t('requests.generalRequest')}
                </h4>
                <p className="muted">
                  {tradeName(openChat.request.trade, lang)} • {openChat.request.area} •{' '}
                  {t('status.' + openChat.request.status)}
                </p>
                <div className="chat-messages">
                  {openChat.messages.length === 0 ? (
                    <p className="muted">{t('chat.noMessages')}</p>
                  ) : (
                    openChat.messages.map((msg) => (
                      <div key={msg.id} className="chat-msg">
                        {msg.text}
                        <small>
                          {msg.senderName} • {formatDate(msg.createdAt, lang)}
                        </small>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </>
          ) : chatList.length === 0 ? (
            <p className="empty">{t('admin.noChats')}</p>
          ) : (
            chatCards
          )}
        </>
      )}

      {activeTab === 'admins' && superAdmin && !isLoading && (
        <>
          <form className="card form" onSubmit={searchForUser}>
            <h3>{t('admin.promoteTitle')}</h3>
            <p className="muted">{t('admin.promoteHint')}</p>
            <div className="form-row">
              <label>
                {t('admin.search')}
                <input
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder={t('admin.searchPlaceholder')}
                  dir="ltr"
                />
              </label>
            </div>
            <div className="form-actions">
              <button type="submit" className="btn-primary">
                {t('admin.search')}
              </button>
            </div>

            {foundUser === false && <p className="auth-error">{t('admin.userNotFound')}</p>}

            {foundUser && (
              <div className="request-card">
                <p>
                  <strong>{foundUser.name}</strong> — {labelForRole(foundUser)}
                </p>
                <p className="muted">
                  <span dir="ltr">{foundUser.phone}</span> •{' '}
                  <span dir="ltr">{foundUser.email}</span>
                </p>
                {foundUser.role === 'admin' || foundUser.role === 'super_admin' ? (
                  <p className="muted">{t('admin.alreadyAdmin')}</p>
                ) : (
                  <>
                    <div>
                      <strong>{t('admin.permissions')}</strong>
                      <div className="perm-list">{promoteCheckboxes}</div>
                    </div>
                    <div className="form-actions">
                      <button type="button" className="btn-primary" onClick={promoteFoundUser}>
                        {t('admin.promoteBtn')}
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </form>

          <h3>{t('admin.adminsList')}</h3>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>{t('common.name')}</th>
                  <th>{t('common.email')}</th>
                  <th>{t('admin.role')}</th>
                  <th>{t('admin.permissions')}</th>
                  <th>{t('admin.actions')}</th>
                </tr>
              </thead>
              <tbody>{adminRows}</tbody>
            </table>
          </div>
        </>
      )}

      {openDoc && (
        <div className="doc-viewer" onClick={() => setOpenDoc(null)}>
          <div className="doc-viewer-box" onClick={(e) => e.stopPropagation()}>
            <div className="doc-viewer-head">
              <strong>{openDoc.label}</strong>
              <button className="btn-secondary" onClick={() => setOpenDoc(null)}>
                {t('common.close')}
              </button>
            </div>
            <img className="doc-viewer-img" src={openDoc.src} alt={openDoc.label} />
          </div>
        </div>
      )}
    </section>
  )
}
