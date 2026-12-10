const API_PREFIX = '/api'

export const USER_KEY = 'sanayei_user'
export const TOKEN_KEY = 'sanayei_token'
export const SESSION_ENDED_KEY = 'sanayei_session_ended'
export const SESSION_END_REASON_KEY = 'sanayei_session_end_reason'

function readToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || null
  } catch {
    return null
  }
}

function saveToken(token) {
  if (!token) return
  try {
    localStorage.setItem(TOKEN_KEY, token)
  } catch {
  }
}

function clearToken() {
  try {
    localStorage.removeItem(TOKEN_KEY)
  } catch {
  }
}

function currentSessionUserId() {
  let raw = null
  try {
    raw = localStorage.getItem(USER_KEY)
  } catch {
    return null
  }
  if (!raw) return null
  let parsed = null
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (!parsed) return null
  return parsed.id
}

function handleSessionExpired(payload = {}) {
  let hadSession = false
  try {
    hadSession = Boolean(localStorage.getItem(USER_KEY))
    localStorage.removeItem(USER_KEY)
    localStorage.removeItem(TOKEN_KEY)
    if (hadSession) {
      if (payload.banned) {
        sessionStorage.setItem(SESSION_ENDED_KEY, 'banned')
        sessionStorage.setItem(SESSION_END_REASON_KEY, payload.banReason || '')
      } else {
        sessionStorage.setItem(SESSION_ENDED_KEY, 'deleted')
      }
    }
  } catch {
  }
  window.dispatchEvent(new CustomEvent('sanayei:session-ended'))
  if (window.location.hash !== '#/auth') window.location.hash = '/auth'
}

function failWith(status, payload, fallbackMessage) {
  const err = new Error(payload.error || fallbackMessage)
  err.status = status
  return err
}

async function requestJson(path, options = {}) {
  const headers = { 'Content-Type': 'application/json' }
  const token = readToken()
  if (token) headers.Authorization = 'Bearer ' + token
  const response = await fetch(API_PREFIX + path, { headers, credentials: 'include', ...options })
  const payload = await response.json().catch(() => ({}))
  if (payload && payload.token) saveToken(payload.token)
  if (response.status === 401 && !path.startsWith('/auth')) {
    handleSessionExpired(payload)
  }
  if (!response.ok) {
    throw failWith(response.status, payload, 'Could not reach the server')
  }
  return payload
}

async function requestForm(path, formData) {
  const headers = {}
  const token = readToken()
  if (token) headers.Authorization = 'Bearer ' + token
  const response = await fetch(API_PREFIX + path, {
    method: 'POST',
    headers,
    credentials: 'include',
    body: formData,
  })
  const payload = await response.json().catch(() => ({}))
  if (payload && payload.token) saveToken(payload.token)
  if (response.status === 401) handleSessionExpired(payload)
  if (!response.ok) {
    throw failWith(response.status, payload, 'Uploading the files failed')
  }
  return payload
}

function postJson(path, body) {
  const options = { method: 'POST' }
  if (body !== undefined) options.body = JSON.stringify(body)
  return requestJson(path, options)
}

function patchJson(path, body) {
  const options = { method: 'PATCH' }
  if (body !== undefined) options.body = JSON.stringify(body)
  return requestJson(path, options)
}

export function adminCall(path, options = {}) {
  return requestJson(path, options)
}

function withQuery(path, params) {
  const query = new URLSearchParams(params).toString()
  if (!query) return path
  return path + '?' + query
}

export function getCraftsmen() {
  return requestJson('/craftsmen')
}

export function getCraftsman(id) {
  return requestJson('/craftsmen/' + id)
}

export function createCraftsman(payload) {
  return postJson('/craftsmen', payload)
}

export function updateCraftsman(id, patch) {
  return patchJson('/craftsmen/' + id, patch)
}

export function submitVerification(formData) {
  return requestForm('/verification', formData)
}

export function getRequests(params = {}) {
  return requestJson(withQuery('/requests', params))
}

export function createRequest(payload) {
  return postJson('/requests', payload)
}

export function updateRequest(id, patch) {
  return patchJson('/requests/' + id, patch)
}

export function payRequest(id, payload) {
  return postJson('/requests/' + id + '/pay', payload)
}

export function rateClient(requestId, payload) {
  return postJson('/requests/' + requestId + '/client-rating', payload)
}

export function uploadRequestPhotos(requestId, files) {
  const formData = new FormData()
  for (const file of files) formData.append('photos', file)
  return requestForm('/requests/' + requestId + '/photos', formData)
}

export function uploadCompletionPhotos(requestId, files) {
  const formData = new FormData()
  for (const file of files) formData.append('photos', file)
  return requestForm('/requests/' + requestId + '/completion-photos', formData)
}

export function getReviews(params = {}) {
  return requestJson(withQuery('/reviews', params))
}

export function createReview(payload) {
  return postJson('/reviews', payload)
}

export function getMessages(requestId) {
  return requestJson('/requests/' + requestId + '/messages')
}

export function sendMessage(requestId, payload) {
  return postJson('/requests/' + requestId + '/messages', payload)
}

export function createComplaint(payload) {
  return postJson('/complaints', payload)
}

export function getNotifications(userId) {
  return requestJson('/notifications?userId=' + encodeURIComponent(userId))
}

export function markNotificationRead(id) {
  return requestJson('/notifications/' + id + '/read', { method: 'PATCH' })
}

export function markAllNotificationsRead(userId) {
  return postJson('/notifications/read-all', { userId })
}

export function validateCoupon(code) {
  return requestJson('/coupons/validate?code=' + encodeURIComponent(code))
}

export function addFavorite(userId, craftsmanId) {
  return postJson('/users/' + userId + '/favorites', { craftsmanId })
}

export function removeFavorite(userId, craftsmanId) {
  return requestJson('/users/' + userId + '/favorites/' + craftsmanId, { method: 'DELETE' })
}

export function getHomeProfiles() {
  return requestJson('/home-profiles')
}

export function broadcastRequestQuotes(id) {
  return postJson('/requests/' + id + '/broadcast', {})
}

export function getRequestQuotes(id) {
  return requestJson('/requests/' + id + '/quotes')
}

export function getRequestSuggestions(id) {
  return requestJson('/requests/' + id + '/suggestions')
}

export function autoAssignRequest(id) {
  return postJson('/requests/' + id + '/auto-assign', {})
}

export function startTracking(requestId, payload) {
  return postJson('/requests/' + requestId + '/tracking/start', payload)
}

export function arriveTracking(requestId) {
  return postJson('/requests/' + requestId + '/tracking/arrive', {})
}

export function submitQuote(requestId, payload) {
  return postJson('/requests/' + requestId + '/quotes', payload)
}

export function acceptQuote(requestId, quoteId) {
  return postJson('/requests/' + requestId + '/quotes/' + quoteId + '/accept', {})
}

export function rejectQuote(requestId, quoteId) {
  return postJson('/requests/' + requestId + '/quotes/' + quoteId + '/reject', {})
}

export function getOpenQuoteRequests() {
  return requestJson('/quotes/open')
}

export function createHomeProfile(payload) {
  return postJson('/home-profiles', payload)
}

export function updateHomeProfile(id, patch) {
  return patchJson('/home-profiles/' + id, patch)
}

export function deleteHomeProfile(id) {
  return requestJson('/home-profiles/' + id, { method: 'DELETE' })
}

export function runHomeReminders(id) {
  return postJson('/home-profiles/' + id + '/reminders', {})
}

export function markHomeItemServiced(profileId, itemId) {
  return postJson('/home-profiles/' + profileId + '/items/' + itemId + '/service-done', {})
}

export function sendSupport(payload) {
  return postJson('/support', payload)
}

export function uploadFile(file) {
  const formData = new FormData()
  formData.append('file', file)
  return requestForm('/upload', formData)
}

export async function logout() {
  clearToken()
  try {
    await requestJson('/auth/logout', { method: 'POST' })
  } catch {
  }
}

export function getMe() {
  return requestJson('/me')
}

export function register(payload) {
  return postJson('/auth/register', payload)
}

export function login(identifier, password) {
  return postJson('/auth/login', { identifier, password })
}

export function requestOtp(email, purpose) {
  return postJson('/auth/request-otp', { email, purpose })
}

export function verifyOtp(email, code, purpose) {
  return postJson('/auth/verify-otp', { email, code, purpose })
}

export function forgotPassword(email) {
  return postJson('/auth/forgot-password', { email })
}

export function resetPassword(email, resetToken, newPassword) {
  return postJson('/auth/reset-password', { email, resetToken, newPassword })
}

export function getAdminUsers() {
  return adminCall('/admin/users')
}

export function getAdminChats() {
  return adminCall('/admin/chats')
}

export function getAdminChat(requestId) {
  return adminCall('/admin/chats/' + requestId)
}

export function promoteUser(id, permissions) {
  return adminCall('/admin/users/' + id + '/promote', {
    method: 'POST',
    body: JSON.stringify({ permissions }),
  })
}

export function demoteUser(id) {
  return adminCall('/admin/users/' + id + '/demote', { method: 'POST' })
}

export function updateAdminPermissions(id, permissions) {
  return adminCall('/admin/admins/' + id, {
    method: 'PATCH',
    body: JSON.stringify({ permissions }),
  })
}

export function banUser(id, reason) {
  return adminCall('/admin/users/' + id + '/ban', {
    method: 'POST',
    body: JSON.stringify({ reason }),
  })
}

export function unbanUser(id) {
  return adminCall('/admin/users/' + id + '/unban', { method: 'POST' })
}

export function updateUser(id, data) {
  return adminCall('/admin/users/' + id, { method: 'PUT', body: JSON.stringify(data) })
}

export function updateCraftsmanAsAdmin(id, data) {
  return adminCall('/admin/craftsmen/' + id, { method: 'PUT', body: JSON.stringify(data) })
}

export function getAdminReports() {
  return adminCall('/admin/reports')
}

export function getVerifications() {
  return adminCall('/admin/verifications')
}

export function approveVerification(craftsmanId) {
  return adminCall('/admin/verifications/' + craftsmanId + '/approve', { method: 'POST' })
}

export function rejectVerification(craftsmanId) {
  return adminCall('/admin/verifications/' + craftsmanId + '/reject', { method: 'POST' })
}

export function requestReverification(craftsmanId) {
  return adminCall('/admin/craftsmen/' + craftsmanId + '/request-reverification', {
    method: 'POST',
  })
}

export function getAdminComplaints() {
  return adminCall('/admin/complaints')
}

export function resolveComplaint(id) {
  return adminCall('/admin/complaints/' + id, {
    method: 'PATCH',
    body: JSON.stringify({ status: 'resolved' }),
  })
}

export function getAdminCoupons() {
  return adminCall('/admin/coupons')
}

export function createCoupon(payload) {
  return adminCall('/admin/coupons', { method: 'POST', body: JSON.stringify(payload) })
}

export function getAdminSupport() {
  return adminCall('/admin/support')
}

export function updateSupportMessage(id, status) {
  return adminCall('/admin/support/' + id, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  })
}
