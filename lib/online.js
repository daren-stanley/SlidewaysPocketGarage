// Slideways account (read-only) for the Pocket Garage: sign in with the game's email and password, keep the session in this browser,
// and call the game's `diorama` function. Public values only (the same URL and publishable key the game uses).
const SB = 'https://kqnysrgijhpfisfjuvbt.supabase.co', KEY = 'sb_publishable_TCmSGbeEQ5WMJJVwd8P8RQ_XQB-UaR-', LS = 'slidewaysPocketAuth';
const load = () => { try { return JSON.parse(localStorage.getItem(LS) || 'null'); } catch (e) { return null; } };
const save = (s) => { try { s ? localStorage.setItem(LS, JSON.stringify(s)) : localStorage.removeItem(LS); } catch (e) {} };
async function auth(grant, body) {
  const r = await fetch(SB + '/auth/v1/token?grant_type=' + grant, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error(r.status === 400 ? 'Email or password not recognised' : 'Could not sign in (' + r.status + ')');
  return j;
}
export function signedIn() { const s = load(); return s ? { email: s.email, name: s.name } : null; }
export function signOut() { save(null); }
export async function signIn(email, password) {
  const j = await auth('password', { email, password });
  const s = { at: j.access_token, rt: j.refresh_token, exp: Date.now() + (j.expires_in || 3600) * 1000, email };
  save(s);
  try { const me = await fn('profile', { action: 'me' }); if (me && me.profile) { s.name = me.profile.name; save(s); } } catch (e) {}
  return s;
}
// v0.6 in the game (?embed=1 inside an iframe): the game hands over its access token when asked. Only the short-lived access
// token, never the refresh token (Supabase rotates those, so sharing one would sign the game out); the game refreshes its own.
const EMBED = new URLSearchParams(location.search).get('embed') === '1' && window.parent !== window;
let EMB = null;   // { at, exp } from the game
function askGame() {
  return new Promise((res) => {
    const done = (v) => { removeEventListener('message', on); clearTimeout(t); res(v); };
    const on = (e) => { if (e.source === window.parent && e.data && e.data.type === 'theatre:token') done(e.data.at ? { at: e.data.at, exp: +e.data.exp || Date.now() + 300000 } : null); };
    const t = setTimeout(() => done(null), 10000);
    addEventListener('message', on); window.parent.postMessage({ type: 'theatre:token?' }, '*');
  });
}
async function token() {
  if (EMBED) { if (!EMB || Date.now() > EMB.exp - 60000) EMB = await askGame(); return EMB ? EMB.at : null; }
  const s = load(); if (!s) return null;
  if (Date.now() < s.exp - 60000) return s.at;
  try { const j = await auth('refresh_token', { refresh_token: s.rt }); Object.assign(s, { at: j.access_token, rt: j.refresh_token, exp: Date.now() + (j.expires_in || 3600) * 1000 }); save(s); return s.at; }
  catch (e) { save(null); return null; }
}
async function fn(name, body) {
  const t = await token(); if (!t) return { ok: false, error: 'signed_out' };
  const r = await fetch(SB + '/functions/v1/' + name, { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return r.json().catch(() => ({ ok: false, error: 'http_' + r.status }));
}
export const dioramaCall = (body) => fn('diorama', body);
// v0.95 the garage reads the player's set-up (profile 'me') and cars and parts (wallet 'get'); both are reads
export const readCall = (name, action) => fn(name, { action });
// read-only REST read as the signed-in player (the game's own boards are views readable by signed-in players)
export async function restGet(path) {
  const t = await token(); if (!t) return { ok: false, error: 'signed_out' };
  const r = await fetch(SB + '/rest/v1/' + path, { headers: { apikey: KEY, Authorization: 'Bearer ' + t } });
  return { ok: r.ok, status: r.status, j: await r.json().catch(() => null) };
}
