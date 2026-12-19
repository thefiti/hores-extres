// Sincronitza fitxatges de Holded -> data.enc.json (xifrat). Variables: HOLDED_API_KEY, DATA_PASSPHRASE, EMPLOYEE_NAME [, EMPLOYEE_ID, FULL=1]
import { readFileSync, writeFileSync } from 'fs';
import { encryptJSON, decryptJSON } from '../crypto.mjs';
const { HOLDED_API_KEY: RAW, DATA_PASSPHRASE: PASS, EMPLOYEE_NAME: NAME } = process.env;
const KEY = (RAW || '').trim();
if (!KEY || !PASS) { console.error('Falten HOLDED_API_KEY o DATA_PASSPHRASE'); process.exit(1); }
const BASE = 'https://api.holded.com/api/team/v1';
const norm = s => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
async function api(path, params = {}) {
  const u = new URL(BASE + path); for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  const r = await fetch(u, { headers: { key: KEY, accept: 'application/json' } });
  const txt = await r.text(); let body = null; try { body = JSON.parse(txt); } catch {}
  return { status: r.status, body: r.ok ? body : null, err: r.ok ? '' : txt.slice(0, 200) };
}
const list = b => Array.isArray(b) ? b : (b?.items ?? b?.data ?? b?.employees ?? b?.times ?? []);

if (process.env.DIAG) { const d = await fetch('https://api.holded.com/api/invoicing/v1/contacts?page=1', { headers: { key: KEY } }); console.log('diag: longitud clau', KEY.length, 'invoicing ->', d.status, 'hex:', /^[0-9a-f]+$/i.test(KEY), 'alfanum:', /^[A-Za-z0-9]+$/.test(KEY), 'espais/simbols:', /[^A-Za-z0-9]/.test(KEY), 'punts:', (KEY.match(/\./g)||[]).length); }
let employeeId = process.env.EMPLOYEE_ID;
if (!employeeId) {
  let cursor, found = [], n = 0;
  do {
    const r = await api('/employees', cursor ? { cursor } : {});
    if (r.status !== 200) { console.error('GET /employees ->', r.status, r.err, '(clau API no vàlida o sense permís team:employees.read)'); process.exit(1); }
    const items = list(r.body); n += items.length;
    found.push(...items.filter(e => norm(e.full_name || `${e.name} ${e.last_name}`) === norm(NAME)));
    cursor = r.body?.has_more ? r.body.cursor : null;
  } while (cursor);
  if (found.length !== 1) { console.error(`Empleats que coincideixen amb EMPLOYEE_NAME: ${found.length} (de ${n}). Defineix EMPLOYEE_ID.`); process.exit(1); }
  employeeId = found[0].id;
}

const box = JSON.parse(readFileSync('data.enc.json', 'utf8'));
const data = await decryptJSON(box, PASS);
const since = process.env.FULL ? '2026-01-01' : new Date(Date.now() - 45 * 864e5).toISOString().slice(0, 10);
const until = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
const ts = d => Math.floor(new Date(d + 'T00:00:00Z').getTime() / 1000);

const attempts = [
  [`/employees/${employeeId}/times`, { startDate: since, endDate: until, limit: 200 }],
  [`/employees/${employeeId}/times`, { start: ts(since), end: ts(until) }],
  [`/employees/${employeeId}/times`, { start: since, end: until }],
  [`/employees/times`, { start: ts(since), end: ts(until) }],
];
let entries = null;
for (const [path, params] of attempts) {
  const rows = []; let cursor, ok = true, first = true;
  do {
    const r = await api(path, cursor ? { ...params, cursor } : params);
    if (r.status !== 200) { ok = false; console.log('intent', path, JSON.stringify(Object.keys(params)), '->', r.status, r.err); break; }
    rows.push(...list(r.body)); cursor = r.body?.has_more ? r.body.cursor : null;
  } while (cursor);
  if (ok) { entries = rows.filter(e => !e.employee_id || e.employee_id === employeeId); console.log('endpoint OK', path, Object.keys(params).join(',')); break; }
}
if (!entries) { console.error('Cap endpoint de fitxatges ha respost. Revisa la clau/permisos.'); process.exit(1); }

const mad = iso => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(iso)).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, h: +p.hour + +p.minute / 60 };
};
const byDay = {};
for (const e of entries) {
  const s = e.start_at ?? e.start, f = e.end_at ?? e.end;
  if (!s || !f) continue; // fitxatge obert
  const a = mad(typeof s === 'number' ? new Date(s * 1000).toISOString() : s), b = mad(typeof f === 'number' ? new Date(f * 1000).toISOString() : f);
  if (a.date < since) continue;
  (byDay[a.date] ||= []).push([a.h, b.date === a.date ? b.h : 24]);
}
let n = 0;
for (const [date, ss] of Object.entries(byDay)) {
  ss.sort((x, y) => x[0] - y[0]);
  const inn = ss[0][0], out = Math.max(...ss.map(x => x[1])), worked = ss.reduce((t, x) => t + x[1] - x[0], 0);
  const r4 = v => Math.round(v * 60) / 60;
  data.days[date] = { in: r4(inn), out: r4(out), lunch: r4(Math.max(0, out - inn - worked)), src: 'holded' }; n++;
}
data.updated = new Date().toISOString();
writeFileSync('data.enc.json', JSON.stringify(await encryptJSON(data, PASS)));
console.log(`Sincronitzats ${n} dies des de ${since}.`);




