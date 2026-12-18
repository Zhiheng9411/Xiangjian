// End-to-end API fixture; never uses an existing database.
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createServer } from 'node:net';
import { spawn } from 'node:child_process';
import {pathToFileURL} from 'node:url';
import { once } from 'node:events';
import { setTimeout as wait } from 'node:timers/promises';
import { hashPassword } from '../lib/server/auth-credentials.mjs';
import { query,closeDb } from '../lib/server/db.mjs';
delete process.env.DATABASE_URL;
process.env.XJ_LOCAL_DB='1';
process.env.XJ_DATA_DIR=await mkdtemp(join(tmpdir(),'xj-booking-http-'));
const password='correct test-only password';
for(const id of ['owner','guest','other','admin']) await query(
  'INSERT INTO users(id,email,display_name,password_hash) VALUES ($1,$2,$1,$3)',
  [id,id+'@example.test',await hashPassword(password)]);
await query("INSERT INTO kitchens(id,slug,title,status,creator_id,capacity,price_fen,modes) VALUES ('http-k','http-k','HTTP Kitchen','published','owner',3,9800,ARRAY['meal'])");
await query("INSERT INTO kitchen_members(kitchen_id,user_id,role) VALUES ('http-k','owner','owner')");
const {default:sharp}=await import('sharp');
const sample=await sharp({create:{width:4,height:4,channels:3,background:'#a72545'}}).webp().toBuffer();
for (const kind of ['kitchen','surroundings','ingredients','cooking','dish']) await query(
  "INSERT INTO kitchen_media(id,kitchen_id,kind,mime,bytes) VALUES ($1,'http-k',$1,'image/webp',$2)",[kind,sample]);
await query("INSERT INTO slots(id,kitchen_id,date_local,start_minute,capacity,reserved) VALUES ('old-slot','http-k', '2000-01-01', 720, 3,1)");
await query("INSERT INTO bookings(id,kitchen_id,slot_id,guest_id,mode,party,price_fen,status,idem_key) VALUES ('old-visit','http-k','old-slot','guest','meal',1,9800,'confirmed','old')");
await query("UPDATE users SET role='admin' WHERE id='admin'");
await query("INSERT INTO kitchens(id,slug,title,status,creator_id,modes) SELECT 'new'||n,'new'||n,'New '||n,'published','owner',ARRAY['meal'] FROM generate_series(1,101) n");
await query("INSERT INTO kitchen_media(id,kitchen_id,kind,mime,bytes) SELECT 'new'||n||m.kind,'new'||n,m.kind,m.mime,m.bytes FROM generate_series(1,101) n CROSS JOIN kitchen_media m WHERE m.kitchen_id='http-k'");
await query("INSERT INTO slots(id,kitchen_id,date_local,start_minute,capacity,reserved) VALUES ('legacy-slot','http-k','2000-01-02',720,3,1)");
await query("INSERT INTO bookings(id,kitchen_id,slot_id,guest_id,mode,party,price_fen,status,idem_key) VALUES ('self','http-k','legacy-slot','owner','meal',1,9800,'completed','self')");
await query("INSERT INTO reviews(id,booking_id,kitchen_id,guest_id,score,note) VALUES ('self','self','http-k','owner',5,'Legacy self review')");
await closeDb();
const probe=createServer();probe.listen(0,'127.0.0.1');await once(probe,'listening');
const port=probe.address().port;
await new Promise((resolve,reject)=>probe.close(e=>e?reject(e):resolve()));
const base='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','-p',String(port)],{
  env:{...process.env,SITE_URL:base,XJ_DEMO:'0',NEXT_TELEMETRY_DISABLED:'1'},stdio:['ignore','pipe','pipe']
});
let log='';
for(const stream of [server.stdout,server.stderr])stream.on('data',value=>log+=String(value));
async function call(path,status,{cookie,origin=base,method='GET',data}={}){
  const r=await fetch(base+path,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(data?{'Content-Type':'application/json'}:{}),Origin:origin},body:data?JSON.stringify(data):undefined});
  const raw=await r.text();
  assert.equal(r.status,status,method+' '+path+' '+raw);
  if((r.headers.get('content-type')||'').includes('application/json')){
    return {...JSON.parse(raw),cookie:r.headers.get('set-cookie')?.split(';',1)[0]};
  }
  return raw;
}
try{
  let ready=false;
  for(let retry=0;retry<50;retry++){
    try{if((await fetch(base+'/api/auth/session')).ok){ready=true;break;}}catch{}
    if(server.exitCode!==null)break;
    await wait(140);
  }
  assert.ok(ready,log);
  const [{cookie:owner},{cookie:guest},{cookie:other},{cookie:admin}]=await Promise.all(['owner','guest','other','admin'].map(id=>
    call('/api/auth/login',200,{method:'POST',data:{email:id+'@example.test',password}})));
  assert.ok(owner&&guest&&other&&admin);
  const search=await call('/kitchens?q=HTTP%20Kitchen',200);
  assert.match(search,/href="\/kitchens\/http-k/);
  await call('/api/favorites',200,{method:'PUT',cookie:guest,data:{id:'http-k',saved:true}});
  const saved=await call('/saved',200,{cookie:guest});
  assert.match(saved,/HTTP Kitchen/);
  await call('/api/bookings',401);
  await call('/api/bookings',403,{cookie:owner,method:'POST',data:{
    kitchenId:'http-k',slotId:'old-slot',party:1,mode:'meal',idempotencyKey:'own-visit'
  }});
  await call('/api/reviews',403,{cookie:guest,origin:'https://other.example',method:'POST',data:{bookingId:'old-visit',score:5,note:'test'}});
  await call('/api/reviews',409,{cookie:guest,method:'POST',data:{bookingId:'old-visit',score:5,note:'test'}});
  await call('/api/bookings',200,{cookie:owner,method:'PATCH',data:{bookingId:'old-visit',status:'completed'}});
  const review=await call('/api/reviews',200,{cookie:guest,method:'POST',data:{bookingId:'old-visit',score:5,note:'Public guest review 9481'}});
  const moderation='/api/review-moderation';
  assert.equal((await call(moderation+'?kitchen=http-k',200,{cookie:owner})).canManage,true);
  await call(moderation,403,{cookie:owner});
  await call(moderation,403,{cookie:other,method:'POST',data:{action:'reply',reviewId:review.id,note:'bad reply'}});
  await call(moderation,200,{cookie:owner,method:'POST',data:{action:'reply',reviewId:review.id,note:'Public owner reply 9283'}});
  await call(moderation,200,{cookie:owner,method:'POST',data:{action:'report',reviewId:review.id,note:'Private reason 4127'}});
  assert.equal((await call(moderation,200,{cookie:admin})).reports[0].reason,'Private reason 4127');
  const open=await call('/kitchens/http-k',200);
  assert.doesNotMatch(open,/Legacy self review/);
  assert.match(open,/Public guest review 9481/);
  assert.match(open,/Public owner reply 9283/);
  assert.doesNotMatch(open,/Private reason 4127/);
  await call(moderation,200,{cookie:admin,method:'POST',data:{action:'hide',reviewId:review.id}});
  const closed=await call('/kitchens/http-k',200);
  assert.doesNotMatch(closed,/Public guest review 9481|Public owner reply 9283|Private reason 4127/);
  await call(moderation,200,{cookie:admin,method:'POST',data:{action:'restore',reviewId:review.id}});
  assert.match(await call('/kitchens/http-k',200),/Public guest review 9481/);
  await call('/api/reviews',409,{cookie:guest,method:'POST',data:{bookingId:'old-visit',score:5,note:'duplicate'}});
  await call('/api/reviews',404,{cookie:other,method:'POST',data:{bookingId:'old-visit',score:4,note:'other'}});
  const details={kitchenId:'http-k',date:'2099-01-01',minute:661,capacity:3};
  await call('/api/slots',403,{cookie:guest,method:'POST',data:details});
  const slot=await call('/api/slots',200,{cookie:owner,method:'POST',data:details});
  assert.deepEqual((await call('/api/slots?kitchen=http-k',200)).slots,[{id:slot.id,date:details.date,minute:details.minute,remaining:3}]);
  const data={kitchenId:'http-k',slotId:slot.id,mode:'meal',party:2,idempotencyKey:'a-new-booking'};
  const first=await call('/api/bookings',200,{cookie:guest,method:'POST',data});
  const thread='/api/booking-messages?booking='+encodeURIComponent(first.id);
  await call(thread,404,{cookie:other});
  await call('/api/booking-messages',200,{cookie:guest,method:'POST',data:{bookingId:first.id,body:'Where should we meet?'}});
  const messages=await call(thread,200,{cookie:owner});
  assert.equal(messages.messages[0].body,'Where should we meet?');
  assert.equal(messages.messages[0].mine,false);
  assert.equal('sender_id' in messages.messages[0],false);
  const replay=await call('/api/bookings',200,{cookie:guest,method:'POST',data});
  assert.equal(first.id,replay.id);
  const second=await call('/api/bookings',200,{cookie:other,method:'POST',data});
  const change=(id,status,code,cookie)=>call('/api/bookings',code,{cookie,method:'PATCH',data:{bookingId:id,status}});
  await change(first.id,'confirmed',409,guest);
  await change(first.id,'confirmed',200,owner);
  await change(second.id,'confirmed',409,owner);
  await change(first.id,'cancelled',200,guest);
  await change(second.id,'confirmed',200,owner);
  assert.equal((await call('/api/slots?kitchen=http-k',200)).slots[0].remaining,1);
  assert.equal((await call('/api/bookings',200,{cookie:other})).guest[0].status,'confirmed');
  assert.equal((await call('/api/bookings',200,{cookie:owner})).managed.length,4);
  const inbox = (await call('/api/notifications',200,{cookie:other})).notifications;
  assert.deepEqual(inbox.map(n=>n.event),['confirmed','pending']);
  assert.equal(inbox.some(n=>n.is_host),false);
  await call('/api/notifications',404,{cookie:guest,method:'PATCH',data:{id:inbox[0].id}});
  await call('/api/notifications',200,{cookie:other,method:'PATCH',data:{id:inbox[0].id}});
  assert.ok((await call('/api/notifications',200,{cookie:other})).notifications[0].read_at);
  assert.equal((await call(thread,200,{cookie:owner})).canSend,false);
  await call('/api/booking-messages',409,{cookie:guest,method:'POST',data:{bookingId:first.id,body:'Follow-up after cancel'}});
  const reportPath='/api/host-stats?from=2099-01-01&to=2099-01-01';
  const report=await call(reportPath,200,{cookie:owner});
  assert.equal(report.rows[0].reserved_seats,2);
  assert.equal(report.rows[0].cancelled,1);
  assert.deepEqual((await call(reportPath,200,{cookie:other})).rows,[]);
  await call(reportPath+'&scope=admin',403,{cookie:guest});
  assert.match(await call(reportPath+'&format=csv',200,{cookie:owner}),/HTTP Kitchen/);
  const savedPage=await call('/api/favorites',200,{cookie:guest,method:'POST',data:{ids:['new1']}});
  assert.deepEqual(savedPage.items.map(k=>k.id),['http-k']);
  const local=await call('/api/favorites',200,{method:'POST',data:{ids:['new1','http-k']}});
  assert.equal(local.total,2);
  await call('/api/bookings?managed=0',400,{cookie:owner});
  await call('/api/slots?kitchen=http-k&page=-1',400);
  if(process.env.XJ_PLAYWRIGHT_PATH){
    const {chromium}=await import(pathToFileURL(process.env.XJ_PLAYWRIGHT_PATH).href);
    const browser=await chromium.launch({headless:true,executablePath:process.env.XJ_CHROME});
    try{
      const context=await browser.newContext({viewport:{width:390,height:844}});
      const [name,value]=guest.split('=');
      await context.addCookies([{name,value,url:base}]);
      const page=await context.newPage();
      page.setDefaultTimeout(8000);
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.goto(base+'/saved',{waitUntil:'networkidle'});
      await page.getByRole('heading',{name:'HTTP Kitchen',exact:true}).waitFor();
      await page.getByRole('button',{name:'取消收藏HTTP Kitchen'}).click();
      await page.getByText('还没有收藏的厨房').waitFor();
      await page.goto(base+'/kitchens?page=5',{waitUntil:'networkidle'});
      await page.getByRole('link',{name:'上一页',exact:true}).waitFor();
      await page.locator('.card-hit').filter({hasText:'HTTP Kitchen'}).click();
      await page.getByRole('link',{name:/返回厨房列表/}).click();
      await page.waitForURL(u=>u.pathname==='/kitchens'&&u.searchParams.get('page')==='5');
      await context.clearCookies();
      await page.goto(base+'/kitchens?q=HTTP',{waitUntil:'networkidle'});
      await page.getByRole('button',{name:'收藏HTTP Kitchen',exact:true}).click();
      await page.goto(base+'/saved',{waitUntil:'networkidle'});
      await page.getByRole('heading',{name:'HTTP Kitchen',exact:true}).waitFor();
      assert.deepEqual(errors,[]);
      console.log('Browser passed: account and local favourites, removal, page 5 and return state.');
    }finally{await browser.close();}
  }
  console.log('Booking HTTP passed: authenticated guest/owner, slot visibility, replay, oversell prevention, cancel, completion, single review and private moderation.');
} finally {
  if(server.exitCode===null){const ended=once(server,'exit');server.kill();await ended;}
}
