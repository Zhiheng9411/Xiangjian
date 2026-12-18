import {miniApi} from '../../../../../../../lib/server/mini-http.mjs';
import {requireMiniActor} from '../../../../../../../lib/server/mini-auth.mjs';
import {getBookingPayment,mockPayDeposit} from '../../../../../../../lib/server/payments.mjs';

export const runtime='nodejs';
export const dynamic='force-dynamic';

export function GET(request: Request,{params}:{params:Promise<{id:string}>}) {
  return miniApi(request,async()=>{
    const actor=await requireMiniActor(request);
    const {id}=await params;
    const payment=await getBookingPayment(actor,id);
    return {payment};
  });
}

export function POST(request: Request,{params}:{params:Promise<{id:string}>}) {
  return miniApi(request,async()=>{
    const actor=await requireMiniActor(request);
    const {id}=await params;
    const payment=await mockPayDeposit(actor,id);
    return {payment};
  });
}
