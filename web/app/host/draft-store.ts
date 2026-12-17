import type { PhotoKind } from '../../lib/experience';
export type Draft = {
  title:string; area:string; intro:string; price:string; capacity:string;
  photos:Partial<Record<PhotoKind,File>>;
};
export const emptyDraft:Draft={title:'',area:'',intro:'',price:'',capacity:'',photos:{}};
let connection: Promise<IDBDatabase>|undefined;
function database() {
  return connection ??= new Promise<IDBDatabase>((resolve,reject)=>{
    const open=indexedDB.open('xiangjian-host-draft',1);
    open.onupgradeneeded=()=>open.result.createObjectStore('drafts');
    open.onerror=()=>reject(open.error);
    open.onsuccess=()=>resolve(open.result);
  }).catch(error=>{connection=undefined;throw error;});
}
export async function loadDraft():Promise<Draft|undefined> {
  const db=await database();
  return new Promise((resolve,reject)=>{
    const req=db.transaction('drafts').objectStore('drafts').get('current');
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
}
export async function saveDraft(draft:Draft):Promise<void> {
  const db=await database();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('drafts','readwrite');
    tx.oncomplete=()=>resolve();
    tx.onerror=()=>reject(tx.error);
    tx.onabort=()=>reject(tx.error);
    tx.objectStore('drafts').put(draft,'current');
  });
}
