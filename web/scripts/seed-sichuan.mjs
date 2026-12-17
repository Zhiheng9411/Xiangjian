import {readFile,realpath,lstat} from 'node:fs/promises';
import {resolve,dirname,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {runInNewContext} from 'node:vm';
import sharp from 'sharp';

const web=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const store=resolve(web,'.xj-data','sichuan-preview');
const equal=(a,b)=>relative(a,b)==='';
const env=process.env;
if(env.XJ_FIXTURE_PREVIEW!=='1'||env.XJ_LOCAL_DB!=='1'||env.DATABASE_URL||
    env.SITE_URL!=='http://127.0.0.1:3002'||!env.XJ_DATA_DIR||!equal(resolve(env.XJ_DATA_DIR),store)){
  throw new Error('Fixture seed refused: use only XJ_FIXTURE_PREVIEW=1, XJ_LOCAL_DB=1, no DATABASE_URL, SITE_URL=http://127.0.0.1:3002 and XJ_DATA_DIR=.xj-data/sichuan-preview from web.');
}
// Refuse alternate directories through junctions/symlinks, even when string paths match.
const actualWeb=await realpath(web);
for(const suffix of ['.xj-data','.xj-data/sichuan-preview']){
  const proposed=resolve(web,suffix);
  const stat=await lstat(proposed).catch(error=>{if(error.code==='ENOENT')return null;throw error;});
  if(stat && (stat.isSymbolicLink()||!stat.isDirectory()||!equal(await realpath(proposed),resolve(actualWeb,suffix))))
    throw new Error('Fixture seed refused: data directory is not the dedicated preview directory.');
}
env.XJ_DATA_DIR=store;

const sampleRoot=resolve(web,'../front');
const sandbox={window:{}};
runInNewContext(await readFile(resolve(sampleRoot,'data.js'),'utf8'),sandbox,{timeout:1000});
const rows=sandbox.window.XJ_DATA;
if(!Array.isArray(rows)||rows.length!==6)throw new Error('Expected the six original fixtures.');
const settings={
  'chongzhou-chicken':{modes:['meal'],cooking:'17',dish:'340'},
  'dujiangyan-tofu':{modes:['meal','cooking'],ingredients:'355',cooking:'358',dish:'354'},
  'qionglai-garden':{modes:['cooking','discuss'],surroundings:'123',dish:'101'},
  'pengzhou-family':{modes:['meal'],dish:'101'},
  'dayi-pork':{modes:['meal'],dish:'140'},
  'pujiang-rice':{modes:['discuss'],dish:'101'},
};
const dateFormat=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'});
const base=Date.now();
const dates=[1,2,3].map(i=>dateFormat.format(new Date(base+i*86400000)));
const images=new Map();
async function image(id){
  if(typeof id!=='string'||!/^\d+$/.test(id))throw new Error('Invalid licensed reference asset ID.');
  if(!images.has(id)){
    const bytes=await sharp(resolve(sampleRoot,'assets',id+'.jpg'),{limitInputPixels:20e6,failOn:'warning'})
      .rotate().resize({width:1600,height:1600,fit:'inside',withoutEnlargement:true}).webp({quality:82}).toBuffer();
    if(!bytes.byteLength||bytes.byteLength>3*1024*1024)throw new Error('Invalid licensed reference asset size.');
    images.set(id,bytes);
  }
  return images.get(id);
}

const owner='xj-sichuan-preview-owner';
const password=env.XJ_FIXTURE_OWNER_PASSWORD;
if(password!==undefined&&(password.length<12||password.length>200))
  throw new Error('Optional fixture owner password must be 12–200 characters.');
const disabled='!disabled-fixture-account!';
const passwordHash=password ? await import('../lib/server/auth-credentials.mjs').then(m=>m.hashPassword(password)) : disabled;
const {transaction,closeDb}=await import('../lib/server/db.mjs');
try {
  const result=await transaction(async tx=>{
    let kitchensAdded=0,mediaAdded=0,slotsAdded=0;
    await tx.query("INSERT INTO users(id,email,display_name,password_hash,role) VALUES($1,$2,$3,$4,'user') ON CONFLICT(id) DO NOTHING",
            [owner,'sichuan-owner@example.test','四川预览示例厨房',passwordHash]);
    if(password)await tx.query('UPDATE users SET password_hash=$1 WHERE id=$2 AND email=$3 AND password_hash=$4',
      [passwordHash,owner,'sichuan-owner@example.test',disabled]);
    for(const row of rows){
      const per=settings[row.id];
      if(!per)throw new Error('Invalid seed slug.');
      const id='xj-fixture-'+row.id;
      const created=await tx.query(`INSERT INTO kitchens(id,slug,title,area,province,intro,price_fen,capacity,modes,status,creator_id)
        VALUES($1,$2,$3,$4,'CN-SC',$5,$6,6,$7,'published',$8) ON CONFLICT(id) DO NOTHING RETURNING id`,
        [id,row.id,row.title,row.area,row.intro+'（本地测试资料；照片为参考素材。）',Math.round(row.price*100),per.modes,owner]);
      if(created.rows.length){
        kitchensAdded++;
        await tx.query("INSERT INTO kitchen_members(kitchen_id,user_id,role) VALUES($1,$2,'owner')",[id,owner]);
        const media={kitchen:'213',surroundings:'123',ingredients:'355',cooking:'17',dish:'101'};
        for(const kind of Object.keys(media)){
          const bytes=await image(per[kind]||media[kind]);
          await tx.query("INSERT INTO kitchen_media(id,kitchen_id,kind,mime,bytes) VALUES($1,$2,$3,'image/webp',$4)",
            [id+'-'+kind,id,kind,bytes]);
          mediaAdded++;
        }
        if(!Object.values(media).includes(row.photos[0])&&!Object.values(per).includes(row.photos[0])){
          await tx.query("INSERT INTO kitchen_media(id,kitchen_id,kind,mime,bytes) VALUES($1,$2,'extra','image/webp',$3)",
            [id+'-cover-reference',id,await image(row.photos[0])]);
          mediaAdded++;
        }
      }
      const {rows:[current]}=await tx.query('SELECT status,capacity FROM kitchens WHERE id=$1 AND creator_id=$2 AND slug=$3',[id,owner,row.id]);
      if(!current || current.status!=='published')continue;
      for(const date of dates)for(const minute of [690,1080]){
        const capacity=Math.min(current.capacity,6);
        const slot=await tx.query(`INSERT INTO slots(id,kitchen_id,date_local,start_minute,capacity,reserved,active)
          VALUES($1,$2,$3::date,$4,$5,0,true) ON CONFLICT(kitchen_id,date_local,start_minute) DO NOTHING RETURNING id`,
          [id+'-'+date+'-'+minute,id,date,minute,capacity]);
        slotsAdded+=slot.rows.length;
      }
    }
    const {rows:[totals]}=await tx.query(`SELECT
        count(*) FILTER(WHERE status='published')::int AS published
      FROM kitchens WHERE creator_id=$1 AND left(id,11)='xj-fixture-'`,[owner]);
    return {kitchensAdded,mediaAdded,slotsAdded,published:totals.published,dates};
  });
  console.log(JSON.stringify(result));
} finally {await closeDb();}
