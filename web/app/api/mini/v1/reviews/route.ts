import {createReview} from '../../../../../lib/server/booking.mjs';
import {jsonBody} from '../../../../../lib/server/http.mjs';
import {miniApi} from '../../../../../lib/server/mini-http.mjs';
import {requireMiniActor} from '../../../../../lib/server/mini-auth.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export function POST(request: Request) {
  return miniApi(request,async()=>{
    const actor=await requireMiniActor(request);
    const input=await jsonBody(request);
    const review=await createReview(actor,{bookingId:input.bookingId,score:input.score,note:input.note});
    return {review};
  });
}