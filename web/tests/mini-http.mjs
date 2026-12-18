// End-to-end mini program API fixture against a built Next server and an isolated local database.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {mkdtemp} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawn} from 'node:child_process';
import {setTimeout as wait} from 'node:timers/promises';
import {createHash} from 'node:crypto';
delete process.env.DATABASE_URL;
process.env.XJ_LOCAL_DB='1';
process.env.XJ_DATA_DIR=await mkdtemp(join(tmpdir(),'xj-mini-http-'));
const {query,closeDb}=await import('../lib/server/db.mjs');
await query("INSERT INTO users(id,email,display_name,password_hash) VALUES ('web-owner','owner@example.test','Owner','unused'),('web-admin','admin@example.test','Admin','unused')");
await query("UPDATE users SET role='admin' WHERE id='web-admin'");
await query("INSERT INTO kitchens(id,slug,title,status,creator_id,capacity,price_fen,modes,intro,area) VALUES ('e2e-k','e2e-k','端到端厨房','published','web-owner',4,6800,ARRAY['meal','cooking'],'公开介绍','都江堰')");
await query("INSERT INTO kitchen_members(kitchen_id,user_id,role) VALUES ('e2e-k','web-owner','owner')");
for(const kind of ['kitchen','surroundings','ingredients','cooking','dish'])
  await query("INSERT INTO kitchen_media(id,kitchen_id,kind,mime,bytes) VALUES ($1,'e2e-k',$2,'image/webp',decode('01','hex'))",['e2e-'+kind,kind]);
await query("INSERT INTO slots(id,kitchen_id,date_local,start_minute,capacity,reserved) VALUES ('e2e-slot','e2e-k','2099-09-01',720,4,0),('e2e-past','e2e-k','2000-01-01',720,4,1)");
// A pre-existing mini account with one finished visit for the review flow.
const seedToken='S'.repeat(43);
await query("INSERT INTO users(id,email,display_name,password_hash) VALUES ('mini-seed','mini-seed@miniapp.invalid','微信游客','mini-only')");
await query("INSERT INTO mini_identities(appid,openid,user_id) VALUES ('wx-e2e','openid-seed','mini-seed')");
await query("INSERT INTO mini_sessions(token_hash,user_id,appid,openid,expires_at) VALUES ($1,'mini-seed','wx-e2e','openid-seed',now()+interval '1 day')",[createHash('sha256').update(seedToken).digest('hex')]);
await query("INSERT INTO bookings(id,kitchen_id,slot_id,guest_id,mode,party,price_fen,status,idem_key) VALUES ('e2e-done','e2e-k','e2e-past','web-owner','meal',1,6800,'completed','past'),('e2e-mini-done','e2e-k','e2e-past','mini-seed','meal',2,6800,'completed','past-mini')");
// A draft kitchen and a private field must never appear in mini responses.
await query("INSERT INTO kitchens(id,slug,title,status,creator_id,capacity,price_fen,modes) VALUES ('e2e-draft','e2e-draft','草稿厨房','draft','web-owner',4,100,ARRAY['meal'])");
await closeDb();

let calls=0;
const wechat=createServer((req,res)=>{
  const url=new URL(req.url,'http://127.0.0.1');
  calls++;
  res.setHeader('Content-Type','application/json');
  if(url.pathname!=='/sns/jscode2session'||url.searchParams.get('appid')!=='wx-e2e'||url.searchParams.get('secret')!=='e2e-secret')
    return res.end(JSON.stringify({errcode:40125,errmsg:'bad credentials'}));
  const code=url.searchParams.get('js_code');
  if(!code?.startsWith('ok-'))return res.end(JSON.stringify({errcode:40029,errmsg:'bad code'}));
  res.end(JSON.stringify({openid:'openid-'+code.slice(3),session_key:'never-exposed'}));
});
wechat.listen(0,'127.0.0.1');await once(wechat,'listening');
const probe=createServer();probe.listen(0,'127.0.0.1');await once(probe,'listening');
const port=probe.address().port;
await new Promise((resolve,reject)=>probe.close(e=>e?reject(e):resolve()));
const base='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','-p',String(port)],{
  env:{
    ...process.env,SITE_URL:base,XJ_DEMO:'0',NEXT_TELEMETRY_DISABLED:'1',
    XJ_MINI_APPID:'wx-e2e',XJ_MINI_SECRET:'e2e-secret',XJ_MINI_WECHAT_ENDPOINT:'http://127.0.0.1:'+wechat.address().port,
  },stdio:['ignore','pipe','pipe'],
});
let log='';
for(const stream of [server.stdout,server.stderr])stream.on('data',value=>log+=String(value));
async function call(path,status,{method='GET',data,token,headers={}}={}) {
  const r=await fetch(base+path,{method,headers:{...(data?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{Authorization:'Bearer invalid'}),...headers},body:data?JSON.stringify(data):undefined});
  const raw=await r.text();
  assert.equal(r.status,status,method+' '+path+' '+raw);
  const body=(r.headers.get('content-type')||'').includes('application/json')?JSON.parse(raw):raw;
  if(r.headers.get('cache-control')&&r.headers.get('content-type')?.includes('json'))assert.match(r.headers.get('cache-control'),/no-store/);
  return body;
}
try{
  let ready=false;
  for(let retry=0;retry<60;retry++){
    try{if((await fetch(base+'/api/mini/v1/kitchens')).ok){ready=true;break;}}catch{}
    if(server.exitCode!==null)break;
    await wait(150);
  }
  assert.ok(ready,log);
  // Anonymous browsing
  const list=await call('/api/mini/v1/kitchens?q=端到端',200);
  assert.equal(list.total,1);
  assert.equal(list.items[0].slug,'e2e-k');
  assert.equal(list.items[0].priceFen,6800);
  assert.match(list.items[0].photos[0],new RegExp('^'+base+'/api/media/'));
  assert.equal('meals' in list.items[0],false);
  assert.doesNotMatch(JSON.stringify(list),/web-owner|草稿厨房|e2e-draft|@example/);
  const detail=await call('/api/mini/v1/kitchens/e2e-k',200);
  assert.equal(detail.kitchen.title,'端到端厨房');
  assert.equal(detail.kitchen.reviews.length,0);
  assert.doesNotMatch(JSON.stringify(detail),/web-owner|e2e-draft|@example|password/);
  await call('/api/mini/v1/kitchens/e2e-draft',404);
  const slots=await call('/api/mini/v1/slots?kitchen=e2e-k',200);
  assert.deepEqual(slots.slots,[{id:'e2e-slot',date:'2099-09-01',minute:720,remaining:4}]);
  await call('/api/mini/v1/slots?kitchen=../../x',400);
  // Auth
  await call('/api/mini/v1/bookings',401);
  await call('/api/mini/v1/bookings',401,{token:'short'});
  await call('/api/mini/v1/auth/session',401);
  await call('/api/mini/v1/auth/wechat',401,{method:'POST',data:{code:'bad'}});
  await call('/api/mini/v1/auth/wechat',400,{method:'POST',data:{code:'../x'}});
  const guest=await call('/api/mini/v1/auth/wechat',200,{method:'POST',data:{code:'ok-guest'}});
  assert.match(guest.token,/^[A-Za-z0-9_-]{43}$/);
  assert.equal(guest.actor.role,'user');
  const same=await call('/api/mini/v1/auth/wechat',200,{method:'POST',data:{code:'ok-guest'}});
  assert.equal(same.actor.id,guest.actor.id);
  const other=await call('/api/mini/v1/auth/wechat',200,{method:'POST',data:{code:'ok-other'}});
  assert.notEqual(other.actor.id,guest.actor.id);
  assert.equal((await call('/api/mini/v1/auth/session',200,{token:guest.token})).actor.id,guest.actor.id);
  assert.equal((await query("SELECT count(*)::int n FROM users WHERE email LIKE 'mini-%@miniapp.invalid'")).rows[0].n,3);
  assert.equal((await query("SELECT count(*)::int n FROM mini_sessions WHERE token_hash=$1",[guest.token])).rows[0].n,0);
  // Booking create, replay, isolation, cancel
  const input={kitchenId:'e2e-k',slotId:'e2e-slot',mode:'meal',party:2,idempotencyKey:'e2e-key-1'};
  const created=await call('/api/mini/v1/bookings',200,{method:'POST',token:guest.token,data:input});
  assert.equal(created.booking.status,'pending');
  const replay=await call('/api/mini/v1/bookings',200,{method:'POST',token:guest.token,data:input});
  assert.equal(replay.booking.id,created.booking.id);
  assert.equal((await call('/api/mini/v1/bookings',200,{token:guest.token})).items.length,1);
  assert.equal((await call('/api/mini/v1/bookings',200,{token:other.token})).items.length,0);
  assert.equal((await call('/api/mini/v1/bookings',200,{token:other.token})).items.some(x=>x.id===created.booking.id),false);
  await call('/api/mini/v1/bookings',404,{method:'PATCH',token:other.token,data:{bookingId:created.booking.id,status:'cancelled'}});
  await call('/api/mini/v1/bookings',400,{method:'PATCH',token:guest.token,data:{bookingId:created.booking.id,status:'confirmed'}});
  const cancelled=await call('/api/mini/v1/bookings',200,{method:'PATCH',token:guest.token,data:{bookingId:created.booking.id,status:'cancelled'}});
  assert.equal(cancelled.booking.status,'cancelled');
  assert.equal((await query("SELECT reserved FROM slots WHERE id='e2e-slot'")).rows[0].reserved,0);
  // Reviews: another visitor cannot review someone else's finished trip; the owner can review once.
  await call('/api/mini/v1/reviews',404,{method:'POST',token:guest.token,data:{bookingId:'e2e-mini-done',score:5,note:'not mine'}});
  await call('/api/mini/v1/reviews',404,{method:'POST',token:guest.token,data:{bookingId:'e2e-done',score:5,note:'web user booking'}});
  await call('/api/mini/v1/reviews',400,{method:'POST',token:seedToken,data:{bookingId:'e2e-mini-done',score:5,note:''}});
  const review=await call('/api/mini/v1/reviews',200,{method:'POST',token:seedToken,data:{bookingId:'e2e-mini-done',score:5,note:'E2E mini review 7731'}});
  assert.ok(review.review.id);
  await call('/api/mini/v1/reviews',409,{method:'POST',token:seedToken,data:{bookingId:'e2e-mini-done',score:5,note:'again'}});
  const seedTrips=await call('/api/mini/v1/bookings',200,{token:seedToken});
  assert.equal(seedTrips.items[0].reviewed,true);
  assert.equal(seedTrips.items[0].canReview,false);
  // The Web page and mini program share the same database.
  const html=await call('/kitchens/e2e-k',200);
  assert.match(html,/E2E mini review 7731/);
  // Logout revokes only that token.
  await call('/api/mini/v1/auth/logout',200,{method:'POST',token:guest.token});
  await call('/api/mini/v1/auth/session',401,{token:guest.token});
  assert.equal((await call('/api/mini/v1/auth/session',200,{token:other.token})).actor.id,other.actor.id);
  assert.ok(calls>=4,'fake WeChat service must have been called');
  assert.doesNotMatch(log,/never-exposed|e2e-secret/);
  console.log('Mini HTTP passed: anonymous catalog, WeChat login mapping, hashed sessions, booking replay/cancel, review eligibility and shared Web data.');
} finally {
  if(server.exitCode===null){const ended=once(server,'exit');server.kill();await ended;}
  if(typeof wechat.closeAllConnections==='function')wechat.closeAllConnections();
  await new Promise(resolve=>wechat.close(()=>resolve(undefined)));
  await closeDb();
}


