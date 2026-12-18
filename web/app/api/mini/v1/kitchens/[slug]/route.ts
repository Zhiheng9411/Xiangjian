import {getKitchen} from '../../../../../../lib/catalog.ts';
import {toMiniKitchen} from '../../../../../../lib/mini-contract.ts';
import {miniApi} from '../../../../../../lib/server/mini-http.mjs';
import {HttpError} from '../../../../../../lib/server/http.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(request: Request,{params}:{params:Promise<{slug:string}>}) {
  return miniApi(request,async()=>{
    const {slug}=await params;
    const item=await getKitchen(slug);
    if(!item)throw new HttpError(404,'找不到这家厨房。');
    return {kitchen:toMiniKitchen(item,process.env.SITE_URL||new URL(request.url).origin,true)};
  });
}