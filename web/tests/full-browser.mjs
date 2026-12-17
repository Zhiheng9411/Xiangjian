import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,rm} from 'node:fs/promises';
import {basename,dirname,join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {hashPassword} from '../lib/server/auth-credentials.mjs';

const browserPath=process.env.XJ_PLAYWRIGHT_PATH||resolve('../node_modules/.xj-browser/node_modules/playwright-core/index.mjs');
const {chromium,devices}=await import(pathToFileURL(browserPath).href);
const data=await mkdtemp(join(tmpdir(),'xj-browser-db-'));
const pass='Isolated-workflow-pass-6';
process.env.XJ_LOCAL_DB='1';
process.env.XJ_DATA_DIR=data;
delete process.env.DATABASE_URL;
const {query,closeDb}=await import('../lib/server/db.mjs');
await query('INSERT INTO users(id,email,display_name,password_hash,role) VALUES($1,$2,$3,$4,$5)',
  ['browser-admin','browser-admin@example.test','Test administrator',await hashPassword(pass),'admin']);
await closeDb();

const port=process.env.XJ_FULL_BROWSER_PORT||'3336';
const base='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','-p',port],{
  env:{...process.env,SITE_URL:base,XJ_BUILD_DIR:process.env.XJ_BUILD_DIR||'.next-flow',XJ_PUBLIC_INDEX:'0',XJ_DEMO:'0',NEXT_TELEMETRY_DISABLED:'1'},
  stdio:['ignore','pipe','pipe'],
});
let logs='';for(const stream of [server.stdout,server.stderr])stream.on('data',chunk=>logs+=chunk);
const tomorrow=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(Date.now()+86400000));
async function signin(page,{email,nickname,next,register=false}){
  await page.goto(base+'/account?next='+encodeURIComponent(next));
  if(register){
    await page.getByRole('button',{name:'注册',exact:true}).click();
    await page.getByLabel('昵称').fill(nickname);
  }
  await page.getByLabel('邮箱').fill(email);
  await page.getByLabel('密码').fill(pass);
  await page.getByRole('button',{name:register?'创建账户':'登录账户',exact:true}).click();
  await page.waitForURL(base+next);
}
async function noOverflow(page,at){
  const [scroll,width]=await page.evaluate(()=>[document.documentElement.scrollWidth,innerWidth]);
  assert.ok(scroll<=width,JSON.stringify({at,scroll,width}));
}

let browser;
try {
  for(let i=0;i<100&&!logs.includes('Ready');i++){
    if(server.exitCode!==null)throw Error(logs);
    await delay(160);
  }
  assert.match(logs,/Ready/);
  browser=await chromium.launch({headless:true,executablePath:process.env.XJ_CHROME});
  const {defaultBrowserType,...phone}=devices['iPhone 13'];
  for(const [platform,options] of [['desktop',{viewport:{width:1440,height:900}}],['phone',phone]]){
    const title='全程验收厨房 '+platform;
    const [ownerC,adminC,guestC]=await Promise.all([1,2,3].map(()=>browser.newContext(options)));
    const errors=[];
    const [owner,admin,guest]=await Promise.all([ownerC,adminC,guestC].map(c=>c.newPage().then(p=>{
      p.setDefaultTimeout(14000);p.on('pageerror',error=>errors.push(error.message));return p;
    })));
    await signin(owner,{email:platform+'-owner@example.test',nickname:'测试主人 '+platform,next:'/host',register:true});
    await owner.getByLabel('厨房名称').fill(title);
    await owner.getByLabel('大致地区').fill('四川测试乡镇');
    await owner.getByLabel('家庭介绍').fill('仅用于隔离验收的家常饭，用自家蔬菜。');
    await owner.getByLabel('一桌参考费用（元）').fill('129.90');
    await owner.getByLabel('每桌最多接待（人）').fill('8');
    await noOverflow(owner,platform+' owner');
    // The actual keyboard-accessible file controls are inside the custom picker labels.
    const categories=['kitchen','surroundings','ingredients','cooking','dish'];
    for(const id of categories.slice(0,4))await owner.locator('#upload-'+id).setInputFiles(resolve('../front/assets/17.jpg'));
    await owner.getByRole('button',{name:'提交审核',exact:true}).click();
    await owner.getByRole('alert').filter({hasText:'菜品'}).waitFor();
    await owner.locator('#upload-dish').setInputFiles(resolve('../front/assets/340.jpg'));
    await owner.getByRole('button',{name:'提交审核',exact:true}).click();
    await owner.getByRole('status').filter({hasText:'已提交，等待管理员审核'}).waitFor();
    await owner.reload();
    await owner.getByRole('button',{name:title+' · 待审核',exact:true}).waitFor();

    await signin(admin,{email:'browser-admin@example.test',next:'/admin'});
    await admin.getByRole('button',{name:title+' · 待审核',exact:true}).click();
    await admin.getByRole('checkbox',{name:'预订菜品或搭伙'}).check();
    await admin.getByRole('checkbox',{name:'共同做饭'}).check();
    await admin.getByLabel('经度',{exact:true}).fill('103.6240');
    await admin.getByLabel('纬度',{exact:true}).fill('30.9412');
    await admin.getByRole('button',{name:'批准发布',exact:true}).click();
    await admin.getByRole('status').filter({hasText:'游客现在可以看到'}).waitFor();
    const publicURL=await admin.getByRole('link',{name:'查看公开详情',exact:true}).all();
    let href;
    for(const link of publicURL){
      const parent=link.locator('..');
      if((await parent.innerText()).includes(title))href=await link.getAttribute('href');
    }
    assert.match(href||'',/^\/kitchens\//);
    await noOverflow(admin,platform+' admin');

    await owner.goto(base+'/trips?view=host');
    const open=owner.locator('section').filter({has:owner.getByRole('heading',{name:'开放档期',exact:true})});
    const date=tomorrow();
    await open.locator('select[name="kitchen"]').selectOption({label:title}).catch(async error=>{
      console.error((await owner.locator('main').innerText()).slice(0,900));
      console.error(await owner.request.get(base+'/api/bookings').then(v=>v.json()));
      throw error;
    });
    await open.getByLabel('接待人数').fill('4');
    await open.getByLabel('日期',{exact:true}).fill(date);
    await open.getByLabel('时间（北京时间）').fill('11:30');
    await open.getByRole('button',{name:'开放档期',exact:true}).click();
    await owner.getByRole('status').filter({hasText:'档期已开放'}).waitFor();
    await open.getByText('开放中 · 已确认 0 / 4 位').waitFor();

    await signin(guest,{email:platform+'-guest@example.test',nickname:'测试访客 '+platform,next:'/kitchens',register:true});
    await guest.getByRole('searchbox').fill(title);
    await guest.getByRole('button',{name:'搜索',exact:true}).click();
    const result=guest.locator('.kitchen-card').filter({hasText:title});
    await result.locator('a.card-hit').click();
    await guest.waitForURL(url=>url.pathname===href);
    await guest.getByRole('heading',{name:title,level:1,exact:true}).waitFor();
    assert.equal(new URL(guest.url()).pathname,href);
    await noOverflow(guest,platform+' detail');
    const booking=guest.getByRole('complementary',{name:'预约',exact:true});
    await booking.locator('select[name=slot]').selectOption({index:1});
    await booking.locator('select[name=party]').selectOption('2');
    await booking.locator('select[name=mode]').selectOption('cooking');
    await booking.getByRole('button',{name:'提交预约请求',exact:true}).click();
    await booking.getByRole('status').filter({hasText:'待主人确认'}).waitFor();
    await booking.getByRole('link',{name:'查看预约',exact:true}).click();
    const guestTrip=guest.locator('article').filter({hasText:title});
    await guestTrip.getByText('待主人确认',{exact:true}).waitFor();

    await owner.reload();
    const managed=owner.locator('section').filter({has:owner.getByRole('heading',{name:'接待请求',exact:true})});
    const request=managed.locator('article').filter({hasText:title});
    await request.getByRole('button',{name:'确认预约',exact:true}).click();
    await request.getByText('已确认',{exact:true}).waitFor();
    await open.getByText('开放中 · 已确认 2 / 4 位').waitFor();
    await guest.reload();
    await guestTrip.getByText('已确认',{exact:true}).waitFor();
    await guestTrip.getByRole('button',{name:'取消预约',exact:true}).click();
    await guestTrip.getByText('已取消',{exact:true}).waitFor();
    await owner.reload();
    await request.getByText('已取消',{exact:true}).waitFor();
    await open.getByText('开放中 · 已确认 0 / 4 位').waitFor();
    assert.deepEqual(errors,[]);
    console.log(platform+' browser: signup, gate, five uploads, admin publication, slot, search, booking, confirm and cancellation passed');
    await Promise.all([ownerC,adminC,guestC].map(c=>c.close()));
  }
} catch(error){
  console.error(logs.slice(-3500));
  throw error;
} finally {
  await browser?.close();
  if(server.exitCode===null){const stopped=once(server,'exit');server.kill();await stopped;}
  if(dirname(resolve(data))===resolve(tmpdir())&&basename(data).startsWith('xj-browser-db-'))
    await rm(data,{recursive:true,force:true,maxRetries:3,retryDelay:100}).catch(()=>{});
}
