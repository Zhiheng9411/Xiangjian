import {api} from '../../../../lib/server/http.mjs';
import {logout} from '../../../../lib/server/auth.mjs';
export const runtime='nodejs';
export async function POST(request){
 return api(request,async()=>{await logout(request);return Response.json({actor:null},{headers:{'Cache-Control':'no-store'}});});
}
