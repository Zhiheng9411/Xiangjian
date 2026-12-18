import {api,HttpError,jsonBody} from '../../../lib/server/http.mjs';
import {requireActor} from '../../../lib/server/auth.mjs';
import {expirePending} from '../../../lib/server/booking.mjs';
import {query} from '../../../lib/server/db.mjs';
export const dynamic='force-dynamic';
export const GET=request=>api(request,async()=>{
  const actor=await requireActor();
  await expirePending(actor);
  const {rows}=await query(`SELECT n.id::text AS id,n.event,n.is_host,n.read_at,n.created_at,k.title
    FROM notifications n JOIN bookings b ON b.id=n.booking_id JOIN kitchens k ON k.id=b.kitchen_id
    WHERE n.user_id=$1 ORDER BY n.created_at DESC,n.id DESC LIMIT 100`,[actor.id]);
  return {notifications:rows};
});
export const PATCH=request=>api(request,async()=>{
  const actor=await requireActor();
  const {id}=await jsonBody(request);
  if(typeof id!=='string'||!/^[1-9]\d{0,17}$/.test(id))throw new HttpError(400,'通知编号无效。');
  const {rows}=await query('UPDATE notifications SET read_at=COALESCE(read_at,now()) WHERE id=$1 AND user_id=$2 RETURNING id',[id,actor.id]);
  if(!rows.length)throw new HttpError(404,'没有找到该通知。');
  return {read:true};
});
