// Notes: a list of notes, an editor that saves as you type, and a Markdown preview.
import { h, uid, timeAgo, escapeHTML, debounce } from '../core/dom.js';
import { svg } from '../core/icons.js';
import { store } from '../core/store.js';
import { smooth } from '../core/smooth.js';
import { openMenu } from '../os/menu.js';
import { openApp } from '../os/apps.js';
import { toast } from '../os/notify.js';

const WELCOME = `# Welcome to Notes

Everything you type saves on its own.

- **Bold** with \`**text**\`, *italic* with \`*text*\`
- [ ] Checklists with \`- [ ]\` (tick them in Preview)
- [x] Links like [Wikipedia](https://en.wikipedia.org) open in Relay
- Headings start with \`#\`

> Tip: press Preview to see this formatted.`;

function titleOf(note) {
  const line = note.text.split('\n').find((l) => l.trim()) || '';
  return line.replace(/^#+\s*/, '').replace(/[*`_>[\]]/g, '').trim().slice(0, 60) || 'Untitled';
}
function snippet(note) {
  const lines = note.text.split('\n').filter((l) => l.trim());
  return (lines[1] || '').replace(/^[#>\-*\s[\]x]+/i, '').replace(/[*`_]/g, '').slice(0, 80);
}

export function markdown(src) {
  const lines = escapeHTML(src).split('\n');
  let html = '';
  let list = null;
  let inCode = false;
  let code = [];
  let check = 0;
  const inline = (s) => s
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')
    .replace(/~~([^~]+)~~/g, '<del>$1</del>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" data-link>$1</a>');
  const open = (tag) => { if (list !== tag) { close(); html += `<${tag}>`; list = tag; } };
  const close = () => { if (list) { html += `</${list}>`; list = null; } };
  for (const line of lines) {
    if (line.trim().startsWith('```')) {
      if (inCode) { html += `<pre><code>${code.join('\n')}</code></pre>`; code = []; inCode = false; } else { close(); inCode = true; }
      continue;
    }
    if (inCode) { code.push(line); continue; }
    let m;
    if ((m = /^(#{1,3})\s+(.*)/.exec(line))) { close(); html += `<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`; }
    else if ((m = /^\s*[-*]\s+\[( |x)\]\s?(.*)/i.exec(line))) { open('ul'); html += `<li class="md-check"><input type="checkbox" data-check="${check++}" ${m[1].toLowerCase() === 'x' ? 'checked' : ''}><span>${inline(m[2])}</span></li>`; }
    else if ((m = /^\s*[-*]\s+(.*)/.exec(line))) { open('ul'); html += `<li>${inline(m[1])}</li>`; }
    else if ((m = /^\s*\d+[.)]\s+(.*)/.exec(line))) { open('ol'); html += `<li>${inline(m[1])}</li>`; }
    else if ((m = /^&gt;\s?(.*)/.exec(line))) { close(); html += `<blockquote>${inline(m[1])}</blockquote>`; }
    else if (/^\s*-{3,}\s*$/.test(line)) { close(); html += '<hr>'; }
    else if (!line.trim()) close();
    else { close(); html += `<p>${inline(line)}</p>`; }
  }
  if (inCode) html += `<pre><code>${code.join('\n')}</code></pre>`;
  close();
  return html;
}

export default function mount(win, { arg }) {
  let notes = store.get('notes', null) || [{ id: uid('n'), text: WELCOME, pinned: true, created: Date.now(), updated: Date.now() }];
  let current = notes[0]?.id;
  let preview = false;
  const save = debounce(() => store.set('notes', notes), 250);

  const search = h('input', { class: 'field nt-search', type: 'search', placeholder: 'Search notes', 'aria-label': 'Search notes' });
  const newBtn = h('button', { class: 'icon-btn accent', type: 'button', 'aria-label': 'New note', title: 'New note', html: svg('plus', 17) });
  const list = h('div', { class: 'nt-list', role: 'listbox' });
  const side = h('aside', { class: 'nt-side' }, h('div', { class: 'nt-side-head' }, search, newBtn), list);

  const ta = h('textarea', { class: 'nt-editor', spellcheck: 'true', placeholder: 'Start writing…', 'aria-label': 'Note text' });
  const pv = h('div', { class: 'nt-preview md', hidden: true });
  const count = h('span', { class: 'nt-count' });
  const pinBtn = h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Pin note', title: 'Pin to top', html: svg('pin', 16) });
  const pvBtn = h('button', { class: 'btn small', type: 'button', text: 'Preview' });
  const delBtn = h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Delete note', title: 'Delete note', html: svg('trash', 16) });
  const bar = h('div', { class: 'nt-bar' }, count, h('span', { class: 'spacer' }), pvBtn, pinBtn, delBtn);
  const editor = h('section', { class: 'nt-main' }, bar, ta, pv);
  win.body.append(h('div', { class: 'nt' }, side, editor));
  smooth(list);
  smooth(pv);

  const cur = () => notes.find((n) => n.id === current);

  function renderList() {
    const q = search.value.trim().toLowerCase();
    const sorted = [...notes].sort((a, b) => (b.pinned - a.pinned) || b.updated - a.updated)
      .filter((n) => !q || n.text.toLowerCase().includes(q));
    list.replaceChildren(...(sorted.length ? sorted.map((n) => {
      const item = h('button', { class: 'nt-item' + (n.id === current ? ' on' : ''), type: 'button', role: 'option', 'aria-selected': String(n.id === current) },
        h('div', { class: 'nt-item-title' }, n.pinned ? h('span', { class: 'nt-pin', html: svg('pin', 12) }) : null, h('span', { text: titleOf(n) })),
        h('div', { class: 'nt-item-sub' }, h('span', { class: 'nt-time', text: timeAgo(n.updated) }), h('span', { text: snippet(n) })));
      item.addEventListener('click', () => select(n.id));
      item.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        openMenu(e.clientX, e.clientY, [
          { label: n.pinned ? 'Unpin' : 'Pin to top', icon: 'pin', action: () => { n.pinned = !n.pinned; save(); renderList(); } },
          { label: 'Duplicate', icon: 'copy', action: () => { const c = { ...n, id: uid('n'), pinned: false, created: Date.now(), updated: Date.now() }; notes.unshift(c); save(); select(c.id); } },
          { label: 'Copy text', icon: 'copy', action: () => navigator.clipboard?.writeText(n.text).then(() => toast('Copied', { icon: 'copy' })) },
          '-',
          { label: 'Delete', icon: 'trash', danger: true, action: () => remove(n.id) },
        ]);
      });
      return item;
    }) : [h('div', { class: 'nt-empty', text: q ? 'No notes match.' : 'No notes yet.' })]));
  }

  function renderEditor() {
    const n = cur();
    editor.classList.toggle('empty', !n);
    if (!n) { ta.value = ''; pv.innerHTML = ''; count.textContent = ''; return; }
    if (ta.value !== n.text) ta.value = n.text;
    pinBtn.classList.toggle('on', !!n.pinned);
    pvBtn.textContent = preview ? 'Edit' : 'Preview';
    pvBtn.classList.toggle('accent', preview);
    ta.hidden = preview;
    pv.hidden = !preview;
    if (preview) pv.innerHTML = markdown(n.text);
    const words = n.text.trim() ? n.text.trim().split(/\s+/).length : 0;
    count.textContent = `${words} word${words === 1 ? '' : 's'} · edited ${timeAgo(n.updated)}`;
  }

  function select(id) {
    current = id;
    renderList();
    renderEditor();
    if (!preview) ta.focus();
  }

  function newNote(text = '') {
    const n = { id: uid('n'), text, pinned: false, created: Date.now(), updated: Date.now() };
    notes.unshift(n);
    save();
    preview = false;
    search.value = '';
    select(n.id);
  }

  function remove(id) {
    const n = notes.find((x) => x.id === id);
    if (!n) return;
    notes = notes.filter((x) => x.id !== id);
    if (current === id) current = notes[0]?.id;
    save();
    renderList();
    renderEditor();
    toast('Note deleted', { icon: 'trash', action: () => { notes.unshift(n); save(); select(n.id); }, actionLabel: 'Undo' });
  }

  ta.addEventListener('input', () => {
    const n = cur();
    if (!n) { newNote(ta.value); return; }
    n.text = ta.value;
    n.updated = Date.now();
    save();
    renderList();
    renderEditor();
  });
  ta.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') { e.preventDefault(); ta.setRangeText('  ', ta.selectionStart, ta.selectionEnd, 'end'); ta.dispatchEvent(new Event('input')); }
  });
  pv.addEventListener('change', (e) => {
    const box = e.target.closest('[data-check]');
    const n = cur();
    if (!box || !n) return;
    let i = -1;
    n.text = n.text.split('\n').map((line) => {
      if (/^\s*[-*]\s+\[( |x)\]/i.test(line) && ++i === Number(box.dataset.check)) return line.replace(/\[( |x)\]/i, box.checked ? '[x]' : '[ ]');
      return line;
    }).join('\n');
    n.updated = Date.now();
    save();
    renderList();
  });
  pv.addEventListener('click', (e) => {
    const a = e.target.closest('a[data-link]');
    if (!a) return;
    e.preventDefault();
    openApp('browser', { url: a.getAttribute('href'), newTab: true });
  });
  pvBtn.addEventListener('click', () => { preview = !preview; renderEditor(); });
  pinBtn.addEventListener('click', () => { const n = cur(); if (n) { n.pinned = !n.pinned; save(); renderList(); renderEditor(); } });
  delBtn.addEventListener('click', () => current && remove(current));
  newBtn.addEventListener('click', () => newNote());
  search.addEventListener('input', renderList);
  win.el.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'e') { e.preventDefault(); preview = !preview; renderEditor(); }
  });

  renderList();
  renderEditor();
  if (arg?.newNote) newNote(arg.text || '');

  return {
    open(a) { if (a?.newNote) newNote(a.text || ''); },
    destroy() { store.set('notes', notes); },
  };
}
