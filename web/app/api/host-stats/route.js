import {requireActor} from '../../../lib/server/auth.mjs';
import {api} from '../../../lib/server/http.mjs';
import {hostStats,statsRange,statsCsv} from '../../../lib/server/host-stats.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const GET=request=>api(request,async()=>{
  const actor=await requireActor();
  const p=new URL(request.url).searchParams;
  const range=statsRange(p.get('from'),p.get('to'));
  const rows=await hostStats(actor,range,p.get('scope')==='admin');
  if(p.get('format')==='csv'){
    return new Response(statsCsv(rows),{headers:{
      'Content-Type':'text/csv; charset=utf-8','Cache-Control':'no-store',
      'Content-Disposition':'attachment; filename="xiangjian-'+range.from+'-'+range.to+'.csv"',
      'X-Content-Type-Options':'nosniff'
    }});
  }
  return {range,rows};
});
