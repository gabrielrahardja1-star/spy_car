import { formatDuration } from '../../data/format'
import type { Geofence, Position, Trip } from '../../data/types'
import { zoneEvents } from '../../data/zones'
import { strings } from '../../i18n/lang'

export interface TimelineEvent {
  kind: 'move' | 'stop' | 'end' | 'checkpoint'
  time: number
  text: string
}

/**
 * Left <start>, one "Stopped N min" per stop, then the end: "Arrived at Site zone", "Arrived Town depot", or
 * "Stopped away from site" when no geofence matched (only the Site zone is drawn; other stops are just somewhere).
 * A start with no geofence reads "Started away from site".
 * With the trip's `route`, checkpoint passes ("Passed CP1 West gate") and zones driven through on the way
 * ("Entered Pit N", "Left Pit N") are added between them.
 */
export function eventsOf(trip: Trip, geofences: Geofence[], route: Position[] = []): TimelineEvent[] {
  const s = strings().events
  const isSite = (name: string | null) => name !== null && geofences.find((g) => g.name === name)?.kind === 'site'
  const start =
    trip.startPlace === null
      ? s.startedAway
      : isSite(trip.startPlace)
        ? s.leftZone(trip.startPlace)
        : s.left(trip.startPlace)
  const events: TimelineEvent[] = [{ kind: 'move', time: trip.startTime, text: start }]
  for (const stop of [...trip.stops].sort((a, b) => a.startTime - b.startTime)) {
    events.push({ kind: 'stop', time: stop.startTime, text: s.stopped(formatDuration(stop.durationMs)) })
  }
  const end = trip.endTime ?? Infinity
  for (const z of zoneEvents(route, geofences)) {
    if (z.time <= trip.startTime || z.time >= end) continue
    if (z.kind === 'pass') events.push({ kind: 'checkpoint', time: z.time, text: s.passed(z.name) })
    // Leaving the start zone and arriving at the end zone are already the first and last rows.
    else if (z.kind === 'enter' && z.name !== trip.endPlace) events.push({ kind: 'move', time: z.time, text: s.entered(z.name) })
    else if (z.kind === 'exit' && z.name !== trip.startPlace) events.push({ kind: 'move', time: z.time, text: s.left(z.name) })
  }
  events.sort((a, b) => a.time - b.time)
  if (trip.endTime !== null) {
    const end =
      trip.endPlace === null
        ? s.stoppedAway
        : isSite(trip.endPlace)
          ? s.arrivedZone(trip.endPlace)
          : s.arrived(trip.endPlace)
    events.push({ kind: 'end', time: trip.endTime, text: end })
  }
  return events
}
