import {publicSlotPage} from '../../../../../lib/server/booking.mjs';
import {miniApi} from '../../../../../lib/server/mini-http.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export function GET(request: Request) {
  return miniApi(request,async()=>{
    const params=new URL(request.url).searchParams;
    const page=params.get('page');
    return publicSlotPage(params.get('kitchen'),page===null?undefined:Number(page));
  });
}