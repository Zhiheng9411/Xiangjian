import { randomUUID, randomBytes, createHash } from 'node:crypto';
import { query, transaction } from './db.mjs';
import { chargeUpload } from './rate-limit.mjs';
import { HttpError } from './http.mjs';
import { validKitchen, missingMedia, validKind, validModes, validPoint, validEmail, prepareImage } from './owner-rules.mjs';
const fields='id,slug,title,area,province,intro,price_fen,capacity,modes,status,rejection_note,updated_at,public_lng,public_lat,public_crs,deposit_mode,deposit_value';
const field = fields.split(',').map(x=>'k.'+x).join(',');
const editable = new Set(['draft','rejected']);
const locked=()=>new HttpError(409,'该厨房当前不能编辑。已发布项需先下架才能修改。');
const hashed=token=>createHash('sha256').update(token).digest('hex');
const validate = f => {
  try{return f();}catch(e){ if(e.ownerValidation)throw new HttpError(400,e.message);throw e;}
};
const adminOnly=a=>{if(a.role!=='admin')throw new HttpError(403,'仅管理员可执行。');};
async function access(tx, actor, id) {
  const {rows}=await tx.query(
    'SELECT '+field+', k.is_demo FROM kitchens k WHERE k.id=$1 AND (k.is_demo=false) AND ($2 OR EXISTS (SELECT 1 FROM kitchen_members m WHERE m.kitchen_id=k.id AND m.user_id=$3)) FOR UPDATE OF k',
    [id,actor.role==='admin',actor.id]);
  const k=rows[0];
  if(!k)throw new HttpError(404,'找不到该厨房或没有管理权限。');
  return k;
}
const lookupMedia=(tx,id)=>tx.query('SELECT id, kind FROM kitchen_media WHERE kitchen_id=$1 ORDER BY created_at,id',[id]).then(x=>x.rows);
export async function listKitchens(actor, all=false) {
  if(all)adminOnly(actor);
  const {rows}=await query(
    'SELECT '+field+' FROM kitchens k WHERE k.is_demo=false AND ($1 OR EXISTS(SELECT 1 FROM kitchen_members m WHERE m.kitchen_id=k.id AND m.user_id=$2)) ORDER BY k.updated_at DESC LIMIT 100',
    [all,actor.id]);
  return Promise.all(rows.map(async row=>({...row,media:await lookupMedia({query},row.id)})));
}
export async function createKitchen(actor,input) {
  const draft=validate(()=>validKitchen(input));
  const proxy=input.proxy === true;
  if(proxy)adminOnly(actor);
  const id=randomUUID(), slug='kitchen-'+id;
  return transaction(async tx=>{
    const {rows}=await tx.query(
      'INSERT INTO kitchens(id,slug,title,area,province,intro,price_fen,capacity,modes,status,creator_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING '+fields,
      [id,slug,draft.title,draft.area,draft.province,draft.intro,draft.priceFen,draft.capacity,[],'draft',actor.id]);
    if(!proxy)await tx.query('INSERT INTO kitchen_members(kitchen_id,user_id,role) VALUES($1,$2,$3)',[id,actor.id,'owner']);
    return {...rows[0],media:[]};
  });
}
export async function updateKitchen(actor,id,input) {
  const draft=validate(()=>validKitchen(input));
  return transaction(async tx=>{
    const k=await access(tx,actor,id);
    if(!editable.has(k.status))throw locked();
    if(draft.capacity<k.capacity){
      const conflict=await tx.query(`SELECT 1 FROM slots WHERE kitchen_id=$1 AND reserved>$2
        AND date_local+start_minute*interval '1 minute'>clock_timestamp() AT TIME ZONE 'Asia/Shanghai' LIMIT 1`,[id,draft.capacity]);
      if(conflict.rows.length)throw new HttpError(409,'未来档期已有确认人数超过新上限，请先协调已有预约。');
    }
    await tx.query('UPDATE kitchens SET title=$2,area=$3,province=$4,intro=$5,price_fen=$6,capacity=$7,updated_at=CURRENT_TIMESTAMP WHERE id=$1',
      [id,draft.title,draft.area,draft.province,draft.intro,draft.priceFen,draft.capacity]);
    return true;
  });
}
export async function uploadMedia(actor,id,kind,file) {
  if(!validKind(kind))throw new HttpError(400,'照片类别无效。');
  // Fail early if caller has no permissions, before decoding.
  await transaction(tx=>access(tx,actor,id).then(k=>{if(!editable.has(k.status))throw locked();}));
  if(file instanceof Blob && file.size>0 && file.size<=8*1024*1024){
    const retry=await chargeUpload(actor.id,file.size);
    if(retry)throw new HttpError(429,'本小时上传数量或总大小已达上限，请下个整点再试。',{'Retry-After':String(retry)});
  }
  let bytes;
  try {bytes=await prepareImage(file);}catch(e){if(e.ownerValidation)throw new HttpError(400,e.message);throw e;}
  return transaction(async tx=>{
    const k=await access(tx,actor,id);
    if(!editable.has(k.status))throw locked();
    if(kind!=='extra')await tx.query('DELETE FROM kitchen_media WHERE kitchen_id=$1 AND kind=$2',[id,kind]);
    else {
      const media=await lookupMedia(tx,id);
      if(media.filter(m=>m.kind==='extra').length>=10)throw new HttpError(409,'其他照片最多 10 张。');
    }
    const mediaId=randomUUID();
    await tx.query('INSERT INTO kitchen_media(id,kitchen_id,kind,mime,bytes) VALUES($1,$2,$3,$4,$5)',[mediaId,id,kind,'image/webp',bytes]);
    await tx.query('UPDATE kitchens SET updated_at=CURRENT_TIMESTAMP WHERE id=$1',[id]);
    return {id:mediaId,kind};
  });
}
export async function removeMedia(actor,id,mediaId){
  return transaction(async tx=>{
    const k=await access(tx,actor,id);
    if(!editable.has(k.status))throw locked();
    const {rowCount}=await tx.query('DELETE FROM kitchen_media WHERE kitchen_id=$1 AND id=$2',[id,mediaId]);
    return rowCount>0;
  });
}
export async function moveKitchen(actor,id,action,input={}) {
  if(action!=='submit')adminOnly(actor);
  const modes=action==='publish'?validate(()=>validModes(input.modes)):null;
  const point=action==='publish'?validate(()=>validPoint(input)):[null,null,null];
  return transaction(async tx=>{
    const k=await access(tx,actor,id);
    let state,note=null;
    if(action==='submit'||action==='publish'){
      if(action==='submit'&&!editable.has(k.status))throw locked();
      if(action==='publish'&&k.status!=='submitted')throw new HttpError(409,'仅待审核厨房可发布。');
      if(!k.title||!k.area||!k.intro||!k.price_fen||!k.capacity)throw new HttpError(409,'请先补齐厨房资料。');
      const missing=missingMedia((await lookupMedia(tx,id)).map(m=>m.kind));
      if(missing.length)throw new HttpError(409,'厨房、环境、食材、烹饪过程、菜品五类照片必须备齐。');
      state=action==='submit'?'submitted':'published';
    } else if(action==='reject'){
      if(k.status!=='submitted')throw new HttpError(409,'仅待审核厨房可退回。');
      note=typeof input.note==='string'?input.note.trim().slice(0,350):'';
      if(!note)throw new HttpError(400,'请填写退回原因。');
      state='rejected';
    } else if(action==='unpublish'){
      if(k.status!=='published')throw new HttpError(409,'厨房未发布。');
      state='draft';
    } else throw new HttpError(400,'未知厨房操作。');
    await tx.query('UPDATE kitchens SET status=$2,rejection_note=$3,modes=COALESCE($4::text[],modes),public_lng=CASE WHEN $5 THEN $6 ELSE public_lng END,public_lat=CASE WHEN $5 THEN $7 ELSE public_lat END,public_crs=CASE WHEN $5 THEN $8 ELSE public_crs END,updated_at=CURRENT_TIMESTAMP WHERE id=$1',
      [id,state,note,modes,action==='publish',...point]);
    return {status:state};
  });
}
export async function createInvite(actor,id,emailValue){
  adminOnly(actor);
  const email=validate(()=>validEmail(emailValue));
  const token=randomBytes(32).toString('base64url');
  await transaction(async tx=>{
    await access(tx,actor,id);
    await tx.query('UPDATE invites SET used_at=CURRENT_TIMESTAMP WHERE kitchen_id=$1 AND email=$2 AND used_at IS NULL',[id,email]);
    await tx.query("INSERT INTO invites(token_hash,kitchen_id,email,expires_at,created_by) VALUES($1,$2,$3,CURRENT_TIMESTAMP + interval '72 hours',$4)",
      [hashed(token),id,email,actor.id]);
  });
  return {path:'/host/claim?token='+token};
}
export async function claimInvite(actor,token){
  if(typeof token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(token))throw new HttpError(400,'邀请链接无效。');
  return transaction(async tx=>{
    // Use the same lock order as createInvite: kitchen, then invite.
    const params=[hashed(token),actor.email];
    const eligible="token_hash=$1 AND lower(email)=lower($2) AND used_at IS NULL AND expires_at>clock_timestamp()";
    await tx.query('SELECT id FROM kitchens WHERE id=(SELECT kitchen_id FROM invites WHERE '+eligible+') FOR UPDATE',params);
    const {rows}=await tx.query('UPDATE invites SET used_at=clock_timestamp() WHERE '+eligible+' RETURNING kitchen_id',params);
    if(!rows[0])throw new HttpError(409,'邀请已失效、已使用，或与当前登录邮箱不匹配。');
    await tx.query("INSERT INTO kitchen_members(kitchen_id,user_id,role) VALUES($1,$2,'owner') ON CONFLICT DO NOTHING",[rows[0].kitchen_id,actor.id]);
    return {kitchenId:rows[0].kitchen_id};
  });
}
