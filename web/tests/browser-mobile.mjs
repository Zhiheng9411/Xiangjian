// Real HTTP + UI smoke on isolated data. Run after building, with XJ_PLAYWRIGHT_PATH and XJ_CHROME.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createServer} from 'node:net';
import {mkdtemp} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import sharp from 'sharp';
import {hashPassword} from '../lib/server/auth-credentials.mjs';

const chromiumModule=process.env.XJ_PLAYWRIGHT_PATH;
assert.ok(chromiumModule,'Set XJ_PLAYWRIGHT_PATH to playwright-core/index.mjs');
const {chromium}=await import(pathToFileURL(chromiumModule).href);
const password='isolated-browser-password-45';
delete process.env.DATABASE_URL;
process.env.XJ_LOCAL_DB='1';
process.env.XJ_DATA_DIR=await mkdtemp(join(tmpdir(),'xj-browser-device-'));
const {query,closeDb}=await import('../lib/server/db.mjs');
for(const id of ['owner','mobile','desktop']) await query(
  'INSERT INTO users(id,email,display_name,password_hash) VALUES($1,$2,$1,$3)',
  [id,id+'@example.test',await hashPassword(password)]);
await query("INSERT INTO kitchens(id,slug,title,intro,province,area,status,creator_id,capacity,price_fen,modes) VALUES ('device','device','测试厨房','页面适配真实数据','CN-SC','体验村','published','owner',8,9800,ARRAY['meal','cooking'])");
await query("INSERT INTO kitchen_members(kitchen_id,user_id,role) VALUES ('device','owner','owner')");
for(const [kind,color] of [['kitchen','#a72545'],['surroundings','#426637'],['ingredients','#684b24'],['cooking','#31556e'],['dish','#5b397e']]){
  const file=await sharp({create:{width:160,height:120,channels:3,background:color}}).webp().toBuffer();
  await query("INSERT INTO kitchen_media(id,kitchen_id,kind,mime,bytes) VALUES ($1,'device',$1,'image/webp',$2)",[kind,file]);
}
await query("INSERT INTO slots(id,kitchen_id,date_local,start_minute,capacity,reserved) VALUES ('future-device','device','2099-01-01',720,8,0),('old-device','device','2000-01-01',720,8,2)");
for(const id of ['mobile','desktop']) await query(
  "INSERT INTO bookings(id,kitchen_id,slot_id,guest_id,mode,party,price_fen,status,idem_key) VALUES ($1,'device','old-device',$2,'meal',1,9800,'completed',$1)",
  ['old-'+id,id]);
await closeDb();

const probe=createServer();probe.listen(0,'127.0.0.1');await once(probe,'listening');
const port=probe.address().port;
await new Promise((resolve,reject)=>probe.close(e=>e?reject(e):resolve()));
const base='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','-p',String(port)],{
  env:{...process.env,SITE_URL:base,XJ_PUBLIC_INDEX:'0',XJ_DEMO:'0',NEXT_TELEMETRY_DISABLED:'1'},
  stdio:['ignore','pipe','pipe']
});
let logs='';
for(const stream of [server.stdout,server.stderr]) stream.on('data',chunk=>logs+=chunk);
let browser;
async function login(page,id){
  await page.goto(base+'/account');
  await page.getByLabel('邮箱').fill(id+'@example.test');
  await page.getByLabel('密码').fill(password);
  await page.getByRole('button',{name:'登录账户'}).click();
  await page.getByRole('button',{name:'退出登录'}).waitFor();
}
async function swipe(context,page,stage){
  await stage.scrollIntoViewIfNeeded();
  const box=await stage.boundingBox();
  assert.ok(box);
  const x=Math.round(box.x+box.width*.78), y=Math.round(box.y+box.height*.45);
  const cdp=await context.newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  for(let i=1;i<=6;i++) await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x-i*16,y:y+i}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await cdp.detach();
}
try {
  for(let i=0;i<100&&!logs.includes('Ready');i++){
    if(server.exitCode!==null) throw Error(logs);
    await delay(160);
  }
  assert.match(logs,/Ready/);
  browser=await chromium.launch({headless:true,executablePath:process.env.XJ_CHROME||undefined});
  for(const name of ['mobile','desktop']){
    const mobile=name==='mobile';
    const context=await browser.newContext(mobile
      ?{viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:2}
      :{viewport:{width:1440,height:900}});
    const page=await context.newPage();
    page.setDefaultTimeout(12000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await login(page,name);
    if(mobile) {
      for(const [width,height] of [[320,720],[360,780],[390,844],[430,932],[844,390]]){
        await page.setViewportSize({width,height});
        for(const route of ['/','/kitchens?province=CN-SC','/kitchens/device','/host','/account','/trips']){
          await page.goto(base+route);
          const dimensions=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,width:document.documentElement.clientWidth}));
          assert.ok(dimensions.scroll<=dimensions.width+1,JSON.stringify({width,height,route,...dimensions}));
          const nav=page.getByRole('navigation',{name:'主导航'});
          for(const label of ['首页','找厨房','收藏']){
            const box=await nav.getByRole('link',{name:label,exact:true}).boundingBox();
            assert.ok(box&&box.height>=44&&box.width>=44,JSON.stringify({width,height,route,label,box}));
          }
          assert.equal(await page.getByRole('banner').getByRole('link',{name:'开放我的厨房'}).count(),0);
          assert.equal(await nav.getByRole('link',{name:/预约/}).count(),0);
          const account=await page.getByRole('link',{name:/^(账号|个人中心[：:])/}).boundingBox();
          assert.ok(account&&account.height>=44&&account.width>=44);
          const box=await page.getByRole('button',{name:'图片来源'}).boundingBox();
          assert.ok(box&&box.height>=44&&box.width>=44);
        }
      }
      await page.setViewportSize({width:390,height:844});
    }
    await page.goto(base+'/kitchens?province=CN-SC');
    await page.getByRole('link',{name:/测试厨房/}).click();
    await page.waitForURL(url=>url.pathname==='/kitchens/device');
    await page.getByRole('heading',{name:'测试厨房',level:1}).waitFor();
    assert.equal(await page.locator('#booking').count(),1);
    const gallery=page.locator('.detail-gallery');
    if(mobile){
      await swipe(context,page,gallery.locator('.detail-gallery-stage'));
      await gallery.getByRole('button',{name:'放大厨房照片'}).waitFor();
    }else{
      await gallery.getByRole('button',{name:'厨房',exact:true}).click();
      await gallery.getByRole('button',{name:'放大厨房照片'}).waitFor();
    }
    await gallery.getByRole('button',{name:'查看全部照片'}).click();
    const modal=page.getByRole('dialog');
    await modal.waitFor();
    if(mobile) await swipe(context,page,modal.locator('figure')); else await page.keyboard.press('ArrowRight');
    await modal.getByText('2 / 5').waitFor();
    await modal.getByRole('button',{name:'关闭'}).click();
    const booking=page.locator('#booking');
    assert.notEqual(await booking.locator('.booking').evaluate(node=>getComputedStyle(node).position),'sticky');
    await booking.getByLabel('到访日期和时间').selectOption('future-device');
    await booking.locator('select[name=party]').selectOption('2');
    await booking.getByLabel('体验方式').selectOption('cooking');
    await page.getByRole('link',{name:/返回预约/}).click();
    assert.equal(await booking.locator('select[name=party]').inputValue(),'2');
    await booking.getByRole('button',{name:'提交预约请求'}).click();
    await booking.getByText('预约请求已提交，待主人确认。',{exact:false}).waitFor();
    await page.getByRole('link',{name:'个人中心：'+name}).click();
    await page.getByRole('link',{name:'我的预约',exact:true}).click();
    await page.getByRole('heading',{name:'即将到访',exact:true}).waitFor();
    await page.getByRole('heading',{name:'历史预约',exact:true}).waitFor();
    await page.getByLabel('评价',{exact:true}).fill(name+' 真流程评价');
    await page.getByRole('button',{name:'发布到访评价'}).click();
    await page.getByText('评价已发布。').waitFor();
    await page.goto(base+'/kitchens/device');
    await page.getByText(name+' 真流程评价',{exact:true}).waitFor();

    const owner=await browser.newContext(mobile
      ?{viewport:{width:390,height:844},hasTouch:true,isMobile:true}
      :{viewport:{width:1440,height:900}});
    try{
      const host=await owner.newPage();
      host.setDefaultTimeout(12000);
      await login(host,'owner');
      await host.goto(base+'/host');
      await host.getByRole('link',{name:/管理档期与预约/}).click();
      const request=host.locator('article').filter({hasText:'游客：'+name}).filter({hasText:'2099-01-01'});
      await request.getByRole('button',{name:'确认预约'}).click();
      await request.getByText('已确认',{exact:false}).waitFor();
      await host.goto(base+'/host');
      await host.getByRole('heading',{name:'开放我的厨房'}).waitFor();
      await host.getByRole('button',{name:'新建草稿'}).click();
      await host.getByLabel('厨房名称').fill(name+' 草稿厨房');
      await host.getByLabel('大致地区').fill('流程测试乡镇');
      await host.getByLabel('家庭介绍').fill('家庭厨房真实送审测试');
      await host.getByLabel('一桌参考费用（元）').fill('128');
      await host.getByLabel('每桌最多接待（人）').fill('8');
      await host.getByRole('button',{name:'提交审核'}).click();
      await host.getByText(/^还缺：/).waitFor();
      const photo=await sharp({create:{width:160,height:120,channels:3,background:'#f4f5f7'}}).jpeg().toBuffer();
      for(const id of ['kitchen','surroundings','ingredients','cooking','dish']){
        await host.locator('#upload-'+id).setInputFiles({name:id+'.jpg',mimeType:'image/jpeg',buffer:photo});
      }
      await host.getByRole('heading',{name:/5 \/ 5 类/}).waitFor();
      await host.getByRole('button',{name:'提交审核'}).click();
      await host.getByText('已提交，等待管理员审核。',{exact:true}).waitFor();
      await host.reload();
      await host.getByRole('button',{name:name+' 草稿厨房 · 待审核'}).waitFor();
    }finally{await owner.close();}
    assert.deepEqual(errors,[]);
    await context.close();
    console.log(name+' Chromium: responsive navigation, live kitchen gallery, booking, owner confirmation, and completed-trip public review, five-photo submission passed.');
  }
  console.log('Chromium '+browser.version()+' mobile sizes: 320×720, 360×780, 390×844, 430×932, 844×390; device emulation only.');
} finally {
  await browser?.close();
  if(server.exitCode===null){const ended=once(server,'exit');server.kill();await ended;}
}
