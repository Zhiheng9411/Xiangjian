import {createHash,createHmac,timingSafeEqual} from 'node:crypto';
import {isIP} from 'node:net';
import {query} from './db.mjs';

const policies={
  register:{name:'register',seconds:900,client:12,global:180},
  login:{name:'login',seconds:300,client:40,global:500},
  smsSend:{name:'sms-send',seconds:900,client:12,global:150},
  smsVerify:{name:'sms-verify',seconds:300,client:30,global:300},
  oauth:{name:'oauth',seconds:300,client:50,global:500},
  owner:{name:'owner',seconds:60,client:45,global:300},
  booking:{name:'booking',seconds:60,client:45,global:300},
  message:{name:'message',seconds:60,client:60,global:500},
  candidateReview:{name:'review',seconds:300,client:30,global:300},
  maps:{name:'maps',seconds:60,client:45,global:300},
  email:{name:'email',seconds:900,client:15,global:140},
  general:{name:'general-write',seconds:60,client:120,global:1000},
};
const harmless=new Set(['GET','HEAD','OPTIONS']);
const hash=value=>createHash('sha256').update(value).digest();
const validSecret=s=>typeof s==='string'&&s.length>=32&&s.length<=512;

export function normalizedClientIp(value){
  if(typeof value!=='string'||value.length>64||value!==value.trim()||value.includes('%')||!isIP(value))return null;
  if(isIP(value)===4)return value;
  const canonical=new URL('http://['+value+']/').hostname.slice(1,-1);
  // IPv4-mapped IPv6 and IPv4 must not get separate budgets.
  const mapped=/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(canonical);
  if(!mapped)return canonical;
  const a=parseInt(mapped[1],16), b=parseInt(mapped[2],16);
  return [a>>8,a&255,b>>8,b&255].join('.');
}

export function clientPseudonym(request,env=process.env){
  const configured=env.XJ_RATE_PROXY_TOKEN;
  const secret=env.XJ_RATE_HASH_SECRET;
  if(!validSecret(configured)||!validSecret(secret)||configured===secret)return null;
  const token=request.headers.get('x-xj-proxy-token');
  if(!token||token.length>512||!timingSafeEqual(hash(token),hash(configured)))return null;
  const ip=normalizedClientIp(request.headers.get('x-xj-client-ip'));
  return ip?createHmac('sha256',secret).update('xj:verified-ip:v1:'+ip).digest('hex'):null;
}

export function ratePolicy(request){
  let path=new URL(request.url).pathname;
  try{path=decodeURIComponent(path);}catch{}
  path=path.replace(/\/+$/,'').toLowerCase();
  if(path.endsWith('/auth/logout'))return null;
  if(/^\/api\/auth\/integrations\/wechat\/(?:start|callback)(?:\/|$)/.test(path))return policies.oauth;
  if(path==='/api/mini/v1/auth/wechat')return policies.oauth;
  if(path==='/api/mini/v1/bookings')return policies.booking;
  if(/^\/api\/mini\/v1\/bookings\/[^/]+\/payment(?:\/|$)/.test(path))return policies.booking;
  if(/^\/api\/mini\/v1\/host\/bookings(?:\/|$)/.test(path))return policies.booking;
  if(path==='/api/mini/v1/reviews')return policies.candidateReview;
  if(/^\/api\/(?:map|maps|amap|geo)(?:\/|$)/.test(path)&&request.method!=='HEAD'&&request.method!=='OPTIONS')return policies.maps;
  if(harmless.has(request.method))return null;
  if(path==='/api/auth/register')return policies.register;
  if(path==='/api/auth/login')return policies.login;
  if(path==='/api/auth/integrations/sms/request')return policies.smsSend;
  if(path==='/api/auth/integrations/sms/verify')return policies.smsVerify;
  if(/^\/api\/(?:owner|media|uploads)(?:\/|$)/.test(path))return policies.owner;
  if(/^\/api\/(?:bookings|slots)(?:\/|$)/.test(path))return policies.booking;
  if(path==='/api/booking-messages')return policies.message;
  if(/^\/api\/(?:reviews|review-moderation)(?:\/|$)/.test(path))return policies.candidateReview;
  if(/^\/api\/(?:auth\/email|email|notifications\/email)(?:\/|$)/.test(path))return policies.email;
  return policies.general;
}

export async function recordRateHit(bucket,seconds,maximum){
  if(!/^[a-z0-9-]{1,50}:(?:global|[a-f0-9]{64})$/.test(bucket)
    ||!Number.isInteger(seconds)||seconds<1||seconds>3600
    ||!Number.isInteger(maximum)||maximum<1||maximum>100000)throw Error('Invalid write rate limit');
  const {rows}=await query(`
    WITH current_time_epoch AS (SELECT extract(epoch FROM clock_timestamp()) AS epoch),
    bounds AS (SELECT epoch,(floor(epoch/$2::int)*$2::int)::bigint AS start FROM current_time_epoch),
    hit AS (
      INSERT INTO write_rate_limits(bucket,window_start,hits,expires_epoch)
        SELECT $1,start,1,start+$2::int+7200 FROM bounds
      ON CONFLICT(bucket,window_start) DO UPDATE SET hits=write_rate_limits.hits+1
        WHERE write_rate_limits.hits<$3::int
      RETURNING hits
    )
    SELECT EXISTS(SELECT 1 FROM hit) AS allowed,
      GREATEST(1,ceil(start+$2::int-epoch))::int AS retry_after FROM bounds
  `,[bucket,seconds,maximum]);
  return {allowed:rows[0].allowed,retryAfter:rows[0].retry_after};
}

let nextPrune=0;
async function prune(){
  const now=Date.now();
  if(now<nextPrune)return;
  nextPrune=now+60000;
  try{
    // At most one cleanup per DB minute across processes, up to 500 expired buckets.
    await query(`
      WITH tick AS (
        UPDATE write_rate_limit_maintenance SET last_pruned_at=clock_timestamp()
        WHERE id=true AND last_pruned_at<clock_timestamp()-INTERVAL '1 minute'
        RETURNING id
      ), doomed AS (
        SELECT bucket,window_start FROM write_rate_limits
        WHERE expires_epoch<extract(epoch FROM clock_timestamp()) AND EXISTS(SELECT 1 FROM tick)
        ORDER BY expires_epoch LIMIT 500 FOR UPDATE SKIP LOCKED
      )
      DELETE FROM write_rate_limits w USING doomed
      WHERE w.bucket=doomed.bucket AND w.window_start=doomed.window_start
    `);
  }catch(error){
    console.error('Xiangjian write limit cleanup failed',error?.code||error?.name||'unknown');
  }
}

export async function checkRateLimit(request,{policy=ratePolicy(request),env=process.env}={}){
  if(env.XJ_RATE_LIMIT!=='1'||!policy)return {allowed:true,retryAfter:0};
  const subject=clientPseudonym(request,env);
  // Enforce the per-client bucket first so a throttled caller cannot exhaust the shared budget.
  if(subject){
    const result=await recordRateHit(policy.name+':'+subject,policy.seconds,policy.client);
    if(!result.allowed){await prune();return result;}
  }
  const result=await recordRateHit(policy.name+':global',policy.seconds,policy.global);
  await prune();
  return result;
}

function positiveLimit(name,fallback){
  const n=Number(process.env[name]);
  return Number.isSafeInteger(n)&&n>0?n:fallback;
}
export const pendingLimit=()=>positiveLimit('XJ_PENDING_LIMIT',20);

// Charge accepted input before decoding, including replacements and invalid images.
export async function chargeUpload(userId,bytes){
  const maxFiles=positiveLimit('XJ_UPLOAD_HOURLY_FILES',60);
  const maxBytes=positiveLimit('XJ_UPLOAD_HOURLY_BYTES',200*1024*1024);
  const {rows}=await query(`
    WITH stamp AS (SELECT floor(extract(epoch FROM clock_timestamp())/3600)::bigint AS hour),
    charged AS (
      INSERT INTO upload_usage AS u(user_id,hour_start,files,bytes)
        SELECT $1,hour,1,$2::bigint FROM stamp WHERE $2::bigint<=$4::bigint
      ON CONFLICT(user_id) DO UPDATE SET
        files=CASE WHEN u.hour_start=excluded.hour_start THEN u.files+1 ELSE 1 END,
        bytes=CASE WHEN u.hour_start=excluded.hour_start THEN u.bytes+excluded.bytes ELSE excluded.bytes END,
        hour_start=excluded.hour_start
      WHERE u.hour_start<excluded.hour_start OR (u.hour_start=excluded.hour_start
        AND u.files<$3::bigint AND u.bytes+excluded.bytes<=$4::bigint)
      RETURNING 1
    )
    SELECT EXISTS(SELECT 1 FROM charged) AS allowed,
      greatest(1,ceil((hour+1)*3600-extract(epoch FROM clock_timestamp())))::int AS retry FROM stamp
  `,[userId,bytes,maxFiles,maxBytes]);
  if(!rows[0].allowed)return rows[0].retry;
  return 0;
}
