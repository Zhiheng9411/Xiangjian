import {randomUUID} from 'node:crypto';
import {hashPassword,validPassword,normalizeEmail} from '../lib/server/auth-credentials.mjs';
import {query,closeDb} from '../lib/server/db.mjs';
const email=normalizeEmail(process.env.XJ_ADMIN_EMAIL);
const pwd=process.env.XJ_ADMIN_PASSWORD;
if(!email||!validPassword(pwd)) throw Error('Set XJ_ADMIN_EMAIL and a unique XJ_ADMIN_PASSWORD of at least 12 characters.');
try{
  const result=await query(`INSERT INTO users(id,email,display_name,password_hash,role)
     VALUES($1,$2,$3,$4,'admin') ON CONFLICT(email) DO NOTHING RETURNING id`,
    [randomUUID(),email,process.env.XJ_ADMIN_NAME||'站点管理员',await hashPassword(pwd)]);
  if(!result.rows[0])throw Error('This email is already registered. Admin bootstrap never promotes or resets existing accounts.');
  console.log('Admin initialized.');
}finally{await closeDb();}
