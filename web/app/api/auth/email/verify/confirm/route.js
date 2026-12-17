import {api,jsonBody} from '../../../../../../lib/server/http.mjs';
import {configuredEmailActions} from '../../../../../../lib/server/email-actions.mjs';
import {requireActor} from '../../../../../../lib/server/auth.mjs';
export const runtime='nodejs';
export async function POST(request){
 return api(request,async()=>{
  const service=configuredEmailActions();
  const actor=await requireActor();
  const input=await jsonBody(request);
  const result=await service.confirmVerification(actor.id,input.token);
  return Response.json(result,{status:200,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
 });
}
