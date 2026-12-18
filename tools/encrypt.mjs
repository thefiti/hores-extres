// Ús: node tools/encrypt.mjs   (llegeix seed.json, demana la contrasenya, escriu data.enc.json i esborra seed.json)
import { readFileSync, writeFileSync, unlinkSync } from 'fs';
import { encryptJSON } from '../crypto.mjs';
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
const p1 = await ask('Contrasenya de la web: '), p2 = await ask('Repeteix-la: ');
if (!p1 || p1 !== p2) { console.error('No coincideixen o buida.'); process.exit(1); }
const data = JSON.parse(readFileSync('seed.json', 'utf8'));
data.updated = new Date().toISOString();
writeFileSync('data.enc.json', JSON.stringify(await encryptJSON(data, p1)));
unlinkSync('seed.json');
console.log('data.enc.json creat i seed.json esborrat.');
