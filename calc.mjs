// Càlculs compartits (navegador + Node)
const norm = s => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
// Tipus d'absència de Holded -> categoria de la web
export const absKind = name => {
  const n = norm(name);
  if (/no descont|no descompt/.test(n)) return 'permis';   // Permisos que no descompten: resten std h de les extres
  if (/vacacion|vacanc/.test(n)) return 'vacances';        // Vacaciones: resten dels dies de vacances/a triar
  return 'altres';                                          // malaltia, paternitat, metge, trasllat...: no resten res
};
const workedOf = d => d.worked != null ? d.worked : (d.in != null && d.out != null ? Math.max(0, d.out - d.in - (d.lunch || 0)) : 0);
export const dayCredit = (d, std = 6, tol = 0) => {
  if (!d || d.type === 'festiu' || d.legacyRec) return 0;
  const w = workedOf(d), frac = d.frac ?? 1;
  if (d.type === 'permis' || d.type === 'recuperat') return frac >= 1 ? -std : (w > 0 ? w - std : -std * frac); // dia sencer de permís: resta std h (s'ignora un possible fitxatge)
  if (d.type === 'vacances' || d.type === 'lliure' || d.type === 'altres') return frac < 1 ? (w > 0 ? w - std * (1 - frac) : 0) : 0;
  if (d.in === 0 && d.out === 0 && d.worked == null) return -std; // Excel: 0:00-0:00 = dia recuperat
  const c = w - std; return d.src === 'holded' && Math.abs(c) <= tol + 1e-9 ? 0 : c; // només als fitxatges de Holded; l'Excel ja ve arrodonit
  // // tolerància: diferències petites no compten
};
export const merged = (data, overrides = {}) => {
  const out = {};
  for (const [k, v] of Object.entries(data.days)) out[k] = { ...v };
  for (const [k, a] of Object.entries(data.abs || {})) {
    if (a.s === 'rejected' || a.s === 'cancelled') continue;
    if (overrides[k]?.noabs) continue;
    const kind = absKind(a.n);
    out[k] = { ...(out[k] || {}), type: kind, frac: a.f ?? 1, absName: a.n, absStatus: a.s, abs: true };
  }
  // Anys sincronitzats amb Holded: un dia «recuperat» de l'Excel (0:00-0:00) sense permís a Holded no compta.
  for (const [k, d] of Object.entries(out)) if ((data.absYears || []).includes(+k.slice(0, 4)) && d.in === 0 && d.out === 0 && !d.abs && !d.type && !overrides[k]) d.legacyRec = true;
  for (const [k, v] of Object.entries(overrides)) out[k] = { ...(out[k] || {}), ...v };
  return out;
};
export const balance = (data, days, upTo = '9999-12-31') => {
  let t = data.opening || 0;
  for (const [k, d] of Object.entries(days)) if (k <= upTo) t += dayCredit(d, data.std, data.tol || 0);
  return t;
};
// Dies a triar / vacances gastats (en DIES). Si l'any ve de Holded (absències sincronitzades) no s'usa l'entrada manual de l'Excel.
export const freeUsed = (data, days, year) => {
  let n = (data.absYears || []).includes(year) ? 0 : (data.free || []).filter(f => f.year === year).reduce((a, f) => a + f.hours, 0);
  for (const [k, d] of Object.entries(days)) if ((d.type === 'lliure' || d.type === 'vacances') && +k.slice(0, 4) === year) n += d.frac ?? 1;
  return n;
};
export const fmtH = h => {
  const s = h < 0 ? '-' : '', a = Math.abs(h), H = Math.floor(a + 1e-9), M = Math.round((a - H) * 60);
  return s + (M === 60 ? H + 1 + 'h' : H + 'h' + (M ? String(M).padStart(2, '0') : ''));
};
export const hhmm = h => { const H = Math.floor(h + 1e-9), M = Math.round((h - H) * 60); return String(M === 60 ? H + 1 : H).padStart(2, '0') + ':' + String(M === 60 ? 0 : M).padStart(2, '0'); };
export const parseHM = s => { const m = /^(\d{1,2}):(\d{2})$/.exec(s || ''); return m ? +m[1] + +m[2] / 60 : null; };

// Festius (Catalunya, només informatius: no canvien cap hora). Holded no els retorna per API. Els locals no hi són.
export const FESTIUS = {
  '2025-01-01':"Cap d'Any",'2025-01-06':'Reis','2025-04-18':'Divendres Sant','2025-04-21':'Dilluns de Pasqua','2025-05-01':'Festa del Treball','2025-06-24':'Sant Joan','2025-08-15':"L'Assumpció",'2025-09-11':'Diada de Catalunya','2025-10-13':'Pont del 12 d\'octubre','2025-12-08':'La Immaculada','2025-12-25':'Nadal','2025-12-26':'Sant Esteve',
  '2026-01-01':"Cap d'Any",'2026-01-06':'Reis','2026-04-03':'Divendres Sant','2026-04-06':'Dilluns de Pasqua','2026-05-01':'Festa del Treball','2026-06-24':'Sant Joan','2026-08-15':"L'Assumpció",'2026-09-11':'Diada de Catalunya','2026-10-12':'Festa Nacional','2026-12-08':'La Immaculada','2026-12-25':'Nadal','2026-12-26':'Sant Esteve',
  '2027-01-01':'Any Nou','2027-01-06':'Reis','2027-03-26':'Divendres Sant','2027-03-29':'Dilluns de Pasqua','2027-05-01':'Dia del Treballador','2027-06-24':'Sant Joan','2027-07-26':'Sant Jaume (local)','2027-08-15':"L'Assumpció",'2027-09-11':'Diada de Catalunya','2027-10-12':'Festa Nacional','2027-10-29':'Sant Narcís (local)','2027-11-01':'Tots Sants','2027-12-06':'Dia de la Constitució','2027-12-08':'La Immaculada','2027-12-24':'Conveni','2027-12-25':'Nadal','2027-12-26':'Sant Esteve','2027-12-31':'Conveni'
};
