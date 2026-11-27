import { config } from '../../config'
import type { TruckRecord } from '../../data/source'
import { OSMAND_PORT, trackerModel } from '../../data/trackers'
import { useStrings } from '../../i18n/lang'
import styles from './adminPanel.module.css'

/** The server address to show; a plain-word placeholder (no angle brackets, which a shell would read as redirection). */
const server = () => config.trackerServer || 'SERVER-IP'

/** How to make a truck start reporting: the simulator command, the phone app's settings or the tracker's settings. */
export function TruckSetup({ truck }: { truck: TruckRecord }) {
  const host = server()
  const s = useStrings().setup
  const unset = config.trackerServer === '' && <p className={styles.note}>{s.replaceServer}</p>

  if (truck.source === 'simulator') {
    return (
      <div className={styles.setup}>
        <p>
          {s.simRun[0]}
          <code>web</code>
          {s.simRun[1]}
        </p>
        <pre className={styles.code}>
          {`npm run simulate-car -- --host ${host} --id ${truck.trackerId} --profile dump-truck --lat -3.176917 --lon 115.273364 --to-lat -3.172511 --to-lon 115.281808`}
        </pre>
        <p className={styles.note}>{s.simNote}</p>
        {unset}
      </div>
    )
  }

  if (truck.source === 'phone') {
    return (
      <div className={styles.setup}>
        <p>{s.phoneIntro}</p>
        <dl className={styles.settings}>
          <dt>{s.serverUrl}</dt>
          <dd>
            <code>{`http://${host}:${OSMAND_PORT}`}</code>
          </dd>
          <dt>{s.deviceIdentifier}</dt>
          <dd>
            <code>{truck.trackerId}</code>
          </dd>
          <dt>{s.frequency}</dt>
          <dd>10 s</dd>
        </dl>
        <p className={styles.note}>{s.phoneNote}</p>
        {unset}
      </div>
    )
  }

  const model = trackerModel(truck.model)
  if (!model) {
    return (
      <div className={styles.setup}>
        <p>{s.unknownModel}</p>
      </div>
    )
  }
  const bind = s.bindNote(model.port)
  return (
    <div className={styles.setup}>
      <p>{s.trackerIntro}</p>
      <dl className={styles.settings}>
        <dt>{s.server}</dt>
        <dd>
          <code>{host}</code>
        </dd>
        <dt>{s.port}</dt>
        <dd>
          <code>{model.port}</code> {s.protocol(model.protocol)}
        </dd>
        <dt>{s.deviceIdTracker}</dt>
        <dd>
          <code>{truck.trackerId}</code> {s.imeiNote}
        </dd>
      </dl>
      <p className={styles.note}>{s.smsNote(truck.phone)}</p>
      <p className={styles.note}>
        {bind[0]}
        <code>{model.bindVar}=0.0.0.0</code>
        {bind[1]}
        <code>deploy/.env</code>
        {bind[2]}
        <code>docker compose up -d</code>
        {bind[3]}
        <code>deploy/</code>
        {bind[4]}
      </p>
      {unset}
    </div>
  )
}
