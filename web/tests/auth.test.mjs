import test from 'node:test';
import assert from 'node:assert/strict';
import {hashPassword,verifyPassword,localNext,normalizeEmail,digestToken} from '../lib/server/auth-credentials.mjs';

test('salted hashes authenticate only their original password',async()=>{
 const hashes=await Promise.all([hashPassword('very long test password'),hashPassword('very long test password')]);
 assert.notEqual(hashes[0],hashes[1]);
 assert.equal(await verifyPassword('very long test password',hashes[0]),true);
 assert.equal(await verifyPassword('wrong password',hashes[0]),false);
 assert.equal(await verifyPassword('very long test password','scrypt$garbage'),false);
});
test('session tokens hash consistently and path redirects remain internal',()=>{
 assert.match(digestToken('synthetic-test-token'),/^[a-f0-9]{64}$/);
 assert.equal(localNext('/host?draft=1#photos'),'/host?draft=1#photos');
 for(const value of ['https://example.com','//example.com','/\\example.com','/%2Fexample.com','/a\r\nLocation: x']) assert.equal(localNext(value),'/account');
});
test('email normalization is bounded and exact',()=>{
 assert.equal(normalizeEmail(' Guest@Example.test '),'guest@example.test');
 for(const value of ['x','@a.b','a@','a b@example.test','x'.repeat(300)+'@foo.test',null]) assert.equal(normalizeEmail(value),null);
});
