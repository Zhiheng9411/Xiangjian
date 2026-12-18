import {randomUUID} from 'node:crypto';
import {query, transaction} from './db.mjs';
import {HttpError} from './http.mjs';

const MAX_FEN=99999999;

export function paymentsEnabled(){
  return process.env.XJ_PAYMENT_ENABLED==='1';
}

// The mock provider is intentionally unavailable in production builds.
export function mockPaymentsEnabled(){
  return paymentsEnabled()
    && (process.env.XJ_PAYMENT_PROVIDER||'mock')==='mock'
    && process.env.XJ_PAYMENT_MOCK==='1'
    && process.env.NODE_ENV!=='production';
}

function positiveInt(name,value,fallback,max){
  const n=Number(value);
  if(!Number.isSafeInteger(n)||n<1||n>max)return fallback;
  return n;
}

export function depositMinutes(){
  return positiveInt('XJ_DEPOSIT_MINUTES',process.env.XJ_DEPOSIT_MINUTES,30,1440);
}
export function freeCancelHours(){
  return positiveInt('XJ_GUEST_FREE_CANCEL_HOURS',process.env.XJ_GUEST_FREE_CANCEL_HOURS,24,24*30);
}
export function platformFeeBps(){
  return positiveInt('XJ_PLATFORM_FEE_BPS',process.env.XJ_PLATFORM_FEE_BPS,1000,10000);
}

export function depositAmountFen(kitchen){
  const price=Number(kitchen?.price_fen);
  if(!Number.isSafeInteger(price)||price<=0)return 0;
  const mode=kitchen?.deposit_mode||'percent';
  const value=Number(kitchen?.deposit_value??3000);
  let amount=0;
  if(mode==='fixed')amount=value;
  else if(mode==='percent')amount=Math.round(price*value/10000);
  return Math.max(0,Math.min(price,amount));
}

export function normalizeDepositPolicy(input={}){
  const mode=input.depositMode??input.deposit_mode;
  if(!['none','fixed','percent'].includes(mode))throw new HttpError(400,'定金方式无效。');
  if(mode==='none')return {deposit_mode:'none',deposit_value:0};
  const raw=input.depositValue??input.deposit_value;
  const value=Number(raw);
  if(!Number.isSafeInteger(value))throw new HttpError(400,'定金数值必须是整数。');
  if(mode==='fixed'&&(value<1||value>9999999))throw new HttpError(400,'固定定金金额无效。');
  if(mode==='percent'&&(value<1||value>10000))throw new HttpError(400,'定金比例无效。');
  return {deposit_mode:mode,deposit_value:value};
}

function orderNo(){
  return 'XJ'+Date.now().toString(36).toUpperCase()+randomUUID().replace(/-/g,'').slice(0,10).toUpperCase();
}

function paymentDto(row,actorId=null){
  if(!row)return null;
  return {
    id:row.id,
    orderNo:row.order_no,
    bookingId:row.booking_id,
    amountFen:row.amount_fen,
    refundedFen:row.refunded_fen,
    status:row.status,
    settlementStatus:row.settlement_status,
    expiresAt:row.expires_at?new Date(row.expires_at).toISOString():null,
    paidAt:row.paid_at?new Date(row.paid_at).toISOString():null,
    mock:mockPaymentsEnabled(),
    canPay:row.can_pay===true||row.can_pay===1,
  };
}

async function managesKitchen(tx,kitchenId,userId,isAdmin){
  if(isAdmin)return true;
  const result=await tx.query('SELECT 1 FROM kitchen_members WHERE kitchen_id=$1 AND user_id=$2 LIMIT 1',[kitchenId,userId]);
  return result.rows.length>0;
}

export async function createDepositOrder(bookingId){
  if(!paymentsEnabled())return null;
  if(typeof bookingId!=='string'||!/^[a-z0-9_-]{1,100}$/i.test(bookingId))throw new HttpError(400,'预约编号无效。');
  return transaction(async tx=>{
    const booking=(await tx.query(
      `SELECT b.id,b.guest_id,b.kitchen_id,b.price_fen,b.status,b.payment_status,
              k.deposit_mode,k.deposit_value
       FROM bookings b JOIN kitchens k ON k.id=b.kitchen_id
       WHERE b.id=$1 FOR UPDATE OF b`,[bookingId])).rows[0];
    if(!booking)throw new HttpError(404,'找不到预约。');
    const existing=(await tx.query('SELECT * FROM payment_orders WHERE booking_id=$1',[bookingId])).rows[0];
    if(existing)return paymentDto(existing);
    const amount=depositAmountFen(booking);
    if(amount<=0){
      await tx.query("UPDATE bookings SET deposit_amount_fen=0,payment_status='none',pay_deadline=NULL WHERE id=$1",[bookingId]);
      return null;
    }
    if(booking.status!=='pending')throw new HttpError(409,'当前预约状态不能创建定金单。');
    const id=randomUUID();
    const expiresAt=new Date(Date.now()+depositMinutes()*60000);
    const feeBps=platformFeeBps();
    await tx.query(
      `INSERT INTO payment_orders(id,order_no,booking_id,guest_id,kind,amount_fen,fee_bps,
         status,settlement_status,provider,idem_key,expires_at)
       VALUES ($1,$2,$3,$4,'deposit',$5,$6,'pending','none','mock',$7,$8)`,
      [id,orderNo(),bookingId,booking.guest_id,amount,feeBps,'deposit:'+bookingId,expiresAt]);
    await tx.query(
      "UPDATE bookings SET deposit_amount_fen=$2,payment_status='due',pay_deadline=$3 WHERE id=$1",
      [bookingId,amount,expiresAt]);
    const row=(await tx.query('SELECT * FROM payment_orders WHERE id=$1',[id])).rows[0];
    return paymentDto(row);
  });
}

export async function closeExpiredDeposits({bookingId=null}={}){
  if(!paymentsEnabled())return [];
  return transaction(async tx=>{
    const closed=await tx.query(
      `WITH closed AS (
         UPDATE payment_orders o SET status='closed',closed_at=now(),updated_at=now()
         WHERE o.status='pending' AND o.expires_at<=now()
           AND ($1::text IS NULL OR o.booking_id=$1)
         RETURNING o.booking_id
       )
       UPDATE bookings b SET payment_status='closed',pay_deadline=NULL,
         status=CASE WHEN b.status='pending' THEN 'expired' ELSE b.status END
       FROM closed c WHERE b.id=c.booking_id
       RETURNING b.id`,[bookingId]);
    return closed.rows.map(row=>row.id);
  });
}

export async function getBookingPayment(actor,bookingId){
  if(!actor?.id)throw new HttpError(401,'请先登录。');
  await closeExpiredDeposits({bookingId});
  return transaction(async tx=>{
    const row=(await tx.query(
      `SELECT o.*, b.guest_id,b.kitchen_id,b.status AS booking_status,b.pay_deadline,
              (o.status='pending' AND o.expires_at>now() AND b.status='pending') AS can_pay,
              EXISTS(SELECT 1 FROM kitchen_members m WHERE m.kitchen_id=b.kitchen_id AND m.user_id=$2) AS manager
       FROM bookings b LEFT JOIN payment_orders o ON o.booking_id=b.id
       WHERE b.id=$1`,[bookingId,actor.id])).rows[0];
    if(!row)throw new HttpError(404,'找不到这条预约。');
    if(row.guest_id!==actor.id&&actor.role!=='admin'&&!row.manager)throw new HttpError(404,'找不到这条预约。');
    if(!row.id)return null;
    return paymentDto(row);
  });
}

export async function mockPayDeposit(actor,bookingId){
  if(!mockPaymentsEnabled())throw new HttpError(503,'模拟支付尚未开启。');
  await closeExpiredDeposits({bookingId});
  return transaction(async tx=>{
    const order=(await tx.query(
      `SELECT o.*,b.guest_id,b.status AS booking_status
       FROM payment_orders o JOIN bookings b ON b.id=o.booking_id
       WHERE o.booking_id=$1 FOR UPDATE OF o`,[bookingId])).rows[0];
    if(!order)throw new HttpError(404,'找不到定金单。');
    if(order.guest_id!==actor.id)throw new HttpError(404,'找不到定金单。');
    if(order.status==='paid'||order.status==='partially_refunded')return paymentDto(order);
    if(order.status!=='pending')throw new HttpError(409,'定金单当前不能支付。');
    if(order.booking_status!=='pending'||new Date(order.expires_at).getTime()<=Date.now()){
      throw new HttpError(409,'支付已超时，预约已关闭。');
    }
    const tradeNo='mock_trade_'+randomUUID().replace(/-/g,'');
    const updated=(await tx.query(
      `UPDATE payment_orders SET status='paid',settlement_status='held',provider_trade_no=$2,
         paid_at=now(),updated_at=now() WHERE id=$1 RETURNING *`,[order.id,tradeNo])).rows[0];
    await tx.query(
      "UPDATE bookings SET payment_status='paid',paid_amount_fen=$2,pay_deadline=NULL WHERE id=$1",
      [order.booking_id,order.amount_fen]);
    await tx.query(
      `INSERT INTO payment_ledger(id,order_id,booking_id,owner_id,kind,amount_fen,note)
       SELECT $1,$2,$3,m.user_id,'charge',$4,'游客支付定金，模拟平台托管'
       FROM kitchen_members m WHERE m.kitchen_id=(SELECT kitchen_id FROM bookings WHERE id=$3) AND m.role='owner'
       LIMIT 1`,
      [randomUUID(),order.id,order.booking_id,order.amount_fen]);
    return paymentDto(updated);
  });
}

async function insertRefund(tx,order,amount,reason,idemKey){
  const existing=(await tx.query('SELECT * FROM payment_refunds WHERE idem_key=$1',[idemKey])).rows[0];
  if(existing)return existing;
  if(amount<=0||amount>order.amount_fen-order.refunded_fen)throw new HttpError(409,'退款金额超出可退余额。');
  const id=randomUUID();
  const refundNo='RF'+Date.now().toString(36).toUpperCase()+randomUUID().replace(/-/g,'').slice(0,10).toUpperCase();
  const providerRefundNo='mock_refund_'+randomUUID().replace(/-/g,'');
  const refund=(await tx.query(
    `INSERT INTO payment_refunds(id,refund_no,order_id,booking_id,amount_fen,reason,status,
       provider_refund_no,idem_key)
     VALUES ($1,$2,$3,$4,$5,$6,'succeeded',$7,$8) RETURNING *`,
    [id,refundNo,order.id,order.booking_id,amount,reason.slice(0,100),providerRefundNo,idemKey])).rows[0];
  const refundedFen=order.refunded_fen+amount;
  const full=refundedFen>=order.amount_fen;
  await tx.query(
    `UPDATE payment_orders SET refunded_fen=$2,
       status=CASE WHEN $3 THEN 'refunded' ELSE 'partially_refunded' END,
       settlement_status=CASE WHEN $3 THEN 'refunded' ELSE 'partially_refunded' END,
       updated_at=now() WHERE id=$1`,
    [order.id,refundedFen,full]);
  await tx.query(
    `UPDATE bookings SET payment_status=CASE WHEN $2 THEN 'refunded' ELSE 'partially_refunded' END
     WHERE id=$1`,[order.booking_id,full]);
  const owner=(await tx.query("SELECT user_id FROM kitchen_members WHERE kitchen_id=(SELECT kitchen_id FROM bookings WHERE id=$1) AND role='owner' LIMIT 1",[order.booking_id])).rows[0];
  await tx.query(
    `INSERT INTO payment_ledger(id,order_id,booking_id,owner_id,kind,amount_fen,note)
     VALUES ($1,$2,$3,$4,'refund',$5,$6)`,
    [randomUUID(),order.id,order.booking_id,owner?.user_id||null,amount,reason.slice(0,100)]);
  return refund;
}

export async function refundDeposit({bookingId,amountFen=null,reason,idemKey}){
  if(!paymentsEnabled())return null;
  if(!idemKey||typeof idemKey!=='string')throw new Error('Refund idempotency key is required');
  return transaction(async tx=>{
    const order=(await tx.query('SELECT * FROM payment_orders WHERE booking_id=$1 FOR UPDATE',[bookingId])).rows[0];
    if(!order)return null;
    if(['refunded','closed'].includes(order.status)&&amountFen!==null){
      // Explicit partial refunds still validate against refunded_fen below.
    }
    if(!['paid','partially_refunded','refunding','refunded'].includes(order.status)){
      if(order.status==='pending')return null;
      throw new HttpError(409,'当前支付单不能退款。');
    }
    const refundable=order.amount_fen-order.refunded_fen;
    const amount=amountFen??refundable;
    if(amount<=0)return null;
    if(amount>refundable)throw new HttpError(409,'可退定金余额不足。');
    try{
      return await insertRefund(tx,order,amount,reason,idemKey);
    }catch(error){
      if(error.code==='23505'){
        const replay=(await tx.query('SELECT * FROM payment_refunds WHERE idem_key=$1',[idemKey])).rows[0];
        if(replay)return replay;
      }
      throw error;
    }
  });
}

async function recordRetainedFee(tx,order,reason){
  if(order.settlement_status==='retained')return;
  const owner=(await tx.query("SELECT user_id FROM kitchen_members WHERE kitchen_id=(SELECT kitchen_id FROM bookings WHERE id=$1) AND role='owner' LIMIT 1",[order.booking_id])).rows[0];
  await tx.query(
    `INSERT INTO payment_ledger(id,order_id,booking_id,owner_id,kind,amount_fen,note)
     VALUES ($1,$2,$3,$4,'cancellation_fee',$5,$6)`,
    [randomUUID(),order.id,order.booking_id,owner?.user_id||null,order.amount_fen,reason]);
  await tx.query("UPDATE payment_orders SET settlement_status='retained',updated_at=now() WHERE id=$1",[order.id]);
}

async function recordCompletedSettlement(tx,order){
  if(['settleable','settled'].includes(order.settlement_status))return;
  const fee=Math.floor(order.amount_fen*order.fee_bps/10000);
  const ownerNet=order.amount_fen-fee;
  const owner=(await tx.query("SELECT user_id FROM kitchen_members WHERE kitchen_id=(SELECT kitchen_id FROM bookings WHERE id=$1) AND role='owner' LIMIT 1",[order.booking_id])).rows[0];
  await tx.query('UPDATE payment_orders SET platform_fee_fen=$2,settlement_status=$3,updated_at=now() WHERE id=$1',
    [order.id,fee,'settleable']);
  if(fee>0)await tx.query(
    `INSERT INTO payment_ledger(id,order_id,booking_id,owner_id,kind,amount_fen,note)
     VALUES ($1,$2,$3,$4,'platform_fee',$5,'完单后按比例记账的平台佣金')`,
    [randomUUID(),order.id,order.booking_id,owner?.user_id||null,fee]);
  if(ownerNet>0)await tx.query(
    `INSERT INTO payment_ledger(id,order_id,booking_id,owner_id,kind,amount_fen,note)
     VALUES ($1,$2,$3,$4,'owner_settled',$5,'扣除佣金后的模拟可结算金额')`,
    [randomUUID(),order.id,order.booking_id,owner?.user_id||null,ownerNet]);
}

// Called after booking status commits. Refund keys are deterministic by transition and booking.
export async function settleBookingPayment(bookingId,{to,from=null,manager=false}={}){
  if(!paymentsEnabled()||!bookingId||!to)return {action:'ignored'};
  return transaction(async tx=>{
    const booking=(await tx.query(
      `SELECT b.status,b.guest_id,b.payment_status,s.date_local,s.start_minute
       FROM bookings b JOIN slots s ON s.id=b.slot_id
       WHERE b.id=$1 FOR UPDATE OF b`,[bookingId])).rows[0];
    if(!booking)throw new HttpError(404,'找不到预约。');
    const orderRow=(await tx.query(
      'SELECT * FROM payment_orders WHERE booking_id=$1 FOR UPDATE',[bookingId])).rows[0];
    if(!orderRow)return {action:'none'};
    const data={...booking,...orderRow};
    const order={
      id:orderRow.id,booking_id:bookingId,amount_fen:orderRow.amount_fen,
      refunded_fen:orderRow.refunded_fen,status:orderRow.status,
      settlement_status:orderRow.settlement_status,fee_bps:orderRow.fee_bps,
    };

    if(order.status==='pending'&&['cancelled','rejected','expired'].includes(to)){
      await tx.query("UPDATE payment_orders SET status='closed',closed_at=now(),updated_at=now() WHERE id=$1",[order.id]);
      await tx.query("UPDATE bookings SET payment_status='closed',pay_deadline=NULL WHERE id=$1",[bookingId]);
      return {action:'closed'};
    }

    if(order.status!=='paid'&&order.status!=='partially_refunded')return {action:'none'};

    if(to==='rejected'||to==='expired'){
      const refundable=order.amount_fen-order.refunded_fen;
      if(refundable<=0)return {action:'none'};
      await insertRefund(tx,order,refundable,to==='rejected'?'主人未接受预约，定金全额退回':'预约已过期，定金全额退回',`${to}:${bookingId}`);
      return {action:'refunded',amountFen:refundable};
    }

    if(to==='cancelled'){
      const refundable=order.amount_fen-order.refunded_fen;
      if(refundable<=0)return {action:'none'};
      const beforeConfirm=from==='pending';
      const hostCancelled=manager===true;
      let full=beforeConfirm||hostCancelled;
      if(!full&&from==='confirmed'){
        const hours=(new Date(data.date_local+'T00:00:00+08:00').getTime()
          +data.start_minute*60000-Date.now())/3600000;
        full=hours>=freeCancelHours();
      }
      if(full){
        await insertRefund(tx,order,refundable,
          hostCancelled?'主人取消预约，定金全额退回':'符合免费取消规则，定金全额退回',
          'cancel-full:'+bookingId+':'+(from||'unknown'));
        return {action:'refunded',amountFen:refundable};
      }
      await recordRetainedFee(tx,order,'不足免费取消时限，定金按取消规则留存');
      return {action:'retained'};
    }

    if(to==='completed'){
      await recordCompletedSettlement(tx,order);
      return {action:'settleable'};
    }
    return {action:'none'};
  });
}

export async function updateKitchenDepositPolicy(actor,kitchenId,input){
  if(!actor?.id)throw new HttpError(401,'请先登录。');
  const policy=normalizeDepositPolicy(input);
  return transaction(async tx=>{
    const kitchen=(await tx.query('SELECT id FROM kitchens WHERE id=$1 FOR UPDATE',[kitchenId])).rows[0];
    if(!kitchen)throw new HttpError(404,'找不到厨房。');
    if(!(await managesKitchen(tx,kitchenId,actor.id,actor.role==='admin')))throw new HttpError(403,'不能修改这家厨房的定金设置。');
    await tx.query('UPDATE kitchens SET deposit_mode=$2,deposit_value=$3,updated_at=now() WHERE id=$1',
      [kitchenId,policy.deposit_mode,policy.deposit_value]);
    return policy;
  });
}
