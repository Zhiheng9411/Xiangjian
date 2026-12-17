import {requireActor} from '../../../lib/server/auth.mjs';
import {createSlot,readPublicSlots,setSlotActive} from '../../../lib/server/booking.mjs';
import {api,jsonBody} from '../../../lib/server/http.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export function GET(request) {
  return api(request,async()=>Response.json({slots:await readPublicSlots(new URL(request.url).searchParams.get('kitchen'))},{headers:{'Cache-Control':'no-store'}}));
}
export function POST(request) {
  return api(request,async()=>createSlot(await requireActor(),await jsonBody(request)));
}
export function PATCH(request) {
  return api(request,async()=>setSlotActive(await requireActor(),await jsonBody(request)));
}
