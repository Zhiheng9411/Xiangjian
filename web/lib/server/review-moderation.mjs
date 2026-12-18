import {randomUUID} from 'node:crypto';
import {query,transaction} from './db.mjs';
import {HttpError} from './http.mjs';

function identifier(value,label) {
  if(typeof value!=='string'||!/^[a-z0-9_-]{1,100}$/i.test(value)) throw new HttpError(400,label+'无效。');
  return value;
}
function noteOf(value,max) {
  const note=typeof value==='string'?value.trim():'';
  if(!note||note.length>max) throw new HttpError(400,'请填写不超过 '+max+' 字的内容。');
  return note;
}
function requireAdmin(actor) {
  if(actor?.role!=='admin') throw new HttpError(403,'仅管理员可处理举报。');
}

async function canManage(find,actor,kitchenId) {
  if(!actor) return false;
  return !!(await find('SELECT 1 FROM kitchen_members WHERE kitchen_id=$1 AND user_id=$2 AND role=\'owner\'',[kitchenId,actor.id])).rows.length;
}
export async function reviewPermission(actor,kitchenId) {
  return {canManage:await canManage(query,actor,identifier(kitchenId,'厨房'))};
}

// Reports and internal decisions never go through the public catalogue.
export async function listModeration(actor) {
  requireAdmin(actor);
  const [reports,hidden]=await Promise.all([
    query('SELECT p.id,p.review_id,p.note AS reason,r.note AS review_note,r.score,k.title'
      +' FROM review_reports p JOIN reviews r ON r.id=p.review_id JOIN kitchens k ON k.id=r.kitchen_id'
      +' WHERE p.resolved_at IS NULL ORDER BY p.created_at,p.id LIMIT 100'),
    query('SELECT r.id AS review_id,r.note AS review_note,r.score,k.title'
      +' FROM reviews r JOIN kitchens k ON k.id=r.kitchen_id'
      +' WHERE r.moderated_at IS NOT NULL ORDER BY r.moderated_at DESC,r.id LIMIT 100')
  ]);
  return {reports:reports.rows,hidden:hidden.rows};
}

export async function moderateReview(actor,body) {
  if(!actor) throw new HttpError(401,'请先登录。');
  const action=body?.action;
  if(!['reply','report','hide','restore','dismiss'].includes(action)) throw new HttpError(400,'无效的评价操作。');
  if(['hide','restore','dismiss'].includes(action)) requireAdmin(actor);
  if(action==='dismiss') {
    const reportId=identifier(body?.reportId,'举报');
    const entry=await query('UPDATE review_reports SET resolved_at=now() WHERE id=$1 AND resolved_at IS NULL RETURNING id',[reportId]);
    if(!entry.rows.length) throw new HttpError(409,'这条举报已处理或不存在。');
    return {ok:true};
  }
  const reviewId=identifier(body?.reviewId,'评价');
  return transaction(async tx=>{
    const review=(await tx.query('SELECT r.id,r.kitchen_id,r.moderated_at,k.status,k.is_demo'
      +' FROM reviews r JOIN kitchens k ON k.id=r.kitchen_id WHERE r.id=$1 FOR UPDATE OF r',[reviewId])).rows[0];
    if(!review) throw new HttpError(404,'找不到这条评价。');
    if(action==='hide'){
      await tx.query('UPDATE reviews SET moderated_at=COALESCE(moderated_at,now()) WHERE id=$1',[reviewId]);
      await tx.query('UPDATE review_reports SET resolved_at=now() WHERE review_id=$1 AND resolved_at IS NULL',[reviewId]);
      return {ok:true};
    }
    if(action==='restore'){
      await tx.query('UPDATE reviews SET moderated_at=NULL WHERE id=$1',[reviewId]);
      return {ok:true};
    }
    if(!(await canManage(tx.query.bind(tx),actor,review.kitchen_id))) throw new HttpError(403,'只有该厨房的主人可以操作。');
    if(review.moderated_at||review.status!=='published'||review.is_demo) throw new HttpError(409,'这条评价当前不公开。');
    if(action==='reply') {
      const note=noteOf(body?.note,600);
      const reply=await tx.query('INSERT INTO review_replies(review_id,author_id,note) VALUES ($1,$2,$3)'
        +' ON CONFLICT (review_id) DO UPDATE SET note=EXCLUDED.note,updated_at=now()'
        +' WHERE review_replies.author_id=EXCLUDED.author_id RETURNING review_id',[reviewId,actor.id,note]);
      if(!reply.rows.length)throw new HttpError(403,'只能编辑自己发布的回复。');
      return {ok:true,reply:note};
    }
    const note=noteOf(body?.note,400);
    const attempt=await tx.query('INSERT INTO review_reports(id,review_id,reporter_id,note) VALUES ($1,$2,$3,$4)'
      +' ON CONFLICT (review_id,reporter_id) DO NOTHING RETURNING id',[randomUUID(),reviewId,actor.id,note]);
    if(!attempt.rows.length) throw new HttpError(409,'你已经举报过这条评价。');
    return {ok:true};
  });
}
