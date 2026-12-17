import test from 'node:test';
import assert from 'node:assert/strict';
import {checkPublicConfig} from '../scripts/release-preflight.mjs';
const valid={SITE_URL:'https://test.example',DATABASE_URL:'postgresql://fixture:test@private.example/xj?sslmode=verify-full',
  XJ_RATE_LIMIT:'1',XJ_RATE_PROXY_TOKEN:'p'.repeat(40),XJ_RATE_HASH_SECRET:'h'.repeat(40)};
test('requires an HTTPS origin, non-demo PostgreSQL and gateway settings',()=>{
  assert.equal(checkPublicConfig(valid).blockers.length,0);
  for(const overrides of [
    {SITE_URL:'http://127.0.0.1:3001'},{SITE_URL:'https://test.example/path'},
    {DATABASE_URL:'postgresql://user:secret@private.example/xj?sslmode=disable'},
    {XJ_LOCAL_DB:'1'},{XJ_DEMO:'1'},{XJ_FIXTURE_PREVIEW:'1'},
    {XJ_RATE_LIMIT:'0'},{XJ_RATE_HASH_SECRET:'p'.repeat(40)}
  ])assert.ok(checkPublicConfig({...valid,...overrides}).blockers.length);
});
test('public configuration report does not leak configured credential values',()=>{
  const report=JSON.stringify(checkPublicConfig({...valid,SITE_URL:'bad-secret',XJ_RATE_PROXY_TOKEN:'leak-me'}));
  assert.doesNotMatch(report,/bad-secret|leak-me|private\.example|h{40}/);
});
