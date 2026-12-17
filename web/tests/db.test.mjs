import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
process.env.XJ_LOCAL_DB='1';
process.env.XJ_DATA_DIR=await mkdtemp(join(tmpdir(),'xj-db-test-'));
delete process.env.DATABASE_URL;
const db=await import('../lib/server/db.mjs');
test('local real database is initialized, transaction errors roll back, and capacity is constrained',async()=>{
  assert.equal((await db.query("SELECT count(*)::int AS n FROM kitchens")).rows[0].n,0);
  await assert.rejects(db.transaction(async tx=>{
    await tx.query("INSERT INTO users(id,email,display_name,password_hash) VALUES ('u','u@example.com','tester','not-a-login')");
    throw Error('rollback');
  }),/rollback/);
  assert.equal((await db.query("SELECT count(*)::int AS n FROM users")).rows[0].n,0);
  await db.query("INSERT INTO users(id,email,display_name,password_hash) VALUES ('u','u@example.com','tester','not-a-login')");
  await db.query("INSERT INTO kitchens(id,slug,creator_id) VALUES ('k','k','u')");
  await assert.rejects(db.query("INSERT INTO slots(id,kitchen_id,date_local,start_minute,capacity,reserved) VALUES ('s','k','2099-01-01',600,2,3)"),/check constraint/i);
  await db.closeDb();
});
