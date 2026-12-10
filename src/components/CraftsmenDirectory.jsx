import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import CraftsmanCard from './CraftsmanCard.jsx'
import { TRADES, tradeName } from '../data/trades.js'
import { useLang } from '../LanguageContext.jsx'

function matchesFilters(c, filters, lang) {
  if (filters.trade && c.trade !== filters.trade) return false
  if (filters.area && c.area !== filters.area) return false
  if (filters.onlyFavorites && !filters.favorites.includes(c.id)) return false
  if (filters.query) {
    const needle = filters.query.trim()
    const haystack = c.name + ' ' + (c.bio || '') + ' ' + tradeName(c.trade, lang)
    if (!haystack.includes(needle)) return false
  }
  return true
}

function sortCraftsmen(list, sortBy, myArea) {
  if (sortBy === 'rating') {
    list.sort((a, b) => {
      const ra = a.rating ? a.rating.average || 0 : 0
      const rb = b.rating ? b.rating.average || 0 : 0
      return rb - ra
    })
  } else if (sortBy === 'nearest' && myArea) {
    list.sort((a, b) => {
      let aRank = 1
      let bRank = 1
      if (a.area === myArea) aRank = 0
      if (b.area === myArea) bRank = 0
      if (aRank !== bRank) return aRank - bRank
      const ra = a.rating ? a.rating.average || 0 : 0
      const rb = b.rating ? b.rating.average || 0 : 0
      return rb - ra
    })
  }
  return list
}

export default function CraftsmenDirectory({ craftsmen, user, favorites = [], onToggleFavorite, onBook }) {
  const { lang, t } = useLang()
  const [searchParams] = useSearchParams()
  const [searchText, setSearchText] = useState('')
  const [selectedTrade, setSelectedTrade] = useState(searchParams.get('trade') || '')
  const [selectedArea, setSelectedArea] = useState('')
  const [sortBy, setSortBy] = useState('rating')
  const [onlyFavorites, setOnlyFavorites] = useState(false)

  const areaOptions = useMemo(() => {
    const seen = new Set()
    for (const c of craftsmen) {
      if (c.area) seen.add(c.area)
    }
    return Array.from(seen)
  }, [craftsmen])

  const visibleCraftsmen = useMemo(() => {
    let myArea = selectedArea
    if (!myArea && user && user.area) myArea = user.area
    const filters = {
      trade: selectedTrade,
      area: selectedArea,
      query: searchText,
      onlyFavorites,
      favorites,
    }
    const matched = []
    for (const c of craftsmen) {
      if (matchesFilters(c, filters, lang)) matched.push(c)
    }
    return sortCraftsmen(matched, sortBy, myArea)
  }, [craftsmen, selectedTrade, selectedArea, searchText, sortBy, onlyFavorites, favorites, user, lang])

  const tradeOptions = TRADES.map((tr) => (
    <option key={tr.id} value={tr.id}>
      {tradeName(tr.id, lang)}
    </option>
  ))

  const areaSelectOptions = areaOptions.map((a) => (
    <option key={a} value={a}>
      {a}
    </option>
  ))

  const cards = visibleCraftsmen.map((c) => (
    <CraftsmanCard
      key={c.id}
      craftsman={c}
      user={user}
      isFavorite={favorites.includes(c.id)}
      onToggleFavorite={onToggleFavorite}
      onBook={onBook}
    />
  ))

  const showFavoritesToggle = user && user.role === 'client'

  return (
    <section className="section" id="directory">
      <h2>{t('craftsmen.title')}</h2>

      <div className="filters">
        <input
          type="text"
          placeholder={t('craftsmen.searchPlaceholder')}
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
        />
        <select value={selectedTrade} onChange={(e) => setSelectedTrade(e.target.value)} aria-label={t('common.trade')}>
          <option value="">{t('craftsmen.allTrades')}</option>
          {tradeOptions}
        </select>
        <select value={selectedArea} onChange={(e) => setSelectedArea(e.target.value)} aria-label={t('common.area')}>
          <option value="">{t('craftsmen.allAreas')}</option>
          {areaSelectOptions}
        </select>
        <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} aria-label={t('craftsmen.sortBy')}>
          <option value="rating">{t('craftsmen.sortRating')}</option>
          <option value="nearest">{t('craftsmen.sortNearest')}</option>
        </select>
      </div>

      {showFavoritesToggle && (
        <label className="checkbox-row" style={{ marginBottom: 12 }}>
          <input
            type="checkbox"
            checked={onlyFavorites}
            onChange={(e) => setOnlyFavorites(e.target.checked)}
          />
          {t('craftsmen.favoritesOnly')}
        </label>
      )}

      {visibleCraftsmen.length === 0 ? (
        <p className="empty">{t('craftsmen.noCraftsmen')}</p>
      ) : (
        <div className="cards-grid">{cards}</div>
      )}
    </section>
  )
}
