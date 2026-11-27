// Relay boot: paint the desktop first, then start the proxy engine in the background.
import { applySettings, settings } from './core/settings.js';
import { bus } from './core/bus.js';
import { store } from './core/store.js';
import { isEditable } from './core/dom.js';
import { playSound } from './core/sound.js';
import './core/timer.js';
import { initEngine, decodeProxyURL } from './proxy/engine.js';
import { initWallpaper } from './os/wallpaper.js';
import { initDesktop } from './os/desktop.js';
import { initWidgets } from './os/widgets.js';
import { initDock } from './os/dock.js';
import { initTopbar } from './os/topbar.js';
import { initLauncher } from './os/launcher.js';
import { initSpotlight } from './os/spotlight.js';
import { initLock, lock } from './os/lock.js';
import { openApp } from './os/apps.js';
import { notify, toast } from './os/notify.js';

applySettings();
initWallpaper();
initDesktop();
initWidgets();
initDock();
initTopbar();
initLauncher();
initSpotlight();
initLock();
initEngine();

// Lite-engine pages call this to open links in a new Relay tab.
window.relayOpen = (u) => {
  const url = decodeProxyURL(String(u)) || String(u);
  if (/^https?:/i.test(url)) openApp('browser', { url, newTab: true });
};

addEventListener('keydown', (e) => {
  const mod = e.ctrlKey || e.metaKey;
  if (mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    bus.emit('spotlight:toggle');
    return;
  }
  if (e.key === '/' && !mod && !isEditable(e.target) && !document.documentElement.classList.contains('is-locked')) {
    e.preventDefault();
    bus.emit('spotlight:open');
  }
});

bus.on('timer:done', ({ label }) => {
  playSound('chime', { force: true });
  notify({
    title: label ? `${label} timer is done` : 'Timer is done',
    body: 'Time’s up!',
    icon: 'timer',
    action: () => openApp('clock', { tab: 'timer' }),
    actionLabel: 'Open Clock',
  });
});

addEventListener('relay:storage-full', () => toast('Storage is full, so some changes weren’t saved.', { icon: 'alert' }));

async function restoreSession() {
  if (!settings.restoreSession) return;
  const ids = store.get('session', []);
  for (const id of ids) {
    try { await openApp(id, { restore: true }); } catch (e) { console.warn('[relay] could not restore', id, e); }
  }
}

bus.once('unlocked', async () => {
  await restoreSession();
  if (!store.get('seenWelcome', false)) {
    store.set('seenWelcome', true);
    notify({
      title: 'Welcome to Relay',
      body: 'This is the demo version: apps, games and music, no install needed. Press Ctrl+K to search, and right-click the desktop to make it yours.',
      icon: 'sparkle',
      timeout: 9000,
    });
  }
});

if (settings.lockOnStart && !sessionStorage.getItem('relay:unlocked')) lock();
else bus.emit('unlocked');
