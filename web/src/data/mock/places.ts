// The mine site around "Area 2" (South Kalimantan), from the site's own coordinates (Dec 2026): five start points where
// trucks load, and Area 2, the end point where they tip (the site zone). Every zone is a circle, the way the Manage tab
// makes them. One example checkpoint sits on the approach road all four routes share into Area 2.
import type { Geofence, LocationInput } from '../types'
import { circleToRing } from '../traccar/wkt'
import { CONVEYOR_ROAD, CWP2_ROAD, CWP_ROAD, KLINIK_ROAD, VENTILASI_ROAD } from './haulRoads'
import { pointInRing } from './util'

export interface Zone {
  id: string
  name: string
  kind: Geofence['kind']
  lat: number
  lon: number
  radiusM: number
}

/** A start point and the real road from it to Area 2 ([lat, lon], start first). */
export interface StartPoint extends Zone {
  road: [number, number][]
}

export const SITE: Zone = { id: 'g-area2', name: 'Area 2', kind: 'site', lat: -3.170758, lon: 115.283134, radiusM: 150 } // 3°10'14.73"S 115°16'59.28"E

/** CWP and CWP 2 are only 75 m apart, so start points stay small enough not to overlap. */
const START_RADIUS_M = 35
const start = (id: string, name: string, lat: number, lon: number, road: [number, number][]): StartPoint => ({
  id,
  name,
  kind: 'place',
  lat,
  lon,
  radiusM: START_RADIUS_M,
  road,
})

export const KLINIK = start('g-klinik', 'Klinik', -3.179011, 115.272404, KLINIK_ROAD) // 3°10'44.44"S 115°16'20.65"E
export const VENTILASI = start('g-ventilasi', 'Ventilasi', -3.17791, 115.273629, VENTILASI_ROAD) // 3°10'40.48"S 115°16'25.06"E
export const CWP = start('g-cwp', 'CWP', -3.176776, 115.27354, CWP_ROAD) // 3°10'36.39"S 115°16'24.75"E
export const CWP2 = start('g-cwp2', 'CWP 2', -3.176102, 115.273492, CWP2_ROAD) // 3°10'33.97"S 115°16'24.57"E
export const CONVEYOR = start('g-conveyor', 'Belakang Conveyor', -3.176414, 115.275161, CONVEYOR_ROAD) // 3°10'35.09"S 115°16'30.58"E
export const STARTS: StartPoint[] = [KLINIK, VENTILASI, CWP, CWP2, CONVEYOR]

export const PLACES: Zone[] = [SITE, ...STARTS]

/** Example checkpoint, until real ones are added in the Manage tab. Trips never start or end "at" a checkpoint. */
export const CHECKPOINTS: Zone[] = [
  { id: 'g-cp-gate', name: 'CP Area 2 gate', kind: 'checkpoint', lat: -3.172592, lon: 115.279189, radiusM: 30 },
]

function toGeofence(z: Zone): Geofence {
  return {
    id: z.id,
    name: z.name,
    kind: z.kind,
    polygon: circleToRing(z.lat, z.lon, z.radiusM),
    circle: { lat: z.lat, lon: z.lon, radiusM: z.radiusM },
  }
}

export function buildGeofences(): Geofence[] {
  return [...PLACES, ...CHECKPOINTS].map(toGeofence)
}

/** A location as a circular geofence, the way Traccar returns one drawn as a circle. */
export function locationGeofence(id: string, input: LocationInput): Geofence {
  return toGeofence({ id, name: input.name, kind: input.kind, lat: input.lat, lon: input.lon, radiusM: input.radiusM })
}

const polygons = PLACES.map((p) => ({ name: p.name, ring: circleToRing(p.lat, p.lon, p.radiusM) }))

/** Name of the geofence containing the point, or null. */
export function placeAt(lat: number, lon: number): string | null {
  for (const g of polygons) if (pointInRing(lat, lon, g.ring)) return g.name
  return null
}
