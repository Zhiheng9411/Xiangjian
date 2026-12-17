import {randomUUID} from 'node:crypto';
import {query,transaction} from './db.mjs';
import {HttpError} from './http.mjs';
import {bookingTransition,calendarDate,publicSlot} from './booking-rules.mjs';

function identifier(value,label) {
  if(typeof value!=='string'||!/^[a-z0-9_-]{1,100}$/i.test(value)) throw new HttpError(400,label+'无效。');
  return value;
}
function integer(value,min,max,label) {
  if(!Number.isInteger(value)||value<min||value>max) throw new HttpError(400,label+'无效。');
  return value;
}
const now = "CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Shanghai'";
const slotTime = "(date_local+start_minute*INTERVAL '1 minute')";
const slotFields = 'id,kitchen_id,date_local::text AS date,start_minute,capacity,reserved,active';
const bookingFields = 'id,kitchen_id,slot_id,guest_id,mode,party,price_fen,status,idem_key';

async function manages(actor,kitchenId,find=query) {
  if(actor.role==='admin') return true;
  const rows=(await find('SELECT 1 FROM kitchen_members WHERE kitchen_id=$1 AND user_id=$2',[kitchenId,actor.id])).rows;
  return rows.length>0;
}

export async function readPublicSlots(kitchenId) {
  const rows=(await query(
    'SELECT s.id,s.date_local::text AS date,s.start_minute,s.capacity,s.reserved FROM slots s JOIN kitchens k ON k.id=s.kitchen_id'
    +" WHERE k.id=$1 AND k.status='published' AND NOT k.is_demo AND s.active AND s.reserved<s.capacity AND "
    +"(s.date_local+s.start_minute*INTERVAL '1 minute')>"+now+' ORDER BY s.date_local,s.start_minute LIMIT 60',
    [identifier(kitchenId,'厨房')])).rows;
  return rows.map(publicSlot);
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
    return (await tx.query('UPDATE slots SET active=$2 WHERE id=$1 RETURNING '+slotFields,[id,body.active])).rows[0];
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
  return transaction(async tx=>{
    const previous=(await tx.query('SELECT '+bookingFields+' FROM bookings WHERE guest_id=$1 AND idem_key=$2',[actor.id,key])).rows[0];
    if(previous) return answer(previous);
    const slot=(await tx.query(
      'SELECT k.price_fen,k.capacity AS kitchen_capacity,k.modes,s.capacity,s.reserved FROM kitchens k JOIN slots s ON s.kitchen_id=k.id'
      +" WHERE k.id=$1 AND s.id=$2 AND k.status='published' AND NOT k.is_demo AND s.active AND "
      +"(s.date_local+s.start_minute*INTERVAL '1 minute')>"+now,
      [kitchenId,slotId])).rows[0];
    if(!slot) throw new HttpError(409,'这个档期暂不可预约。');
    if(!slot.modes.includes(mode)) throw new HttpError(400,'这家厨房不支持这个体验方式。');
    if(party>slot.kitchen_capacity||party>slot.capacity-slot.reserved) throw new HttpError(409,'可用名额不足。');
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
  return transaction(async tx=>{
    const row=(await tx.query('SELECT '+bookingFields+' FROM bookings WHERE id=$1 FOR UPDATE',[id])).rows[0];
    if(!row) throw new HttpError(404,'找不到这条预约。');
    const manager=await manages(actor,row.kitchen_id,tx.query.bind(tx));
    if(!manager&&row.guest_id!==actor.id) throw new HttpError(404,'找不到这条预约。');
    if(row.status===status) {
      if(!manager&&status!=='cancelled') throw new HttpError(403,'不能执行这项预约操作。');
      return {id,status};
    }
    const effect=bookingTransition(row.status,status,manager);
    if(!effect) throw new HttpError(409,'当前状态不能执行该操作。');
    if(effect==='reserve') {
      const r=await tx.query('UPDATE slots SET reserved=reserved+$2 WHERE id=$1 AND active AND reserved+$2<=capacity AND '+slotTime+'>'+now
        +" AND EXISTS (SELECT 1 FROM kitchens k WHERE k.id=slots.kitchen_id AND k.status='published' AND NOT k.is_demo AND $2<=k.capacity AND $3=ANY(k.modes)) RETURNING id",[row.slot_id,row.party,row.mode]);
      if(!r.rows.length) throw new HttpError(409,'档期已关闭、已过期、体验方式已变更或名额不足。');
    }
    if(status==='completed'||(status==='cancelled'&&!manager)) {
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
    const r=await tx.query('INSERT INTO reviews(id,booking_id,kitchen_id,guest_id,score,note) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (booking_id) DO NOTHING RETURNING id',
      [randomUUID(),booking.id,booking.kitchen_id,actor.id,score,note]);
    if(!r.rows.length) throw new HttpError(409,'这次到访已经评价过。');
    return {id:r.rows[0].id};
  });
}

export async function readTrips(actor) {
  const select='SELECT b.id,b.status,b.mode,b.party,b.price_fen,k.title,k.slug,s.date_local::text AS date,s.start_minute,'
    +' EXISTS (SELECT 1 FROM reviews r WHERE r.booking_id=b.id) AS reviewed';
  const joins=' FROM bookings b JOIN kitchens k ON k.id=b.kitchen_id JOIN slots s ON s.id=b.slot_id';
  const order=' ORDER BY b.created_at DESC LIMIT 100';
  const management='($2::boolean OR EXISTS (SELECT 1 FROM kitchen_members m WHERE m.kitchen_id=k.id AND m.user_id=$1))';
  const roles=[actor.id,actor.role==='admin'];
  const [guest,managed,kitchens,slots]=await Promise.all([
    query(select+joins+' WHERE b.guest_id=$1'+order,[actor.id]),
    query(select+', u.display_name AS guest, EXISTS(SELECT 1 FROM kitchen_members own WHERE own.kitchen_id=k.id AND own.user_id=$1) AS "canMessage"'+joins+' JOIN users u ON u.id=b.guest_id WHERE '+management+order,roles),
    query("SELECT k.id,k.title,k.capacity FROM kitchens k WHERE k.status='published' AND "+management+' ORDER BY k.title LIMIT 100',roles),
    query('SELECT s.id,s.kitchen_id,s.date_local::text AS date,s.start_minute,s.capacity,s.reserved,s.active,k.title,'
      +" (s.date_local+s.start_minute*INTERVAL '1 minute'>"+now+') AS future'
      +' FROM slots s JOIN kitchens k ON k.id=s.kitchen_id WHERE '+management+' ORDER BY s.date_local DESC,s.start_minute DESC LIMIT 100',roles),
  ]);
  return {guest:guest.rows,managed:managed.rows,kitchens:kitchens.rows,slots:slots.rows};
}
