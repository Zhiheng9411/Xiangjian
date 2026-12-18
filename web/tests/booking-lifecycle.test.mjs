import test,{after,before} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import sharp from 'sharp';
import {query,closeDb} from '../lib/server/db.mjs';
import {createBooking,createReview,publicSlotPage,readPublicSlots,readTrips,updateBooking} from '../lib/server/booking.mjs';
import {moveKitchen,updateKitchen,uploadMedia} from '../lib/server/owner.mjs';
import {readBookingMessages,sendBookingMessage} from '../lib/server/booking-messages.mjs';
import {hostStats} from '../lib/server/host-stats.mjs';
import {moderateReview} from '../lib/server/review-moderation.mjs';

delete process.env.DATABASE_URL;
process.env.XJ_LOCAL_DB='1';
process.env.XJ_DATA_DIR=await mkdtemp(join(tmpdir(),'xj-lifecycle-'));
const owner={id:'host',role:'user'},guest={id:'visitor',role:'user'},admin={id:'admin',role:'admin'};
const draft={title:'Farm',area:'Village',province:'CN-SC',intro:'Welcome',priceFen:8000,capacity:3};
before(async()=>{
  for(const a of [owner,guest,admin])await query('INSERT INTO users(id,email,display_name,password_hash,role) VALUES ($1,$2,$1,$3,$4)',[a.id,a.id+'@example.test','unused',a.role]);
});
after(closeDb);
async function kitchen(id){
  await query("INSERT INTO kitchens(id,slug,title,status,creator_id,capacity,modes) VALUES ($1,$1,'Farm','published','host',6,ARRAY['meal'])",[id]);
  await query("INSERT INTO kitchen_members VALUES ($1,'host','owner')",[id]);
  await query("INSERT INTO slots(id,kitchen_id,date_local,start_minute,capacity) VALUES ($1,$1,'2099-05-01',720,6)",[id]);
  return {kitchenId:id,slotId:id,mode:'meal',party:3,idempotencyKey:id};
}
const change=(booking,status)=>updateBooking(owner,{bookingId:booking.id,status});
test('republishing a smaller kitchen caps cumulative seats and preserves confirmed visits',async()=>{
  const input=await kitchen('reduce');
  const first=await createBooking(guest,input);
  const next=await createBooking(guest,{...input,idempotencyKey:'second'});
  await query("INSERT INTO kitchen_media SELECT kind,'reduce',kind,'image/webp',decode('01','hex'),now() FROM unnest(ARRAY['kitchen','surroundings','ingredients','cooking','dish']) AS kind");
  await moveKitchen(admin,'reduce','unpublish');
  await updateKitchen(owner,'reduce',draft);
  await moveKitchen(owner,'reduce','submit');
  await moveKitchen(admin,'reduce','publish',{modes:['meal']});
  assert.equal((await readPublicSlots('reduce'))[0].remaining,3);
  const [report]=await hostStats(owner,{from:'2099-05-01',to:'2099-05-01'});
  assert.equal(report.max_seats,3);
  await change(first,'confirmed');
  await assert.rejects(change(next,'confirmed'),{status:409});
  assert.deepEqual(await readPublicSlots('reduce'),[]);
  await assert.rejects(createBooking(guest,{...input,idempotencyKey:'third'}),{status:409});
  await moveKitchen(admin,'reduce','unpublish');
  await assert.rejects(updateKitchen(owner,'reduce',{...draft,capacity:2}),{status:409});
  await change(first,'cancelled');
  await updateKitchen(owner,'reduce',{...draft,capacity:2});
});
test('a kitchen owner cannot book their own kitchen',async()=>{
  const input=await kitchen('self');
  await assert.rejects(createBooking(owner,input),{status:403});
});
test('claiming after a visit prevents a self review',async()=>{
  const b=await createBooking(guest,await kitchen('claimed'));
  await change(b,'confirmed');
  await query("UPDATE slots SET date_local='2000-01-01' WHERE id='claimed'");
  await change(b,'completed');
  await query("INSERT INTO kitchen_members VALUES ('claimed','visitor','owner')");
  await assert.rejects(createReview(guest,{bookingId:b.id,score:5,note:'self'}),{status:403});
});
test('expired pending bookings close messages and notify each participant once',async()=>{
  const b=await createBooking(guest,await kitchen('late'));
  await query("UPDATE slots SET date_local='2000-01-01' WHERE id='late'");
  assert.equal((await readBookingMessages(guest,b.id)).canSend,false);
  await assert.rejects(sendBookingMessage(owner,{bookingId:b.id,body:'late'}),{status:409});
  await assert.rejects(change(b,'confirmed'),{status:409});
  await assert.rejects(change(b,'rejected'),{status:409});
  const trips=await readTrips(guest);
  assert.equal(trips.guest.find(x=>x.id===b.id).status,'expired');
  assert.equal((await query("SELECT count(*)::int n FROM notifications WHERE booking_id=$1 AND event='expired'",[b.id])).rows[0].n,2);
});
test('new history cannot displace an active trip on either side',async()=>{
  const b=await createBooking(guest,await kitchen('past'));
  await change(b,'confirmed');
  await query("INSERT INTO bookings(id,kitchen_id,slot_id,guest_id,mode,party,price_fen,status,idem_key) SELECT 'log'||g,'past','past','visitor','meal',1,1,'cancelled','log'||g FROM generate_series(1,105) g");
  for(const [a,key] of [[guest,'guest'],[owner,'managed']]){
    const page=await readTrips(a);
    assert.ok(page[key].some(x=>x.id===b.id));
    assert.ok(page.more[key]);
    const next=await readTrips(a,{[key]:2});
    assert.ok(next[key].length);
    assert.ok(!page[key].some(x=>next[key].some(y=>x.id===y.id)));
  }
});
test('admin moderation and second owner cannot overwrite a signed reply',async()=>{
  const b=await createBooking(guest,await kitchen('reply'));
  await change(b,'confirmed');
  await query("UPDATE slots SET date_local='2000-01-01' WHERE id='reply'");
  await change(b,'completed');
  const review=await createReview(guest,{bookingId:b.id,score:4,note:'Visit'});
  const reply={action:'reply',reviewId:review.id,note:'Thanks'};
  await moderateReview(owner,reply);
  await assert.rejects(moderateReview(admin,reply),{status:403});
  await query("INSERT INTO kitchen_members VALUES ('reply','admin','owner')");
  await assert.rejects(moderateReview(admin,{...reply,note:'other'}),{status:403});
  await moderateReview(owner,{...reply,note:'revised'});
  await moderateReview(admin,{action:'hide',reviewId:review.id});
});
test('pending quota allows replay and a new request after cancellation',async t=>{
  process.env.XJ_PENDING_LIMIT='1';
  t.after(()=>{delete process.env.XJ_PENDING_LIMIT;});
  const input=await kitchen('quota');
  const first=await createBooking(admin,input);
  assert.equal((await createBooking(admin,input)).id,first.id);
  const other={...input,idempotencyKey:'other'};
  await assert.rejects(createBooking(admin,other),{status:429});
  await change(first,'cancelled');
  await createBooking(admin,other);
});
test('upload quotas count bytes and files across kitchens for the same account',async t=>{
  await kitchen('media');
  await moveKitchen(admin,'media','unpublish');
  const file=new Blob([await sharp({create:{width:4,height:4,channels:3,background:'#ffffff'}}).png().toBuffer()],{type:'image/png'});
  process.env.XJ_UPLOAD_HOURLY_BYTES=String(file.size);
  process.env.XJ_UPLOAD_HOURLY_FILES='2';
  t.after(()=>{delete process.env.XJ_UPLOAD_HOURLY_BYTES;delete process.env.XJ_UPLOAD_HOURLY_FILES;});
  await uploadMedia(owner,'media','dish',file);
  await kitchen('othermedia');
  await moveKitchen(admin,'othermedia','unpublish');
  await assert.rejects(uploadMedia(owner,'othermedia','dish',file),{status:429});
  process.env.XJ_UPLOAD_HOURLY_BYTES='100000';
  await uploadMedia(owner,'media','dish',file);
  await assert.rejects(uploadMedia(owner,'media','dish',file),{status:429});
  await uploadMedia(admin,'media','dish',file);
});

test('visitors and hosts can page through more than 60 slots',async()=>{
  await kitchen('calendar');
  await query("INSERT INTO slots(id,kitchen_id,date_local,start_minute,capacity) SELECT 'cal'||n,'calendar','2098-04-02',n,4 FROM generate_series(1,60) n");
  const first=await publicSlotPage('calendar',1);
  const last=await publicSlotPage('calendar',2);
  assert.equal(first.slots.length,60);
  assert.equal(first.more,true);
  assert.deepEqual(last,{more:false,slots:[{id:'calendar',date:'2099-05-01',minute:720,remaining:6}]});
  assert.equal((await readTrips(owner,{slots:2})).slots[0].id,'cal21');
});
