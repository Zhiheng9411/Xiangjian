import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
const port = process.env.SMOKE_PORT || '3317';
const base = 'http://127.0.0.1:' + port;
const server = spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','-p',port],
  {env:{...process.env,NEXT_TELEMETRY_DISABLED:'1',XJ_DEMO:'1',XJ_PUBLIC_INDEX:'0'},stdio:['ignore','pipe','pipe']});
let log='';
for(const stream of [server.stdout,server.stderr]) stream.on('data',buf=>log+=buf);
try {
  for(let i=0;i<100&&!log.includes('Ready');i++){
    if(server.exitCode!==null) throw Error(log);
    await delay(120);
  }
  assert.match(log,/Ready/);
  async function page(path,code=200) {
    const res=await fetch(base+path);
    assert.equal(res.status,code,path);
    return await res.text();
  }
  assert.match(await page('/'),/<h1[^>]*>(?:<span>)?到乡间(?:<\/span><span>)?吃顿家常饭(?:<\/span>)?<\/h1>/);
  const list=await page('/kitchens?province=CN-SC&view=map&q='+encodeURIComponent('豆花'));
  assert.match(list,/<strong>1(?:<!-- -->)? 家厨房/);
  assert.match(list,/示例厨房地图/);
  const detailResponse=await fetch(base+'/kitchens/dujiangyan-tofu?from=saved', {headers:{'User-Agent':'Googlebot'}});
  assert.equal(detailResponse.status,200);
  assert.match(detailResponse.headers.get('x-robots-tag'),/noindex/);
  const detail=await detailResponse.text();
  assert.match(detail,/<h1>石磨豆花午餐<\/h1>/);
  assert.match(detail,/<link rel="canonical" href="[^"]*\/kitchens\/dujiangyan-tofu"/);
  assert.match(detail,/<meta property="og:image" content="[^"]*\/visitor-assets\/358.jpg"/);
  assert.match(detail,/返回收藏/);
  assert.match(await page('/kitchens/does-not-exist',404),/没有找到这家厨房/);
  assert.match(await page('/robots.txt'),/Disallow: \//);
  assert.doesNotMatch(await page('/sitemap.xml'),/<loc>/);
  await page('/visitor-assets/358.jpg');
  const payment=await fetch(base+'/api/payments',{method:'POST'});
  assert.equal(payment.status,404,'Review must expose no payment endpoint');
  console.log('9 checks passed: SSR home, filtered map, direct detail metadata, 404, robots, sitemap, asset, payment disabled.');
} finally {
  if (server.exitCode===null) {const exit=once(server,'exit'); server.kill(); await exit;}
}
