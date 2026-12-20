// Sincronitza fitxatges de Holded (API v2, Bearer) -> data.enc.json (xifrat).
// Variables: HOLDED_API_KEY, DATA_PASSPHRASE, EMPLOYEE_NAME [, EMPLOYEE_ID, FULL=1]
import { readFileSync, writeFileSync } from 'fs';
import { encryptJSON, decryptJSON } from '../crypto.mjs';
const { HOLDED_API_KEY: RAW, DATA_PASSPHRASE: PASS, EMPLOYEE_NAME: NAME } = process.env;
const KEY = (RAW || '').trim();
if (!KEY || !PASS) { console.error('Falten HOLDED_API_KEY o DATA_PASSPHRASE'); process.exit(1); }
const BASE = 'https://api.holded.com/api/v2';
const norm = s => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
async function api(path, params = {}) {
  const u = new URL(BASE + path); for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  const r = await fetch(u, { headers: { Authorization: `Bearer ${KEY}`, accept: 'application/json' } });
  const txt = await r.text(); let body = null; try { body = JSON.parse(txt); } catch {}
  return { status: r.status, body: r.ok ? body : null, err: r.ok ? '' : txt.slice(0, 200) };
}
async function all(path, params) {
  const rows = []; let cursor;
  do {
    const r = await api(path, cursor ? { ...params, cursor } : params);
    if (r.status !== 200) return { status: r.status, err: r.err, rows };
    rows.push(...(r.body.items ?? [])); cursor = r.body.has_more ? r.body.cursor : null;
  } while (cursor);
  return { status: 200, rows };
}

const since = process.env.FULL ? '2026-01-01' : new Date(Date.now() - 45 * 864e5).toISOString().slice(0, 10);
const until = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
let employeeId = process.env.EMPLOYEE_ID, entries;

if (!employeeId) {
  const e = await all('/employees', { search: NAME, limit: 200 });
  if (e.status === 200) {
    const f = e.rows.filter(x => norm(x.full_name || `${x.name} ${x.last_name}`) === norm(NAME));
    console.log(`Empleats que coincideixen amb "${NAME}": ${f.length} (de ${e.rows.length} retornats)`);
    if (f.length === 1) employeeId = f[0].id;
  } else console.log('GET /employees ->', e.status, e.err);
}
if (employeeId) {
  const t = await all(`/employees/${employeeId}/times`, { startDate: since, endDate: until, limit: 200 });
  if (t.status !== 200) { console.error('GET times ->', t.status, t.err); process.exit(1); }
  entries = t.rows;
} else {
  console.log('Sense id d\'empleat: llegeixo tots els fitxatges visibles i filtro pel nom.');
  const t = await all('/employee-times', { limit: 200 });
  if (t.status !== 200) { console.error('GET /employee-times ->', t.status, t.err); process.exit(1); }
  const mine = t.rows.filter(x => norm(x.employee_name) === norm(NAME));
  console.log(`Fitxatges totals visibles: ${t.rows.length}; teus: ${mine.length}`);
  entries = mine;
}

const mad = iso => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(iso)).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, h: +p.hour + +p.minute / 60 };
};
const EXCEL_UNTIL = '2027-01-01'; // abans d'aquesta data mana l'Excel; Holded només des d'aquí
const data = await decryptJSON(JSON.parse(readFileSync('data.enc.json', 'utf8')), PASS);
const before = JSON.stringify(data);
const byDay = {};
for (const e of entries) {
  if (!e.start_at || !e.end_at) continue; // fitxatge obert
  const a = mad(e.start_at), b = mad(e.end_at);
  if (a.date < since) continue;
  (byDay[a.date] ||= []).push([a.h, b.date === a.date ? b.h : 24]);
}
const r4 = v => Math.round(v * 60) / 60; let n = 0;
for (const [date, ss] of Object.entries(byDay)) {
  ss.sort((x, y) => x[0] - y[0]);
  const inn = ss[0][0], out = Math.max(...ss.map(x => x[1])), worked = ss.reduce((t, x) => t + x[1] - x[0], 0);
  if (date < EXCEL_UNTIL) continue;
  data.days[date] = { in: r4(inn), out: r4(out), lunch: r4(Math.max(0, out - inn - worked)), src: 'holded' }; n++;
}
// Canvis a Holded: un fitxatge esborrat o corregit no es queda a la web (només dins la finestra sincronitzada i des del 2027)
for (const k of Object.keys(data.days)) if (k >= EXCEL_UNTIL && k >= since && data.days[k].src === 'holded' && !byDay[k]) { delete data.days[k]; n++; }
// Absències (API v2 time-offs). Cal l'abast team:time-off.read al testimoni.
if (employeeId) {
  const ta = await all(`/employees/${employeeId}/time-offs`, { start_date_from: EXCEL_UNTIL, start_date_to: '2028-12-31', limit: 200 });
  if (ta.status !== 200) console.log('ABSÈNCIES no disponibles ->', ta.status, ta.err, '(cal el permís team:time-off.read)');
  else {
    const abs = {}, cnt = {}; const pd = s => { const [y, m, d] = s.split('-'); return Date.UTC(+y, +m - 1, +d); };
    for (const it of ta.rows) {
      if (it.status === 'rejected' || it.status === 'cancelled') continue;
      const a = it.start_date, b = it.end_date || it.start_date, nd = parseFloat(it.days);
      let wd = 0; const list = [];
      for (let t = pd(a); t <= pd(b); t += 864e5) { const dt = new Date(t), g = dt.getUTCDay(); if (g === 0 || g === 6) continue; list.push(dt.toISOString().slice(0, 10)); wd++; }
      const single = list.length === 1 && nd > 0 && nd < 1;
      for (const k of list) abs[k] = { n: it.time_off_type_name || 'Absència', s: it.status, f: single ? nd : 1 };
      cnt[it.time_off_type_name] = (cnt[it.time_off_type_name] || 0) + list.length;
      if (!single && Math.abs(wd - nd) > 0.01) console.log(`Av\u00eds: ${it.time_off_type_name} ${a}..${b}: ${wd} dies laborables vs ${nd} dies a Holded (festius pel mig?)`);
    }
    const hist = {}; for (const it of ta.rows) { if (it.status === 'rejected' || it.status === 'cancelled') continue; const key = `${it.time_off_type_name}|${it.status}|${it.days}d`; hist[key] = (hist[key] || 0) + 1; }
    console.log('Peticions (tipus|estat|dies: quantitat):', JSON.stringify(hist));
    const wa = await all('/employees/time-offs', { start_date_from: '2026-01-01', start_date_to: '2027-12-31', limit: 200 });
    if (wa.status === 200) { const wh = {}; for (const it of wa.rows) if (!it.employee_id) { const key = `${it.time_off_type_name}|${it.days}d`; wh[key] = (wh[key] || 0) + 1; } console.log('Peticions de centre (sense empleat):', JSON.stringify(wh), 'total llegides', wa.rows.length); } else console.log('time-offs globals ->', wa.status, wa.err);
    data.abs = abs; data.absYears = [2027, 2028];
    console.log('Absències sincronitzades:', JSON.stringify(cnt));
  }
}
data.abs = Object.fromEntries(Object.entries(data.abs || {}).sort());
if (JSON.stringify(data) === before) { console.log('Sense canvis a Holded: no es publica res.'); process.exit(0); }
data.updated = new Date().toISOString();
writeFileSync('data.enc.json', JSON.stringify(await encryptJSON(data, PASS)));
console.log(`Sincronitzats ${n} dies des de ${since}.`);
