import { useEffect, useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { useDataSource } from '../data/DataProvider'
import { useCanEditLocations, useCanEditTrucks, useCars, useLastMessageAt, useNow } from '../data/hooks'
import type { ConnectionState } from '../data/source'
import { LanguageToggle } from '../components/ui/LanguageToggle'
import { useStrings } from '../i18n/lang'
import { useSession } from './session'
import styles from './AppShell.module.css'

/** Stroke icons for the rail, 24px grid. */
const ICONS = {
  live: ['M9 18l-6 3V6l6-3 6 3 6-3v15l-6 3-6-3z', 'M9 3v15', 'M15 6v15'],
  history: ['M3 12a9 9 0 1 0 2.6-6.4L3 8', 'M3 3v5h5', 'M12 7v5l3 2'],
  dashboard: ['M3 21h18', 'M6 17v-6', 'M11 17V5', 'M16 17v-9', 'M21 17v-3'],
  manage: ['M4 21v-7', 'M4 10V3', 'M12 21v-9', 'M12 8V3', 'M20 21v-5', 'M20 12V3', 'M1 14h6', 'M9 8h6', 'M17 16h6'],
  logout: ['M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4', 'M16 17l5-5-5-5', 'M21 12H9'],
}

function Icon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  )
}

/** Each tab's words (`name` for screen readers, `short` under the icon) come from the strings by `icon`. */
const tabs = [
  { to: '/', icon: 'live', end: true },
  { to: '/history', icon: 'history', end: false },
  { to: '/dashboard', icon: 'dashboard', end: false },
] as const
/** Only for admins who may change trucks or locations. */
const MANAGE_TAB = { to: '/manage', icon: 'manage', end: false } as const

/** Live link state from sources that have one (Traccar). Sources without one count as connected. */
function useConnection(): ConnectionState {
  const source = useDataSource()
  const [state, setState] = useState<ConnectionState>('connected')
  useEffect(() => source.onConnectionChange?.(setState), [source])
  return state
}

/**
 * "Live · updated N s ago", counting up from the last live message. Before the first message: waiting for data.
 * When the live link drops the chip says so (Phase 8 polishes this); the age keeps counting.
 */
function LiveChip() {
  const lastMessageAt = useLastMessageAt()
  const connection = useConnection()
  const now = useNow()
  const s = useStrings().shell
  const age = lastMessageAt === null ? s.waiting : s.updated(Math.max(0, Math.floor((now - lastMessageAt) / 1000)))
  // The first connect is "waiting for data"; only a link that was up and dropped, or a long outage, is worth a warning.
  const warning = connection === 'offline' ? s.offline : connection === 'reconnecting' && lastMessageAt !== null ? s.reconnecting : null
  return (
    <div className={styles.chip}>
      <span className={styles.chipLabel}>
        <span className={styles.chipDot} aria-hidden="true" />
        {s.live}
      </span>
      <span className={styles.chipAge}>{warning ? `${age} · ${warning}` : age}</span>
    </div>
  )
}

function LogoutButton() {
  const session = useSession()
  const s = useStrings()
  if (!session) return null
  return (
    <button type="button" className={styles.logout} onClick={session.logout}>
      <Icon name="logout" />
      <span>{s.shell.logout}</span>
    </button>
  )
}

function Subtitle() {
  const cars = useCars()
  const s = useStrings().shell
  return <div className={styles.appSub}>{cars.status === 'ready' ? s.subtitleTrucks(cars.data.length) : s.subtitle}</div>
}

export function AppShell() {
  const canEditTrucks = useCanEditTrucks()
  const canEditLocations = useCanEditLocations()
  const canManage = canEditTrucks || canEditLocations
  const s = useStrings().shell
  return (
    <div className={styles.page}>
      <aside className={styles.rail}>
        <div className={styles.brand}>
          <div className={styles.logo} title={s.appName}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#E6F0FF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" />
              <circle cx="12" cy="10" r="2.5" />
            </svg>
          </div>
          <div className={styles.brandText}>
            <div className={styles.appName}>{s.appName}</div>
            <Subtitle />
          </div>
        </div>
        <nav aria-label={s.views} className={styles.tabs}>
          {[...tabs, ...(canManage ? [MANAGE_TAB] : [])].map((t) => (
            <NavLink key={t.to} to={t.to} end={t.end} className={styles.tab} aria-label={s.tabs[t.icon].name}>
              <Icon name={t.icon} />
              <span className={styles.tabLabel}>{s.tabs[t.icon].short}</span>
            </NavLink>
          ))}
        </nav>
        <div className={styles.railFoot}>
          <LiveChip />
          <LanguageToggle />
          <LogoutButton />
        </div>
      </aside>
      <div className={styles.main}>
        <Outlet />
      </div>
    </div>
  )
}
