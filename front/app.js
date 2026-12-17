'use strict';
(() => {
  const d=document;
  const main=d.querySelector('#main');
  const status=d.querySelector('#announcer');
  const gallery=d.querySelector('#gallery-dialog');
  const info=d.querySelector('#info-dialog');
  const items=window.XJ_DATA;
  const model=window.XJ_MODEL;
  const byId=new Map(items.map(x=>[x.id,x]));
  const areas=[...new Set(items.map(x=>x.area))];
  const storageKey='xiangjian-visitor-favorites-v1';
  const assetId=id => window.XJ_ASSETS?.[id]||'./assets/'+id+'.jpg';
  const esc = x => String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const format = new Intl.NumberFormat('zh-CN',{maximumFractionDigits:0});
  const known = new Set(Object.keys(window.XJ_ASSETS||{}).concat(items.flatMap(x=>x.photos),['17']));
  const icons = {
    heart:'<path d="M12 20.5 4.5 13C-1 7 6 2.5 12 8c6-5.5 13-1 7.5 5L12 20.5Z"/>',
    star:'<path d="M12 2.8l2.75 5.6 6.2.9-4.48 4.35 1.06 6.15L12 16.9l-5.53 2.9 1.05-6.15L3.05 9.3l6.2-.9z"/>',
    map:'<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6zm6-3v15m6-12v15"/>',
    search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>'
  };
  const icon=name=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[name]+'</svg>';
  const route=(page,s)=>esc(model.routeUrl(page,s));
  const price=o=>'¥'+format.format(o.price);
  let state=model.readRoute(location.search);
  let saved=new Set();
  try {const list=JSON.parse(localStorage.getItem(storageKey)||'[]');if(Array.isArray(list))saved=new Set(list.filter(id=>byId.has(id)));} catch {}
  let activeGallery=null;
  let restoreDialog=null;
  let sortReviews='recent';
  history.scrollRestoration='manual';

  function picture(id,alt,cls='',loading='lazy'){
    if(!known.has(id))return '';
    return '<img class="'+cls+'" src="'+assetId(id)+'" alt="'+esc(alt)+'" width="800" height="540" loading="'+loading+'" decoding="async">';
  }
  function rating(o){
    const r=model.rating(o);
    return '<span class="rating">'+(r.score?icon('star')+'<b aria-label="'+r.score+' 分，满分 5 分">'+r.score+'</b>':'')
      +'<span class="muted">'+r.label+'</span></span>';
  }
  function card(o,scope,index){
    const detail={...scope,id:o.id,from:scope.page==='saved'?'saved':'find'};
    return '<article class="kitchen-card">'
      +'<a class="card-hit" data-route data-focus-key="card-'+o.id+'" href="'+route('detail',detail)+'">'
      +picture(o.photos[0],o.title+' 场景参考','card-photo',index<3?'eager':'lazy')
      +'<div class="card-body"><h3>'+esc(o.title)+'</h3><p>'+esc(o.area)+' / '+esc(o.activity)+'</p>'
      +'<div class="card-meta">'+rating(o)+'<span class="price">'+price(o)+' / '+o.unit+'</span></div></div></a>'
      +'<button type="button" class="icon-button favorite" data-save="'+o.id+'" aria-label="收藏'+esc(o.title)+'" aria-pressed="'+saved.has(o.id)+'">'+icon('heart')+'</button></article>';
  }
  function cards(selection,scope){
    return '<div class="cards">'+selection.map((o,i)=>card(o,scope,i)).join('')+'</div>';
  }
  function home(){
    const scope={page:'find'};
    return '<section class="hero" aria-labelledby="page-title"><div class="hero-copy">'
      +'<h1 id="page-title">到乡间吃顿家常饭</h1><p>去一户人家，和主人备菜、做饭、坐一桌。</p>'
      +'<a class="button button-hero" href="'+route('find')+'" data-route>找一家厨房</a></div>'
      +picture('17','露天灶台上正在翻炒的家常菜（场景参考）','','eager')+'</section>'
      +'<section aria-labelledby="home-kitchens"><div class="section-heading"><h2 id="home-kitchens">先看看这几家</h2>'
      +'<a class="text-link" href="'+route('find')+'" data-route>查看全部厨房</a></div>'
      +cards(items.slice(0,3),scope)+'</section>';
  }
  function mapPanel(selection,scope){
    const map='<svg viewBox="0 0 620 440" preserveAspectRatio="none" aria-hidden="true">'
      +'<rect width="620" height="440" fill="#eaf1f5"/><path d="M0 0H235L169 145 91 202 0 337zM620 243l-133 84-48 113h181z" fill="#dbe8e9"/>'
      +'<path d="M44-12q102 82 161 143t98 61 79 72 151 94 115 90" fill="none" stroke="#b0cbdc" stroke-width="26"/>'
      +'<path d="M-10 284 100 257 208 182 335 211 458 173 636 80M12 49l191 93 140-44 160 33 110-1M54 440l102-92 156-16 101-76 151 4" stroke="white" stroke-width="5" fill="none"/>'
      +'<circle cx="365" cy="200" r="23" fill="#d9e5ec" stroke="#a0b9ca"/><text x="365" y="204" text-anchor="middle" fill="#526778" font-size="13">成都</text></svg>';
    return '<section class="map-area" aria-label="示意厨房地图">'+map
      +selection.map(o=>'<a class="pin" style="--x:'+o.xy[0]+'%;--y:'+o.xy[1]+'%" aria-label="'+esc(o.area+' '+o.title)+'" data-route data-focus-key="pin-'+o.id+'" href="'+route('detail',{...scope,id:o.id,from:scope.page})+'"><span>'+o.area+'</span>'+price(o)+'</a>').join('')
      +'<span class="map-note">示意地图 · 不用于导航</span></section>';
  }
  function find(scope){
    const isSaved=scope.page==='saved';
    const selection=model.select(items,scope,saved);
    const entry=scope.page;
    const areaOptions='<option value="">全部地区</option>'+areas.map(x=>'<option'+(x===scope.area?' selected':'')+'>'+x+'</option>').join('');
    const view=['cards','map'].map(v=>'<a data-route data-focus-key="view-'+v+'" href="'+route(entry,{...scope,view:v})+'" aria-current="'+(scope.view===v)+'">'+(v==='cards'?'列表':'地图')+'</a>').join('');
    return '<h1 id="page-title">'+(isSaved?'收藏的厨房':'找厨房')+'</h1>'
      +'<div class="search-controls"><form id="search-form" role="search"><label class="field-region">地区<select name="area" aria-label="地区">'+areaOptions+'</select></label>'
      +'<label class="field-query">关键词<input name="q" type="search" aria-label="关键词" maxlength="80" value="'+esc(scope.q)+'" placeholder="搜菜名或做客内容…"></label>'
      +'<button class="button button-primary">'+icon('search')+'搜索</button></form><nav class="view-choice" aria-label="显示方式">'+view+'</nav></div>'
      +'<div class="result-bar"><strong id="result-count">'+selection.length+' 家厨房</strong>'
      +(scope.area||scope.q?'<a class="text-link" data-route href="'+route(entry,{view:scope.view})+'">清空筛选</a>':'')+'</div>'
      +(!selection.length?'<div class="empty"><h2>'+(isSaved&&!saved.size?'还没有收藏的厨房':'没有找到匹配的厨房')+'</h2><p>'+(isSaved&&!saved.size?'看到想去的一家，点照片上的爱心。':'换个关键词，或者去掉地区限制。')+'</p><a class="text-link" data-route href="'+route(isSaved&&!saved.size?'find':entry,{view:scope.view})+'">'+(isSaved&&!saved.size?'去找厨房':'清空筛选')+'</a></div>'
       :scope.view==='map'?'<div class="map-layout">'+cards(selection,scope)+mapPanel(selection,scope)+'</div>':cards(selection,scope));
  }
  function today(){
    const t=new Date();
    return [t.getFullYear(),String(t.getMonth()+1).padStart(2,'0'),String(t.getDate()).padStart(2,'0')].join('-');
  }
  function booking(o){
    return '<aside class="booking" aria-label="预约"><p class="booking-price"><strong>'+price(o)+'</strong> <span class="muted">/ '+o.unit+' · 参考费</span></p>'
      +'<form id="booking-form" novalidate><div class="booking-fields"><label>做客日期<input type="date" min="'+today()+'" required name="date"></label>'
      +'<label>人数<select name="party">'+[1,2,3,4,5,6].map(x=>'<option'+(x===2?' selected':'')+' value="'+x+'">'+x+' 人</option>').join('')+'</select></label></div>'
      +'<button type="submit" class="button button-primary">模拟预约</button><p class="booking-result" id="booking-result" role="status" hidden></p></form>'
      +'<button class="button saved" data-save="'+o.id+'" aria-pressed="'+saved.has(o.id)+'">'+icon('heart')+'<span>'+(saved.has(o.id)?'已收藏':'收藏这家')+'</span></button></aside>';
  }
  function reviews(o){
    const data=[...(o.reviews||[])];
    if(sortReviews==='score') data.sort((a,b)=>b.score-a.score);
    return '<section class="detail-section" id="reviews" tabindex="-1"><div class="reviews-head"><div><h2>去过的人怎么说</h2>'+rating(o)+'</div>'
      +(data.length>1?'<label>评价排序<select id="review-sort"><option value="recent">最近发布</option><option value="score"'+(sortReviews==='score'?' selected':'')+'>评分从高到低</option></select></label>':'')+'</div>'
      +(data.length?data.map(x=>'<article class="review"><div class="review-title"><strong>'+esc(x.name)+' <span class="muted">· 示例评价</span></strong><span class="rating">'+icon('star')+x.score+'</span></div><p>'+esc(x.note)+'</p></article>').join('')
       :'<p class="muted">'+(o.count?'这家已有评价，当前未展示文字内容。':'目前还没有游客评价。')+'</p>')+'</section>';
  }
  function detail(o){
    const from=state.from==='saved'?'saved':'find';
    if(!o)return '<div class="empty"><h1 id="page-title">没有找到这家厨房</h1><p>这条链接可能已失效。</p><a class="text-link" data-route href="'+route('find')+'">返回厨房列表</a></div>';
    return '<div class="detail-head"><a class="text-link" data-route data-back href="'+route(from,state)+'">← 返回'+(from==='saved'?'收藏':'厨房列表')+'</a>'
      +'<h1 id="page-title">'+esc(o.title)+'</h1><div class="detail-meta"><span class="muted">成都 · '+esc(o.area)+'</span>'
      +'<a class="text-link" href="#reviews" data-jump="reviews">'+rating(o)+'</a></div></div>'
      +'<div class="detail-grid"><div class="gallery" aria-label="厨房照片">'+o.photos.map((id,i)=>'<button type="button" class="gallery-button'+(i===0?' gallery-main':'')+'" data-photo="'+i+'" aria-label="查看第 '+(i+1)+' 张照片">'
      +picture(id,o.title+' 场景参考，第 '+(i+1)+' 张','',i===0?'eager':'lazy')+(i===o.photos.length-1?'<span class="photo-more">看相册</span>':'')+'</button>').join('')+'</div>'
      +booking(o)+'<div class="detail-content">'
      +'<section class="detail-section"><h2>去做客能做什么</h2><p>'+esc(o.intro)+'</p><ol class="steps">'+o.steps.map((x,i)=>'<li><span aria-hidden="true">'+(i+1)+'</span>'+esc(x)+'</li>').join('')+'</ol></section>'
      +'<section class="detail-section" id="visit"><h2>到访须知</h2><div class="visit-notes"><p><strong>去哪里</strong>成都 · '+esc(o.area)+'乡村；详细地点在确认后告知。</p><p><strong>饮食需求</strong>有忌口或过敏，预约前先与主人确认。</p></div></section>'
      +reviews(o)+'</div></div>';
  }
  function render(){
    const current=state.page==='detail'?state.from:state.page;
    d.querySelectorAll('[data-nav]').forEach(a=>{
      if(a.dataset.nav===current)a.setAttribute('aria-current','page');
      else a.removeAttribute('aria-current');
    });
    const o=byId.get(state.id);
    main.innerHTML=state.page==='home'?home():state.page==='detail'?detail(o):find(state);
    d.title=(state.page==='home'?'':state.page==='detail'?(o?.title||'未找到厨房')+'｜':(state.page==='saved'?'收藏':'找厨房')+'｜')+'乡间一餐';
  }
  function savePosition(){
    history.replaceState({...history.state, scroll:window.scrollY, focus:d.activeElement?.dataset.focusKey||''},'');
  }
  function focusPage(){main.focus({preventScroll:true});}
  function navigate(href){
    const destination=new URL(href,location.href);
    if(destination.search===location.search&&destination.hash===location.hash)return;
    const previous=location.search;
    savePosition();
    history.pushState({scroll:0,focus:'',fromSearch:previous},'',destination);
    state=model.readRoute(location.search);sortReviews='recent';render();
    window.scrollTo(0,0);focusPage();
  }
  window.addEventListener('popstate',()=>{
    state=model.readRoute(location.search);sortReviews='recent';render();
    const remembered=history.state||{};
    requestAnimationFrame(()=>{
      const item=[...main.querySelectorAll('[data-focus-key]')].find(x=>x.dataset.focusKey===remembered.focus);
      (item||main).focus({preventScroll:true});
      window.scrollTo(0,remembered.scroll||0);
    });
  });
  function syncSave(id,button){
    if(!byId.has(id))return;
    if(saved.has(id))saved.delete(id);else saved.add(id);
    try{localStorage.setItem(storageKey,JSON.stringify([...saved]));}catch{}
    status.textContent=saved.has(id)?'已收藏':'已取消收藏';
    if(state.page==='saved'){
      render();
      main.querySelector('a.card-hit')?.focus({preventScroll:true});
      if(!main.querySelector('a.card-hit'))focusPage();
    }else {
      d.querySelectorAll('[data-save="'+id+'"]').forEach(b=>{
        b.setAttribute('aria-pressed',String(saved.has(id)));
        const text=b.querySelector('span');if(text)text.textContent=saved.has(id)?'已收藏':'收藏这家';
      });
      button.focus({preventScroll:true});
    }
  }
  function showPhoto(){
    const {o,i}=activeGallery;
    const img=d.querySelector('#gallery-image');
    img.src=assetId(o.photos[i]);img.alt=o.title+' 场景参考，第 '+(i+1)+' 张';
    d.querySelector('#gallery-count').textContent=(i+1)+' / '+o.photos.length;
    gallery.querySelectorAll('[data-gallery-step]').forEach(b=>{b.disabled=o.photos.length<2;});
  }
  function stepPhoto(delta){
    if(!activeGallery)return;
    const n=activeGallery.o.photos.length;
    activeGallery.i=(activeGallery.i+delta+n)%n;showPhoto();
  }
  gallery.addEventListener('keydown',e=>{
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault();stepPhoto(e.key==='ArrowLeft'?-1:1);
    }
  });
  [gallery,info].forEach(dialog=>dialog.addEventListener('close',()=>{
    restoreDialog?.focus({preventScroll:true});restoreDialog=null;
    if(dialog===gallery)activeGallery=null;
  }));
  function showInfo(title,html,button){
    d.querySelector('#info-title').textContent=title;
    d.querySelector('#info-content').innerHTML=html;
    restoreDialog=button;info.showModal();
  }
  function safeLink(url){
    return /^https:\/\//i.test(url)?esc(url):'#';
  }
  d.addEventListener('click',e=>{
    const t=e.target.closest('a,button');if(!t)return;
    if(t.matches('[data-route]')){
      if(e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
      e.preventDefault();
      if(t.hasAttribute('data-back')&&history.state?.fromSearch===new URL(t.href).search)
        return history.back();
      return navigate(t.href);
    }
    if(t.matches('[data-jump]')){
      e.preventDefault();const section=d.getElementById(t.dataset.jump);
      section?.focus({preventScroll:true});section?.scrollIntoView({block:'start'});
    }
    if(t.matches('[data-save]'))syncSave(t.dataset.save,t);
    if(t.matches('[data-photo]')){
      const o=byId.get(state.id);if(!o)return;
      activeGallery={o,i:Number(t.dataset.photo)};restoreDialog=t;
      showPhoto();gallery.showModal();
    }
    if(t.matches('[data-gallery-step]'))stepPhoto(Number(t.dataset.galleryStep));
    if(t.matches('[data-close-dialog]'))t.closest('dialog')?.close();
    if(t.matches('[data-credits]')){
      const credits=(window.XJ_CREDITS||[]).map(([title,source,license])=>'<li><a href="'+safeLink(source)+'" target="_blank" rel="noopener noreferrer">'+esc(title)+'</a> · <a href="'+safeLink(license)+'" target="_blank" rel="noopener noreferrer">许可</a></li>').join('');
      showInfo('照片来源','<p>这里使用场景参考照片；厨房、价格和评价是演示数据。</p><ul>'+credits+'</ul>',t);
    }
    if(t.id==='host-link'&&window.XJ_OFFLINE){
      e.preventDefault();showInfo('开放我的厨房','<p>单文件只包含游客端。启动本地项目后，可从这个入口进入保留的主人工作台。</p>',t);
    }
  });
  d.addEventListener('change',e=>{
    const t=e.target;
    if(t.id==='review-sort'){
      sortReviews=t.value;
      const o=byId.get(state.id);
      if(o)d.querySelector('#reviews').outerHTML=reviews(o);
      d.querySelector('#review-sort')?.focus({preventScroll:true});
    }
    if(t.name==='date'&&t.form?.id==='booking-form'){
      t.removeAttribute('aria-invalid');
      const msg=d.querySelector('#booking-result');
      if(msg)msg.hidden=true;
    }
  });
  d.addEventListener('submit',e=>{
    const f=e.target;
    if(f.id==='search-form'){
      e.preventDefault();
      const data=new FormData(f);const area=String(data.get('area')||'');
      navigate(model.routeUrl(state.page,{...state,area:areas.includes(area)?area:'',q:String(data.get('q')||'').trim().slice(0,80)}));
      status.textContent=(d.querySelector('#result-count')?.textContent||'')+'。';
    }
    if(f.id==='booking-form'){
      e.preventDefault();
      const field=f.elements.date;const result=d.querySelector('#booking-result');
      result.hidden=false;
      if(!field.value||field.value<today()){
        field.setAttribute('aria-invalid','true');
        field.setAttribute('aria-describedby','booking-result');
        result.textContent='请选择今天或之后的做客日期。';
        field.focus();return;
      }
      field.removeAttribute('aria-invalid');field.removeAttribute('aria-describedby');
      result.textContent='已预览 '+field.value+'、'+f.elements.party.value+' 人的预约；没有发送请求，也没有扣款。';
    }
  });
  render();
})();
