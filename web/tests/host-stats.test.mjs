import test from 'node:test';
import assert from 'node:assert/strict';
import {statsRange, statsCsv, hostStats} from '../lib/server/host-stats.mjs';
test('date filter is bounded and actual calendar dates only',()=>{
  assert.throws(()=>statsRange('2026-02-29','2026-04-02'),{status:400});
  assert.throws(()=>statsRange('2026-01-01','2027-01-01'),{status:400});
  assert.throws(()=>statsRange('2026-01-15','2026-01-08'),{status:400});
  assert.deepEqual(statsRange('2026-01-01','2026-01-30'),{from:'2026-01-01',to:'2026-01-30'});
});
test('CSV quotes fields, prevents formula evaluation and uses CRLF',()=>{
  const csv=statsCsv([{title:' =HYPERLINK("bad")',slots:2,active_slots:1,max_seats:8,reserved_seats:2,pending:0,confirmed:1,completed:0,cancelled:0,rejected:0,expired:1}]);
  assert.match(csv,/"' =HYPERLINK\(""bad""\)"/);
  assert.equal(csv.split('\r\n').length,3);
  assert.throws(()=>statsRange('', '2026-01-30'),{status:400});
});
test('ownership is enforced server-side, including admin scope',async()=>{
  let issued;
  const db=async (sql,args)=>{issued={sql,args};return {rows:[]};};
  const range={from:'2026-01-01',to:'2026-01-30'};
  await hostStats({id:'owner-id',role:'user'},range,false,db);
  assert.match(issued.sql,/m.user_id=\$3/);
  assert.deepEqual(issued.args,['2026-01-01','2026-01-30','owner-id',false]);
  await assert.rejects(hostStats({id:'owner-id',role:'user'},range,true,db),{status:403});
  await hostStats({id:'admin-id',role:'admin'},range,true,db);
  assert.equal(issued.args[3],true);
});

test('live PGlite aggregates slots once, bounds slot dates and excludes other hosts',async()=>{
  const {PGlite}=await import('@electric-sql/pglite');
  const {applyMigrations,loadMigrations}=await import('../lib/server/migrations.mjs');
  const db=new PGlite();
  try {
    const migrations=await loadMigrations();
    await db.transaction(tx=>applyMigrations(tx,migrations));
    await db.exec(`
      INSERT INTO users(id,email,display_name,password_hash,role) VALUES
      ('owner','one@example.test','Owner One','test','user'),
      ('other','other@example.test','Owner Two','test','user'),
      ('guest','guest@example.test','Person not exported','test','user');
      INSERT INTO kitchens(id,slug,creator_id,title,status) VALUES
      ('one','one','owner','Visible published kitchen','published'),
      ('two','two','other','Other hidden kitchen','published');
      INSERT INTO kitchen_members(kitchen_id,user_id,role) VALUES ('one','owner','owner'),('two','other','owner');
      INSERT INTO slots(id,kitchen_id,date_local,start_minute,capacity,reserved,active) VALUES
      ('active','one','2000-01-01',720,8,2,true),('closed','one','2000-01-30',720,4,0,false),
      ('after','one','2000-01-31',720,7,0,true),('private','two','2000-01-22',720,20,1,true);
      INSERT INTO bookings(id,kitchen_id,slot_id,guest_id,mode,party,price_fen,status,idem_key) VALUES
      ('one-confirmed','one','active','guest','meal',2,1000,'confirmed','one-confirmed'),
      ('one-pending','one','active','guest','meal',1,1000,'pending','one-pending'),
      ('out-of-range','one','after','guest','meal',1,1000,'pending','out-of-range');
    `);
    const range={from:'2000-01-01',to:'2000-01-30'};
    const run=(sql,args)=>db.query(sql,args);
    const mine=await hostStats({id:'owner',role:'user'},range,false,run);
    assert.deepEqual(mine,[{title:'Visible published kitchen',slots:2,active_slots:1,max_seats:12,reserved_seats:2,pending:0,confirmed:1,completed:0,cancelled:0,rejected:0,expired:1}]);
    const all=await hostStats({id:'admin',role:'admin'},range,true,run);
    assert.equal(all.length,2);
    assert.doesNotMatch(statsCsv(all),/guest@example|Person not exported/);
  } finally {await db.close();}
});
