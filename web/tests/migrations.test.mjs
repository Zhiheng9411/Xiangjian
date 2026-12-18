import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {PGlite} from '@electric-sql/pglite';
import {applyMigrations} from '../lib/server/migrations.mjs';
delete process.env.DATABASE_URL;
process.env.XJ_LOCAL_DB='1';
process.env.XJ_DATA_DIR=await mkdtemp(join(tmpdir(),'xj-migrations-'));
const db=await import('../lib/server/db.mjs');
test('baseline persists and migration re-runs do not modify existing data',async()=>{
  try{
    await db.migrate();
    const before=(await db.query('select version, checksum, applied_at from xj_schema_migrations order by version')).rows;
    assert.deepEqual(before.map(row=>row.version),['001','002','003','004','005','006','007']);
    await db.query("INSERT INTO users(id,email,display_name,password_hash) VALUES ('saved','local@example.test','Test','fixture')");
    await db.migrate();
    assert.deepEqual((await db.query('select version, checksum, applied_at from xj_schema_migrations order by version')).rows,before);
    assert.equal((await db.query("select count(*)::int AS n from users where id='saved'")).rows[0].n,1);
  }finally{await db.closeDb();}
});
test('history refuses edited migrations and atomic rollback never marks a failed one',async()=>{
  const client=new PGlite();
  const run=definition=>client.transaction(tx=>applyMigrations(tx,definition));
  try{
    await run([{version:'001',sql:'CREATE TABLE migration_probe(k text PRIMARY KEY)'}]);
    await assert.rejects(run([{version:'001',sql:'SELECT 42'}]),/checksum/i);
    await assert.rejects(run([
      {version:'001',sql:'CREATE TABLE migration_probe(k text PRIMARY KEY)'},
      {version:'002',sql:"INSERT INTO migration_probe VALUES ('not committed'); SELECT * FROM nonexistent"},
    ]));
    const {rows}=await client.query('select count(*)::int as n from migration_probe');
    assert.equal(rows[0].n,0);
    assert.deepEqual((await client.query('select version from xj_schema_migrations')).rows,[{version:'001'}]);
  }finally{await client.close();}
});
