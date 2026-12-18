import {expirePending} from './booking.mjs';
import {query} from './db.mjs';
import {HttpError} from './http.mjs';
function localDate(stamp){
  return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).format(stamp);
}
function day(value){
  if(typeof value!=='string'||!/^20\d{2}-\d{2}-\d{2}$/.test(value))return NaN;
  const parsed=new Date(value+'T00:00:00Z');
  return Number.isFinite(+parsed)&&parsed.toISOString().slice(0,10)===value ? +parsed : NaN;
}
export function statsRange(from,to){
  if(from==null&&to==null){
    to=localDate(new Date()); from=localDate(new Date(Date.now()-29*86400000));
  }
  const days=(day(to)-day(from))/86400000;
  if(!Number.isFinite(days)||days<0||days>89)throw new HttpError(400,'请选择不超过 90 天的有效档期日期范围。');
  return {from,to};
}
const fields=['title','slots','active_slots','max_seats','reserved_seats','pending','confirmed','completed','cancelled','rejected','expired'];
const columns=['厨房','档期','开放档期','可接待名额','已占名额','待主人确认','已确认','已完成','已取消','未接受','已过期'];
export async function hostStats(actor,{from,to},all=false,db=query) {
  if(!actor)throw new HttpError(401,'请先登录。');
  if(all&&actor.role!=='admin')throw new HttpError(403,'此统计仅管理员可访问。');
  const range=statsRange(from,to);
  await expirePending(actor,null,db);
  const {rows}=await db(`
    WITH owned AS (
      SELECT k.id,k.title,k.capacity FROM kitchens k
      WHERE NOT k.is_demo AND ($4::boolean OR EXISTS(
        SELECT 1 FROM kitchen_members m WHERE m.kitchen_id=k.id AND m.user_id=$3
      ))
    ), period AS (
      SELECT s.id,s.kitchen_id,
        CASE WHEN s.date_local+s.start_minute*interval '1 minute'>CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Shanghai'
          THEN LEAST(s.capacity,o.capacity) ELSE s.capacity END AS capacity,
        s.reserved,s.active FROM slots s
      JOIN owned o ON o.id=s.kitchen_id
      WHERE s.date_local BETWEEN $1::date AND $2::date
    ), slots_count AS (
      SELECT kitchen_id,count(*)::int AS slots,count(*) FILTER (WHERE active)::int AS active_slots,
        sum(capacity)::int AS max_seats,sum(reserved)::int AS reserved_seats
      FROM period GROUP BY kitchen_id
    ), booking_count AS (
      SELECT p.kitchen_id,count(*) FILTER (WHERE b.status='pending')::int AS pending,
        count(*) FILTER (WHERE b.status='confirmed')::int AS confirmed,
        count(*) FILTER (WHERE b.status='completed')::int AS completed,
        count(*) FILTER (WHERE b.status='cancelled')::int AS cancelled,
        count(*) FILTER (WHERE b.status='rejected')::int AS rejected,
        count(*) FILTER (WHERE b.status='expired')::int AS expired
      FROM period p JOIN bookings b ON b.slot_id=p.id GROUP BY p.kitchen_id
    )
    SELECT o.title,
      COALESCE(s.slots,0) AS slots,COALESCE(s.active_slots,0) AS active_slots,
      COALESCE(s.max_seats,0) AS max_seats,COALESCE(s.reserved_seats,0) AS reserved_seats,
      COALESCE(b.pending,0) AS pending,COALESCE(b.confirmed,0) AS confirmed,COALESCE(b.completed,0) AS completed,
      COALESCE(b.cancelled,0) AS cancelled,COALESCE(b.rejected,0) AS rejected,COALESCE(b.expired,0) AS expired
    FROM owned o LEFT JOIN slots_count s ON s.kitchen_id=o.id LEFT JOIN booking_count b ON b.kitchen_id=o.id
    ORDER BY o.title,o.id`,[range.from,range.to,actor.id,all]);
  return rows;
}
function csvCell(value) {
  let text=String(value??'');
  // Remove embedded line-control characters and neutralize spreadsheet formulas,
  // including fullwidth operators which some importers normalize.
  const suspicious=/^\s*[=+\-@＝＋－＠]|^[\t\r\n]/.test(text);
  text=text.replace(/[\r\n\t]+/g,' ');
  if(suspicious)text="'"+text;
  return '"'+text.replaceAll('"','""')+'"';
}
export function statsCsv(rows){
  return '\uFEFF'+[columns,...rows.map(row=>fields.map(k=>row[k]))].map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n';
}
