import {mkdir} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {PGlite} from '@electric-sql/pglite';
import pg from 'pg';
import {fixtureMode} from './fixture-mode.mjs';
import {applyMigrations,loadMigrations} from './migrations.mjs';

const {Pool}=pg;
const singleton=Symbol.for('xiangjian.database');
const localDir=()=>resolve(process.env.XJ_DATA_DIR || '.xj-data');
async function connect() {
  fixtureMode();
  if(process.env.DATABASE_URL) return {kind:'postgres',client:new Pool({connectionString:process.env.DATABASE_URL,max:10})};
  if(process.env.XJ_LOCAL_DB!=='1') throw Error('Configure DATABASE_URL, or explicitly set XJ_LOCAL_DB=1 for a private single-process review.');
  const home=localDir();
  await mkdir(dirname(home),{recursive:true});
  const client=new PGlite(home);
  try {
    await client.waitReady;
    const steps=await loadMigrations();
    await client.transaction(tx=>applyMigrations(tx,steps));
    return {kind:'local',client};
  }catch(error){await client.close().catch(()=>{});throw error;}
}
async function db(){
  return globalThis[singleton] ??= connect().catch(error=>{delete globalThis[singleton];throw error;});
}
const normalize=result=>({rows:result.rows??[],rowCount:result.rowCount??result.affectedRows??result.rows?.length??0});
const apiFor=client=>({query:async(sql,params)=>normalize(await (params===undefined?client.query(sql):client.query(sql,params)))});
export async function query(sql,params){return apiFor((await db()).client).query(sql,params);}
export async function transaction(fn){
  const {kind,client}=await db();
  if(kind==='local')return client.transaction(tx=>fn(apiFor(tx)));
  const conn=await client.connect();
  try{
    await conn.query('BEGIN');
    const result=await fn(apiFor(conn));
    await conn.query('COMMIT');return result;
  }catch(error){await conn.query('ROLLBACK').catch(()=>{});throw error;}
  finally{conn.release();}
}
export async function migrate(){
  const {kind,client}=await db();
  if(kind==='local')return; // Applied and verified in connect().
  const steps=await loadMigrations();
  const conn=await client.connect();
  try{
    await conn.query('BEGIN');
    await conn.query('SELECT pg_advisory_xact_lock(46012026)');
    await applyMigrations({query:(sql,args)=>conn.query(sql,args),exec:sql=>conn.query(sql)},steps);
    await conn.query('COMMIT');
  }catch(error){await conn.query('ROLLBACK').catch(()=>{});throw error;}
  finally{conn.release();}
}
export async function closeDb(){
  const pending=globalThis[singleton];if(!pending)return;
  const {client,kind}=await pending;
  if(kind==='postgres') await client.end();else await client.close();
  delete globalThis[singleton];
}
