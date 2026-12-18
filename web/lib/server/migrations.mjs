import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const files=[['001','001_business_baseline.sql'],['002','002_booking_messages.sql'],['003','003_email_actions.sql'],['004','004_write_limits.sql'],['005','005_booking_expiry.sql'],['006','006_miniapp.sql'],['007','007_payments.sql']];
export const loadMigrations=()=>Promise.all(files.map(async ([version,file])=>({
  version,sql:await readFile(resolve('db/migrations',file),'utf8')
})));
const digest=sql=>createHash('sha256').update(sql.replace(/\r\n/g,'\n')).digest('hex');
// Only call with a transaction belonging to this database. For server PostgreSQL,
// the caller takes an advisory lock before this function can write history.
export async function applyMigrations(tx,steps){
  await tx.exec(`CREATE TABLE IF NOT EXISTS xj_schema_migrations (
    version text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now()
  )`);
  const {rows}=await tx.query('SELECT version,checksum FROM xj_schema_migrations');
  const applied=new Map(rows.map(r=>[r.version,r.checksum]));
  for(const old of applied.keys()){
    if(!steps.some(r=>r.version===old))throw Error('Database migration history is newer than this build: '+old);
  }
  const seen=new Set();
  let previous='';
  for(const {version,sql} of steps){
    if(seen.has(version)||previous>=version||!/^\d{3,}$/.test(version))throw Error('Migrations must be uniquely numbered in ascending order.');
    seen.add(version);previous=version;
    const checksum=digest(sql);
    if(applied.has(version)){
      if(applied.get(version)!==checksum)throw Error('Migration checksum mismatch: '+version);
    }else{
      await tx.exec(sql);
      await tx.query('INSERT INTO xj_schema_migrations(version,checksum) VALUES($1,$2)',[version,checksum]);
    }
  }
}
