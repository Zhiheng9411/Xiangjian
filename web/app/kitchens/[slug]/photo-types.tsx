import { photoKinds } from '../../../lib/experience';
import { Picture } from '../../ui';
import type { Kitchen } from '../../../lib/visitor';
export function PhotoTypes({item}:{item:Kitchen}) {
  return <section id="photo-types" className="detail-section" aria-labelledby="photo-types-title">
    <h2 id="photo-types-title">家庭厨房的 5 类图片</h2>
    <ul className="photo-types">{photoKinds.map(({id,label,hint})=>{
      const sample=item.categoryPhotos?.[id];
      return <li key={id} id={'photo-'+id} tabIndex={-1}>
        {sample ? <Picture id={sample} alt={label+'参考照片'}/> : <span className="photo-placeholder">待补照片</span>}
        <div><strong>{label}</strong><p className="muted">{sample?'图片参考':hint}</p></div>
      </li>;
    })}</ul>
  </section>;
}
