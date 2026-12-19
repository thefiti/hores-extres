// Càlculs compartits (navegador + Node)
export const dayCredit = (d, std = 6) => {
  if (!d || d.type === 'festiu' || d.type === 'lliure' || d.type === 'vacances' || d.type === 'altres') return 0;
  if (d.type === 'recuperat' || d.type === 'permis') return -std; // permís que no descompta: resta std h de les extres
  const worked = d.worked != null ? d.worked : (d.out - d.in) - (d.lunch || 0);
  if (d.in === 0 && d.out === 0 && d.worked == null) return -std; // Excel: 0:00-0:00 = dia recuperat
  return worked - std;
};
export const merged = (data, overrides = {}) => {
  const out = {};
  for (const [k, v] of Object.entries(data.days)) out[k] = { ...v };
  for (const [k, v] of Object.entries(overrides)) out[k] = { ...(out[k] || {}), ...v };
  return out;
};
export const balance = (data, days, upTo = '9999-12-31') => {
  let t = data.opening || 0;
  for (const [k, d] of Object.entries(days)) if (k <= upTo) t += dayCredit(d, data.std);
  return t;
};
export const freeUsed = (data, days, year) => {
  let h = (data.free || []).filter(f => f.year === year).reduce((a, f) => a + f.hours, 0);
  for (const [k, d] of Object.entries(days)) if (d.type === 'lliure' && +k.slice(0, 4) === year) h += data.std;
  return h;
};
export const fmtH = h => {
  const s = h < 0 ? '-' : '', a = Math.abs(h), H = Math.floor(a + 1e-9), M = Math.round((a - H) * 60);
  return s + (M === 60 ? H + 1 + 'h' : H + 'h' + (M ? String(M).padStart(2, '0') : ''));
};
export const hhmm = h => { const H = Math.floor(h + 1e-9), M = Math.round((h - H) * 60); return String(M === 60 ? H + 1 : H).padStart(2, '0') + ':' + String(M === 60 ? 0 : M).padStart(2, '0'); };
export const parseHM = s => { const m = /^(\d{1,2}):(\d{2})$/.exec(s || ''); return m ? +m[1] + +m[2] / 60 : null; };
