// Lays out iframes of index.html, one per width. The frames' own viewport is that narrow,
// so they get the real media queries. Board = hash, theme = ?theme=light on this page.
const SECRETS = { secrets: 'open' };
// [width, height, board hash, state label, extra query]
const f = (w, h, hash, label, q = {}) => ({ w, h, hash, label, q });
const BOARDS = {
  topbar: ['Top bar', [f(360, 640, 'notes', 'Notes · secrets open', SECRETS), f(390, 780, 'notes', 'Notes'), f(600, 700, 'notes', 'Notes · secrets open', SECRETS), f(768, 700, 'notes', 'Notes · secrets open', SECRETS)]],
  notes: ['Notes', [f(390, 780, 'notes', 'Grid'), f(390, 780, 'capture', 'Capture open'), f(390, 780, 'sheet', 'Open note'), f(390, 780, 'notes', 'Toast', { toast: 'New password saved for GitHub · the old one stays in history' }), f(600, 780, 'notes', 'Grid'), f(768, 780, 'sheet', 'Open note')]],
  palette: ['Palette and menu', [f(390, 780, 'palette', 'Ctrl K'), f(390, 780, 'palette-all', 'Ctrl K · all workspaces'), f(390, 780, 'menu', 'Right-click'), f(390, 780, 'note-more', 'Note ⋯ menu'), f(768, 780, 'palette', 'Ctrl K')]],
  doc: ['Doc', [f(390, 780, 'doc', 'Header'), f(390, 780, 'doc', 'Outline popover', { outline: 1 }), f(768, 780, 'doc', 'Header'), f(768, 780, 'doc', 'Outline popover', { outline: 1 })]],
  format: ['Format bar', [f(390, 780, 'fmt', 'Selection'), f(390, 780, 'fmt-active', 'Bold on'), f(390, 780, 'fmt-link', 'Link'), f(768, 780, 'fmt', 'Selection')]],
  workspaces: ['Workspaces', [f(390, 780, 'ws-switch', 'Switcher'), f(390, 780, 'ws-new', 'New workspace'), f(390, 780, 'ws-empty', 'No notes'), f(390, 780, 'ws-noname', 'Empty name'), f(390, 780, 'ws-delete', 'Delete workspace'), f(390, 780, 'note-move', 'Move to…'), f(768, 780, 'ws-switch', 'Switcher')]],
  folders: ['Folders', [f(390, 780, 'fold-row', 'Pill row'), f(390, 780, 'fold-many', 'Many folders, long names'), f(390, 780, 'fold-in', 'Inside a folder'), f(390, 780, 'fold-deep', 'Deep path'), f(390, 780, 'fold-switch', 'Switcher'), f(390, 780, 'fold-new', 'New folder'), f(390, 780, 'fold-delete', 'Delete folder'), f(390, 780, 'note-move', 'Move to…'), f(768, 780, 'fold-in', 'Inside a folder')]],
  vault: ['Vault', [f(390, 780, 'vault', 'List', { pane: 'list' }), f(390, 780, 'vault', 'Login', { pane: 'detail' }), f(390, 780, 'generator', 'Generator', { pane: 'detail' }), f(600, 780, 'vault', 'Two panes'), f(768, 780, 'vault', 'Two panes')]],
  envs: ['Envs', [f(390, 780, 'envs', 'List', { pane: 'list' }), f(390, 780, 'envs', 'File', { pane: 'detail' }), f(600, 780, 'envs', 'Two panes'), f(768, 780, 'envs', 'Two panes')]],
  ask: ['Ask', [f(390, 780, 'ask', 'Empty'), f(390, 780, 'ask-answer', 'Answer'), f(390, 780, 'model', 'Model popover'), f(390, 780, 'ask-all', 'Search in · all'), f(390, 780, 'ask-find', 'Find'), f(600, 780, 'ask-answer', 'Answer')]],
  settings: ['Settings', [f(390, 780, 'settings', 'Top'), f(390, 780, 'settings', 'A long row with a select', { at: 'long' }), f(390, 780, 'settings', 'Tools row', { at: 'tools' }), f(390, 780, 'mcp-add', 'Add a server'), f(390, 780, 'change-pw', 'Change password'), f(390, 780, 'mcp-server', 'Server tools'), f(600, 780, 'settings', 'Top'), f(600, 780, 'change-pw', 'Change password')]],
  conflict: ['Conflict', [f(390, 780, 'conflict', 'Note · This computer'), f(390, 780, 'conflict', 'Note · Phone', { tab: 1 }), f(390, 780, 'conflict-doc', 'Doc · This computer'), f(390, 780, 'conflict-doc', 'Doc · Phone', { tab: 1 }), f(768, 780, 'conflict', 'Note · two columns'), f(768, 780, 'conflict-doc', 'Doc · two columns')]],
  images: ['Images', [f(375, 780, 'img-header', 'Header grid'), f(375, 780, 'img-paste', 'In the text'), f(375, 780, 'img-more', 'Image ⋯'), f(375, 780, 'img-viewer', 'Viewer'), f(375, 780, 'img-states', 'States'), f(375, 780, 'img-card', 'Cards'), f(375, 780, 'img-doc', 'Doc header'), f(768, 780, 'img-header', 'Header grid')]],
  lock: ['Lock and Connect', [f(390, 780, 'locked', 'Locked'), f(390, 780, 'reask', 'Re-ask'), f(390, 780, 'connect', 'Connect'), f(390, 780, 'vault-locked', 'Vault locked')]],
};

const picker = document.getElementById('picker'), stage = document.getElementById('stage');
const params = new URLSearchParams(location.search);
let theme = params.get('theme') === 'light' ? 'light' : 'dark';

function render() {
  const key = BOARDS[location.hash.slice(1)] ? location.hash.slice(1) : 'topbar';
  document.documentElement.dataset.theme = theme;
  picker.replaceChildren(...Object.entries(BOARDS).map(([k, [name]]) => Object.assign(document.createElement('button'), { textContent: name, onclick: () => { location.hash = k; } }), ));
  [...picker.children].forEach((b, i) => b.toggleAttribute('aria-current', Object.keys(BOARDS)[i] === key));
  stage.replaceChildren(...BOARDS[key][1].map(({ w, h, hash, label, q }) => {
    const query = new URLSearchParams({ embed: '', theme, ...q }).toString();
    const fig = document.createElement('figure'), frame = document.createElement('div'), ifr = document.createElement('iframe'), cap = document.createElement('figcaption');
    ifr.src = `index.html?${query}#${hash}`; ifr.width = w; ifr.height = h; ifr.title = `${w} px · ${label}`;
    frame.className = 'frame'; frame.append(ifr);
    cap.innerHTML = `${w} px <span>· ${label}</span>`;
    fig.append(frame, cap);
    return fig;
  }));
}
document.getElementById('themeBtn').onclick = () => { theme = theme === 'dark' ? 'light' : 'dark'; render(); };
addEventListener('hashchange', render);
render();
