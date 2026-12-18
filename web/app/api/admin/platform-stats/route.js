import {requireActor} from '../../../../lib/server/auth.mjs';
import {api} from '../../../../lib/server/http.mjs';
import {platformStats} from '../../../../lib/server/platform-stats.mjs';

export const runtime='nodejs';
export const dynamic='force-dynamic';

export const GET=request=>api(request,async()=>{
  const actor=await requireActor();
  const params=new URL(request.url).searchParams;
  return platformStats(actor,{from:params.get('from'),to:params.get('to')});
});
