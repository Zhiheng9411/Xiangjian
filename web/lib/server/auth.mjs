import { randomBytes,randomUUID } from 'node:crypto';
import { cookies } from 'next/headers';
import { query,transaction } from './db.mjs';
import { HttpError } from './http.mjs';
import { digestToken,hashPassword,normalizeEmail,validPassword,verifyPassword } from './auth-credentials.mjs';

const sessionCookie=()=>process.env.XJ_FIXTURE_PREVIEW==='1'?'xj_sichuan_preview_session':'xj_session';
const lifespan=14*24*60*60;
const tokens=/^[A-Za-z0-9_-]{43}$/;
const keys=new Map();
let active=0;
const publicActor=r=>({id:r.id,email:r.email,displayName:r.display_name,role:r.role});
function throttle(key) {
 const now=Date.now(), period=15*60*1000;
 if(keys.size>=2000) {
   for(const [k,e] of keys) if(e.until<now) keys.delete(k);
   if(keys.size>=2000 && !keys.has(key)) throw new HttpError(429,'尝试太多，请稍后重试。');
 }
 let row=keys.get(key);
 if(!row||row.until<=now){row={until:now+period,count:0};keys.set(key,row);}
 if(++row.count>12||active>=4) throw new HttpError(429,'尝试太多，请稍后重试。');
}
async function work(key,fn){
 throttle(key);active++;
 try{return await fn();}finally{active--;}
}
function cookieOptions(request,maxAge){
 const endpoint=new URL(process.env.SITE_URL || request.url);
 return {path:'/',httpOnly:true,sameSite:'lax',secure:!['localhost','127.0.0.1','[::1]'].includes(endpoint.hostname)||endpoint.protocol==='https:',maxAge};
}
function tokenForSession(){return randomBytes(32).toString('base64url');}

export async function getActor(){
 const jar=await cookies(), token=jar.get(sessionCookie())?.value;
 if(!token||!tokens.test(token)) return null;
 const {rows}=await query(
   'select u.id,u.email,u.display_name,u.role from sessions s join users u on u.id=s.user_id where s.token_hash=$1 and s.expires_at>now()',
   [digestToken(token)]);
 return rows.length ? publicActor(rows[0]) : null;
}
export async function requireActor(role){
 const actor=await getActor();
 if(!actor) throw new HttpError(401,'请先登录。');
 if(role && actor.role!==role) throw new HttpError(403,'没有执行此操作的权限。');
 return actor;
}
async function newSession(request, userId, expectedPasswordHash){
 const jar=await cookies(), old=jar.get(sessionCookie())?.value;
 const token=tokenForSession(), expires=new Date(Date.now()+lifespan*1000).toISOString();
 await transaction(async tx=>{
   if(expectedPasswordHash){
     const {rows:[fresh]}=await tx.query('SELECT password_hash FROM users WHERE id=$1 FOR UPDATE',[userId]);
     if(fresh?.password_hash!==expectedPasswordHash)throw new HttpError(401,'邮箱或密码不正确。');
   }
   if(old&&tokens.test(old)) await tx.query('delete from sessions where token_hash=$1',[digestToken(old)]);
   await tx.query('delete from sessions where expires_at<=now() and user_id=$1',[userId]);
   await tx.query('insert into sessions(token_hash,user_id,expires_at) values ($1,$2,$3)',[digestToken(token),userId,expires]);
 });
 jar.set(sessionCookie(),token,cookieOptions(request,lifespan));
}
async function body(request){
 if(request.headers.get('content-length') && Number(request.headers.get('content-length'))>8192) throw new HttpError(413,'表单内容过长。');
 if(!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) throw new HttpError(415,'请提交 JSON 表单。');
 // Streaming input prevents chunked requests bypassing the length check.
 const reader=request.body?.getReader();
 if(!reader) throw new HttpError(400,'无法读取表单。');
 let size=0, raw='';
 const decoder=new TextDecoder();
 while(true){
   const {done,value}=await reader.read();
   if(done)break;
   size+=value.byteLength;
   if(size>8192){await reader.cancel();throw new HttpError(413,'表单内容过长。');}
   raw+=decoder.decode(value,{stream:true});
 }
 raw+=decoder.decode();
 let data;
 try{data=JSON.parse(raw);}catch{throw new HttpError(400,'无法读取表单。');}
 if(!data||Array.isArray(data)||typeof data!=='object') throw new HttpError(400,'无法读取表单。');
 return data;
}
export async function login(request){
 const input=await body(request);
 const email=normalizeEmail(input.email);
 if(!email || typeof input.password!=='string' || Buffer.byteLength(input.password)>200) throw new HttpError(400,'邮箱或密码不正确。');
 return work('login:'+email,async()=>{
   const {rows}=await query('select id,email,display_name,role,password_hash from users where email=$1',[email]);
   if(!await verifyPassword(input.password,rows[0]?.password_hash)||!rows[0]) throw new HttpError(401,'邮箱或密码不正确。');
   await newSession(request,rows[0].id,rows[0].password_hash);
   keys.delete('login:'+email);
   return publicActor(rows[0]);
 });
}
export async function register(request){
 const input=await body(request);
 const email=normalizeEmail(input.email);
 const display=typeof input.displayName==='string'?input.displayName.trim():'';
 if(!email||!display||display.length>45||/[\x00-\x1f]/.test(display)||!validPassword(input.password))
   throw new HttpError(400,'请填写昵称、有效邮箱和至少 12 个字符的密码。');
 return work('register:'+email,async()=>{
   const hash=await hashPassword(input.password);
   const {rows}=await query(`insert into users(id,email,display_name,password_hash,role) values($1,$2,$3,$4,'user')
     on conflict (email) do nothing returning id,email,display_name,role`,[randomUUID(),email,display,hash]);
   if(!rows[0]) throw new HttpError(400,'无法注册，请尝试登录或更换邮箱。');
   await newSession(request,rows[0].id);
   return publicActor(rows[0]);
 });
}
export async function logout(request){
 const jar=await cookies(), token=jar.get(sessionCookie())?.value;
 if(token && tokens.test(token)) await query('delete from sessions where token_hash=$1',[digestToken(token)]);
 jar.set(sessionCookie(),'',cookieOptions(request,0));
}
