// Ús: node tools/diff.mjs [any]   (compara Excel (seed.json) amb les dades sincronitzades de Holded (data.enc.json))
// Mostra a la terminal, dia a dia, on difereixen. No puja res enlloc.
import { readFileSync } from 'fs';
import { decryptJSON } from '../crypto.mjs';
import { dayCredit, fmtH, hhmm } from '../calc.mjs';
const year = process.argv[2] || '2026';
const ask = q => new Promise(res => {
  process.stdout.write(q);
  const stdin = process.stdin; let s = '';
  stdin.setRawMode?.(true); stdin.resume(); stdin.setEncoding('utf8');
  stdin.on('data', function f(ch) {
    for (const c of ch) {
      if (c === '\r' || c === '\n') { stdin.setRawMode?.(false); stdin.pause(); stdin.off('data', f); process.stdout.write('\n'); return res(s); }
      if (c === '\u0003') process.exit(1);
      if (c === '\u007f' || c === '\b') s = s.slice(0, -1); else s += c;
    }
  });
});
const pass = await ask('Contrasenya de la web: ');
const web = await decryptJSON(JSON.parse(readFileSync('data.enc.json', 'utf8')), pass);
const xl = JSON.parse(readFileSync('seed.json', 'utf8'));
const std = xl.std || 6;
const fmt = d => !d ? '— (cap dada)' : d.type ? d.type : `${hhmm(d.in)}-${hhmm(d.out)} dinar ${(d.lunch || 0).toFixed(2)}`;
const keys = [...new Set([...Object.keys(xl.days), ...Object.keys(web.days)])].filter(k => k.startsWith(year)).sort();
let tx = 0, tw = 0; const rows = [];
for (const k of keys) {
  const a = xl.days[k], b = web.days[k];
  const ca = a ? dayCredit(a, std) : 0, cb = b ? dayCredit(b, std) : 0;
  tx += ca; tw += cb;
  if (Math.abs(ca - cb) > 0.02) rows.push({ k, ca, cb, a, b });
}
console.log(`\nDies que difereixen a ${year}: ${rows.length}\n`);
for (const r of rows) console.log(`${r.k}  Excel: ${fmt(r.a).padEnd(28)} ${fmtH(r.ca).padStart(7)}   Holded: ${fmt(r.b).padEnd(28)} ${fmtH(r.cb).padStart(7)}   dif ${fmtH(r.cb - r.ca)}`);
console.log(`\nTotal crèdit ${year}: Excel ${fmtH(tx)} · Web/Holded ${fmtH(tw)} · diferència ${fmtH(tw - tx)}`);
console.log('(crèdit positiu = hores extres a favor)');
