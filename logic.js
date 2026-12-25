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

/** Throws with a readable message when a file isn't one of our backups. */
export function checkBackup(d) {
  const ok = d && d.app === 'workout' && Array.isArray(d.exercises) && Array.isArray(d.sessions)
    && d.exercises.every((x) => typeof x.id === 'string' && typeof x.name === 'string' && x.min > 0 && x.max >= x.min)
    && d.sessions.every((s) => /^\d{4}-\d\d-\d\d$/.test(s.date) && Array.isArray(s.entries)
      && s.entries.every((e) => Array.isArray(e.sets) && d.exercises.some((x) => x.id === e.exerciseId)));
  if (!ok) throw new Error('This file is not a workout backup.');
  return d;
}
