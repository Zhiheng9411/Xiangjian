import {readFile,writeFile,mkdir,readdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const front=path.join(root,'front');
const read=name=>readFile(path.join(front,name),'utf8');
const assets={};
for(const name of await readdir(path.join(front,'assets'))) {
  if(!/^\d+\.jpg$/.test(name)) continue;
  const data=await readFile(path.join(front,'assets',name));
  assets[name.slice(0,-4)]='data:image/jpeg;base64,'+data.toString('base64');
}
const css=await read('visitor.css');
const names=['assets/credits.js','data.js','model.js','app.js'];
const scripts=await Promise.all(names.map(read));
const text=(await read('index.html'))
  .replace('<link rel="stylesheet" href="./visitor.css">',()=>'<style>\n'+css+'</style>')
  .replace(/<script src="[^"]+" defer><\/script>\s*/g,'')
  .replace('</body>',()=>'<script>\nwindow.XJ_OFFLINE=true; window.XJ_ASSETS='+JSON.stringify(assets)+';\n'
       +scripts.map(x=>x.replace(/<\/script/gi,'<\\/script')).join('\n;\n')+'\n</script>\n</body>');
const ver=JSON.parse(await readFile(path.join(root,'package.json'),'utf8')).version;
const destination=process.argv[2]?path.resolve(process.argv[2]):path.join(root,'releases','Xiangjian-visitor-'+ver+'.html');
await mkdir(path.dirname(destination),{recursive:true});
try { await writeFile(destination,text,{flag:'wx'}); }
catch(e) {
  if(e.code!=='EEXIST')throw e;
  if(await readFile(destination,'utf8')!==text)
    throw new Error('已有不同审核稿，请改版本号或另指定输出文件。');
}
console.log(destination);
