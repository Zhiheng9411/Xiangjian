import {randomBytes} from 'node:crypto';
import {digestToken,hashPassword,normalizeEmail,validPassword} from './auth-credentials.mjs';
import {query,transaction} from './db.mjs';
import {HttpError} from './http.mjs';

const accepted=Object.freeze({accepted:true});
const tokenFormat=/^[A-Za-z0-9_-]{43}$/;
const invalid=()=>new HttpError(400,'链接无效、已使用或已过期。');
function trustedOrigin(input){
 const url=new URL(input);
 const loopback=['127.0.0.1','localhost','[::1]'].includes(url.hostname);
 if((url.protocol!=='https:'&&!(loopback&&url.protocol==='http:'))||url.username||url.password||url.pathname!=='/'||url.search||url.hash)
   throw new Error('Mail links require HTTPS SITE_URL or dedicated loopback test origin');
 return url;
}
function checkedHash(token) {
 if(typeof token!=='string'||!tokenFormat.test(token))throw invalid();
 return digestToken(token);
}
// Transport is explicitly injected by callers. It alone handles outbound mail and must
// never log the callback link; the application cannot enable it with configuration alone.
export function createEmailActions({publicOrigin,deliver}={}){
 if(typeof deliver!=='function')throw new Error('Mail transport unavailable');
 const origin=trustedOrigin(publicOrigin);
 async function issue(purpose,key){
   const verifying=purpose==='verify_email';
   const value=verifying?key:normalizeEmail(key);
   if(!value)return accepted;
   const token=randomBytes(32).toString('base64url');
   const candidate=await transaction(async tx=>{
     const find=verifying?'id':'email';
     const {rows:[user]}=await tx.query('SELECT id,email,email_verified_at FROM users WHERE '+find+'=$1 FOR UPDATE',[value]);
     if(!user || (verifying?!!user.email_verified_at:!user.email_verified_at))return null;
     const previous=await tx.query(
       "SELECT 1 FROM email_actions WHERE user_id=$1 AND purpose=$2 AND created_at>clock_timestamp()-INTERVAL '60 seconds' LIMIT 1",
       [user.id,purpose]);
     if(previous.rows.length)return null;
     await tx.query("DELETE FROM email_actions WHERE user_id=$1 AND purpose=$2 AND expires_at<=clock_timestamp()",[user.id,purpose]);
     await tx.query("UPDATE email_actions SET consumed_at=clock_timestamp() WHERE user_id=$1 AND purpose=$2 AND consumed_at IS NULL",[user.id,purpose]);
     await tx.query("INSERT INTO email_actions(token_hash,user_id,purpose,target_email,expires_at) VALUES($1,$2,$3,$4,clock_timestamp()+($5::int*INTERVAL '1 minute'))",
       [digestToken(token),user.id,purpose,user.email,verifying?30:20]);
     return user.email;
   });
   if(candidate){
     const link=new URL(verifying?'/account/email/verify':'/account/email/reset',origin);
     link.hash=token; // A GET, preview crawler, or gateway log does not receive the raw token.
     try{await deliver({purpose,to:candidate,link:link.href});}catch{/* No address, secret, token, or provider response in logs. */}
   }
   return accepted;
 }
 async function eligible(hash,purpose,queryFn){
   const {rows:[action]}=await queryFn(
     'SELECT user_id,target_email FROM email_actions WHERE token_hash=$1 AND purpose=$2 AND consumed_at IS NULL AND expires_at>clock_timestamp()',[hash,purpose]);
   return action;
 }
 async function consume(purpose,hash,actorId,passwordHash){
   return transaction(async tx=>{
     const action=await eligible(hash,purpose,tx.query);
     if(!action || (actorId && action.user_id!==actorId))throw invalid();
     const {rows:[user]}=await tx.query('SELECT id,email,email_verified_at FROM users WHERE id=$1 FOR UPDATE',[action.user_id]);
     if(!user||user.email!==action.target_email||(purpose==='reset_password'&&!user.email_verified_at))throw invalid();
     const removed=await tx.query(
       'UPDATE email_actions SET consumed_at=clock_timestamp() WHERE token_hash=$1 AND purpose=$2 AND consumed_at IS NULL AND expires_at>clock_timestamp() RETURNING token_hash',[hash,purpose]);
     if(!removed.rows.length)throw invalid();
     if(purpose==='verify_email'){
       await tx.query('UPDATE users SET email_verified_at=COALESCE(email_verified_at,clock_timestamp()) WHERE id=$1',[user.id]);
     }else{
       await tx.query('UPDATE users SET password_hash=$2 WHERE id=$1',[user.id,passwordHash]);
       await tx.query('DELETE FROM sessions WHERE user_id=$1',[user.id]);
       await tx.query("UPDATE email_actions SET consumed_at=clock_timestamp() WHERE user_id=$1 AND purpose='reset_password' AND consumed_at IS NULL",[user.id]);
     }
     return {completed:true};
   });
 }
 return {
   requestVerification:userId=>issue('verify_email',userId),
   requestReset:email=>issue('reset_password',email),
   confirmVerification(userId,token){
     if(typeof userId!=='string'||!userId)throw invalid();
     return consume('verify_email',checkedHash(token),userId);
   },
   async confirmReset(token,password){
     const hash=checkedHash(token);
     if(!validPassword(password))throw new HttpError(400,'密码至少 12 个字符。');
     if(!await eligible(hash,'reset_password',query))throw invalid();
     return consume('reset_password',hash,undefined,await hashPassword(password));
   }
 };
}
export function configuredEmailActions() {
 // No bundled mail transport: keep all public routes offline, including consume.
 throw new HttpError(503,'邮箱验证和密码找回尚未接通。');
}
