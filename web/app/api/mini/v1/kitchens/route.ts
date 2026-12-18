import {kitchenPage} from '../../../../../lib/catalog.ts';
import {readFilters,pageSize} from '../../../../../lib/visitor.ts';
import {toMiniKitchen} from '../../../../../lib/mini-contract.ts';
import {miniApi} from '../../../../../lib/server/mini-http.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export function GET(request: Request) {
  return miniApi(request,async()=>{
    const state=readFilters(Object.fromEntries(new URL(request.url).searchParams));
    const {items,total}=await kitchenPage(state);
    const page=state.page??1;
    const origin=process.env.SITE_URL||new URL(request.url).origin;
    return {items:items.map((item: any)=>toMiniKitchen(item,origin)),total,page,pageSize,more:page*pageSize<total};
  });
}