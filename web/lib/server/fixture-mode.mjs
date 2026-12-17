import {resolve} from 'node:path';

export function fixtureMode(env=process.env, cwd=process.cwd()){
  const fixtureDir=resolve(cwd,'.xj-data','sichuan-preview');
  const selected=resolve(cwd,env.XJ_DATA_DIR||'.xj-data');
  const fixtureSelected=(process.platform==='win32')
    ? selected.toLowerCase()===fixtureDir.toLowerCase() : selected===fixtureDir;
  const enabled=env.XJ_FIXTURE_PREVIEW==='1';
  if(!enabled && fixtureSelected)throw Error('Sichuan fixture data requires explicit test mode.');
  if(enabled && (!fixtureSelected || env.DATABASE_URL || env.XJ_LOCAL_DB!=='1' ||
    env.SITE_URL!=='http://127.0.0.1:3002' || env.XJ_PUBLIC_INDEX==='1' || env.XJ_DEMO==='1')){
    throw Error('Sichuan fixtures are restricted to their isolated local test configuration.');
  }
  return enabled;
}
