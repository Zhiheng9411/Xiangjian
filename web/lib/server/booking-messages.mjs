import {randomUUID} from 'node:crypto';
import {query,transaction} from './db.mjs';
import {expirePending} from './booking.mjs';
import {HttpError} from './http.mjs';

const participants = "(b.guest_id=$2 OR EXISTS (SELECT 1 FROM kitchen_members km WHERE km.kitchen_id=b.kitchen_id AND km.user_id=$2 AND km.role='owner'))";
const open = status=>status==='pending'||status==='confirmed';
function bookingId(value) {
  if(typeof value!=='string'||!/^[a-z0-9_-]{1,100}$/i.test(value)) throw new HttpError(400,'预约编号无效。');
  return value;
}
function actorId(actor) {
  if(!actor?.id)throw new HttpError(401,'请先登录。');
  return actor.id;
}

export async function readBookingMessages(actor,id) {
  const params=[bookingId(id),actorId(actor)];
  await expirePending(actor,id);
  // Authorization and history share a single statement and snapshot. No fallback based on admin role.
  const {rows}=await query(
    'SELECT b.id AS booking_id,b.status,k.title,m.id,m.body,m.created_at,m.mine,m.sender_name'
    +' FROM bookings b JOIN kitchens k ON k.id=b.kitchen_id'
    +' LEFT JOIN LATERAL (SELECT x.id,x.body,x.created_at,(x.sender_id=$2) AS mine,u.display_name AS sender_name'
    +' FROM booking_messages x JOIN users u ON u.id=x.sender_id WHERE x.booking_id=b.id'
    +' ORDER BY x.created_at DESC,x.id DESC LIMIT 80) m ON true'
    +' WHERE b.id=$1 AND '+participants+' ORDER BY m.created_at,m.id',params);
  if(!rows.length)throw new HttpError(404,'找不到这个预约会话。');
  const row=rows[0];
  return {bookingId:row.booking_id,title:row.title,canSend:open(row.status),messages:rows.filter(r=>r.id).map(r=>({
    id:r.id,body:r.body,createdAt:new Date(r.created_at).toISOString(),mine:r.mine,name:r.sender_name
  }))};
}

export async function sendBookingMessage(actor,input) {
  const id=bookingId(input?.bookingId),sender=actorId(actor);
  const body=typeof input?.body==='string'?input.body.trim():'';
  if(!body||[...body].length>1000||body.includes('\0'))throw new HttpError(400,'消息须为 1–1000 字。');
  await expirePending(actor,id);
  return transaction(async tx=>{
    const row=(await tx.query('SELECT b.status,b.slot_id FROM bookings b WHERE b.id=$1 AND '+participants+' FOR UPDATE OF b',[id,sender])).rows[0];
    if(!row)throw new HttpError(404,'找不到这个预约会话。');
    if(!open(row.status))throw new HttpError(409,'这条预约已结束，只能查看历史消息。');
    if(row.status==='pending'){
      const check=await tx.query("SELECT 1 FROM slots WHERE id=$1 AND date_local+start_minute*interval '1 minute'>clock_timestamp() AT TIME ZONE 'Asia/Shanghai'",[row.slot_id]);
      if(!check.rows.length)throw new HttpError(409,'预约已过期，只能查看历史消息。');
    }
    const {rows}=await tx.query("SELECT count(*)::int AS n FROM booking_messages WHERE booking_id=$1 AND sender_id=$2 AND created_at>clock_timestamp()-INTERVAL '1 minute'",[id,sender]);
    if(rows[0].n>=12)throw new HttpError(429,'发送太快，请稍等片刻。');
    const messageId=randomUUID();
    await tx.query('INSERT INTO booking_messages(id,booking_id,sender_id,body,created_at) VALUES ($1,$2,$3,$4,clock_timestamp())',[messageId,id,sender,body]);
    return {id:messageId};
  });
}
