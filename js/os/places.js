// Which apps are pinned to the Dock and placed on the Desktop.
import { store } from '../core/store.js';
import { bus } from '../core/bus.js';
import { getApp, DEFAULT_DOCK, DEFAULT_DESKTOP } from './apps.js';

let dock = store.get('dock', DEFAULT_DOCK);
let desk = store.get('desktop', DEFAULT_DESKTOP);

function save() {
  store.set('dock', dock);
  store.set('desktop', desk);
  bus.emit('places');
}

export const places = {
  get dock() { return dock.filter((id) => getApp(id)); },
  get desktop() { return desk.filter((id) => getApp(id)); },
  isPinned: (id) => dock.includes(id),
  pin(id) { if (!dock.includes(id)) { dock = [...dock, id]; save(); } },
  unpin(id) { dock = dock.filter((x) => x !== id); save(); },
  setDock(list) { dock = [...list]; save(); },
  onDesktop: (id) => desk.includes(id),
  addToDesktop(id) { if (!desk.includes(id)) { desk = [...desk, id]; save(); } },
  removeFromDesktop(id) { desk = desk.filter((x) => x !== id); save(); },
  reset() { dock = [...DEFAULT_DOCK]; desk = [...DEFAULT_DESKTOP]; store.remove('iconPos'); save(); },
};
