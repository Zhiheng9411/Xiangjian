import test from 'node:test';
import assert from 'node:assert/strict';
import { validKitchen, missingMedia, prepareImage } from '../lib/server/owner-rules.mjs';
import {readFile} from 'node:fs/promises';
const fields={title:'家常饭',area:'成都',intro:'从自家地里摘蔬菜。',province:'CN-SC',priceFen:15000,capacity:6};
test('validates kitchen geography and refuses coercion',()=>{
  assert.deepEqual(validKitchen(fields),fields);
  for(const change of [{capacity:'6'},{priceFen:-1},{province:'invalid'},{title:'  '}]){
    assert.throws(()=>validKitchen({...fields,...change}));
  }
});
test('a publish check needs all five media categories',()=>{
  assert.deepEqual(missingMedia(['ingredient','kitchen','cooking','dish','surroundings','extra']),['ingredients']);
  assert.deepEqual(missingMedia(['ingredients','kitchen','cooking','dish','surroundings']),[]);
});
test('decodes real images and refuses disguised SVG',async()=>{
  const fixture=await readFile(new URL('../../front/assets/17.jpg',import.meta.url));
  const clean=await prepareImage(new File([fixture],'real.jpg',{type:'image/jpeg'}));
  assert.equal(clean.subarray(8,12).toString(),'WEBP');
  await assert.rejects(prepareImage(new File(['<svg xmlns="http://www.w3.org/2000/svg"/>'],'fake.jpg',{type:'image/jpeg'})));
});
