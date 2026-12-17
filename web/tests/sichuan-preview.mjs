// Run only against the dedicated local preview, never against a shared or production site.
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import {fixtureMode} from '../lib/server/fixture-mode.mjs';

assert.equal(fixtureMode(),true);
const base='http://127.0.0.1:3002';
const slugs=['chongzhou-chicken','dujiangyan-tofu','qionglai-garden','pengzhou-family','dayi-pork','pujiang-rice'];
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','-p','3002'],{
  env:{...process.env,NEXT_TELEMETRY_DISABLED:'1'},stdio:['ignore','pipe','pipe']
});
let log='';for(const pipe of [server.stdout,server.stderr])pipe.on('data',bytes=>{log+=bytes;});
try{
  for(let n=0;n<80&&!log.includes('Ready');n++){if(server.exitCode!==null)throw Error(log);await delay(180);}
  assert.match(log,/Ready/);
  const list=await fetch(base+'/kitchens?province=CN-SC');
  assert.equal(list.status,200);
  assert.match(list.headers.get('x-robots-tag'),/noindex/);
  const html=await list.text();
  assert.match(html,/四川测试版/);
  assert.equal((html.split('<article class="kitchen-card">').length-1),6);
  for(const slug of slugs){
    const detail=await fetch(base+'/kitchens/'+slug);
    assert.equal(detail.status,200,slug);
    assert.match(await detail.text(),/本地测试资料/);
    const available=await fetch(base+'/api/slots?kitchen=xj-fixture-'+slug);
    assert.equal(available.status,200);
    assert.ok((await available.json()).slots.length,slug+' has bookable slots');
    const photo=await fetch(base+'/api/media/xj-fixture-'+slug+'-dish');
    assert.equal(photo.headers.get('content-type'),'image/webp');
  }
  const origin={Origin:base,'Content-Type':'application/json'};
  for(const path of ['wechat/start','sms/request','sms/verify']){
    const result=await fetch(base+'/api/auth/integrations/'+path,{method:'POST',headers:origin,body:'{}'});
    assert.equal(result.status,503,path);
    assert.equal(result.headers.get('set-cookie'),null,path);
  }
  const status=await fetch(base+'/api/auth/integrations/status');
  assert.equal(status.status,200);
  const out=await status.text();
  assert.match(out,/"enabled":false/);
  assert.doesNotMatch(out,/SECRET|APP_ID/);
  if(process.env.XJ_FIXTURE_WRITE_SMOKE==='1'){
    const dummy=randomBytes(10).toString('hex');
    const auth=await fetch(base+'/api/auth/register',{method:'POST',headers:origin,body:JSON.stringify({
      email:'fixture-smoke-'+dummy+'@example.test',displayName:'测试校验账号',password:randomBytes(24).toString('base64url')
    })});
    assert.equal(auth.status,201);
    assert.match(auth.headers.get('set-cookie'),/^xj_sichuan_preview_session=/);
    const headers={...origin,Cookie:auth.headers.get('set-cookie').split(';')[0]};
    const kitchenId='xj-fixture-dujiangyan-tofu';
    const {slots}=await (await fetch(base+'/api/slots?kitchen='+kitchenId)).json();
    const data={kitchenId,slotId:slots[0].id,party:2,mode:'meal',idempotencyKey:dummy};
    const request=await fetch(base+'/api/bookings',{method:'POST',headers,body:JSON.stringify(data)});
    assert.equal(request.status,200);
    const booking=await request.json();
    assert.equal(booking.status,'pending');
    const cancellation=await fetch(base+'/api/bookings',{method:'PATCH',headers,body:JSON.stringify({bookingId:booking.id,status:'cancelled'})});
    assert.equal(cancellation.status,200);
    assert.equal((await cancellation.json()).status,'cancelled');
  }
  console.log('Verified fixture-only list and 6 details, 6 image responses and 6 real slot lists; external auth actions fail closed.');
}finally{
  if(server.exitCode===null){const done=once(server,'exit');server.kill();await done;}
}
