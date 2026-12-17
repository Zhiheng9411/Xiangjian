import test from 'node:test';
import assert from 'node:assert/strict';
import {fixtureMode} from '../lib/server/fixture-mode.mjs';
const valid={XJ_FIXTURE_PREVIEW:'1',XJ_LOCAL_DB:'1',XJ_DATA_DIR:'.xj-data/sichuan-preview',SITE_URL:'http://127.0.0.1:3002'};
test('Sichuan fixture preview cannot be reused by a normal database or public site',()=>{
  assert.equal(fixtureMode({}),false);
  assert.equal(fixtureMode(valid),true);
  for(const patch of [
    {XJ_FIXTURE_PREVIEW:'0'}, {XJ_DATA_DIR:'.xj-data'}, {DATABASE_URL:'postgres://not-used'},
    {XJ_LOCAL_DB:'0'}, {SITE_URL:'https://example.test'}, {XJ_PUBLIC_INDEX:'1'}, {XJ_DEMO:'1'}
  ]) assert.throws(()=>fixtureMode({...valid,...patch}),/Sichuan/);
});
