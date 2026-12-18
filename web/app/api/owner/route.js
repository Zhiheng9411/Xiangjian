import { requireActor } from '../../../lib/server/auth.mjs';
import { api, HttpError, jsonBody } from '../../../lib/server/http.mjs';
import { claimInvite, createInvite, createKitchen, listKitchens, moveKitchen, removeMedia, updateKitchen, uploadMedia } from '../../../lib/server/owner.mjs';
import { updateKitchenDepositPolicy } from '../../../lib/server/payments.mjs';
export const runtime='nodejs';
async function boundedForm(request, content) {
  const reader=request.body?.getReader();
  if(!reader) throw new HttpError(400,'照片表单无效。');
  let size=0;
  const pieces=[];
  try {
    for (;;) {
      const next=await reader.read();
      if(next.done) break;
      size+=next.value.byteLength;
      if(size>9*1024*1024) {
        await reader.cancel().catch(()=>{});
        throw new HttpError(413,'照片超过大小限制。');
      }
      pieces.push(next.value);
    }
  } finally {reader.releaseLock();}
  return new Response(Buffer.concat(pieces),{headers:{'Content-Type':content}}).formData()
    .catch(()=>{throw new HttpError(400,'照片表单无效。');});
}
export const dynamic='force-dynamic';
export const GET=request=>api(request,async()=>{
  const actor=await requireActor();
  return Response.json({kitchens:await listKitchens(actor,new URL(request.url).searchParams.get('scope')==='admin')},{headers:{'Cache-Control':'no-store'}});
});
export const POST=request=>api(request,async()=>{
  const actor=await requireActor();
  const content=request.headers.get('content-type')||'';
  if(content.startsWith('multipart/form-data')){
    if(Number(request.headers.get('content-length'))>9*1024*1024)throw new HttpError(413,'照片超过大小限制。');
    const form=await boundedForm(request,content);
    const id=form.get('id'), kind=form.get('kind'), file=form.get('file');
    if(typeof id!=='string'||typeof kind!=='string')throw new HttpError(400,'照片参数无效。');
    return Response.json({media:await uploadMedia(actor,id,kind,file)});
  }
  const body=await jsonBody(request);
  if(!body || typeof body!=='object' || Array.isArray(body))throw new HttpError(400,'无效请求。');
  const {action,id}=body;
  if(action==='create')return Response.json({kitchen:await createKitchen(actor,body)},{status:201});
  if(action==='claim')return Response.json(await claimInvite(actor,body.token));
  if(typeof id!=='string')throw new HttpError(400,'缺少厨房 ID。');
  if(action==='update')return Response.json({saved:await updateKitchen(actor,id,body)});
  if(action==='deposit')return Response.json({policy:await updateKitchenDepositPolicy(actor,id,body)});
  if(action==='remove')return Response.json({removed:await removeMedia(actor,id,body.mediaId)});
  if(action==='invite')return Response.json(await createInvite(actor,id,body.email),{headers:{'Cache-Control':'no-store'}});
  if(['submit','publish','reject','unpublish'].includes(action))return Response.json(await moveKitchen(actor,id,action,body));
  throw new HttpError(400,'未知厨房操作。');
});
