import {updateBooking} from '../../../../../../../lib/server/booking.mjs';
import {jsonBody,HttpError} from '../../../../../../../lib/server/http.mjs';
import {miniApi} from '../../../../../../../lib/server/mini-http.mjs';
import {requireMiniActor} from '../../../../../../../lib/server/mini-auth.mjs';

export const runtime='nodejs';
export const dynamic='force-dynamic';

const allowed=new Set(['confirmed','rejected','completed','cancelled']);

export function POST(request: Request) {
  return miniApi(request,async()=>{
    const actor=await requireMiniActor(request);
    const input=await jsonBody(request);
    if(!allowed.has(input.status))throw new HttpError(400,'不支持的主人操作。');
    const booking=await updateBooking(actor,{bookingId:input.bookingId,status:input.status});
    return {booking};
  });
}
