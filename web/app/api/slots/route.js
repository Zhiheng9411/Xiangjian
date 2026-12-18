import {requireActor} from '../../../lib/server/auth.mjs';
import {createSlot,publicSlotPage,setSlotActive} from '../../../lib/server/booking.mjs';
import {api,jsonBody} from '../../../lib/server/http.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export function GET(request) {
  const params=new URL(request.url).searchParams;
  return api(request,async()=>Response.json(await publicSlotPage(params.get('kitchen'),params.get('page')),{headers:{'Cache-Control':'no-store'}}));
}
export function POST(request) {
  return api(request,async()=>createSlot(await requireActor(),await jsonBody(request)));
}
export function PATCH(request) {
  return api(request,async()=>setSlotActive(await requireActor(),await jsonBody(request)));
}
