import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {setTimeout as delay} from 'node:timers/promises';
import {hashPassword} from '../lib/server/auth-credentials.mjs';
const dir=await mkdtemp(join(tmpdir(),'xj-owner-http-'));
process.env.XJ_LOCAL_DB='1';
process.env.XJ_DATA_DIR=dir;
delete process.env.DATABASE_URL;
const {query,closeDb}=await import('../lib/server/db.mjs');
const pass='Isolated-workflow-pass-6';
await query('INSERT INTO users(id,email,display_name,password_hash,role) VALUES($1,$2,$3,$4,$5)',
  ['admin','admin@example.test','Test administrator',await hashPassword(pass),'admin']);
await closeDb();

const p=process.env.XJ_OWNER_TEST_PORT || '3328';
const base='http://127.0.0.1:'+p;
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','-p',p],
  {env:{...process.env,XJ_UPLOAD_HOURLY_FILES:'5',SITE_URL:base,XJ_PUBLIC_INDEX:'0',XJ_DEMO:'0',NEXT_TELEMETRY_DISABLED:'1'},
    stdio:['ignore','pipe','pipe']});
let logs='';for(const stream of [server.stdout,server.stderr])stream.on('data',chunk=>logs+=chunk);
async function request(path,{method='GET',cookie,body}={},expected=200){
  const headers={};
  if(method!=='GET')headers.Origin=base;
  if(cookie)headers.Cookie=cookie;
  let payload=body;
  if(body&&!(body instanceof FormData)){payload=JSON.stringify(body);headers['Content-Type']='application/json';}
  const r=await fetch(base+path,{method,headers,body:payload,redirect:'manual'});
  assert.equal(r.status,expected,path+' '+method+' '+(r.ok?'':(await r.clone().text()).slice(0,300))+'\n'+logs.slice(-450));
  return r;
}
const owner='/api/owner';
async function action(cookie,input,expected=200){return (await request(owner,{method:'POST',cookie,body:input},expected)).json();}
try {
  for(let i=0;i<100&&!logs.includes('Ready');i++){
    if(server.exitCode!==null)throw Error(logs);
    await delay(160);
  }
  assert.match(logs,/Ready/);
  const sign=async (email,register=false)=>{
    const result=await request('/api/auth/'+(register?'register':'login'),{method:'POST',body:{email,password:pass,displayName:'Test guest'}},register?201:200);
    return result.headers.get('set-cookie').split(';')[0];
  };
  const admin=await sign('admin@example.test');
  const guest=await sign('guest@example.test',true);
  const stray=await sign('stray@example.test',true);
  const {kitchen}=await action(admin,{action:'create',proxy:true,title:'HTTP 流程测试厨房',area:'测试乡镇',province:'CN-SC',
    intro:'仅用于隔离环境 HTTP 验收的资料。',priceFen:12990,capacity:8},201);
  const {id,slug}=kitchen;
  await request('/kitchens/'+slug,{},404);
  const {path}=await action(admin,{action:'invite',id,email:'guest@example.test'});
  const token=new URL(path,base).searchParams.get('token');
  await action(stray,{action:'claim',token},409);
  assert.equal((await action(guest,{action:'claim',token})).kitchenId,id);
  await action(guest,{action:'claim',token},409);
  await action(guest,{action:'submit',id},409);
  const file=new Blob([await readFile('../front/assets/17.jpg')],{type:'image/jpeg'});
  let first;
  for(const kind of ['kitchen','surroundings','ingredients','cooking','dish']){
    const data=new FormData();
    data.set('id',id);data.set('kind',kind);data.set('file',file,'fixture.jpg');
    const {media}=await (await request(owner,{method:'POST',cookie:guest,body:data})).json();
    first??=media.id;
  }
  const excess=new FormData();
  excess.set('id',id);excess.set('kind','dish');excess.set('file',file,'fixture.jpg');
  const limited=await request(owner,{method:'POST',cookie:guest,body:excess},429);
  assert.ok(Number(limited.headers.get('Retry-After'))>0);
  await request('/api/media/'+first,{},404);
  const privatePhoto=await request('/api/media/'+first,{cookie:guest});
  assert.equal(privatePhoto.headers.get('content-type'),'image/webp');
  await action(guest,{action:'submit',id});
  await action(guest,{action:'publish',id,modes:['meal']},403);
  await action(admin,{action:'publish',id,modes:['meal','cooking']});
  const publicPage=await request('/kitchens/'+slug);
  assert.match(await publicPage.text(),/HTTP 流程测试厨房/);
  await request('/api/media/'+first);
  assert.match(await (await request('/kitchens?province=CN-SC')).text(),/HTTP 流程测试厨房/);
  const favorites=await (await request('/api/favorites',{method:'PUT',cookie:guest,body:{id,saved:true}})).json();
  assert.deepEqual(favorites.ids,[id]);
  assert.deepEqual((await (await request('/api/favorites',{cookie:stray})).json()).ids,[]);
  if(process.env.XJ_PLAYWRIGHT_PATH){
    const {pathToFileURL}=await import('node:url');
    const {chromium}=await import(pathToFileURL(process.env.XJ_PLAYWRIGHT_PATH).href);
    const browser=await chromium.launch({headless:true,executablePath:process.env.XJ_CHROME});
    try {
      const context=await browser.newContext({viewport:{width:1440,height:900}});
      const [name,value]=guest.split('=');
      await context.addCookies([{name,value,url:base,httpOnly:true,sameSite:'Lax'}]);
      const page=await context.newPage();
      const errors=[];page.on('pageerror',error=>errors.push(error.message));
      await page.goto(base+'/kitchens/'+slug);
      const gallery=page.locator('.detail-gallery');
      assert.equal(await gallery.locator('.detail-gallery-categories button').count(),6);
      assert.equal(await gallery.locator('.detail-gallery-stage img').count(),1);
      const cover=await gallery.locator('.detail-gallery-stage img').getAttribute('src');
      await gallery.getByRole('button',{name:'厨房',exact:true}).click();
      await gallery.getByRole('button',{name:'放大厨房照片'}).waitFor();
      assert.notEqual(await gallery.locator('.detail-gallery-stage img').getAttribute('src'),cover);
      await gallery.getByRole('button',{name:'查看全部照片'}).click();
      await page.getByRole('dialog').waitFor();
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('Escape');
      await page.getByRole('dialog').waitFor({state:'hidden'});
      assert.notEqual(await page.locator('.booking').evaluate(node=>getComputedStyle(node).position),'sticky');
      await page.getByRole('link',{name:/返回预约/}).click();
      assert.equal(new URL(page.url()).hash,'#booking');
      for(const width of [320,390]){
        await page.setViewportSize({width,height:800});
        for(const route of ['/','/kitchens','/kitchens/'+slug,'/host']){
          await page.goto(base+route);
          const size=await page.evaluate(()=>[document.documentElement.scrollWidth,window.innerWidth]);
          assert.ok(size[0]<=size[1],JSON.stringify({width,route,size}));
        }
      }
      assert.deepEqual(errors,[]);
      console.log('Chrome passed: one gallery image, category switching, modal, return to non-sticky booking, 320/390 px.');
    }finally{await browser.close();}
  }
  await action(admin,{action:'unpublish',id});
  await request('/kitchens/'+slug,{},404);
  await request('/api/media/'+first,{},404);
  assert.deepEqual((await (await request('/api/favorites',{cookie:guest})).json()).ids,[]);
  console.log('Owner HTTP flow passed: claim (wrong/correct account and replay), five-photo gate, private/public media, publish, SSR list/detail, favorites isolation and unpublish.');
}finally{
  if(server.exitCode===null){const done=once(server,'exit');server.kill();await done;}
}
