// Ús: node tools/settoken.mjs  -> demana (ocult) la contrasenya de la web i el testimoni de GitHub, i el desa dins data.enc.json (xifrat).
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
const tok = (await ask('Testimoni de GitHub (github_pat_...): ')).trim();
if (!tok.startsWith('github_pat_')) { console.error('No sembla un testimoni fine-grained.'); process.exit(1); }
const data = await decryptJSON(JSON.parse(readFileSync('data.enc.json', 'utf8')), pass);
data.ghToken = tok;
writeFileSync('data.enc.json', JSON.stringify(await encryptJSON(data, pass)));
console.log('Testimoni desat (xifrat). Ara: git add data.enc.json; git commit -m "Testimoni"; git push');
