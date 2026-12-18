import test from 'node:test';
import assert from 'node:assert/strict';
import {readFilters,detailHref,listPath,filterKitchens,rating} from '../lib/visitor.ts';
import {cny,checkoutEnabled} from '../lib/payment-contract.ts';
import {siteUrl} from '../lib/site-url.ts';

test('detail URLs preserve browse state and escape filters',()=>{
  const f=readFilters({page:'3',q:' 豆花 & 茶 ',area:'都江堰',province:'CN-SC',view:'map',from:'saved'});
  const url=new URL(detailHref('tofu', 'saved', f),'https://example.com');
  assert.equal(url.searchParams.get('page'),'3');
  assert.equal(url.pathname,'/kitchens/tofu');
  assert.equal(url.searchParams.get('q'),'豆花 & 茶');
  assert.equal(url.searchParams.get('from'),'saved');
  assert.equal(listPath('saved',f).split('?')[0],'/saved');
});
test('invalid query shapes do not select unrestricted routes',()=>{
  assert.deepEqual(readFilters({q:['a','b'],area:['a'],view:'external',from:'https://bad.invalid'}),{province:'',q:'',area:'',view:'cards',from:'find'});
  assert.equal(readFilters({q:'字'.repeat(200)}).q.length,80);
});
test('filter and rating rules remain consistent across list and map',()=>{
  const fixture=[{title:'石磨豆花',area:'都江堰',intro:'一起磨豆',activity:'准备午饭',count:2,score:5}];
  assert.equal(filterKitchens(fixture,readFilters({q:'磨豆',area:'都江堰'})).length,1);
  assert.equal(filterKitchens(fixture,readFilters({q:'火锅'})).length,0);
  assert.equal(rating(fixture[0]).score,null);
  assert.equal(rating({...fixture[0],count:3}).score,'5.0');
});
test('integer CNY contract and checkout disabled',()=>{
  assert.deepEqual(cny(9800),{currency:'CNY',amountFen:9800});
  for(const value of [0,-1,9.8,Infinity,Number.MAX_SAFE_INTEGER+1]) assert.throws(()=>cny(value),RangeError);
  assert.equal(checkoutEnabled,false);
});
test('metadata origin rejects unsanitized or insecure public configurations',t=>{
  t.mock.method(process,'emitWarning',()=>{});
  const old=process.env.SITE_URL;
  t.after(()=>{if(old===undefined) delete process.env.SITE_URL; else process.env.SITE_URL=old;});
  process.env.SITE_URL='https://example.com';
  assert.equal(siteUrl().origin,'https://example.com');
  for(const val of ['http://example.com','https://example.com/other','https://x:y@example.com']) {
    process.env.SITE_URL=val; assert.throws(()=>siteUrl());
  }
});
