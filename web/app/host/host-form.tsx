'use client';
import {useEffect,useState,type FormEvent} from 'react';
import {photoKinds,experienceModes,type ExperienceMode,type PhotoKind} from '../../lib/experience';
import {provinces,type ProvinceCode} from '../../lib/provinces';

type Media={id:string;kind:PhotoKind|'extra'};
export type DepositMode='none'|'fixed'|'percent';
export type ManagedKitchen={id:string;slug:string;title:string;area:string;province:ProvinceCode;intro:string;price_fen:number;capacity:number;modes:ExperienceMode[];status:string;rejection_note:string|null;public_lng?:number|null;public_lat?:number|null;public_crs?:'gcj02'|'wgs84'|null;deposit_mode?:DepositMode;deposit_value?:number;media:Media[]};
const states:Record<string,string>={draft:'草稿',submitted:'待审核',published:'已发布',rejected:'已退回',archived:'已归档'};
type Fields={title:string;area:string;province:ProvinceCode;intro:string;price:string;capacity:string};
const defaults:Fields={title:'',area:'',province:'CN-SC',intro:'',price:'',capacity:''};
const format=(k:ManagedKitchen):Fields=>({...k, price:String(k.price_fen/100),capacity:String(k.capacity)});
async function post(body:Record<string,unknown>|FormData){
  const res=await fetch('/api/owner',{method:'POST',...(body instanceof FormData?{body}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})});
  const data=await res.json();
  if(!res.ok)throw new Error(data.error||data.message||'没有保存，请重试。');
  return data;
}
function PhotoInput({id,label,hint,file,existing,onFile,onRemove,disabled}:{
  id:string;label:string;hint:string;file?:File;existing?:Media;onFile:(f:File)=>void;onRemove:()=>void;disabled:boolean;
}) {
  const [preview,setPreview]=useState('');
  const [dragging,setDragging]=useState(false);
  useEffect(()=>{
    if(!file){setPreview('');return;}
    const path=URL.createObjectURL(file);
    setPreview(path);
    return ()=>URL.revokeObjectURL(path);
  },[file]);
  const url=preview|| (existing?'/api/media/'+existing.id:'');
  return <div className="host-upload" data-dragging={dragging}
    onDragOver={e=>{e.preventDefault();if(!disabled){e.dataTransfer.dropEffect='copy';setDragging(true);}}}
    onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))setDragging(false);}}
    onDrop={e=>{e.preventDefault();setDragging(false);if(!disabled && e.dataTransfer.files[0])onFile(e.dataTransfer.files[0]);}}>
    <label className="host-upload-picker">
      <strong>{label}</strong><span>{hint}</span>
      {url?<img src={url} alt={label+'照片预览'}/>:<span className="photo-placeholder">拖入图片</span>}
      <span className="button button-small host-pick-label" aria-hidden="true">{url?'更换照片':'添加照片'}</span>
      <input className="host-native-picker" id={'upload-'+id} aria-label={(url?'更换':'添加')+label+'照片'} type="file" disabled={disabled}
        accept="image/jpeg,image/png,image/webp" onChange={e=>{const f=e.target.files?.[0];if(f)onFile(f);e.target.value='';}}/>
    </label>
    {(file||existing)&&<><span className="host-filename">{file?.name||'已保存'}</span><button className="button button-small" disabled={disabled}
      type="button" aria-label={'移除'+label} onClick={onRemove}>移除</button></>}
  </div>;
}
type PoiSuggestion={name:string;region:string;lng:number;lat:number;crs:'gcj02'};
function PoiPicker({apply}:{apply:(point:PoiSuggestion)=>void}){
  const [enabled,setEnabled]=useState<boolean|null>(null);
  const [query,setQuery]=useState('');
  const [region,setRegion]=useState('');
  const [busy,setBusy]=useState(false);
  const [points,setPoints]=useState<PoiSuggestion[]>([]);
  const [feedback,setFeedback]=useState('');
  const [error,setError]=useState('');
  useEffect(()=>{
    const controller=new AbortController();
    fetch('/api/maps/poi',{cache:'no-store',signal:controller.signal})
      .then(async r=>setEnabled(r.ok&&Boolean((await r.json()).enabled)))
      .catch(()=>{if(!controller.signal.aborted)setEnabled(false);});
    return ()=>controller.abort();
  },[]);
  async function search(){
    setBusy(true);setPoints([]);setFeedback('');setError('');
    try{
      const r=await fetch('/api/maps/poi',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query,region})});
      const result=await r.json();
      if(!r.ok)throw new Error(result.error||'暂未读取地点。');
      setPoints(result.points);
      if(!result.points.length)setFeedback('没有匹配的公共地点，可以换个地标。');
    }catch(e){setError(e instanceof Error? e.message:'地点搜索暂时不可用。');}
    finally{setBusy(false);}
  }
  function clear(){setPoints([]);setFeedback('');setError('');}
  if(enabled===null)return null;
  if(!enabled)return <p className="muted">高德公共地标搜索未启用，可手动填写大致坐标。</p>;
  return <div className="host-form" style={{marginTop:12}}>
    <div className="host-fields">
      <label>公共地标<input type="search" maxLength={48} value={query} disabled={busy} onChange={e=>{setQuery(e.target.value);clear();}} placeholder="例如：人民公园"/></label>
      <label>城市或区划编码<input maxLength={24} value={region} disabled={busy} onChange={e=>{setRegion(e.target.value);clear();}} placeholder="例如：成都市"/></label>
      <div className="host-actions"><button type="button" className="button" disabled={busy||query.trim().length<2||region.trim().length<3} onClick={()=>void search()}>{busy?'正在搜索…':'搜索公共地标'}</button></div>
    </div>
    {!!points.length&&<ul>{points.map((point,i)=><li key={i}>
      <button type="button" className="button button-small" onClick={()=>{
        apply(point);setPoints([]);setFeedback('已填入近似坐标。请核对并在批准发布时确认使用。');
      }}>采用 {point.name}{point.region?' · '+point.region:''}</button>
    </li>)}</ul>}
    {feedback&&<p role="status">{feedback}</p>}
    {error&&<p role="alert">{error}</p>}
    <p className="muted">地点数据来自高德地图；只搜索公共地标，不输入家庭地址。</p>
  </div>;
}
export function HostForm({initial,admin=false,paymentEnabled=false}:{initial:ManagedKitchen[];admin?:boolean;paymentEnabled?:boolean}) {
  const [kitchens,setKitchens]=useState(initial);
  const [current,setCurrent]=useState<ManagedKitchen|null>(null);
  const [fields,setFields]=useState<Fields>(defaults);
  const [files,setFiles]=useState<Partial<Record<PhotoKind|'extra',File>>>({});
  const [mode,setMode]=useState<ExperienceMode[]>([]);
  const [note,setNote]=useState('');
  const [email,setEmail]=useState('');
  const [invite,setInvite]=useState('');
  const [lng,setLng]=useState('');
  const [lat,setLat]=useState('');
  const [crs,setCrs]=useState('gcj02');
  const [depositMode,setDepositMode]=useState<DepositMode>('percent');
  const [depositValue,setDepositValue]=useState('30');
  const [depositBusy,setDepositBusy]=useState(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [error,setError]=useState('');
  const disabled=busy|| (!!current&&!['draft','rejected'].includes(current.status));
  const byKind=Object.fromEntries(current?.media.map(media=>[media.kind,media])||[]);
  const missing=photoKinds.filter(k=>!files[k.id]&&!byKind[k.id]);
  function begin(item:ManagedKitchen|null){
    setCurrent(item);setFields(item?format(item):defaults);setFiles({});setMode(item?.modes||[]);
    setNote('');setInvite('');setEmail('');setMessage('');setError('');
    setLng(item?.public_lng==null?'':String(item.public_lng));setLat(item?.public_lat==null?'':String(item.public_lat));setCrs(item?.public_crs||'gcj02');
    const mode=item?.deposit_mode||'percent';
    setDepositMode(mode);
    setDepositValue(!item||mode==='none'?'':String((item.deposit_value||0)/(mode==='fixed'?100:100)));
  }
  function record(k:ManagedKitchen){
    setCurrent(k);
    setKitchens(prev=>[k,...prev.filter(x=>x.id!==k.id)]);
  }
  function field<K extends keyof Fields>(key:K,value:Fields[K]){setFields(old=>({...old,[key]:value}));}
  function choose(kind:PhotoKind|'extra',file:File){
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8*1024*1024){setError('照片需为不超过 8 MB 的 JPG、PNG 或 WebP。');return;}
    setError('');setFiles(old=>({...old,[kind]:file}));
  }
  function discard(kind:PhotoKind|'extra'){
    setFiles(old=>{const next={...old};delete next[kind];return next;});
  }
  async function remove(kind:PhotoKind|'extra',existing?:Media){
    if(files[kind]){discard(kind);return;}
    if(!existing||!current)return;
    setBusy(true);setError('');
    try{
      await post({action:'remove',id:current.id,mediaId:existing.id});
      record({...current,media:current.media.filter(m=>m.id!==existing.id)});
    }catch(e){setError((e as Error).message);}
    finally{setBusy(false);}
  }
  async function persist(form:HTMLFormElement,review:boolean){
    if(disabled||!form.reportValidity())return;
    if(review&&missing.length){setError('还缺：'+missing.map(x=>x.label).join('、'));document.getElementById('upload-'+missing[0].id)?.focus();return;}
    setBusy(true);setError('');setMessage('');
    try{
      const data={title:fields.title,area:fields.area,province:fields.province,intro:fields.intro,priceFen:Math.round(Number(fields.price)*100),capacity:Number(fields.capacity)};
      let item=current;
      if(item)await post({action:'update',id:item.id,...data});
      else item=(await post({action:'create',proxy:admin,...data})).kitchen as ManagedKitchen;
      item={...item,...data,price_fen:data.priceFen};
      record(item);
      for(const [kind,file] of Object.entries(files)){
        if(!file)continue;
        const payload=new FormData();payload.set('file',file);payload.set('id',item.id);payload.set('kind',kind);
        const {media}=await post(payload) as {media:Media};
        item={...item,media:[...item.media.filter(m=>kind==='extra'||m.kind!==kind),media]};
        record(item);discard(kind as PhotoKind|'extra');
      }
      if(review){
        await post({action:'submit',id:item.id});
        record({...item,status:'submitted'});setMessage('已提交，等待管理员审核。');
      } else setMessage('草稿已保存在服务器。');
    }catch(e){setError((e as Error).message);}
    finally{setBusy(false);}
  }
  async function administer(action:string){
    if(!current)return;
    setError('');setMessage('');setBusy(true);
    try{
      const result=await post({action,id:current.id,modes:mode,note,email,lng:lng===''?null:Number(lng),lat:lat===''?null:Number(lat),crs});
      if(action==='invite'){
        setInvite(new URL(result.path,window.location.origin).href);setMessage('邀请已生成，请自行发给对方。');
      }else{
        record({...current,status:result.status,modes:mode,rejection_note:action==='reject'?note:null});
        setMessage(action==='publish'?'已发布，游客现在可以看到。':action==='reject'?'已退回，请让主人修改。':'已下架为草稿。');
      }
    }catch(e){setError((e as Error).message);}
    finally{setBusy(false);}
  }
  async function saveDeposit(){
    if(!current||depositBusy)return;
    let normalizedValue=0;
    if(depositMode!=='none'){
      const input=Number(depositValue);
      if(!Number.isFinite(input)||input<=0){
        setError(depositMode==='fixed'?'请输入大于 0 的固定定金金额。':'请输入大于 0 的定金比例。');
        return;
      }
      if(depositMode==='fixed'){
        if(input>99999.99){setError('固定定金不能超过 99999.99 元。');return;}
        normalizedValue=Math.round(input*100);
      }else{
        if(input>100){setError('定金比例不能超过 100%。');return;}
        normalizedValue=Math.round(input*100);
      }
    }
    setDepositBusy(true);setError('');setMessage('');
    try{
      const result=await post({action:'deposit',id:current.id,depositMode,depositValue:normalizedValue}) as {policy:{deposit_mode:DepositMode;deposit_value:number}};
      record({...current,...result.policy});
      setMessage('定金规则已保存。');
    }catch(e){setError((e as Error).message);}
    finally{setDepositBusy(false);}
  }
  function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();void persist(e.currentTarget,true);}
  return <>
    <section className="host-card" style={{marginTop:20}} aria-label="厨房记录">
      <div className="host-actions"><h2>{admin?'审核与代录':'我的厨房'}</h2><button type="button" className="button button-small" disabled={busy} onClick={()=>begin(null)}>新建{admin?'代录':''}草稿</button></div>
      {!kitchens.length?<p className="muted">目前没有厨房记录。</p>:<ul>{kitchens.map(k=><li key={k.id}>
        <button className="button button-small" disabled={busy} type="button" aria-pressed={current?.id===k.id} onClick={()=>begin(k)}>{k.title} · {states[k.status]}</button>
        {k.status==='published'&&<>　<a className="text-link" href={'/kitchens/'+k.slug}>查看公开详情</a></>}
      </li>)}</ul>}
    </section>
    <form className="host-form" onSubmit={submit}>
      <section className="host-card" aria-labelledby="host-basic"><h2 id="host-basic">基本资料 {current&&<small className="muted">{states[current.status]}</small>}</h2>
        {current?.rejection_note&&<p role="note">退回原因：{current.rejection_note}</p>}
        <div className="host-fields">
          <label>厨房名称<input required maxLength={48} disabled={disabled} value={fields.title} onChange={e=>field('title',e.target.value)}/></label>
          <label>省份<select disabled={disabled} value={fields.province} onChange={e=>field('province',e.target.value as ProvinceCode)}>{Object.entries(provinces).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
          <label>大致地区<input required maxLength={48} placeholder="例如：都江堰某村" disabled={disabled} value={fields.area} onChange={e=>field('area',e.target.value)}/></label>
          <label className="host-intro">家庭介绍<textarea required maxLength={500} rows={3} disabled={disabled} value={fields.intro} onChange={e=>field('intro',e.target.value)}/></label>
          <label>一桌参考费用（元）<input required type="number" min="0.01" max="99999" step="0.01" disabled={disabled} value={fields.price} onChange={e=>field('price',e.target.value)}/></label>
          <label>每桌最多接待（人）<input required type="number" min="1" max="50" step="1" disabled={disabled} value={fields.capacity} onChange={e=>field('capacity',e.target.value)}/></label>
        </div>
      </section>
      {current&&<section className="host-card" aria-labelledby="host-deposit">
        <h2 id="host-deposit">预约定金</h2>
        <p className="muted">游客提交预约时先支付定金，主人确认后进入接待流程。当前版本使用平台模拟担保账本，不发生真实资金结算。</p>
        {!paymentEnabled&&<p role="note">站点尚未开启在线支付；这里可以先保存规则，支付开关开启后对新预约生效。</p>}
        <div className="host-fields">
          <label>定金方式
            <select value={depositMode} disabled={depositBusy} onChange={e=>setDepositMode(e.target.value as DepositMode)}>
              <option value="percent">按参考餐费比例</option>
              <option value="fixed">固定金额</option>
              <option value="none">不收定金</option>
            </select>
          </label>
          {depositMode==='percent'&&<label>定金比例（%）
            <input type="number" min="1" max="100" step="1" value={depositValue} disabled={depositBusy} onChange={e=>setDepositValue(e.target.value)}/>
          </label>}
          {depositMode==='fixed'&&<label>每单定金（元）
            <input type="number" min="0.01" max="99999.99" step="0.01" value={depositValue} disabled={depositBusy} onChange={e=>setDepositValue(e.target.value)}/>
          </label>}
        </div>
        <div className="host-actions"><button type="button" className="button" disabled={depositBusy} onClick={()=>void saveDeposit()}>{depositBusy?'正在保存…':'保存定金规则'}</button></div>
      </section>}
      <section className="host-card" aria-labelledby="host-photos"><h2 id="host-photos">厨房照片 <small className="muted">{5-missing.length} / 5 类</small></h2>
        <div className="host-upload-grid">{photoKinds.map(kind=><PhotoInput key={kind.id} {...kind} file={files[kind.id]}
          existing={byKind[kind.id]} disabled={disabled} onFile={file=>choose(kind.id,file)} onRemove={()=>void remove(kind.id,byKind[kind.id])}/>)}
          {!disabled&&<PhotoInput id="extra" label="其他照片（选填）" hint="每次可添加一张额外照片" file={files.extra} disabled={disabled}
            onFile={file=>choose('extra',file)} onRemove={()=>discard('extra')}/>}
        </div>
        {current?.media.filter(m=>m.kind==='extra').map((m,index)=><div key={m.id} className="host-actions">
          <a className="text-link" href={'/api/media/'+m.id}>其他图片 {index+1}</a>
          {!disabled&&<button className="button button-small" type="button" onClick={()=>void remove('extra',m)}>移除</button>}
        </div>)}
      </section>
      {!disabled&&<div className="host-actions">
        <button className="button" type="button" onClick={e=>{if(e.currentTarget.form)void persist(e.currentTarget.form,false);}}>保存草稿</button>
        <button className="button button-primary" type="submit">提交审核</button>
      </div>}
    </form>
    {admin&&current&&<section className="host-form" aria-label="管理员操作">
      {current.status==='submitted'&&<div className="host-card">
        <h2>审核并配置体验方式</h2>
        <fieldset disabled={busy}><legend>游客可选的方式</legend>
          {(Object.entries(experienceModes) as [ExperienceMode,string][]).map(([id,label])=><label key={id} style={{display:'flex',alignItems:'center'}}><input style={{width:'auto',minHeight:'auto'}} type="checkbox" checked={mode.includes(id)} onChange={e=>setMode(old=>e.target.checked?[...old,id]:old.filter(item=>item!==id))}/>{label}</label>)}
        </fieldset>
        <fieldset disabled={busy}><legend>公开地图标点（选填）</legend>
          <p className="muted">只填已获同意的村镇或附近公共地标，不填写家庭住址。服务器将坐标四舍五入到两位小数。</p>
          <PoiPicker key={current.id} apply={point=>{setLng(String(point.lng));setLat(String(point.lat));setCrs(point.crs);}}/>
          <div className="host-fields">
            <label>经度<input type="number" step="any" value={lng} onChange={e=>setLng(e.target.value)}/></label>
            <label>纬度<input type="number" step="any" value={lat} onChange={e=>setLat(e.target.value)}/></label>
            <label>坐标系<select value={crs} onChange={e=>setCrs(e.target.value)}><option value="gcj02">高德 GCJ-02</option><option value="wgs84">GPS WGS84</option></select></label>
          </div>
        </fieldset>
        <div className="host-actions"><button className="button button-primary" type="button" disabled={busy||!mode.length} onClick={()=>void administer('publish')}>批准发布</button></div>
        <label>退回原因<input maxLength={350} disabled={busy} value={note} onChange={e=>setNote(e.target.value)}/></label>
        <button className="button" type="button" disabled={busy||!note.trim()} onClick={()=>void administer('reject')}>退回修改</button>
      </div>}
      {current.status==='published'&&<div className="host-card"><h2>发布管理</h2><button className="button" type="button" disabled={busy} onClick={()=>void administer('unpublish')}>下架为草稿</button></div>}
      <div className="host-card"><h2>邀请主人认领</h2>
        <label>主人的登录邮箱<input type="email" disabled={busy} value={email} onChange={e=>setEmail(e.target.value)}/></label>
        <button className="button" type="button" disabled={busy||!email.trim()} onClick={()=>void administer('invite')}>生成认领链接</button>
        {invite&&<label>认领链接（72 小时内仅限受邀邮箱使用一次）<input value={invite} readOnly onFocus={e=>e.target.select()}/><button className="button button-small" type="button" onClick={()=>void navigator.clipboard.writeText(invite).then(()=>setMessage('已复制认领链接。')).catch(()=>setMessage('请选中文字手动复制。'))}>复制链接</button></label>}
      </div>
    </section>}
    <div style={{marginTop:16}} aria-live="polite">
      {busy&&<p className="muted" role="status">正在处理…</p>}
      {message&&<p role="status">{message}</p>}
      {error&&<p className="booking-result" role="alert">{error}</p>}
    </div>
  </>;
}
