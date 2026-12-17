import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
process.env.XJ_LOCAL_DB='1';
process.env.XJ_DATA_DIR=await mkdtemp(join(tmpdir(),'xj-limit-tests-'));
delete process.env.DATABASE_URL;
const {normalizedClientIp,clientPseudonym,ratePolicy,checkRateLimit,recordRateHit}=await import('../lib/server/rate-limit.mjs');
const {api}=await import('../lib/server/http.mjs');
const {query,closeDb}=await import('../lib/server/db.mjs');
const proxyToken='proxy-test-token-'.repeat(3);
const hashSecret='hash-test-secret-'.repeat(3);
const request=(path,headers={},method='POST')=>new Request('https://xiangjian.example'+path,{method,headers:{Origin:'https://xiangjian.example',...headers}});

test('trusts only token-authenticated single IPs, HMAC protects normalized identifiers',()=>{
  const config={XJ_RATE_PROXY_TOKEN:proxyToken,XJ_RATE_HASH_SECRET:hashSecret};
  assert.equal(clientPseudonym(request('/api/auth/register',{'X-Forwarded-For':'192.0.2.10','X-XJ-Client-IP':'192.0.2.10'}),config),null);
  assert.equal(clientPseudonym(request('/api/auth/register',{'X-XJ-Proxy-Token':proxyToken,'X-XJ-Client-IP':'192.0.2.10, 192.0.2.20'}),config),null);
  assert.equal(clientPseudonym(request('/api/auth/register',{'X-XJ-Proxy-Token':'wrong','X-XJ-Client-IP':'192.0.2.10'}),config),null);
  assert.equal(normalizedClientIp('::FFFF:C000:020A'),'192.0.2.10');
  assert.equal(normalizedClientIp('2001:DB8:0000:0000::01'),'2001:db8::1');
  assert.equal(normalizedClientIp('fe80::1%eth0'),null);
  const signed=(ip)=>request('/api/auth/register',{'X-XJ-Proxy-Token':proxyToken,'X-XJ-Client-IP':ip});
  const pseudonym=clientPseudonym(signed('192.0.2.10'),config);
  assert.match(pseudonym,/^[0-9a-f]{64}$/);
  assert.equal(pseudonym,clientPseudonym(signed('::ffff:192.0.2.10'),config));
  assert.notEqual(pseudonym,clientPseudonym(signed('192.0.2.11'),config));
  assert.equal(ratePolicy(request('/api/%61uth/register/')).name,'register');
  assert.equal(ratePolicy(request('/api/bookings',{},'GET')),null);
  assert.equal(ratePolicy(request('/api/auth/logout')),null);
});
test('persistent opt-in writes use an atomic counter and send Retry-After without echoing client input',async t=>{
  t.after(closeDb);
  process.env.XJ_RATE_LIMIT='0';
  const disabled=await checkRateLimit(request('/api/auth/register'));
  assert.equal(disabled.allowed,true);
  process.env.XJ_RATE_LIMIT='1';
  process.env.XJ_RATE_PROXY_TOKEN=proxyToken;
  process.env.XJ_RATE_HASH_SECRET=hashSecret;
  t.after(()=>{
    delete process.env.XJ_RATE_LIMIT; delete process.env.XJ_RATE_PROXY_TOKEN; delete process.env.XJ_RATE_HASH_SECRET;
  });
  const contention=await Promise.all(Array.from({length:5},()=>recordRateHit('test:global',60,3)));
  assert.equal(contention.filter(x=>x.allowed).length,3);
  assert.ok(contention.filter(x=>!x.allowed).every(x=>x.retryAfter>0&&x.retryAfter<=60));
  const trusted=request('/api/auth/login',{'X-XJ-Proxy-Token':proxyToken,'X-XJ-Client-IP':'192.0.2.30'});
  const login=ratePolicy(trusted);
  const loginWindow=login.seconds;
  const bounds=(await query('SELECT floor(extract(epoch from clock_timestamp())/$1)*$1 AS start',[loginWindow])).rows[0];
  const loginStart=Number(bounds.start);
  const bucket='login:'+clientPseudonym(trusted,process.env);
  await query('INSERT INTO write_rate_limits(bucket,window_start,hits,expires_epoch) VALUES ($1,$2,$3,$4),($1,$5,$3,$6)',[
    bucket,loginStart,login.client,loginStart+loginWindow+7200,loginStart+loginWindow,loginStart+2*loginWindow+7200
  ]);
  await query("INSERT INTO write_rate_limits(bucket,window_start,hits,expires_epoch) VALUES ('expired:global',10,1,20)");
  assert.equal((await checkRateLimit(trusted)).allowed,false);
  assert.equal((await query("SELECT count(*)::int AS n FROM write_rate_limits WHERE bucket='login:global'")).rows[0].n,0);
  assert.equal((await query("SELECT count(*)::int AS n FROM write_rate_limits WHERE bucket='expired:global'")).rows[0].n,0);
  assert.doesNotMatch(JSON.stringify((await query('SELECT bucket FROM write_rate_limits')).rows),/192\.0\.2\.30|proxy-test-token|hash-test-secret/);
  const route=ratePolicy(request('/api/auth/register'));
  const sec=route.seconds;
  // Do not depend on how close the wall clock is to a fixed-window boundary.
  const {rows}=await query('SELECT floor(extract(epoch from clock_timestamp())/$1)*$1 AS start',[sec]);
  await query('INSERT INTO write_rate_limits(bucket,window_start,hits,expires_epoch) VALUES ($1,$2,$3,$4),($1,$5,$3,$6)',[
    'register:global',Number(rows[0].start),route.global,Number(rows[0].start)+sec+7200,Number(rows[0].start)+sec,Number(rows[0].start)+sec*2+7200
  ]);
  const denied=await api(request('/api/auth/register',{'X-Forwarded-For':'10.4.1.9'}),()=>({unexpected:true}));
  assert.equal(denied.status,429);
  assert.match(denied.headers.get('retry-after'),/^\d+$/);
  assert.doesNotMatch(await denied.text(),/10\.4\.1\.9/);
});
