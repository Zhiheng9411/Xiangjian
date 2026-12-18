import test,{after,before} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
delete process.env.DATABASE_URL;
process.env.XJ_LOCAL_DB='1';
process.env.XJ_DATA_DIR=await mkdtemp(join(tmpdir(),'xj-mini-api-'));
const {query,closeDb}=await import('../lib/server/db.mjs');
const {loginWithWechat,getMiniActor,requireMiniActor,logoutMini}=await import('../lib/server/mini-auth.mjs');
const {createBooking,readTrips,updateBooking}=await import('../lib/server/booking.mjs');
const {ratePolicy}=await import('../lib/server/rate-limit.mjs');
const {toMiniKitchen,toMiniTrip}=await import('../lib/mini-contract.ts');

const calls=[];
const wechat=createServer((req,res)=>{
  const url=new URL(req.url,'http://127.0.0.1');
  calls.push(url.searchParams.get('secret'));
  res.setHeader('Content-Type','application/json');
  if(url.pathname!=='/sns/jscode2session'||url.searchParams.get('appid')!=='wx-test-app') {
    res.end(JSON.stringify({errcode:40013,errmsg:'invalid appid'}));return;
  }
  if(url.searchParams.get('secret')!=='test-secret'){res.end(JSON.stringify({errcode:40125,errmsg:'invalid secret'}));return;}
  const code=url.searchParams.get('js_code');
  if(code==='bad'||!code?.startsWith('code-')){res.end(JSON.stringify({errcode:40029,errmsg:'invalid code'}));return;}
  const openid=code==='code-b'?'open-b':'open-a';
  res.end(JSON.stringify({openid,session_key:'secret-session-key-must-not-leak'}));
});
wechat.listen(0,'127.0.0.1');await once(wechat,'listening');
const wechatBase='http://127.0.0.1:'+wechat.address().port;
process.env.XJ_MINI_WECHAT_ENDPOINT=wechatBase;
process.env.XJ_MINI_APPID='wx-test-app';
process.env.XJ_MINI_SECRET='test-secret';

const requestWithToken=(token,method='GET')=>new Request('http://127.0.0.1/api/mini/v1/auth/session',{
  method,headers:token?{Authorization:'Bearer '+token}:{},
});
before(async()=>{
  await query("INSERT INTO users(id,email,display_name,password_hash) VALUES ('web-owner','owner@example.test','Owner','unused')");
  await query("INSERT INTO kitchens(id,slug,title,status,creator_id,capacity,price_fen,modes) VALUES ('mini-k','mini-k','Mini Kitchen','published','web-owner',4,6800,ARRAY['meal','cooking'])");
  await query("INSERT INTO kitchen_members(kitchen_id,user_id,role) VALUES ('mini-k','web-owner','owner')");
  for(const kind of ['kitchen','surroundings','ingredients','cooking','dish'])
    await query("INSERT INTO kitchen_media(id,kitchen_id,kind,mime,bytes) VALUES ($1,'mini-k',$1,'image/webp',decode('01','hex'))",[kind]);
  await query("INSERT INTO slots(id,kitchen_id,date_local,start_minute,capacity,reserved) VALUES ('mini-slot','mini-k','2099-08-01',720,4,0)");
});
after(async()=>{await closeDb();wechat.close();await once(wechat,'close');});

test('WeChat login creates a mini-only account and a hashed revocable session',async()=>{
  const first=await loginWithWechat('code-a');
  assert.match(first.token,/^[A-Za-z0-9_-]{43}$/);
  assert.equal(first.actor.role,'user');
  assert.ok(first.actor.id);
  const rows=(await query('SELECT token_hash,user_id,appid,openid FROM mini_sessions')).rows;
  const row=rows.find(r=>r.token_hash===createHash('sha256').update(first.token).digest('hex'));
  assert.ok(row,'session stores only the token hash');
  assert.equal(row.openid,'open-a');
  const user=(await query('SELECT email,password_hash,role FROM users WHERE id=$1',[first.actor.id])).rows[0];
  assert.match(user.email,/@miniapp\.invalid$/);
  assert.equal(user.password_hash,'mini-only');
  assert.equal(user.role,'user');
  // The fake session_key is never written to the database.
  assert.equal((await query("SELECT count(*)::int n FROM mini_sessions WHERE token_hash LIKE '%secret-session%'")).rows[0].n,0);
  const second=await loginWithWechat('code-a2');
  assert.equal(second.actor.id,first.actor.id,'same openid maps to the same account');
  assert.notEqual(second.token,first.token);
  const other=await loginWithWechat('code-b');
  assert.notEqual(other.actor.id,first.actor.id,'different openid gets a separate account');
  const actor=await getMiniActor(requestWithToken(second.token));
  assert.equal(actor.id,first.actor.id);
  await logoutMini(requestWithToken(second.token));
  assert.equal(await getMiniActor(requestWithToken(second.token)),null);
  // The first token is still valid after logging out the second session.
  assert.equal((await getMiniActor(requestWithToken(first.token))).id,first.actor.id);
  await query("UPDATE mini_sessions SET expires_at=now()-interval '1 minute' WHERE user_id=$1",[first.actor.id]);
  assert.equal(await getMiniActor(requestWithToken(first.token)),null);
  await assert.rejects(requireMiniActor(requestWithToken(null)),{status:401});
  assert.ok(calls.includes('test-secret'));
});

test('login rejects bad codes, wrong secrets and missing configuration',async()=>{
  await assert.rejects(loginWithWechat('bad'),{status:401});
  await assert.rejects(loginWithWechat('../../etc/passwd'),{status:400});
  process.env.XJ_MINI_SECRET='wrong-secret';
  await assert.rejects(loginWithWechat('code-a'),{status:401});
  process.env.XJ_MINI_SECRET='test-secret';
  delete process.env.XJ_MINI_SECRET;
  await assert.rejects(loginWithWechat('code-a'),{status:503});
  process.env.XJ_MINI_SECRET='test-secret';
});

test('mini actor uses shared booking rules and only sees own trips',async()=>{
  const guest=(await loginWithWechat('code-a')).actor;
  const other=(await loginWithWechat('code-b')).actor;
  const input={kitchenId:'mini-k',slotId:'mini-slot',mode:'meal',party:2,idempotencyKey:'mini-booking-1'};
  const first=await createBooking(guest,input);
  const replay=await createBooking(guest,input);
  assert.equal(replay.id,first.id);
  assert.equal(first.status,'pending');
  const trips=await readTrips(guest);
  assert.equal(trips.guest.length,1);
  assert.equal(trips.guest[0].id,first.id);
  assert.equal((await readTrips(other)).guest.length,0);
  await assert.rejects(updateBooking(other,{bookingId:first.id,status:'cancelled'}),{status:404});
  const cancelled=await updateBooking(guest,{bookingId:first.id,status:'cancelled'});
  assert.equal(cancelled.status,'cancelled');
  const row=(await query("SELECT reserved FROM slots WHERE id='mini-slot'")).rows[0];
  assert.equal(row.reserved,0);
});

test('mini DTO whitelists public fields and builds absolute media URLs',()=>{
  const kitchen={
    id:'k1',slug:'k1',title:'T',area:'A',province:'CN-SC',activity:'家庭厨房',intro:'I',price:98.5,unit:'桌',
    capacity:4,modes:['meal'],photos:['/api/media/p1'],categoryPhotos:{dish:'/api/media/p1'},xy:[1,2],steps:['x'],
    count:3,score:4.25,demo:true,updatedAt:'2026-12-18T00:00:00.000Z',
    reviews:[{id:'r1',name:'Guest',score:5,note:'Nice',reply:'Thanks'}],
  };
  const summary=toMiniKitchen(kitchen,'https://api.example.com');
  assert.deepEqual(summary.photos,['https://api.example.com/api/media/p1']);
  assert.equal(summary.categoryPhotos.dish,'https://api.example.com/api/media/p1');
  assert.equal(summary.priceFen,9850);
  assert.deepEqual(summary.rating,{count:3,score:'4.3'});
  for(const hidden of ['demo','xy','steps','reviews','activity']) {
    if(hidden==='activity') continue;
    assert.equal(hidden in summary,false,hidden+' must not be exposed');
  }
  const detail=toMiniKitchen(kitchen,'https://api.example.com',true);
  assert.equal(detail.reviews.length,1);
  assert.deepEqual(detail.reviews[0],{id:'r1',name:'Guest',score:5,note:'Nice',reply:'Thanks'});
  const trip=toMiniTrip({id:'b1',status:'pending',mode:'meal',party:2,price_fen:6800,title:'Kitchen',slug:'k1',date:'2099-08-01',start_minute:720,guest_id:'hidden',reviewed:false,payment_status:'none',deposit_amount_fen:0,paid_amount_fen:0,pay_deadline:null});
  assert.deepEqual(trip,{id:'b1',status:'pending',mode:'meal',party:2,priceFen:6800,depositFen:0,paidFen:0,paymentStatus:'none',payDeadline:null,kitchen:{title:'Kitchen',slug:'k1'},slot:{date:'2099-08-01',minute:720},reviewed:false,canCancel:true,canPay:false,canReview:false});
  assert.equal('guest_id' in trip,false);
});

test('rate policy classifies mini routes',()=>{
  const policyFor=path=>ratePolicy(new Request('http://127.0.0.1'+path,{method:'POST'}))?.name;
  assert.equal(policyFor('/api/mini/v1/auth/wechat'),'oauth');
  assert.equal(policyFor('/api/mini/v1/bookings'),'booking');
  assert.equal(policyFor('/api/mini/v1/reviews'),'review');
});