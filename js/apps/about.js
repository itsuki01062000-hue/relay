// About Relay: versions, engine status, shortcuts, credits.
import { h } from '../core/dom.js';
import { svg } from '../core/icons.js';
import { bus } from '../core/bus.js';
import { smooth } from '../core/smooth.js';
import { engine, ENGINE_NAMES } from '../proxy/engine.js';
import { openApp } from '../os/apps.js';

const SHORTCUTS = [
  ['Ctrl / ⌘ K', 'Search apps, the web, math and commands'],
  ['/', 'Search (when not typing)'],
  ['Alt T  ·  Alt W', 'New tab · close tab (in Browser)'],
  ['Alt D', 'Jump to the address bar (in Browser)'],
  ['Alt 1–9', 'Switch Browser tabs'],
  ['Drag a title bar to an edge', 'Snap the window left, right or full screen'],
  ['Double-click a title bar', 'Maximize or restore'],
  ['Right-click', 'Menus on the desktop, Dock, icons and tabs'],
];

const CREDITS = [
  ['Scramjet', 'https://github.com/MercuryWorkshop/scramjet', 'AGPL-3.0'],
  ['Ultraviolet', 'https://github.com/titaniumnetwork-dev/Ultraviolet', 'AGPL-3.0'],
  ['epoxy-tls', 'https://github.com/MercuryWorkshop/epoxy-tls', 'AGPL-3.0'],
  ['wisp-js', 'https://github.com/MercuryWorkshop/wisp-js', 'LGPL-3.0'],
  ['Open-Meteo (weather)', 'https://open-meteo.com/', 'CC BY 4.0'],
];

export default function mount(win) {
  const versions = h('div', { class: 'ab-versions' });
  const engines = h('div', { class: 'ab-engines' });
  const page = h('div', { class: 'ab' },
    h('div', { class: 'ab-hero' }, h('div', { class: 'ab-orb' }), h('h2', { text: 'Relay' }), h('p', { class: 'muted', text: 'A desktop in a browser tab, with a built-in proxy browser.' }), versions),
    h('h3', { class: 'ab-h', text: 'Proxy engines' }), engines,
    h('h3', { class: 'ab-h', text: 'Shortcuts' }),
    h('div', { class: 'ab-keys' }, SHORTCUTS.map(([k, v]) => h('div', { class: 'ab-key' }, h('kbd', { text: k }), h('span', { text: v })))),
    h('h3', { class: 'ab-h', text: 'Built with' }),
    h('div', { class: 'ab-credits' }, CREDITS.map(([name, url, license]) => h('button', { class: 'ab-credit', type: 'button', onClick: () => openApp('browser', { url, newTab: true }) },
      h('span', { text: name }), h('span', { class: 'muted', text: license }), h('span', { html: svg('external', 13) })))),
    h('p', { class: 'ab-foot muted', text: 'Games, wallpapers, music and apps in Relay are original. Websites belong to their owners.' }));
  win.body.append(page);
  smooth(page);

  const drawEngines = () => engines.replaceChildren(...['scramjet', 'uv', 'lite'].map((m) => {
    const ok = m === 'lite' || engine.available[m];
    return h('div', { class: 'ab-engine' }, h('span', { class: `eng-state ${ok ? 'ok' : engine.errors[m] ? 'err' : 'idle'}` }),
      h('strong', { text: ENGINE_NAMES[m] }), h('span', { class: 'muted', text: engine.active === m ? 'in use' : ok ? 'ready' : engine.errors[m] || 'not started' }));
  }));
  drawEngines();
  const off = bus.on('engine', drawEngines);
  fetch('/api/info').then((r) => r.json()).then((v) => {
    versions.replaceChildren(...[['Relay', v.relay], ['Scramjet', v.scramjet], ['Ultraviolet', v.ultraviolet], ['epoxy', v.epoxy], ['wisp', v.wisp], ['Node', v.node]]
      .filter(([, x]) => x).map(([k, x]) => h('span', { class: 'chip', text: `${k} ${String(x).replace(/^v/, '')}` })));
  }).catch(() => {});
  return { destroy: off };
}
