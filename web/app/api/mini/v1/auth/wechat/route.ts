import {jsonBody} from '../../../../../../lib/server/http.mjs';
import {miniApi} from '../../../../../../lib/server/mini-http.mjs';
import {loginWithWechat} from '../../../../../../lib/server/mini-auth.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export function POST(request: Request) {
  return miniApi(request,async()=>{
    const {code}=await jsonBody(request);
    return loginWithWechat(code);
  });
}