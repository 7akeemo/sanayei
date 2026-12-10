function BaseIcon({ size = 24, filled = false, children, className = '' }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  )
}

export function Logo({ size = 44 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <rect width="48" height="48" rx="12" fill="#1f4d3a" />
      <g stroke="#f5a623" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 30 L26 16" />
        <path d="M21 11 L29 13 L33 17 L31 25 L23 23 L19 19 Z" fill="#f5a623" stroke="none" />
      </g>
      <g stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M36 30 L24 42" />
        <path d="M30 24 a6 6 0 1 0 8 8 l-3 -3 a2.5 2.5 0 1 1 -2 -2 z" fill="none" />
      </g>
    </svg>
  )
}

const TRADE_ART = {
  carpentry: (
    <>
      <path d="M3 17 L21 7 L19 12 L16 11 L15 14 L11 13 L10 16 L6 15 L5 18 Z" />
      <path d="M5 18 L3 21" />
    </>
  ),
  plumbing: (
    <path d="M14.7 6.3 a4 4 0 0 0 -5.4 5.4 L3 18 l3 3 6.3 -6.3 a4 4 0 0 0 5.4 -5.4 l-2.6 2.6 -2.1 -2.1 z" />
  ),
  electricity: <path d="M13 2 L4 14 h6 l-1 8 9 -12 h-6 z" />,
  painting: (
    <>
      <rect x="3" y="3" width="13" height="6" rx="1" />
      <path d="M16 6 h3 v5 h-4" />
      <path d="M15 11 v7 a2 2 0 0 0 2 2 h1 a2 2 0 0 0 2 -2 v-5" />
    </>
  ),
  ac: (
    <>
      <path d="M12 2 v20 M4 6 l16 12 M20 6 L4 18" />
      <path d="M12 2 l-2 3 M12 2 l2 3 M12 22 l-2 -3 M12 22 l2 -3" />
    </>
  ),
  blacksmith: (
    <>
      <path d="M14 4 l6 6" />
      <path d="M13 5 l7 7 -3 3 -7 -7 z" />
      <path d="M11 9 L4 16 l2 2 7 -7" />
    </>
  ),
  aluminum: (
    <>
      <rect x="4" y="3" width="16" height="18" rx="1" />
      <path d="M12 3 v18 M4 12 h16" />
    </>
  ),
  appliances: (
    <>
      <path d="M9 2 v6 M15 2 v6" />
      <path d="M7 8 h10 v4 a5 5 0 0 1 -10 0 z" />
      <path d="M12 17 v5" />
    </>
  ),
}

export function TradeIcon({ trade, size = 32 }) {
  const art = TRADE_ART[trade] || TRADE_ART.plumbing
  return <BaseIcon size={size}>{art}</BaseIcon>
}

export function BellIcon({ size = 24, className = '' }) {
  return (
    <BaseIcon size={size} className={className}>
      <path d="M18 8 a6 6 0 1 0 -12 0 c0 7 -3 9 -3 9 h18 s-3 -2 -3 -9" />
      <path d="M13.7 21 a2 2 0 0 1 -3.4 0" />
    </BaseIcon>
  )
}

export function SunIcon({ size = 24, className = '' }) {
  return (
    <BaseIcon size={size} className={className}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2 v2 M12 20 v2 M4.9 4.9 l1.4 1.4 M17.7 17.7 l1.4 1.4 M2 12 h2 M20 12 h2 M4.9 19.1 l1.4 -1.4 M17.7 6.3 l1.4 -1.4" />
    </BaseIcon>
  )
}

export function MoonIcon({ size = 24, className = '' }) {
  return (
    <BaseIcon size={size} className={className}>
      <path d="M21 12.8 A9 9 0 1 1 11.2 3 a7 7 0 0 0 9.8 9.8 z" />
    </BaseIcon>
  )
}

export function StarIcon({ size = 24, filled = false, className = '' }) {
  return (
    <BaseIcon size={size} filled={filled} className={className}>
      <path d="M12 2 l3.1 6.3 6.9 1 -5 4.9 1.2 6.8 L12 17.8 5.8 21 l1.2 -6.8 -5 -4.9 6.9 -1 z" />
    </BaseIcon>
  )
}

export function CheckIcon({ size = 24, className = '' }) {
  return (
    <BaseIcon size={size} className={className}>
      <path d="M20 6 L9 17 l-5 -5" />
    </BaseIcon>
  )
}

export function SearchIcon({ size = 24, className = '' }) {
  return (
    <BaseIcon size={size} className={className}>
      <circle cx="11" cy="11" r="7" />
      <path d="M21 21 l-4.3 -4.3" />
    </BaseIcon>
  )
}

export function ChatIcon({ size = 24, className = '' }) {
  return (
    <BaseIcon size={size} className={className}>
      <path d="M21 15 a2 2 0 0 1 -2 2 H7 l-4 4 V5 a2 2 0 0 1 2 -2 h14 a2 2 0 0 1 2 2 z" />
    </BaseIcon>
  )
}

export function HeartIcon({ size = 24, filled = false, className = '' }) {
  return (
    <BaseIcon size={size} filled={filled} className={className}>
      <path d="M20.8 4.6 a5.5 5.5 0 0 0 -7.8 0 L12 5.6 l-1 -1 a5.5 5.5 0 0 0 -7.8 7.8 l1 1 L12 21.2 l7.8 -7.8 1 -1 a5.5 5.5 0 0 0 0 -7.8 z" />
    </BaseIcon>
  )
}

export function ReceiptIcon({ size = 24, className = '' }) {
  return (
    <BaseIcon size={size} className={className}>
      <path d="M4 2 v20 l2 -1 2 1 2 -1 2 1 2 -1 2 1 2 -1 2 1 V2 l-2 1 -2 -1 -2 1 -2 -1 -2 1 -2 -1 -2 1 z" />
      <path d="M8 7 h8 M8 11 h8 M8 15 h5" />
    </BaseIcon>
  )
}

export function CameraIcon({ size = 24, className = '' }) {
  return (
    <BaseIcon size={size} className={className}>
      <path d="M23 19 a2 2 0 0 1 -2 2 H3 a2 2 0 0 1 -2 -2 V8 a2 2 0 0 1 2 -2 h4 l2 -3 h6 l2 3 h4 a2 2 0 0 1 2 2 z" />
      <circle cx="12" cy="13" r="4" />
    </BaseIcon>
  )
}

export function UserIcon({ size = 24, className = '' }) {
  return (
    <BaseIcon size={size} className={className}>
      <path d="M20 21 v-2 a4 4 0 0 0 -4 -4 H8 a4 4 0 0 0 -4 4 v2" />
      <circle cx="12" cy="7" r="4" />
    </BaseIcon>
  )
}
