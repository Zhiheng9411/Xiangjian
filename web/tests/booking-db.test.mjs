import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
process.env.XJ_LOCAL_DB='1';
process.env.XJ_DATA_DIR=await mkdtemp(join(tmpdir(),'xj-bookings-test-'));
delete process.env.DATABASE_URL;
const {query,closeDb}=await import('../lib/server/db.mjs');
const booking=await import('../lib/server/booking.mjs');
const owner={id:'owner',role:'user'};
const guest={id:'guest-a',role:'user'};
const other={id:'guest-b',role:'user'};

test('local database: booking permissions, capacity contention, cancellation and review eligibility',async(t)=>{
  t.after(closeDb);
  for(const actor of [owner,guest,other]) await query(
    'INSERT INTO users(id,email,display_name,password_hash) VALUES ($1,$2,$1,$3)',
    [actor.id,actor.id+'@example.test','not-a-password']);
  await query("INSERT INTO kitchens(id,slug,title,status,creator_id,capacity,price_fen,modes) VALUES ('test','kitchen','Example','published','owner',3,9800,ARRAY['meal'])");
  await query("INSERT INTO kitchen_members(kitchen_id,user_id,role) VALUES ('test','owner','owner')");
  await assert.rejects(booking.createSlot(other,{kitchenId:'test',date:'2099-02-28',minute:720,capacity:3}),e=>e.status===403);
  const slot=await booking.createSlot(owner,{kitchenId:'test',date:'2099-02-28',minute:720,capacity:3});
  assert.deepEqual(await booking.readPublicSlots('test'),[{id:slot.id,date:'2099-02-28',minute:720,remaining:3}]);
  await assert.rejects(booking.createBooking(guest,{kitchenId:'test',slotId:slot.id,mode:'cooking',party:2,idempotencyKey:'bad'}),e=>e.status===400);
  const req={kitchenId:'test',slotId:slot.id,mode:'meal',party:2,idempotencyKey:'once'};
  const a=await booking.createBooking(guest,req);
  assert.deepEqual(await booking.createBooking(guest,req),a);
  await assert.rejects(booking.createBooking(guest,{...req,party:1}),e=>e.status===409);
  const b=await booking.createBooking(other,req);
  const access=(await booking.readTrips(owner));
  assert.equal(access.managed.length,2);
  assert.equal(access.slots.at(0).reserved,0);
  await assert.rejects(booking.createReview(guest,{bookingId:a.id,score:5,note:'提前发布'}),e=>e.status===409);
  const outcomes=await Promise.allSettled([
    booking.updateBooking(owner,{bookingId:a.id,status:'confirmed'}),
    booking.updateBooking(owner,{bookingId:b.id,status:'confirmed'}),
  ]);
  assert.equal(outcomes.filter(o=>o.status==='fulfilled').length,1);
  const [confirmed,confirmedGuest,pending]=outcomes[0].status==='fulfilled'?[a,guest,b]:[b,other,a];
  await assert.rejects(booking.updateBooking(owner,{bookingId:confirmed.id,status:'completed'}),e=>e.status===409);
  await booking.updateBooking(confirmedGuest,{bookingId:confirmed.id,status:'cancelled'});
  assert.equal((await booking.readPublicSlots('test'))[0].remaining,3);
  await booking.updateBooking(owner,{bookingId:pending.id,status:'confirmed'});
  await query("UPDATE slots SET date_local='2000-12-31' WHERE id=$1",[slot.id]);
  await booking.updateBooking(owner,{bookingId:pending.id,status:'completed'});
  const pendingGuest=confirmedGuest===guest?other:guest;
  await assert.rejects(booking.createReview(confirmedGuest,{bookingId:pending.id,score:4,note:'不能代写'}),e=>e.status===404);
  await booking.createReview(pendingGuest,{bookingId:pending.id,score:4,note:'完成后评价'});
  await assert.rejects(booking.createReview(pendingGuest,{bookingId:pending.id,score:4,note:'重复评价'}),e=>e.status===409);
  const rows=await query('SELECT score,note FROM reviews WHERE booking_id=$1',[pending.id]);
  assert.deepEqual(rows.rows,[{score:4,note:'完成后评价'}]);
});
