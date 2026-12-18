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
  const pages=['pages/index/index.ts','pages/kitchen/kitchen.ts','pages/trips/trips.ts','pages/review/review.ts']
    .map(path=>readFileSync(resolve(mini,path),'utf8')).join('\n');
  const paths=new Set([...('' + api + pages).matchAll(/\/api\/mini\/v1\/[a-z0-9/_-]+/g)].map(match=>match[0].replace(/\/+$/,'')));
  const expected=[
    '/api/mini/v1/auth/wechat','/api/mini/v1/auth/logout','/api/mini/v1/bookings',
    '/api/mini/v1/kitchens','/api/mini/v1/reviews','/api/mini/v1/slots',
  ];
  for(const path of expected) assert.ok(paths.has(path),'client does not call '+path);
  for(const path of paths) {
    assert.ok(expected.includes(path),'undocumented mini endpoint '+path);
    let route=path.replace('/api/mini/v1','');
    const candidates=[resolve(web,'app/api/mini/v1'+route+'/route.ts'),resolve(web,'app/api/mini/v1'+route+'/[slug]/route.ts')];
    assert.ok(candidates.some(existsSync),'missing backend route for '+path);
  }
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