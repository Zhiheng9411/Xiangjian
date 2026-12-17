// Run against an explicitly selected test server and isolated database.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
const base=process.env.AUTH_TEST_URL;
if(!base || !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(base)) throw new Error('Set AUTH_TEST_URL to a local test server');
const email='auth-test-'+randomUUID()+'@example.test';
const password='correct synthetic password';
async function request(path,{method='GET',input,cookie,origin=base}={}){
 const res=await fetch(base+'/api/auth/'+path,{
   method,headers:{Origin:origin,...(cookie?{Cookie:cookie}:{}),...(input?{'Content-Type':'application/json'}:{})},
   body:input?JSON.stringify(input):undefined,redirect:'manual',
 });
 return {status:res.status,body:await res.json(),cookie:res.headers.get('set-cookie')};
}
const anonymous=await request('session');
assert.equal(anonymous.status,200);
assert.equal(anonymous.body.actor,null);
const external=await request('register',{method:'POST',input:{email,password,displayName:'测试'},origin:'https://unrelated.example'});
assert.equal(external.status,403);
const created=await request('register',{method:'POST',input:{email,password,displayName:'测试',role:'admin'}});
assert.equal(created.status,201);
assert.equal(created.body.actor.role,'user');
assert.match(created.cookie,/xj_session=[A-Za-z0-9_-]{43}/);
assert.match(created.cookie,/HttpOnly/i);
assert.match(created.cookie,/SameSite=lax/i);
const firstCookie=created.cookie.split(';',1)[0];
const me=await request('session',{cookie:firstCookie});
assert.equal(me.body.actor.email,email);
const bad=await request('login',{method:'POST',input:{email,password:'some wrong password'}});
assert.equal(bad.status,401);
const signedIn=await request('login',{method:'POST',input:{email,password},cookie:firstCookie});
assert.equal(signedIn.status,200);
const secondCookie=signedIn.cookie.split(';',1)[0];
assert.notEqual(secondCookie,firstCookie);
assert.equal((await request('session',{cookie:firstCookie})).body.actor,null);
assert.equal((await request('logout',{method:'POST',cookie:secondCookie})).status,200);
assert.equal((await request('session',{cookie:secondCookie})).body.actor,null);
console.log('Auth HTTP passed: cross-origin refused; registration role restricted; login, rotation, revocation and HttpOnly verified.');
