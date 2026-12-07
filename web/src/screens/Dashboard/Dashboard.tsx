import { useId, useState } from 'react'
import { AsyncNotice, EmptyNotice } from '../../components/ui/AsyncNotice'
import { blockedBy } from '../../components/ui/blockedBy'
import { Card } from '../../components/ui/Card'
import { SegmentedControl } from '../../components/ui/SegmentedControl'
import { config } from '../../config'
import { buildHourStrip, describeStrip, distancePerDay, openSignalGap, summarizeTrips } from '../../data/derive'
import {
  addDays,
  dayBounds,
  formatClock,
  formatDayLabel,
  formatDistance,
  formatDuration,
  formatHm,
  formatKmValue,
  formatShortDay,
  fromDateInput,
  toDateInput,
} from '../../data/format'
import { useCars, useLiveCars, useNow, useSignalGaps, useTrips, type Async } from '../../data/hooks'
import type { Car, LiveCar, SignalGap, Summary, Trip } from '../../data/types'
import { strings, useStrings } from '../../i18n/lang'
import { stopsCount, totalStopMs, tripTimeRange, tripTitle } from '../shared/tripText'
import { chartAxis } from './chartAxis'
import styles from './Dashboard.module.css'

type Range = 'day' | '7d' | '30d'

const RANGE_DAYS: Record<Range, number> = { day: 1, '7d': 7, '30d': 30 }
const SERIES_COLORS = ['var(--blue)', 'var(--blue-light)']
const CHART_DAYS = 7
const PLOT_PX = 180 // height of .plot in the CSS module
const ZERO_BAR_PX = 2
const TABLE_ROWS = 10
const AXIS_STEP_H = 3

const segClass = {
  moving: styles.segMoving,
  parked: styles.segParked,
  nosignal: styles.segNosignal,
} as const

const byCar = (trips: Trip[], carId: string) => trips.filter((t) => t.carId === carId)
const hourLabel = (h: number) => `${String(h).padStart(2, '0')}:00`

/** What the filters picked: the range ends on `day` (start of a local day); `isToday` when that day is today. */
interface Period {
  range: Range
  day: number
  isToday: boolean
}

/** The same load with only the items `keep` lets through. */
function filterAsync<T>(a: Async<T[]>, keep: (x: T) => boolean): Async<T[]> {
  return a.status === 'ready' ? { status: 'ready', data: a.data.filter(keep) } : a
}

/** " today", ", 7 days" when the range ends today; " on Mon 5 Oct 2026", ", 7 days to Mon 5 Oct 2026" when it ends earlier. */
function rangeSuffix({ range, day, isToday }: Period): string {
  const s = strings().dashboard
  if (isToday) return s.suffix[range === 'day' ? 'today' : range]
  const label = formatDayLabel(day)
  return range === 'day' ? s.suffixOn(label) : s.suffixTo(RANGE_DAYS[range], label)
}

/** Two loads as one: the first failure, else loading, else both results. Lets a section wait on only what it needs. */
function join<A, B>(a: Async<A>, b: Async<B>): Async<[A, B]> {
  const blocked = blockedBy(a, b)
  if (blocked) return blocked
  return a.status === 'ready' && b.status === 'ready' ? { status: 'ready', data: [a.data, b.data] } : { status: 'loading' }
}

interface Totals {
  distanceM: number
  drivingMs: number
  tripCount: number
  inProgress: number
  perCar: Summary[]
}

function totalsOf(cars: Car[], trips: Trip[]): Totals {
  // summarizeTrips is the single source of truth shared with Route history.
  const perCar = cars.map((c) => summarizeTrips(c.id, byCar(trips, c.id)))
  return {
    distanceM: perCar.reduce((s, x) => s + x.distanceM, 0),
    drivingMs: perCar.reduce((s, x) => s + x.drivingMs, 0),
    tripCount: perCar.reduce((s, x) => s + x.tripCount, 0),
    inProgress: perCar.reduce((s, x) => s + x.inProgressCount, 0),
    perCar,
  }
}

function longestGapText(cars: Car[], gaps: SignalGap[], range: Range): string {
  const s = strings().dashboard
  if (gaps.length === 0) return s.none
  const g = gaps.reduce((a, b) => (b.durationMs > a.durationMs ? b : a))
  const name = cars.find((c) => c.id === g.carId)?.name ?? s.aCar
  const when = range === 'day' ? formatClock(g.startTime) : `${formatShortDay(g.startTime)} ${formatClock(g.startTime)}`
  return s.gapAt(name, formatDuration(g.durationMs), when)
}

/** One stat card. It shows its own loading or error note, so a failure in one load leaves the other cards alone. */
function Stat<T>(props: { label: string; hero?: boolean; state: Async<T>; show: (data: T) => { value: string; detail: string } }) {
  const { label, hero, state, show } = props
  const text = state.status === 'ready' ? show(state.data) : null
  return (
    <Card className={`${styles.stat} ${hero ? styles.statHero : ''}`}>
      <div className={styles.statLabel}>{label}</div>
      {text ? (
        <>
          <div className={styles.statValue}>{text.value}</div>
          <div className={styles.statDetail}>{text.detail}</div>
        </>
      ) : (
        <AsyncNotice state={state as Async<never>} />
      )}
    </Card>
  )
}

function StatCards({ period, cars, trips, gaps }: { period: Period; cars: Async<Car[]>; trips: Async<Trip[]>; gaps: Async<SignalGap[]> }) {
  const s = useStrings().dashboard
  const suffix = rangeSuffix(period)
  const tripState = join(cars, trips)
  const perCar = (t: Totals, carList: Car[], f: (s: Summary) => string) => carList.map((c, i) => `${c.name} ${f(t.perCar[i])}`).join(' · ')
  return (
    <>
      <Stat
        label={s.distance(suffix)}
        hero
        state={tripState}
        show={([c, tr]) => {
          const t = totalsOf(c, tr)
          return { value: formatDistance(t.distanceM), detail: perCar(t, c, (s) => formatKmValue(s.distanceM)) }
        }}
      />
      <Stat
        label={s.drivingTime(suffix)}
        state={tripState}
        show={([c, tr]) => {
          const t = totalsOf(c, tr)
          return { value: formatDuration(t.drivingMs), detail: perCar(t, c, (s) => formatHm(s.drivingMs)) }
        }}
      />
      <Stat
        label={s.trips(suffix)}
        state={tripState}
        show={([c, tr]) => {
          const t = totalsOf(c, tr)
          return { value: String(t.tripCount), detail: t.inProgress > 0 ? s.inProgressN(t.inProgress) : s.noneInProgress }
        }}
      />
      <Stat
        label={s.signalGaps(suffix)}
        state={join(cars, gaps)}
        show={([c, g]) => ({ value: String(g.length), detail: longestGapText(c, g, period.range) })}
      />
    </>
  )
}

function Bar({ meters, pxPerKm, color, title }: { meters: number; pxPerKm: number; color: string; title: string }) {
  const zero = !(meters > 0)
  const height = zero ? ZERO_BAR_PX : Math.max(ZERO_BAR_PX, Math.round((meters / 1000) * pxPerKm * 100) / 100)
  return <div title={title} className={`${styles.bar} ${zero ? styles.barZero : ''}`} style={{ height, background: color }} />
}

function DistanceChart(props: { cars: Async<Car[]>; trips: Async<Trip[]>; colors: Map<string, string>; period: Period }) {
  const { cars, trips, colors, period } = props
  const state = join(cars, trips)
  const s = useStrings().dashboard
  return (
    <Card as="section" ariaLabel={s.distancePerDay} className={styles.chartCard}>
      <div className={styles.cardHead}>
        <h2 className={styles.cardTitle}>{s.distancePerDayKm}</h2>
        {cars.status === 'ready' && (
          <div className={styles.legend}>
            {cars.data.map((c) => (
              <div key={c.id} className={styles.legendItem}>
                <span className={styles.swatch} style={{ background: colors.get(c.id) }} aria-hidden="true" />
                {c.name}
              </div>
            ))}
          </div>
        )}
      </div>
      {state.status === 'ready' ? (
        <ChartPlot cars={state.data[0]} trips={state.data[1]} colors={colors} period={period} />
      ) : (
        <AsyncNotice state={state as Async<never>} loading={s.loadingChart} />
      )}
    </Card>
  )
}

function ChartPlot({ cars, trips, colors, period }: { cars: Car[]; trips: Trip[]; colors: Map<string, string>; period: Period }) {
  const dayStarts = Array.from({ length: CHART_DAYS }, (_, i) => addDays(period.day, i - (CHART_DAYS - 1)))
  // Only a chart that ends today has a "today, so far" bar; one ending on an earlier day is all whole days.
  const todayStart = period.isToday ? period.day : null
  const series = cars.map((c) => distancePerDay(byCar(trips, c.id), dayStarts))
  const axis = chartAxis(Math.max(0, ...series.flat()) / 1000)
  const pxPerKm = PLOT_PX / axis.max
  const s = useStrings().dashboard
  const dayName = (d: number) => (d === todayStart ? s.todaySoFarDay(formatDayLabel(d)) : formatDayLabel(d))

  return (
    <>
      {/* The drawing is for the eyes; the table below carries the same numbers for screen readers. */}
      <div className={styles.chart} aria-hidden="true">
        <div className={styles.yAxis}>
          {axis.ticks.map((t) => (
            <span key={t}>{t}</span>
          ))}
        </div>
        <div className={styles.plotWrap}>
          <div className={styles.plot}>
            <div className={styles.bars}>
              {dayStarts.map((d, di) => {
                const suffix = d === todayStart ? s.soFar : ''
                return (
                  <div key={d} className={styles.barGroup}>
                    {cars.map((c, ci) => (
                      <Bar
                        key={c.id}
                        meters={series[ci][di]}
                        pxPerKm={pxPerKm}
                        color={colors.get(c.id) ?? SERIES_COLORS[0]}
                        title={`${c.name}, ${formatDistance(series[ci][di])}${suffix}`}
                      />
                    ))}
                  </div>
                )
              })}
            </div>
          </div>
          <div className={styles.xAxis}>
            {dayStarts.map((d) => (
              <span key={d} className={d === todayStart ? styles.xToday : undefined}>
                {d === todayStart ? s.todayAxis : formatShortDay(d)}
              </span>
            ))}
          </div>
        </div>
      </div>
      <div className={styles.srOnly}>
        <table>
          <caption>{period.isToday ? s.caption(CHART_DAYS) : s.captionTo(CHART_DAYS, formatDayLabel(period.day))}</caption>
          <thead>
            <tr>
              <th scope="col">{s.day}</th>
              {cars.map((c) => (
                <th key={c.id} scope="col">
                  {c.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {dayStarts.map((d, di) => (
              <tr key={d}>
                <th scope="row">{dayName(d)}</th>
                {cars.map((c, ci) => (
                  <td key={c.id}>{formatDistance(series[ci][di])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

function liveStatusText(live: LiveCar | undefined): { text: string; color: string } | null {
  if (!live) return null
  const s = strings()
  if (live.status === 'moving') return { text: s.dashboard.movingNow, color: 'var(--blue)' }
  if (live.status === 'parked') {
    const text = live.parkedForMs === null ? s.common.status.parked : s.dashboard.parkedFor(formatDuration(live.parkedForMs))
    return { text, color: 'var(--orange)' }
  }
  return { text: s.common.status.nosignal, color: 'var(--muted)' }
}

function HourStrips(props: {
  cars: Async<Car[]>
  trips: Async<Trip[]>
  gaps: Async<SignalGap[]>
  live: Async<LiveCar[]>
  period: Period
  now: number
}) {
  const { cars, trips, gaps, live, period } = props
  const dayStart = period.day
  const dayEnd = dayBounds(dayStart).end
  // An earlier day is over: draw it to its end, without live status or a "no signal since" tail.
  const now = period.isToday ? props.now : dayEnd
  const dayLabel = formatDayLabel(dayStart)
  const state = join(join(cars, trips), gaps)
  const s = useStrings()
  const axis: string[] = []
  for (let h = config.workdayStartHour; h <= config.workdayEndHour; h += AXIS_STEP_H) axis.push(hourLabel(h))

  return (
    <Card as="section" ariaLabel={period.isToday ? s.dashboard.timeline : s.dashboard.timelineDay(dayLabel)} className={styles.chartCard}>
      <div className={styles.cardHead}>
        <h2 className={styles.cardTitle}>{period.isToday ? s.dashboard.hourByHour : s.dashboard.hourByHourDay(dayLabel)}</h2>
        <div className={styles.legend}>
          <div className={styles.legendItem}>
            <span className={styles.swatch} style={{ background: 'var(--blue)' }} aria-hidden="true" />
            {s.common.status.moving}
          </div>
          <div className={styles.legendItem}>
            <span className={styles.swatch} style={{ background: 'var(--orange-light)' }} aria-hidden="true" />
            {s.common.status.parked}
          </div>
          <div className={styles.legendItem}>
            <span className={`${styles.swatch} ${styles.swatchDashed}`} aria-hidden="true" />
            {s.common.status.nosignal}
          </div>
        </div>
      </div>

      {state.status !== 'ready' && <AsyncNotice state={state as Async<never>} loading={s.dashboard.loadingTimeline} />}
      {state.status === 'ready' &&
        state.data[0][0].map((c) => {
          const liveCar = period.isToday && live.status === 'ready' ? live.data.find((l) => l.car.id === c.id) : undefined
          // A car with no signal right now has an open "no fix since" tail that is not in the gap list.
          const open = liveCar ? openSignalGap(c.id, liveCar.position, now) : null
          const segments = buildHourStrip({
            dayStart,
            now,
            trips: byCar(state.data[0][1], c.id).filter((t) => t.startTime < dayEnd && (t.endTime ?? now) > dayStart),
            gaps: [...state.data[1].filter((g) => g.carId === c.id), ...(open ? [open] : [])],
          })
          const status = liveStatusText(liveCar)
          return (
            <div key={c.id} className={styles.stripBlock}>
              <div className={styles.stripHead}>
                <span className={styles.stripName}>{c.name}</span>
                {status && <span style={{ color: status.color, fontWeight: 700 }}>{status.text}</span>}
              </div>
              <div className={styles.strip} role="img" aria-label={
                  period.isToday
                    ? s.dashboard.stripLabel(c.name, describeStrip(segments, now))
                    : s.dashboard.stripLabelDay(c.name, dayLabel, describeStrip(segments, now))
                }>
                {segments.map((seg, i) => (
                  <div key={i} title={seg.title} className={segClass[seg.kind]} style={{ width: `${seg.widthPct}%` }} />
                ))}
              </div>
            </div>
          )
        })}

      <div className={styles.hours} aria-hidden="true">
        {axis.map((h) => (
          <span key={h}>{h}</span>
        ))}
      </div>
    </Card>
  )
}

function notesOf(t: Trip, gaps: SignalGap[], now: number): string[] {
  const notes: string[] = []
  const s = strings().dashboard
  if (t.endTime === null) notes.push(s.noteInProgress)
  const end = t.endTime ?? now
  const inside = gaps.filter((g) => g.carId === t.carId && g.startTime < end && g.endTime > t.startTime)
  if (inside.length > 0) notes.push(s.noteNoSignal(formatDuration(inside.reduce((sum, g) => sum + g.durationMs, 0))))
  if (t.stops.length > 0) notes.push(s.noteStopped(formatDuration(totalStopMs(t))))
  return notes
}

function TripsTable(props: { range: Range; cars: Async<Car[]>; trips: Async<Trip[]>; gaps: Async<SignalGap[]>; now: number }) {
  const { range, cars, trips, gaps, now } = props
  const titleId = useId()
  const s = useStrings().dashboard
  const state = join(join(cars, trips), gaps)
  const ready = state.status === 'ready' ? state.data : null
  const all = ready ? [...ready[0][1]].sort((a, b) => b.startTime - a.startTime) : []
  const rows = all.slice(0, TABLE_ROWS)

  return (
    <Card as="section" ariaLabel={s.recentTrips} className={styles.tableCard}>
      <h2 id={titleId} className={styles.cardTitle}>
        {s.recentTrips}
      </h2>
      {state.status !== 'ready' && <AsyncNotice state={state as Async<never>} loading={s.loadingTrips} />}
      {ready && rows.length === 0 && <EmptyNotice>{s.noTripsRange}</EmptyNotice>}
      {ready && rows.length > 0 && (
        <>
          {/* Focusable so the sideways scroll works from the keyboard. */}
          <div className={styles.scroll} role="region" aria-label={s.tripsTable} tabIndex={0}>
            <table className={styles.table} aria-labelledby={titleId}>
              <thead>
                <tr>
                  <th scope="col">{s.cols.truck}</th>
                  <th scope="col">{s.cols.route}</th>
                  <th scope="col">{s.cols.time}</th>
                  <th scope="col" className={styles.num}>
                    {s.cols.distance}
                  </th>
                  <th scope="col" className={styles.num}>
                    {s.cols.driving}
                  </th>
                  <th scope="col" className={styles.num}>
                    {s.cols.stops}
                  </th>
                  <th scope="col">{s.cols.notes}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className={styles.carCell}>{ready[0][0].find((c) => c.id === r.carId)?.name ?? r.carId}</td>
                    <td>{tripTitle(r)}</td>
                    <td className={styles.monoCell}>{tripTimeRange(r, range !== 'day')}</td>
                    <td className={`${styles.monoCell} ${styles.num}`}>{formatDistance(r.distanceM)}</td>
                    <td className={`${styles.monoCell} ${styles.num}`}>{formatDuration(r.drivingMs)}</td>
                    <td className={`${styles.monoCell} ${styles.num}`}>{stopsCount(r)}</td>
                    <td className={r.endTime === null ? styles.noteLive : styles.notePlain}>{notesOf(r, ready[1], now).join(' · ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {all.length > rows.length && (
            <div className={styles.tableNote}>{s.showingLatest(rows.length, all.length)}</div>
          )}
        </>
      )}
    </Card>
  )
}

function Filters(props: {
  cars: Async<Car[]>
  carId: string | null
  onCar: (id: string | null) => void
  period: Period
  today: number
  onDay: (day: number) => void
  onRange: (range: Range) => void
}) {
  const { cars, carId, onCar, period, today, onDay, onRange } = props
  const s = useStrings().dashboard
  const truckId = useId()
  const dateId = useId()
  return (
    <div role="group" aria-label={s.filters} className={styles.filters}>
      <div className={styles.field}>
        <label htmlFor={truckId}>{s.truck}</label>
        <select id={truckId} value={carId ?? ''} onChange={(e) => onCar(e.target.value || null)}>
          <option value="">{s.allTrucks}</option>
          {cars.status === 'ready' &&
            cars.data.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
        </select>
      </div>
      <div className={styles.field}>
        <label htmlFor={dateId}>{s.date}</label>
        <input
          id={dateId}
          type="date"
          value={toDateInput(period.day)}
          max={toDateInput(today)}
          onChange={(e) => {
            // Emptying the field (the browser's clear button) means today; a later day than today is not data yet.
            const day = fromDateInput(e.target.value)
            onDay(day === null || day > today ? today : day)
          }}
        />
      </div>
      <SegmentedControl
        label={s.range}
        value={period.range}
        onChange={onRange}
        options={[
          { value: 'day', label: period.isToday ? s.today : s.oneDay },
          { value: '7d', label: s.days7 },
          { value: '30d', label: s.days30 },
        ]}
      />
    </div>
  )
}

export function Dashboard() {
  const [range, setRange] = useState<Range>('day')
  const [pickedDay, setPickedDay] = useState<number | null>(null) // null = today, and stays today past midnight
  const [pickedCar, setPickedCar] = useState<string | null>(null) // null = all trucks
  const s = useStrings().dashboard
  const now = useNow()
  const today = dayBounds(now)
  const day = pickedDay !== null && pickedDay < today.start ? pickedDay : today.start
  const period: Period = { range, day, isToday: day === today.start }
  const dayEnd = dayBounds(day).end
  const rangeFrom = addDays(day, 1 - RANGE_DAYS[range])
  const weekFrom = addDays(day, 1 - CHART_DAYS)

  const allCars = useCars()
  const live = useLiveCars()
  const rangeTripsAll = useTrips(null, rangeFrom, dayEnd)
  const rangeGapsAll = useSignalGaps(null, rangeFrom, dayEnd)
  const weekTripsAll = useTrips(null, weekFrom, dayEnd)
  const dayGapsAll = useSignalGaps(null, day, dayEnd)

  // The truck filter works on loaded data, so switching trucks is instant. A truck that was removed falls back to all.
  const carId = allCars.status === 'ready' && allCars.data.some((c) => c.id === pickedCar) ? pickedCar : null
  const shown = <T extends { carId: string }>(a: Async<T[]>) => (carId ? filterAsync(a, (x) => x.carId === carId) : a)
  const cars = carId ? filterAsync(allCars, (c) => c.id === carId) : allCars
  const rangeTrips = shown(rangeTripsAll)
  const rangeGaps = shown(rangeGapsAll)
  const weekTrips = shown(weekTripsAll)
  const dayGaps = shown(dayGapsAll)
  // Colours follow the truck, not its place in the filtered list, so a truck keeps its colour when filtered.
  const colors = new Map((allCars.status === 'ready' ? allCars.data : []).map((c, i) => [c.id, SERIES_COLORS[i % SERIES_COLORS.length]]))

  return (
    <main className={styles.main}>
      <div className={styles.top}>
        <div>
          <h1>{s.title}</h1>
          <div className={styles.date}>{s.asOf(formatDayLabel(now), formatClock(now))}</div>
        </div>
        <Filters
          cars={allCars}
          carId={carId}
          onCar={setPickedCar}
          period={period}
          today={today.start}
          onDay={(d) => setPickedDay(d >= today.start ? null : d)}
          onRange={setRange}
        />
      </div>

      <section aria-label={s.totals} className={styles.stats}>
        <StatCards period={period} cars={cars} trips={rangeTrips} gaps={rangeGaps} />
      </section>

      <div className={styles.row}>
        <DistanceChart cars={cars} trips={weekTrips} colors={colors} period={period} />
        <HourStrips cars={cars} trips={weekTrips} gaps={dayGaps} live={live} period={period} now={now} />
      </div>

      <TripsTable range={range} cars={cars} trips={rangeTrips} gaps={rangeGaps} now={now} />
    </main>
  )
}
