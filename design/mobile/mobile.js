// Cache phone boards. Static drawings: this script only draws the repeated chrome (status bar, gesture bar,
// dock), lays the note cards into two columns the way the web grid does (next card goes to the shorter
// column), and switches the theme for every frame at once. Nothing is stored or sent.
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const ic = (n, cls = '') => `<svg${cls ? ` class="${cls}"` : ''}><use href="#i-${n}"/></svg>`;
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');

/* ---- theme ---- */
const setTheme = (m) => {
  document.documentElement.dataset.theme = m;
  $$('[data-theme-set]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.themeSet === m)));
};
$$('[data-theme-set]').forEach((b) => b.addEventListener('click', () => setTheme(b.dataset.themeSet)));

/* ---- notes: the cards drawn on the boards ---- */
const NOTES = {
  nas: { t: 'NAS', tint: 'slate', kept: true, b: [{ p: '192.168.1.40 — admin on :5000\nSMB share \\\\nas\\media\nSnapshots every night at 03:00' }], meta: ['#homelab', '· 2d'] },
  matro: { t: 'Before releasing matro 0.3', tint: 'sage', b: [{ c: [['Bump version', 1], ['Rebuild ffmpeg bundle', 1], ['Test receiver apk on phone'], ['Write release notes']] }], meta: ['2 of 4', '· #matro'] },
  focus: { t: 'Focus for this week', b: [{ p: 'Cache desktop UI. Nothing else until it feels right.' }], meta: ['Today'] },
  ollama: { t: 'Ollama models to try', tint: 'mist', b: [{ p: 'qwen2.5:14b for research mode\nnomic-embed-text for search\nllama3.2:3b when the laptop is on battery' }], meta: ['#cache', '· 3d'] },
  link: { t: 'transitions.dev', b: [{ p: 'Easing reference. Hide faster than show.' }], link: 'transitions.dev' },
  docker: { t: 'Docker cleanup', b: [{ code: 'docker system prune -af --volumes' }], meta: ['#homelab', '· 1w'] },
  idea: { b: [{ p: "cache could title notes from the first line and only ask when it can't" }], meta: ['#ideas', '· 5d'] },
  cabin: { t: 'Cabin weekend', b: [{ ul: ['Firewood', 'Sauna', 'Board games'] }, { hr: 1 }, { p: 'Leave by 16:00' }], meta: ['#ideas', '· 6d'] },
  groc: { t: 'Groceries', tint: 'sand', b: [{ c: [['Oat milk'], ['Coffee beans'], ['Rice', 1], ['Lemons']] }], warn: 'Edited in two places' },
  deep: { t: 'Deep Work — notes', tint: 'clay', b: [{ p: '"Clarity about what matters provides clarity about what does not." Batch the shallow stuff into two blocks a day.' }], meta: ['#reading', '· 2w'] },
  disks: { t: 'NAS disks', b: [{ p: '2× 8 TB WD Red, RAID 1. Bought March 2025.' }], meta: ['#homelab', '· 1mo'] },
  wifi: { t: 'Old wifi codes', b: [{ p: 'Guest network is on the fridge.' }], meta: ['· 12d', 'Main'] },

  // image boards (40-46): img = header images, or the first in-text one when there is no header
  cabinimg: { t: 'Weekend at the cabin', tint: 'sand', img: ['hills', 'sea', 'room'], b: [{ p: 'Leaving Friday after work. Check the road first.' }], meta: ['#ideas', '· 6d', '· 2 attachments'] },
  router: { t: 'Router setup', img: ['shot'], b: [{ p: 'Flashed the new firmware. Admin page moved to :8443.' }], meta: ['#homelab', '· 2d'] },
  passport: { t: 'Passport copy', b: [{ p: 'Locker 14, second drawer.' }], meta: ['3w', '· 2 attachments'] },
  supaimg: { t: 'Self-hosting Supabase', doc: '1,284 words', img: ['shot', 'paper'], b: [{ p: 'Compose stack on the home server, Kong behind Caddy…' }], meta: ['#homelab', '· 1h', '· 2 attachments'] },
  tmp: { b: [{ p: 'ask about the broken hinge' }], meta: ['· 3w', 'Home lab'] },
  // sample cards for the folder boards (School workspace)
  term: { t: 'Term dates', b: [{ p: 'Autumn term ends 18 Dec\nSpring term starts 6 Jan' }], meta: ['4d'] },
  locker: { t: 'Locker', b: [{ p: 'Number 214, second floor.' }], meta: ['2w'] },
  timetable: { t: 'Timetable', b: [{ p: 'Mon Maths, Physics\nTue History, Maths' }], meta: ['1mo'] },
  quad: { t: 'Quadratic formula', b: [{ p: 'x = (−b ± √(b² − 4ac)) / 2a' }], meta: ['Today'] },
  exams: { t: 'Exam dates', b: [{ c: [['Mock — 12 Jan', 1], ['Final — 3 Jun']] }], meta: ['1 of 2', '· 3d'] },
  algrev: { t: 'Algebra revision', doc: '842 words', b: [{ p: 'Factorising, completing the square, the discriminant…' }], meta: ['edited 2h ago'] },
  hw: { t: 'Homework this week', b: [{ p: 'Exercise 4.2, questions 1 to 9.' }], meta: ['1d'] },
  oldhw: { t: 'Homework, week 3', b: [{ p: 'Exercise 3.1, all of it.' }], meta: ['· 3w', 'School › Maths'] },
  // sample docs for the Docs boards (the badge is the desktop's)
  supa: { t: 'Self-hosting Supabase', doc: '1,284 words', b: [{ p: 'Compose stack on the home server, Kong behind Caddy, backups with pg_dump to the NAS…' }], meta: ['#homelab', '· edited 1h ago'] },
  homeidx: { t: 'Homelab index', doc: '412 words', b: [{ p: 'Everything on the home server, one line each. NAS, Supabase, Ollama, the Caddy config…' }], meta: ['#homelab', '· 3d'] },
  matroarch: { t: 'Matro receiver notes', doc: '2,070 words', tint: 'slate', b: [{ p: 'How the phone receiver pairs with the player, what the ffmpeg bundle contains, why it stays offline…' }], meta: ['#matro', '· 1w'] },
};
// rough height so the next card can go to the shorter column, like the web's masonry
const guess = (n) => 24 + (n.img ? 84 : 0) + (n.t ? 28 : 0) + 30 + n.b.reduce((h, b) => h + (b.p ? Math.ceil(b.p.split('\n').reduce((a, l) => a + Math.ceil(l.length / 21), 0)) * 20 : b.c ? b.c.length * 24 : b.ul ? b.ul.length * 24 : b.code ? 60 : 25), 0);
function card(n, cls = '') {
  const body = n.b.map((b) => b.p ? `<p>${esc(b.p)}</p>` : b.c ? `<ul class="checks">${b.c.map(([t, d]) => `<li${d ? ' class="done"' : ''}>${esc(t)}</li>`).join('')}</ul>` : b.ul ? `<ul class="bullets">${b.ul.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : b.hr ? '<hr>' : `<div class="code">${esc(b.code)}</div>`).join('');
  const meta = n.warn ? `<div class="meta conflict-meta">${ic('warn')}<span>${n.warn}</span></div>`
    : n.meta ? `<div class="meta">${n.meta.map((m) => `<span>${m}</span>`).join('')}${n.kept ? `<span class="kept" role="img" aria-label="Kept out of AI">${ic('eye-off')}</span>` : ''}</div>` : '';
  const pics = n.img ? `<div class="card-pics">${n.img.slice(0, 2).map((p, i) => `<span class="pic" data-pic="${p}">${i === 1 && n.img.length > 2 ? `<span class="more-n">+${n.img.length - 2}</span>` : ''}</span>`).join('')}</div>` : '';
  return `<article class="note ${cls}"${n.tint ? ` data-tint="${n.tint}"` : ''}>${pics}${n.doc ? `<span class="doc-badge">${ic('doc')}Doc · ${n.doc}</span>` : ''}${n.t ? `<h3>${esc(n.t)}</h3>` : ''}${body}${n.link ? `<div class="link-row">${ic('link')}${n.link}</div>` : ''}${meta}</article>`;
}
function grid(keys, lift) {
  const cols = [[], []], h = [0, 0];
  keys.forEach((k) => { const i = h[1] < h[0] ? 1 : 0; cols[i].push(card(NOTES[k], k === lift ? 'lift' : '')); h[i] += guess(NOTES[k]); });
  return `<div class="grid">${cols.map((c) => `<div class="col">${c.join('')}</div>`).join('')}</div>`;
}
$$('[data-grid]').forEach((el) => { el.innerHTML = grid(el.dataset.grid.split(' '), el.dataset.lift); });
// placeholder pictures: muted tint shapes from the sprite, nothing fetched
$$('[data-pic]').forEach((el) => el.insertAdjacentHTML('afterbegin', `<svg><use href="#ph-${el.dataset.pic}"/></svg>`));

/* ---- chrome ---- */
const DOCK = [['notes', 'note', 'Notes'], ['search', 'search', 'Search'], ['settings', 'settings', 'Settings']];
$$('.phone').forEach((p) => {
  p.insertAdjacentHTML('afterbegin', `<div class="sb"><span>9:41</span><span><svg viewBox="0 0 12 12"><path d="M1 10 11 2v8z"/></svg><svg viewBox="0 0 12 12"><rect x="1" y="3" width="9" height="6" rx="1.5"/><rect x="10.5" y="5" width="1" height="2"/></svg></span></div><div class="gb"></div>`);
  const cur = p.dataset.dock;
  if (!cur) return;
  const dot = p.dataset.dot;
  p.insertAdjacentHTML('beforeend', `<nav class="dock-wrap" aria-label="Sections"><div class="dock">${DOCK.map(([k, i, l]) => `<button class="dock-item"${k === cur ? ' aria-current="page"' : ''}>${ic(i)}<span>${l}</span></button>`).join('')}${dot ? `<span class="dock-dot ${dot}"></span>` : ''}</div></nav>`);
});
