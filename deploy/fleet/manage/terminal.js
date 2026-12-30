// Terminals on the VMs, each on a tab of this page. /terminal#conf-1 opens one, without a name
// on the management VM itself; the management page always uses this same window. The server
// checks who asks and starts the shell (skipper_terminal.py). One request waits for the output
// of all tabs, because a browser keeps only a few open; keys go in order, per tab.
'use strict';
const $ = s => document.querySelector(s);
let lang = null;
try { lang = localStorage.getItem('lang'); } catch { /* then the language of the browser */ }
if (!TEXTS[lang]) lang = navigator.language.startsWith('nl') ? 'nl' : 'en';
const has = k => k in TEXTS[lang];
const t = (k, p = {}) => (TEXTS[lang][k] ?? k).replace(/\{(\w+)\}/g, (_, x) => p[x] ?? '');
const pause = ms => new Promise(done => setTimeout(done, ms));

async function api(path, body, more = {}) {
  let r;
  try {
    r = await fetch('/api/' + path, body === undefined ? { cache: 'no-store', ...more }
      : { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Skipper': '1' }, body: JSON.stringify(body), ...more });
  } catch { throw Object.assign(new Error('offline'), { offline: true }); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.error || r.status), { status: r.status, data: d, offline: r.status === 503 });
  return d;
}
const reason = e => e.message === 'locked' ? t('error.locked', { minutes: Math.ceil((e.data.seconds || 300) / 60) })
  : has('error.' + e.message) ? t('error.' + e.message) : t('error.other', { error: e.message });


let tabs = [], active = null, own = '';
const nameOf = vm => vm || own || t('terminal.own');

class Tab {
  constructor(vm) {
    this.vm = vm;
    this.id = null; this.from = 0; this.waiting = []; this.sending = false; this.locked = false;
    this.key = 'terminal.waiting'; this.over = false;
    // conf-1, and a second one is conf-1 (2)
    const taken = tabs.filter(x => x.vm === vm).map(x => x.number);
    this.number = 1; while (taken.includes(this.number)) this.number++;
    this.box = document.createElement('div');
    $('#screens').append(this.box);
    this.term = new Terminal({ cursorBlink: true, fontSize: 14, fontFamily: 'ui-monospace, Consolas, "DejaVu Sans Mono", monospace', scrollback: 10000, theme: { background: '#14171a', foreground: '#e6e9ec' } });
    this.fit = new FitAddon.FitAddon();
    this.term.loadAddon(this.fit);
    this.term.open(this.box);
    this.term.onData(text => this.type(new TextEncoder().encode(text)));
    this.term.onBinary(text => this.type(Uint8Array.from(text, c => c.charCodeAt(0))));
    this.term.onResize(() => this.tell({ ...this.size() }));
    this.term.attachCustomKeyEventHandler(e => this.shortcut(e));

    this.label = document.createElement('div'); this.label.className = 'tab';
    this.button = document.createElement('button'); this.button.setAttribute('role', 'tab');
    this.button.addEventListener('click', () => choose(this));
    const x = this.cross = document.createElement('button'); x.className = 'x'; x.textContent = '×';
    x.addEventListener('click', () => this.close());
    // The wheel closes a tab, as in a browser.
    this.label.addEventListener('auxclick', e => { if (e.button === 1) this.close(); });
    this.label.append(this.button, x);
    $('#tabs').append(this.label);
  }
  get name() { return nameOf(this.vm) + (this.number > 1 ? ` (${this.number})` : ''); }
  size() { return { cols: this.term.cols, rows: this.term.rows }; }
  tell(what, more) { return this.id ? api('terminal-write', { id: this.id, ...what }, more).catch(() => {}) : null; }
  show(key, over) {
    this.key = key; this.over = over;
    if (over) { this.id = null; this.waiting = []; }
    draw();
  }

  async open(password) {
    this.show('terminal.waiting', false);
    try {
      const d = await api('terminal-open', { vm: this.vm, ...this.size(), password });
      if (!tabs.includes(this)) { this.id = d.id; this.tell({ close: true }); return; }
      this.locked = false; this.from = 0; this.id = d.id;
      this.term.reset(); this.show('terminal.open', false);
      // It can have got another size meanwhile.
      this.tell(this.size());
      if (this === active) this.term.focus();
      listen();
      // The password counts for the other tabs too.
      for (const x of tabs) if (x.locked) { x.locked = false; x.open(); }
      $('#error').textContent = '';
    } catch (e) {
      if (e.message === 'session') return location.assign('/');
      const asks = e.message === 'password' || e.message === 'wrong';
      if (asks) this.locked = true;
      if (this.locked) $('#error').textContent = e.message === 'password' ? '' : e.message === 'wrong' ? t('error.wrong_password') : reason(e);
      else this.term.writeln(reason(e));
      this.show('terminal.failed', !this.locked);
      if (this.locked && this === active) $('#password').focus();
    }
  }
  close() {
    this.tell({ close: true });
    this.id = null;
    const at = tabs.indexOf(this);
    tabs = tabs.filter(x => x !== this);
    this.label.remove(); this.box.remove(); this.term.dispose();
    if (active === this) { active = null; choose(tabs[Math.min(at, tabs.length - 1)]); }
  }

  type(bytes) { if (this.id) { for (const b of bytes) this.waiting.push(b); this.send(); } }
  async send() {
    if (this.sending) return;
    this.sending = true;
    while (this.waiting.length && this.id) {
      // Together what was typed meanwhile, but not more than the server takes at once.
      const bytes = this.waiting.splice(0, 4000);
      try { await api('terminal-write', { id: this.id, data: btoa(String.fromCharCode(...bytes)) }); } catch (e) {
        // Not again: nobody knows whether it arrived.
        if (!e.offline) this.show('terminal.lost', true);
      }
    }
    this.sending = false;
  }
  /** Ctrl+Shift+C and V copy and paste, because Ctrl+C is for the program. False: not for the program. */
  shortcut(e) {
    if (!e.ctrlKey || !e.shiftKey || !['KeyC', 'KeyV', 'ArrowLeft', 'ArrowRight'].includes(e.code)) return true;
    if (e.type !== 'keydown' || e.code === 'KeyV') return false;
    if (e.code !== 'KeyC') choose(tabs[(tabs.indexOf(this) + (e.code === 'ArrowLeft' ? tabs.length - 1 : 1)) % tabs.length]);
    else if (this.term.hasSelection()) navigator.clipboard?.writeText(this.term.getSelection());
    e.preventDefault();
    return false;
  }
}

function draw() {
  for (const x of tabs) {
    x.label.classList.toggle('on', x === active);
    x.label.classList.toggle('ended', x.over);
    x.button.textContent = x.name; x.button.title = t('terminal.keys');
    x.button.setAttribute('aria-selected', x === active); x.cross.setAttribute('aria-label', t('terminal.close', { name: x.name }));
    x.cross.title = t('terminal.close', { name: x.name });
    x.box.hidden = x !== active;
  }
  $('#none').hidden = tabs.length > 0;
  $('#state').textContent = active ? t(active.key) : '';
  $('#again').hidden = !active?.over;
  $('#door').hidden = !active?.locked;
  if (active?.locked) $('#door-title').textContent = t('terminal.title', { name: active.name });
  document.title = (active ? active.name + ' · ' : '') + 'DaReTech Manager · Terminal';
}
function choose(tab) {
  active = tab || null;
  draw();
  if (!tab) return;
  tab.label.classList.remove('news');
  tab.label.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  tab.fit.fit();
  if (tab.locked) $('#password').focus(); else tab.term.focus();
}
function add(vm) {
  const tab = new Tab(vm);
  tabs.push(tab);
  choose(tab);
  // One question for the password is enough.
  if (tabs.some(x => x !== tab && x.locked)) { tab.locked = true; draw(); $('#password').focus(); } else tab.open();
}

let listening = null;
/** Waits for output of all tabs; again from the start when there is a tab more. */
async function listen() {
  listening?.abort();
  const mine = listening = new AbortController();
  let missed = 0;
  while (listening === mine) {
    const asked = tabs.filter(x => x.id).map(x => ({ tab: x, id: x.id }));
    if (!asked.length) return;
    let d;
    try {
      d = await api('terminal-read?at=' + asked.map(x => `${x.id}:${x.tab.from}`).join(','), undefined, { signal: mine.signal });
      missed = 0;
    } catch (e) {
      if (listening !== mine) return;
      const lost = !e.offline || ++missed > 20;
      for (const x of asked) if (x.tab.id === x.id) x.tab.show(lost ? 'terminal.lost' : 'terminal.waiting', lost);
      if (lost) return;
      await pause(1000);
      continue;
    }
    if (listening !== mine) return;
    const written = [];
    for (const { tab, id } of asked) {
      if (tab.id !== id) continue;
      const got = d[id];
      if (!got) { tab.show('terminal.lost', true); continue; }
      if (tab.key !== 'terminal.open') tab.show('terminal.open', false);
      tab.from = got.next;
      if (got.data) {
        if (tab !== active) tab.label.classList.add('news');
        written.push(new Promise(done => tab.term.write(Uint8Array.from(atob(got.data), c => c.charCodeAt(0)), done)));
      }
      if (got.closed) tab.show('terminal.closed', true);
    }
    // The page keeps up; a closed tab never says that it is done.
    await Promise.race([Promise.all(written), pause(2000)]);
  }
}

async function machines() {
  const pick = $('#new');
  const s = await api('state').catch(() => null);
  if (!s) return;
  own = s.own.name;
  const names = ['', ...(s.vms?.vms || []).map(x => x.name)];
  if (names.join() !== [...pick.options].slice(1).map(x => x.value).join()) pick.replaceChildren(new Option('+', '+'), ...names.map(x => new Option(nameOf(x), x)));
  pick.value = '+';
  draw();
}

let later = 0;
addEventListener('resize', () => { clearTimeout(later); later = setTimeout(() => active?.fit.fit(), 150); });
addEventListener('pagehide', () => {
  // In one request: the browser may not send more any more.
  const ids = tabs.filter(x => x.id).map(x => x.id);
  if (ids.length) api('terminal-write', { close: ids }, { keepalive: true }).catch(() => {});
});
/** What the management page asks for: the name after #. */
function asked() {
  const vm = decodeURIComponent(location.hash.slice(1));
  history.replaceState(null, '', '/terminal');
  add(vm);
}
addEventListener('hashchange', () => { if (location.href.includes('#')) asked(); });
$('#new').addEventListener('change', () => { const vm = $('#new').value; $('#new').value = '+'; if (vm !== '+') add(vm); });
$('#again').addEventListener('click', () => active?.open());
$('#door').addEventListener('submit', async ev => {
  ev.preventDefault();
  $('#go').disabled = true;
  const password = $('#password').value;
  $('#password').value = '';
  await active?.open(password);
  $('#go').disabled = false;
});

document.documentElement.lang = lang;
$('#new').title = t('terminal.new'); $('#new').setAttribute('aria-label', t('terminal.new'));
$('#new').append(new Option('+', '+'));
for (const [k, key] of [['again', 'terminal.again'], ['none', 'terminal.none'], ['door-text', 'terminal.password'], ['door-label', 'login.password'], ['go', 'terminal.go']]) $('#' + k).textContent = t(key);
asked();
machines();
setInterval(() => { if (!document.hidden && document.activeElement !== $('#new')) machines(); }, 60000);
