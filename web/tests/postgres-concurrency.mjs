// Run only with a disposable loopback PostgreSQL database named xj_test_*.
// XJ_PG_TEST_URL is deliberately separate from the application's DATABASE_URL.
import assert from 'node:assert/strict';
import {setTimeout as sleep} from 'node:timers/promises';
import pg from 'pg';

const url=new URL(process.env.XJ_PG_TEST_URL||'postgresql://invalid/invalid');
assert.ok(['postgres:','postgresql:'].includes(url.protocol),'PostgreSQL URL required');
assert.equal(url.hostname,'127.0.0.1','Use a dedicated loopback server');
assert.match(url.pathname,/^\/xj_test_[a-z0-9_]+$/,'Use a disposable xj_test_* database');
assert.ok(url.port&&url.username&&url.password,'Explicit port and credentials required');
url.searchParams.set('application_name','xj_booking_race');
process.env.DATABASE_URL=url.href;
const db=await import('../lib/server/db.mjs');
const booking=await import('../lib/server/booking.mjs');
const {readBookingMessages,sendBookingMessage}=await import('../lib/server/booking-messages.mjs');
const blocker=new pg.Client({connectionString:url.href,application_name:'xj_test_lock_holder'});
const observer=new pg.Client({connectionString:url.href,application_name:'xj_test_lock_observer'});
const owner={id:'owner',role:'user'};
const guests=[{id:'g1',role:'user'},{id:'g2',role:'user'}];

let inTxn=false;
let race;
try{
  await observer.connect();
  const fresh=await observer.query("SELECT count(*)::int AS n FROM pg_tables WHERE schemaname='public'");
  assert.equal(fresh.rows[0].n,0,'Refusing a database that already has application tables');
  await db.migrate();
  await db.migrate();
  const history=await observer.query('SELECT version,checksum FROM xj_schema_migrations ORDER BY version');
  assert.deepEqual(history.rows.map(row=>row.version),['001','002','003','004','005'],'Applying twice must record each migration once');
  for(const row of history.rows)assert.match(row.checksum,/^[a-f0-9]{64}$/);
  const version=await observer.query("SELECT current_setting('server_version') AS version,inet_server_addr()::text AS address");
  assert.equal(version.rows[0].address,'127.0.0.1/32','Expected a real local PostgreSQL TCP connection');
  for(const actor of [owner,...guests]) await db.query(
    'INSERT INTO users(id,email,display_name,password_hash) VALUES ($1,$2,$1,$3)',
    [actor.id,actor.id+'@example.test','not-a-login']);
  await db.query("INSERT INTO kitchens(id,slug,title,status,creator_id,capacity,price_fen,modes) VALUES ('k','race-kitchen','Race Kitchen','published','owner',3,9800,ARRAY['meal'])");
  await db.query("INSERT INTO kitchen_members(kitchen_id,user_id,role) VALUES ('k','owner','owner')");
  const slot=await booking.createSlot(owner,{kitchenId:'k',date:'2099-07-01',minute:720,capacity:3});
  const body={kitchenId:'k',slotId:slot.id,mode:'meal',party:2,idempotencyKey:'replay'};
  const duplicates=await Promise.all([booking.createBooking(guests[0],body),booking.createBooking(guests[0],body)]);
  assert.equal(duplicates[0].id,duplicates[1].id);
  const first=duplicates[0];
  const second=await booking.createBooking(guests[1],body);
  const entries=[first,second];
  // The original slot is now larger than the republished kitchen.
  await db.query('UPDATE slots SET capacity=6 WHERE id=$1',[slot.id]);

  // Keep the row locked on an independent database connection until both application
  // transactions actually attempt their guarded slot UPDATE from separate backends.
  await blocker.connect();
  await blocker.query('BEGIN');
  inTxn=true;
  await blocker.query('SELECT id FROM slots WHERE id=$1 FOR UPDATE',[slot.id]);
  race=Promise.allSettled(entries.map(x=>booking.updateBooking(owner,{bookingId:x.id,status:'confirmed'})));
  let pids=[];
  try {
    for(let i=0;i<60;i++){
      const r=await observer.query(
        "SELECT pid FROM pg_stat_activity WHERE application_name='xj_booking_race' AND wait_event_type='Lock' AND query LIKE 'UPDATE slots SET reserved=reserved+%'");
      pids=r.rows.map(x=>x.pid);
      if(new Set(pids).size===2) break;
      await sleep(75);
    }
    assert.equal(new Set(pids).size,2,'Both confirmations must demonstrably wait on the same slot on separate DB backends');
  }finally{await blocker.query('ROLLBACK');inTxn=false;}
  const outcome=await race;
  assert.equal(outcome.filter(item=>item.status==='fulfilled').length,1);
  const winner=outcome.findIndex(item=>item.status==='fulfilled');
  assert.equal(outcome[1-winner].reason?.status,409);
  const stored=await observer.query('SELECT reserved,capacity FROM slots WHERE id=$1',[slot.id]);
  assert.deepEqual(stored.rows[0],{reserved:2,capacity:6});
  await Promise.all([1,2].map(()=>booking.updateBooking(guests[winner],{bookingId:entries[winner].id,status:'cancelled'})));
  assert.equal((await booking.readPublicSlots('k'))[0].remaining,3,'Repeated cancellation releases once');
  const active=entries[1-winner].id;
  const visitingGuest=guests[1-winner];
  await booking.updateBooking(owner,{bookingId:active,status:'confirmed'});
  await sendBookingMessage(visitingGuest,{bookingId:active,body:'Guest message'});
  await sendBookingMessage(owner,{bookingId:active,body:'Owner reply'});
  assert.deepEqual((await readBookingMessages(visitingGuest,active)).messages.map(x=>[x.body,x.mine]),[['Guest message',true],['Owner reply',false]]);
  await assert.rejects(readBookingMessages(guests[winner],active),e=>e.status===404);
  await db.query("UPDATE slots SET date_local='2000-01-01' WHERE id=$1",[slot.id]);
  await booking.updateBooking(owner,{bookingId:entries[1-winner].id,status:'completed'});
  const reviewBody={bookingId:entries[1-winner].id,score:5,note:'Verified real PostgreSQL'};
  const reviews=await Promise.allSettled([1,2].map(()=>booking.createReview(guests[1-winner],reviewBody)));
  assert.equal(reviews.filter(x=>x.status==='fulfilled').length,1);
  assert.equal(reviews.find(x=>x.status==='rejected')?.reason?.status,409);
  assert.equal((await observer.query('SELECT count(*)::int AS n FROM reviews')).rows[0].n,1);
  const {recordRateHit}=await import('../lib/server/rate-limit.mjs');
  const epoch=Number((await observer.query('SELECT extract(epoch FROM clock_timestamp()) AS epoch')).rows[0].epoch);
  const length=[3600,3599,3593].find(n=>n-epoch%n>10);
  assert.ok(length,'Need sufficient time remaining in a fixed window');
  const quota=await Promise.all(Array.from({length:8},()=>recordRateHit('race-limit:global',length,3)));
  assert.equal(quota.filter(x=>x.allowed).length,3);
  assert.ok(quota.filter(x=>!x.allowed).every(x=>x.retryAfter>0&&x.retryAfter<=length));
  assert.deepEqual((await observer.query("SELECT hits FROM write_rate_limits WHERE bucket='race-limit:global'")).rows,[{hits:3}]);
  const spare=await booking.createSlot(owner,{kitchenId:'k',date:'2099-07-02',minute:720,capacity:3});
  process.env.XJ_PENDING_LIMIT='1';
  const competing=await Promise.allSettled([1,2,3].map(n=>booking.createBooking(guests[0],{
    ...body,slotId:spare.id,idempotencyKey:'quota-'+n
  })));
  assert.equal(competing.filter(x=>x.status==='fulfilled').length,1);
  assert.equal(competing.filter(x=>x.reason?.status===429).length,2);
  const {chargeUpload}=await import('../lib/server/rate-limit.mjs');
  process.env.XJ_UPLOAD_HOURLY_BYTES='100';
  process.env.XJ_UPLOAD_HOURLY_FILES='3';
  const uploads=await Promise.all(Array.from({length:6},()=>chargeUpload(owner.id,45)));
  assert.equal(uploads.filter(retry=>retry===0).length,2);
  assert.deepEqual((await db.query('SELECT files,bytes::int AS bytes FROM upload_usage')).rows,[{files:2,bytes:90}]);
  console.log('Concurrent confirmations after capacity reduction, pending and upload quotas passed.');
  console.log('PostgreSQL '+version.rows[0].version+' passed: migrations 001–005, distinct blocked backend PIDs, atomic reservation and rate limits, idempotent booking/cancel, rebooking, private messaging, and unique completed review.');
}finally{
  if(inTxn)await blocker.query('ROLLBACK').catch(()=>{});
  if(race)await race;
  await blocker.end().catch(()=>{});
  await observer.end().catch(()=>{});
  await db.closeDb();
}
