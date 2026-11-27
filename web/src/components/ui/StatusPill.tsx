import type { CarStatus } from '../../data/types'
import { useStrings } from '../../i18n/lang'
import styles from './ui.module.css'

const config: Record<CarStatus, { pill: string; dot: string; shape: string }> = {
  moving: { pill: styles.pillMoving, dot: styles.dotRound, shape: 'round' },
  parked: { pill: styles.pillParked, dot: styles.dotSquare, shape: 'square' },
  nosignal: { pill: styles.pillNosignal, dot: styles.dotDashed, shape: 'dashed' },
}

/** Status is never colour alone: shape marker (round / square / dashed ring) plus the word. */
export function StatusPill({ status }: { status: CarStatus }) {
  const c = config[status]
  const word = useStrings().common.status[status]
  return (
    <span className={`${styles.pill} ${c.pill}`}>
      <span className={`${styles.dot} ${c.dot}`} data-shape={c.shape} aria-hidden="true" />
      {word}
    </span>
  )
}
