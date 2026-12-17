import test from 'node:test';
import assert from 'node:assert/strict';
import {photoKinds,missingPhotoKinds,supportsMode} from '../lib/experience.ts';
test('each required category is mandatory independently',()=>{
  assert.deepEqual(photoKinds.map(p=>p.label),['厨房','环境','食材','烹饪过程','菜品']);
  const uploaded=Object.fromEntries(photoKinds.map(p=>[p.id,{mediaId:p.id}]));
  assert.deepEqual(missingPhotoKinds(uploaded),[]);
  for(const p of photoKinds){
    assert.deepEqual(missingPhotoKinds({...uploaded,[p.id]:null}).map(x=>x.id),[p.id]);
  }
  assert.equal(missingPhotoKinds({placeholder:'template'}).length,5);
});
test('booking accepts only a configured option',()=>{
  assert.equal(supportsMode(['meal'],'meal'),true);
  assert.equal(supportsMode(['meal'],'cooking'),false);
  assert.equal(supportsMode(['meal','cooking'],'cooking'),true);
  assert.equal(supportsMode(['meal'],'__proto__'),false);
  assert.equal(supportsMode([],null),false);
});
