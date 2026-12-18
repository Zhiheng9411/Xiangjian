import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync,readdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const here=dirname(fileURLToPath(import.meta.url));
const root=resolve(here,'../..');
const mini=resolve(root,'miniapp');
const web=resolve(root,'web');
const readJson=path=>JSON.parse(readFileSync(resolve(mini,path),'utf8'));

test('mini program pages have complete native files and no production URL bypass',()=>{
  const app=readJson('app.json');
  assert.equal(app.pages[0],'pages/index/index');
  for(const page of app.pages) {
    for(const ext of ['ts','wxml','wxss','json']){
      assert.ok(existsSync(resolve(mini,page+'.'+ext)),page+'.'+ext+' missing');
    }
  }
  const project=readJson('project.config.json');
  assert.equal(project.compileType,'miniprogram');
  assert.equal(project.setting.urlCheck,true,'production must keep domain checking on');
  assert.equal(project.setting.useCompilerPlugins.includes('typescript'),true);
  assert.equal(readJson('sitemap.json').rules[0].action,'disallow');
  for(const required of ['app.ts','app.wxss','README.md','utils/api.ts','utils/config.ts','utils/format.ts','typings/index.d.ts']) {
    assert.ok(existsSync(resolve(mini,required)),required+' missing');
  }
});

test('mini program only calls documented backend endpoints that exist',()=>{
  const api=readFileSync(resolve(mini,'utils/api.ts'),'utf8');
  const pages=['pages/index/index.ts','pages/kitchen/kitchen.ts','pages/trips/trips.ts','pages/review/review.ts','pages/pay/pay.ts','pages/host/host.ts']
    .map(path=>readFileSync(resolve(mini,path),'utf8')).join('\n');
  const source=''+api+pages;
  const expected=[
    '/api/mini/v1/auth/wechat','/api/mini/v1/auth/logout','/api/mini/v1/auth/session',
    '/api/mini/v1/bookings','/api/mini/v1/host/bookings','/api/mini/v1/host/bookings/action',
    '/api/mini/v1/kitchens','/api/mini/v1/reviews','/api/mini/v1/slots',
  ];
  for(const path of expected) assert.ok(source.includes(path),'client does not call '+path);

  const routeFiles=[
    'app/api/mini/v1/auth/wechat/route.ts',
    'app/api/mini/v1/auth/session/route.ts',
    'app/api/mini/v1/auth/logout/route.ts',
    'app/api/mini/v1/bookings/route.ts',
    'app/api/mini/v1/bookings/[id]/payment/route.ts',
    'app/api/mini/v1/host/bookings/route.ts',
    'app/api/mini/v1/host/bookings/action/route.ts',
    'app/api/mini/v1/kitchens/route.ts',
    'app/api/mini/v1/kitchens/[slug]/route.ts',
    'app/api/mini/v1/reviews/route.ts',
    'app/api/mini/v1/slots/route.ts',
  ];
  for(const file of routeFiles) assert.ok(existsSync(resolve(web,file)),'missing backend route '+file);
});

test('mini program never embeds server secrets or Web cookies',()=>{
  const files=[];
  const walk=dir=>{for(const entry of readdirSync(dir,{withFileTypes:true})){const full=resolve(dir,entry.name);if(entry.isDirectory())walk(full);else files.push(full);}};
  walk(mini);
  const text=files.filter(file=>!file.endsWith('.md')).map(file=>readFileSync(file,'utf8')).join('\n');
  assert.doesNotMatch(text,/XJ_MINI_SECRET|AppSecret|session_key/);
  assert.doesNotMatch(text,/document\.cookie|xj_session/);
  assert.doesNotMatch(text,/urlCheck["']?\s*:\s*false/);
  assert.match(text,/待主人确认/);
  assert.match(text,/不收费/);
});