function renderPublishedKitchen(state, $) {
    const img = kitchenImage;
    function set(sel, text) {
        let el = document.querySelector(sel);
        if (el)
            el.textContent = text;
    }
    const card = $('k7'), pinEl = document.querySelector('#map label[for=view-map-detail7]');
    [card, pinEl].forEach(e => e.classList.toggle('host-unpublished', !state.published));
    if (!state.published) {
        document.dispatchEvent(new Event('host-published'));
        return;
    }
    const photos = [...state.photos, ...state.dishes.flatMap(d => d.photos)];
    const cover = photos[0];
    card.querySelector('.picture').replaceChildren(img(cover, 'host-published-image'));
    pinEl.querySelector('.mapthumb').replaceChildren(img(cover, 'host-map-img'));
    pinEl.style.left = state.x + '%';
    pinEl.style.top = state.y + '%';
    set('#k7 h3', state.title);
    set('#k7 .muted', state.area);
    set('#k7 .price', '¥' + state.budget);
    card.querySelector('.price').nextElementSibling.textContent = ' / 次';
    set('#k7 .tags', state.status + ' · ' + (state.dishes.map(d => d.name).join('、') || '家庭用餐'));
    set('#k7 .album-entry', '查看家庭厨房 ›');
    set('#map label[for=view-map-detail7] strong', state.title);
    set('#map label[for=view-map-detail7] em', '¥' + state.budget);
    for (const id of ['detail7', 'map-detail7']) {
        let panel = $(id), track = panel.querySelector('.swipe-track,.preview-track');
        track.replaceChildren(...photos.map((src, i) => {
            let f = document.createElement('figure');
            f.className = id === 'detail7' ? 'swipe-slide' : 'preview-slide';
            let c = document.createElement('figcaption');
            c.textContent = i < state.photos.length ? '家庭厨房照片' : '拿手菜照片';
            f.append(img(src, 'host-published-image'), c);
            return f;
        }));
        let galleryStatus = panel.querySelector('.gallery-status');
        if (galleryStatus)
            galleryStatus.textContent = '浏览厨房相册 · ' + photos.length + ' 张';
        let info = panel.querySelector('.host-live-info');
        if (!info) {
            info = document.createElement('div');
            info.className = 'host-live-info';
            let b = panel.querySelector('.booking');
            b.before(info);
        }
        info.replaceChildren();
        for (const text of [state.area, state.intro, '拿手菜：' + (state.dishes.map(d => d.name + (d.intro ? '（' + d.intro + '）' : '')).join('、') || '根据当天情况商量'), '参考费用：¥' + state.budget + ' / 次 · 最多 ' + state.capacity + ' 人', '接待状态：' + state.status, state.stove && '灶台：' + state.stove, state.ingredients && '食材：' + state.ingredients, state.notes].filter(Boolean)) {
            let p = document.createElement('p');
            p.textContent = text;
            info.append(p);
        }
        let booking = panel.querySelector('.booking');
        booking.hidden = state.status === '暂时休息';
        let select = booking.querySelector('select');
        select.replaceChildren(...Array.from({ length: Number(state.capacity) }, (_, i) => new Option((i + 1) + ' 人')));
        booking.querySelectorAll('select')[1].replaceChildren(...['家庭用餐', '共同做饭', '与主人协商'].map(v => new Option(v)));
        if (id === 'detail7') {
            set('#detail7 h2', state.title);
            panel.querySelectorAll('.sheet > p').forEach(p => p.remove());
            set('#detail7 .swipe-hint', '← 左右滑动浏览本地照片 →');
        }
        else {
            set('#map-detail7 .preview-body > h3', state.title);
            set('#map-detail7 .preview-sub', state.area);
            set('#map-detail7 .preview-body > p', state.intro);
            set('#map-detail7 .preview-tags', state.status);
            set('#map-detail7 .preview-price b', '¥' + state.budget);
            set('#map-detail7 .preview-price span', '/ 次');
            panel.querySelector('.preview-facts')?.remove();
        }
    }
    document.dispatchEvent(new Event('host-published'));
}
