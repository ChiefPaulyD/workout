// Automatic backup: one file in a private GitHub repository. GitHub keeps every earlier version.
// The access key is typed in by the user, stays on this device and is never part of a backup.
import { BACKUP_REPO } from './config.js';

const API = `https://api.github.com/repos/${BACKUP_REPO}`;
const FILE = `${API}/contents/workout-backup.json`;
const KEY = 'workout.gh';

let st = {};
try { st = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* start clean */ }
let listener = () => {}, hooks = null;
const set = (patch) => { st = { ...st, ...patch }; try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { /* backup state only */ } listener(); };

export const onChange = (fn) => { listener = fn; };
export const status = () => ({
  repo: BACKUP_REPO, connected: !!st.key, pending: !!st.pending, needsKey: !!(st.key && st.needsKey),
  needsChoice: !!(st.key && !st.needsKey && st.conflict), lastBackup: st.lastBackup, expires: st.expires || null,
});
/** The user has chosen which copy to keep, so this device may write again. */
export const accept = () => set({ accepted: true, conflict: false, sha: null, trying: null });
export function disconnect() { st = {}; localStorage.removeItem(KEY); listener(); }

export class KeyProblem extends Error {}

async function call(url, opt = {}, key = st.key) {
  const r = await fetch(url, { ...opt, cache: 'no-store', headers: { Accept: 'application/vnd.github+json', ...opt.headers, Authorization: `Bearer ${key}` } });
  const until = /^\d{4}-\d\d-\d\d/.exec(r.headers.get('github-authentication-token-expiration') || '')?.[0];
  if (until && until !== st.expires && key === st.key) set({ expires: until });
  if (r.status === 401) throw new KeyProblem("GitHub doesn't accept this key. It may have expired or been copied incompletely.");
  if (r.status === 403 && r.headers.get('x-ratelimit-remaining') !== '0' && !r.headers.get('retry-after')) throw new KeyProblem('This key is not allowed to save files. Give it Contents: Read and write.');
  if (!r.ok && r.status !== 404) throw Object.assign(new Error(`GitHub answered ${r.status}`), { status: r.status });
  return r;
}

/** Checks a key and remembers it. Throws KeyProblem with a readable message. */
export async function connect(typed) {
  const key = typed.trim();
  if (!/^[A-Za-z0-9_]{20,}$/.test(key)) throw new KeyProblem("That doesn't look like a GitHub key. It starts with github_pat_");
  const r = await call(API, {}, key);
  if (r.status === 404) throw new KeyProblem(`This key can't open ${BACKUP_REPO}. Check which repository it was made for.`);
  if (!(await r.json()).private) throw new KeyProblem(`${BACKUP_REPO} is public, so anyone could read your workouts. Make it private first.`);
  set({ key, needsKey: false, expires: null });
}

/** The backup on GitHub, or null when there is none. */
export async function download() {
  const r = await call(FILE, { headers: { Accept: 'application/vnd.github.raw+json' } });
  return r.status === 404 ? null : r.json();
}

const bytes = (s) => new TextEncoder().encode(s);
function base64(b) {
  let s = '';
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
  return btoa(s);
}
/** The id Git gives a file with this content, so we recognise our own upload even if the reply got lost. */
async function gitSha(b) {
  const head = bytes(`blob ${b.length}\0`), all = new Uint8Array(head.length + b.length);
  all.set(head); all.set(b, head.length);
  return [...new Uint8Array(await crypto.subtle.digest('SHA-1', all))].map((x) => x.toString(16).padStart(2, '0')).join('');
}

async function upload(getData) {
  const now = await call(FILE);
  const remote = now.status === 404 ? null : (await now.json()).sha;
  if (remote && st.sha && remote !== st.sha && remote !== st.trying) {
    set({ accepted: false, conflict: true }); // another device wrote it: ask before replacing
    return false;
  }
  const body = bytes(getData()), sha = await gitSha(body);
  set({ trying: sha });
  const r = await call(FILE, { method: 'PUT', body: JSON.stringify({ message: 'Workout backup', content: base64(body), ...(remote ? { sha: remote } : {}) }) });
  if (r.status === 404) throw new KeyProblem('no access');
  set({ sha, trying: null });
  return true;
}

let running = null, again = false;
/** Uploads everything. Never throws: a failed backup stays pending and is retried later. */
export async function backup(getData) {
  if (!st.key) return;
  set({ pending: true });
  // Until the user has chosen between this device and an existing backup, overwrite nothing.
  if (!st.accepted) return;
  if (running) { again = true; return running; }
  running = (async () => {
    try {
      let done;
      do { again = false; done = await upload(getData); } while (again && done);
      if (done) set({ pending: false, needsKey: false, lastBackup: Date.now() });
    } catch (e) {
      if (e instanceof KeyProblem) set({ needsKey: true });
    } finally { running = null; }
  })();
  return running;
}

/** Looks for an existing backup if the user hasn't chosen yet, then sends anything waiting. */
export async function check() {
  if (!st.key || st.needsKey) return;
  const { getData, onRemote, localCount } = hooks;
  if (!st.accepted) {
    let remote;
    try { remote = await download(); } catch (e) {
      if (e instanceof KeyProblem) set({ needsKey: true });
      else if (e instanceof SyntaxError) onRemote(null);
      return;
    }
    if (remote && !(Array.isArray(remote.sessions) && !remote.sessions.length && !remote.weights?.length)) { set({ conflict: true }); onRemote(remote); return; }
    accept();
    if (localCount()) set({ pending: true });
  }
  if (st.pending) await backup(getData);
}

/** Call once at launch. */
export async function start(getData, callbacks) {
  hooks = { getData, ...callbacks };
  const retry = () => { if (st.accepted && st.pending && !st.needsKey) backup(getData); };
  addEventListener('online', retry);
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') retry(); });
  await check();
}
