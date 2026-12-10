import { useLang } from '../LanguageContext.jsx'
import { CheckIcon, SearchIcon, UserIcon } from './icons.jsx'

const STEP_DEFS = [
  { Icon: UserIcon, titleKey: 'home.step1Title', descKey: 'home.step1Desc' },
  { Icon: SearchIcon, titleKey: 'home.step2Title', descKey: 'home.step2Desc' },
  { Icon: CheckIcon, titleKey: 'home.step3Title', descKey: 'home.step3Desc' },
]

export default function HowItWorks() {
  const { t } = useLang()

  const renderedSteps = STEP_DEFS.map((def, index) => {
    const IconCmp = def.Icon
    return (
      <div key={index} className="step">
        <span className="step-num">{index + 1}</span>
        <div className="step-icon">
          <IconCmp size={28} />
        </div>
        <h3>{t(def.titleKey)}</h3>
        <p>{t(def.descKey)}</p>
      </div>
    )
  })

  return (
    <section className="section">
      <h2>{t('home.howTitle')}</h2>
      <div className="steps">{renderedSteps}</div>
    </section>
  )
}
