// Cache desktop prototype interactions. Mock only: nothing is stored or sent.
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const EASE = 'cubic-bezier(.2,.75,.15,1)', EASE_OUT = 'cubic-bezier(.4,0,1,1)';
// the shortcut modifier as a symbol: ⌘ on a Mac, ⌃ elsewhere (the keys stay Ctrl K / Cmd K)
const MOD = /mac/i.test(navigator.platform) ? '⌘' : '⌃', MOD_K = MOD + ' K';
$$('.mod-k').forEach((k) => { k.textContent = MOD_K; });
const SECTION = { notes: 'notes', 'img-card': 'notes', doc: 'notes', 'doc-conflict': 'notes', vault: 'vault', 'vault-locked': 'vault', envs: 'envs', ask: 'ask', 'ask-answer': 'ask', 'ask-streaming': 'ask', 'ask-offline': 'ask', 'ask-offline-back': 'ask', 'ask-nomatch': 'ask', 'ask-stopped': 'ask', 'ask-about': 'ask', 'ask-research': 'ask', 'ask-find': 'ask', 'ask-tools': 'ask', 'ask-tool-running': 'ask', 'ask-approve': 'ask', 'ask-tool-denied': 'ask', 'ask-local-streaming': 'ask', 'ask-local': 'ask', 'ask-research-local': 'ask', 'ask-find-local': 'ask', 'ask-find-offline': 'ask' };
const NEEDS_SECRETS = new Set(['vault', 'envs']);

let current = 'notes', secretsOpen = false, unlockReturn = 'vault', lockLeft = 300, lockTick;

function show(id) {
  if (NEEDS_SECRETS.has(id) && !secretsOpen) { unlockReturn = id; id = 'vault-locked'; }
  if (id === 'vault-locked' && secretsOpen) id = unlockReturn;
  closeViewer(true); closeSheet(true); closeDlg(true); closePalette();
  $('#docHead').hidden = $('#docAttach').hidden = true; setFocus(false); closePops(); closeCtx(); clearSel();
  $$('.screen').forEach(s => s.classList.toggle('active', s.id === id));
  const scr = $('#' + id);
  document.body.classList.toggle('chromeless', scr.hasAttribute('data-chromeless'));
  $$('.dock-item').forEach(b => b.toggleAttribute('aria-current', (b.dataset.section || b.dataset.go) === SECTION[id]));
  $$('.dock-item[aria-current]').forEach(b => b.setAttribute('aria-current', 'page'));
  $('#lockTimer').hidden = !secretsOpen;
  $$('.boards button').forEach(b => b.toggleAttribute('aria-current', b.dataset.board === id));
  $('main').scrollTop = 0;
  if (id === 'ask-answer') streamAnswer();
  if (id === 'ask-streaming' || id === 'ask-local-streaming') setThink(false);
  if (id === 'ask-about') setTimeout(() => $('#ask-about textarea').focus({ preventScroll: true }), 30);
  resetPull(); setNoTools(false); setLocalModel(false); setOwn('ready'); setPalette('online');
  if (id === 'locked') { $('#lockedSub').textContent = 'Locked after 15 minutes away.'; $('#lockedHello').hidden = false; }
  current = id;
  requestAnimationFrame(mainScroll.place);
}

/* ---- secrets session: unlocks for 5 minutes, then locks again ---- */
function unlockSecrets() {
  secretsOpen = true; lockLeft = 300; clearInterval(lockTick);
  lockTick = setInterval(() => {
    lockLeft--;
    $('#lockTimer').textContent = `${Math.floor(lockLeft / 60)}:${String(lockLeft % 60).padStart(2, '0')}`;
    if (lockLeft <= 0) { secretsOpen = false; clearInterval(lockTick); if (NEEDS_SECRETS.has(current)) show(current); $('#lockTimer').hidden = true; }
  }, 1000);
}
document.addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target;
  if (f.id === 'connectForm') return connect();
  if (f.dataset.unlock === 'vault') { unlockSecrets(); show(unlockReturn); }
  else if (f.dataset.unlock) show(f.dataset.unlock);
});
function connect() {
  const btn = $('#connectBtn');
  btn.innerHTML = '<span class="spinner"></span>Connecting';
  setTimeout(() => { btn.textContent = 'Connect'; show('notes'); toast('Connected to cache.home.arpa'); }, 900);
}

/* ---- capture bar ---- */
const capture = $('#capture');
function openCapture() { capture.classList.add('open'); $('#captureTitle').focus(); }
function closeCapture(save) {
  if (!capture.classList.contains('open')) return;
  capture.classList.remove('open');
  if (save) toast('Note saved');
}
$('#captureTitle').addEventListener('focus', openCapture);
$('#captureDone').addEventListener('click', () => closeCapture(true));
document.addEventListener('pointerdown', e => { if (!capture.contains(e.target)) closeCapture(false); });

/* ---- note sheet grows out of the clicked note and shrinks back into it ---- */
let sheetFrom = null;
function openSheet(card) {
  sheetFrom = card;
  $('#sheetTitle').textContent = $('h3', card)?.textContent || 'Untitled';
  const body = $('p', card)?.textContent || $$('li', card).map(li => (li.classList.contains('done') ? '☑ ' : '☐ ') + li.textContent).join('\n');
  const tpl = $('#' + card.dataset.sheet)?.content, sb = $('#sheetBody');
  if (tpl) sb.innerHTML = $('[data-part=body]', tpl).innerHTML; else sb.textContent = body;
  sb.classList.toggle('rich', !!tpl);
  $$('#sheet [data-part]').forEach(el => { el.innerHTML = tpl && $(`[data-part=${el.dataset.part}]`, tpl)?.innerHTML || ''; });
  hydrate($('#sheet'));
  const sh = $('#sheet'); if (card.dataset.tint) sh.dataset.tint = card.dataset.tint; else sh.removeAttribute('data-tint');
  const sheet = $('#sheet');
  sheet.hidden = false; $('#scrim').classList.add('show');
  const a = card.getBoundingClientRect(), b = sheet.getBoundingClientRect();
  card.style.visibility = 'hidden';
  sheet.animate([
    { transform: `translate(${a.left - b.left}px,${a.top - b.top}px) scale(${a.width / b.width},${a.height / b.height})`, opacity: .6 },
    { transform: 'none', opacity: 1 }
  ], { duration: 260, easing: EASE });
  if (card === groceries && card.querySelector('.conflict-meta')) setTimeout(splitSheet, 300);
}
// tints live only in the note's ⋯ menu; the sheet mirrors the note it came from
function setTint(t, card = sheetFrom) {
  const sheet = $('#sheet'), apply = el => { if (t) el.dataset.tint = t; else el.removeAttribute('data-tint'); };
  if (card) apply(card);
  if (!sheet.hidden && card === sheetFrom) apply(sheet);
  $$('.ctx [data-tint-set]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.tintSet === t)));
}

/* ---- sync conflict: the open note (or doc) splits into two columns, nothing pops up ---- */
const groceries = $('#notes [data-groceries]'), METAS = {
  on: '<svg><use href="#i-warn"/></svg><span>Edited in two places</span>',
  off: '<span>Reminder · tomorrow 17:00</span>',
};
function markConflict(on) {
  const m = $('.meta', groceries);
  m.classList.toggle('conflict-meta', on); m.innerHTML = on ? METAS.on : METAS.off;
}
function splitSheet() {
  const sheet = $('#sheet'), view = $('.split-view', sheet);
  sheet.classList.add('wide'); view.hidden = false;
  sheet.animate([{ width: '600px', marginLeft: '-300px' }, { width: '920px', marginLeft: '-460px' }], { duration: 260, easing: EASE });
  view.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, delay: 80, easing: EASE, fill: 'backwards' });
}
function togglePick(row) {
  const on = row.getAttribute('aria-checked') !== 'true';
  $$(`.sc-row[data-h="${row.dataset.h}"]`,row.closest('.split-col')).forEach(r => { r.setAttribute('aria-checked', String(on)); r.classList.toggle('off', !on); });
  syncPrimary(row.closest('.split-view, #doc-conflict'));
}
function syncPrimary(scope) {
  const all = $$('.sc-row[data-h]', scope).every(r => r.getAttribute('aria-checked') === 'true');
  $('.split-acts .primary', scope).textContent = all ? 'Keep both changes' : 'Keep selected';
}
function resetPicks() {
  $$('.sc-row[data-h]').forEach(r => { const off = r.textContent === 'Coffee beans'; r.setAttribute('aria-checked', String(!off)); r.classList.toggle('off', off); });
  $$('.split-view, #doc-conflict').forEach(syncPrimary);
}
function resolveConflict(msg) {
  toast(msg);
  if (current === 'doc-conflict') return show('doc');
  markConflict(false);
  const sheet = $('#sheet');
  if (!sheet.classList.contains('wide')) return;
  const done = () => closeSheet();
  sheet.animate([{ width: '920px', marginLeft: '-460px' }, { width: '600px', marginLeft: '-300px' }], { duration: 140, easing: EASE_OUT }).onfinish = () => { sheet.classList.remove('wide'); $('.split-view', sheet).hidden = true; done(); };
}

function closeSheet(instant) {
  const sheet = $('#sheet');
  if (sheet.hidden) return;
  $('#scrim').classList.remove('show');
  const done = () => { sheet.classList.remove('wide'); $('.split-view', sheet).hidden = true; sheet.hidden = true; if (sheetFrom) sheetFrom.style.visibility = ''; sheetFrom = null; };
  if (instant || !sheetFrom) return done();
  const a = sheetFrom.getBoundingClientRect(), b = sheet.getBoundingClientRect();
  sheet.animate([
    { transform: 'none', opacity: 1 },
    { transform: `translate(${a.left - b.left}px,${a.top - b.top}px) scale(${a.width / b.width},${a.height / b.height})`, opacity: .4 }
  ], { duration: 160, easing: EASE_OUT }).onfinish = done;
}
$('#scrim').addEventListener('click', () => closeSheet());

/* ---- palette ---- */
const palette = $('#palette');
function openPalette() { requestAnimationFrame(paletteScroll.place); palette.classList.add('show'); $('#scrim').classList.add('show'); setTimeout(() => $('#paletteInput').select(), 30); }
function closePalette() { if (!palette.classList.contains('show')) return; palette.classList.remove('show'); if ($('#sheet').hidden) $('#scrim').classList.remove('show'); }
$('#scrim').addEventListener('click', closePalette);
function movePalette(d) {
  const rows = $$('.p-row', palette), i = rows.findIndex(r => r.getAttribute('aria-selected') === 'true');
  rows.forEach(r => r.removeAttribute('aria-selected'));
  const n = rows[(i + d + rows.length) % rows.length];
  n.setAttribute('aria-selected', 'true'); n.scrollIntoView({ block: 'nearest' });
}

/* ---- custom scroll: one overlay thumb per scroller ---- */
function customScroll(sc, host, inset = { top: 8, bottom: 8 }) {
  sc.classList.add('cs');
  const rail = Object.assign(document.createElement('div'), { className: 'cs-rail' });
  const thumb = Object.assign(document.createElement('div'), { className: 'cs-thumb' });
  rail.append(thumb); host.append(rail);
  let hideT, drag = null;
  const place = () => {
    const ratio = sc.clientHeight / sc.scrollHeight;
    rail.hidden = ratio >= 1;
    if (rail.hidden) return;
    rail.style.top = (host === document.body ? 0 : sc.offsetTop) + inset.top + 'px';
    rail.style.height = sc.clientHeight - inset.top - inset.bottom + 'px';
    const H = rail.clientHeight, h = Math.max(32, H * ratio), max = sc.scrollHeight - sc.clientHeight;
    thumb.style.height = h + 'px';
    thumb.style.transform = `translateY(${(sc.scrollTop / max) * (H - h)}px)`;
  };
  const wake = () => {
    place(); rail.classList.add('on'); clearTimeout(hideT);
    hideT = setTimeout(() => { if (!drag && !rail.matches(':hover')) rail.classList.remove('on'); }, 900);
  };
  sc.addEventListener('scroll', wake, { passive: true });
  rail.addEventListener('pointerenter', () => { place(); rail.classList.add('on'); clearTimeout(hideT); });
  rail.addEventListener('pointerleave', wake);
  thumb.addEventListener('pointerdown', e => {
    e.preventDefault(); e.stopPropagation();
    drag = { y: e.clientY, s: sc.scrollTop }; thumb.setPointerCapture(e.pointerId); rail.classList.add('drag');
  });
  thumb.addEventListener('pointermove', e => {
    if (!drag) return;
    const room = rail.clientHeight - thumb.offsetHeight;
    sc.scrollTop = drag.s + (e.clientY - drag.y) * (sc.scrollHeight - sc.clientHeight) / room;
  });
  thumb.addEventListener('pointerup', () => { drag = null; rail.classList.remove('drag'); wake(); });
  // click above/below the thumb pages up/down
  rail.addEventListener('pointerdown', e => {
    if (e.target !== rail) return;
    const r = thumb.getBoundingClientRect();
    sc.scrollBy({ top: (e.clientY < r.top ? -.9 : .9) * sc.clientHeight, behavior: 'smooth' });
  });
  new ResizeObserver(place).observe(sc);
  return { place };
}
// main rail starts below the corner so it never fights the window-controls shove
const mainScroll = customScroll($('main'), document.body, { top: 88, bottom: 8 });
$('main').addEventListener('scroll', e => e.target.classList.toggle('scrolled', e.target.scrollTop > 4), { passive: true });
const paletteScroll = customScroll($('.palette-body'), $('#palette'));

/* ---- window controls: shove into the top-right corner, they pop out of it ----
   Same place as every Windows app, so muscle memory works; they just stay hidden until asked.
   Zone: the top edge near the right, or the right edge near the top. Time pinned there fills
   the meter (~0.7 s); pushing up/right fills it faster.
   In Electron the main process can also poll screen.getCursorScreenPoint() for a maximized window. */
const strip = $('#winStrip'), meter = $('#edgeMeter');
const ZONE = 320;
let edge = null, hideT;
function showStrip() { strip.classList.add('show'); resetEdge(); }
function resetEdge() { edge = null; meter.classList.remove('on'); meter.style.transform = 'scaleX(0)'; }
function edgeLoop() {
  if (!edge) return;
  const fill = (performance.now() - edge.t0) / 700 + edge.push / 160;
  meter.style.transform = `scaleX(${Math.min(fill, 1)})`;
  if (fill >= 1) return showStrip();
  requestAnimationFrame(edgeLoop);
}
const inCorner = e => (e.clientY <= 2 && e.clientX >= innerWidth - ZONE) || (e.clientX >= innerWidth - 3 && e.clientY <= 80);
document.addEventListener('pointermove', e => {
  if (strip.classList.contains('show')) {
    const r = strip.getBoundingClientRect();
    const near = e.clientY < r.bottom + 24 && e.clientX > r.left - 24 && e.clientX < r.right + 24;
    clearTimeout(hideT); if (!near) hideT = setTimeout(() => strip.classList.remove('show'), 250);
    return;
  }
  if (inCorner(e)) {
    if (!edge) { edge = { t0: performance.now(), push: 0 }; meter.classList.add('on'); requestAnimationFrame(edgeLoop); }
    edge.push += Math.max(0, -e.movementY) + Math.max(0, e.movementX);
  } else if (edge) resetEdge();
});
document.documentElement.addEventListener('pointerleave', resetEdge);

/* ---- popovers (model, generator): grow from the trigger's nearest corner ---- */
let popTrigger = null;
function openPop(pop, trigger) {
  closePops();
  const r = trigger.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
  const below = innerHeight - r.bottom - 12, above = !pop.hasAttribute('data-below') && (r.top - 12 >= h || r.top > below);
  const left = Math.min(Math.max(pop.hasAttribute('data-left') ? r.left : r.right - w, 12), innerWidth - w - 12);
  pop.style.left = left + 'px';
  pop.style.top = Math.max(12, Math.min(above ? r.top - h - 8 : r.bottom + 8, innerHeight - h - 12)) + 'px';
  pop.style.transformOrigin = `${r.left + r.width / 2 - left}px ${above ? '100%' : '0'}`;
  if (pop.id === 'genPop') $('#genUse').textContent = dlg?.id === 'pwSheet' ? 'Use' : 'Use for GitHub';
  pop.classList.add('show'); trigger.setAttribute('aria-expanded', 'true'); popTrigger = trigger;
}
function closePops() {
  $$('.pop.show').forEach(p => p.classList.remove('show'));
  $('#fmtTip').classList.remove('show');
  popTrigger?.setAttribute('aria-expanded', 'false'); popTrigger = null;
}
document.addEventListener('pointerdown', e => {
  if (!e.target.closest('.pop, [data-model-pop], [data-gen-pop], [data-qr-pop], [data-save-pop], [data-ws-pop]')) closePops();
  if (!e.target.closest('.ctx')) closeCtx();
});

/* ---- small sheets: grow from the trigger, leave faster than they arrive ---- */
let dlg = null, dlgFrom = null, offlinePrev = $('#offlineSel').value;
const WEAK_BELOW = 12;
function showMatch(force) {
  const bad = $('#newPw').value !== $('#newPw2').value;
  $('#matchLine').hidden = !(bad && (force || $('#newPw2').dataset.touched));
  return !bad;
}
function showWeak() { $('#weakLine').hidden = $('#newPw').value.length >= WEAK_BELOW; }
function dlgShift(from, el) {
  const a = from.getBoundingClientRect(), b = el.getBoundingClientRect();
  return `translate(${a.left + a.width / 2 - b.left - b.width / 2}px,${a.top + a.height / 2 - b.top - b.height / 2}px) scale(.4)`;
}
/** The Add a server sheet swaps its body for the locked board while secrets are closed. */
function addUnlock(on) {
  const s = $('#mcpAddSheet');
  s.dataset.step = on ? 'unlock' : '';
  $$(':scope > :not(h2):not(#mcpAddLock)', s).forEach(e => { e.style.display = on ? 'none' : ''; });
  $('#mcpAddLock').hidden = !on;
}
function openDlg(el, from) {
  closeDlg(true); closePops();
  dlg = el; dlgFrom = from; el.hidden = false; $('#scrim').classList.add('show');
  if (el.id === 'mcpAddSheet') { addUnlock(false); $$('input', el).forEach(i => { i.value = ''; i.type = i.id === 'mcpToken' ? 'password' : 'text'; }); $('#mcpAddrErr').hidden = true; $$('[data-eye] use', el).forEach(u => u.setAttribute('href', '#i-eye')); }
  if (el.id === 'pwSheet') { $$('input', el).forEach(i => { i.type = 'password'; }); $$('[data-eye] use', el).forEach(u => u.setAttribute('href', '#i-eye')); showWeak(); delete $('#newPw2').dataset.touched; showMatch(); }
  el.animate([{ transform: dlgShift(from, el), opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 220, easing: EASE });
  $('input', el)?.focus({ preventScroll: true });
}
function closeDlg(instant, ok) {
  if (!dlg) return;
  const el = dlg, from = dlgFrom;
  if (el.id === 'confirmSheet') { if (ok) offlinePrev = $('#offlineSel').value; else $('#offlineSel').value = offlinePrev; }
  dlg = dlgFrom = null;
  if ($('#sheet').hidden && !palette.classList.contains('show')) $('#scrim').classList.remove('show');
  if (instant) { el.hidden = true; return; }
  el.animate([{ transform: 'none', opacity: 1 }, { transform: dlgShift(from, el), opacity: 0 }], { duration: 140, easing: EASE_OUT }).onfinish = () => { el.hidden = true; };
}
$('#scrim').addEventListener('click', () => closeDlg());
$('#offlineSel').addEventListener('change', e => openDlg($('#confirmSheet'), e.target));
$('#newPw').addEventListener('input', () => { showWeak(); showMatch(); });
$('#newPw2').addEventListener('input', () => showMatch());
$('#newPw2').addEventListener('blur', () => { $('#newPw2').dataset.touched = '1'; showMatch(); });

/* ---- ask modes ---- */
const MODE = {
  ask: ['Ask answers from your notes and docs, with sources.', 'ask-answer'],
  research: ['Research works in steps — your notes, the web, your tools — and ends in a write-up you can keep.', 'ask-research'],
  find: ['Find only points you to notes and docs. Nothing gets written.', 'ask-find'],
};
let mode = 'ask';
function setMode(m) {
  mode = m;
  $$('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === m)));
  $$('.mode-hint').forEach(h => { h.textContent = MODE[m][0]; });
}

/* ---- password generator ---- */
const WORDS = 'amber anchor arcade basil beacon cactus canyon cedar cobalt comet copper coral cricket dune ember falcon fern fjord garnet glacier harbor hazel indigo jasper juniper kettle lantern lemon maple marble meadow nectar nickel oasis orbit otter pebble pepper prism quartz quill raven saffron sierra slate sparrow spruce tango thistle timber tulip velvet walnut willow zephyr'.split(' ');
const genState = { type: 'chars', len: 18 };
function rand(n) { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; }
function generate() {
  const opts = $$('[data-gen-opt]').map(s => s.getAttribute('aria-checked') === 'true');
  let pool = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ', out = '', bits;
  if (genState.type === 'chars') {
    if (!opts[2]) pool += 'lIO';
    if (opts[0]) pool += opts[2] ? '23456789' : '0123456789';
    if (opts[1]) pool += '!#$%&*+-=?@^_~';
    for (let i = 0; i < genState.len; i++) out += pool[rand(pool.length)];
    bits = genState.len * Math.log2(pool.length);
  } else if (genState.type === 'words') {
    out = Array.from({ length: genState.len }, () => WORDS[rand(WORDS.length)]).join('-') + '-' + rand(100);
    bits = genState.len * 12.9; // shipped list would be the 7,776-word EFF list
  } else {
    for (let i = 0; i < genState.len; i++) out += rand(10);
    bits = genState.len * Math.log2(10);
  }
  $('#genValue').textContent = out;
  const label = bits < 40 ? 'Weak' : bits < 60 ? 'Fair' : bits < 80 ? 'Strong' : 'Very strong';
  $('#genStrength').innerHTML = `<span class="bar"><i style="width:${Math.min(bits / 128, 1) * 100}%;${bits < 60 ? 'background:var(--warn)' : ''}"></i></span>${label} · ~${Math.round(bits)} bits`;
}
function setGenType(type) {
  genState.type = type;
  const range = $('#genLen'), cfg = { chars: [6, 64, 18], words: [3, 10, 5], pin: [4, 12, 6] }[type];
  [range.min, range.max, range.value] = cfg; genState.len = cfg[2];
  $('#genLenOut').textContent = cfg[2];
  $$('[data-gen-only]').forEach(r => r.hidden = r.dataset.genOnly !== type);
  $$('#genType button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.gen === type)));
  generate();
}
$('#genLen').addEventListener('input', e => { genState.len = +e.target.value; $('#genLenOut').textContent = e.target.value; generate(); });
$('#genAgain').addEventListener('click', generate);
$('#genUse').addEventListener('click', () => {
  if (dlg?.id === 'pwSheet') { $('#newPw').value = $('#genValue').textContent; showWeak(); closePops(); return; }
  $('#pw').dataset.secret = $('#genValue').textContent; closePops();
  toast('New password saved for GitHub · the old one stays in history', 4);
});

/* ---- right-click menu ---- */
const ctx = $('#ctx');
const MENUS = {
  note: n => [[$('h3', n)?.textContent || 'Note'], ['i-note', 'Open', 'Enter', () => openSheet(n)], ['i-pin', 'Pin', 'P', 'Pinned'], ['i-copy', 'Copy text', 'Ctrl C', 'Note copied'], ['i-doc', 'Make it a doc', '', () => show('doc')], ['i-tag', 'Add tag…', 'T'], ['i-clock', 'Remind me…', 'R'], ['i-workspace', 'Move to…', '', () => openMove(n)], 0, ['i-archive', 'Archive', 'E', 'Archived'], ['i-trash', 'Delete', 'Del', 'Moved to trash · 30 days to undo', 'danger']],
  noteMore: n => [[$('h3', n)?.textContent || 'Note'], ['tints', n], 0, ['i-pin', 'Pin', 'P', 'Pinned'], ['i-clock', 'Remind me…', 'R'], ['i-tag', 'Add tag…', 'T'], ['i-doc', 'Make it a doc', '', () => show('doc')], ['i-copy', 'Copy text', 'Ctrl C', 'Note copied'], ['i-workspace', 'Move to…', '', () => openMove(n)], 0, ['i-archive', 'Archive', 'E', 'Archived'], ['i-trash', 'Delete', 'Del', 'Moved to trash · 30 days to undo', 'danger']],
  login: r => [[$('.t', r)?.textContent || 'Login'], ['i-copy', 'Copy username', 'Ctrl B', 'Username copied'], ['i-key', 'Copy password', 'Ctrl C', 'Password copied · clears in 30 s'], ['i-clock', 'Copy one-time code', 'Ctrl T', 'Code copied'], ['i-globe', 'Open website', ''], 0, ['i-dice', 'Generate new password', '', t => openPop($('#genPop'), t)], ['i-edit', 'Edit', ''], 0, ['i-trash', 'Delete', 'Del', 'Moved to trash · 30 days to undo', 'danger']],
  env: l => [[$('.k', l)?.textContent || 'Key'], ['i-copy', 'Copy value', 'Ctrl C', 'Value copied · clears in 30 s'], ['i-env', 'Copy as KEY=value', '', 'Line copied · clears in 30 s'], ['i-eye', 'Show value', 'Space'], ['i-edit', 'Rename key', 'F2'], 0, ['i-trash', 'Delete', 'Del', 'Key removed', 'danger']],
  chat: r => [[$('.t', r).textContent], ['i-edit', 'Rename', 'F2', () => renameChat(r)], 0, ['i-trash', 'Delete', 'Del', () => { r.remove(); toast('Chat deleted'); }, 'danger']],
  text: () => [['i-cut', 'Cut', 'Ctrl X'], ['i-copy', 'Copy', 'Ctrl C', 'Copied'], ['i-paste', 'Paste', 'Ctrl V'], ['i-paste', 'Paste as plain text', 'Ctrl Shift V'], 0, ['i-ask', 'Ask about this', '', () => askAbout('About the selected text')], ['i-list', 'Turn into checklist', ''], ['i-link', 'Link to a note…', '[[']],
  move: n => [[`Move “${$('h3', n)?.textContent || 'Note'}” to`], ...moveTree(), 0, ['i-plus', 'New workspace…', '', () => openWsSheet('new', null, n)], ['i-folder', 'New folder…', '', () => openWsSheet('fnew', null, n)]],
  fold: p => [[p.dataset.name || 'Folder'], ['i-edit', 'Rename', 'F2', () => openWsSheet('frename', p)], 0, ['i-trash', 'Delete…', 'Del', () => openFoldDel(p), 'danger']],
  ws: row => [[$('.grow', row).textContent || 'Workspace'], ['i-edit', 'Rename', 'F2', () => openWsSheet('rename', row)], ...(row.hasAttribute('data-main') ? [] : [0, ['i-trash', 'Delete…', 'Del', () => openWsDel(row), 'danger']])], // Main can be renamed, never deleted
  img: fig => { const at = placeOf(fig); return [['i-check', 'Header', '', () => placeImg(fig, 'head'), '', at === 'head'], ['i-check', 'In the text', '', () => placeImg(fig, 'text'), '', at === 'text'], ['i-check', 'Attachments', '', () => placeImg(fig, 'attach'), '', at === 'attach'], ['i-edit', 'Caption…', '', () => editCaption(fig)], ['i-download', 'Save original', ''], 0, ['i-trash', 'Remove', 'Del', () => removeImg(fig), 'danger']]; },
  page: () => [['i-plus', 'New note', 'N', () => { show('notes'); openCapture(); }], ['i-doc', 'New doc', 'D', () => show('doc')], ['i-folder', 'New folder…', '', () => { show('notes'); openWsSheet('fnew'); }], ['i-paste', 'Paste as new note', 'Ctrl Shift V', 'Note created from clipboard'], 0, ['i-search', 'Search or ask', MOD_K, () => openPalette()], ['i-lock', 'Lock now', 'L', () => show('locked')], ['i-settings', 'Settings', 'Ctrl ,', () => show('settings')]],
};
function menuFor(t) {
  const wsRow = t.closest('#wsPop [role=radio]'); if (wsRow) return MENUS.ws(wsRow);
  const fold = t.closest('.fold'); if (fold) return MENUS.fold(fold);
  if (t.closest('.viewer-stage')) return MENUS.img(vList[vAt]);
  const img = t.closest('#sheet .img, #doc .img'); if (img && !t.closest('figcaption')) return MENUS.img(img);
  if (t.closest('input, textarea, [contenteditable]') || String(getSelection())) return MENUS.text();
  const chat = t.closest('[data-chat]'); if (chat) return MENUS.chat(chat);
  const note = t.closest('.note'); if (note) return MENUS.note(note);
  const login = t.closest('#vault .row, #vault .f'); if (login) return MENUS.login(login.closest('.row') || $('#vault .row[aria-selected=true]'));
  const env = t.closest('.env-line:not(.comment)'); if (env) return MENUS.env(env);
  return MENUS.page();
}
function openCtx(items, x, y) {
  ctx.innerHTML = '';
  items.forEach(it => {
    if (!it) return ctx.append(Object.assign(document.createElement('hr')));
    if (it.length === 1) return ctx.append(Object.assign(document.createElement('p'), { className: 'ctx-head', textContent: it[0] }));
    if (it[0] === 'tints') return ctx.append(tintRow(it[1]));
    const [icon, label, key, act, cls, checked] = it, b = document.createElement('button');
    b.setAttribute('role', checked === undefined ? 'menuitem' : 'menuitemradio'); if (cls) b.className = cls;
    if (checked !== undefined) b.setAttribute('aria-checked', String(checked));
    b.innerHTML = `<svg><use href="#${icon}"/></svg><span>${label}</span>${key ? `<kbd>${key}</kbd>` : ''}`;
    b.onclick = () => { closeCtx(); typeof act === 'function' ? act(b) : act && toast(act, act.includes('30 s') ? 30 : 3); };
    ctx.append(b);
  });
  const w = ctx.offsetWidth, h = ctx.offsetHeight, flipX = x + w > innerWidth - 8, flipY = y + h > innerHeight - 8;
  ctx.style.left = (flipX ? x - w : x) + 'px'; ctx.style.top = (flipY ? y - h : y) + 'px';
  ctx.style.transformOrigin = `${flipX ? '100%' : '0'} ${flipY ? '100%' : '0'}`;
  ctx.classList.add('show'); ctx.querySelector('button')?.focus({ preventScroll: true });
}
function tintRow(card) {
  const row = document.createElement('div'), cur = card.dataset.tint || '';
  row.className = 'ctx-tints';
  row.innerHTML = '<span>Tint</span><div class="tints" role="radiogroup" aria-label="Tint">' +
    [['', 'None'], ['sand', 'Sand'], ['sage', 'Sage'], ['slate', 'Slate'], ['clay', 'Clay'], ['mist', 'Mist']]
      .map(([v, l]) => `<button data-tint-set="${v}" title="${l}" aria-checked="${v === cur}"></button>`).join('') + '</div>';
  row.addEventListener('click', e => { const b = e.target.closest('[data-tint-set]'); if (b) { e.stopPropagation(); setTint(b.dataset.tintSet, card); } });
  return row;
}
function closeCtx() { ctx.classList.remove('show'); }
document.addEventListener('contextmenu', e => {
  if (e.target.closest('.boards')) return;
  e.preventDefault(); if (!e.target.closest('#wsPop')) closePops();
  openCtx(menuFor(e.target), e.clientX, e.clientY);
});
$('main').addEventListener('scroll', closeCtx);

/* ---- format bar: grows from a selection in a doc, hides while typing ---- */
const fmtPop = $('#fmtPop'), fmtTip = $('#fmtTip'), prose = $('#doc .prose');
// a static board cannot hold a real selection, so the words are wrapped in .sel
function fakeSel(bold) {
  const p = $$('p', prose)[1]; p.dataset.orig ??= p.innerHTML;
  p.innerHTML = p.dataset.orig.replace('terminates TLS', `<span class="sel">${bold ? '<strong>terminates TLS</strong>' : 'terminates TLS'}</span>`);
  return $('.sel', p);
}
function clearSel() { $$('p[data-orig]', prose).forEach(p => { p.innerHTML = p.dataset.orig; }); }
const fmtSet = on => $$('[data-fmt]', fmtPop).forEach(b => { b.classList.remove('hov'); b.setAttribute('aria-pressed', String(on.includes(b.dataset.fmt))); });
function fmtTipFor(btn) {
  fmtTip.innerHTML = `<span>${btn.dataset.tip}</span>${btn.dataset.keys ? `<kbd>${MOD} ${btn.dataset.keys}</kbd>` : ''}`;
  const r = btn.getBoundingClientRect(), p = fmtPop.getBoundingClientRect();
  fmtTip.style.left = Math.max(8, r.left + r.width / 2 - fmtTip.offsetWidth / 2) + 'px';
  fmtTip.style.top = p.top - fmtTip.offsetHeight - 6 + 'px';
  fmtTip.classList.add('show');
}
function fmtApply(cmd) {
  if (cmd === 'link') { fmtPop.classList.add('linking'); return $('input', fmtPop).focus(); }
  if (cmd === 'code') document.execCommand('insertHTML', false, `<code>${getSelection()}</code>`);
  else document.execCommand(cmd === 'strike' ? 'strikeThrough' : cmd);
  closePops();
}
prose.addEventListener('mouseup', () => setTimeout(() => {
  const s = getSelection(); if (!s.rangeCount || s.isCollapsed || !prose.contains(s.anchorNode)) return;
  const r = s.getRangeAt(0);
  fmtPop.classList.remove('linking');
  fmtSet(['bold', 'italic'].filter(c => document.queryCommandState(c)).concat(document.queryCommandState('strikeThrough') ? 'strike' : []));
  openPop(fmtPop, { getBoundingClientRect: () => r.getBoundingClientRect(), setAttribute() {} });
}));
prose.addEventListener('keydown', e => { if (fmtPop.classList.contains('show') && e.key.length === 1 && !e.ctrlKey && !e.metaKey) closePops(); });
fmtPop.addEventListener('mousedown', e => { if (!e.target.closest('.fmt-link')) e.preventDefault(); }); // the bar never takes the selection away
fmtPop.addEventListener('pointerover', e => { const b = e.target.closest('[data-tip]'); if (b) fmtTipFor(b); else fmtTip.classList.remove('show'); });
fmtPop.addEventListener('pointerleave', () => fmtTip.classList.remove('show'));

/* ---- workspaces: the switcher leads the tag row, a popover, dialogs; notes move from their menus ---- */
const wsNames = () => $$('#wsPop [role=radio] .grow').map(r => r.textContent);
let wsEmpty = false;
function setWs(name, empty = false) {
  $('#wsName').textContent = name; wsEmpty = empty;
  $$('#wsPop [role=radio]').forEach(r => r.setAttribute('aria-checked', String($('.grow', r).textContent === name)));
  foldPath = []; renderFold();
}
let wsMode, wsRow, wsCard;
function openWsSheet(mode, row, card) {
  wsMode = mode; wsRow = row; wsCard = card;
  const f = mode[0] === 'f', fresh = mode.endsWith('new'), title = `${fresh ? 'New' : 'Rename'} ${f ? 'folder' : 'workspace'}`;
  $('#wsTitle').textContent = title; $('#wsSheet').setAttribute('aria-label', title);
  $('#wsOk').textContent = fresh ? 'Create' : 'Rename';
  $('#wsInput').placeholder = f ? 'Maths' : 'Matro release';
  $('#wsInput').value = fresh ? '' : f ? row.dataset.name : $('.grow', row).textContent;
  openDlg($('#wsSheet'), $('[data-ws-pop]'));
}
function wsDone() {
  const name = $('#wsInput').value.trim(); // an empty name is allowed and stays empty
  if (wsMode[0] === 'f') {
    if (wsMode === 'frename') wsRow._node.n = name; else if (wsCard) toast(name ? `Moved to ${name}` : 'Moved'); else foldAt().push({ n: name, c: 0, k: [] });
    renderFold(); return closeDlg(false, true);
  }
  const cur = $('#wsName').textContent, empty = $('#notes .page').classList.contains('is-empty');
  if (wsMode === 'rename') {
    const was = $('.grow', wsRow).textContent; $('.grow', wsRow).textContent = name;
    setWs(was === cur ? name : cur, empty);
  } else {
    const row = document.createElement('button');
    row.className = 'p-row'; row.setAttribute('role', 'radio');
    row.innerHTML = '<span class="radio"></span><span class="grow"></span><span class="s">0</span>';
    $('.grow', row).textContent = name; $('#wsPop .pop-list').append(row);
    if (wsCard) toast(name ? `Moved to ${name}` : 'Moved'); else setWs(name, true);
  }
  closeDlg(false, true);
}
// deleting asks every time: its notes and docs go to Main, or to the trash with it
function openWsDel(row) {
  wsRow = row;
  if ($('.s', row).textContent === '0') { // an empty workspace goes at once, no question
    const wasCur = row.getAttribute('aria-checked') === 'true';
    row.remove(); if (wasCur) setWs($('[data-main] .grow').textContent);
    return toast('Workspace deleted');
  }
  const name = $('.grow', row).textContent, main = $('[data-main] .grow').textContent;
  $('#wsDelTitle').textContent = name ? `Delete “${name}”?` : 'Delete this workspace?';
  $('#wsDelSub').textContent = `${$('.s', row).textContent} notes and docs are in it. What should happen to them?`;
  $('#wsDelSheet .grow').textContent = `Move them to ${main}`;
  $$('#wsDelSheet [role=radio]').forEach((r, i) => r.setAttribute('aria-checked', String(i === 0)));
  openDlg($('#wsDelSheet'), $('[data-ws-pop]'));
}
function wsDelDone() {
  const move = $('#wsDelSheet [role=radio]').getAttribute('aria-checked') === 'true', n = $('.s', wsRow).textContent;
  const wasCur = wsRow.getAttribute('aria-checked') === 'true', main = $('[data-main] .grow').textContent;
  wsRow.remove(); if (wasCur) setWs(main);
  closeDlg(false, true);
  toast(move ? `Workspace deleted · ${n} moved to ${main}` : 'Workspace deleted · 30 days to undo');
}
/* ---- folders: pills under the switcher, the path in the switcher, Move to… as a tree ---- */
const TREE0 = { School: [
  { n: 'Maths', c: 12, k: [{ n: 'Algebra', c: 5, k: [{ n: 'Homework', c: 2, k: [] }] }, { n: 'Geometry', c: 3, k: [] }] },
  { n: 'Physics', c: 4, k: [] }, { n: 'History', c: 9, k: [] }] };
let TREE = structuredClone(TREE0), foldPath = [];
const foldAt = () => foldPath.reduce((l, n) => l.find(f => f.n === n).k, TREE[$('#wsName').textContent] || []);
const foldNode = () => foldPath.reduce((r, n) => (r.k || r).find(f => f.n === n), { k: TREE[$('#wsName').textContent] || [] });
const mk = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls, textContent: text });
function renderFold() {
  const ws = $('#wsName').textContent, list = foldAt(), deep = foldPath.length, page = $('#notes .page'), row = $('#foldRow');
  // the levels above are buttons that go to that level; a deep path keeps the first and the last: School › … › Homework
  const up = deep ? [[ws, 0], ...(deep > 2 ? [['…', deep - 1]] : foldPath.slice(0, -1).map((n, i) => [n, i + 1]))] : [];
  $('#wsCrumbs').replaceChildren(...up.flatMap(([n, u]) => { const b = mk('button', 'crumb-up', n); b.dataset.up = u; return [b, mk('i', '', '›')]; }));
  $('#wsPath').replaceChildren(...(deep ? [mk('span', 'last', foldPath[deep - 1])] : []));
  $('.ws-btn').classList.toggle('in-fold', deep > 0);
  $('.fold-back').hidden = !deep; document.body.classList.toggle('in-fold', deep > 0);
  row.replaceChildren(...list.map(f => {
    const b = mk('button', 'fold'); b.dataset.name = f.n; b._node = f; b.append(mk('span', 'n', f.n), mk('span', 's', f.c)); b.title = f.n; return b;
  }));
  row.hidden = !list.length; // no subfolders: no row, the page looks as before
  row.classList.toggle('over', row.scrollWidth > row.clientWidth + 1);
  page.classList.toggle('school', ws === 'School'); page.classList.toggle('at-top', ws === 'School' && !deep);
  page.classList.toggle('is-empty', deep ? foldNode().c === 0 : wsEmpty);
}
function moveTree() { // workspaces with their folders, every level, current place dimmed
  const here = $('#wsName').textContent, out = [];
  const walk = (ws, list, path) => list.forEach(f => { const p = [...path, f.n]; out.push(['i-folder', f.n, f.c, `Moved to ${f.n}`, `lvl${p.length}` + (ws === here && p.join('/') === foldPath.join('/') ? ' cur' : '')]); walk(ws, f.k, p); });
  $$('#wsPop [role=radio]').forEach(r => {
    const w = $('.grow', r).textContent;
    out.push(['i-workspace', w, $('.s', r).textContent, w ? `Moved to ${w}` : 'Moved', w === here && !foldPath.length ? 'cur' : '']);
    walk(w, TREE[w] || [], []);
  });
  return out;
}
let foldRow;
function openFoldDel(pill) {
  foldRow = pill; const n = pill._node, parent = foldPath.length ? foldPath[foldPath.length - 1] : $('#wsName').textContent;
  if (!n.c && !n.k.length) { // an empty folder goes at once, no question
    foldAt().splice(foldAt().indexOf(n), 1); renderFold(); return toast('Folder deleted');
  }
  const k = n.k.length; // the folders directly in it
  $('#foldDelTitle').textContent = n.n ? `Delete “${n.n}”?` : 'Delete this folder?';
  $('#foldDelSub').textContent = `${n.c} notes and docs are in it${k ? ` and its ${k} folder${k > 1 ? 's' : ''}` : ''}. What should happen to them?`;
  $('#foldDelSheet .grow').textContent = `Move them up to ${parent}`;
  $$('#foldDelSheet [role=radio]').forEach((r, i) => r.setAttribute('aria-checked', String(i === 0)));
  openDlg($('#foldDelSheet'), $('[data-ws-pop]'));
}
function foldDelDone() {
  const n = foldRow._node, up = $('#foldDelSheet [role=radio]').getAttribute('aria-checked') === 'true', to = $('#foldDelSheet .grow').textContent.slice(16);
  foldAt().splice(foldAt().indexOf(n), 1); renderFold(); closeDlg(false, true);
  toast(up ? `Folder deleted · ${n.c} moved up to ${to}` : 'Folder deleted · 30 days to undo');
}
// search scope: the palette and the Ask model popover share it; "All" shows workspace names on results
const askScopeText = m => `Ask across the notes and docs in ${m === 'all' ? 'every workspace' : m === 'folder' ? foldPath[foldPath.length - 1] : $('#wsName').textContent || 'this workspace'}. Answers point back to where they came from.`;
function setScope(v) {
  const m = v === true ? 'all' : v === false ? 'this' : v;
  $$('[data-scope-seg] button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.scope === m)));
  $('#palette').classList.toggle('scope-all', m === 'all');
  $$('[data-ask-scope]').forEach(p => { p.textContent = askScopeText(m); });
}
function openMove(card) {
  const r = (card.querySelector('[data-note-more]') || $('#sheet [data-note-more]')).getBoundingClientRect();
  openCtx(MENUS.move(card), r.left, r.bottom + 4);
}

/* ---- focus mode ---- */
function setFocus(on) { document.body.classList.toggle('focus', on); }
$('#focusBtn').addEventListener('click', () => setFocus(true));

/* ---- ask: answer arrives paragraph by paragraph ---- */
function streamAnswer() {
  $$('#answer p, #ask-answer .sources, #ask-answer .answer-acts').forEach((p, i) => p.animate(
    [{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }],
    { duration: 320, delay: 250 + i * 260, easing: EASE, fill: 'backwards' }));
}

/* ---- ask: saved chats, thinking fold, context line, model pull ---- */
function renameChat(r) {
  const t = $('.t', r), input = Object.assign(document.createElement('input'), { className: 'bare-input t', value: t.textContent });
  input.setAttribute('aria-label', 'Chat name');
  t.replaceWith(input); input.focus(); input.select();
  input.addEventListener('blur', () => { t.textContent = input.value.trim() || t.textContent; input.replaceWith(t); }, { once: true });
  input.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === 'Escape') input.blur(); });
}
function setThink(open) {
  $('.screen.active [data-think]').setAttribute('aria-expanded', String(open));
  $('.screen.active .think').hidden = !open;
}
function askAbout(label) {
  $('#askAboutLabel').textContent = label; $('#ask-about .ask-ctx').hidden = false;
  show('ask-about');
}
const PULL_ICON = '<svg><use href="#i-download"/></svg>';
function setPull(state) {
  const old = $('#pullRow'), row = document.createElement(state === 'idle' ? 'button' : 'div');
  row.id = 'pullRow'; row.className = 'p-row dim';
  if (state === 'idle') { row.dataset.pull = ''; row.innerHTML = PULL_ICON + '<span class="grow">Pull another model…</span>'; }
  else {
    row.innerHTML = PULL_ICON + '<input class="bare-input mono" placeholder="Model name, e.g. llama3.2:3b" spellcheck="false" aria-label="Model name">';
    const input = $('input', row);
    input.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Enter' && input.value.trim()) { showPulling(input.value.trim()); setPull('idle'); }
      if (e.key === 'Escape') setPull('idle');
    });
    input.addEventListener('blur', () => { if (!input.value.trim() && row.isConnected) setPull('idle'); });
  }
  old.replaceWith(row);
  if (state === 'input') $('input', row).focus();
}
function showPulling(name) {
  $('#pullingRow')?.remove();
  const row = document.createElement('div');
  row.id = 'pullingRow'; row.className = 'p-row pulling';
  row.innerHTML = `${PULL_ICON}<span class="grow"></span><span class="s">Pulling · 42%</span><span class="pull-bar"><i style="width:42%"></i></span>`;
  $('.grow', row).textContent = name;
  $('#pullRow').before(row);
}
function resetPull() { $('#pullingRow')?.remove(); if (!$('#pullRow').hasAttribute('data-pull')) setPull('idle'); }

/* ---- toast ---- */
let toastTimer;
function toast(text, seconds = 3, plain = false) {
  const t = $('#toast'); t.classList.toggle('plain', plain);
  $('#toastText').textContent = text;
  t.style.setProperty('--dur', seconds + 's');
  t.classList.remove('show'); void t.offsetWidth; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), seconds * 1000);
}

/* ---- theme ---- */
function setTheme(mode) {
  const light = mode === 'light' || (mode === 'system' && matchMedia('(prefers-color-scheme: light)').matches);
  document.documentElement.dataset.theme = light ? 'light' : 'dark';
  $$('[data-theme-set]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.themeSet === mode)));
}

/* ---- tools: a model without tool support dims the Tools block ---- */
function setNoTools(off) {
  const pop = $('#modelPop');
  pop.classList.toggle('no-tools', off); $('#toolsNote').hidden = !off;
  $$('.pop-set .switch', pop).forEach(sw => { if (sw.getAttribute('aria-label') !== 'Web access') sw.disabled = off || sw.getAttribute('aria-label') === 'nas-tools'; });
  $$('.pop-list:not(#localList) [role=radio]', pop).forEach(r => r.setAttribute('aria-checked', String(off ? r.textContent.startsWith('deepseek') : r.textContent.startsWith('qwen'))));
}

/* ---- offline AI: Ollama on this computer (Settings rows) ---- */
const OWN = {
  ready:       { on: true, addr: 'ok',  hint: false, chat: true,  search: 'ready',   s: 'embeddinggemma · 412 notes ready offline' },
  off:         { on: false },
  unreachable: { on: true, addr: 'off', hint: true,  chat: false, search: null },
  nomodel:     { on: true, addr: 'ok',  hint: false, chat: true,  search: 'pull',    s: "embeddinggemma isn't on this computer. Meaning search needs it." },
  pulling:     { on: true, addr: 'ok',  hint: false, chat: true,  search: 'pulling', s: 'Pulling embeddinggemma · 42%' },
  syncing:     { on: true, addr: 'ok',  hint: false, chat: true,  search: 'ready',   s: 'Getting notes ready offline · 120 of 412' },
};
function setOwn(state) {
  const o = OWN[state];
  $('#ownSwitch').setAttribute('aria-checked', String(o.on));
  $('#ownSub').textContent = o.on ? 'Answers and meaning search while your server is away.' : 'Answers and meaning search while your server is away. Only this computer uses it.';
  $$('.set.sub').forEach(r => { r.hidden = !o.on; });
  if (!o.on) return;
  const st = $('#ownStatus'); st.classList.toggle('off', o.addr === 'off'); st.textContent = o.addr === 'off' ? 'Not reachable' : 'Running';
  $('#ownHint').hidden = !o.hint; $('#ownChat').disabled = !o.chat;
  const sr = $('#ownSearch'); sr.hidden = !o.search; if (!o.search) return;
  $('#ownSearchS').textContent = o.s; $('#ownPull').hidden = o.search !== 'pull'; $('#ownBar').hidden = o.search !== 'pulling';
  sr.classList.toggle('pulling', o.search === 'pulling');
}

/* ---- offline AI: model popover lists this computer's models; web and tools need the server ---- */
function setLocalModel(on) {
  const pop = $('#modelPop'), web = $('.pop-set:has([aria-label="Web access"])', pop);
  pop.classList.toggle('local', on);
  $('#modelList').hidden = on; $('#localList').hidden = !on;
  $('.pop-label', pop).textContent = on ? 'On this computer' : 'Model';
  $('.s', web).textContent = on ? 'Needs your server' : 'via SearXNG';
  web.classList.toggle('off', on);
  $('#toolsNote').textContent = on ? 'Needs your server' : "This model can't use tools.";
  $('#toolsNote').hidden = !on; pop.classList.toggle('no-tools', on);
  $$('.pop-set .switch', pop).forEach(sw => { if (on) sw.disabled = true; else if (sw.getAttribute('aria-label') === 'Web access') sw.disabled = false; });
  if (!on) setNoTools(false);
}

/* ---- offline AI: palette without the server ---- */
const palBody = $('.palette-body'), palFoot = $('.palette-foot'), PAL_ONLINE = palBody.innerHTML, PAL_FOOT = palFoot.innerHTML;
const palWordRows = `<p class="label">Notes</p>
    <button class="p-row" aria-selected="true" data-open-from-palette><svg><use href="#i-note"/></svg><span class="grow"><mark>NAS</mark></span><span class="s">#homelab · pinned<span class="wsl"> · Main</span></span></button>
    <button class="p-row"><svg><use href="#i-note"/></svg><span class="grow"><mark>NAS</mark> disks</span><span class="s">1mo<span class="wsl"> · Main</span></span></button>
    <button class="p-row" data-go="doc"><svg><use href="#i-doc"/></svg><span class="grow">Self-hosting Supabase <span class="s">— backups with pg_dump to the <mark>NAS</mark></span></span><span class="s">doc<span class="wsl"> · Main</span></span></button>`;
const palMeaningRow = '<button class="p-row"><svg><use href="#i-note"/></svg><span class="grow">Disk models for the storage box</span><span class="s">1mo</span></button>';
const palActionRows = `<p class="label">Actions</p>
    <button class="p-row"><svg><use href="#i-plus"/></svg><span class="grow">New note</span><kbd>N</kbd></button>
    <button class="p-row" data-go="doc"><svg><use href="#i-doc"/></svg><span class="grow">New doc</span><kbd>D</kbd></button>
    <button class="p-row" data-go="locked"><svg><use href="#i-lock"/></svg><span class="grow">Lock now</span><kbd>L</kbd></button>`;
const PAL_NOTE = { offline: 'Offline · exact words', local: 'Offline · by meaning on this computer' };
const palAskRow = to => `<p class="label">Ask</p>
    <button class="p-row" data-go="${to}"><svg><use href="#i-ask"/></svg><span class="grow">Ask your notes: "nas"</span><kbd>Tab</kbd></button>`;
function setPalette(state) {
  palBody.innerHTML = state === 'online' ? PAL_ONLINE : palWordRows + (state === 'local' ? palMeaningRow : '') + palActionRows + palAskRow(state === 'local' ? 'ask-local-streaming' : 'ask-offline');
  palFoot.innerHTML = PAL_FOOT + (state === 'online' ? '' : `<span class="offline">${PAL_NOTE[state]}</span>`);
  requestAnimationFrame(paletteScroll.place);
}

/* ---- images: one figure per image; header, text or attachments decide how it looks ---- */
const RM = matchMedia('(prefers-reduced-motion: reduce)');
function hydrate(root) {
  $$('.img', root).forEach(fig => {
    if ($('.pic', fig)) return;
    fig.style.setProperty('--ar', fig.dataset.ar || 1.6);
    const st = fig.dataset.state, pic = document.createElement('div');
    pic.className = 'pic' + (st ? ' ' + st : '');
    pic.innerHTML = st === 'missing'
      ? '<svg><use href="#i-download"/></svg><span class="t">Not on this device yet</span><span class="s">Downloads when you\'re back online</span>'
      : `<svg><use href="#ph-${fig.dataset.pic}"/></svg><button class="icon-btn sm" title="More" data-img-more><svg><use href="#i-more"/></svg></button>` +
        (st === 'waiting' ? '<span class="pic-state"><svg><use href="#i-upload"/></svg>Waiting for connection</span>' : '') +
        (st === 'failed' ? '<span class="pic-state warn"><svg><use href="#i-warn"/></svg>Didn\'t upload<button data-img-retry>Try again</button></span>' : '');
    fig.prepend(pic);
    fig.contentEditable = 'false';
    let cap = $('figcaption', fig);
    if (!cap) fig.append(cap = document.createElement('figcaption'));
    cap.contentEditable = 'true'; cap.dataset.ph = 'Add a caption';
  });
}
const scopeOf = fig => fig.closest('#doc') ? { head: $('#docHead'), text: $('#doc .prose'), attach: $('#docAttach') } : { head: $('#sheet [data-part=head]'), text: $('#sheetBody'), attach: $('#sheet [data-part=attach]') };
const placeOf = fig => fig.closest('.img-head') ? 'head' : fig.closest('.attach') ? 'attach' : 'text';
function placeImg(fig, to) {
  const s = scopeOf(fig);
  if (to === 'text') s.text.prepend(fig); else s[to].append(fig);
  s[to].hidden = false; closeViewer(true);
  fig.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: EASE });
}
function editCaption(fig) {
  if (placeOf(fig) !== 'text') { if (!viewer.classList.contains('show')) openViewer(fig); return $('.viewer-cap').focus(); }
  const cap = $('figcaption', fig); cap.focus(); getSelection().selectAllChildren(cap);
}
function removeImg(fig) { closeViewer(true); fig.remove(); toast('Image removed'); }
// the signature move: the image opens a gap at the caret and grows into it, from the local copy
function growIn(fig) {
  if (RM.matches) return fig.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220 });
  const h = fig.offsetHeight; fig.style.overflow = 'hidden';
  fig.animate([{ height: '0px', marginTop: '0px', marginBottom: '0px' }, { height: h + 'px' }], { duration: 220, easing: EASE }).onfinish = () => { fig.style.overflow = ''; };
}
function addImage(btn) {
  const text = btn.closest('#doc') ? $('#doc .prose') : !$('#sheet').hidden ? $('#sheetBody') : null;
  if (!text) return;
  const fig = Object.assign(document.createElement('figure'), { className: 'img' });
  fig.dataset.pic = 'sea'; fig.dataset.ar = '1.5';
  const sel = getSelection();
  let at = sel.rangeCount && text.contains(sel.anchorNode) ? sel.anchorNode : null;
  while (at && at.parentNode !== text) at = at.parentNode;
  if (at) at.after(fig); else text.append(fig);
  hydrate(text); growIn(fig);
}
document.addEventListener('paste', e => {
  const btn = e.target.closest?.('#sheetBody, #doc .prose');
  if (!btn || ![...e.clipboardData.items].some(i => i.type.startsWith('image/'))) return;
  e.preventDefault(); addImage(btn);
});

/* ---- image viewer: grows from its thumbnail as the scrim fades in, closes back into it ---- */
const viewer = $('#viewer');
let vList = [], vAt = 0;
function setViewer(i) {
  vAt = i;
  const fig = vList[i], vp = $('.viewer-pic');
  vp.style.setProperty('--ar', fig.dataset.ar || 1.6);
  $('use', vp).setAttribute('href', `#ph-${fig.dataset.pic}`);
  $('.viewer-cap').textContent = $('figcaption', fig)?.textContent || '';
  $('.viewer-nav.prev').disabled = i === 0; $('.viewer-nav.next').disabled = i === vList.length - 1;
}
const flipFrom = (fig, vp) => {
  const a = $('.pic', fig).getBoundingClientRect(), b = vp.getBoundingClientRect();
  return `translate(${a.left - b.left}px,${a.top - b.top}px) scale(${a.width / b.width},${a.height / b.height})`;
};
function openViewer(fig) {
  vList = $$('.img', fig.closest('#sheet, #doc')).filter(f => !$('.pic.missing', f));
  setViewer(vList.indexOf(fig));
  viewer.classList.add('show');
  if (RM.matches) return viewer.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: EASE });
  const vp = $('.viewer-pic');
  vp.animate([{ transform: flipFrom(fig, vp), transformOrigin: '0 0' }, { transform: 'none', transformOrigin: '0 0' }], { duration: 220, easing: EASE });
  $('.viewer-scrim').animate([{ opacity: 0 }, { opacity: .96 }], { duration: 220, easing: EASE });
  $$('.viewer-corner, .viewer-nav, .viewer-cap', viewer).forEach(el => el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, delay: 60, easing: EASE, fill: 'backwards' }));
}
function closeViewer(instant) {
  if (!viewer.classList.contains('show')) return;
  const fig = vList[vAt];
  if (fig.isConnected) saveCaption();
  const done = () => viewer.classList.remove('show');
  if (instant || !fig.isConnected) return done();
  if (RM.matches) return viewer.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, easing: EASE_OUT }).onfinish = done;
  const vp = $('.viewer-pic');
  vp.animate([{ transform: 'none', transformOrigin: '0 0' }, { transform: flipFrom(fig, vp), transformOrigin: '0 0' }], { duration: 140, easing: EASE_OUT });
  $$('.viewer-corner, .viewer-nav, .viewer-cap', viewer).forEach(el => el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 100, easing: EASE_OUT, fill: 'forwards' }).onfinish = function () { this.cancel(); });
  $('.viewer-scrim').animate([{ opacity: .96 }, { opacity: 0 }], { duration: 140, easing: EASE_OUT }).onfinish = done;
}
function stepViewer(d) {
  const i = vAt + d;
  if (i < 0 || i >= vList.length) return;
  saveCaption(); setViewer(i);
  $('.viewer-stage').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: EASE });
}
function saveCaption() { const cap = $('figcaption', vList[vAt]); if (cap) cap.textContent = $('.viewer-cap').textContent; }
document.addEventListener('click', e => {
  const pic = e.target.closest('#sheet .pic, #doc .pic');
  if (!pic || e.target.closest('button') || pic.classList.contains('missing')) return;
  e.stopPropagation(); openViewer(pic.closest('.img'));
}, true);

/* ---- boards (prototype navigation) ---- */
const markBoard = id => $$('.boards button').forEach(b => b.toggleAttribute('aria-current', b.dataset.board === id));
const WS0 = [...wsNames()];
const WSL0 = $$('#palette .wsl').map(w => w.textContent);
const PIN0 = $('#paletteInput').value;
// the folder boards search "homework" in School, so the rows are School's, not Main's
const PAL_DEMO = [
  ['note', '<mark>Homework</mark> this week', '1d', ' · School › Maths'],
  ['note', '<mark>Homework</mark>, week 3', '3w', ' · School › Maths › Algebra'],
  ['doc', 'Algebra revision <span class="s">— the <mark>homework</mark> is on page 42</span>', 'doc', ' · School › Maths'],
  ['note', '<mark>Homework</mark> rota', '2w · Home lab', ''],
  ['doc', 'Essay plan <span class="s">— <mark>homework</mark> due Friday</span>', 'doc · School › History', '']];
function demoPalette(on) { // show() re-renders the rows, so only the demo rows are set here
  $('#paletteInput').value = on ? 'homework' : PIN0; $('#palette').classList.toggle('fd', on);
  if (on) $$('.p-row', palBody).slice(0, 5).forEach((r, i) => { const [k, t, a, w] = PAL_DEMO[i]; r.innerHTML = `<svg><use href="#i-${k}"/></svg><span class="grow">${t}</span><span class="s">${a}${w ? `<span class="wsl">${w}</span>` : ''}</span>`; });
}
function addSchool() { // the demo workspace the folder boards live in
  const r = document.createElement('button'); r.className = 'p-row'; r.setAttribute('role', 'radio');
  r.innerHTML = '<span class="radio"></span><span class="grow">School</span><span class="s">31</span>'; $('#wsPop .pop-list').append(r);
}
const useSchool = () => { addSchool(); setWs('School'); };
const foldDemo = (path, then) => { show('notes'); useSchool(); foldPath = path; renderFold(); if (then) setTimeout(then, 80); };
const pillOf = n => $$('#foldRow .fold').find(p => p.dataset.name === n);
function board(id) {
  $$('#wsPop [role=radio]').forEach((r, i) => { if (i < WS0.length) $('.grow', r).textContent = WS0[i]; else r.remove(); });
  TREE = structuredClone(TREE0); demoPalette(false); $$('#palette .wsl').forEach((w, i) => { w.textContent = WSL0[i]; });
  $('.drag-ghost')?.remove(); $$('.dragging,.drop-ok,.drop-on').forEach(e => e.classList.remove('dragging', 'drop-ok', 'drop-on'));
  setWs('Main'); setScope(false);
  switch (id) {
    case 'fmt': case 'fmt-active': case 'fmt-link': show('doc'); setTimeout(() => {
      const sel = fakeSel(id === 'fmt-active');
      fmtSet(id === 'fmt-active' ? ['bold'] : []); fmtPop.classList.toggle('linking', id === 'fmt-link');
      openPop(fmtPop, sel);
      if (id !== 'fmt-link') { const b = $(`[data-fmt=${id === 'fmt' ? 'bold' : 'strike'}]`); b.classList.add('hov'); fmtTipFor(b); }
      markBoard(id);
    }, 80); break;
    case 'ws-switch': show('notes'); setTimeout(() => { openPop($('#wsPop'), $('[data-ws-pop]')); markBoard(id); }, 80); break;
    case 'ws-new': case 'ws-rename': show('notes'); setTimeout(() => { openWsSheet(id === 'ws-new' ? 'new' : 'rename', $$('#wsPop [role=radio]')[1]); markBoard(id); }, 80); break;
    case 'fold-row': foldDemo([]); markBoard(id); break;
    case 'fold-in': foldDemo(['Maths']); markBoard(id); break;
    case 'fold-empty': TREE.School[2].c = 0; foldDemo(['History']); markBoard(id); break;
    case 'fold-many': TREE.School.push(...['Chemistry', 'Biology', 'Geography', 'Art and design', 'Computer science', 'Religious education and philosophy', 'Music', 'French'].map((n, i) => ({ n, c: i + 1, k: [] }))); foldDemo([]); markBoard(id); break;
    case 'fold-deep': foldDemo(['Maths', 'Algebra', 'Homework']); markBoard(id); break;
    case 'fold-switch': foldDemo(['Maths'], () => { openPop($('#wsPop'), $('[data-ws-pop]')); markBoard(id); }); break;
    case 'fold-new': foldDemo(['Maths'], () => { openWsSheet('fnew'); markBoard(id); }); break;
    case 'fold-rename': foldDemo([], () => { openWsSheet('frename', pillOf('Maths')); markBoard(id); }); break;
    case 'fold-noname': TREE.School[1].n = ''; foldDemo([], () => { openWsSheet('frename', $$('#foldRow .fold')[1]); markBoard(id); }); break;
    case 'fold-menu': foldDemo([], () => { const r = pillOf('Maths').getBoundingClientRect(); openCtx(MENUS.fold(pillOf('Maths')), r.left + 40, r.top + 20); markBoard(id); }); break;
    case 'fold-delete': foldDemo([], () => { openFoldDel(pillOf('Maths')); markBoard(id); }); break;
    case 'fold-deleted': TREE.School[2].c = 0; foldDemo([], () => { openFoldDel(pillOf('History')); markBoard(id); }); break;
    case 'fold-drag': foldDemo([], () => {
      const card = $$('#foldTop .note')[1], pill = pillOf('Maths'), r = pill.getBoundingClientRect(), g = mk('div', 'drag-ghost', $('h3', card).textContent);
      card.classList.add('dragging'); $$('#foldRow .fold, .ws-btn').forEach(e => e.classList.add('drop-ok')); pill.classList.add('drop-on');
      document.body.append(g); g.style.left = r.left + 118 + 'px'; g.style.top = r.bottom + 14 + 'px'; markBoard(id);
    }); break;
    case 'fold-where': foldDemo(['Maths'], () => { setScope(true); demoPalette(true); openPalette(); markBoard(id); }); break;
    case 'palette-folder': foldDemo(['Maths'], () => { setScope('folder'); demoPalette(true); openPalette(); markBoard(id); }); break;
    case 'ask-folder': show('ask'); useSchool(); foldPath = ['Maths']; renderFold(); setScope('folder'); setTimeout(() => { openPop($('#modelPop'), $('#ask [data-model-pop]')); markBoard(id); }, 80); break;
    case 'ws-empty': show('notes'); setWs('Matro release', true); markBoard(id); break;
    case 'ws-noname': show('notes'); $('.grow', $$('#wsPop [role=radio]')[2]).textContent = ''; setWs(''); setTimeout(() => { openPop($('#wsPop'), $('[data-ws-pop]')); markBoard(id); }, 80); break;
    case 'ws-delete': show('notes'); setTimeout(() => { openWsDel($$('#wsPop [role=radio]')[1]); markBoard(id); }, 80); break;
    case 'ws-delete-menu': show('notes'); setTimeout(() => {
      openPop($('#wsPop'), $('[data-ws-pop]'));
      setTimeout(() => { const row = $$('#wsPop [role=radio]')[1], r = row.getBoundingClientRect(); openCtx(MENUS.ws(row), r.left + 120, r.top + 14); markBoard(id); }, 260);
    }, 80); break;
    case 'palette-all': show('notes'); setScope(true); setTimeout(() => { openPalette(); markBoard(id); }, 60); break;
    case 'ask-all': show('ask'); setScope(true); setTimeout(() => { openPop($('#modelPop'), $('#ask [data-model-pop]')); markBoard(id); }, 80); break;
    case 'note-move': show('notes'); addSchool(); setTimeout(() => { const c = $$('#notes .note')[4]; c.scrollIntoView({ block: 'center' }); setTimeout(() => { openMove(c); markBoard(id); }, 120); }, 80); break;
    case 'capture': show('notes'); setTimeout(openCapture, 60); break;
    case 'sheet': show('notes'); setTimeout(() => openSheet($('#notes .note[data-open]')), 60); break;
    case 'focus': show('doc'); setTimeout(() => setFocus(true), 60); break;
    case 'palette': show('notes'); setTimeout(openPalette, 60); break;
    case 'vault': case 'envs': if (!secretsOpen) unlockSecrets(); show(id); break;
    case 'vault-locked': secretsOpen = false; clearInterval(lockTick); unlockReturn = 'vault'; show(id); break;
    case 'generator': board('vault'); setTimeout(() => { generate(); openPop($('#genPop'), $('#vault .f [data-gen-pop]')); }, 80); break;
    case 'model': show('ask'); setTimeout(() => openPop($('#modelPop'), $('#ask [data-model-pop]')), 80); break;
    case 'model-notools': show('ask'); setTimeout(() => { setNoTools(true); openPop($('#modelPop'), $('#ask [data-model-pop]')); markBoard(id); }, 80); break;
    case 'own-ollama-off': case 'own-ollama-unreachable': case 'own-ollama-nomodel': case 'own-ollama-pulling': case 'own-ollama-syncing': show('settings'); setOwn(id.slice(11)); setTimeout(() => { $('#ownRow').scrollIntoView({ block: 'center' }); markBoard(id); }, 60); setTimeout(() => markBoard(id)); break;
    case 'palette-offline': case 'palette-offline-local': show('notes'); setPalette(id === 'palette-offline' ? 'offline' : 'local'); setTimeout(() => { openPalette(); markBoard(id); }, 60); break;
    case 'model-local': show('ask-local'); setTimeout(() => { setLocalModel(true); openPop($('#modelPop'), $('#ask-local [data-model-pop]')); markBoard(id); }, 80); break;
    case 'mcp-add': case 'mcp-add-error': case 'mcp-add-unlock': show('settings'); setTimeout(() => {
      const b = $('[data-dlg=mcpAddSheet]'); b.scrollIntoView({ block: 'center' });
      setTimeout(() => {
        openDlg($('#mcpAddSheet'), b);
        if (id === 'mcp-add-error') { $('#mcpAddr').value = 'http://192.168.1.20:3000/mcp'; $('#mcpAddrErr').hidden = false; }
        if (id === 'mcp-add-unlock') { $('#mcpToken').value = 'sk-live'; addUnlock(true); }
        markBoard(id);
      }, 60);
    }, 60); break;
    case 'mcp-server': show('settings'); setTimeout(() => {
      const b = $('[data-dlg=mcpServerSheet]'); b.scrollIntoView({ block: 'center' });
      setTimeout(() => { openDlg($('#mcpServerSheet'), b); markBoard(id); }, 60);
    }, 60); break;
    case 'ask-thinking': show('ask-streaming'); setThink(true); markBoard(id); break;
    case 'ask-about': askAbout('About Self-hosting Supabase'); break;
    case 'save': show('ask-answer'); setTimeout(() => { const b = $('#ask-answer [data-save-pop]'); b.scrollIntoView({ block: 'center' }); setTimeout(() => openPop($('#savePop'), b), 60); }, 80); setTimeout(() => markBoard(id)); break;
    case 'model-pull': show('ask'); setTimeout(() => { showPulling('llama3.2:3b'); openPop($('#modelPop'), $('#ask [data-model-pop]')); }, 80); setTimeout(() => markBoard(id)); break;
    case 'note-more': show('notes'); setTimeout(() => $$('#notes .note [data-note-more]')[4].click(), 80); break;
    case 'img-paste': case 'img-more': show('img-card'); setTimeout(() => {
      openSheet($('#img-card [data-sheet=tpl-router]'));
      const fig = $('#sheetBody .img'), more = $('[data-img-more]', fig);
      if (id === 'img-paste') { more.classList.add('hov'); setTimeout(() => growIn(fig), 300); }
      else setTimeout(() => more.click(), 300);
      markBoard(id);
    }, 60); break;
    case 'img-header': case 'img-viewer': show('img-card'); setTimeout(() => {
      openSheet($('#img-card [data-sheet=tpl-cabin]')); markBoard(id);
      if (id === 'img-viewer') setTimeout(() => openViewer($('#sheet .img-head .img')), 320);
    }, 60); break;
    case 'img-doc': show('doc'); $('#docHead').hidden = $('#docAttach').hidden = false; hydrate($('#doc')); markBoard(id); break;
    case 'img-states': case 'img-refused': show('img-card'); setTimeout(() => {
      openSheet($('#img-card [data-sheet=tpl-shelf]')); markBoard(id);
      setTimeout(() => toast(id === 'img-states' ? 'Too big — 25 MB at most' : "Can't use this file — images only", 4, true), 320);
    }, 60); break;
    case 'menu': show('notes'); setTimeout(() => { const n = $$('#notes .note')[4], r = n.getBoundingClientRect(); openCtx(menuFor(n), r.left + 60, r.top + 40); }, 80); break;
    case 'window': showStrip(); break;
    case 'qr': show('settings'); setTimeout(() => { const b = $('[data-qr-pop]'); b.scrollIntoView({ block: 'center' }); setTimeout(() => openPop($('#qrPop'), b), 60); }, 60); break;
    case 'import': show('settings'); setTimeout(() => { const b = $('[data-dlg=importSheet]'); b.scrollIntoView({ block: 'center' }); setTimeout(() => openDlg($('#importSheet'), b), 60); }, 60); break;
    case 'confirm': show('settings'); setTimeout(() => { const s = $('#offlineSel'); s.scrollIntoView({ block: 'center' }); setTimeout(() => { s.value = '2 weeks'; openDlg($('#confirmSheet'), s); }, 60); }, 60); break;
    case 'change-pw': case 'change-pw-weak': case 'change-pw-differ': show('settings'); setTimeout(() => {
      const b = $('[data-dlg=pwSheet]'); b.scrollIntoView({ block: 'center' });
      setTimeout(() => {
        $('#newPw').value = id === 'change-pw-weak' ? 'Cache2024' : 'amber-falcon-quartz-lemon-42';
        $('#newPw2').value = id === 'change-pw-differ' ? 'amber-falcon-quartz-lemon-24' : $('#newPw').value;
        openDlg($('#pwSheet'), b);
        if (id === 'change-pw-differ') showMatch(true);
      }, 60);
    }, 60); break;
    case 'conflict': resetPicks(); show('notes'); markConflict(true); setTimeout(() => openSheet(groceries), 60); break;
    case 'conflict-card': show('notes'); markConflict(true); setTimeout(() => groceries.scrollIntoView({ block: 'center', behavior: 'smooth' }), 60); break;
    case 'conflict-doc': resetPicks(); show('doc-conflict'); break;
    case 'locked': case 'reask': {
      show('locked');
      const reask = id === 'reask';
      $('#lockedSub').textContent = reask ? "It's been 3 days. Type your password once — Windows Hello works again after." : 'Locked after 15 minutes away.';
      $('#lockedHello').hidden = reask;
      $$('.boards button').forEach(b => b.toggleAttribute('aria-current', b.dataset.board === id));
      break;
    }
    case 'light':setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'); break;
    default: show(id);
  }
}

/* ---- one delegated click handler ---- */
document.addEventListener('click', e => {
  if (e.target.closest('.bare-input')) return;
  const t = e.target.closest('button, [data-open], [data-go], a, .sc-row[data-h]');
  if (!t) return;
  if (t.tagName === 'A') e.preventDefault();
  if (t.dataset.board) return board(t.dataset.board);
  if (t.hasAttribute('data-add-image')) return addImage(t);
  if (t.hasAttribute('data-img-more')) { const r = t.getBoundingClientRect(); closePops(); return openCtx(MENUS.img(t.closest('.img') || vList[vAt]), r.left, r.bottom + 4); }
  if (t.hasAttribute('data-img-retry')) { const p = t.closest('.pic'); p.classList.remove('failed'); t.closest('.pic-state').remove(); return; }
  if (t.hasAttribute('data-viewer-close')) return closeViewer();
  if (t.dataset.viewerStep) return stepViewer(+t.dataset.viewerStep);
  if (t.hasAttribute('data-doc-pics')) return board('img-doc');
  if (t.dataset.fmt) return fmtApply(t.dataset.fmt);
  if (t.hasAttribute('data-ws-pop')) return popTrigger === t ? closePops() : openPop($('#wsPop'), t);
  if (t.hasAttribute('data-ws-new')) return openWsSheet('new');
  if (t.dataset.scope) return setScope(t.dataset.scope);
  if (t.dataset.up !== undefined) { foldPath.length = +t.dataset.up; return renderFold(); }
  if (t.classList.contains('fold-back')) { foldPath.pop(); return renderFold(); }
  if (t.classList.contains('fold')) { foldPath.push(t.dataset.name); return renderFold(); }
  if (t.hasAttribute('data-fold-new')) return openWsSheet('fnew');
  if (t.getAttribute('role') === 'radio' && t.closest('#wsPop')) { setWs($('.grow', t).textContent); return closePops(); }
  if (t.dataset.askAbout) return askAbout(t.dataset.askAbout);
  if (t.hasAttribute('data-ask-ctx-remove')) { t.closest('.ask-ctx').hidden = true; return $('#ask-about textarea').focus(); }
  if (t.hasAttribute('data-fold')) return t.setAttribute('aria-expanded', String(t.getAttribute('aria-expanded') !== 'true'));
  if (t.hasAttribute('data-think')) return setThink(t.getAttribute('aria-expanded') !== 'true');
  if (t.hasAttribute('data-pull')) return setPull('input');
  if (t.hasAttribute('data-save-pop')) return popTrigger === t ? closePops() : openPop($('#savePop'), t);
  if (t.hasAttribute('data-save-ok')) { const doc = $('#savePop .seg [aria-pressed=true]').textContent === 'Doc'; closePops(); return toast(doc ? 'Saved as a doc' : 'Saved as a note'); }
  if (t.hasAttribute('data-qr-pop')) return popTrigger === t ? closePops() : openPop($('#qrPop'), t);
  if (t.dataset.dlg) { if (t.dataset.dlg === 'pwSheet') $('#newPw').value = $('#newPw2').value = 'amber-falcon-quartz-lemon-42'; return openDlg($('#' + t.dataset.dlg), t); }
  if (t.hasAttribute('data-add-back')) return addUnlock(false);
  if (t.hasAttribute('data-add-connect') && $('#mcpToken').value && !secretsOpen) return addUnlock(true);
  if (t.hasAttribute('data-dlg-cancel')) return closeDlg();
  if (t.hasAttribute('data-dlg-ok')) {
    if (dlg?.id === 'wsSheet') return wsDone();
    if (dlg?.id === 'wsDelSheet') return wsDelDone();
    if (dlg?.id === 'foldDelSheet') return foldDelDone();
    if (dlg?.id === 'pwSheet') { if (!showMatch(true)) return; closeDlg(false, true); return toast('Password changed', 3, true); }
    if (dlg?.id === 'importSheet') { closeDlg(false, true); return toast('Imported 216 notes · 3 already here', 4); }
    return closeDlg(false, true);
  }
  if (t.hasAttribute('data-eye')) {
    const i = $('input', t.closest('.pw-wrap')), on = i.type === 'password';
    i.type = on ? 'text' : 'password'; t.querySelector('use').setAttribute('href', on ? '#i-eye-off' : '#i-eye'); return;
  }
  if (t.hasAttribute('data-model-pop')) return popTrigger === t ? closePops() : openPop($('#modelPop'), t);
  if (t.hasAttribute('data-gen-pop')) { generate(); return popTrigger === t ? closePops() : openPop($('#genPop'), t); }
  if (t.dataset.mode) return setMode(t.dataset.mode);
  if (t.dataset.gen) return setGenType(t.dataset.gen);
  if (t.hasAttribute('data-send')) return show(MODE[mode][1]);
  if (t.getAttribute('role') === 'radio') return $$('[role=radio]', t.parentElement).forEach(r => r.setAttribute('aria-checked', String(r === t)));
  if (t.hasAttribute('data-palette')) return openPalette();
  if (t.hasAttribute('data-close')) return closeSheet();
  if (t.classList.contains('sc-row')) return togglePick(t);
  if (t.dataset.resolve) return resolveConflict(t.dataset.resolve);
  if (t.hasAttribute('data-note-more')) {
    const card = t.closest('.note') || sheetFrom, r = t.getBoundingClientRect();
    closePops(); return openCtx(MENUS.noteMore(card), r.left, r.bottom + 4);
  }
  if (t.dataset.unlockNow) { if (t.dataset.unlockNow === 'vault') { unlockSecrets(); return show(unlockReturn); } return show(t.dataset.unlockNow); }
  if (t.dataset.copy) return toast(t.dataset.copy, +(t.dataset.dur || 3));
  if (t.dataset.themeSet) return setTheme(t.dataset.themeSet);
  if (t.id === 'pwEye' || t.hasAttribute('data-reveal')) return reveal(t);
  if (t.getAttribute('role') === 'switch') { t.setAttribute('aria-checked', String(t.getAttribute('aria-checked') !== 'true')); if (t.hasAttribute('data-gen-opt')) generate(); return; }
  if (t.parentElement?.classList.contains('seg') && !t.dataset.themeSet) return $$('button', t.parentElement).forEach(b => b.setAttribute('aria-pressed', String(b === t)));
  if (t.classList.contains('filter')) { t.setAttribute('aria-pressed', String(t.getAttribute('aria-pressed') !== 'true')); return; }
  if (t.hasAttribute('data-open-from-palette')) { closePalette(); return board('sheet'); }
  if (t.getAttribute('role') === 'option') { $$('[role=option]', t.parentElement).forEach(r => r.setAttribute('aria-selected', String(r === t))); return; }
  if (t.dataset.go) return show(t.dataset.go);
  if (t.hasAttribute('data-open') && t.classList.contains('note')) return openSheet(t);
});

function reveal(btn) {
  const v = btn.closest('.f, .env-line').querySelector('[data-secret]');
  const shown = !v.classList.contains('masked');
  if (shown) { v.textContent = '••••••••••••'; v.classList.add('masked'); }
  else { v.textContent = v.dataset.secret; v.classList.remove('masked'); }
  btn.querySelector('use').setAttribute('href', shown ? '#i-eye' : '#i-eye-off');
}

/* ---- keyboard ---- */
document.addEventListener('keydown', e => {
  const editing = !!e.target.matches?.('input, textarea, [contenteditable]');
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); return palette.classList.contains('show') ? closePalette() : openPalette(); }
  if (ctx.classList.contains('show') && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
    e.preventDefault();
    const items = $$('button', ctx), i = items.indexOf(document.activeElement);
    return items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
  }
  if (palette.classList.contains('show')) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); movePalette(e.key === 'ArrowDown' ? 1 : -1); }
    if (e.key === 'Enter') { e.preventDefault(); $('.p-row[aria-selected=true]', palette)?.click(); }
    if (e.key === 'Escape') closePalette();
    return;
  }
  if (viewer.classList.contains('show') && !ctx.classList.contains('show') && !e.target.matches?.('.viewer-cap')) {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') return stepViewer(e.key === 'ArrowLeft' ? -1 : 1);
    if (e.key === 'Escape') return closeViewer();
  }
  if (e.key === 'Escape' && e.target.matches?.('.viewer-cap')) return e.target.blur();
  if (e.key === 'Escape') {
    if (ctx.classList.contains('show')) return closeCtx();
    if ($('.pop.show')) return closePops();
    if (dlg) return closeDlg();
    if (!$('#sheet').hidden) return closeSheet();
    if (capture.classList.contains('open')) { closeCapture(true); return e.target.blur(); }
    if (document.body.classList.contains('focus')) return setFocus(false);
  }
  if ((e.key === ' ' || e.key === 'Enter') && e.target.matches?.('.sc-row[data-h]')) { e.preventDefault(); return togglePick(e.target); }
  if (!editing && current === 'doc' && e.key.toLowerCase() === 'f') setFocus(!document.body.classList.contains('focus'));
  if (!editing && current === 'notes' && e.key.toLowerCase() === 'n') { e.preventDefault(); openCapture(); }
});

resetPicks();
show('connect');
