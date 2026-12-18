// Xifrat AES-GCM amb clau derivada (PBKDF2). Funciona al navegador i a Node 18+.
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = {
  to: u8 => btoa(String.fromCharCode(...u8)),
  from: s => Uint8Array.from(atob(s), c => c.charCodeAt(0)),
};
const ITER = 250000;
async function key(pass, salt) {
  const base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: ITER, hash: 'SHA-256' }, base,
    { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export async function encryptJSON(obj, pass) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(pass, salt), enc.encode(JSON.stringify(obj)));
  return { v: 1, salt: b64.to(salt), iv: b64.to(iv), ct: b64.to(new Uint8Array(ct)) };
}
export async function decryptJSON(box, pass) {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64.from(box.iv) }, await key(pass, b64.from(box.salt)), b64.from(box.ct));
  return JSON.parse(dec.decode(pt));
}
