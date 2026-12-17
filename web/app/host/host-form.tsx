'use client';
import {useEffect,useRef,useState,type FormEvent} from 'react';
import {missingPhotoKinds,photoKinds,type PhotoKind} from '../../lib/experience';
import {emptyDraft,loadDraft,saveDraft,type Draft} from './draft-store';

function PhotoInput({kind,file,onFile,onRemove,disabled}:{
  kind:(typeof photoKinds)[number];file?:File;onFile:(f:File)=>void;onRemove:()=>void;disabled:boolean;
}) {
  const [url,setUrl]=useState('');
  const [dragging,setDragging]=useState(false);
  useEffect(()=>{
    if(!file){setUrl('');return;}
    const path=URL.createObjectURL(file);
    setUrl(path);
    return ()=>URL.revokeObjectURL(path);
  },[file]);
  return <div className="host-upload" data-dragging={dragging}
    onDragOver={e=>{e.preventDefault();if(!disabled){e.dataTransfer.dropEffect='copy';setDragging(true);}}}
    onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))setDragging(false);}}
    onDrop={e=>{e.preventDefault();setDragging(false);if(!disabled && e.dataTransfer.files[0])onFile(e.dataTransfer.files[0]);}}>
    {url ? <img src={url} alt={kind.label+'照片预览'}/> : <div className="photo-placeholder">拖入图片或选择文件</div>}
    <label><strong>{kind.label}</strong><span>{kind.hint}</span>
      <input id={'upload-'+kind.id} aria-label={'上传'+kind.label} type="file" disabled={disabled}
        accept="image/jpeg,image/png,image/webp" onChange={e=>{const f=e.target.files?.[0];if(f)onFile(f);e.target.value='';}}/>
    </label>
    {file&&<><span className="host-filename">{file.name}</span><button className="button button-small" disabled={disabled}
      type="button" aria-label={'移除'+kind.label} onClick={onRemove}>移除</button></>}
  </div>;
}
export function HostForm() {
  const [draft,setDraft]=useState<Draft>(emptyDraft);
  const [ready,setReady]=useState(false);
  const [pending,setPending]=useState(0);
  const [saving,setSaving]=useState(false);
  const [message,setMessage]=useState('');
  const [error,setError]=useState('');
  const uploadSequence=useRef<Partial<Record<PhotoKind,number>>>({});
  useEffect(()=>{
    let active=true;
    loadDraft().then(value=>{if(active && value)setDraft(value);})
      .catch(()=>{if(active)setError('浏览器无法恢复本地草稿。');})
      .finally(()=>{if(active)setReady(true);});
    return ()=>{active=false;};
  },[]);
  const missing=missingPhotoKinds(draft.photos);
  const disabled=!ready || saving;
  function field(name:Exclude<keyof Draft,'photos'>, value:string) {
    setDraft(old=>({...old,[name]:value}));setMessage('');
  }
  async function addPhoto(id:PhotoKind,file:File) {
    setMessage('');setError('');
    const current=(uploadSequence.current[id]||0)+1;
    uploadSequence.current[id]=current;
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8*1024*1024) {
      setError('请选择 JPG、PNG 或 WebP，每张不超过 8 MB。');return;
    }
    setPending(p=>p+1);
    try {
      const image=await createImageBitmap(file);
      image.close();
      if(uploadSequence.current[id]===current)setDraft(old=>({...old, photos:{...old.photos,[id]:file}}));
    } catch { if(uploadSequence.current[id]===current)setError('这张照片无法打开，请换一张。'); }
    finally {setPending(p=>p-1);}
  }
  function removePhoto(id:PhotoKind) {
    uploadSequence.current[id]=(uploadSequence.current[id]||0)+1;
    setDraft(old=>{const photos={...old.photos};delete photos[id];return {...old,photos};});
    setMessage('');
  }
  async function persist(review:boolean) {
    setError('');setMessage('');
    setSaving(true);
    try {
      await saveDraft(draft);
      setMessage(review?'通过本地模拟审核提交检查。未上传，也未上架。':'草稿已保存在此浏览器。');
    } catch { setError('未能保存草稿，请检查浏览器存储是否可用后重试。'); }
    finally {setSaving(false);}
  }
  async function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (disabled||pending) return;
    setError('');setMessage('');
    if(missing.length){
      setError('还缺：'+missing.map(p=>p.label).join('、')+'。五类齐全才能送审。');
      document.getElementById('upload-'+missing[0].id)?.focus();
      return;
    }
    if(!draft.title.trim()||!draft.area.trim()||!draft.intro.trim()){
      setError('请填写厨房名称、大致地区和家庭介绍。');return;
    }
    await persist(true);
  }
  return <form className="host-form" onSubmit={submit}>
    <section className="host-card" aria-labelledby="host-basic"><h2 id="host-basic">基本资料</h2>
      <div className="host-fields">
        <label>厨房名称<input required maxLength={48} disabled={disabled} value={draft.title} onChange={e=>field('title',e.target.value)}/></label>
        <label>大致地区<input required maxLength={48} placeholder="例如：都江堰某村" disabled={disabled} value={draft.area} onChange={e=>field('area',e.target.value)}/></label>
        <label className="host-intro">家庭介绍<textarea required maxLength={500} rows={3} disabled={disabled} value={draft.intro} onChange={e=>field('intro',e.target.value)}/></label>
        <label>一桌参考费用（元）<input required type="number" min="1" max="99999" step="1" disabled={disabled} value={draft.price} onChange={e=>field('price',e.target.value)}/></label>
        <label>每桌最多接待（人）<input required type="number" min="1" max="50" step="1" disabled={disabled} value={draft.capacity} onChange={e=>field('capacity',e.target.value)}/></label>
      </div>
    </section>
    <section className="host-card" aria-labelledby="host-photos"><h2 id="host-photos">厨房照片 <small className="muted">{5-missing.length} / 5 类已选</small></h2>
      <div className="host-upload-grid">{photoKinds.map(kind=><PhotoInput key={kind.id} kind={kind} file={draft.photos[kind.id]}
        disabled={disabled} onFile={file=>void addPhoto(kind.id,file)} onRemove={()=>removePhoto(kind.id)}/>)}</div>
    </section>
    <p className="muted">体验方式由管理员审核时配置。地址只填到地区或村镇；这里不上传照片或收集联系方式。</p>
    <div className="host-actions">
      <button className="button" type="button" disabled={disabled||pending>0} onClick={()=>void persist(false)}>保存本地草稿</button>
      <button className="button button-primary" type="submit" disabled={disabled||pending>0}>模拟提交审核</button>
      {message&&<p className="booking-result" role="status">{message}</p>}
      {error&&<p className="booking-result" role="alert">{error}</p>}
    </div>
  </form>;
}
