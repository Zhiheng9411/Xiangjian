// Run only against a dedicated loopback instance and disposable database.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const base=process.env.ACCOUNT_HUB_TEST_URL;
if(!base||!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(base)) throw Error('Set ACCOUNT_HUB_TEST_URL to an isolated test server');
const anonymous=await fetch(base+'/account');
assert.equal(anonymous.status,200);
const html=await anonymous.text();
assert.match(html,/href="\/account"[^>]*>账号<\/a>/);
assert.doesNotMatch(html,/href="\/host"[^>]*>开放我的厨房<\/a>/);
for (const kind of ['mobile-nav','main-nav']) {
  const nav=html.match(new RegExp('<nav class="'+kind+'"[^>]*>([\\s\\S]*?)</nav>'))?.[1];
  assert.ok(nav);
  assert.doesNotMatch(nav,/href="\/trips"/);
}
const created=await fetch(base+'/api/auth/register',{method:'POST',headers:{Origin:base,'content-type':'application/json'},
  body:JSON.stringify({email:'hub-'+randomUUID()+'@example.test',password:'hub test sample password',displayName:'hub test'})});
assert.equal(created.status,201);
const session=created.headers.get('set-cookie').split(';')[0];
const guest=await (await fetch(base+'/account',{headers:{Cookie:session}})).text();
assert.match(guest,/href="\/host"[^>]*>开放我的厨房<\/a>/);
assert.match(guest,/href="\/trips"[^>]*>我的预约<\/a>/);
assert.match(guest,/href="\/saved"[^>]*>我的收藏<\/a>/);
assert.doesNotMatch(guest,/>管理厨房<\/a>|>管理员工作台<\/a>/);
console.log('Account hub: desktop grouping, mobile links and guest access verified.');
