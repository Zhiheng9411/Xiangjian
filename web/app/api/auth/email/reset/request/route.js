import {api,jsonBody} from '../../../../../../lib/server/http.mjs';
import {configuredEmailActions} from '../../../../../../lib/server/email-actions.mjs';

export const runtime='nodejs';
export async function POST(request){
 return api(request,async()=>{
  const service=configuredEmailActions();

  const input=await jsonBody(request);
  const result=await service.requestReset(input.email);
  return Response.json(result,{status:202,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
 });
}
