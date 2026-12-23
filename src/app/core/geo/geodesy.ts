/**
 * Geodesia mínima para POP RADAR y los mapas propios (BLOCK B de la expansión).
 *
 * Distancias por haversine sobre la esfera media WGS-84 (error < 0,5 % a escala
 * de ciudad, más que suficiente para encontrarse). Proyección Web Mercator para
 * las teselas OSM: los mismos números en el radar, el mapa y las pruebas.
 */

export interface LatLng {
  lat: number;
  lng: number;
}

/** Radio medio de la Tierra (IUGG), en metros. */
export const EARTH_RADIUS_M = 6_371_008.8;
export const TILE_SIZE = 256;
/** Web Mercator se define sobre el radio ecuatorial WGS-84. */
const MERCATOR_RADIUS_M = 6_378_137;
/** Límite de latitud de Web Mercator. */
const MAX_LAT = 85.05112878;

const rad = (deg: number) => (deg * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

/** Distancia de círculo máximo en metros. */
export function distanceM(a: LatLng, b: LatLng): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Rumbo inicial de `a` hacia `b`, en grados desde el norte (0–360). */
export function bearingDeg(a: LatLng, b: LatLng): number {
  const y = Math.sin(rad(b.lng - a.lng)) * Math.cos(rad(b.lat));
  const x =
    Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) -
    Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lng - a.lng));
  return (deg(Math.atan2(y, x)) + 360) % 360;
}

const POINTS = ['norte', 'noreste', 'este', 'sureste', 'sur', 'suroeste', 'oeste', 'noroeste'];

/** Dirección cardinal en palabras ("al noreste"). */
export function cardinal(bearing: number): string {
  return POINTS[Math.round((((bearing % 360) + 360) % 360) / 45) % 8];
}

/** "a 40 m", "a 850 m", "a 1,2 km", "a 18 km". Redondeo honesto a la precisión útil. */
export function formatDistance(m: number): string {
  if (!Number.isFinite(m) || m < 0) return '';
  if (m < 10) return 'aquí mismo';
  if (m < 1000) return `a ${Math.round(m / 10) * 10} m`;
  if (m < 10_000) return `a ${(m / 1000).toFixed(1).replace('.', ',')} km`;
  return `a ${Math.round(m / 1000)} km`;
}

/** Minutos caminando a 4,8 km/h (≈ 80 m/min), nunca menos de 1. */
export function walkingMinutes(m: number): number {
  return Math.max(1, Math.round(m / 80));
}

/** Coordenada de mundo Web Mercator en píxeles para un zoom dado. */
export function project(p: LatLng, zoom: number): { x: number; y: number } {
  const scale = TILE_SIZE * 2 ** zoom;
  const lat = Math.max(-MAX_LAT, Math.min(MAX_LAT, p.lat));
  const s = Math.sin(rad(lat));
  return {
    x: ((p.lng + 180) / 360) * scale,
    y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * scale,
  };
}

/** Inversa de `project`. */
export function unproject(x: number, y: number, zoom: number): LatLng {
  const scale = TILE_SIZE * 2 ** zoom;
  const lng = (x / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / scale;
  return { lat: deg(Math.atan(Math.sinh(n))), lng };
}

/** Mayor zoom entero (≤ maxZoom) en el que todos los puntos caben con margen. */
export function fitZoom(points: LatLng[], width: number, height: number, pad = 48, maxZoom = 17): number {
  if (points.length < 2) return Math.min(maxZoom, 16);
  for (let z = maxZoom; z >= 2; z--) {
    const xs = points.map((p) => project(p, z));
    const w = Math.max(...xs.map((q) => q.x)) - Math.min(...xs.map((q) => q.x));
    const h = Math.max(...xs.map((q) => q.y)) - Math.min(...xs.map((q) => q.y));
    if (w <= width - pad * 2 && h <= height - pad * 2) return z;
  }
  return 2;
}

/** Centro geográfico del recuadro de los puntos (suficiente a escala de ciudad). */
export function centerOf(points: LatLng[]): LatLng | null {
  if (!points.length) return null;
  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  return {
    lat: (Math.min(...lats) + Math.max(...lats)) / 2,
    lng: (Math.min(...lngs) + Math.max(...lngs)) / 2,
  };
}

/** Metros por píxel en una latitud y zoom (para dibujar el círculo de precisión). */
export function metersPerPixel(lat: number, zoom: number): number {
  return (Math.cos(rad(lat)) * 2 * Math.PI * MERCATOR_RADIUS_M) / (TILE_SIZE * 2 ** zoom);
}
