'use strict';
(function(root){
  const pages = new Set(['home','find','saved','detail']);
  function filters(query) {
    return {q:(query.get('q')||'').trim().slice(0,80), area:(query.get('area')||'').slice(0,30),
      view:query.get('view')==='map'?'map':'cards', from:query.get('from')==='saved'?'saved':'find'};
  }
  function readRoute(search) {
    const params=new URLSearchParams(search), wanted=params.get('page');
    return {...filters(params),page:pages.has(wanted)?wanted:'home',id:(params.get('id')||'').slice(0,80)};
  }
  function routeUrl(page, filter={}) {
    const q=new URLSearchParams({page});
    if(page==='detail'&&filter.id) q.set('id',filter.id);
    if(['detail','find','saved'].includes(page)) {
      if(filter.area) q.set('area',filter.area);
      if(filter.q) q.set('q',filter.q);
      if(filter.view==='map') q.set('view','map');
    }
    if(page==='detail'&&filter.from==='saved') q.set('from','saved');
    return '?'+q.toString();
  }
  function select(items,state,saved) {
    const q=(state.q||'').trim().toLowerCase();
    return items.filter(x=>(state.page!=='saved'||saved.has(x.id))&&
      (!state.area||state.area===x.area)&&
      (!q||[x.title,x.area,x.activity,x.intro].join(' ').toLowerCase().includes(q)));
  }
  function rating(item) {
    const count=Number.isInteger(item.count)&&item.count>0?item.count:0;
    const score=Number.isFinite(item.score)&&item.score>=1&&item.score<=5&&count>=3?item.score.toFixed(1):null;
    return {score,count,label:count?count+' 条评价':'暂无评价'};
  }
  const api={readRoute,routeUrl,select,rating};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.XJ_MODEL=api;
})(typeof window!=='undefined'?window:globalThis);
