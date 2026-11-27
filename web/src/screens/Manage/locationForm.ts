// The add/edit location form: what has been typed, and the circle it describes.
import { parseCoordinates } from '../../data/coords'
import type { Circle, Geofence } from '../../data/types'
import { strings } from '../../i18n/lang'

export type LocationKind = Geofence['kind']

/** How each kind of location is sized by default. Its name and explanation are in the strings (location.kinds). */
export const KINDS: Record<LocationKind, { radiusM: number }> = {
  place: { radiusM: 50 },
  site: { radiusM: 150 },
  checkpoint: { radiusM: 30 },
}
export const KIND_ORDER: LocationKind[] = ['place', 'site', 'checkpoint']

export const MIN_RADIUS_M = 5
export const MAX_RADIUS_M = 500

/** The location being added (no id) or edited, as typed so far. */
export interface LocationForm {
  id?: string
  name: string
  kind: LocationKind
  location: string
  radius: string
  /** True once the size was typed, so changing the type no longer resets it to that type's default. */
  radiusTouched: boolean
}

export const newForm = (kind: LocationKind = 'place'): LocationForm => ({
  name: '',
  kind,
  location: '',
  radius: String(KINDS[kind].radiusM),
  radiusTouched: false,
})

/** The circle the form describes, or null while the location or radius is not usable yet. */
export function formCircle(form: LocationForm): Circle | null {
  const point = parseCoordinates(form.location)
  const radiusM = Number(form.radius)
  if (!point || !Number.isFinite(radiusM) || radiusM < MIN_RADIUS_M || radiusM > MAX_RADIUS_M) return null
  return { ...point, radiusM }
}

export function problemOf(form: LocationForm): string | null {
  const s = strings().location
  if (form.name.trim() === '') return s.nameMissing
  if (!parseCoordinates(form.location)) return s.locationMissing
  const r = Number(form.radius)
  if (!Number.isFinite(r) || r < MIN_RADIUS_M || r > MAX_RADIUS_M) return s.sizeRange(MIN_RADIUS_M, MAX_RADIUS_M)
  return null
}

/** Other locations whose circles overlap this one: a truck inside both would be "at" either, so trips read wrong. */
export function overlapsWith(circle: Circle, id: string | undefined, others: Geofence[]): string[] {
  return others
    .filter((g) => g.id !== id && g.circle)
    .filter((g) => {
      const c = g.circle!
      const dy = (c.lat - circle.lat) * 110574
      const dx = (c.lon - circle.lon) * 111320 * Math.cos((circle.lat * Math.PI) / 180)
      return Math.hypot(dx, dy) < c.radiusM + circle.radiusM
    })
    .map((g) => g.name)
}
