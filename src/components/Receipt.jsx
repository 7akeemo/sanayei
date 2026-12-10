import { tradeName } from '../data/trades.js'
import { formatDate } from '../lib/helpers.js'
import { useLang } from '../LanguageContext.jsx'

function paymentMethodKey(method) {
  if (method === 'vodafone') return 'requests.payVodafone'
  if (method === 'card') return 'requests.payCard'
  return 'requests.payCash'
}

export default function Receipt({ request, craftsman }) {
  const { lang, t } = useLang()

  const methodLabelKey = paymentMethodKey(request.paymentMethod)

  const basePrice = request.price || 0
  const discountAmount = request.discount || 0
  const finalTotal = basePrice - discountAmount
  let platformCut = request.commission
  if (platformCut === null || platformCut === undefined) {
    platformCut = Math.round(finalTotal * 0.1)
  }
  let craftsmanPayout = request.payout
  if (craftsmanPayout === null || craftsmanPayout === undefined) {
    craftsmanPayout = finalTotal - platformCut
  }

  const craftsmanLabel = craftsman ? craftsman.name : '—'
  const receiptDate = request.completedAt || request.createdAt

  return (
    <div>
      <div className="receipt-print">
        <h3>{t('receipt.title')}</h3>
        <div className="price-lines">
          <div className="price-line">
            <span>{t('receipt.craftsman')}</span>
            <strong>{craftsmanLabel}</strong>
          </div>
          <div className="price-line">
            <span>{t('receipt.trade')}</span>
            <strong>{tradeName(request.trade, lang)}</strong>
          </div>
          <div className="price-line">
            <span>{t('receipt.date')}</span>
            <strong>{formatDate(receiptDate, lang)}</strong>
          </div>
          <div className="price-line">
            <span>{t('receipt.paymentMethod')}</span>
            <strong>{t(methodLabelKey)}</strong>
          </div>
          <div className="price-line">
            <span>{t('receipt.amount')}</span>
            <strong>
              {basePrice} {t('common.currency')}
            </strong>
          </div>
          {discountAmount > 0 && (
            <div className="price-line">
              <span>{t('receipt.discount')}</span>
              <strong>
                -{discountAmount} {t('common.currency')}
              </strong>
            </div>
          )}
          <div className="price-line total">
            <span>{t('requests.total')}</span>
            <strong>
              {finalTotal} {t('common.currency')}
            </strong>
          </div>
          <div className="price-line">
            <span>{t('receipt.commission')}</span>
            <span>
              {platformCut} {t('common.currency')}
            </span>
          </div>
          <div className="price-line">
            <span>{t('receipt.payout')}</span>
            <span>
              {craftsmanPayout} {t('common.currency')}
            </span>
          </div>
        </div>
        <p className="receipt-thanks">{t('receipt.thanks')}</p>
      </div>
      <div className="form-actions no-print" style={{ marginTop: 12 }}>
        <button className="btn-secondary" onClick={() => window.print()}>
          {t('receipt.print')}
        </button>
      </div>
    </div>
  )
}
