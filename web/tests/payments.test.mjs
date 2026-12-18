import test,{after,before} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

delete process.env.DATABASE_URL;
process.env.XJ_LOCAL_DB='1';
process.env.XJ_DATA_DIR=await mkdtemp(join(tmpdir(),'xj-payments-'));
process.env.XJ_PAYMENT_ENABLED='1';
process.env.XJ_PAYMENT_MOCK='1';
process.env.NODE_ENV='test';

const {query,closeDb}=await import('../lib/server/db.mjs');
const {createBooking,updateBooking}=await import('../lib/server/booking.mjs');
const {
  depositAmountFen,createDepositOrder,mockPayDeposit,closeExpiredDeposits,
  getBookingPayment,updateKitchenDepositPolicy,
}=await import('../lib/server/payments.mjs');
const {platformStats}=await import('../lib/server/platform-stats.mjs');

const owner={id:'pay-owner',role:'admin'};
const guest={id:'pay-guest',role:'user'};
let seq=0;

async function makeSlot(id,date='2099-08-01',minute=720){
  await query(
    "INSERT INTO slots(id,kitchen_id,date_local,start_minute,capacity,reserved) VALUES ($1,'pay-k',$2,$3,6,0)",
    [id,date,minute]);
}

async function paidBooking({slot='pay-slot-1',party=1,key}={}){
  const idem=key||('pay-key-'+(++seq));
  const booking=await createBooking(guest,{kitchenId:'pay-k',slotId:slot,mode:'meal',party,idempotencyKey:idem});
  const order=await createDepositOrder(booking.id);
  await mockPayDeposit(guest,booking.id);
  return {booking,order};
}

before(async()=>{
  await query("INSERT INTO users(id,email,display_name,password_hash,role) VALUES ('pay-owner','pay-owner@example.test','Owner','x','admin')");
  await query("INSERT INTO users(id,email,display_name,password_hash) VALUES ('pay-guest','pay-guest@example.test','Guest','x')");
  await query(`INSERT INTO kitchens(id,slug,title,status,creator_id,capacity,price_fen,modes,deposit_mode,deposit_value)
    VALUES ('pay-k','pay-k','Pay Kitchen','published','pay-owner',6,6800,ARRAY['meal'],'percent',3000)`);
  await query("INSERT INTO kitchen_members(kitchen_id,user_id,role) VALUES ('pay-k','pay-owner','owner')");
  await makeSlot('pay-slot-1','2099-08-01',720);
  await makeSlot('pay-slot-2','2099-08-01',780);
  await makeSlot('pay-slot-3','2099-08-01',840);
  await makeSlot('pay-slot-4','2099-08-01',900);
  await makeSlot('pay-slot-5','2099-08-01',960);
});

after(async()=>{await closeDb();});

test('deposit calculation supports percent, fixed and no deposit',()=>{
  assert.equal(depositAmountFen({price_fen:6800,deposit_mode:'percent',deposit_value:3000}),2040);
  assert.equal(depositAmountFen({price_fen:6800,deposit_mode:'fixed',deposit_value:1200}),1200);
  assert.equal(depositAmountFen({price_fen:6800,deposit_mode:'none',deposit_value:0}),0);
  assert.equal(depositAmountFen({price_fen:500,deposit_mode:'fixed',deposit_value:900}),500);
});

test('paid deposit allows host confirmation and records escrow ledger',async()=>{
  const {booking,order}=await paidBooking({slot:'pay-slot-1'});
  assert.equal(order.amountFen,2040);
  const payment=await getBookingPayment(guest,booking.id);
  assert.equal(payment.status,'paid');
  assert.equal(payment.settlementStatus,'held');
  const confirmed=await updateBooking(owner,{bookingId:booking.id,status:'confirmed'});
  assert.equal(confirmed.status,'confirmed');
  const reserved=(await query("SELECT reserved FROM slots WHERE id='pay-slot-1'")).rows[0].reserved;
  assert.equal(reserved,1);
  const ledger=(await query("SELECT kind,amount_fen FROM payment_ledger WHERE booking_id=$1 ORDER BY created_at",[booking.id])).rows;
  assert.deepEqual(ledger.map(r=>[r.kind,r.amount_fen]),[['charge',2040]]);
});

test('unpaid deposit blocks host confirmation and timeout closes without refund',async()=>{
  const booking=await createBooking(guest,{kitchenId:'pay-k',slotId:'pay-slot-2',mode:'meal',party:1,idempotencyKey:'unpaid-block'});
  await createDepositOrder(booking.id);
  await assert.rejects(updateBooking(owner,{bookingId:booking.id,status:'confirmed'}),/尚未完成定金/);
  await query("UPDATE payment_orders SET created_at=now()-interval '31 minute', expires_at=now()-interval '1 minute' WHERE booking_id=$1",[booking.id]);
  const closed=await closeExpiredDeposits({bookingId:booking.id});
  assert.deepEqual(closed,[booking.id]);
  const row=(await query('SELECT status,payment_status FROM bookings WHERE id=$1',[booking.id])).rows[0];
  assert.equal(row.status,'expired');
  assert.equal(row.payment_status,'closed');
  const refunds=(await query('SELECT count(*)::int n FROM payment_refunds WHERE booking_id=$1',[booking.id])).rows[0].n;
  assert.equal(refunds,0);
});

test('host rejection and guest cancellation before confirmation refund deposit',async()=>{
  const rejected=await paidBooking({slot:'pay-slot-3',key:'reject-paid'});
  await updateBooking(owner,{bookingId:rejected.booking.id,status:'rejected'});
  const rejectOrder=(await query('SELECT status,refunded_fen,settlement_status FROM payment_orders WHERE booking_id=$1',[rejected.booking.id])).rows[0];
  assert.equal(rejectOrder.status,'refunded');
  assert.equal(rejectOrder.refunded_fen,2040);
  assert.equal(rejectOrder.settlement_status,'refunded');

  const cancelled=await paidBooking({slot:'pay-slot-4',key:'cancel-pending-paid'});
  await updateBooking(guest,{bookingId:cancelled.booking.id,status:'cancelled'});
  const cancelOrder=(await query('SELECT status,refunded_fen FROM payment_orders WHERE booking_id=$1',[cancelled.booking.id])).rows[0];
  assert.equal(cancelOrder.status,'refunded');
  assert.equal(cancelOrder.refunded_fen,2040);
});

test('late guest cancellation retains deposit instead of refunding',async()=>{
  const {booking}=await paidBooking({slot:'pay-slot-5',key:'late-cancel'});
  await updateBooking(owner,{bookingId:booking.id,status:'confirmed'});
  await query(`UPDATE slots SET
    date_local=(clock_timestamp() AT TIME ZONE 'Asia/Shanghai'+interval '2 hour')::date,
    start_minute=EXTRACT(HOUR FROM clock_timestamp() AT TIME ZONE 'Asia/Shanghai'+interval '2 hour')::int*60
      +EXTRACT(MINUTE FROM clock_timestamp() AT TIME ZONE 'Asia/Shanghai'+interval '2 hour')::int
    WHERE id='pay-slot-5'`);
  await updateBooking(guest,{bookingId:booking.id,status:'cancelled'});
  const order=(await query('SELECT status,refunded_fen,settlement_status FROM payment_orders WHERE booking_id=$1',[booking.id])).rows[0];
  assert.equal(order.refunded_fen,0);
  assert.equal(order.settlement_status,'retained');
  const fee=(await query("SELECT amount_fen FROM payment_ledger WHERE booking_id=$1 AND kind='cancellation_fee'",[booking.id])).rows[0];
  assert.equal(fee.amount_fen,2040);
});

test('completion records 10 percent platform fee and owner settleable amount',async()=>{
  const {booking}=await paidBooking({slot:'pay-slot-1',party:1,key:'complete-fee'});
  // Slot 1 already has a confirmed booking; capacity remains available for this second seat.
  await updateBooking(owner,{bookingId:booking.id,status:'confirmed'});
  await query(`UPDATE slots SET
    date_local=(clock_timestamp() AT TIME ZONE 'Asia/Shanghai'-interval '2 hour')::date,
    start_minute=EXTRACT(HOUR FROM clock_timestamp() AT TIME ZONE 'Asia/Shanghai'-interval '2 hour')::int*60
      +EXTRACT(MINUTE FROM clock_timestamp() AT TIME ZONE 'Asia/Shanghai'-interval '2 hour')::int
    WHERE id='pay-slot-1'`);
  await updateBooking(owner,{bookingId:booking.id,status:'completed'});
  const order=(await query('SELECT platform_fee_fen,settlement_status FROM payment_orders WHERE booking_id=$1',[booking.id])).rows[0];
  assert.equal(order.platform_fee_fen,204);
  assert.equal(order.settlement_status,'settleable');
  const ledger=(await query("SELECT kind,amount_fen FROM payment_ledger WHERE booking_id=$1 AND kind IN ('platform_fee','owner_settled') ORDER BY kind",[booking.id])).rows;
  assert.deepEqual(ledger.map(r=>[r.kind,r.amount_fen]),[['owner_settled',1836],['platform_fee',204]]);
});

test('deposit policy authorization and validation',async()=>{
  await assert.rejects(updateKitchenDepositPolicy(guest,'pay-k',{depositMode:'fixed',depositValue:100}),{status:403});
  const policy=await updateKitchenDepositPolicy(owner,'pay-k',{depositMode:'fixed',depositValue:1200});
  assert.deepEqual(policy,{deposit_mode:'fixed',deposit_value:1200});
  await assert.rejects(updateKitchenDepositPolicy(owner,'pay-k',{depositMode:'percent',depositValue:12000}),{status:400});
});

test('platform stats require admin and expose payment totals',async()=>{
  await assert.rejects(platformStats(guest,{}),{status:403});
  const stats=await platformStats(owner,{});
  assert.equal(stats.bookings.total>=6,true);
  assert.equal(stats.payments.grossPaidFen>=2040*5,true);
  assert.equal(stats.payments.refundedFen,4080);
  assert.equal(stats.payments.platformFeeFen,204);
  assert.equal(stats.payments.cancellationFeeFen,2040);
});
