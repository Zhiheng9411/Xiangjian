import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const base='http://127.0.0.1:3002';
if (process.env.XJ_FIXTURE_PREVIEW!=='1')throw Error('Run only against the local Sichuan test preview.');
const desktopApp=await (await fetch(base+'/')).text();
assert.match(desktopApp,/四川测试版/);
const {chromium}=await import(pathToFileURL(process.env.XJ_PLAYWRIGHT_PATH).href);
const browser=await chromium.launch({headless:true,executablePath:process.env.XJ_CHROME});
try{
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  const errors=[];page.on('pageerror',err=>errors.push(err.message));
  const hero=page.locator('.home-hero');
  for(const width of [1440,390,320]){
    await page.setViewportSize({width,height:900});
    await page.goto(base,{waitUntil:'load'});
    await hero.getByRole('link',{name:'找一家厨房'}).waitFor();
    assert.equal(await hero.getByRole('link',{name:'开放我的厨房'}).getAttribute('href'),'/host');
    const img=hero.locator('img');
    assert.match(await img.getAttribute('src'),/sichuan-welcome\.svg$/);
    assert.ok(await img.evaluate(el=>el.naturalWidth>0));
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
    if(width===1440 && process.env.XJ_HERO_SCREENSHOT){
      await page.screenshot({path:process.env.XJ_HERO_SCREENSHOT,animations:'disabled',clip:{x:0,y:0,width:1440,height:620}});
    }
  }
  assert.equal(await page.evaluate(()=>getComputedStyle(document.body).backgroundColor),'rgb(244, 245, 247)');
  await page.goto(base+'/kitchens');
  assert.equal(await page.evaluate(()=>getComputedStyle(document.body).backgroundColor),'rgb(244, 245, 247)');
  await page.goto(base+'/kitchens/dujiangyan-tofu');
  assert.equal(await page.evaluate(()=>getComputedStyle(document.body).backgroundColor),'rgb(244, 245, 247)');
  await page.goto(base+'/account?next=%2Fhost%2Fclaim');
  await page.getByRole('button',{name:'注册',exact:true}).click();
  assert.equal(await page.getByRole('radio').count(),0,'invite redirection must not be replaced');
  await page.goto(base+'/account');
  await page.getByRole('button',{name:'注册',exact:true}).click();
  await page.locator('input[name=displayName]').fill('导航验收账号');
  await page.locator('input[name=email]').fill('nav-'+randomUUID()+'@example.test');
  await page.locator('input[name=password]').fill('isolated-user-password-only');
  await page.getByRole('radio',{name:'开放厨房'}).check();
  await page.getByRole('button',{name:'创建账户'}).click();
  await page.waitForURL(base+'/host');
  await page.getByRole('heading',{name:'开放我的厨房'}).waitFor();
  assert.equal((await page.goto(base+'/admin')).status(),404);
  await page.goto(base+'/account');
  await page.getByRole('navigation',{name:'账户入口'}).getByRole('link',{name:'我的预约'}).waitFor();
  await page.getByRole('link',{name:'我的收藏'}).waitFor();
  assert.equal(await page.getByRole('link',{name:'管理厨房',exact:true}).count(),0);
  assert.deepEqual(errors,[]);
  console.log('Chrome passed hero and no overflow at 1440/390/320, booking-claim redirect preserved, host signup intent, regular user denied admin.');
}finally{await browser.close();}
