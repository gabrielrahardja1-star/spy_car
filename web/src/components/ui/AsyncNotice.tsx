import type { Async } from '../../data/hooks'
import type { ReactNode } from 'react'
import { useStrings } from '../../i18n/lang'
import styles from './ui.module.css'

/** Simple accessible text block for loading, error and empty states (full polish is Phase 8). */
export function AsyncNotice({ state, loading }: { state: Async<never>; loading?: string }) {
  const s = useStrings()
  if (state.status === 'error') {
    return (
      <div role="alert" className={`${styles.notice} ${styles.noticeError}`}>
        {s.common.unreachable}
      </div>
    )
  }
  return (
    <div role="status" className={styles.notice}>
      {loading ?? s.common.loading}
    </div>
  )
}

export function EmptyNotice({ children }: { children: ReactNode }) {
  return <div className={styles.notice}>{children}</div>
}
