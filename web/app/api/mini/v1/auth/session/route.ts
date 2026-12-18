import {miniApi} from '../../../../../../lib/server/mini-http.mjs';
import {requireMiniActor} from '../../../../../../lib/server/mini-auth.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export function GET(request: Request) {
  return miniApi(request,async()=>({actor:await requireMiniActor(request)}));
}