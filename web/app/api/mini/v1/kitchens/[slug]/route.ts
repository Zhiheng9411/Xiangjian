import {getKitchen} from '../../../../../../lib/catalog.ts';
import {toMiniKitchen} from '../../../../../../lib/mini-contract.ts';
import {miniApi} from '../../../../../../lib/server/mini-http.mjs';
import {HttpError} from '../../../../../../lib/server/http.mjs';
import {query} from '../../../../../../lib/server/db.mjs';
import {depositAmountFen,depositMinutes,paymentsEnabled} from '../../../../../../lib/server/payments.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(request: Request,{params}:{params:Promise<{slug:string}>}) {
  return miniApi(request,async()=>{
    const {slug}=await params;
    const item=await getKitchen(slug);
    if(!item)throw new HttpError(404,'找不到这家厨房。');
    const kitchen:Record<string,unknown>=toMiniKitchen(item,process.env.SITE_URL||new URL(request.url).origin,true);
    if(paymentsEnabled()){
      const policy=(await query(
        'SELECT price_fen,deposit_mode,deposit_value FROM kitchens WHERE id=$1',[item.id])).rows[0];
      const amountFen=policy?depositAmountFen(policy):0;
      kitchen.deposit=amountFen>0?{
        mode:policy.deposit_mode,
        amountFen,
        deadlineMinutes:depositMinutes(),
      }:null;
    }else{
      kitchen.deposit=null;
    }
    return {kitchen};
  });
}
