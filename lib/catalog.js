// v0.7 the replay catalogue, shared by the Replays page and the in-VR picker: what can be watched, and the replay.html query
// that opens each one. Every list is [{ title, sub, tag?, tagC?, q?, off? }] (q = the query object for replay.html; off = shown greyed out).
import { signedIn, dioramaCall, restGet } from './online.js';

export const CARN = { '51l80': 'Sil-8T', truena: 'Hachi-Raku', x7: 'X7', x5: 'X5', ar32: 'AR32-GTR', bunny: 'Breezy Bunny', escort: 'Fjord Chaperon', evo6: 'Prancer', m140: 'EM140', c6: 'Curvette' };
export const fmtLap = (ms) => { const s = ms / 1000, m = Math.floor(s / 60); return m + ':' + (s - m * 60).toFixed(2).padStart(5, '0'); };
let TRACKS = null;
export async function tracks() { return TRACKS || (TRACKS = await (await fetch('tracks/index.json')).json()); }
export const trackOf = (key) => (TRACKS || []).find((t) => t.key === String(key).replace(/_night$/, ''));
const nameOf = (key) => { const t = trackOf(key); return (t ? t.title : key) + (/_night$/.test(key) ? ' ☾' : ''); };

// the game's all-time boards with a record (#1 of every board on the newest physics version)
export async function records() {
  if (!signedIn()) return null;
  const v = await restGet('leaderboard?select=physics_version&order=physics_version.desc&limit=1');
  if (!v.ok || !v.j || !v.j.length) return null;
  const r = await restGet('leaderboard?physics_version=eq.' + v.j[0].physics_version + '&rank=eq.1&select=record_key,measure,value,name,car,entries&limit=1000');
  if (!r.ok || !Array.isArray(r.j)) return null;
  const REC = {}; for (const x of r.j) REC[x.record_key + '|' + x.measure] = x; return REC;
}
export async function timeTrialList() {
  await tracks(); const REC = await records(); if (!REC) return { ok: false, error: 'signed_out', items: [] };
  const items = [];
  for (const t of TRACKS) for (const [m, n] of [['lap', false], ['drift', false], ['lap', true], ['drift', true]]) {
    if (n && !t.night) continue;
    const k = t.key + (n ? '_night' : ''), r = REC[k + '|' + m]; if (!r) continue;
    items.push({ title: t.title + (n ? ' ☾' : '') + ' · ' + (m === 'lap' ? 'Lap' : 'Drift'), sub: 'Record: ' + r.name + ' · ' + (m === 'lap' ? fmtLap(r.value) : Number(r.value).toLocaleString('en-GB')) + ' · top 3 + you',
      q: { track: t.track, key: k, measure: m, scope: 'board' } });
  }
  return { ok: true, items };
}
export async function dailyList() {
  await tracks(); const r = await dioramaCall({ action: 'dailies' });
  if (!r.ok) return { ok: false, error: r.error, items: [] };
  return { ok: true, items: r.dailies.map((d) => { const t = trackOf(d.key), today = d.day === r.today, lock = today && !d.entered;
    return { title: d.day + ' · ' + nameOf(d.key), sub: (d.measure === 'drift' ? 'Drift' : 'Lap') + ' · ' + (CARN[d.car] || d.car) + (lock ? ' · drive it first' : today ? ' · today' : ''),
      off: !t || lock, q: t && !lock ? { track: t.track, key: d.key, measure: d.measure, scope: 'daily', day: d.day } : null }; }) };
}
// v0.7 Pursuit: my posted bounties (my run plus every police car that caught it) and my catches (the target plus my police car)
export async function pursuitLists() {
  await tracks(); const r = await dioramaCall({ action: 'pursuits' });
  if (!r.ok) return { ok: false, error: r.error, mine: [], caught: [] };
  const hrs = (iso) => Math.max(0, Math.round((Date.parse(iso) - Date.now()) / 3600e3));
  const mine = r.mine.map((b) => { const t = trackOf(b.key), open = b.state === 'open';
    const res = b.catches + ' catch' + (b.catches === 1 ? '' : 'es') + (b.escapes ? ', ' + b.escapes + ' escape' + (b.escapes === 1 ? '' : 's') : '');
    return { kind: 'mine', title: nameOf(b.key) + ' · ' + (CARN[b.car] || b.car), sub: b.laps + ' lap' + (b.laps > 1 ? 's' : '') + ' · ' + fmtLap(b.timeMs) + (b.stake ? ' · stake ' + b.stake.toLocaleString('en-GB') + ' DC' : '') + ' · ' + (b.chasers ? res : 'no chasers yet'),
      tag: b.old ? 'OLD PHYSICS' : open ? 'OPEN ' + hrs(b.closesAt) + 'h' : b.catches && !b.escapes ? 'CAUGHT' : 'ESCAPED', tagC: b.old ? '#6b6f7c' : open ? '#3a4a78' : b.catches && !b.escapes ? '#d41f2a' : '#2f7a3a',
      off: !t || b.old, q: t && !b.old ? { track: t.track, key: b.key, scope: 'pursuit', bounty: b.bounty } : null }; });
  const caught = r.caught.map((c) => { const t = trackOf(c.key);
    return { kind: 'caught', title: c.target + ' · ' + nameOf(c.key) + ' · ' + (CARN[c.car] || c.car), sub: 'head start ' + c.gap.toFixed(1) + ' s · caught after ' + fmtLap(c.catchMs) + (c.prize ? ' · +' + c.prize.toLocaleString('en-GB') + ' DC' : ''),
      tag: c.old ? 'OLD PHYSICS' : 'BUSTED', tagC: c.old ? '#6b6f7c' : '#d41f2a', off: !t || c.old, q: t && !c.old ? { track: t.track, key: c.key, scope: 'pursuit', bounty: c.bounty, chase: c.chase } : null }; });
  return { ok: true, mine, caught };
}
export const replayLink = (q) => 'replay.html?' + new URLSearchParams(q).toString();
