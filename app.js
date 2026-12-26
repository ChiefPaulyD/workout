import { db, save, exportData, replaceData } from './store.js';
import * as L from './logic.js';
import { withCardio } from './exercises.js';
import * as gh from './github.js';
import { cardGestures } from './gestures.js';

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const theme = window.appTheme; // theme.js, loaded first so the right colours show immediately
const view = $('#view'), sheetRoot = $('#sheet-root');

const PATHS = {
  gear: '<path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0a2.34 2.34 0 0 0 3.319 1.915a2.34 2.34 0 0 1 2.33 4.033a2.34 2.34 0 0 0 0 3.831a2.34 2.34 0 0 1-2.33 4.033a2.34 2.34 0 0 0-3.319 1.915a2.34 2.34 0 0 1-4.659 0a2.34 2.34 0 0 0-3.32-1.915a2.34 2.34 0 0 1-2.33-4.033a2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915"/><circle cx="12" cy="12" r="3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', x: '<path d="M7 7l10 10M17 7L7 17"/>',
  chev: '<path d="M9.5 6l6 6-6 6"/>', check: '<path d="M6 12.5l4 4 8-9"/>',
  bell: '<path d="M4 9v6M7 6.5v11M17 6.5v11M20 9v6M7 12h10"/>', list: '<path d="M8.5 7H20M8.5 12H20M8.5 17H20M4.5 7h.01M4.5 12h.01M4.5 17h.01"/>',
  trash: '<path d="M5 7h14M10 7V4.8h4V7M7 7l.8 12.2h8.4L17 7M10.3 10.5v5.5M13.7 10.5v5.5"/>',
  clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>',
};
const icon = (n, size = 24) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[n]}</svg>`;
// Solid body icons. --cut is the colour of the thin lines inside them.
const BODY = {
  upper: ['-2 0 104 100', '<g fill="currentColor"><path d="M50.3 26H41C40 30 37 31 33 31C29 31 27 33 26 36C25 25 16 22 12 29C12 25 13 22 15 20C21 19 22 11 17 8C12 5 6 8 6.500 14C6 18 4 21 2.500 26C-1 35 -1 42 1 48C4 56 11 59 17 58C22 59 26 57 28 54C28 63 32 70 36 77C38 81 38 85 37 90C37 92 38 93 40 93H50.3Z"/><path d="M26 37C31 40 32 46 29 52M31 50C35 58 45 58 49 53" fill="none" stroke="var(--cut)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><g transform="translate(100 0) scale(-1 1)"><path d="M50.3 26H41C40 30 37 31 33 31C29 31 27 33 26 36C25 25 16 22 12 29C12 25 13 22 15 20C21 19 22 11 17 8C12 5 6 8 6.500 14C6 18 4 21 2.500 26C-1 35 -1 42 1 48C4 56 11 59 17 58C22 59 26 57 28 54C28 63 32 70 36 77C38 81 38 85 37 90C37 92 38 93 40 93H50.3Z"/><path d="M26 37C31 40 32 46 29 52M31 50C35 58 45 58 49 53" fill="none" stroke="var(--cut)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></g><path d="M50 40V56" fill="none" stroke="var(--cut)" stroke-width="2.6" stroke-linecap="round"/></g>'],
  lower: ['0 0 100 102', '<g fill="currentColor"><path d="M26 43H43.500C43.500 50 42 56 41 62C43 70 42 79 39.500 87L40 94C40 96 39 97 37 97H26C24 97 23 95 25 93L31 87C28 78 27 70 29 62C28 56 26 50 26 43Z"/><g transform="translate(100 0) scale(-1 1)"><path d="M26 43H43.500C43.500 50 42 56 41 62C43 70 42 79 39.500 87L40 94C40 96 39 97 37 97H26C24 97 23 95 25 93L31 87C28 78 27 70 29 62C28 56 26 50 26 43Z"/></g><path d="M29 5H71C73 5 74 6 74.500 8L79 36C79 38 78 39 76 39H56C54 39 53.500 38 53 36L50 24L47 36C46.500 38 46 39 44 39H24C22 39 21 38 21 36L25.500 8C26 6 27 5 29 5Z"/></g>'],
};
const bodyIcon = (t, size = 54) => `<svg width="${size}" height="${size}" viewBox="${BODY[t][0]}" aria-hidden="true">${BODY[t][1]}</svg>`;
const ring = (done, total, size = 26, color = 'var(--tint)', track = 'var(--line)') => {
  const c = 2 * Math.PI * 10;
  const full = total && done >= total;
  return `<svg class="dot" width="${size}" height="${size}" viewBox="0 0 26 26" aria-hidden="true"><g fill="none" stroke-width="3" transform="rotate(-90 13 13)"><circle cx="13" cy="13" r="10" stroke="${track}"/><circle cx="13" cy="13" r="10" stroke="${color}" stroke-linecap="round" stroke-dasharray="${total ? (done / total) * c : 0} ${c}" ${done ? '' : 'opacity="0"'}/></g>${full ? `<path d="M8.8 13.3l2.8 2.8 5.4-6" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>` : ''}</svg>`;
};

const cap = (t) => ({ upper: 'Upper body', lower: 'Lower body', cardio: 'Cardio' })[t];
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const asDate = (s) => new Date(s + 'T12:00:00');
const fmtDate = (s, o = { weekday: 'short', day: 'numeric', month: 'short' }) => asDate(s).toLocaleDateString('en-GB', o);
const ago = (s) => {
  if (!s) return 'Not done yet';
  const n = L.daysBetween(s, today());
  return n <= 0 ? 'Today' : n === 1 ? 'Yesterday' : n < 14 ? `${n} days ago` : n < 60 ? `${Math.round(n / 7)} weeks ago` : `${Math.round(n / 30)} months ago`;
};
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const exById = (id) => db.exercises.find((x) => x.id === id);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
// Cardio fields: label above the box, and how a value reads in a sentence.
const FIELD = { time: ['Minutes', (v) => `${v} min`], incline: ['Incline %', (v) => `${v}%`], speed: ['Speed km/h', (v) => `${v} km/h`], resistance: ['Resistance', (v) => `level ${v}`] };
const cardioText = (s) => Object.keys(FIELD).filter((f) => s?.[f] != null).map((f) => FIELD[f][1](s[f])).join(' · ');
const fieldNames = (ex) => { const t = L.fieldsOf(ex).join(', ').replace(/, (?=[^,]*$)/, ' and '); return t[0].toUpperCase() + t.slice(1); };
const range = (ex) => (L.isCardio(ex) ? fieldNames(ex) : `${ex.min}–${ex.max} reps`);
const setText = (s) => (L.isLogged(s) ? `${s.kg} kg × ${s.reps}` : L.isDone(s) ? cardioText(s) : '–');

const still = matchMedia('(prefers-reduced-motion: reduce)');
let tab = 'home', logging = false, exTab = 'upper', openEx = null, pillOpen = false, sheet = null, sheetReturn = null;

function persist() {
  if (!save()) toast("Couldn't save. Your phone's storage for this app is full.");
}

/* ---------- toast ---------- */
let toastTimer;
function toast(text, action, fn) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(text)}</span>${action ? `<button>${esc(action)}</button>` : ''}`;
  if (action) $('button', t).onclick = () => { t.classList.remove('on'); fn(); };
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), action ? 6000 : 3500);
}

/* ---------- main render ---------- */
let drawn = null;
function render() {
  if (!db.active) logging = false;
  document.body.classList.toggle('logging', logging);
  const html = logging ? workoutView() : { home: homeView, history: historyView, exercises: exercisesView }[tab]();
  // Drawing the same page again would interrupt scrolling. The workout screen changes as you type, so it is always redrawn.
  if (logging || html !== drawn) view.innerHTML = html;
  drawn = logging ? null : html;
  if (logging) gestures.refresh();
  renderDock();
  renderPill();
}
const lastOf = (t) => L.newestFirst(db.sessions).find((s) => s.type === t)?.date;
const TABS = [['home', 'bell', 'Workout'], ['history', 'clock', 'History'], ['exercises', 'list', 'Exercises']];
let menuDrawn = null;
function renderDock() {
  const bar = $('#tabs'), at = TABS.findIndex(([id]) => id === tab);
  // The bar is drawn once, so the highlight can slide from one button to the next.
  if (!bar.children.length) bar.innerHTML = `<i id="thumb"></i>${TABS.map(([id, ic, label]) => `<button data-act="tab" data-id="${id}">${icon(ic)}${label}</button>`).join('')}`;
  const thumb = $('#thumb'), moved = thumb.dataset.at && thumb.dataset.at !== `${at}`;
  thumb.dataset.at = at;
  thumb.style.translate = `${at * 100}% 0`;
  if (moved && !still.matches) thumb.animate([{ scale: '1 1' }, { scale: '1.14 .92', offset: .35 }, { scale: '1 1' }], { duration: 420, easing: 'ease-out' });
  for (const b of bar.querySelectorAll('button')) { if (b.dataset.id === tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
  const key = JSON.stringify([!!db.active, today(), lastOf('upper'), lastOf('lower')]);
  if (key === menuDrawn) return;
  menuDrawn = key;
  $('#plus').setAttribute('aria-label', db.active ? 'Add exercise to this workout' : 'Start a workout');
  $('#menu').innerHTML = ['upper', 'lower'].map((t) => `<button data-act="new" data-id="${t}">${bodyIcon(t)}<span><b>${cap(t)}</b><span class="sub">${ago(lastOf(t))}</span></span></button>`).join('');
}
function menu(open) {
  document.body.classList.toggle('menu-open', open);
  $('#plus').setAttribute('aria-expanded', open);
  view.inert = open || !!sheet;
}
const go = (fn) => { menu(false); fn(); render(); scrollTo(0, 0); view.scrollTop = 0; };

const sessionRow = (s) => `<button class="row" data-act="session" data-id="${esc(s.id)}"><span class="grow"><span class="title">${fmtDate(s.date)}</span><br><span class="sub">${[cap(s.type), plural(s.entries.length, 'exercise'), L.duration(s.startedAt, s.finishedAt)].filter(Boolean).join(' · ')}</span></span><span class="chev">${icon('chev', 18)}</span></button>`;

const pct = (v) => { const r = Math.round(v); return `${r > 0 ? '+' : r < 0 ? '−' : ''}${Math.abs(r)}%`; };
const monthName = (m, o = { month: 'short' }) => fmtDate(m + '-01', o);
const joinSets = (a) => (a.length === 1 ? `Set ${a[0]}` : `Sets ${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);

function trendLine(t, points) {
  const W = 302, H = 66, pad = 6;
  const v = points.map((p) => p.pct), lo = Math.min(0, ...v), hi = Math.max(0, ...v), span = Math.max(hi - lo, 5);
  const X = (i) => pad + (i / (points.length - 1)) * (W - 2 * pad), Y = (y) => H - pad - ((y - lo) / span) * (H - 2 * pad);
  const from = monthName(points[0].month), text = `${cap(t)}, ${pct(v.at(-1))} since ${from}`;
  return `<div class="trend"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${text}"><path d="M0 ${Y(0)}H${W}" stroke="var(--line)"/><polyline points="${v.map((y, i) => `${X(i).toFixed(1)},${Y(y).toFixed(1)}`).join(' ')}" fill="none" stroke="var(--tint)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${X(v.length - 1)}" cy="${Y(v.at(-1)).toFixed(1)}" r="4.5" fill="var(--tint)" stroke="var(--card)" stroke-width="2"/></svg><div class="ends"><span>${from}</span><span>${text}</span></div></div>`;
}

function dashboard() {
  const now = today(), S = db.sessions, E = db.exercises;
  const n = L.counts(S, now), months = L.perMonth(S, now), top = Math.max(1, ...months.map((m) => m.n));
  const change = (t) => { const c = L.strengthChange(S, E, t, now); return `<div>${c == null ? '<b class="none">–</b>' : `<b class="num">${pct(c)}</b>`}<span class="sub">${cap(t)}</span></div>`; };
  const trends = ['upper', 'lower'].map((t) => [t, L.strengthTrend(S, E, t, now)]).filter(([, p]) => p.length > 1);
  const up = L.movingUp(S, E, now).slice(0, 5), stuck = L.stuck(S, E, now).slice(0, 5);
  const badge = ({ ex, sets }) => (sets.some((x) => x.to == null) ? 'Go heavier' : ex.mode === 'step' ? `+${ex.step} kg` : sets.length === 1 ? `${sets[0].from} → ${sets[0].to} kg` : 'Next weight');
  const row = (ex, sub, end = '') => `<button class="row" data-act="exercise" data-id="${esc(ex.id)}"><span class="grow"><span class="title">${esc(ex.name)}</span><br><span class="sub num">${sub}</span></span>${end}</button>`;
  return `<div class="tiles"><div class="card"><b class="num">${n.month}</b><span class="sub">this month</span></div><div class="card"><b class="num">${n.year}</b><span class="sub">this year</span></div></div>
  ${weightCard()}
  <div class="card pad"><b class="lab">Strength</b><div class="sub">Last 4 weeks against the 4 before</div><div class="duo">${change('upper')}${change('lower')}</div>${trends.map(([t, p]) => trendLine(t, p)).join('')}</div>
  <div class="card pad"><b class="lab">Workouts per month</b><div class="bars">${months.map((m) => `<div class="${m.month === now.slice(0, 7) ? 'now' : ''}"><em>${m.n}</em><i style="height:${Math.max(2, Math.round((m.n / top) * 65))}px"></i><span>${monthName(m.month)}</span></div>`).join('')}</div></div>
  ${up.length ? `<h2>Moving up next time</h2><div class="card">${up.map((x) => row(x.ex, joinSets(x.sets.map((y) => y.set)), `<span class="kg num">${badge(x)}</span>`)).join('')}</div>` : ''}
  ${stuck.length ? `<h2>Stuck</h2><div class="card">${stuck.map((x) => row(x.ex, `No new best since ${fmtDate(x.since, { day: 'numeric', month: 'short' })}`)).join('')}</div>` : ''}`;
}

const kgText = (w) => `${w.kg.toFixed(1)} kg`;
function weightCard() {
  const all = db.weights, last = all.at(-1);
  if (!last) return `<div class="card"><button class="row" data-act="weight"><span class="grow">Weight<br><span class="sub">Add your first weigh-in</span></span><span class="tintc">Add</span></button></div>`;
  const c = L.weightChange(all), short = { day: 'numeric', month: 'short' };
  const change = !c ? fmtDate(last.date, short) : `${c.kg ? `${c.kg > 0 ? '+' : '−'}${Math.abs(c.kg).toFixed(1)} kg` : 'No change'} since ${fmtDate(c.since, short)}`;
  const due = L.weighDue(all, today());
  return `<button class="card pad weight" data-act="weight"><span class="wtop"><b class="lab">Weight</b>${due ? '<span class="due">Weigh-in due</span><span class="tintc">Add</span>' : `<span class="chev">${icon('chev', 18)}</span>`}</span>
  <span class="wnow num"><b>${kgText(last)}</b><span class="sub">${change}</span></span>${weightLine(all.filter((w) => L.daysBetween(w.date, today()) <= 183))}</button>`;
}
/** One line with a dot for each weigh-in of the last 6 months. */
function weightLine(p) {
  if (p.length < 2) return '';
  const W = 326, H = 104, l = 30, r = 6, t = 8, b = 8, kg = p.map((w) => w.kg);
  let lo = Math.floor(Math.min(...kg)), hi = Math.ceil(Math.max(...kg));
  if (hi - lo < 2) { lo -= 1; hi += 1; }
  const days = L.daysBetween(p[0].date, p.at(-1).date), X = (w) => l + (L.daysBetween(p[0].date, w.date) / days) * (W - l - r), Y = (v) => t + ((hi - v) / (hi - lo)) * (H - t - b);
  const at = p.map((w) => [X(w).toFixed(1), Y(w.kg).toFixed(1)]), short = { day: 'numeric', month: 'short' };
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Weight from ${kgText(p[0])} to ${kgText(p.at(-1))} since ${fmtDate(p[0].date, short)}">${[lo, hi].map((v) => `<path d="M${l} ${Y(v)}H${W}" stroke="var(--line)"/><text x="${l - 8}" y="${Y(v) + 4}" text-anchor="end">${v}</text>`).join('')}<polyline points="${at.map((a) => a.join()).join(' ')}" fill="none" stroke="var(--tint)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>${at.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i === at.length - 1 ? 5 : 3.5}" fill="var(--tint)" stroke="var(--card)" stroke-width="1.5"/>`).join('')}</svg><span class="ends wends"><span>${fmtDate(p[0].date, short)}</span><span>${fmtDate(p.at(-1).date, short)}</span></span>`;
}

function homeView() {
  const st = gh.status(), left = st.expires && !st.needsKey ? L.daysBetween(today(), st.expires) : null;
  const notice = st.needsKey ? ['gh-key', 'Backup is waiting', 'GitHub needs a new access key', 'Fix'] : st.needsChoice ? ['gh-check', 'Backup is waiting', 'Choose which copy to keep', 'Choose']
    : left != null && left <= 14 ? ['gh-key', 'Backup key expires soon', `Make a new one by ${fmtDate(st.expires, { day: 'numeric', month: 'short' })}`, 'Replace'] : null;
  return `<div class="head"><h1>Workout</h1><button class="round glass" data-act="settings" aria-label="Settings">${icon('gear')}</button></div>
  ${db.active ? `<div class="card gap"><button class="row" data-act="resume">${ring(doneCount(), db.active.entries.length)}<span class="grow"><b>${cap(db.active.type)} in progress</b><br><span class="sub">${doneCount()} of ${plural(db.active.entries.length, 'exercise')} done</span></span><span class="tintc">Continue</span></button></div>` : ''}
  ${notice ? `<div class="card gap"><button class="row" data-act="${notice[0]}"><span class="grow">${notice[1]}<br><span class="sub">${notice[2]}</span></span><span class="tintc">${notice[3]}</span></button></div>` : ''}
  ${db.sessions.length ? dashboard()
    : `<div class="card empty">Tap + to log your first workout.</div><h2>Bring in your history</h2><div class="card"><button class="row" data-act="import"><span class="grow">Import a backup file<br><span class="sub">Choose workout-history.json to load your spreadsheet</span></span><span class="chev">${icon('chev', 18)}</span></button>${st.connected ? '' : '<button class="row tintc" data-act="gh-key">Restore from GitHub</button>'}</div><div class="gap"></div>${weightCard()}`}`;
}

function historyView() {
  const groups = Map.groupBy ? Map.groupBy(L.newestFirst(db.sessions), (s) => s.date.slice(0, 7))
    : L.newestFirst(db.sessions).reduce((m, s) => m.set(s.date.slice(0, 7), [...(m.get(s.date.slice(0, 7)) || []), s]), new Map());
  return `<div class="head"><h1>History</h1></div>${db.sessions.length ? [...groups].map(([m, ss]) =>
    `<h2 style="display:flex;justify-content:space-between;align-items:baseline">${fmtDate(m + '-01', { month: 'long', year: 'numeric' })}<span class="sub" style="font-weight:400">${plural(ss.length, 'workout')}</span></h2><div class="card">${ss.map(sessionRow).join('')}</div>`).join('')
    : '<div class="card empty">Finished workouts appear here.</div>'}`;
}

const stepText = (ex) => (ex.mode === 'step' ? `+${ex.step} kg` : 'Uneven steps');
const segment = (act, cur, opts) => `<div class="seg">${opts.map(([v, l]) => `<button type="button" data-act="${act}" data-id="${v}" aria-pressed="${cur === v}">${l}</button>`).join('')}</div>`;
function exercisesView() {
  const all = db.exercises.filter((x) => x.type === exTab).sort((a, b) => a.name.localeCompare(b.name));
  const row = (ex) => `<button class="row" data-act="exercise" data-id="${esc(ex.id)}"><span class="grow"><span class="title">${esc(ex.name)}</span><br><span class="sub">${range(ex)}${L.isCardio(ex) ? '' : ` · ${stepText(ex)}`}</span></span><span class="chev">${icon('chev', 18)}</span></button>`;
  const hidden = all.filter((x) => x.hidden);
  return `<div class="head"><h1>Exercises</h1><button class="round glass" data-act="new-ex" aria-label="New exercise">${icon('plus')}</button></div>
  ${segment('ex-tab', exTab, [['upper', 'Upper'], ['lower', 'Lower'], ['cardio', 'Cardio']])}
  <div class="card">${all.filter((x) => !x.hidden).map(row).join('') || '<div class="empty">No exercises yet.</div>'}</div>
  ${hidden.length ? `<h2>Hidden</h2><div class="card">${hidden.map(row).join('')}</div>` : ''}`;
}

/* ---------- active workout ---------- */
const setsDone = (e) => e.sets.filter(L.isDone).length;
const complete = (e) => setsDone(e) === e.sets.length; // three sets, or one cardio entry
const doneCount = () => db.active.entries.filter(complete).length;
const firstOpen = () => Math.max(0, db.active.entries.findIndex((e) => !complete(e)));

function newEntry(exerciseId) {
  const ex = exById(exerciseId);
  if (L.isCardio(ex)) { // like the weights: settings are filled in from last time, the result is left blank
    const was = L.lastCardio(db.sessions, exerciseId);
    return { exerciseId, sets: [Object.fromEntries(L.fieldsOf(ex).map((f) => [f, f === 'time' ? null : was?.[f] ?? null]))] };
  }
  const last = L.lastSets(db.sessions, exerciseId);
  return { exerciseId, sets: last.map((l) => ({ kg: L.suggest(ex, l).kg, reps: null })) };
}

function setGrid(ex, sets, last, ei) {
  return `<div class="sets"><span class="h"></span><span class="h l">Last time</span><span class="h">kg</span><span class="h">Reps</span>${sets.map((s, i) => {
    const l = last[i], sg = L.suggest(ex, l);
    const blankUp = sg.increase && sg.kg == null;
    const isUp = sg.increase && (s.kg == null || s.kg > l.kg);
    return `<span class="n">${i + 1}</span>
    <span class="last num ${sg.increase ? 'up' : ''}">${l ? `${setText(l)}${sg.increase ? '<small>↑ Go heavier</small>' : ''}` : '–'}</span>
    <input class="box ${isUp ? 'up' : ''}" inputmode="decimal" autocomplete="off" maxlength="6" data-f="kg" data-e="${ei}" data-s="${i}" ${sg.increase ? `data-from="${l.kg}"` : ''} value="${s.kg ?? ''}" placeholder="${blankUp ? `> ${l.kg}` : ''}" aria-label="Set ${i + 1} weight in kg">
    <input class="box" inputmode="numeric" autocomplete="off" maxlength="3" data-f="reps" data-e="${ei}" data-s="${i}" value="${s.reps ?? ''}" placeholder="${ex.min}–${ex.max}" aria-label="Set ${i + 1} reps">`;
  }).join('')}</div>`;
}

function cardioGrid(ex, s, last, ei) {
  const fields = L.fieldsOf(ex);
  return `${last ? `<p class="lasttime num">Last time: ${cardioText(last)}</p>` : ''}<div class="sets cardio" style="--n:${fields.length}">${fields.map((f) => `<label><span class="h">${FIELD[f][0]}</span><input class="box" inputmode="decimal" autocomplete="off" maxlength="5" data-f="${f}" data-e="${ei}" data-s="0" value="${s[f] ?? ''}" placeholder="${f === 'time' ? last?.time ?? '' : ''}"></label>`).join('')}</div>`;
}

const entrySub = (e, ex) => (setsDone(e) ? e.sets.filter(L.isDone).map((x) => `<span>${setText(x)}</span>`).join('') : range(ex));
const HINT = 'workout.hint';
function workoutView() {
  const a = db.active, n = a.entries.length;
  return `<h1>${cap(a.type)}</h1>
  ${a.entries.map((e, i) => {
    const ex = exById(e.exerciseId), open = openEx === i, name = esc(ex.name);
    const btn = (act, label) => `<button class="vh" data-act="${act}" data-id="${i}">${label} ${name}</button>`;
    return `<section class="card ex" data-ex="${i}"><button class="trash" data-act="remove" data-id="${i}" tabindex="-1" aria-hidden="true">${icon('trash', 26)}</button>
    <div class="face"><div class="ex-head"><button class="open" data-act="toggle" data-id="${i}" aria-expanded="${open}"><span class="ringslot">${ring(setsDone(e), e.sets.length)}</span><span><span class="title">${name}</span><span class="sub num setline">${open ? range(ex) : entrySub(e, ex)}</span></span></button>${i ? btn('up', 'Move up') : ''}${i < n - 1 ? btn('down', 'Move down') : ''}${btn('remove', 'Delete')}</div>
    ${!open ? '' : L.isCardio(ex) ? cardioGrid(ex, e.sets[0], L.lastCardio(db.sessions, ex.id), i) : setGrid(ex, e.sets, L.lastSets(db.sessions, ex.id), i)}</div></section>`;
  }).join('')}
  <button class="add" data-act="add">${icon('plus', 20)}Add exercise</button>
  ${n > 1 && !localStorage.getItem(HINT) ? '<p class="note" style="text-align:center">Slide an exercise left to delete it. Hold it to move it.</p>' : ''}`;
}

/* ---------- card movement ---------- */
const cards = () => [...view.querySelectorAll('.ex')];
const ease = { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' };
/** Redraws the workout; cards glide from where they were. */
function glide(change) {
  const list = cards(), was = new Map(db.active.entries.map((e, i) => [e, list[i]?.getBoundingClientRect()]));
  change(); persist(); render();
  if (still.matches) return;
  cards().forEach((c, i) => {
    const w = was.get(db.active.entries[i]), r = c.getBoundingClientRect();
    if (!w) c.animate([{ opacity: 0 }, { opacity: 1 }], ease);
    else if (Math.abs(w.top - r.top) > 1) c.animate([{ transform: `translateY(${w.top - r.top}px)` }, { transform: 'none' }], ease);
  });
}
/** Opens or closes a card with its height growing or shrinking. */
function toggleCard(i) {
  const was = cards().map((c) => c.offsetHeight);
  openEx = openEx === i ? null : i; pillOpen = false; render();
  if (still.matches) return;
  cards().forEach((c, j) => { const h = c.offsetHeight; if (h !== was[j]) c.animate([{ height: `${was[j]}px` }, { height: `${h}px` }], ease); });
}
function moveEntry(from, to) {
  const list = db.active.entries, open = list[openEx];
  list.splice(to, 0, ...list.splice(from, 1));
  openEx = open ? list.indexOf(open) : null;
}
const gestures = cardGestures(view, {
  onUsed: () => { try { localStorage.setItem(HINT, '1'); } catch { /* only a hint */ } },
  onReorder: (from, to) => {
    const top = cards()[from].getBoundingClientRect().top;
    moveEntry(from, to); persist(); render();
    view.scrollTop += cards()[to].getBoundingClientRect().top - top; // the dropped card stays where it landed
  },
});

function nextSet() {
  const a = db.active;
  const order = [openEx, ...a.entries.keys()].filter((i) => i != null && a.entries[i]);
  for (const i of order) {
    const s = a.entries[i].sets.findIndex((x) => !L.isDone(x));
    if (s >= 0) return { ex: exById(a.entries[i].exerciseId), s, set: a.entries[i].sets[s] };
  }
  return null;
}
const restText = () => (db.active?.restFrom ? L.elapsed(Date.now() - db.active.restFrom) : '');
const timeText = () => (db.active ? L.duration(db.active.startedAt, L.endTime(db.active, Date.now())) : '');
// Someone may be on the treadmill, so the clock on screen keeps running while a cardio exercise has no time yet.
const clockText = () => (db.active?.entries.some((e) => L.isCardio(exById(e.exerciseId)) && !complete(e)) ? L.duration(db.active.startedAt, Date.now()) : timeText());
const nextText = ({ ex, s, set }) => (L.isCardio(ex) ? cardioText(set) || range(ex) : `Set ${s + 1}${set.kg != null ? ` · ${set.kg} kg` : ''} · ${range(ex)}`);
function renderPill() {
  const slot = $('#pill-slot');
  if (!logging || !db.active) { slot.innerHTML = ''; return; }
  const a = db.active, n = a.entries.length, next = pillOpen ? nextSet() : null;
  slot.innerHTML = `<div id="pill" class="${pillOpen ? 'open' : ''}"><button class="top num" data-act="pill" aria-expanded="${pillOpen}" aria-label="Workout progress, total time and rest time"><span class="prog">${ring(doneCount(), n, 26, 'var(--done)')}${doneCount()}/${n}</span><span class="total">${clockText()}</span><span class="rest">${restText()}</span></button>
  ${pillOpen ? `<div class="more"><div class="lab">${next ? `Next · ${esc(next.ex.name)}` : 'All sets logged'}</div><div class="big num">${next ? nextText(next) : 'Nice work'}</div>
  <div class="times num"><div><span class="lab">Workout time</span><b class="total">${clockText()}</b></div>${a.restFrom ? `<div><span class="lab">Resting</span><b class="rest">${restText()}</b></div>` : ''}</div>${a.restFrom ? '<button class="stop" data-act="rest-stop">Stop rest timer</button>' : ''}</div>` : ''}</div>`;
}
setInterval(() => {
  if (!logging) return;
  const put = (sel, text) => { for (const el of $('#pill-slot').querySelectorAll(sel)) if (el.textContent !== text) el.textContent = text; };
  put('.rest', restText()); put('.total', clockText());
}, 500);

function onSetInput(el) {
  const { f, e, s } = el.dataset;
  const editing = sheet?.name === 'session';
  const entry = (editing ? sheet.draft : db.active).entries[e], set = entry.sets[s];
  const was = L.isDone(set), cardio = f in FIELD;
  const v = L.parseNum(el.value);
  set[f] = f === 'reps' && v != null ? Math.floor(v) : v;
  if (f === 'kg') el.classList.toggle('up', el.dataset.from != null && (v == null || v > Number(el.dataset.from)));
  if (editing) return;
  if (!cardio) $(`.box[data-f=kg][data-e="${e}"][data-s="${s}"]`, view).classList.toggle('missing', set.reps > 0 && set.kg == null);
  if (L.isDone(set)) { db.active.lastSetAt = Date.now(); db.active.cardioMs = cardio ? set.time * 60e3 : 0; }
  if (!was && L.isDone(set)) db.active.restFrom = cardio ? null : Date.now(); // cardio isn't followed by another set
  persist();
  $(`[data-ex="${e}"] .ringslot`, view).innerHTML = ring(setsDone(entry), entry.sets.length);
  renderPill();
}

function finishWorkout() {
  const a = db.active;
  const entries = a.entries.map((e) => ({ exerciseId: e.exerciseId, sets: e.sets.map((s) => (L.isLogged(s) ? { kg: s.kg, reps: s.reps } : L.isDone(s) ? { ...s } : { kg: null, reps: null })) }))
    .filter(setsDone);
  if (!entries.length) return;
  for (const e of entries) for (const s of e.sets) if (L.isLogged(s)) L.learnWeight(exById(e.exerciseId), s.kg);
  db.sessions.push({ id: a.id, type: a.type, date: a.date, startedAt: a.startedAt, finishedAt: L.endTime(a, Date.now()), entries });
  db.active = null;
  persist();
  closeSheet();
  go(() => { logging = false; tab = 'home'; });
  toast('Workout saved');
  gh.backup(exportData);
}

/* ---------- sheets ---------- */
let leaving; // timer while a closed sheet is still sliding away
function openSheet(s) {
  clearTimeout(leaving); sheetRoot.inert = false;
  if (!sheet) sheetReturn = document.activeElement;
  sheet = s; renderSheet(true);
}
function closeSheet() {
  sheet = null; document.body.classList.remove('locked');
  const box = $('.sheet', sheetRoot);
  if (!box || still.matches) sheetRoot.innerHTML = '';
  else if (!sheetRoot.inert) { // slide away from wherever it is now, even halfway through opening
    const out = { duration: 300, easing: 'cubic-bezier(.4,0,.6,1)', fill: 'forwards' }, scrim = $('.scrim', sheetRoot);
    sheetRoot.inert = true;
    box.animate([{ transform: getComputedStyle(box).transform }, { transform: 'translateY(100%)' }], out);
    scrim.animate([{ opacity: getComputedStyle(scrim).opacity }, { opacity: 0 }], out);
    leaving = setTimeout(() => { sheetRoot.innerHTML = ''; sheetRoot.inert = false; }, 300);
  }
  for (const el of [view, $('#dock'), $('#bar')]) el.inert = false;
  if (sheetReturn?.isConnected) sheetReturn.focus({ preventScroll: true });
}
let shownSheet = null;
function renderSheet(first) {
  const { title, body, foot = '', tall } = SHEETS[sheet.name](sheet);
  const box = $('.sheet', sheetRoot);
  if (!first && box) { // keep the same sheet, so it neither jumps nor loses its scroll position
    box.classList.toggle('tall', !!tall); box.setAttribute('aria-label', title);
    $('.sheet-head span', box).textContent = title;
    const content = $('.sheet-body', box);
    content.innerHTML = body;
    if (sheet.name !== shownSheet) content.scrollTop = 0;
    $('.sheet-foot', box)?.remove();
    if (foot) box.insertAdjacentHTML('beforeend', `<div class="sheet-foot">${foot}</div>`);
  } else sheetRoot.innerHTML = `<div class="scrim" data-act="close"></div><section class="sheet ${tall ? 'tall' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="sheet-head"><button class="round" data-act="close" aria-label="Close">${icon('x', 22)}</button><span>${esc(title)}</span><span></span></div><div class="sheet-body">${body}</div>${foot ? `<div class="sheet-foot">${foot}</div>` : ''}</section>`;
  shownSheet = sheet.name;
  document.body.classList.add('locked');
  for (const el of [view, $('#dock'), $('#bar')]) el.inert = true;
  if (first) $('.sheet-head button', sheetRoot).focus({ preventScroll: true, focusVisible: false });
}

const SHEETS = {
  pick(s) {
    const used = new Set(s.adding ? db.active.entries.map((e) => e.exerciseId) : []);
    const list = (type) => L.smartList(db.exercises, db.sessions, type, today()).filter((x) => !used.has(x.ex.id));
    const items = list(s.type), cardio = list('cardio');
    const row = ({ ex, last }) => { const i = s.picked.indexOf(ex.id), find = `${ex.name}${L.isCardio(ex) ? ' cardio' : ''}`.toLowerCase(); return `<button class="row" data-act="pick" data-id="${esc(ex.id)}" data-name="${esc(find)}" aria-pressed="${i >= 0}" ${match(find, s.q) ? '' : 'style="display:none"'}><span class="grow"><span class="title">${esc(ex.name)}</span><br><span class="sub">${range(ex)} · ${ago(last)}</span></span><span class="pick">${i >= 0 ? i + 1 : ''}</span></button>`; };
    const group = (a, title = '') => (a.length ? `<div data-group ${a.some((x) => match(`${x.ex.name}${title && ' cardio'}`, s.q)) ? '' : 'style="display:none"'}>${title && `<h2>${title}</h2>`}<div class="card">${a.map(row).join('')}</div></div>` : '');
    const n = s.picked.length;
    return {
      title: s.adding ? 'Add exercise' : `${cap(s.type)}`, tall: true,
      body: `<input class="search" type="search" placeholder="Search" aria-label="Search exercises" data-filter value="${esc(s.q || '')}">
      ${group(items)}${group(cardio, 'Cardio')}
      <button class="add" data-act="new-ex">${icon('plus', 20)}New exercise</button>`,
      foot: `<button class="primary" data-act="pick-done" ${n ? '' : 'disabled'}>${n ? (s.adding ? `Add ${plural(n, 'exercise')}` : `Start with ${plural(n, 'exercise')}`) : 'Choose exercises'}</button>`,
    };
  },
  finish() {
    const a = db.active;
    const lifts = a.entries.filter((e) => !L.isCardio(exById(e.exerciseId))), cardio = a.entries.filter((e) => !lifts.includes(e) && setsDone(e));
    const sets = lifts.reduce((n, e) => n + setsDone(e), 0), total = lifts.length * L.SETS, any = sets || cardio.length;
    const half = a.entries.reduce((n, e) => n + e.sets.filter((s) => s.reps > 0 && s.kg == null).length, 0);
    const up = a.entries.flatMap((e) => { const ex = exById(e.exerciseId); const k = e.sets.map((s, i) => (L.isLogged(s) && s.reps >= ex.max ? i + 1 : 0)).filter(Boolean); return k.length ? [[ex, k]] : []; });
    return {
      title: 'Finish workout',
      body: `<div class="card stats num"><div><b>${a.entries.filter(setsDone).length}</b><span>exercises</span></div><div>${total ? `<b>${sets}</b><span>of ${total} sets</span>` : `<b>${L.round(cardio.reduce((m, e) => m + e.sets[0].time, 0))}</b><span>minutes of cardio</span>`}</div><div><b>${timeText()}</b><span>workout time</span></div></div>
      ${half ? `<p class="err" style="margin-top:12px">${plural(half, 'set')} ${half === 1 ? 'has' : 'have'} reps but no weight and won't be saved.</p>` : ''}
      ${cardio.length ? `<h2>Cardio</h2><div class="card">${cardio.map((e) => `<div class="row"><span class="grow">${esc(exById(e.exerciseId).name)}<br><span class="sub num">${cardioText(e.sets[0])}</span></span></div>`).join('')}</div>` : ''}
      ${up.length ? `<h2>Heavier next time</h2><div class="card">${up.map(([ex, k]) => `<div class="row"><span class="grow">${esc(ex.name)}</span><span class="sub">Set ${k.join(', ')}</span></div>`).join('')}</div>` : ''}`,
      foot: `<button class="primary" data-act="finish-yes" ${any ? '' : 'disabled'}>${any ? 'Save workout' : 'Nothing logged yet'}</button><button class="plain redc" data-act="discard">${sheet.sure ? 'Tap again to discard' : 'Discard workout'}</button>`,
    };
  },
  session(s) {
    const src = s.draft || db.sessions.find((x) => x.id === s.id);
    return {
      title: s.draft ? 'Edit workout' : fmtDate(src.date, { weekday: 'long', day: 'numeric', month: 'long' }), tall: true,
      body: `${s.draft ? `<div class="card" style="margin-bottom:12px"><label class="row">Date<input class="inp" type="date" data-date max="${today()}" value="${src.date}"></label></div>` : `<p class="sub" style="text-align:center;margin:0 0 14px">${[cap(src.type), L.duration(src.startedAt, src.finishedAt)].filter(Boolean).join(' · ')}</p>`}
      ${src.entries.map((e, i) => { const ex = exById(e.exerciseId); return s.draft
        ? `<div class="card ex"><div class="row"><b>${esc(ex.name)}</b></div>${L.isCardio(ex) ? cardioGrid(ex, e.sets[0], null, i) : `<div class="sets" style="grid-template-columns:18px 1fr 1fr"><span></span><span class="h">kg</span><span class="h">Reps</span>${e.sets.map((x, j) => `<span class="n">${j + 1}</span>${['kg', 'reps'].map((f) => `<input class="box" inputmode="${f === 'kg' ? 'decimal' : 'numeric'}" maxlength="6" data-f="${f}" data-e="${i}" data-s="${j}" value="${x[f] ?? ''}" aria-label="${esc(ex.name)} set ${j + 1} ${f}">`).join('')}`).join('')}</div>`}</div>`
        : `<div class="card"><div class="row"><span class="grow"><span class="title"><b>${esc(ex.name)}</b></span><span class="setline num">${e.sets.map((x) => `<span>${setText(x)}</span>`).join('')}</span></span></div></div>`; }).join('')}`,
      foot: s.draft ? '<button class="primary" data-act="session-save">Save changes</button>'
        : `<button class="plain" data-act="session-edit">Edit</button><button class="plain redc" data-act="session-delete">${s.sure ? 'Tap again to delete' : 'Delete workout'}</button>`,
    };
  },
  exercise(s) {
    const ex = exById(s.id), cardio = L.isCardio(ex), h = (cardio ? L.cardioHistory : L.exerciseHistory)(db.sessions, s.id);
    const level = cardio && L.fieldsOf(ex).at(-1), most = cardio && Math.max(...h.flatMap((x) => x.sets.map((y) => y[level] ?? 0)));
    return {
      title: ex.name, tall: true,
      body: `${h.length ? `<div class="card stats num"><div><b>${Math.max(...h.map((x) => x.top))}</b><span>${cardio ? 'longest, min' : 'top kg'}</span></div><div><b>${cardio ? most || '–' : Math.max(...h.map((x) => x.best)).toFixed(1)}</b><span>${!cardio ? 'est. 1-rep max' : level === 'speed' ? 'top km/h' : 'top resistance'}</span></div><div><b>${h.length}</b><span>${h.length === 1 ? 'workout' : 'workouts'}</span></div></div>
        ${h.length > 1 ? chart(h, ...(cardio ? ['Time', 'min'] : ['Heaviest set', 'kg'])) : ''}` : '<div class="card empty">Results appear here after your first workout with this exercise.</div>'}
      <h2>Setup</h2><div class="card"><button class="row" data-act="ex-edit"><span class="grow">${range(ex)}<br><span class="sub">${cardio ? 'What you log for this exercise' : ex.mode === 'step' ? `Goes up ${ex.step} kg at a time` : ex.weights.length ? `Uneven steps · ${ex.weights.length} known weights` : 'Uneven steps · no weights known yet'}</span></span><span class="tintc">Edit</span></button></div>
      ${h.length ? `<h2>Every workout</h2><div class="card">${[...h].reverse().map((x) => `<div class="row"><span class="grow">${fmtDate(x.date, { day: 'numeric', month: 'short', year: 'numeric' })}<span class="setline num">${x.sets.map((y) => `<span>${setText(y)}</span>`).join('')}</span></span></div>`).join('')}</div>` : ''}`,
    };
  },
  edit(s) {
    const d = s.draft, cardio = L.isCardio(d);
    // An exercise can't switch between lifting and cardio later: its history would no longer fit.
    const types = [['upper', 'Upper'], ['lower', 'Lower'], ...(s.id ? [] : [['cardio', 'Cardio']])];
    return {
      title: s.id ? 'Edit exercise' : 'New exercise', tall: true,
      body: `<div class="card"><label class="row"><input class="inp left" data-d="name" maxlength="60" placeholder="Name" aria-label="Name" value="${esc(d.name)}"></label></div><div style="height:14px"></div>
      ${s.id && cardio ? '' : segment('d-type', d.type, types)}
      ${cardio ? `<h2>What to log</h2>${segment('d-kind', d.kind, [['treadmill', 'Incline and speed'], ['bike', 'Resistance']])}
      <p class="note">${d.kind === 'bike' ? 'You log time and resistance. For a bike, rower or cross trainer.' : 'You log time, incline and speed. For a treadmill.'}</p>`
      : `<div class="card"><div class="row"><span class="grow">Rep range</span><input class="inp short num" inputmode="numeric" data-d="min" aria-label="Lowest reps" value="${esc(d.min)}"><span class="sub">to</span><input class="inp short num" inputmode="numeric" data-d="max" aria-label="Highest reps" value="${esc(d.max)}"></div></div>
      <h2>Weight increase</h2>
      ${segment('d-mode', d.mode, [['step', 'Fixed step'], ['list', 'Uneven steps']])}
      ${d.mode === 'step' ? `<div class="card"><label class="row"><span class="grow">Goes up by</span><input class="inp short num" inputmode="decimal" data-d="step" value="${esc(d.step ?? '')}"><span class="sub">kg</span></label></div>`
        : `<div class="card"><label class="row"><input class="inp left num" inputmode="decimal" data-weight placeholder="Add a weight in kg" aria-label="Add a weight in kg"><button type="button" class="tintc" data-act="w-add" style="min-height:44px;padding:0 4px">Add</button></label>${d.weights.length ? `<div class="chips num">${d.weights.map((w) => `<button type="button" data-act="w-del" data-id="${w}" aria-label="Remove ${w} kg">${w}${icon('x', 14)}</button>`).join('')}</div>` : ''}</div>
        <p class="note">For machines where the steps vary. When it's time to go heavier, you get the next weight on this list. New weights you log are added automatically.</p>`}`}
      ${s.err ? `<p class="err" role="alert" style="margin-top:12px">${esc(s.err)}</p>` : ''}`,
      foot: `<button class="primary" data-act="ex-save">Save</button>${s.id ? `<button class="plain ${d.hidden ? '' : 'redc'}" data-act="ex-hide">${d.hidden ? 'Show in lists again' : 'Hide exercise'}</button>` : ''}`,
    };
  },
  weight(s) {
    const all = db.weights, last = all.at(-1);
    return {
      title: 'Weight', tall: true, // tall, so the box and Save stay above the keyboard
      body: `<div class="card pad weigh"><label class="sub" for="kg">Today, ${fmtDate(today())}</label><div class="wbox num"><input id="kg" class="box" inputmode="decimal" autocomplete="off" maxlength="5" data-d="kg" value="${esc(s.draft.kg)}" placeholder="${last ? last.kg.toFixed(1) : ''}" aria-label="Your weight in kg"><span>kg</span></div>
      ${s.err ? `<p class="err" role="alert" style="margin:0 0 12px">${esc(s.err)}</p>` : ''}<button class="primary" data-act="weight-save">Save</button></div>
      ${all.length ? `<h2>Weigh-ins</h2><div class="card">${[...all].reverse().map((w) => `<button class="row" data-act="weigh-edit" data-id="${w.date}"><span class="grow">${fmtDate(w.date, { day: 'numeric', month: 'short', year: 'numeric' })}</span><span class="num">${kgText(w)}</span><span class="chev">${icon('chev', 18)}</span></button>`).join('')}</div>` : ''}`,
    };
  },
  weighin(s) {
    return {
      title: 'Edit weigh-in', tall: true,
      body: `<div class="card"><label class="row"><span class="grow">Date</span><input class="inp" type="date" data-d="date" max="${today()}" value="${esc(s.draft.date)}"></label><label class="row"><span class="grow">Weight in kg</span><input class="inp short num" style="flex-basis:72px" inputmode="decimal" maxlength="5" data-d="kg" value="${esc(s.draft.kg)}"></label></div>
      ${s.err ? `<p class="err" role="alert" style="margin-top:12px">${esc(s.err)}</p>` : ''}<button class="primary" style="margin-top:16px" data-act="weight-save">Save</button><button class="plain redc" data-act="weigh-delete">${s.sure ? 'Tap again to delete' : 'Delete weigh-in'}</button>`,
    };
  },
  settings() {
    const st = gh.status(), when = (d) => new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    return {
      title: 'Settings',
      body: `<h2 style="margin-top:8px">Appearance</h2>${segment('theme', theme.get(), [['auto', 'Automatic'], ['light', 'Light'], ['dark', 'Dark']])}
      <h2>Automatic backup</h2><div class="card">${!st.connected ? '<button class="row tintc" data-act="gh-key">Connect GitHub</button>'
        : `<div class="row"><span class="grow">${st.needsKey ? 'New access key needed' : st.needsChoice ? 'Waiting for your choice' : st.pending ? 'Waiting to back up' : 'Up to date'}<br><span class="sub">${st.lastBackup ? `Last backup ${when(st.lastBackup)}` : 'No backup yet'}</span></span></div>${st.needsKey ? '' : `<button class="row tintc" data-act="${st.needsChoice ? 'gh-check' : 'gh-now'}">${st.needsChoice ? 'Choose which copy to keep' : 'Back up now'}</button><button class="row tintc" data-act="gh-restore">Restore from GitHub</button>`}<button class="row tintc" data-act="gh-key">Replace access key</button><button class="row redc" data-act="gh-off">${sheet.sure ? 'Tap again to disconnect' : 'Disconnect'}</button>`}</div>
      <p class="note">${st.connected ? `Saved after every workout to your private repository ${esc(st.repo)}.${st.expires ? ` The key works until ${fmtDate(st.expires, { day: 'numeric', month: 'long', year: 'numeric' })}.` : ''}` : 'Saves a copy to your private GitHub repository after every workout.'}</p>
      <h2>File</h2><div class="card"><button class="row tintc" data-act="export">Export a copy</button><button class="row tintc" data-act="import">Import a file</button></div><p class="note">Importing replaces everything stored on this device.</p>`,
    };
  },
  key(s) {
    return {
      title: 'GitHub access key',
      body: `<div class="card"><label class="row"><input class="inp left" type="password" data-key autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Paste your key" aria-label="GitHub access key"></label></div>
      <p class="note">The key stays on this device. It is never included in a backup or an exported file.</p>${s.err ? `<p class="err" role="alert">${esc(s.err)}</p>` : ''}`,
      foot: `<button class="primary" data-act="gh-connect" ${s.busy ? 'disabled' : ''}>${s.busy ? 'Checking…' : 'Connect'}</button>`,
    };
  },
  confirm(s) {
    return { title: s.title, body: `<p style="text-align:center;margin:6px 12px 14px" class="sub">${esc(s.text)}</p>`, foot: `<button class="primary" data-act="confirm-yes">${esc(s.yes)}</button>${s.no ? `<button class="plain" data-act="confirm-no">${esc(s.no)}</button>` : ''}` };
  },
};
const match = (name, q) => !q || name.toLowerCase().includes(q.trim().toLowerCase());

/* ---------- chart: heaviest set or cardio minutes per workout ---------- */
let chartData = null;
function chart(h, label, unit) {
  const W = 340, H = 150, l = 30, r = 12, t = 12, b = 22;
  const t0 = +asDate(h[0].date), t1 = +asDate(h.at(-1).date) || 1;
  let lo = Math.min(...h.map((x) => x.top)), hi = Math.max(...h.map((x) => x.top));
  const pad = Math.max((hi - lo) * 0.15, 1); lo = Math.max(0, Math.floor(lo - pad)); hi = Math.ceil(hi + pad);
  const X = (d) => l + ((+asDate(d) - t0) / Math.max(1, t1 - t0)) * (W - l - r), Y = (v) => t + (1 - (v - lo) / (hi - lo)) * (H - t - b);
  const pts = h.map((x) => ({ x: X(x.date), y: Y(x.top), d: x, unit }));
  chartData = pts;
  const last = pts.at(-1);
  const short = { day: 'numeric', month: 'short' };
  return `<div class="card chart" style="margin-top:12px"><div class="chart-top num"><span>${label}</span><span id="chart-tip">${chartTip(last)}</span></div>
  <svg viewBox="0 0 ${W} ${H}" data-chart role="img" aria-label="${label} per workout, from ${h[0].top} ${unit} to ${h.at(-1).top} ${unit}. Every value is listed below.">
  ${[lo, (lo + hi) / 2, hi].map((v) => `<line x1="${l}" x2="${W - r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${l - 6}" y="${Y(v) + 4}" text-anchor="end">${L.round(v)}</text>`).join('')}
  <text x="${l}" y="${H - 4}">${fmtDate(h[0].date, short)}</text><text x="${W - r}" y="${H - 4}" text-anchor="end">${fmtDate(h.at(-1).date, short)}</text>
  <polyline points="${pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}" fill="none" stroke="var(--tint)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
  <line id="chart-x" x1="${last.x}" x2="${last.x}" y1="${t}" y2="${H - b}" stroke="var(--ink3)" opacity="0"/>
  <circle id="chart-dot" cx="${last.x}" cy="${last.y}" r="5" fill="var(--tint)" stroke="var(--card)" stroke-width="2"/></svg></div>`;
}
const chartTip = (p) => `${fmtDate(p.d.date, { day: 'numeric', month: 'short' })} · ${p.d.top} ${p.unit}`;
function chartMove(ev) {
  const svg = ev.target.closest?.('[data-chart]');
  if (!svg) return;
  const box = svg.getBoundingClientRect(), x = ((ev.clientX - box.left) / box.width) * 340;
  const p = chartData.reduce((a, c) => (Math.abs(c.x - x) < Math.abs(a.x - x) ? c : a));
  $('#chart-tip').textContent = chartTip(p);
  const dot = $('#chart-dot'), line = $('#chart-x');
  dot.setAttribute('cx', p.x); dot.setAttribute('cy', p.y);
  line.setAttribute('x1', p.x); line.setAttribute('x2', p.x); line.setAttribute('opacity', 1);
}
addEventListener('pointermove', chartMove); addEventListener('pointerdown', chartMove);

/* ---------- actions ---------- */
function saveExercise() {
  const d = sheet.draft, min = L.parseNum(d.min), max = L.parseNum(d.max), step = L.parseNum(d.step), name = d.name.trim(), cardio = L.isCardio(d);
  const clash = db.exercises.some((x) => x.id !== sheet.id && x.type === d.type && x.name.toLowerCase() === name.toLowerCase());
  sheet.err = !name ? 'Give the exercise a name.' : clash ? 'You already have an exercise with this name.'
    : cardio ? null : !(Number.isInteger(min) && Number.isInteger(max) && min > 0 && max >= min) ? 'Enter a rep range such as 4 to 8.'
    : d.mode === 'step' && !(step > 0) ? 'Enter how many kg each step adds, or choose Uneven steps.' : null;
  if (sheet.err) return renderSheet();
  const typed = L.parseNum($('[data-weight]', sheetRoot)?.value);
  const { kind, ...lift } = d;
  const rec = cardio ? { ...(sheet.id && { id: sheet.id }), name, type: 'cardio', kind, hidden: d.hidden } : { ...lift, name, min, max, step: d.mode === 'step' ? step : null };
  if (typed) L.learnWeight(rec, typed);
  const back = sheet.back;
  if (sheet.id) Object.assign(exById(sheet.id), rec);
  else { rec.id = uid(); db.exercises.push(rec); }
  persist(); gh.backup(exportData);
  exTab = rec.type;
  if (back) { if (!sheet.id && back.picked && (cardio || back.type === rec.type)) back.picked.push(rec.id); sheet = back; renderSheet(); render(); } else { closeSheet(); render(); }
}

/** Back to the list after changing a weigh-in; today's box follows the change. */
function weighBack(back) {
  sheet = back; sheet.err = null;
  sheet.draft.kg = db.weights.find((w) => w.date === today())?.kg.toFixed(1) ?? '';
  renderSheet(); render();
}

/** Two taps for anything that deletes. */
const sure = () => { if (sheet.sure) return true; sheet.sure = true; renderSheet(); return false; };

const ACT = {
  tab: (id) => go(() => { tab = id; }),
  settings: () => openSheet({ name: 'settings' }),
  weight: () => {
    const now = db.weights.find((w) => w.date === today());
    openSheet({ name: 'weight', draft: { date: today(), kg: now ? now.kg.toFixed(1) : '' } });
    $('#kg').focus({ preventScroll: true }); // opens the keyboard straight away
  },
  'weight-save': () => {
    const { date, kg: typed } = sheet.draft, kg = L.parseNum(typed), { old, back } = sheet;
    sheet.err = !(kg >= 20 && kg <= 400) ? 'Enter your weight in kg, such as 82.4.' : !date || date > today() ? 'Choose a date up to today.' : null;
    if (sheet.err) return renderSheet();
    db.weights = L.setWeight(db.weights.filter((w) => w.date !== old), date, kg);
    persist(); gh.backup(exportData);
    if (back) weighBack(back); else { closeSheet(); render(); toast('Weight saved'); }
  },
  'weigh-edit': (id) => { sheet = { name: 'weighin', old: id, back: sheet, draft: { date: id, kg: db.weights.find((w) => w.date === id).kg.toFixed(1) } }; renderSheet(); },
  'weigh-delete': () => { if (sure()) { const { old, back } = sheet; db.weights = db.weights.filter((w) => w.date !== old); persist(); gh.backup(exportData); weighBack(back); } },
  close: () => { if (sheet?.back) { sheet = sheet.back; renderSheet(); } else closeSheet(); },
  theme: (id) => { theme.set(id); renderSheet(); },
  plus: () => { if (db.active) ACT.add(); else menu(!document.body.classList.contains('menu-open')); },
  'menu-close': () => menu(false),
  new: (type) => { menu(false); openSheet({ name: 'pick', type, picked: [] }); },
  add: () => openSheet({ name: 'pick', type: db.active.type, picked: [], adding: true }),
  pick: (id) => { const p = sheet.picked, i = p.indexOf(id); i < 0 ? p.push(id) : p.splice(i, 1); renderSheet(); },
  'pick-done': () => {
    const { picked, adding, type } = sheet;
    if (adding) { openEx = db.active.entries.length; db.active.entries.push(...picked.map(newEntry)); } else {
      db.active = { id: uid(), type, date: today(), startedAt: Date.now(), restFrom: null, entries: picked.map(newEntry) };
      openEx = 0; pillOpen = false;
    }
    logging = true; persist(); closeSheet(); render();
    if (!adding) { scrollTo(0, 0); view.scrollTop = 0; } else $(`[data-ex="${openEx}"]`, view)?.scrollIntoView({ block: 'center' });
  },
  resume: () => go(() => { logging = true; openEx = firstOpen(); }),
  leave: () => go(() => { logging = false; tab = 'home'; }),
  toggle: (id) => toggleCard(+id),
  up: (id) => glide(() => moveEntry(+id, +id - 1)),
  down: (id) => glide(() => moveEntry(+id, +id + 1)),
  remove: (id) => {
    const i = +id, w = db.active, gone = w.entries[i];
    glide(() => { w.entries.splice(i, 1); if (openEx === i) openEx = null; else if (openEx > i) openEx -= 1; });
    toast(`${exById(gone.exerciseId).name} deleted`, 'Undo', () => {
      if (db.active !== w || w.entries.some((e) => e.exerciseId === gone.exerciseId)) return;
      glide(() => { w.entries.splice(i, 0, gone); if (openEx != null && openEx >= i) openEx += 1; });
    });
  },
  pill: () => { pillOpen = !pillOpen; renderPill(); },
  'rest-stop': () => { db.active.restFrom = null; pillOpen = false; persist(); renderPill(); },
  finish: () => openSheet({ name: 'finish' }),
  'finish-yes': finishWorkout,
  discard: () => { if (sure()) { db.active = null; persist(); closeSheet(); go(() => { logging = false; }); } },
  session: (id) => openSheet({ name: 'session', id }),
  'session-edit': () => { sheet.draft = structuredClone(db.sessions.find((x) => x.id === sheet.id)); renderSheet(); },
  'session-save': () => {
    const d = sheet.draft;
    for (const e of d.entries) e.sets = e.sets.map((s) => (L.isDone(s) ? s : { kg: null, reps: null }));
    d.entries = d.entries.filter(setsDone);
    if (!d.entries.length) return toast('Keep at least one exercise, or delete the workout.');
    db.sessions[db.sessions.findIndex((x) => x.id === d.id)] = d;
    persist(); gh.backup(exportData); sheet = { name: 'session', id: d.id }; renderSheet(); render();
  },
  'session-delete': () => { if (sure()) { db.sessions = db.sessions.filter((x) => x.id !== sheet.id); persist(); gh.backup(exportData); closeSheet(); render(); } },
  'ex-tab': (id) => { exTab = id; render(); },
  exercise: (id) => openSheet({ name: 'exercise', id }),
  'ex-edit': () => { const ex = exById(sheet.id); sheet = { name: 'edit', id: ex.id, draft: structuredClone(ex), back: sheet }; renderSheet(); },
  'new-ex': () => openSheet({ name: 'edit', back: sheet, draft: { name: sheet?.q || '', type: sheet?.type || exTab, kind: 'treadmill', min: 8, max: 12, mode: 'step', step: 2, weights: [], hidden: false } }),
  'd-type': (id) => { sheet.draft.type = id; renderSheet(); },
  'd-kind': (id) => { sheet.draft.kind = id; renderSheet(); },
  'd-mode': (id) => { sheet.draft.mode = id; sheet.err = null; renderSheet(); },
  'w-add': () => { const v = L.parseNum($('[data-weight]', sheetRoot).value); if (v) L.learnWeight(sheet.draft, v); renderSheet(); $('[data-weight]', sheetRoot).focus(); },
  'w-del': (id) => { sheet.draft.weights = sheet.draft.weights.filter((w) => w !== +id); renderSheet(); },
  'ex-save': saveExercise,
  'ex-hide': () => { const ex = exById(sheet.id); ex.hidden = !ex.hidden; persist(); gh.backup(exportData); closeSheet(); render(); toast(ex.hidden ? 'Hidden. Its history is kept.' : 'Back in your lists'); },
  export: exportFile,
  import: importFile,
  'confirm-yes': () => { const f = sheet.onYes; closeSheet(); f(); },
  'confirm-no': () => { const f = sheet.onNo; closeSheet(); f(); },
  'gh-key': () => { if (sheet) closeSheet(); openSheet({ name: 'key' }); },
  'gh-connect': async () => {
    const mine = sheet, typed = $('[data-key]', sheetRoot).value;
    mine.busy = true; mine.err = null; renderSheet();
    try {
      await gh.connect(typed);
      if (sheet === mine) closeSheet();
      render(); toast('GitHub connected');
      await gh.check();
    } catch (e) {
      if (sheet !== mine) return;
      mine.busy = false; mine.err = e instanceof gh.KeyProblem ? e.message : "Couldn't reach GitHub. Check your connection and try again."; renderSheet();
      $('[data-key]', sheetRoot).value = typed;
    }
  },
  'gh-check': () => { if (sheet) closeSheet(); gh.check(); },
  'gh-now': async () => { await gh.backup(exportData); if (gh.status().needsChoice) return ACT['gh-check'](); toast(gh.status().pending ? 'Backup is still waiting' : 'Backed up to GitHub'); },
  'gh-restore': async () => {
    try {
      const d = await gh.download();
      if (!d) return toast('No backup found on GitHub.');
      askRestore(L.checkBackup(d), () => { gh.accept(); gh.backup(exportData); });
    } catch (e) { toast(e instanceof gh.KeyProblem ? e.message : "Couldn't get the backup from GitHub."); }
  },
  'gh-off': () => { if (sure()) { gh.disconnect(); sheet.sure = false; renderSheet(); render(); } },
};

const describe = (d) => { const l = L.newestFirst(d.sessions)[0]; return `${plural(d.sessions.length, 'workout')}${l ? `, latest ${fmtDate(l.date, { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}`; };
function applyData(d, msg) { const ok = replaceData(d); go(() => { tab = 'home'; }); toast(ok ? msg : "Couldn't save the imported data."); return ok; }
function askRestore(d, after) {
  openSheet({ name: 'confirm', title: 'Restore this backup?', text: `The backup has ${describe(d)}. This device has ${describe(db)}, which will be replaced.`, yes: 'Restore', onYes: () => { if (applyData(d, 'Backup restored')) after(); } });
}
async function exportFile() {
  const file = new File([exportData()], `workout-${today()}.json`, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
function importFile() {
  const inp = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json' });
  inp.onchange = async () => {
    try {
      const d = L.checkBackup(JSON.parse(await inp.files[0].text()));
      const run = () => { if (applyData(d, `Imported ${plural(d.sessions.length, 'workout')}`)) gh.backup(exportData); };
      if (db.sessions.length || db.weights.length || db.active) openSheet({ name: 'confirm', title: 'Replace your data?', text: `The file has ${describe(d)}. This device has ${describe(db)}, which will be replaced.`, yes: 'Replace', onYes: run });
      else { if (sheet) closeSheet(); run(); }
    } catch { toast("That file isn't a workout backup."); }
  };
  inp.click();
}

document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-act]');
  if (b) ACT[b.dataset.act](b.dataset.id);
  else if (pillOpen && !ev.target.closest('#pill')) { pillOpen = false; renderPill(); }
});
document.addEventListener('input', (ev) => {
  const el = ev.target, d = el.dataset;
  if (d.f) onSetInput(el);
  else if (d.d) sheet.draft[d.d] = el.value;
  else if ('date' in d) { if (el.value) sheet.draft.date = el.value; }
  else if ('filter' in d) { sheet.q = el.value; sheetRoot.querySelectorAll('[data-name]').forEach((r) => { r.style.display = match(r.dataset.name, sheet.q) ? '' : 'none'; });
    sheetRoot.querySelectorAll('[data-group]').forEach((g) => { g.style.display = [...g.querySelectorAll('[data-name]')].some((r) => r.style.display !== 'none') ? '' : 'none'; }); }
});
// Tapping a filled box selects it, so typing replaces the value.
document.addEventListener('focusin', (ev) => { if (ev.target.matches('.box, .inp.short')) requestAnimationFrame(() => ev.target.select()); });
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape') { if (sheet) ACT.close(); else menu(false); }
  if (ev.key === 'Enter' && 'weight' in ev.target.dataset) ACT['w-add']();
});
// The workout screen fills exactly the area above the keyboard and only the exercise list scrolls,
// so the header has nothing to chase while scrolling.
const vv = window.visualViewport;
if (vv) {
  const fit = () => {
    if (vv.scale !== 1) return;
    const root = document.documentElement.style, changed = root.getPropertyValue('--vvh') !== `${vv.height}px`;
    root.setProperty('--vvh', `${vv.height}px`); root.setProperty('--vvt', `${Math.max(0, vv.offsetTop)}px`);
    if (changed && logging && document.activeElement?.matches('.box')) document.activeElement.scrollIntoView({ block: 'nearest' });
  };
  vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); fit();
}
document.addEventListener('scroll', (e) => {
  const el = e.target;
  if (el === document) document.body.classList.toggle('scrolled', scrollY > 4);
  else if (el === view) $('#bar').classList.toggle('edge', view.scrollTop > 4);
  else if (el.matches('.sheet-body')) el.parentNode.classList.toggle('scrolled', el.scrollTop > 4);
}, { passive: true, capture: true });

// Reopened on a later day: bring dates and "Weigh-in due" up to date.
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !logging && !sheet) render(); });

/* ---------- start ---------- */
if (db.active) { logging = true; openEx = firstOpen(); }
render();
gh.onChange(() => { if (sheet?.name === 'settings') renderSheet(); if (!logging && tab === 'home') render(); });
gh.start(exportData, {
  localCount: () => db.sessions.length + db.weights.length,
  onRemote: (d) => {
    if (db.active) return; // never interrupt a workout; the home screen shows that a choice is waiting
    try { d = { ...L.checkBackup(d), exercises: withCardio(d.exercises) }; } catch { return toast("The backup on GitHub can't be read, so it was left alone."); }
    const same = JSON.stringify([d.exercises, d.sessions, d.weights || []]) === JSON.stringify([db.exercises, db.sessions, db.weights]);
    if (same) { gh.accept(); gh.backup(exportData); return; }
    if (!db.sessions.length && !db.weights.length) { if (applyData(d, 'Backup restored')) gh.accept(); return; }
    openSheet({ name: 'confirm', title: 'Backup found', text: `GitHub has ${describe(d)}. This device has ${describe(db)}. Which one do you want to keep?`, yes: 'Keep this device', no: 'Use GitHub backup',
      onYes: () => { gh.accept(); gh.backup(exportData); }, onNo: () => { if (applyData(d, 'Backup restored')) { gh.accept(); gh.backup(exportData); } } });
  },
});
if ('serviceWorker' in navigator && !['localhost', '127.0.0.1'].includes(location.hostname)) {
  const hadApp = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').then((reg) => {
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  }).catch(() => {});
  // A new version is ready: load it now, unless a workout or a sheet is open. Then it appears at the next launch.
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadApp && !logging && !sheet) location.reload(); });
}
