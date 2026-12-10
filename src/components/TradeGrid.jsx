import { Link } from 'react-router-dom'
import { useLang } from '../LanguageContext.jsx'
import { TRADES, tradeDesc, tradeName } from '../data/trades.js'
import { TradeIcon } from './icons.jsx'

function tradeCard(item, lang) {
  const destination = '/craftsmen?trade=' + item.id
  return (
    <Link key={item.id} to={destination} className="trade-card">
      <span className="trade-icon">
        <TradeIcon trade={item.id} size={36} />
      </span>
      <strong>{tradeName(item.id, lang)}</strong>
      <small>{tradeDesc(item.id, lang)}</small>
    </Link>
  )
}

export default function TradeGrid() {
  const { lang, t } = useLang()
  const cards = []
  for (const item of TRADES) {
    cards.push(tradeCard(item, lang))
  }

  return (
    <section className="section">
      <h2>{t('home.tradesTitle')}</h2>
      <div className="trades-grid">{cards}</div>
    </section>
  )
}
