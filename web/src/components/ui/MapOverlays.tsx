import { useStrings } from '../../i18n/lang'
import { IconButton, PillButton } from './Buttons'
import { SegmentedControl } from './SegmentedControl'
import styles from './ui.module.css'

export function Legend() {
  const s = useStrings()
  return (
    <div className={`${styles.floating} ${styles.legend}`}>
      <div className={styles.legendTitle}>{s.map.legend}</div>
      <div className={styles.legendRow} style={{ color: 'var(--blue)' }}>
        <span className={styles.swatchRing} aria-hidden="true" />
        <span style={{ color: 'var(--ink)' }}>{s.common.status.moving}</span>
      </div>
      <div className={styles.legendRow} style={{ color: 'var(--orange)' }}>
        <span className={styles.swatchRing} aria-hidden="true" />
        <span style={{ color: 'var(--ink)' }}>{s.common.status.parked}</span>
      </div>
      <div className={styles.legendRow} style={{ color: 'var(--muted)' }}>
        <span className={`${styles.swatchRing} ${styles.swatchDashedRing}`} aria-hidden="true" />
        <span style={{ color: 'var(--ink)' }}>{s.common.status.nosignal}</span>
      </div>
      <div className={styles.legendRow}>
        <span className={styles.swatchTrail} aria-hidden="true" />
        {s.map.trail}
      </div>
      <div className={styles.legendRow}>
        <span className={styles.swatchZone} aria-hidden="true" />
        {s.map.siteZone}
      </div>
    </div>
  )
}

export type MapMode = '2d' | '3d'

/** `inline` drops the corner placement, for a screen that lays the controls out itself (above the playback bar). */
export function ModeToggle({ mode, onChange, inline }: { mode: MapMode; onChange: (m: MapMode) => void; inline?: boolean }) {
  const s = useStrings()
  return (
    <div className={inline ? undefined : styles.floating} style={inline ? undefined : { left: 16, bottom: 16 }}>
      <SegmentedControl
        label={s.map.view}
        value={mode}
        onChange={onChange}
        options={[
          { value: '2d', label: '2D' },
          { value: '3d', label: '3D' },
        ]}
      />
    </div>
  )
}

interface ViewControlsProps {
  /** Text of the fit button. */
  fitLabel?: string
  inline?: boolean
  onFit?: () => void
  onZoomIn?: () => void
  onZoomOut?: () => void
}

export function ViewControls({ fitLabel, inline, onFit, onZoomIn, onZoomOut }: ViewControlsProps) {
  const s = useStrings()
  const corner = inline ? {} : { right: 16, bottom: 16 }
  return (
    <div className={inline ? undefined : styles.floating} style={{ ...corner, display: 'flex', alignItems: 'center', gap: 8 }}>
      <PillButton onClick={onFit}>{fitLabel ?? s.map.fitAll}</PillButton>
      <div className={styles.zoomGroup}>
        <IconButton round aria-label={s.map.zoomOut} onClick={onZoomOut}>
          −
        </IconButton>
        <IconButton round aria-label={s.map.zoomIn} onClick={onZoomIn}>
          +
        </IconButton>
      </div>
    </div>
  )
}
