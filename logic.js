// Pure workout rules. No DOM, no storage, so they can be tested with `node --test`.

export const SETS = 3;

/** "32,5" / "32.5" -> 32.5; blank or invalid -> null */
export function parseNum(v) {
  const s = String(v ?? '').trim().replace(',', '.');
  if (!/^\d*\.?\d+$|^\d+\.$/.test(s)) return null;
  return Number(s);
}

export const round = (n) => Math.round(n * 100) / 100;
export const isLogged = (s) => s != null && s.kg != null && s.reps != null && s.reps > 0;

/** What each kind of cardio logs. Speed and resistance are different units, so they are separate fields and never compared. */
export const FIELDS = { treadmill: ['time', 'incline', 'speed'], bike: ['time', 'resistance'] };
export const isCardio = (ex) => ex.type === 'cardio';
export const fieldsOf = (ex) => FIELDS[ex.kind] || FIELDS.treadmill;
/** True for a finished lifting set or a cardio entry with a time. Strength numbers use isLogged, so cardio never affects them. */
export const isDone = (s) => isLogged(s) || (s != null && s.time > 0);
/** What was logged the last time this cardio exercise was done, or null. */
export const lastCardio = (sessions, exerciseId) => cardioHistory(sessions, exerciseId).at(-1)?.sets[0] ?? null;
/** Every time a cardio exercise was done, oldest first. `top` is the minutes. */
export function cardioHistory(sessions, exerciseId) {
  return newestFirst(sessions).reverse().flatMap((s) => s.entries
    .filter((e) => e.exerciseId === exerciseId && e.sets.some((x) => x.time > 0))
    .map((e) => ({ date: s.date, sessionId: s.id, sets: e.sets, top: e.sets.reduce((n, x) => n + (x.time || 0), 0) })));
}

export const emptySets = () => Array.from({ length: SETS }, () => ({ kg: null, reps: null }));

/** Newest first. Same-day sessions keep the later-added one on top. */
export function newestFirst(sessions) {
  return sessions
    .map((s, i) => [s, i])
    .sort((a, b) => b[0].date.localeCompare(a[0].date) || (b[0].startedAt || 0) - (a[0].startedAt || 0) || b[1] - a[1])
    .map(([s]) => s);
}

/** Last logged result for each set position. A set skipped last time falls back to the time before. */
export function lastSets(sessions, exerciseId) {
  const out = Array(SETS).fill(null);
  for (const s of newestFirst(sessions)) {
    for (const e of s.entries) {
      if (e.exerciseId !== exerciseId) continue;
      e.sets.forEach((set, i) => {
        if (i < SETS && !out[i] && isLogged(set)) out[i] = { kg: set.kg, reps: set.reps, date: s.date };
      });
    }
    if (out.every(Boolean)) break;
  }
  return out;
}

/** The next weight above `kg`, or null when this exercise doesn't know one. */
export function nextWeight(ex, kg) {
  if (ex.mode === 'step') return ex.step > 0 ? round(kg + ex.step) : null;
  // 2% tolerance: 22.5 and 22.6 are the same plate, typed differently.
  const up = (ex.weights || []).filter((w) => w > kg * 1.02).sort((a, b) => a - b);
  return up.length ? up[0] : null;
}

/** What to put in a set's weight box. kg is null when the user has to choose. */
export function suggest(ex, last) {
  if (!last) return { kg: null, increase: false, from: null };
  if (last.reps < ex.max) return { kg: last.kg, increase: false, from: last.kg };
  return { kg: nextWeight(ex, last.kg), increase: true, from: last.kg };
}

/** Remember a newly used weight on an uneven machine. */
export function learnWeight(ex, kg) {
  if (ex.mode !== 'list' || !(kg > 0)) return;
  ex.weights ||= [];
  if (ex.weights.every((w) => Math.abs(w - kg) > Math.max(w, kg) * 0.02)) {
    ex.weights.push(kg);
    ex.weights.sort((a, b) => a - b);
  }
}

/** Exercises ordered by how much they were used recently (usage halves every 45 days). */
export function smartList(exercises, sessions, type, today) {
  const score = new Map();
  const lastDate = new Map();
  for (const s of sessions) {
    const age = Math.max(0, daysBetween(s.date, today));
    for (const e of s.entries) {
      score.set(e.exerciseId, (score.get(e.exerciseId) || 0) + 0.5 ** (age / 45));
      if ((lastDate.get(e.exerciseId) || '') < s.date) lastDate.set(e.exerciseId, s.date);
    }
  }
  return exercises
    .filter((x) => x.type === type && !x.hidden)
    .map((ex) => ({ ex, score: score.get(ex.id) || 0, last: lastDate.get(ex.id) || null }))
    .sort((a, b) => b.score - a.score || a.ex.name.localeCompare(b.ex.name));
}

export const daysBetween = (a, b) =>
  Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);

/** Epley estimate, the same formula the spreadsheet used. */
export const e1rm = (kg, reps) => kg * (1 + reps / 30);

/** Per-session results for one exercise, oldest first. */
export function exerciseHistory(sessions, exerciseId) {
  const out = [];
  for (const s of newestFirst(sessions).reverse()) {
    for (const e of s.entries) {
      if (e.exerciseId !== exerciseId || !e.sets.some(isLogged)) continue;
      const done = e.sets.filter(isLogged);
      out.push({
        date: s.date, sessionId: s.id, sets: e.sets,
        top: Math.max(...done.map((x) => x.kg)),
        best: Math.max(...done.map((x) => e1rm(x.kg, x.reps))),
      });
    }
  }
  return out;
}

export function elapsed(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const LONG_GAP = 15 * 60e3;
/** When a workout ended. Cardio may be typed in before it is done, so its minutes (cardioMs) extend the gap.
 *  After a long gap (Finish forgotten), it ended at the last logged set. */
export const endTime = (active, now) => (active.lastSetAt && now - active.lastSetAt > LONG_GAP + (active.cardioMs || 0) ? active.lastSetAt : now);

/** "48 min", "1 h 05 min", or '' when the times aren't known (workouts from the spreadsheet). */
export function duration(from, to) {
  if (!from || !to || to < from) return '';
  const m = Math.max(1, Math.round((to - from) / 60e3));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`;
}

/** Throws with a readable message when a file isn't one of our backups. */
export function checkBackup(d) {
  const ok = d && d.app === 'workout' && Array.isArray(d.exercises) && Array.isArray(d.sessions)
    && d.exercises.every((x) => typeof x.id === 'string' && typeof x.name === 'string' && (isCardio(x) || (x.min > 0 && x.max >= x.min)))
    && d.sessions.every((s) => /^\d{4}-\d\d-\d\d$/.test(s.date) && Array.isArray(s.entries)
      && s.entries.every((e) => Array.isArray(e.sets) && d.exercises.some((x) => x.id === e.exerciseId)));
  const weights = d?.weights === undefined || (Array.isArray(d.weights) && d.weights.every((w) => /^\d{4}-\d\d-\d\d$/.test(w?.date) && w.kg > 0));
  if (!ok || !weights) throw new Error('This file is not a workout backup.');
  return d;
}

/* ---------- body weight: [{ date, kg }], oldest first, one per day ---------- */
export const WEIGH_EVERY = 7;
export const setWeight = (list, date, kg) => [...list.filter((w) => w.date !== date), { date, kg: Math.round(kg * 10) / 10 }].sort((a, b) => a.date.localeCompare(b.date));
/** True a week after the last weigh-in. Before the first one nothing is due. */
export const weighDue = (list, today) => list.length > 0 && daysBetween(list.at(-1).date, today) >= WEIGH_EVERY;
/** The latest weight against the weigh-in closest to 4 weeks before it, or null when there is nothing to compare. */
export function weightChange(list) {
  if (list.length < 2) return null;
  const last = list.at(-1), off = (w) => Math.abs(daysBetween(w.date, last.date) - 28);
  const from = list.slice(0, -1).reduce((a, w) => (off(w) <= off(a) ? w : a));
  return { kg: Math.round((last.kg - from.kg) * 10) / 10, since: from.date };
}

/* ---------- home dashboard ---------- */
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const past = (sessions, today) => sessions.filter((s) => s.date <= today);

export function counts(sessions, today) {
  const n = (len) => past(sessions, today).filter((s) => s.date.slice(0, len) === today.slice(0, len)).length;
  return { month: n(7), year: n(4) };
}

/** Workouts per month, oldest first, ending this month and starting no earlier than the first workout. */
export function perMonth(sessions, today, max = 8) {
  const done = past(sessions, today).map((s) => s.date.slice(0, 7)), out = [];
  let [y, m] = today.split('-').map(Number);
  const first = done.reduce((a, b) => (a < b ? a : b), today.slice(0, 7));
  for (let i = 0; i < max; i++) {
    const key = `${y}-${String(m).padStart(2, '0')}`;
    if (key < first) break;
    out.unshift({ month: key, n: done.filter((d) => d === key).length });
    if (--m === 0) { m = 12; y -= 1; }
  }
  return out;
}

/** One score per exercise per workout: the average estimated max of its sets.
 *  A jump of more than half between two workouts means different equipment (or a typo), so it starts a new key. */
function scores(sessions, exercises, type, today) {
  const out = [];
  for (const ex of exercises) {
    if (ex.type !== type) continue;
    let part = 0, prev = null;
    for (const h of exerciseHistory(past(sessions, today), ex.id)) {
      const v = mean(h.sets.filter(isLogged).map((s) => e1rm(s.kg, s.reps)));
      if (!(v > 0)) continue;
      if (prev && Math.max(v / prev, prev / v) > 1.5) part += 1;
      prev = v;
      out.push({ key: `${ex.id}#${part}`, date: h.date, v });
    }
  }
  return out;
}

/** Average change in % between the last 4 weeks and the 4 before. Each exercise is only compared with itself. */
export function strengthChange(sessions, exercises, type, today) {
  const by = new Map();
  for (const s of scores(sessions, exercises, type, today)) {
    const age = daysBetween(s.date, today);
    if (age >= 56) continue;
    if (!by.has(s.key)) by.set(s.key, [[], []]);
    by.get(s.key)[age < 28 ? 0 : 1].push(s.v);
  }
  const ch = [...by.values()].filter(([a, b]) => a.length && b.length).map(([a, b]) => (mean(a) / mean(b) - 1) * 100);
  return ch.length ? mean(ch) : null;
}

/** Strength per month in % against the first month shown. Fits one level per exercise and one per month,
 *  so changing which exercises you do doesn't move the line. */
export function strengthTrend(sessions, exercises, type, today, max = 12) {
  let rows = scores(sessions, exercises, type, today).map((s) => ({ k: s.key, m: s.date.slice(0, 7), y: Math.log(s.v) }));
  if (!rows.length) return [];
  const [ty, tm] = today.split('-').map(Number), idx = (m) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5));
  rows = rows.filter((r) => idx(r.m) > ty * 12 + tm - max);
  if (!rows.length) return [];
  // Keep only months that share exercises, directly or in a chain, with the latest one.
  const months = new Set([rows.reduce((a, r) => (r.m > a ? r.m : a), '')]), keys = new Set();
  for (let size = -1; size !== months.size + keys.size;) {
    size = months.size + keys.size;
    for (const r of rows) if (months.has(r.m) || keys.has(r.k)) { months.add(r.m); keys.add(r.k); }
  }
  rows = rows.filter((r) => months.has(r.m));
  const level = { k: {}, m: {} };
  const fit = (a, b) => {
    const g = {};
    for (const r of rows) (g[r[a]] ||= []).push(r.y - (level[b][r[b]] || 0));
    for (const i in g) level[a][i] = mean(g[i]);
  };
  for (let i = 0; i < 400; i++) { fit('k', 'm'); fit('m', 'k'); }
  const list = [...months].sort();
  return list.map((m) => ({ month: m, pct: (Math.exp(level.m[m] - level.m[list[0]]) - 1) * 100 }));
}

/** Exercises done in the last 6 weeks with at least one set that goes heavier next time. */
export function movingUp(sessions, exercises, today) {
  const out = [];
  for (const ex of exercises) {
    if (ex.hidden) continue;
    const last = lastSets(past(sessions, today), ex.id);
    const date = last.reduce((a, l) => (l && l.date > a ? l.date : a), '');
    if (!date || daysBetween(date, today) > 42) continue;
    const sets = last.flatMap((l, i) => { const s = suggest(ex, l); return s.increase ? [{ set: i + 1, from: s.from, to: s.kg }] : []; });
    if (sets.length) out.push({ ex, date, sets });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date) || b.sets.length - a.sets.length);
}

/** Exercises whose last 3 workouts didn't beat the best before them, and that aren't about to go heavier. */
export function stuck(sessions, exercises, today) {
  const rising = new Set(movingUp(sessions, exercises, today).map((x) => x.ex.id)), out = [];
  for (const ex of exercises) {
    if (ex.hidden || rising.has(ex.id)) continue;
    const h = exerciseHistory(past(sessions, today), ex.id);
    if (h.length < 4 || daysBetween(h.at(-1).date, today) > 60) continue;
    const before = h.slice(0, -3).reduce((a, x) => (x.best > a.best ? x : a));
    if (h.slice(-3).every((x) => x.best <= before.best + 1e-9)) out.push({ ex, since: before.date });
  }
  return out.sort((a, b) => a.since.localeCompare(b.since));
}
