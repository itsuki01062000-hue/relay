// Weather: search any city or use your location; hourly and 7-day forecasts.
import { h, debounce, fmtTime } from '../core/dom.js';
import { svg } from '../core/icons.js';
import { store } from '../core/store.js';
import { bus } from '../core/bus.js';
import { settings, setSetting } from '../core/settings.js';
import { smooth } from '../core/smooth.js';
import { segmented } from '../core/ui.js';
import { getPlace, setPlace, geocode, forecast, describe, weatherArt } from '../core/weather.js';
import { toast } from '../os/notify.js';

const SKY = {
  sun: ['#4facfe', '#00c6fb'], partly: ['#5b8def', '#7fb6ff'], cloud: ['#6b7a99', '#9aa7c4'], fog: ['#7d8aa5', '#b6c0d4'],
  drizzle: ['#4a6a9b', '#7d9cc9'], rain: ['#34507a', '#5d7eae'], snow: ['#8fb3e0', '#c9dcf5'], storm: ['#2b2f4a', '#4b4f7a'],
};
const NIGHT = ['#141a3a', '#2a2f5e'];

export default function mount(win) {
  let saved = store.get('weatherPlaces', []);
  let place = getPlace();

  const q = h('input', { class: 'field wx-q', type: 'search', placeholder: 'Search a city', autocomplete: 'off', 'aria-label': 'Search a city' });
  const results = h('div', { class: 'wx-results', hidden: true, role: 'listbox' });
  const locBtn = h('button', { class: 'btn', type: 'button', title: 'Use my location' }, h('span', { html: svg('location', 15) }), h('span', { text: 'My location' }));
  const unitSeg = segmented([{ value: 'c', label: '°C' }, { value: 'f', label: '°F' }], settings.tempUnit, (v) => setSetting('tempUnit', v), { label: 'Units' });
  const chips = h('div', { class: 'wx-chips' });
  const main = h('div', { class: 'wx-main' });
  const scroller = h('div', { class: 'wx-scroll' }, chips, main);
  win.body.append(h('div', { class: 'wx' },
    h('div', { class: 'wx-top' }, h('div', { class: 'wx-search' }, h('span', { class: 'wx-search-ico', html: svg('search', 16) }), q, results), locBtn, unitSeg),
    scroller));
  smooth(scroller);

  const search = debounce(async () => {
    const v = q.value.trim();
    if (v.length < 2) { results.hidden = true; return; }
    try {
      const list = await geocode(v);
      results.replaceChildren(...(list.length ? list.map((p) => h('button', { class: 'wx-result', type: 'button', onClick: () => choose(p) },
        h('span', { html: svg('location', 14) }), h('strong', { text: p.name }), h('span', { class: 'muted', text: p.region })))
        : [h('div', { class: 'wx-result muted', text: 'No places found' })]));
      results.hidden = false;
    } catch (e) { results.replaceChildren(h('div', { class: 'wx-result muted', text: e.message })); results.hidden = false; }
  }, 280);
  q.addEventListener('input', search);
  q.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); results.querySelector('.wx-result')?.click(); }
    if (e.key === 'Escape') { results.hidden = true; }
  });
  q.addEventListener('blur', () => setTimeout(() => { results.hidden = true; }, 150));

  locBtn.addEventListener('click', () => {
    if (!navigator.geolocation) { toast('Location isn’t available in this browser', { icon: 'alert' }); return; }
    locBtn.disabled = true;
    navigator.geolocation.getCurrentPosition(
      (p) => { locBtn.disabled = false; choose({ name: 'My location', region: '', lat: p.coords.latitude, lon: p.coords.longitude }); },
      () => { locBtn.disabled = false; toast('Couldn’t get your location. Try searching for your city.', { icon: 'location' }); },
      { timeout: 10000, maximumAge: 600000 });
  });

  function choose(p) {
    place = p;
    q.value = '';
    results.hidden = true;
    setPlace(p);
    draw();
  }

  function drawChips() {
    const isSaved = place && saved.some((s) => s.lat === place.lat && s.lon === place.lon);
    chips.replaceChildren(
      ...saved.map((s) => h('button', { class: 'wx-chip' + (place && s.lat === place.lat && s.lon === place.lon ? ' on' : ''), type: 'button', onClick: () => choose(s) },
        h('span', { text: s.name }),
        h('span', { class: 'wx-chip-x', role: 'button', 'aria-label': `Remove ${s.name}`, html: svg('close', 11), onClick: (e) => { e.stopPropagation(); saved = saved.filter((x) => x !== s); store.set('weatherPlaces', saved); drawChips(); } }))),
      ...[place && !isSaved ? h('button', { class: 'wx-chip add', type: 'button', onClick: () => { saved = [...saved, place]; store.set('weatherPlaces', saved); drawChips(); } }, h('span', { html: svg('plus', 13) }), h('span', { text: `Save ${place.name}` })) : null].filter(Boolean));
  }

  async function draw() {
    drawChips();
    if (!place) {
      main.replaceChildren(h('div', { class: 'wx-empty' },
        h('div', { html: weatherArt('partly', true, 110) }),
        h('h3', { text: 'Check the weather anywhere' }),
        h('p', { class: 'muted', text: 'Search for a city above, or use your location.' })));
      return;
    }
    main.replaceChildren(h('div', { class: 'wx-loading' }, h('span', { class: 'spinner' }), h('span', { text: `Getting the forecast for ${place.name}…` })));
    let data;
    try { data = await forecast(place); }
    catch (e) {
      main.replaceChildren(h('div', { class: 'wx-empty' }, h('h3', { text: 'Couldn’t load the forecast' }), h('p', { class: 'muted', text: e.message }), h('button', { class: 'btn accent', type: 'button', text: 'Try again', onClick: draw })));
      return;
    }
    const c = data.current;
    const [label, kind] = describe(c.weather_code);
    const day = !!c.is_day;
    const [s1, s2] = day ? SKY[kind] || SKY.cloud : NIGHT;
    const d = data.daily;
    const u = data.current_units || {};
    const now = Date.now();
    const hours = data.hourly.time.map((t, i) => ({ t: new Date(t), temp: data.hourly.temperature_2m[i], code: data.hourly.weather_code[i], pop: data.hourly.precipitation_probability?.[i], day: data.hourly.is_day[i] }))
      .filter((x) => x.t.getTime() > now - 3_600_000).slice(0, 25);
    const lo = Math.min(...d.temperature_2m_min);
    const hi = Math.max(...d.temperature_2m_max);
    const stat = (iconName, name, value) => h('div', { class: 'wx-stat' }, h('span', { class: 'wx-stat-ico', html: svg(iconName, 16) }), h('span', { class: 'muted', text: name }), h('strong', { text: value }));
    const hourly = h('div', { class: 'wx-hours' }, hours.map((x, i) => h('div', { class: 'wx-hour' + (i === 0 ? ' now' : '') },
      h('span', { class: 'muted', text: i === 0 ? 'Now' : x.t.toLocaleTimeString([], { hour: 'numeric' }) }),
      h('span', { html: weatherArt(describe(x.code)[1], !!x.day, 34) }),
      h('strong', { text: `${Math.round(x.temp)}°` }),
      h('span', { class: 'wx-pop', text: x.pop ? `${x.pop}%` : '' }))));
    smooth(hourly, { axis: 'x' });
    const daily = h('div', { class: 'wx-days' }, d.time.map((t, i) => {
      const [dl, dk] = describe(d.weather_code[i]);
      const min = d.temperature_2m_min[i];
      const max = d.temperature_2m_max[i];
      const left = ((min - lo) / (hi - lo || 1)) * 100;
      const width = ((max - min) / (hi - lo || 1)) * 100;
      return h('div', { class: 'wx-day', title: dl },
        h('span', { class: 'wx-dname', text: i === 0 ? 'Today' : new Date(t + 'T12:00').toLocaleDateString([], { weekday: 'short' }) }),
        h('span', { html: weatherArt(dk, true, 30) }),
        h('span', { class: 'wx-pop', text: d.precipitation_probability_max?.[i] ? `${d.precipitation_probability_max[i]}%` : '' }),
        h('span', { class: 'wx-min', text: `${Math.round(min)}°` }),
        h('span', { class: 'wx-range' }, h('span', { style: `left:${left}%;width:${Math.max(4, width)}%` })),
        h('span', { class: 'wx-max', text: `${Math.round(max)}°` }));
    }));
    main.replaceChildren(
      h('section', { class: 'wx-hero', style: `--s1:${s1};--s2:${s2}` },
        h('div', { class: 'wx-hero-text' },
          h('div', { class: 'wx-place' }, h('span', { html: svg('location', 15) }), h('span', { text: place.name + (place.region ? `, ${place.region}` : '') })),
          h('div', { class: 'wx-temp', text: `${Math.round(c.temperature_2m)}°` }),
          h('div', { class: 'wx-cond', text: label }),
          h('div', { class: 'wx-hl', text: `H ${Math.round(d.temperature_2m_max[0])}°  ·  L ${Math.round(d.temperature_2m_min[0])}°` })),
        h('div', { class: 'wx-hero-art', html: weatherArt(kind, day, 150) })),
      h('div', { class: 'wx-stats' },
        stat('thermo', 'Feels like', `${Math.round(c.apparent_temperature)}°`),
        stat('droplet', 'Humidity', `${c.relative_humidity_2m}%`),
        stat('wind', 'Wind', `${Math.round(c.wind_speed_10m)} ${u.wind_speed_10m || (settings.tempUnit === 'f' ? 'mph' : 'km/h')}`),
        stat('sun', 'UV index', d.uv_index_max?.[0] != null ? String(Math.round(d.uv_index_max[0])) : '–'),
        stat('sun', 'Sunrise', fmtTime(new Date(d.sunrise[0]), { h24: settings.clock24 })),
        stat('moon', 'Sunset', fmtTime(new Date(d.sunset[0]), { h24: settings.clock24 }))),
      h('h3', { class: 'wx-h', text: 'Next 24 hours' }), hourly,
      h('h3', { class: 'wx-h', text: '7-day forecast' }), daily,
      h('p', { class: 'wx-credit muted', text: 'Weather data by Open-Meteo.com' }));
  }

  const offs = [bus.on('settings', ({ key }) => { if (key === 'tempUnit') draw(); }), bus.on('weather:place', (p) => { if (p !== place) { place = p; draw(); } })];
  draw();
  if (!place) setTimeout(() => q.focus(), 60);
  return { destroy() { offs.forEach((f) => f()); } };
}
