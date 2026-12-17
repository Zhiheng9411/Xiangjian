import test from 'node:test';
import assert from 'node:assert/strict';
import {provinces,provinceCode} from '../lib/provinces.ts';
import {demoPoint,canShowDemoMap} from '../lib/map-contract.ts';
import {filterKitchens,readFilters,listPath} from '../lib/visitor.ts';
test('province controls the same list and map and emits a stable URL',()=>{
  const rows=[{province:'CN-SC', title:'豆花'}, {province:'CN-YN',title:'家常菜'}];
  const state=readFilters({province:'CN-SC',view:'map'});
  assert.equal(state.view,'map');
  assert.equal(filterKitchens(rows,state).length,1);
  assert.equal(listPath('find',state),'/kitchens?province=CN-SC&view=map');
  assert.equal(readFilters({province:'CN-YN',view:'map'}).view,'cards');
  assert.equal(readFilters({view:'map'}).view,'cards');
  assert.equal(canShowDemoMap('CN-SC'),true);
  assert.equal(canShowDemoMap('CN-YN'),false);
});
test('accepted province keys and demo points are explicit',()=>{
  assert.equal(Object.keys(provinces).length,31);
  assert.equal(provinceCode('CN-SC'),'CN-SC');
  assert.equal(provinceCode('Sichuan'),'');
  assert.equal(provinceCode('__proto__'),'');
  assert.equal(demoPoint(-1,25),null);
  assert.equal(demoPoint(25,Infinity),null);
  assert.deepEqual(demoPoint(30,29),{unit:'percent',x:30,y:29});
});
