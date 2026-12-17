import {api} from '../../../../lib/server/http.mjs';
import {login} from '../../../../lib/server/auth.mjs';
export const runtime='nodejs';
export async function POST(request){
 return api(request,async()=>Response.json({actor:await login(request)},{headers:{'Cache-Control':'no-store'}}));
}
