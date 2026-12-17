import {requireActor} from '../../../lib/server/auth.mjs';
import {createReview} from '../../../lib/server/booking.mjs';
import {api,jsonBody} from '../../../lib/server/http.mjs';
export const runtime='nodejs';
export function POST(request) {
  return api(request,async()=>createReview(await requireActor(),await jsonBody(request)));
}
