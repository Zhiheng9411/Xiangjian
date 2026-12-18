import {readTrips} from '../../../../../../lib/server/booking.mjs';
import {miniApi} from '../../../../../../lib/server/mini-http.mjs';
import {requireMiniActor} from '../../../../../../lib/server/mini-auth.mjs';
import {toMiniHostTrip} from '../../../../../../lib/mini-contract.ts';

export const runtime='nodejs';
export const dynamic='force-dynamic';

export function GET(request: Request) {
  return miniApi(request,async()=>{
    const actor=await requireMiniActor(request);
    const params=new URL(request.url).searchParams;
    const trips=await readTrips(actor,{managed:params.get('page')??undefined});
    return {
      items:trips.managed.map(toMiniHostTrip),
      kitchens:trips.kitchens,
      more:trips.more.managed,
    };
  });
}
