function kitchenPreviewHTML({ $, d, studioDevice, studioView, studioExpanded }) {
    const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const photos = [...d.photos, ...d.dishes.flatMap(x => x.photos || [])], picture = src => src ? `<img src="${esc(src)}" alt="厨房照片">` : '<div class="blank">尚未上传厨房照片</div>';
    const title = esc(d.title || '我的家庭厨房'), area = esc(d.area || '尚未设置位置'), budget = d.budget === '' ? '费用待设置' : '¥' + esc(d.budget) + ' / 次', names = d.dishes.map(x => x.name).filter(Boolean).map(esc).join('、') || '根据当天情况商量';
    const photo = picture(photos[0]);
    const card = `<article class="card"><div class="picture">${photo}</div><h3>${title}</h3><div class="muted">${area}</div><div class="tags">${esc(d.status)} · ${names}</div><strong>${budget}</strong><p class="muted">查看家庭厨房 ›</p></article>`;
    const details = `<article class="detail"><small>家庭厨房</small><h2>${title}</h2><div class="gallery">${(photos.length ? photos : [null]).map(p => `<figure>${picture(p)}</figure>`).join('')}</div><p class="muted">${area}</p><h3>${budget}</h3><p>${esc(d.intro || '家庭介绍待完善')}</p><h3>我的拿手菜</h3><p>${names}</p><h3>了解这家厨房</h3><p>${[d.stove && '灶台：' + d.stove, d.ingredients && '食材：' + d.ingredients, d.notes].filter(Boolean).map(esc).join('<br>') || '更多生活细节待完善'}</p><p>最多接待 ${esc(d.capacity || '待设置')} 人 · ${esc(d.status)}</p><div class="booking"><h3>预约做客</h3>${d.status === '暂时休息' ? '<p>暂时休息，当前不可预约</p>' : '<p>日期</p><div class="input">选择日期</div><p>人数</p><div class="input">选择人数</div><div class="button">提交预约</div>'}</div></article>`;
    const neighbors = [1, 2, 3, 4, 5].map(i => {
        const c = $('k' + i), svg = c.querySelector('.picture svg');
        return `<article class="card sample"><div class="picture">${svg ? svg.outerHTML : ''}</div><h3>${esc(c.querySelector('h3').textContent)}</h3><div class="muted">${esc(c.querySelector('.muted').textContent)}</div><div class="tags">示例厨房 · 对比占位</div><strong>${esc(c.querySelector('.price').textContent)} / 次</strong><p class="muted">查看家庭厨房 ›</p></article>`;
    });
    const grid = `<h2>发现乡间厨房</h2><p class="grid-note">网格模拟 · 绿色边框为你的厨房，其他为本地示例</p><div class="compare-grid">${neighbors[0]}<div class="own-slot">${card}</div>${neighbors.slice(1).join('')}</div>`;
    const focused = studioView !== 'grid' && studioDevice === 'pc' && !studioExpanded;
    const html = `<!doctype html><html lang="zh-CN" class="${studioDevice !== 'pc' && studioView === 'detail' ? 'phone-detail' : ''}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>
*{box-sizing:border-box}
body{margin:0;background:#faf9f5;color:#242b23;font:15px/1.55 system-ui,sans-serif}
header{background:white;border-bottom:1px solid #e6e6df;padding:18px 24px;color:#355b3b;font-size:24px;font-weight:800}
main{padding:24px;max-width:1180px;margin:auto}
h2,h3,p{margin:8px 0}
h3{font-size:19px}
.muted,small{color:#687463;font-size:13px}
.card{width:calc((100% - 40px)/3);min-width:0}
.picture{height:205px;border-radius:18px;overflow:hidden}
.picture img,.gallery img{width:100%;height:100%;object-fit:cover;display:block}
.blank{height:100%;min-height:150px;background:#e8ebdf;display:grid;place-items:center;color:#687463}
.tags{font-size:13px;color:#52604f;margin:7px 0}
.detail{max-width:620px;margin:auto;background:white;border-radius:18px;padding:20px}
.gallery{display:flex;gap:10px;overflow:hidden}
.gallery figure{flex:0 0 85%;height:240px;margin:0;border-radius:14px;overflow:hidden}
.booking{border-top:1px solid #dedfd6;margin-top:18px;padding-top:12px}
.input{border:1px solid #dedfd6;border-radius:8px;padding:10px;color:#687463}
.button{background:#355b3b;color:white;text-align:center;padding:12px;border-radius:10px;margin-top:12px}
@media(max-width:600px){body:not(.focus-pc) header{padding:10px 14px;font-size:21px}
body:not(.focus-pc) main{padding:12px}
body:not(.focus-pc) .card{width:calc((100% - 12px)/2)}
body:not(.focus-pc) .compare-grid .card{width:100%}
body:not(.focus-pc) .picture{height:auto;aspect-ratio:1}
body:not(.focus-pc) .detail{padding:12px}
body:not(.focus-pc) .gallery{overflow-x:auto;scroll-snap-type:x mandatory}
.gallery figure{height:180px;scroll-snap-align:start}
}
.compare-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:25px 20px;align-items:start}
.compare-grid .card{width:100%;min-width:0}
.compare-grid h3{font-size:18px;line-height:1.35;margin:10px 0 2px;overflow-wrap:anywhere}
.compare-grid .picture svg{display:block;width:100%;height:100%}
.compare-grid .picture{position:relative}
.compare-grid .picture img,.compare-grid .picture svg,.compare-grid .picture .blank{position:absolute;inset:0;width:100%;height:100%}
.compare-grid .own-slot{outline-offset:2px!important}
.compare-grid .own-slot{min-width:0;outline:2px solid #355b3b;outline-offset:4px;border-radius:18px}
.grid-note{font-size:12px;color:#687463}
.compare-grid .tags,.compare-grid .muted{overflow-wrap:anywhere}
.compare-grid .blank{min-height:0}
@media(max-width:600px){.compare-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:17px 12px}
.compare-grid h3{font-size:15px;margin:7px 0 3px}
.compare-grid .picture{aspect-ratio:1;height:auto}
.compare-grid .muted,.compare-grid .tags{font-size:12px}
}
.focus-pc header{display:none}
.focus-pc main{padding:8px}
.focus-pc main>h2{display:none}
.focus-pc .card{width:100%}
.focus-pc .detail{width:100%;max-width:none;margin:0}
.focus-pc .gallery{overflow-x:auto;scroll-snap-type:x mandatory}
.focus-pc .gallery figure{scroll-snap-align:start}
/* Keep the virtual phone viewport scrollable independently of the editor. */
html.phone-detail{height:100%;overflow-y:scroll;overflow-x:hidden;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#9ba999 #f0f2eb}
html.phone-detail body{min-height:100%;overflow:visible}
html.phone-detail main{padding-bottom:24px}
html.phone-detail::-webkit-scrollbar{width:9px}
html.phone-detail::-webkit-scrollbar-track{background:#f0f2eb}
html.phone-detail::-webkit-scrollbar-thumb{background:#9ba999;border:2px solid #f0f2eb;border-radius:9px}
html.phone-detail .gallery{overscroll-behavior-x:contain;touch-action:pan-x pan-y}
html.phone-detail .detail{overflow-wrap:anywhere}
/* Keep user-entered text inside the preview canvas on all devices. */main,.detail,.card{min-width:0}
.detail p,.card p{max-width:100%}
.detail,.card{overflow-wrap:anywhere;word-break:normal;white-space:normal}
.detail p,.detail h2,.detail h3,.card h3,.card .tags,.card .muted{max-width:100%;overflow-wrap:anywhere;white-space:pre-wrap}
.detail .gallery{min-width:0;max-width:100%}
</style><body class="${focused ? 'focus-pc' : ''}"><header>乡间一餐</header><main>${studioView === 'grid' ? grid : studioView === 'card' ? '<h2>发现乡间厨房</h2>' + card : details}</main></body></html>`;
    return html;
}
