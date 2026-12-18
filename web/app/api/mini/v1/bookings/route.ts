import {createBooking,readTrips,updateBooking} from '../../../../../lib/server/booking.mjs';
import {jsonBody,HttpError} from '../../../../../lib/server/http.mjs';
import {miniApi} from '../../../../../lib/server/mini-http.mjs';
import {requireMiniActor} from '../../../../../lib/server/mini-auth.mjs';
import {createDepositOrder,paymentsEnabled} from '../../../../../lib/server/payments.mjs';
import {toMiniTrip} from '../../../../../lib/mini-contract.ts';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export function GET(request: Request) {
  return miniApi(request,async()=>{
    const actor=await requireMiniActor(request);
    const params=new URL(request.url).searchParams;
    const trips=await readTrips(actor,{guest:params.get('page')??undefined});
    return {items:trips.guest.map(toMiniTrip),more:trips.more.guest};
  });
}
export function POST(request: Request) {
  return miniApi(request,async()=>{
    const actor=await requireMiniActor(request);
    const input=await jsonBody(request);
    const booking=await createBooking(actor,{
      kitchenId:input.kitchenId,slotId:input.slotId,mode:input.mode,party:input.party,idempotencyKey:input.idempotencyKey,
    });
    let payment=null;
    if(paymentsEnabled()&&booking.status==='pending'){
      payment=await createDepositOrder(booking.id);
    }
    return {booking,payment};
  });
}
export function PATCH(request: Request) {
  return miniApi(request,async()=>{
    const actor=await requireMiniActor(request);
    const input=await jsonBody(request);
    if(input.status!=='cancelled')throw new HttpError(400,'小程序只允许取消预约。');
    const booking=await updateBooking(actor,{bookingId:input.bookingId,status:'cancelled'});
    return {booking};
  });
}
