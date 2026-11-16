// Narrow-layout behaviour for the prototype (loads after proto.js and uses its globals):
// the doc outline popover, one pane at a time in vault and envs, the conflict tabs, and
// opening a board straight from the URL (narrow.html shows boards in iframes this way).
const narrow = matchMedia('(max-width:1023px)');

/* ---- doc outline popover: opens from the Outline pill, choosing a heading closes it ---- */
const outlinePop = $('#outlinePop');
let outlineWasOpen = false;
document.addEventListener('pointerdown', e => {
  outlineWasOpen = !!e.target.closest('[data-outline-pop]') && outlinePop.classList.contains('show');
}, true);
document.addEventListener('click', e => {
  const trigger = e.target.closest('[data-outline-pop]');
  if (trigger) { if (!outlineWasOpen) openPop(outlinePop, trigger); outlineWasOpen = false; return; }
  const row = e.target.closest('#outlinePop .p-row');
  if (!row) return;
  $$('#outlinePop .p-row').forEach(r => r.toggleAttribute('aria-selected', r === row));
  closePops();
  $$('#doc .prose h1, #doc .prose h2')[$$('#outlinePop .p-row').indexOf(row)]?.scrollIntoView({ block: 'start', behavior: 'smooth' });
});

/* ---- vault and envs: on a phone the list and the detail take turns ---- */
const setPane = (id, to) => { $(`#${id} .split`).dataset.pane = to; $('main').scrollTop = 0; };
document.addEventListener('click', e => {
  const row = e.target.closest('#vault .list .row, #envs .list .row');
  if (row) return setPane(row.closest('.screen').id, 'detail');
  if (e.target.closest('[data-pane-back]')) return setPane(e.target.closest('.screen').id, 'list');
  const go = e.target.closest('[data-go="vault"], [data-go="envs"]');
  if (go) setPane(go.dataset.go, 'list');
});
// capture phase: look before proto.js closes a popover or sheet with the same key
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || !matchMedia('(max-width:599px)').matches) return;
  if (ctx.classList.contains('show') || $('.pop.show') || dlg || !$('#sheet').hidden || palette.classList.contains('show')) return;
  const open = $('.screen.active .split[data-pane=detail]');
  if (open) setPane(open.closest('.screen').id, 'list');
}, true);

/* ---- conflict: two tabs on a phone, the picks stay in the rows so both tabs share them ---- */
const setTab = (scope, i) => {
  $('.split-cols', scope).dataset.tab = i;
  $$('.conflict-tabs button', scope).forEach((b, n) => b.setAttribute('aria-pressed', String(n === i)));
};
document.addEventListener('click', e => {
  const b = e.target.closest('.conflict-tabs button');
  if (b) setTab(b.closest('.split-view, .split-page'), [...b.parentElement.children].indexOf(b));
});
const resetPicksOnly = resetPicks;
resetPicks = () => { resetPicksOnly(); $$('.split-view, .split-page').forEach(s => setTab(s, 0)); };

// the sheet widens by its real measured width (600 -> 920 only fits a wide window)
const splitSheetDesktop = splitSheet, resolveConflictDesktop = resolveConflict;
splitSheet = () => {
  if (!narrow.matches) return splitSheetDesktop();
  const sheet = $('#sheet'), view = $('.split-view', sheet), from = sheet.offsetWidth;
  sheet.classList.add('wide'); view.hidden = false;
  const to = sheet.offsetWidth;
  sheet.animate([{ width: from + 'px', marginLeft: -from / 2 + 'px' }, { width: to + 'px', marginLeft: -to / 2 + 'px' }], { duration: 260, easing: EASE });
  view.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, delay: 80, easing: EASE, fill: 'backwards' });
};
resolveConflict = msg => {
  const sheet = $('#sheet');
  if (!narrow.matches || current === 'doc-conflict' || !sheet.classList.contains('wide')) return resolveConflictDesktop(msg);
  toast(msg); markConflict(false);
  const to = sheet.offsetWidth;
  sheet.classList.remove('wide'); const from = sheet.offsetWidth; sheet.classList.add('wide');
  sheet.animate([{ width: to + 'px', marginLeft: -to / 2 + 'px' }, { width: from + 'px', marginLeft: -from / 2 + 'px' }], { duration: 140, easing: EASE_OUT }).onfinish = () => {
    sheet.classList.remove('wide'); $('.split-view', sheet).hidden = true; closeSheet();
  };
};

/* ---- the Narrow link in the boards bar: proto.js stops every other link, this one navigates ---- */
$('.board-link').addEventListener('click', e => e.stopPropagation());

/* ---- open a board from the URL: index.html?embed&theme=light&secrets=open&pane=detail#vault ---- */
const AT = {
  long: () => $$('#settings .set').find(s => s.textContent.includes('Ask for the password anyway')),
  tools: () => $$('#settings h2').find(h => h.textContent.startsWith('Tools')),
  devices: () => $$('#settings h2').find(h => h.textContent === 'Devices'),
};
(function fromUrl() {
  const q = new URLSearchParams(location.search), id = location.hash.slice(1);
  if (q.has('embed')) document.documentElement.classList.add('embed');
  if (q.has('theme')) setTheme(q.get('theme'));
  if (q.get('secrets') === 'open') unlockSecrets();
  if (q.has('pane')) { setPane('vault', q.get('pane')); setPane('envs', q.get('pane')); }
  if (!id) return;
  board(id);
  setTimeout(() => {
    if (q.has('tab')) $$('.split-view, .split-page').forEach(s => setTab(s, +q.get('tab')));
    if (q.has('outline')) openPop(outlinePop, $('[data-outline-pop]'));
    if (q.has('toast')) toast(q.get('toast'), 3600);
    if (AT[q.get('at')]) { const el = AT[q.get('at')](), m = $('main'); m.scrollTop = el.getBoundingClientRect().top + m.scrollTop - 88; }
  }, 400);
})();
