import {requireActor} from '../../../lib/server/auth.mjs';
import {readBookingMessages,sendBookingMessage} from '../../../lib/server/booking-messages.mjs';
import {api,jsonBody} from '../../../lib/server/http.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';

export function GET(request) {
  return api(request,async()=>readBookingMessages(await requireActor(),new URL(request.url).searchParams.get('booking')));
}
export function POST(request) {
  return api(request,async()=>sendBookingMessage(await requireActor(),await jsonBody(request)));
}
