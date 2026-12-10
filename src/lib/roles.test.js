import { describe, test, expect } from 'vitest'
import { roleOf, homePathFor, guardRoute, navLinksFor } from './roles.js'

const guest = null
const client = { id: 'u1', role: 'client', craftsmanId: null }
const craftsman = { id: 'u2', role: 'craftsman', craftsmanId: 'craft-1' }
const admin = { id: 'u3', role: 'admin' }
const superAdmin = { id: 'u4', role: 'super_admin' }
const paths = (u) => navLinksFor(u).map((l) => l.to)

describe('الأدوار والتوجيه', () => {
  test('roleOf بيفرّق بين الأدوار', () => {
    expect(roleOf(guest)).toBe('guest')
    expect(roleOf(client)).toBe('client')
    expect(roleOf(craftsman)).toBe('craftsman')
    expect(roleOf(admin)).toBe('admin')
    expect(roleOf(superAdmin)).toBe('admin')
  })

  test('الصفحة الرئيسية لكل دور', () => {
    expect(homePathFor(client)).toBe('/')
    expect(homePathFor(guest)).toBe('/')
    expect(homePathFor(craftsman)).toBe('/dashboard')
    expect(homePathFor(admin)).toBe('/admin')
  })

  test('قايمة الحرفي مفيهاش طلباتي ولا الحرفيين ولا الحجز', () => {
    expect(paths(craftsman)).toEqual(['/dashboard', '/faq'])
  })

  test('قايمة العميل فيها طلباتي وملف البيت ومفيهاش لوحة العامل', () => {
    const p = paths(client)
    expect(p).toContain('/my-requests')
    expect(p).toContain('/home-profile')
    expect(p).toContain('/craftsmen')
    expect(p).not.toContain('/dashboard')
  })
})

describe('حراسة المسارات', () => {
  test('الحرفي اللي يفتح طلباتي أو الحجز أو ملف البيت بيتحوّل للوحة العامل', () => {
    for (const path of ['/my-requests', '/book', '/book/craft-9', '/home-profile', '/craftsmen', '/craftsmen/craft-9', '/']) {
      const v = guardRoute(craftsman, path)
      expect(v.allow, path).toBe(false)
      expect(v.redirect, path).toBe('/dashboard')
    }
  })

  test('العميل اللي يفتح لوحة العامل أو الأدمن بيتحوّل بعيد', () => {
    expect(guardRoute(client, '/dashboard')).toEqual({ allow: false, redirect: '/' })
    expect(guardRoute(client, '/admin')).toEqual({ allow: false, redirect: '/' })
  })

  test('العميل يدخل صفحاته', () => {
    for (const path of ['/', '/craftsmen', '/craftsmen/x', '/book', '/book/x', '/my-requests', '/home-profile', '/faq']) {
      expect(guardRoute(client, path).allow, path).toBe(true)
    }
  })

  test('الحرفي يدخل لوحته والأسئلة الشائعة بس', () => {
    expect(guardRoute(craftsman, '/dashboard').allow).toBe(true)
    expect(guardRoute(craftsman, '/faq').allow).toBe(true)
    expect(guardRoute(craftsman, '/admin')).toEqual({ allow: false, redirect: '/dashboard' })
  })

  test('الزائر بيتحوّل لصفحة الدخول مع الرسالة المناسبة', () => {
    expect(guardRoute(guest, '/dashboard')).toEqual({ allow: false, redirect: '/auth', notice: 'dash.loginRequired' })
    expect(guardRoute(guest, '/my-requests')).toEqual({ allow: false, redirect: '/auth', notice: 'requests.loginRequired' })
    expect(guardRoute(guest, '/book').notice).toBe('booking.needLogin')
    expect(guardRoute(guest, '/').allow).toBe(true)
  })

  test('الأدمن يتصفح الموقع كله ما عدا لوحة الحرفي', () => {
    for (const path of ['/', '/craftsmen', '/craftsmen/x', '/book', '/book/x', '/my-requests', '/home-profile', '/faq', '/admin']) {
      expect(guardRoute(admin, path).allow, path).toBe(true)
    }
    expect(guardRoute(admin, '/dashboard')).toEqual({ allow: false, redirect: '/admin' })
    expect(paths(admin)).toContain('/')
    expect(paths(admin)).toContain('/admin')
  })
})
