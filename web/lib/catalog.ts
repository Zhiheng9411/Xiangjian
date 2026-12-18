import data from './generated/kitchens.json';
import {pageSize,filterKitchens,type Filters,type Kitchen} from './visitor';
import { query } from './server/db.mjs';

const sampleConfig: Record<string, Pick<Kitchen,'modes'|'categoryPhotos'>> = {
  'chongzhou-chicken': {modes:['meal'],categoryPhotos:{dish:'340',cooking:'17'}},
  'dujiangyan-tofu': {modes:['meal','cooking'],categoryPhotos:{dish:'358',cooking:'355',ingredients:'354'}},
  'qionglai-garden': {modes:['cooking','discuss'],categoryPhotos:{surroundings:'123'}},
  'pengzhou-family': {modes:['meal'],categoryPhotos:{dish:'101'}},
  'dayi-pork': {modes:['meal'],categoryPhotos:{dish:'140'}},
  'pujiang-rice': {modes:['discuss'],categoryPhotos:{kitchen:'213'}},
};
const examples: Kitchen[]=data.map(row=>({...row,slug:row.id,province:'CN-SC',demo:true,...(sampleConfig[row.id]??{modes:[]})}));
const demo = () => process.env.XJ_DEMO==='1';
const visibleReview=`r.moderated_at IS NULL AND NOT EXISTS(
  SELECT 1 FROM kitchen_members own WHERE own.kitchen_id=r.kitchen_id AND own.user_id=r.guest_id)`;
const publicKitchenSql = `SELECT k.id,k.slug,k.title,k.area,k.province,k.intro,k.price_fen,k.capacity,k.modes,
 k.public_lng,k.public_lat,k.public_crs,k.updated_at, m.photos, m.categories,r.count,r.score
 FROM kitchens k
 JOIN LATERAL (
  SELECT array_agg('/api/media/'||id ORDER BY CASE kind WHEN 'dish' THEN 0 WHEN 'cooking' THEN 1 WHEN 'kitchen' THEN 2 ELSE 3 END,created_at) AS photos,
   jsonb_object_agg(kind,'/api/media/'||id) FILTER (WHERE kind<>'extra') AS categories,
   count(*) FILTER (WHERE kind<>'extra') AS required_count
  FROM kitchen_media WHERE kitchen_id=k.id
 ) m ON m.required_count=5
 JOIN LATERAL (SELECT count(*)::int count, avg(score)::float8 score FROM reviews r WHERE r.kitchen_id=k.id AND ${visibleReview}) r ON true
 WHERE k.status='published' AND NOT k.is_demo`;
function shape(r:Record<string,any>):Kitchen {
  return {id:r.id,slug:r.slug,title:r.title,area:r.area,province:r.province,intro:r.intro,activity:'家庭厨房',
    price:r.price_fen/100,unit:'桌',capacity:r.capacity,modes:r.modes,photos:r.photos,xy:[],
    categoryPhotos:r.categories,count:r.count,score:r.score??undefined,steps:[],
    geo:r.public_crs?{crs:r.public_crs,lng:r.public_lng,lat:r.public_lat}:undefined,
    updatedAt:new Date(r.updated_at).toISOString()};
}
export async function getKitchens():Promise<Kitchen[]> {
  if(demo())return examples;
  const {rows}=await query(publicKitchenSql+' ORDER BY k.updated_at DESC,k.id LIMIT 100');
  return rows.map(shape);
}
type Selection={userId:string}|{ids:string[]};
export async function kitchenPage(state:Filters,selection?:Selection){
  const offset=((state.page||1)-1)*pageSize;
  if(demo()){
    const ids=new Set(selection && 'ids' in selection?selection.ids:[]);
    const items=filterKitchens(examples,state).filter(k=>!selection||ids.has(k.id));
    return {items:items.slice(offset,offset+pageSize),total:items.length};
  }
  const args:(string|string[]|number)[]=[state.province,state.area,state.q,offset];
  let saved='';
  if(selection){
    if('userId' in selection){
      saved=' AND EXISTS(SELECT 1 FROM favorites f WHERE f.kitchen_id=k.id AND f.user_id=$5)';
      args.push(selection.userId);
    }else{
      saved=' AND k.id=ANY($5::text[])';
      args.push(selection.ids);
    }
  }
  // Apply filters before counting or selecting a page. Treat % and _ as literal text.
  const {rows}=await query(`SELECT page.*,count(*) OVER()::int AS total FROM (
    ${publicKitchenSql} AND ($1='' OR k.province=$1) AND ($2='' OR k.area=$2)
    AND ($3='' OR strpos(lower(concat_ws(' ',k.title,k.area,'家庭厨房',k.intro)),lower($3))>0)
    ${saved}) page ORDER BY page.updated_at DESC,page.id LIMIT ${pageSize} OFFSET $4`,args);
  return {items:rows.map(shape),total:rows[0]?.total??0};
}
export async function getKitchen(slug:string):Promise<Kitchen|undefined> {
  if(demo())return examples.find(k=>k.slug===slug);
  if(!/^[a-z0-9][a-z0-9-]{0,99}$/.test(slug))return;
  const {rows}=await query(publicKitchenSql+' AND k.slug=$1 LIMIT 1',[slug]);
  if(!rows.length)return;
  const item=shape(rows[0]);
  const reviews=await query(`SELECT r.id,u.display_name AS name,r.score,r.note,t.note AS reply FROM reviews r
    JOIN users u ON u.id=r.guest_id LEFT JOIN review_replies t ON t.review_id=r.id WHERE r.kitchen_id=$1 AND ${visibleReview} ORDER BY r.created_at DESC,r.id LIMIT 30`,[item.id]);
  item.reviews=reviews.rows;
  return item;
}
