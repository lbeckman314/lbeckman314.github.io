// Where the zoom starts. All are in the US because USGS aerial imagery is
// public domain and reaches about a metre per pixel.
export const PLACES = [
  { id: "timberline", name: "Timberline Lodge", region: "Mount Hood, Oregon", lat: 45.33115, lon: -121.71105 },
  { id: "canyon", name: "Phantom Ranch", region: "Grand Canyon, Arizona", lat: 36.10480, lon: -112.09480 },
  { id: "pad39a", name: "Launch Complex 39A", region: "Kennedy Space Center, Florida", lat: 28.60827, lon: -80.60411 },
];
export const LEVELS = [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16];
export const SPAN = 6; // tiles across each patch
/** Fractional Web Mercator tile coordinates. */
export function tileXY(lat, lon, z) {
  const n = 2 ** z, r = (lat * Math.PI) / 180;
  return [((lon + 180) / 360) * n, ((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2) * n];
}
/** Top-left tile of the patch centred (to the nearest tile) on a place. */
export function patchOrigin(place, z) {
  const [x, y] = tileXY(place.lat, place.lon, z);
  return [Math.round(x) - SPAN / 2, Math.round(y) - SPAN / 2];
}
