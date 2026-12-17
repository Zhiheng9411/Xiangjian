import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
process.env.XJ_LOCAL_DB='1';
process.env.XJ_DATA_DIR=await mkdtemp(join(tmpdir(),'xj-booking-msg-'));
delete process.env.DATABASE_URL;
const {query,closeDb}=await import('../lib/server/db.mjs');
const {readBookingMessages,sendBookingMessage}=await import('../lib/server/booking-messages.mjs');
const guest={id:'guest',role:'user'};
const owner={id:'owner',role:'user'};
const unrelated={id:'unrelated',role:'user'};
const admin={id:'admin',role:'admin'};
test('private messages belong to this booking and cannot be sent after closure',async t=>{
  t.after(closeDb);
  for(const actor of [guest,owner,unrelated,admin])await query(
    'INSERT INTO users(id,email,display_name,password_hash,role) VALUES ($1,$2,$1,$3,$4)',
    [actor.id,actor.id+'@example.test','no-password',actor.role]);
  for(const id of ['k','other']){
    await query('INSERT INTO kitchens(id,slug,title,status,creator_id) VALUES ($1,$1,$1,\'published\',$2)',[id,owner.id]);
  }
  await query("INSERT INTO kitchen_members(kitchen_id,user_id,role) VALUES ('k','owner','owner'),('other','unrelated','owner')");
  await query("INSERT INTO slots(id,kitchen_id,date_local,start_minute,capacity) VALUES ('s','k','2099-07-01',720,4)");
  await query("INSERT INTO bookings(id,kitchen_id,slot_id,guest_id,mode,party,price_fen,status,idem_key) VALUES ('b','k','s','guest','meal',2,9800,'pending','new')");
  for(const actor of [unrelated,admin]){
    await assert.rejects(readBookingMessages(actor,'b'),e=>e.status===404);
    await assert.rejects(sendBookingMessage(actor,{bookingId:'b',body:'no'}),e=>e.status===404);
  }
  await assert.rejects(sendBookingMessage(guest,{bookingId:'b',body:'   '}),e=>e.status===400);
  await assert.rejects(sendBookingMessage(guest,{bookingId:'b',body:'x'.repeat(1001)}),e=>e.status===400);
  await sendBookingMessage(guest,{bookingId:'b',body:'  Where do we meet?   '});
  await sendBookingMessage(owner,{bookingId:'b',body:'At the village gate.'});
  const seen=await readBookingMessages(guest,'b');
  assert.equal(seen.canSend,true);
  assert.deepEqual(seen.messages.map(m=>[m.body,m.mine]),[['Where do we meet?',true],['At the village gate.',false]]);
  assert.equal(Object.hasOwn(seen.messages[0],'sender_id'),false);
  assert.equal(Object.hasOwn(seen.messages[0],'email'),false);
  await query("UPDATE bookings SET status='completed' WHERE id='b'");
  await assert.rejects(sendBookingMessage(owner,{bookingId:'b',body:'After closing'}),e=>e.status===409);
  assert.equal((await readBookingMessages(owner,'b')).canSend,false);
  assert.equal((await readBookingMessages(owner,'b')).messages.length,2);
});
