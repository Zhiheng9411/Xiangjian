import {randomUUID} from 'node:crypto';
import {query,transaction} from './db.mjs';
import {pendingLimit} from './rate-limit.mjs';
import {HttpError} from './http.mjs';
import {bookingTransition,calendarDate,publicSlot} from './booking-rules.mjs';
import {closeExpiredDeposits,settleBookingPayment} from './payments.mjs';

function identifier(value,label) {
  if(typeof value!=='string'||!/^[a-z0-9_-]{1,100}$/i.test(value)) throw new HttpError(400,label+'无效。');
  return value;
}
function integer(value,min,max,label) {
  if(!Number.isInteger(value)||value<min||value>max) throw new HttpError(400,label+'无效。');
  return value;
}
const now = "clock_timestamp() AT TIME ZONE 'Asia/Shanghai'";
const slotTime = "(date_local+start_minute*INTERVAL '1 minute')";
const slotFields = 'id,kitchen_id,date_local::text AS date,start_minute,capacity,reserved,active';
const bookingFields = 'id,kitchen_id,slot_id,guest_id,mode,party,price_fen,status,idem_key,deposit_amount_fen,paid_amount_fen,payment_status,pay_deadline';

async function manages(actor,kitchenId,find=query) {
  if(actor.role==='admin') return true;
  const rows=(await find('SELECT 1 FROM kitchen_members WHERE kitchen_id=$1 AND user_id=$2',[kitchenId,actor.id])).rows;
  return rows.length>0;
}

// Materialise expiry on access. The existing booking trigger notifies both sides once.
export async function expirePending(actor,bookingId=null,run=query){
  const expired=await run(`UPDATE bookings b SET status='expired' FROM slots s
    WHERE b.status='pending' AND s.id=b.slot_id AND ($3::text IS NULL OR b.id=$3)
    AND s.date_local+s.start_minute*interval '1 minute'<=${now}
    AND ($2::boolean OR b.guest_id=$1 OR EXISTS(
      SELECT 1 FROM kitchen_members m WHERE m.kitchen_id=b.kitchen_id AND m.user_id=$1))
    RETURNING b.id`,
    [actor.id,actor.role==='admin',bookingId]);
  if(run===query){
    for(const row of expired.rows||[]){
      await settleBookingPayment(row.id,{to:'expired',from:'pending',manager:false})
        .catch(error=>console.error('Xiangjian expired booking refund failed',row.id,error?.code||error?.name||'unknown'));
    }
  }
}

async function checkGuest(tx,kitchenId,guestId){
  // Share the kitchen lock with other bookings. Edits and ownership claims take an exclusive lock.
  await tx.query('SELECT id FROM kitchens WHERE id=$1 FOR SHARE',[kitchenId]);
  const member=await tx.query('SELECT 1 FROM kitchen_members WHERE kitchen_id=$1 AND user_id=$2',[kitchenId,guestId]);
  if(member.rows.length)throw new HttpError(403,'主人不能预约或评价自己的厨房。');
}

function pageNumber(value){
  const page=Number(value??1);
  if(!Number.isSafeInteger(page)||page<1||page>1000000)throw new HttpError(400,'页码无效。');
  return page;
}
export async function publicSlotPage(kitchenId,page=1) {
  const rows=(await query(
    'SELECT s.id,s.date_local::text AS date,s.start_minute,LEAST(s.capacity,k.capacity) AS capacity,s.reserved FROM slots s JOIN kitchens k ON k.id=s.kitchen_id'
    +" WHERE k.id=$1 AND k.status='published' AND NOT k.is_demo AND s.active AND s.reserved<LEAST(s.capacity,k.capacity) AND "
    +"(s.date_local+s.start_minute*INTERVAL '1 minute')>"+now+' ORDER BY s.date_local,s.start_minute,s.id LIMIT 61 OFFSET $2',
    [identifier(kitchenId,'厨房'),(pageNumber(page)-1)*60])).rows;
  return {slots:rows.slice(0,60).map(publicSlot),more:rows.length>60};
}
export async function readPublicSlots(kitchenId) {
  return (await publicSlotPage(kitchenId)).slots;
}

export async function createSlot(actor,body) {
  const kitchenId=identifier(body?.kitchenId,'厨房');
  if(!calendarDate(body?.date)) throw new HttpError(400,'请填写有效的到访日期。');
  const minute=integer(body?.minute,0,1439,'时段');
  const capacity=integer(body?.capacity,1,50,'名额');
  return transaction(async tx=>{
    if(!(await manages(actor,kitchenId,tx.query.bind(tx)))) throw new HttpError(403,'不能管理这家厨房。');
    const kitchen=(await tx.query("SELECT capacity FROM kitchens WHERE id=$1 AND status='published' AND NOT is_demo FOR SHARE",[kitchenId])).rows[0];
    if(!kitchen) throw new HttpError(409,'仅已上架厨房可开放档期。');
    if(capacity>kitchen.capacity) throw new HttpError(400,'档期名额不能超过厨房的接待上限。');
    if(!(await tx.query('SELECT ($1::date+$2::integer*INTERVAL \'1 minute\')>'+now+' AS future', [body.date,minute])).rows[0].future) throw new HttpError(400,'只能开放未来的时间。');
    const duplicate=(await tx.query('SELECT 1 FROM slots WHERE kitchen_id=$1 AND date_local=$2::date AND start_minute=$3 LIMIT 1',[kitchenId,body.date,minute])).rows[0];
    if(duplicate) throw new HttpError(409,'这个档期已经存在。');
    try {
      return (await tx.query('INSERT INTO slots(id,kitchen_id,date_local,start_minute,capacity,reserved,active) VALUES ($1,$2,$3::date,$4,$5,0,true) RETURNING '+slotFields,
        [randomUUID(),kitchenId,body.date,minute,capacity])).rows[0];
    } catch(error) {
      if(error.code==='23505') throw new HttpError(409,'这个档期已经存在。');
      throw error;
    }
  });
}

export async function setSlotActive(actor,body) {
  const id=identifier(body?.slotId,'档期');
  if(typeof body?.active!=='boolean') throw new HttpError(400,'请选择档期状态。');
  return transaction(async tx=>{
    const slot=(await tx.query('SELECT '+slotFields+',('+slotTime+'>'+now+') AS future FROM slots WHERE id=$1 FOR UPDATE',[id])).rows[0];
    if(!slot) throw new HttpError(404,'找不到这个档期。');
    if(!(await manages(actor,slot.kitchen_id,tx.query.bind(tx)))) throw new HttpError(403,'不能管理这个档期。');
    if(body.active&&!slot.future) throw new HttpError(409,'不能重新开放过去的档期。');
    const updated=(await tx.query('UPDATE slots SET active=$2 WHERE id=$1 RETURNING '+slotFields,[id,body.active])).rows[0];
    if(slot.future){
      const {rows:[k]}=await tx.query('SELECT capacity FROM kitchens WHERE id=$1',[slot.kitchen_id]);
      updated.capacity=Math.min(k.capacity,updated.capacity);
    }
    return updated;
  });
}

export async function createBooking(actor,body) {
  const kitchenId=identifier(body?.kitchenId,'厨房');
  const slotId=identifier(body?.slotId,'档期');
  const key=identifier(body?.idempotencyKey,'请求编号');
  const mode=identifier(body?.mode,'体验方式');
  const party=integer(body?.party,1,50,'人数');
  function answer(row) {
    if(row.kitchen_id!==kitchenId||row.slot_id!==slotId||row.mode!==mode||row.party!==party)
      throw new HttpError(409,'此请求编号已经被用于其他预约。');
    return {id:row.id,status:row.status};
  }
  await expirePending(actor);
  return transaction(async tx=>{
    // Serialise quota checks for this guest, including requests with different keys.
    await tx.query('SELECT id FROM users WHERE id=$1 FOR NO KEY UPDATE',[actor.id]);
    const previous=(await tx.query('SELECT '+bookingFields+' FROM bookings WHERE guest_id=$1 AND idem_key=$2',[actor.id,key])).rows[0];
    if(previous) return answer(previous);
    await checkGuest(tx,kitchenId,actor.id);
    const pending=await tx.query("SELECT count(*)::int AS n FROM bookings WHERE guest_id=$1 AND status='pending'",[actor.id]);
    if(pending.rows[0].n>=pendingLimit())throw new HttpError(429,'待确认预约已达上限，请先处理已有预约。');
    const slot=(await tx.query(
      'SELECT k.price_fen,k.capacity AS kitchen_capacity,k.modes,s.capacity,s.reserved FROM kitchens k JOIN slots s ON s.kitchen_id=k.id'
      +" WHERE k.id=$1 AND s.id=$2 AND k.status='published' AND NOT k.is_demo AND s.active AND "
      +"(s.date_local+s.start_minute*INTERVAL '1 minute')>"+now,
      [kitchenId,slotId])).rows[0];
    if(!slot) throw new HttpError(409,'这个档期暂不可预约。');
    if(!slot.modes.includes(mode)) throw new HttpError(400,'这家厨房不支持这个体验方式。');
    if(party>Math.min(slot.kitchen_capacity,slot.capacity)-slot.reserved) throw new HttpError(409,'可用名额不足。');
    const inserted=await tx.query(
      'INSERT INTO bookings(id,kitchen_id,slot_id,guest_id,mode,party,price_fen,status,idem_key) VALUES ($1,$2,$3,$4,$5,$6,$7,\'pending\',$8) ON CONFLICT (guest_id,idem_key) DO NOTHING RETURNING '+bookingFields,
      [randomUUID(),kitchenId,slotId,actor.id,mode,party,slot.price_fen,key]);
    if(inserted.rows[0]) return answer(inserted.rows[0]);
    const replay=(await tx.query('SELECT '+bookingFields+' FROM bookings WHERE guest_id=$1 AND idem_key=$2',[actor.id,key])).rows[0];
    if(!replay) throw new HttpError(409,'请求发生冲突，请重试。');
    return answer(replay);
  });
}

export async function updateBooking(actor,body) {
  const id=identifier(body?.bookingId,'预约');
  const status=body?.status;
  if(!['confirmed','completed','rejected','cancelled'].includes(status)) throw new HttpError(400,'不支持的预约操作。');
  await expirePending(actor,id);
  let previousStatus=null;
  let wasManager=false;
  const result=await transaction(async tx=>{
    const row=(await tx.query('SELECT '+bookingFields+' FROM bookings WHERE id=$1 FOR UPDATE',[id])).rows[0];
    if(!row) throw new HttpError(404,'找不到这条预约。');
    const manager=await manages(actor,row.kitchen_id,tx.query.bind(tx));
    wasManager=manager;
    previousStatus=row.status;
    if(!manager&&row.guest_id!==actor.id) throw new HttpError(404,'找不到这条预约。');
    if(row.status===status) {
      if(!manager&&status!=='cancelled') throw new HttpError(403,'不能执行这项预约操作。');
      return {id,status};
    }
    // Recheck after any wait for the booking row lock, including host rejection.
    if(row.status==='pending'&&status!=='confirmed'){
      const future=await tx.query('SELECT 1 FROM slots WHERE id=$1 AND '+slotTime+'>'+now,[row.slot_id]);
      if(!future.rows.length)throw new HttpError(409,'预约已过期。');
    }
    const effect=bookingTransition(row.status,status,manager);
    if(!effect) throw new HttpError(409,'当前状态不能执行该操作。');
    if(effect==='reserve'&&row.deposit_amount_fen>0&&['due','closed'].includes(row.payment_status)){
      throw new HttpError(409,'游客尚未完成定金支付，不能确认预约。');
    }
    if(effect==='reserve') {
      await checkGuest(tx,row.kitchen_id,row.guest_id);
      const r=await tx.query('UPDATE slots SET reserved=reserved+$2 WHERE id=$1 AND active AND reserved+$2<=capacity AND '+slotTime+'>'+now
        +" AND EXISTS (SELECT 1 FROM kitchens k WHERE k.id=slots.kitchen_id AND k.status='published' AND NOT k.is_demo AND slots.reserved+$2<=k.capacity AND $3=ANY(k.modes)) RETURNING id",[row.slot_id,row.party,row.mode]);
      if(!r.rows.length) throw new HttpError(409,'档期已关闭、已过期、体验方式已变更或名额不足。');
    }
    if(status==='completed'||(status==='cancelled'&&!manager&&row.status==='confirmed')) {
      const started=(await tx.query('SELECT ('+slotTime+'<='+now+') AS started FROM slots WHERE id=$1',[row.slot_id])).rows[0]?.started;
      if(status==='completed'&&!started) throw new HttpError(409,'到访时间尚未开始。');
      if(status==='cancelled'&&started) throw new HttpError(409,'档期已开始，请联系主人处理。');
    }
    if(effect==='release') {
      const r=await tx.query('UPDATE slots SET reserved=reserved-$2 WHERE id=$1 AND reserved>=$2 RETURNING id',[row.slot_id,row.party]);
      if(!r.rows.length) throw new HttpError(409,'名额状态异常，未更改预约。');
    }
    await tx.query('UPDATE bookings SET status=$2 WHERE id=$1',[id,status]);
    return {id,status};
  });
  if(previousStatus!==status){
    await settleBookingPayment(id,{to:status,from:previousStatus,manager:wasManager})
      .catch(error=>console.error('Xiangjian booking payment settlement failed',id,status,error?.code||error?.name||'unknown'));
  }
  return result;
}

export async function createReview(actor,body) {
  const id=identifier(body?.bookingId,'预约');
  const score=integer(body?.score,1,5,'评分');
  const note=typeof body?.note==='string'?body.note.trim():'';
  if(note.length<1||note.length>600) throw new HttpError(400,'评价内容须为 1–600 字。');
  return transaction(async tx=>{
    const booking=(await tx.query('SELECT id,kitchen_id,status FROM bookings WHERE id=$1 AND guest_id=$2 FOR UPDATE',[id,actor.id])).rows[0];
    if(!booking) throw new HttpError(404,'找不到这条预约。');
    if(booking.status!=='completed') throw new HttpError(409,'只有已完成的预约才能评价。');
    await checkGuest(tx,booking.kitchen_id,actor.id);
    const r=await tx.query('INSERT INTO reviews(id,booking_id,kitchen_id,guest_id,score,note) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (booking_id) DO NOTHING RETURNING id',
      [randomUUID(),booking.id,booking.kitchen_id,actor.id,score,note]);
    if(!r.rows.length) throw new HttpError(409,'这次到访已经评价过。');
    return {id:r.rows[0].id};
  });
}

export async function readTrips(actor,pages={}) {
  await closeExpiredDeposits().catch(error=>console.error('Xiangjian deposit expiry failed',error?.code||error?.name||'unknown'));
  await expirePending(actor);
  const size=20;
  const offset=key=>(pageNumber(pages[key])-1)*size;
  const select='SELECT b.id,b.status,b.mode,b.party,b.price_fen,b.deposit_amount_fen,b.paid_amount_fen,'
    +'b.payment_status,b.pay_deadline,k.title,k.slug,s.date_local::text AS date,s.start_minute,'
    +' EXISTS (SELECT 1 FROM kitchen_members own WHERE own.kitchen_id=k.id AND own.user_id=b.guest_id) AS "selfVisit",'
    +' EXISTS (SELECT 1 FROM reviews r WHERE r.booking_id=b.id) AS reviewed,'
    +' (SELECT u.display_name FROM users u WHERE u.id=b.guest_id) AS guest_name';
  const joins=' FROM bookings b JOIN kitchens k ON k.id=b.kitchen_id JOIN slots s ON s.id=b.slot_id';
  const active="b.status IN ('pending','confirmed')";
  const order=` ORDER BY (${active}) DESC,
    CASE WHEN ${active} THEN s.date_local END ASC,
    CASE WHEN ${active} THEN s.start_minute END ASC,
    b.created_at DESC,b.id LIMIT ${size+1} OFFSET `;
  const management='($2::boolean OR EXISTS (SELECT 1 FROM kitchen_members m WHERE m.kitchen_id=k.id AND m.user_id=$1))';
  const roles=[actor.id,actor.role==='admin'];
  const [guest,managed,kitchens,slots]=await Promise.all([
    query(select+joins+' WHERE b.guest_id=$1'+order+'$2',[actor.id,offset('guest')]),
    query(select+', u.display_name AS guest, EXISTS(SELECT 1 FROM kitchen_members own WHERE own.kitchen_id=k.id AND own.user_id=$1) AS "canMessage"'+joins+' JOIN users u ON u.id=b.guest_id WHERE '+management+order+'$3',[...roles,offset('managed')]),
    query("SELECT k.id,k.title,k.capacity FROM kitchens k WHERE k.status='published' AND NOT k.is_demo AND "+management+' ORDER BY k.title,k.id',roles),
    query(`SELECT s.id,s.kitchen_id,s.date_local::text AS date,s.start_minute,
      CASE WHEN s.date_local+s.start_minute*interval '1 minute'>${now} THEN LEAST(s.capacity,k.capacity) ELSE s.capacity END AS capacity,
      s.reserved,s.active,k.title,(s.date_local+s.start_minute*interval '1 minute'>${now}) AS future
      FROM slots s JOIN kitchens k ON k.id=s.kitchen_id WHERE ${management}
      ORDER BY future DESC,CASE WHEN s.date_local+s.start_minute*interval '1 minute'>${now} THEN s.date_local END,
      s.date_local DESC,s.start_minute,s.id LIMIT ${size+1} OFFSET $3`,[...roles,offset('slots')]),
  ]);
  return {guest:guest.rows.slice(0,size),managed:managed.rows.slice(0,size),kitchens:kitchens.rows,slots:slots.rows.slice(0,size),
    more:{guest:guest.rows.length>size,managed:managed.rows.length>size,slots:slots.rows.length>size}};
}
