// Desktop window: position beside the selected map pin, drag from non-interactive blank areas.
(() => {
    const desktop = matchMedia('(min-width:1000px)');
    const panels = [...document.querySelectorAll('.panel.map-preview:not(.map-confirm)')];
    const clamp = (v, min, max) => Math.max(min, Math.min(v, Math.max(min, max)));
    const edge = 20, gap = 18;
    let active = null;
    function reset(p) {
        p.classList.remove('is-positioned', 'is-dragging');
        for (const key of ['--drag-x', '--drag-y', '--drag-h'])
            p.style.removeProperty(key);
    }
    function place(p, x, y, h) {
        const w = p.getBoundingClientRect().width;
        h = Math.min(h, innerHeight - edge * 2);
        p.style.setProperty('--drag-x', clamp(x, edge, innerWidth - w - edge) + 'px');
        p.style.setProperty('--drag-y', clamp(y, edge, innerHeight - h - edge) + 'px');
        p.style.setProperty('--drag-h', h + 'px');
        p.classList.add('is-positioned');
    }
    function anchor(p) {
        if (!desktop.matches || getComputedStyle(p).display === 'none')
            return;
        const pin = document.querySelector('#map label[for="view-' + p.id + '"]');
        if (!pin)
            return;
        const r = pin.getBoundingClientRect(), b = p.getBoundingClientRect();
        const map = pin.closest('#map').getBoundingClientRect();
        // Select outward from the map centre, not by available browser space.
        const relative = (r.left + r.width / 2 - map.left) / map.width;
        const useRight = relative >= 0.5;
        // Keep the chosen side even when viewport margins are narrow. Clamping
        // permits unavoidable overlap without flipping across the map.
        place(p, useRight ? r.right + gap : r.left - gap - b.width, r.top, b.height);
    }
    function blank(e, p) {
        const t = e.target;
        if (!(t instanceof Element))
            return false;
        if (t.closest('button,a,label[for],input,select,textarea,option,.preview-track,.swipe-track,.desktop-gallery-nav,.booking,.preview-badge,svg,figcaption'))
            return false;
        const r = p.querySelector('.sheet').getBoundingClientRect();
        if (e.clientX >= r.right - 16)
            return false; // preserve scrollbar
        // Text can still be selected; only empty surfaces initiate a drag.
        if ([...t.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()))
            return false;
        return true;
    }
    panels.forEach(p => {
        p.querySelector('.desktop-window-close').addEventListener('click', () => {
            document.getElementById('view-overlay-idle').click();
        });
        p.addEventListener('pointerdown', e => {
            if (!desktop.matches || e.pointerType === 'touch' || e.button !== 0 || !blank(e, p))
                return;
            const r = p.getBoundingClientRect();
            active = { p, id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top, h: r.height };
            place(p, r.left, r.top, r.height);
            p.classList.add('is-dragging');
            p.setPointerCapture(e.pointerId);
            e.preventDefault();
        });
        p.addEventListener('pointermove', e => {
            if (active?.p === p && active.id === e.pointerId)
                place(p, e.clientX - active.dx, e.clientY - active.dy, active.h);
        });
        function finish(e) {
            if (active?.p === p && active.id === e.pointerId) {
                p.classList.remove('is-dragging');
                active = null;
            }
        }
        p.addEventListener('pointerup', finish);
        p.addEventListener('pointercancel', finish);
        p.addEventListener('lostpointercapture', finish);
    });
    function refresh() {
        active = null;
        panels.forEach(reset);
        if (desktop.matches) {
            const selected = panels.find(p => document.getElementById('view-' + p.id)?.checked);
            if (selected) {
                selected.querySelector('.sheet').scrollTop = 0;
                anchor(selected);
            }
        }
    }
    document.addEventListener('change', e => {
        if (e.target.name === 'overlay-view')
            refresh();
    });
    desktop.addEventListener('change', refresh);
    window.addEventListener('resize', () => {
        if (!desktop.matches)
            return;
        panels.filter(p => p.classList.contains('is-positioned') && getComputedStyle(p).display !== 'none').forEach(p => {
            const r = p.getBoundingClientRect();
            place(p, r.left, r.top, r.height);
        });
    });
    refresh();
})();
