import {kitchenPage} from '../../../lib/catalog';
import {readFilters} from '../../../lib/visitor';
import {api,HttpError,jsonBody} from '../../../lib/server/http.mjs';
import {getActor,requireActor} from '../../../lib/server/auth.mjs';
import {query} from '../../../lib/server/db.mjs';
const userIds=async (id:string)=>{
  const {rows}=await query(`SELECT f.kitchen_id id FROM favorites f JOIN kitchens k ON k.id=f.kitchen_id
    WHERE f.user_id=$1 AND k.status='published' AND NOT k.is_demo ORDER BY f.created_at DESC,f.kitchen_id`,[id]);
  return rows.map((r:{id:string})=>r.id);
};
export async function GET(request:Request) {
  return api(request,async()=>{
    const actor=await getActor();
    return {authenticated:!!actor,ids:actor?await userIds(actor.id):[]};
  });
}
export async function PUT(request:Request) {
  return api(request,async()=>{
    const actor=await requireActor();
    const {id,saved}=await jsonBody(request);
    if(typeof id!=='string'||id.length>100||typeof saved!=='boolean')throw new HttpError(400,'收藏参数不正确。');
    if(saved)await query(`INSERT INTO favorites(user_id,kitchen_id) SELECT $1,id FROM kitchens
      WHERE id=$2 AND status='published' AND NOT is_demo ON CONFLICT DO NOTHING`,[actor.id,id]);
    else await query('DELETE FROM favorites WHERE user_id=$1 AND kitchen_id=$2',[actor.id,id]);
    return {authenticated:true,ids:await userIds(actor.id)};
  });
}

// Resolve local favourites against the public directory without importing them.
export async function POST(request:Request){
  return api(request,async()=>{
    const state=readFilters(Object.fromEntries(new URL(request.url).searchParams));
    const actor=await getActor();
    if(actor)return kitchenPage(state,{userId:actor.id});
    const {ids}=await jsonBody(request);
    if(!Array.isArray(ids)||ids.some(id=>typeof id!=='string'||id.length>100))
      throw new HttpError(400,'收藏编号无效。');
    return kitchenPage(state,{ids});
  });
}
