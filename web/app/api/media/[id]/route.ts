import {api,HttpError} from '../../../../lib/server/http.mjs';
import {getActor} from '../../../../lib/server/auth.mjs';
import {query} from '../../../../lib/server/db.mjs';
export const runtime='nodejs';
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}) {
  return api(request,async()=>{
    const {id}=await params;
    if(!/^[a-z0-9-]{1,80}$/i.test(id))throw new HttpError(404,'没有找到照片。');
    const actor=await getActor();
    const {rows}=await query(`SELECT m.bytes,m.mime,k.status FROM kitchen_media m JOIN kitchens k ON k.id=m.kitchen_id
      WHERE m.id=$1 AND (k.status='published' OR $2='admin' OR EXISTS (
        SELECT 1 FROM kitchen_members x WHERE x.kitchen_id=k.id AND x.user_id=$3))`,[id,actor?.role??'',actor?.id??'']);
    if(!rows[0])throw new HttpError(404,'没有找到照片。');
    const {bytes,mime}=rows[0];
    return new Response(new Uint8Array(bytes),{headers:{'Content-Type':mime,'X-Content-Type-Options':'nosniff',
      'Cache-Control':'private, no-store','Content-Disposition':'inline'}});
  });
}
