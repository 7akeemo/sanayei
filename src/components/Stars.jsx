export default function Stars({ value = 0, onChange }) {
  const clickable = typeof onChange === 'function'
  const rounded = Math.round(value)
  const items = []

  for (let n = 1; n <= 5; n++) {
    let filled = false
    if (clickable) {
      filled = n <= value
    } else {
      filled = n <= rounded
    }
    const cls = filled ? 'star filled' : 'star'
    if (clickable) {
      items.push(
        <button
          key={n}
          type="button"
          className={cls}
          onClick={() => onChange(n)}
          aria-label={String(n)}
        >
          ★
        </button>,
      )
    } else {
      items.push(
        <span key={n} className={cls}>
          ★
        </span>,
      )
    }
  }

  return <div className="stars">{items}</div>
}
