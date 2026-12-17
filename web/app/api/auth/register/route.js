import {api} from '../../../../lib/server/http.mjs';
import {register} from '../../../../lib/server/auth.mjs';
export const runtime='nodejs';
export async function POST(request){
 return api(request,async()=>Response.json({actor:await register(request)},{status:201,headers:{'Cache-Control':'no-store'}}));
}
