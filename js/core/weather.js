// Weather data from Open-Meteo (free, no key), fetched through Relay's server.
import { serverFetch } from '../proxy/engine.js';
import { store } from './store.js';
import { bus } from './bus.js';
import { settings } from './settings.js';

const WMO = {
  0: ['Clear', 'sun'], 1: ['Mostly clear', 'sun'], 2: ['Partly cloudy', 'partly'], 3: ['Overcast', 'cloud'],
  45: ['Fog', 'fog'], 48: ['Freezing fog', 'fog'],
  51: ['Light drizzle', 'drizzle'], 53: ['Drizzle', 'drizzle'], 55: ['Heavy drizzle', 'drizzle'], 56: ['Freezing drizzle', 'drizzle'], 57: ['Freezing drizzle', 'drizzle'],
  61: ['Light rain', 'rain'], 63: ['Rain', 'rain'], 65: ['Heavy rain', 'rain'], 66: ['Freezing rain', 'rain'], 67: ['Freezing rain', 'rain'],
  71: ['Light snow', 'snow'], 73: ['Snow', 'snow'], 75: ['Heavy snow', 'snow'], 77: ['Snow grains', 'snow'],
  80: ['Light showers', 'rain'], 81: ['Showers', 'rain'], 82: ['Heavy showers', 'rain'], 85: ['Snow showers', 'snow'], 86: ['Snow showers', 'snow'],
  95: ['Thunderstorm', 'storm'], 96: ['Thunderstorm with hail', 'storm'], 99: ['Thunderstorm with hail', 'storm'],
};

export const describe = (code) => WMO[code] || ['Unknown', 'cloud'];

export const getPlace = () => store.get('weatherPlace', null);
export function setPlace(place) {
  store.set('weatherPlace', place);
  bus.emit('weather:place', place);
}

export async function geocode(q) {
  const r = await serverFetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=en&format=json`);
  if (!r.ok) throw new Error('Place search is unavailable right now.');
  const j = await r.json();
  return (j.results || []).map((x) => ({ name: x.name, region: [x.admin1, x.country].filter(Boolean).join(', '), lat: x.latitude, lon: x.longitude }));
}

export async function forecast(place, unit = settings.tempUnit) {
  const key = `${place.lat.toFixed(3)},${place.lon.toFixed(3)},${unit}`;
  const cache = store.get('weatherCache', {});
  if (cache.key === key && Date.now() - cache.t < 15 * 60_000) return cache.data;
  const p = new URLSearchParams({
    latitude: place.lat, longitude: place.lon, timezone: 'auto', forecast_days: '7',
    current: 'temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day,precipitation',
    hourly: 'temperature_2m,weather_code,precipitation_probability,is_day',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_probability_max,uv_index_max',
  });
  if (unit === 'f') { p.set('temperature_unit', 'fahrenheit'); p.set('wind_speed_unit', 'mph'); }
  const r = await serverFetch('https://api.open-meteo.com/v1/forecast?' + p);
  if (!r.ok) throw new Error('The weather service is unavailable right now.');
  const data = await r.json();
  store.set('weatherCache', { key, t: Date.now(), data });
  return data;
}

const CLOUD = '<path class="wi-cloud" d="M20 46h26a10 10 0 0 0 1.6-19.9A14 14 0 0 0 20.5 24 11 11 0 0 0 20 46z" fill="#eef2fb" stroke="#c3cde3" stroke-width="1.5"/>';
const DARK_CLOUD = '<path class="wi-cloud" d="M20 44h26a10 10 0 0 0 1.6-19.9A14 14 0 0 0 20.5 22 11 11 0 0 0 20 44z" fill="#9aa7c4" stroke="#7d8aa8" stroke-width="1.5"/>';
const SUN = (cx = 32, cy = 32, r = 11) => `<g class="wi-sun"><circle cx="${cx}" cy="${cy}" r="${r}" fill="#ffc83d"/><g class="wi-rays" stroke="#ffb000" stroke-width="3" stroke-linecap="round" style="transform-origin:${cx}px ${cy}px">${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => {
  const rad = (a * Math.PI) / 180;
  return `<line x1="${cx + Math.cos(rad) * (r + 5)}" y1="${cy + Math.sin(rad) * (r + 5)}" x2="${cx + Math.cos(rad) * (r + 10)}" y2="${cy + Math.sin(rad) * (r + 10)}"/>`;
}).join('')}</g></g>`;
const MOON = (cx = 32, cy = 30) => `<path class="wi-moon" d="M${cx + 9} ${cy + 10}A14 14 0 1 1 ${cx - 4} ${cy - 13} 11 11 0 0 0 ${cx + 9} ${cy + 10}z" fill="#ffe08a"/>`;
const DROPS = (n, color = '#5aa9ff') => Array.from({ length: n }, (_, i) => `<line class="wi-drop" style="animation-delay:${i * 0.22}s" x1="${22 + i * 8}" y1="49" x2="${19 + i * 8}" y2="56" stroke="${color}" stroke-width="2.6" stroke-linecap="round"/>`).join('');

/** Animated weather illustration (SVG markup). */
export function weatherArt(kind, isDay = true, size = 64) {
  let inner;
  switch (kind) {
    case 'sun': inner = isDay ? SUN() : MOON(); break;
    case 'partly': inner = (isDay ? SUN(24, 24, 9) : MOON(26, 22)) + CLOUD; break;
    case 'cloud': inner = CLOUD.replace('M20 46', 'M18 46'); break;
    case 'fog': inner = CLOUD + '<g stroke="#c3cde3" stroke-width="3" stroke-linecap="round"><line class="wi-fog" x1="14" y1="52" x2="46" y2="52"/><line class="wi-fog" style="animation-delay:.6s" x1="20" y1="58" x2="52" y2="58"/></g>'; break;
    case 'drizzle': inner = CLOUD + DROPS(3, '#7fbcff'); break;
    case 'rain': inner = DARK_CLOUD + DROPS(4); break;
    case 'snow': inner = CLOUD + [0, 1, 2].map((i) => `<circle class="wi-flake" style="animation-delay:${i * 0.4}s" cx="${24 + i * 9}" cy="52" r="2.6" fill="#ffffff" stroke="#b9c8e6"/>`).join(''); break;
    case 'storm': inner = DARK_CLOUD + '<path class="wi-bolt" d="M33 42l-6 11h6l-4 9 11-14h-6l4-6z" fill="#ffd23f"/>'; break;
    default: inner = CLOUD;
  }
  return `<svg class="wi wi-${kind}" viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true">${inner}</svg>`;
}

export const unitLabel = () => (settings.tempUnit === 'f' ? '°F' : '°C');
