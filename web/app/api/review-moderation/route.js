import {getActor,requireActor} from '../../../lib/server/auth.mjs';
import {api,jsonBody} from '../../../lib/server/http.mjs';
import {listModeration,moderateReview,reviewPermission} from '../../../lib/server/review-moderation.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export function GET(request) {
  return api(request,async()=>{
    const params=new URL(request.url).searchParams;
    if(params.has('kitchen')) return reviewPermission(await getActor(),params.get('kitchen'));
    return listModeration(await requireActor('admin'));
  });
}
export function POST(request) {
  return api(request,async()=>moderateReview(await requireActor(),await jsonBody(request)));
}
