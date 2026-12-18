import {miniApi} from '../../../../../../lib/server/mini-http.mjs';
import {logoutMini} from '../../../../../../lib/server/mini-auth.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export function POST(request: Request) {
  return miniApi(request,async()=>{
    await logoutMini(request);
    return {ok:true};
  });
}