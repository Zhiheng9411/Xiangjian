import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {query,transaction} from './db.mjs';
import {HttpError} from './http.mjs';

const lifespan=7*24*60*60*1000;
const tokenPattern=/^[A-Za-z0-9_-]{43}$/;
const hash=value=>createHash('sha256').update(value).digest('hex');
const wechatEndpoint=()=>process.env.XJ_MINI_WECHAT_ENDPOINT||'https://api.weixin.qq.com';

function config(){
 const appid=process.env.XJ_MINI_APPID,secret=process.env.XJ_MINI_SECRET;
 if(!appid||!secret)throw new HttpError(503,'微信登录尚未配置。');
 return {appid,secret};
}

// wx.login only yields a short-lived code. Exchange it server-side; never return or log session_key.
export async function exchangeCode(code,fetchImpl=fetch){
 if(typeof code!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(code))throw new HttpError(400,'登录凭证无效。');
 const {appid,secret}=config();
 const url=new URL('/sns/jscode2session',wechatEndpoint());
 url.searchParams.set('appid',appid);
 url.searchParams.set('secret',secret);
 url.searchParams.set('js_code',code);
 url.searchParams.set('grant_type','authorization_code');
 let response,data;
 try{
  response=await fetchImpl(url,{method:'GET',signal:AbortSignal.timeout(6000)});
  data=await response.json();
 }catch(error){
  console.error('Xiangjian mini WeChat exchange failed',error?.name||'unknown');
  throw new HttpError(502,'微信登录服务暂时不可用。');
 }
 if(!response.ok||data?.errcode||typeof data?.openid!=='string'||!data.openid||data.openid.length>128){
  console.error('Xiangjian mini WeChat rejected',data?.errcode||response.status);
  throw new HttpError(401,'微信登录失败，请重试。');
 }
 return {appid,openid:data.openid};
}

async function issueSession(userId,appid,openid){
 const token=randomBytes(32).toString('base64url');
 const expiresAt=new Date(Date.now()+lifespan).toISOString();
 await transaction(async tx=>{
  await tx.query('DELETE FROM mini_sessions WHERE expires_at<=now() AND user_id=$1',[userId]);
  await tx.query('INSERT INTO mini_sessions(token_hash,user_id,appid,openid,expires_at) VALUES ($1,$2,$3,$4,$5)',
   [hash(token),userId,appid,openid,expiresAt]);
 });
 return {token,expiresAt};
}

export async function loginWithWechat(code,fetchImpl=fetch){
 const {appid,openid}=await exchangeCode(code,fetchImpl);
 const identity=await transaction(async tx=>{
  // Serialise first logins for the same mini identity without blocking other users.
  await tx.query('SELECT pg_advisory_xact_lock(hashtext($1))',['mini:'+appid+':'+openid]);
  const existing=(await tx.query('SELECT user_id FROM mini_identities WHERE appid=$1 AND openid=$2',[appid,openid])).rows[0];
  if(existing)return existing.user_id;
  const userId=randomUUID();
  await tx.query("INSERT INTO users(id,email,display_name,password_hash,role) VALUES ($1,$2,'微信游客',$3,'user')",
   [userId,'mini-'+randomUUID()+'@miniapp.invalid','mini-only']);
  await tx.query('INSERT INTO mini_identities(appid,openid,user_id) VALUES ($1,$2,$3)',[appid,openid,userId]);
  return userId;
 });
 const {token,expiresAt}=await issueSession(identity,appid,openid);
 return {token,expiresAt,actor:{id:identity,displayName:'微信游客',role:'user'}};
}

function bearer(request){
 const header=request.headers.get('authorization')||'';
 const match=/^Bearer ([A-Za-z0-9_-]{43})$/.exec(header);
 return match?match[1]:null;
}

export async function getMiniActor(request){
 const token=bearer(request);
 if(!token)return null;
 const {rows}=await query(
  'SELECT u.id,u.display_name,u.role FROM mini_sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>now()',
  [hash(token)]);
 const row=rows[0];
 return row?{id:row.id,displayName:row.display_name,role:row.role}:null;
}

export async function requireMiniActor(request){
 const actor=await getMiniActor(request);
 if(!actor)throw new HttpError(401,'请先登录。');
 return actor;
}

export async function logoutMini(request){
 const token=bearer(request);
 if(token)await query('DELETE FROM mini_sessions WHERE token_hash=$1',[hash(token)]);
}