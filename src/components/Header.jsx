import { Link, NavLink } from 'react-router-dom'
import NotificationsBell from './NotificationsBell.jsx'
import { Logo, MoonIcon, SunIcon } from './icons.jsx'
import { useLang } from '../LanguageContext.jsx'
import { homePathFor, navLinksFor, roleOf } from '../lib/roles.js'

function navLinkClassName({ isActive }) {
  if (isActive) return 'nav-link active'
  return 'nav-link'
}

export default function Header({ user, hasCraftsman, onLogout, theme, onToggleTheme }) {
  const { lang, setLang, t } = useLang()

  const role = roleOf(user)
  const homePath = homePathFor(user)
  const showNav = !user || !user.banned

  const switchLanguage = () => {
    if (lang === 'ar') {
      setLang('en')
    } else {
      setLang('ar')
    }
  }

  let langLabel = t('nav.switchToAr')
  if (lang === 'ar') langLabel = t('nav.switchToEn')

  const links = navLinksFor(user).map((l) => ({ ...l, label: t(l.labelKey) }))

  const navItems = []
  for (const link of links) {
    const props = { to: link.to, className: navLinkClassName }
    if (link.exact) props.end = true
    navItems.push(
      <NavLink key={link.to} {...props}>
        {link.label}
      </NavLink>,
    )
  }

  let themeIcon = <MoonIcon size={20} />
  if (theme === 'dark') themeIcon = <SunIcon size={20} />

  return (
    <header className="header">
      <div className="header-inner">
        <Link to={user ? homePath : '/'} className="logo">
          <Logo size={44} />
          <div>
            <h1>{lang === 'ar' ? 'صَنايعي' : 'Sanayei'}</h1>
            <p>{t('nav.tagline')}</p>
          </div>
        </Link>

        {showNav && <nav className="nav">{navItems}</nav>}

        <div className="header-actions">
          <button className="lang-btn" onClick={switchLanguage} aria-label="Language">
            {langLabel}
          </button>
          <button className="icon-btn" onClick={onToggleTheme} aria-label={t('nav.toggleTheme')}>
            {themeIcon}
          </button>

          {user && !user.banned && <NotificationsBell user={user} />}

          {user ? (
            <span className="user-chip">
              <span className="user-name">{user.name}</span>
              {role === 'craftsman' && <span className="role-badge">{t('role.craftsman')}</span>}
              <button className="btn-secondary" onClick={onLogout}>
                {t('nav.logout')}
              </button>
            </span>
          ) : (
            <Link to="/auth" className="btn-primary" style={{ textDecoration: 'none' }}>
              {t('nav.login')}
            </Link>
          )}
        </div>
      </div>
    </header>
  )
}
