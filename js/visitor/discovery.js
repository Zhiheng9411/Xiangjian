const q = document.getElementById('search');
function search() {
    const term = q.value.trim().toLowerCase();
    document.querySelectorAll('.card').forEach(c => {
        c.hidden = !!term && !c.textContent.toLowerCase().includes(term);
    });
}
q.addEventListener('input', search);
document.getElementById('searchGo').addEventListener('click', search);
q.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
        search();
        location.hash = 'cards';
    }
});
document.querySelector('.searchhint').hidden = true;
// Desktop gallery controls do not change touch browsing or existing radio-state navigation.
if (window.matchMedia('(min-width:1000px)').matches || window.matchMedia('(pointer:fine)').matches) {
    document.querySelectorAll('.preview-track,.swipe-track').forEach(track => {
        const nav = document.createElement('div');
        nav.className = 'desktop-gallery-nav';
        const status = document.createElement('span');
        status.className = 'gallery-status';
        status.textContent = '浏览厨房相册 · ' + track.children.length + ' 张';
        nav.append(status);
        const prev = document.createElement('button'), next = document.createElement('button');
        prev.type = next.type = 'button';
        prev.textContent = '‹';
        next.textContent = '›';
        prev.setAttribute('aria-label', '上一张图片');
        next.setAttribute('aria-label', '下一张图片');
        nav.append(prev, next);
        track.before(nav);
        function go(dir) {
            const slides = Array.from(track.children);
            if (!slides.length)
                return;
            const base = slides[0].offsetLeft;
            let nearest = 0;
            slides.forEach((slide, i) => {
                if (Math.abs(slide.offsetLeft - base - track.scrollLeft) < Math.abs(slides[nearest].offsetLeft - base - track.scrollLeft))
                    nearest = i;
            });
            const target = slides[Math.max(0, Math.min(slides.length - 1, nearest + dir))];
            track.scrollTo({ left: target.offsetLeft - base, behavior: 'smooth' });
        }
        prev.addEventListener('click', () => go(-1));
        next.addEventListener('click', () => go(1));
    });
}
// Desktop map result pagination; the mobile and regular home grids stay unchanged.
(() => {
    const media = matchMedia('(min-width:1000px)'), toggle = document.getElementById('maptoggle'), grid = document.getElementById('cards');
    const cards = [...grid.querySelectorAll(':scope > .card')], pager = document.createElement('nav');
    pager.className = 'desktop-map-pagination';
    pager.setAttribute('aria-label', '地图厨房分页');
    pager.hidden = true;
    grid.append(pager);
    const size = 3;
    let page = 1;
    function render(reset = false) {
        cards.forEach(c => c.classList.remove('page-hidden'));
        if (!media.matches || !toggle.checked) {
            pager.hidden = true;
            page = 1;
            return;
        }
        if (reset)
            page = 1;
        const eligible = cards.filter(c => !c.hidden && getComputedStyle(c).display !== 'none');
        const total = Math.max(1, Math.ceil(eligible.length / size));
        page = Math.min(page, total);
        eligible.forEach((c, i) => c.classList.toggle('page-hidden', Math.floor(i / size) + 1 !== page));
        pager.replaceChildren();
        pager.hidden = false;
        const summary = document.createElement('span');
        summary.className = 'page-summary';
        summary.textContent = `共 ${eligible.length} 个厨房 · ${page}/${total} 页`;
        pager.append(summary);
        function button(label, destination, disabled = false, current = false) {
            const b = document.createElement('button');
            b.type = 'button';
            b.textContent = label;
            b.disabled = disabled;
            if (current)
                b.setAttribute('aria-current', 'page');
            b.addEventListener('click', () => {
                page = destination;
                render();
            });
            pager.append(b);
        }
        button('上一页', page - 1, page === 1);
        for (let i = 1; i <= total; i++)
            button(String(i), i, false, i === page);
        button('下一页', page + 1, page === total);
    }
    document.addEventListener('change', e => {
        if (e.target === toggle || e.target.name === 'category' || e.target.id === 'favorites' || e.target.classList.contains('favorite-state'))
            render(true);
    });
    document.getElementById('search').addEventListener('input', () => render(true));
    document.getElementById('searchGo').addEventListener('click', () => render(true));
    media.addEventListener('change', () => render(true));
    document.addEventListener('host-published', () => render(true));
    render();
})();
