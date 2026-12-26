import { DEFAULT_EXERCISES, withCardio } from './exercises.js';
import { checkBackup } from './logic.js';

const KEY = 'workout.v1';
const fresh = () => ({ app: 'workout', version: 1, exercises: withCardio(structuredClone(DEFAULT_EXERCISES)), sessions: [], weights: [], active: null });

function load() {
  const raw = localStorage.getItem(KEY);
  if (!raw) return fresh();
  try {
    const d = checkBackup(JSON.parse(raw));
    return { active: null, weights: [], ...d, exercises: withCardio(d.exercises) };
  } catch (e) {
    // Never silently overwrite data we could not read.
    localStorage.setItem(`${KEY}.unreadable.${Date.now()}`, raw);
    return fresh();
  }
}

export const db = load();

/** Returns false when the phone refused to store the data. */
export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
    return true;
  } catch {
    return false;
  }
}

export function exportData() {
  return JSON.stringify({ app: 'workout', version: 1, savedAt: new Date().toISOString(), exercises: db.exercises, sessions: db.sessions, weights: db.weights });
}

export function replaceData(data) {
  checkBackup(data);
  db.exercises = withCardio(data.exercises);
  db.sessions = data.sessions;
  if (data.weights) db.weights = data.weights; // a file from before weights existed leaves them alone
  db.active = null;
  return save();
}

navigator.storage?.persist?.().catch(() => {});
