// Ús: node tools/restore.mjs  (cal seed.json local amb l'Excel). Recupera els dies de l'Excel (<2027) dins data.enc.json
// i deixa Holded només per al 2027 en endavant. Demana la contrasenya (oculta).
import { readFileSync, writeFileSync } from 'fs';
import { encryptJSON, decryptJSON } from '../crypto.mjs';
const ask = q => new Promise(res => {
  process.stdout.write(q); const stdin = process.stdin; let s = '';
  stdin.setRawMode?.(true); stdin.resume(); stdin.setEncoding('utf8');
  stdin.on('data', function f(ch) { for (const c of ch) {
    if (c === '\r' || c === '\n') { stdin.setRawMode?.(false); stdin.pause(); stdin.off('data', f); process.stdout.write('\n'); return res(s); }
    if (c === '\u0003') process.exit(1);
    if (c === '\u007f' || c === '\b') s = s.slice(0, -1); else s += c; } });
});
const pass = await ask('Contrasenya de la web: ');
const data = await decryptJSON(JSON.parse(readFileSync('data.enc.json', 'utf8')), pass);
const seed = JSON.parse(readFileSync('seed.json', 'utf8'));
let n = 0;
for (const [k, d] of Object.entries(seed.days)) if (k < '2027-01-01') { data.days[k] = d; n++; }
for (const k of Object.keys(data.days)) if (k < '2027-01-01' && !seed.days[k]) delete data.days[k];
for (const k of Object.keys(data.abs || {})) if (k < '2027-01-01') delete data.abs[k];
data.absYears = [2027, 2028]; data.free = seed.free; data.allowance = seed.allowance; data.opening = seed.opening; data.openingYear = seed.openingYear;
data.updated = new Date().toISOString();
writeFileSync('data.enc.json', JSON.stringify(await encryptJSON(data, pass)));
console.log(`Restaurats ${n} dies de l'Excel. Ara: git add data.enc.json; git commit; git push`);
