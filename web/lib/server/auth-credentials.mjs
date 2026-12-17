import {createHash,randomBytes,scrypt,timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
const derive=promisify(scrypt);
const params={N:32768,r:8,p:1,maxmem:64*1024*1024};
const emptyHash='scrypt1$'+'0'.repeat(32)+'$'+'0'.repeat(128);
export const digestToken=value=>createHash('sha256').update(value).digest('hex');
export function normalizeEmail(value) {
 if(typeof value!=='string') return null;
 const s=value.trim().toLowerCase();
 return s.length<=254 && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>.]+$/u.test(s) ? s : null;
}
export function localNext(value,fallback='/account') {
 if(typeof value!=='string'||value.length>1000||!value.startsWith('/')||/[\\\s\x00-\x1f]/.test(value)) return fallback;
 const prefix=value.split(/[?#]/,1)[0];
 try { const decoded=decodeURIComponent(prefix);
   if(decoded.startsWith('//') || /[\\\s\x00-\x1f]/.test(decoded)) return fallback;
   const target=new URL(value,'https://redirect.invalid');
   return target.origin==='https://redirect.invalid' && !target.pathname.startsWith('//') ? value : fallback;
 } catch { return fallback; }
}
export function validPassword(p) {
 return typeof p==='string' && p.length>=12 && Buffer.byteLength(p)<=200 && !p.includes('\0');
}
export async function hashPassword(password) {
 const salt=randomBytes(16);
 const key=await derive(password,salt,64,params);
 return 'scrypt1$'+salt.toString('hex')+'$'+key.toString('hex');
}
export async function verifyPassword(password,hash) {
 const valid=typeof hash==='string' && /^scrypt1\$[0-9a-f]{32}\$[0-9a-f]{128}$/.test(hash);
 const [,salt,key]=(valid?hash:emptyHash).split('$');
 const computed=await derive(password,Buffer.from(salt,'hex'),64,params);
 return timingSafeEqual(computed,Buffer.from(key,'hex')) && valid;
}
