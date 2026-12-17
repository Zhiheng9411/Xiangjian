import {fileURLToPath} from 'node:url';

const parse=value=>{try{return new URL(value);}catch{return null;}};
export function checkPublicConfig(env=process.env){
  const blockers=[],followUps=[];
  const site=parse(env.SITE_URL);
  if(!site||site.protocol!=='https:'||site.pathname!=='/'||site.search||site.hash||site.username||site.password||
    ['127.0.0.1','localhost','[::1]'].includes(site.hostname))blockers.push('Set SITE_URL to the intended public HTTPS origin only.');
  const db=parse(env.DATABASE_URL);
  if(!db||!['postgresql:','postgres:'].includes(db.protocol)||!db.hostname||db.pathname==='/'||
    db.searchParams.get('sslmode')!=='verify-full')blockers.push('Configure managed PostgreSQL with TLS hostname verification (sslmode=verify-full).');
  if(['XJ_LOCAL_DB','XJ_FIXTURE_PREVIEW','XJ_DEMO'].some(key=>env[key]==='1'))
    blockers.push('Disable local/fixture/demo modes on public deployments.');
  if(env.XJ_RATE_LIMIT!=='1')blockers.push('Enable durable write throttling (XJ_RATE_LIMIT=1).');
  const proxy=env.XJ_RATE_PROXY_TOKEN||'', salt=env.XJ_RATE_HASH_SECRET||'';
  if(proxy.length<32||salt.length<32||proxy===salt)blockers.push('Configure distinct server-only rate-limit secrets, at least 32 characters each.');
  if(env.XJ_PUBLIC_INDEX==='1')followUps.push('Independently verify public indexing and publishing permission before enabling crawlers.');
  followUps.push('Verify the trusted edge replaces request identity headers; private origin, TLS, backups and restore are operational checks, not proved by this script.');
  followUps.push('Social auth, live mail/SMS, public maps, object storage and paid services require separate provider checks.');
  return {blockers,followUps};
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
  const result=checkPublicConfig();
  for(const line of result.blockers)console.error('BLOCK: '+line);
  for(const line of result.followUps)console.log('VERIFY: '+line);
  if(!result.blockers.length)console.log('Static configuration checks passed; this is not authorization to go live.');
  process.exitCode=result.blockers.length?1:0;
}
