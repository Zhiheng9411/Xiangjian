import {requireActor} from '../../../lib/server/auth.mjs';
import {createBooking,readTrips,updateBooking} from '../../../lib/server/booking.mjs';
import {api,jsonBody} from '../../../lib/server/http.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export function GET(request) {
  return api(request,async()=>Response.json(await readTrips(await requireActor()),{headers:{'Cache-Control':'no-store'}}));
}
export function POST(request) {
  return api(request,async()=>createBooking(await requireActor(),await jsonBody(request)));
}
export function PATCH(request) {
  return api(request,async()=>updateBooking(await requireActor(),await jsonBody(request)));
}
