import { useState } from 'react'
import { AsyncNotice } from '../../components/ui/AsyncNotice'
import { Card } from '../../components/ui/Card'
import { SegmentedControl } from '../../components/ui/SegmentedControl'
import { useTruckRecords } from '../../data/hooks'
import { EditRefused, type TruckEditor, type TruckInput, type TruckRecord } from '../../data/source'
import { TraccarHttpError } from '../../data/traccar/http'
import { isValidImei, simulatorId, TRACKER_MODELS, trackerModel, type TruckSource } from '../../data/trackers'
import { strings, useStrings } from '../../i18n/lang'
import styles from './adminPanel.module.css'
import { TruckSetup } from './TruckSetup'

type Kind = 'test' | 'real'

interface Form extends TruckInput {
  id?: string
  /** True once the tracker ID was typed by hand, so the simulator ID stops following the name. */
  idTouched: boolean
}

const emptyForm = (): Form => ({ name: '', source: 'simulator', trackerId: '', model: '', phone: '', driver: '', idTouched: false })

const kindOf = (source: TruckSource): Kind => (source === 'tracker' ? 'real' : 'test')

/** The tracker ID the form will save: a simulator truck gets one made from its name unless it was typed. */
const trackerIdOf = (form: Form) => (form.source === 'simulator' && !form.idTouched ? simulatorId(form.name) : form.trackerId)

type Action = keyof ReturnType<typeof strings>['truck']['actions']

function problemOf(form: Form): string | null {
  const s = strings().truck
  if (form.name.trim() === '') return s.nameMissing
  const id = trackerIdOf(form).trim()
  if (form.source === 'tracker') {
    if (!form.model) return s.chooseModel
    if (!isValidImei(id)) return s.badImei
  } else if (id === '') {
    return form.source === 'phone' ? s.phoneIdMissing : s.idMissing
  }
  return null
}

function failureText(e: unknown, action: Action): string {
  const s = strings().truck
  const what = s.actions[action]
  if (e instanceof EditRefused) return e.message
  if (e instanceof TraccarHttpError && (e.status === 401 || e.status === 403)) return s.failRefused(what)
  if (e instanceof TraccarHttpError && e.status === 400) return s.failRejected(what)
  return s.failConnection(what)
}

/** A tracker model's name in the UI language (most are product names and stay as they are). */
function modelLabel(key: string, fallback: string): string {
  return strings().truck.modelLabels[key] ?? fallback
}

function details(t: TruckRecord): string {
  const s = strings().truck
  const model = trackerModel(t.model)
  const how =
    t.source === 'simulator'
      ? s.detailsSim(t.trackerId)
      : t.source === 'phone'
        ? s.detailsPhone(t.trackerId)
        : [model ? modelLabel(model.key, model.label).replace(/ \(.*\)$/, '') : s.gpsTracker, s.imei(t.trackerId), t.phone && s.sim(t.phone)]
            .filter(Boolean)
            .join(' · ')
  return [how, t.driver && s.driverOf(t.driver)].filter(Boolean).join(' · ')
}

export function TruckPanel({ editor }: { editor: TruckEditor }) {
  const trucks = useTruckRecords()
  const t = useStrings()
  const s = t.truck
  const [form, setForm] = useState<Form | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showProblem, setShowProblem] = useState(false)
  const [confirming, setConfirming] = useState<string | null>(null)
  /** The truck whose setup steps are open; set after adding one so the next step is right there. */
  const [setupOf, setSetupOf] = useState<string | null>(null)
  const [justAdded, setJustAdded] = useState<string | null>(null)

  const open = (next: Form | null) => {
    setError(null)
    setShowProblem(false)
    setConfirming(null)
    setForm(next)
  }

  async function run(action: Action, task: () => Promise<void>, after?: () => void) {
    setBusy(true)
    setError(null)
    try {
      await task()
      after?.()
    } catch (e) {
      setError(failureText(e, action))
    } finally {
      setBusy(false)
    }
  }

  function save() {
    if (!form) return
    if (problemOf(form)) {
      setShowProblem(true)
      return
    }
    const { id, idTouched: _touched, ...input } = form
    const trackerId = trackerIdOf(form).trim()
    void run('save', () => editor.save({ ...input, trackerId }, id), () => {
      open(null)
      if (id === undefined) setJustAdded(trackerId)
    })
  }

  const list = trucks.status === 'ready' ? trucks.data : []
  // After adding, open the new truck's setup steps (found by its tracker ID once the list has reloaded).
  const added = justAdded ? list.find((t) => t.trackerId === justAdded) : undefined
  if (added) {
    setJustAdded(null)
    setSetupOf(added.id)
  }
  const problem = form ? problemOf(form) : null

  return (
    <div className={styles.panel}>
      {!form && (
        <div className={styles.headerActions}>
          <button type="button" className={styles.primary} onClick={() => open(emptyForm())}>
            {s.add}
          </button>
        </div>
      )}

      {form && (
        <Card className={styles.form}>
          <h2 className={styles.formTitle}>{form.id ? s.editTitle : s.newTitle}</h2>
          <div className={styles.field}>
            <label htmlFor="truck-name">{s.name}</label>
            <input id="truck-name" value={form.name} placeholder="DT-03" onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>

          <div className={styles.field}>
            <span className={styles.fieldLabel}>{s.type}</span>
            <SegmentedControl<Kind>
              label={s.typeLabel}
              fill
              options={[
                { value: 'test', label: s.testTruck },
                { value: 'real', label: s.realTruck },
              ]}
              value={kindOf(form.source)}
              onChange={(k) => setForm({ ...form, source: k === 'real' ? 'tracker' : 'simulator', trackerId: '', idTouched: false })}
            />
          </div>

          {form.source !== 'tracker' && (
            <div className={styles.field}>
              <span className={styles.fieldLabel}>{s.drivenBy}</span>
              <SegmentedControl<TruckSource>
                label={s.drivenByLabel}
                fill
                options={[
                  { value: 'simulator', label: s.simulator },
                  { value: 'phone', label: s.phoneApp },
                ]}
                value={form.source}
                onChange={(source) => setForm({ ...form, source, trackerId: '', idTouched: false })}
              />
            </div>
          )}

          {form.source === 'tracker' && (
            <div className={styles.field}>
              <label htmlFor="truck-model">{s.model}</label>
              <select id="truck-model" value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })}>
                <option value="">{s.choose}</option>
                {TRACKER_MODELS.map((m) => (
                  <option key={m.key} value={m.key}>
                    {modelLabel(m.key, m.label)}
                  </option>
                ))}
              </select>
              <small>{s.otherMake}</small>
            </div>
          )}

          <div className={styles.field}>
            <label htmlFor="truck-tracker">{form.source === 'tracker' ? s.imeiLabel : form.source === 'phone' ? s.deviceId : s.trackerId}</label>
            <input
              id="truck-tracker"
              aria-describedby="truck-tracker-hint"
              value={trackerIdOf(form)}
              inputMode={form.source === 'tracker' ? 'numeric' : 'text'}
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              placeholder={form.source === 'tracker' ? s.phImei : form.source === 'phone' ? s.phApp : 'sim-dt-03'}
              onChange={(e) => setForm({ ...form, trackerId: e.target.value, idTouched: true })}
            />
            <small id="truck-tracker-hint">
              {form.source === 'tracker'
                ? s.hintImei
                : form.source === 'phone'
                  ? s.hintPhone
                  : s.hintSim}
            </small>
          </div>

          {form.source === 'tracker' && (
            <div className={styles.field}>
              <label htmlFor="truck-phone">{s.simNumber}</label>
              <input
                id="truck-phone"
                type="tel"
                value={form.phone}
                placeholder="+62 812 ..."
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
              <small>{s.simHint}</small>
            </div>
          )}

          <div className={styles.field}>
            <label htmlFor="truck-driver">{s.driver}</label>
            <input id="truck-driver" value={form.driver} onChange={(e) => setForm({ ...form, driver: e.target.value })} />
          </div>

          {showProblem && problem && (
            <p role="alert" className={styles.error}>
              {problem}
            </p>
          )}
          {error && (
            <p role="alert" className={styles.error}>
              {error}
            </p>
          )}
          <div className={styles.actions}>
            <button type="button" className={styles.primary} disabled={busy} onClick={save}>
              {busy ? t.common.saving : s.save}
            </button>
            <button type="button" className={styles.secondary} disabled={busy} onClick={() => open(null)}>
              {t.common.cancel}
            </button>
          </div>
        </Card>
      )}

      {!form && error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}

      {trucks.status !== 'ready' && <AsyncNotice state={trucks} loading={t.live.loadingTrucks} />}
      {trucks.status === 'ready' && list.length === 0 && <p className={styles.empty}>{s.empty}</p>}
      {list.length > 0 && (
        <ul className={styles.list} aria-label={s.all}>
          {list.map((truck) => (
            <li key={truck.id} className={styles.row}>
              <div className={styles.rowText}>
                <span className={styles.name}>
                  {truck.name}
                  {truck.source !== 'tracker' && <span className={styles.badge}>{t.common.test}</span>}
                  {!truck.enabled && <span className={styles.muted}>{s.disabled}</span>}
                </span>
                <span className={styles.where}>{details(truck)}</span>
              </div>
              {confirming !== truck.id && (
                <div className={styles.rowActions}>
                  <button
                    type="button"
                    className={styles.link}
                    aria-expanded={setupOf === truck.id}
                    onClick={() => setSetupOf(setupOf === truck.id ? null : truck.id)}
                  >
                    {s.setup}
                  </button>
                  <button
                    type="button"
                    className={styles.link}
                    disabled={busy}
                    onClick={() =>
                      open({ id: truck.id, name: truck.name, source: truck.source, trackerId: truck.trackerId, model: truck.model, phone: truck.phone, driver: truck.driver, idTouched: true })
                    }
                  >
                    {t.common.edit}
                  </button>
                  <button
                    type="button"
                    className={styles.link}
                    disabled={busy}
                    onClick={() => void run(truck.enabled ? 'disable' : 'enable', () => editor.setEnabled(truck.id, !truck.enabled))}
                  >
                    {truck.enabled ? s.disable : s.enable}
                  </button>
                  <button type="button" className={styles.link} disabled={busy} onClick={() => setConfirming(truck.id)}>
                    {t.common.delete}
                  </button>
                </div>
              )}
              {confirming === truck.id && (
                <div className={styles.confirm}>
                  <span>{s.confirmDelete(truck.name)}</span>
                  <div className={styles.rowActions}>
                    <button
                      type="button"
                      className={styles.danger}
                      disabled={busy}
                      onClick={() => void run('delete', () => editor.remove(truck.id), () => setConfirming(null))}
                    >
                      {busy ? t.common.deleting : s.deleteForGood}
                    </button>
                    <button type="button" className={styles.link} disabled={busy} onClick={() => setConfirming(null)}>
                      {t.common.keep}
                    </button>
                  </div>
                </div>
              )}
              {setupOf === truck.id && confirming !== truck.id && <TruckSetup truck={truck} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
