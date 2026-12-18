import type {Metadata} from 'next';
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {getActor} from '../../../lib/server/auth.mjs';
import {HttpError} from '../../../lib/server/http.mjs';
import {hostStats,statsRange} from '../../../lib/server/host-stats.mjs';
import {Shell} from '../../shell';
export const dynamic='force-dynamic';
export const metadata:Metadata={title:'接待统计',robots:{index:false,follow:false}};
const fields={slots:'档期',active_slots:'开放档期',max_seats:'档期总名额',reserved_seats:'已占名额',pending:'待确认',confirmed:'已确认',completed:'已完成',cancelled:'已取消',rejected:'未接受',expired:'已过期'} as const;
type Row={title:string}&Record<keyof typeof fields,number>;
export default async function Stats({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
  const actor=await getActor();
  const p=await searchParams;
  const all=p.scope==='admin';
  if(all&&actor?.role!=='admin')notFound();
  const esc=all?'?scope=admin':'';
  let warning='';
  let range=statsRange(null,null);
  try { if(p.from!==undefined||p.to!==undefined)range=statsRange(p.from??'',p.to??''); }
  catch(e){if(!(e instanceof HttpError))throw e;warning=e.message;}
  const rows=(actor?await hostStats(actor,range,all):[]) as Row[];
  const csv=new URLSearchParams({from:range.from,to:range.to,format:'csv',...(all?{scope:'admin'}:{})});
  return <Shell current="host"><div className="host-page"><h1>{all?'全平台接待统计':'我的接待统计'}</h1>
    <p className="muted">按北京时间的到访档期统计；仅包含名额与预约状态，不包含游客资料或收入。</p>
    {!actor?<p><Link className="button button-primary" href={'/account?next='+encodeURIComponent('/host/stats'+esc)}>登录查看接待统计</Link></p>:<>
      <div className="host-card host-form">
        <form className="host-fields" action="/host/stats">
          {all&&<input type="hidden" name="scope" value="admin"/>}
          <label>起始日期<input name="from" type="date" defaultValue={range.from} required/></label>
          <label>结束日期<input name="to" type="date" defaultValue={range.to} required/></label>
          <div className="host-actions"><button className="button button-primary">查看统计</button>
          <a className="button" href={'/api/host-stats?'+csv.toString()}>下载 CSV</a></div>
        </form>
        {!!warning&&<p role="alert">{warning} 已显示默认区间。</p>}
      </div>
      <div className="host-form">
        {!rows.length&&<p className="muted">还没有可管理的厨房。</p>}
        {rows.map((row,i)=><section key={i} className="host-card"><h2>{row.title}</h2>
          <dl className="host-fields">{(Object.entries(fields) as [keyof typeof fields,string][]).map(([key,label])=>
            <div key={key}><dt>{label}</dt><dd style={{margin:0,fontWeight:700}}>{row[key]}</dd></div>)}</dl>
        </section>)}
      </div>
    </>}
  </div></Shell>;
}
