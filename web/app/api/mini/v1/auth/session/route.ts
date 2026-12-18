import {miniApi} from '../../../../../../lib/server/mini-http.mjs';
import {requireMiniActor} from '../../../../../../lib/server/mini-auth.mjs';
import {query} from '../../../../../../lib/server/db.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export function GET(request: Request) {
  return miniApi(request,async()=>{
    const actor=await requireMiniActor(request);
    const membership=(await query(
      'SELECT EXISTS(SELECT 1 FROM kitchen_members WHERE user_id=$1) AS host',[actor.id])).rows[0];
    return {actor,host:actor.role==='admin'||!!membership?.host};
  });
}
