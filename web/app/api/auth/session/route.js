import {api} from '../../../../lib/server/http.mjs';
import {getActor} from '../../../../lib/server/auth.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(request){
 return api(request,async()=>Response.json({actor:await getActor()},{headers:{'Cache-Control':'no-store'}}));
}
