import assert from 'node:assert/strict';
import {test} from 'node:test';
import {amapConfigured,findAmapPoi} from '../lib/server/amap.mjs';
const env={XJ_AMAP_POI:'1',AMAP_WEB_SERVICE_KEY:'test-key-not-real'};
const body={query:'人民公园',region:'成都市'};
test('unconfigured and invalid lookups cannot call provider',async()=>{
  assert.equal(amapConfigured({AMAP_WEB_SERVICE_KEY:'present'}),false);
  const fetcher=()=>assert.fail('outbound request not permitted');
  await assert.rejects(findAmapPoi(body,{env:{},fetcher}),{status:503});
  for(const bad of [{query:'A'},{region:'https://evil.test'},{query:'金山路88号三单元'}]){
    await assert.rejects(findAmapPoi({...body,...bad},{env,fetcher}),{status:400});
  }
});
test('fixed HTTPS host, regional restriction, no key or private details in output',async()=>{
  const fetcher=async(url,options)=>{
    assert.equal(url.origin,'https://restapi.amap.com');
    assert.equal(url.pathname,'/v5/place/text');
    assert.equal(url.searchParams.get('region'),'成都市');
    assert.equal(url.searchParams.get('city_limit'),'true');
    assert.equal(url.searchParams.get('types'),'110000|150000');
    assert.equal(options.redirect,'error');
    assert.ok(options.signal instanceof AbortSignal);
    return Response.json({status:'1',pois:[
      {name:'人民公园',typecode:'110101',location:'104.050789,30.673456',cityname:'成都市',adname:'青羊区',address:'not for UI',tel:'12345678',id:'not for UI'},
      {name:'住宅',typecode:'120300',location:'103.2,30.3'},
      {name:'越界',typecode:'110101',location:'180.2,30.3'},
      {name:'坏\u202E字',typecode:'110101',location:'100.222,22.456'},
    ]});
  };
  const points=await findAmapPoi(body,{env,fetcher});
  assert.deepEqual(points,[
    {name:'人民公园',region:'成都市 · 青羊区',lng:104.05,lat:30.67,crs:'gcj02'},
    {name:'坏字',region:'',lng:100.22,lat:22.46,crs:'gcj02'},
  ]);
});
test('provider response is bounded and failures never echo provider content',async()=>{
  const fetcher=async()=>new Response('x'.repeat(140*1024),{headers:{'Content-Type':'application/json'}});
  await assert.rejects(findAmapPoi(body,{env,fetcher}),{status:502});
  await assert.rejects(findAmapPoi(body,{env,fetcher:async()=>Response.json({status:'0',info:'leak-me'})}),e=>e.status===502&&!e.message.includes('leak-me'));
});
