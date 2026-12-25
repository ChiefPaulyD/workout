// OneDrive backup: sign-in (OAuth code flow with PKCE, no secret) and one file in this app's own folder.
// The permission asked for, Files.ReadWrite.AppFolder, gives no access to the rest of the OneDrive.
import { MS_CLIENT_ID } from './config.js';

const AUTH = 'https://login.microsoftonline.com/consumers/oauth2/v2.0';
const SCOPE = 'Files.ReadWrite.AppFolder offline_access';
const FILE = 'https://graph.microsoft.com/v1.0/me/drive/special/approot:/workout-backup.json:';
const KEY = 'workout.od';
const redirectUri = () => location.origin + location.pathname.replace(/index\.html$/, '');

let st = {};
try { st = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* start clean */ }
let listener = () => {};
const set = (patch) => { st = { ...st, ...patch }; try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { /* backup state only */ } listener(); };

export const onChange = (fn) => { listener = fn; };
export const status = () => ({ configured: !!MS_CLIENT_ID, connected: !!st.connected, pending: !!st.pending, needsSignIn: !!(st.connected && st.needsSignIn), lastBackup: st.lastBackup });
export const accept = () => set({ accepted: true });
export function disconnect() { st = {}; localStorage.removeItem(KEY); listener(); }

const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const random = () => b64(crypto.getRandomValues(new Uint8Array(32)));

export async function signIn({ silent = false } = {}) {
  if (!MS_CLIENT_ID) return;
  const verifier = random(), state = random();
  const challenge = b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  set({ flow: { verifier, state, silent } });
  location.assign(`${AUTH}/authorize?${new URLSearchParams({
    client_id: MS_CLIENT_ID, response_type: 'code', response_mode: 'query', redirect_uri: redirectUri(),
    scope: SCOPE, state, code_challenge: challenge, code_challenge_method: 'S256', ...(silent ? { prompt: 'none' } : {}),
  })}`);
}

class SignInNeeded extends Error { signIn = true; }

async function tokenRequest(params) {
  const r = await fetch(`${AUTH}/token`, { method: 'POST', body: new URLSearchParams({ client_id: MS_CLIENT_ID, scope: SCOPE, ...params }) });
  const j = await r.json().catch(() => ({}));
  if (r.status >= 500 || r.status === 429) throw new Error('Microsoft sign-in is unavailable');
  if (!r.ok) throw new SignInNeeded(j.error || 'sign-in');
  set({ connected: true, needsSignIn: false, access: j.access_token, refresh: j.refresh_token || st.refresh, expires: Date.now() + (j.expires_in - 120) * 1000 });
  return j.access_token;
}
async function token() {
  if (st.access && Date.now() < st.expires) return st.access;
  if (!st.refresh) throw new SignInNeeded('no token');
  return tokenRequest({ grant_type: 'refresh_token', refresh_token: st.refresh });
}
async function graph(url, opt = {}) {
  const r = await fetch(url, { ...opt, headers: { ...opt.headers, Authorization: `Bearer ${await token()}` } });
  if (r.status === 401) { set({ access: null, refresh: null }); throw new SignInNeeded('401'); }
  if (!r.ok && r.status !== 404) throw new Error(`OneDrive answered ${r.status}`);
  return r;
}

/** The backup in OneDrive, or null when there is none. */
export async function download() {
  const r = await graph(FILE.slice(0, -1));
  if (r.status === 404) return null;
  // Browsers can't follow Graph's /content redirect with a sign-in header, so use the direct link.
  const f = await fetch((await r.json())['@microsoft.graph.downloadUrl']);
  if (!f.ok) throw new Error('Download failed');
  return f.json();
}

let running = null, again = false;
/** Uploads everything. Never throws: a failed backup stays pending and is retried later. */
export async function backup(getData, { mayRedirect = false } = {}) {
  if (!MS_CLIENT_ID || !st.connected) return;
  set({ pending: true });
  // Until the user has chosen between this device and an existing backup, overwrite nothing.
  if (!st.accepted) return;
  if (running) { again = true; return running; }
  running = (async () => {
    try {
      do {
        again = false;
        const r = await graph(`${FILE}/content`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: getData() });
        if (r.status === 404) throw new Error('App folder not found');
      } while (again);
      set({ pending: false, needsSignIn: false, lastBackup: Date.now() });
    } catch (e) {
      if (e.signIn) {
        // Microsoft ends browser sign-ins after 24 hours. A quick trip to its page usually renews it with no typing.
        if (mayRedirect && navigator.onLine) await signIn({ silent: true });
        else set({ needsSignIn: true });
      }
    } finally { running = null; }
  })();
  return running;
}

/** Call once at launch: completes a sign-in, checks for an existing backup, retries a waiting one. */
export async function start(getData, { onRemote, onError, localCount }) {
  const q = new URLSearchParams(location.search), flow = st.flow;
  if (q.has('state')) {
    history.replaceState(null, '', redirectUri());
    set({ flow: null });
    if (flow && q.get('state') === flow.state) {
      if (q.has('code')) {
        try { await tokenRequest({ grant_type: 'authorization_code', code: q.get('code'), redirect_uri: redirectUri(), code_verifier: flow.verifier }); }
        catch { set({ needsSignIn: true }); onError("OneDrive sign-in didn't finish. Try again from Settings."); return; }
      } else if (flow.silent) set({ needsSignIn: true });
      else onError('OneDrive was not connected.');
    }
  }
  const catchUp = async () => {
    if (!st.connected || st.needsSignIn) return;
    if (!st.accepted) {
      try {
        const remote = await download();
        if (remote?.sessions?.length) return onRemote(remote);
        accept();
        if (localCount()) set({ pending: true });
      } catch (e) { if (e.signIn) set({ needsSignIn: true }); return; }
    }
    if (st.pending) await backup(getData);
  };
  addEventListener('online', catchUp);
  await catchUp();
}
