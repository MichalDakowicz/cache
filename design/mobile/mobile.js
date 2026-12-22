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

  tlogin: { t: 'Steam', b: [], meta: ['· 2d'] },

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

/* ---- vault and envs (boards 58-79): the repeated rows and the new dock ---- */
const btn = (icon, label, cls = 'icon-btn') => `<button class="${cls}" aria-label="${label}">${ic(icon)}</button>`;

const LOGINS = [['GitHub', 'you@example.com'], ['Supabase Studio', 'cache.home.arpa'], ['Router', 'admin · 192.168.1.1'], ['NAS', 'admin · 192.168.1.40'], ['Hetzner', 'you@example.com'], ['Proton Mail', 'you@proton.me'], ['Steam', 'player_one']];
// data-logins="Router" marks that row as held; "-GitHub" leaves it out (just deleted)
$$('[data-logins]').forEach((el) => {
  const q = el.dataset.logins;
  el.innerHTML = LOGINS.filter(([t]) => q !== `-${t}`).map(([t, s]) => `<button class="l-row${q === t ? ' held' : ''}"><span class="mono-badge">${t[0]}</span><span class="grow"><span class="t">${t}</span><span class="s">${s}</span></span></button>`).join('');
});

const field = (label, value, acts = '') => `<div class="f"><span class="label">${label}</span>${value}<span class="acts">${acts}</span></div>`;
$$('[data-login]').forEach((el) => {
  const shown = el.dataset.login === 'shown';
  el.innerHTML = `<div class="d-head"><span class="mono-badge">G</span><div class="grow"><h2>GitHub</h2><p class="page-meta">Changed 3 months ago</p></div></div>`
    + field('Username', '<span class="v">you@example.com</span>', btn('copy', 'Copy'))
    + field('Password', shown ? '<span class="v mono">t7#Kq9-vRx2!mLp4</span>' : '<span class="v mono masked">••••••••••••••••</span>', btn('dice', 'Generate a new one') + btn(shown ? 'eye-off' : 'eye', shown ? 'Hide' : 'Show') + btn('copy', 'Copy'))
    + field('One-time code', '<span class="v mono">482 913<svg class="ring" viewBox="0 0 20 20"><circle class="track" cx="10" cy="10" r="8"/><circle class="left" cx="10" cy="10" r="8"/></svg><span class="dim" style="font-size:12px">19 s</span></span>', btn('copy', 'Copy'))
    + field('Website', '<span class="v">github.com</span>', btn('globe', 'Open'))
    + field('Notes', '<span class="v dim">Recovery codes are in the Proton drive folder "keys".</span>')
    + `<p class="warn-line">${ic('warn')}<span>This password is also used for Steam. <u>Generate a new one</u></span></p>`;
});

// [key, value, hidden]; a string is a comment line
const ENV = ['# server', ['PORT', '8080'], ['NODE_ENV', 'production'], ['MEDIA_ROOT', '/mnt/nas/media'], '# supabase', ['SUPABASE_URL', 'https://db.home.arpa'],
  ['SUPABASE_ANON_KEY', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiIsImlzcyI6InN1cGFiYXNlIiwiaWF0IjoxNzAwMDAwMDAwfQ.bWFkZS11cC1zaWduYXR1cmUtbm90LXJlYWw', 1],
  ['SUPABASE_SERVICE_KEY', 'made-up', 1], '# downloads', ['QBIT_URL', 'http://192.168.1.40:8090'], ['QBIT_PASSWORD', 'nas-qb-2291', 1]];
const at = (k) => ENV.findIndex((l) => l[0] === k);
$$('[data-env]').forEach((el) => {
  const { from, to, show, edit, hold, drop } = el.dataset;
  el.innerHTML = ENV.slice(from ? at(from) : 0, to ? at(to) + 1 : ENV.length).map((l) => {
    if (typeof l === 'string') return `<div class="env-line comment">${l}</div>`;
    const [k, v, secret] = l;
    if (k === drop) return '';
    if (k === edit) return `<div class="env-line editing"><span class="k">${k}</span><span class="input mono focus"><span>${v}<span class="caret"></span></span></span><span class="foot"><button class="pill ghost">Cancel</button><button class="pill primary prop">Save</button></span></div>`;
    const hidden = secret && k !== show;
    return `<div class="env-line${k === hold ? ' held' : ''}"><span class="k">${k}</span><span class="v${hidden ? ' masked' : ''}">${hidden ? '••••••••••••' : v}</span><span class="acts">${secret ? btn(hidden ? 'eye' : 'eye-off', hidden ? 'Show' : 'Hide') : ''}${btn('copy', 'Copy value')}</span></div>`;
  }).join('');
});
$$('[data-envhead]').forEach((el) => {
  el.innerHTML = `<div class="nbar">${btn('back', 'Back')}<span class="grow"></span><button class="timer" aria-label="Lock now">${ic('lock')}${el.dataset.envhead}</button>${btn('more', 'More')}</div><h2 class="env-title"><span class="dim">matro /</span> .env.production</h2><p class="page-meta">${el.dataset.keys || 8} keys · changed ${el.dataset.keys ? 'just now' : 'yesterday'}</p><button class="pill" style="margin:var(--s3) 0 var(--s2)">${ic('copy')}Copy file</button>`;
});

// the locked screen, one drawing per state
$$('[data-locked]').forEach((el) => {
  const s = el.dataset.locked;
  const pw = (inner, cls = '') => `<span class="input${cls}">${inner}</span>`;
  const empty = '<span class="ph">Password</span>';
  const form = s === 'fp' ? `<button class="pill primary lg block" type="button">${ic('finger')}Use fingerprint</button><p class="or">or</p>${pw(empty)}`
    : s === 'busy' ? pw('••••••••••••<span class="spin" role="status" aria-label="Checking"></span>', ' focus')
    : s === 'wrong' ? `${pw('<span class="ph">Password</span>', ' focus')}<p class="hint error">That password doesn't match this instance.</p>`
    : s === 'nosetup' ? `${pw('••••••••••••', ' focus')}<p class="hint error">Can't reach the server.</p>`
    : pw(s === 'pw' ? '<span class="caret"></span><span class="ph">Password</span>' : empty, s === 'pw' ? ' focus' : '');
  const reask = s === 'reask' ? '<p class="gate-sub prop" style="margin-top:var(--s4)">It’s been 14 days. Type your password once — fingerprint works again after.</p>' : '';
  el.outerHTML = `<div class="locked${s === 'pw' ? ' up' : ''}"><div class="unlock-icon">${ic('lock')}</div><h1 class="gate-title">Vault is locked</h1><p class="gate-sub">Confirm it’s you to see passwords and env values. They lock again after 5 minutes.</p>${reask}<form onsubmit="return false">${form}</form></div>`;
});

const DOCK7 = { notes: ['note', 'Notes'], vault: ['key', 'Vault'], envs: ['env', 'Envs'], ask: ['ask', 'Ask'], search: ['search', 'Search'], settings: ['settings', 'Settings'] };
const dock7 = (cur, style = 'A', dot = '') => {
  const keys = Object.keys(DOCK7).filter((k) => k !== 'ask' || cur === 'ask');
  return `<div class="dock ${style === 'A' ? 'icons' : 'stack'}">${keys.map((k) => `<button class="dock-item" aria-label="${DOCK7[k][1]}"${k === (cur === 'ask' ? 'vault' : cur) ? ' aria-current="page"' : ''}>${ic(DOCK7[k][0])}${style === 'B' ? `<span>${DOCK7[k][1]}</span>` : ''}</button>`).join('')}${dot ? `<span class="dock-dot"></span>` : ''}</div>`;
};
$$('[data-dockdemo]').forEach((el) => { const [style, cur] = el.dataset.dockdemo.split(' '); el.innerHTML = dock7(cur, style, true); });
$$('.phone[data-dock7]').forEach((p) => p.insertAdjacentHTML('beforeend', `<nav class="dock-wrap" aria-label="Sections">${dock7(p.dataset.dock7, 'A', p.dataset.dot)}</nav>`));

/* ---- chrome ---- */
const DOCK = [['notes', 'note', 'Notes'], ['search', 'search', 'Search'], ['settings', 'settings', 'Settings']];
$$('.phone').forEach((p) => {
  p.insertAdjacentHTML('afterbegin', `<div class="sb"><span>9:41</span><span><svg viewBox="0 0 12 12"><path d="M1 10 11 2v8z"/></svg><svg viewBox="0 0 12 12"><rect x="1" y="3" width="9" height="6" rx="1.5"/><rect x="10.5" y="5" width="1" height="2"/></svg></span></div><div class="gb"></div>`);
  const cur = p.dataset.dock;
  if (!cur) return;
  const dot = p.dataset.dot;
  p.insertAdjacentHTML('beforeend', `<nav class="dock-wrap" aria-label="Sections"><div class="dock">${DOCK.map(([k, i, l]) => `<button class="dock-item"${k === cur ? ' aria-current="page"' : ''}>${ic(i)}<span>${l}</span></button>`).join('')}${dot ? `<span class="dock-dot ${dot}"></span>` : ''}</div></nav>`);
});
