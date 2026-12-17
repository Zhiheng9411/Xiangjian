import {requireActor} from '../../../../lib/server/auth.mjs';
import {amapConfigured,findAmapPoi,normalizeAmapInput} from '../../../../lib/server/amap.mjs';
import {api,HttpError,jsonBody} from '../../../../lib/server/http.mjs';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const recent=new Map();
const windowMs=60000;
const maxTracked=1000;
function limit(id){
  const now=Date.now();
  for(const [key,window] of recent){if(window.reset<=now)recent.delete(key);}
  const existing=recent.get(id);
  if(existing){
    if(existing.count>=12)throw new HttpError(429,'地点搜索操作过于频繁，请稍后再试。');
    existing.count++;
  }else{
    if(recent.size>=maxTracked)throw new HttpError(429,'地点搜索繁忙，请稍后再试。');
    recent.set(id,{count:1,reset:now+windowMs});
  }
}
export const GET=request=>api(request,async()=>{
  await requireActor('admin');
  return {enabled:amapConfigured()};
});
export const POST=request=>api(request,async()=>{
  const actor=await requireActor('admin');
  if(!amapConfigured())throw new HttpError(503,'高德地点搜索未启用，仍可手动填写大致坐标。');
  const input=normalizeAmapInput(await jsonBody(request));
  limit(actor.id);
  return {points:await findAmapPoi(input)};
});
