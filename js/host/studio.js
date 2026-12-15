function createKitchenStudio({ $, getState, commit, desktopOverview, summary, pc }) {
    const img = kitchenImage;
    let studioDraft = null, studioSection = '', studioDevice = 'pc', studioView = 'card', studioBusy = false;
    const studio = $('host-studio'), canvas = $('studio-canvas'), frame = $('studio-frame');
    const clone = v => JSON.parse(JSON.stringify(v));
    const node = (tag, cls, text) => {
        const e = document.createElement(tag);
        if (cls)
            e.className = cls;
        if (text !== undefined)
            e.textContent = text;
        return e;
    };
    let studioZoom = false, studioExpanded = false;
    function studioPreview() {
        studio.classList.toggle("studio-wide-grid", studioDevice === 'pc' && studioView === 'grid');
        const html = kitchenPreviewHTML({ $, d: studioDraft || getState(), studioDevice, studioView, studioExpanded });
        frame.srcdoc = html;
        requestAnimationFrame(studioFit);
        $('studio-preview-note').textContent = studioDraft ? '只读 · 正在预览未保存的修改' : '只读 · 当前已保存资料（模拟）';
        studioFit();
    }
    function studioFit() {
        const wrap = $('studio-frame-wrap'), isPC = studioDevice === 'pc', focused = studioView !== 'grid' && isPC && !studioExpanded;
        wrap.classList.toggle('phone-preview', !isPC);
        wrap.classList.toggle('pc-focus', isPC);
        if (!isPC) {
            const parent = wrap.parentElement, style = getComputedStyle(parent), available = parent.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
            if (available < 60)
                return;
            const w = 390, h = 780, scale = Math.min(1, (available - 22) / w, Math.max(320, window.innerHeight - 205) / (h + 62));
            wrap.style.width = (w * scale + 20) + 'px';
            wrap.style.height = (h * scale + 62) + 'px';
            wrap.style.overflow = 'hidden';
            frame.style.width = w + 'px';
            frame.style.height = h + 'px';
            frame.style.transform = `scale(${scale})`;
            frame.style.marginBottom = '0';
            frame.style.marginRight = '0';
        }
        else {
            wrap.style.width = '100%';
            const w = focused ? (studioView === 'card' ? 380 : 636) : 1200, scale = studioZoom ? 1 : Math.min(1, wrap.clientWidth / w);
            if (!scale)
                return;
            const h = studioView === 'grid' ? 950 : studioView === 'detail' ? 1400 : (focused ? 390 : 650);
            frame.style.width = w + 'px';
            frame.style.height = h + 'px';
            frame.style.transform = `scale(${scale})`;
            frame.style.marginBottom = (h * (scale - 1)) + 'px';
            frame.style.marginRight = (w * (scale - 1)) + 'px';
            wrap.style.height = h * scale + 'px';
            wrap.style.overflow = 'auto';
        }
        frame.style.pointerEvents = 'auto';
        $('studio-pc-tools').hidden = !isPC;
        $('studio-zoom').textContent = studioZoom ? '适应窗口' : '100% 原尺寸';
        $('studio-expand').textContent = studioExpanded ? '关闭放大预览 ×' : '放大预览 ↗';
    }
    function studioSetExpanded(on) {
        studioExpanded = on;
        studioZoom = false;
        document.querySelector('.studio-preview').classList.toggle('studio-expanded', on);
        studioPreview();
    }
    $('studio-zoom').onclick = () => {
        studioZoom = !studioZoom;
        studioFit();
    };
    $('studio-expand').onclick = () => studioSetExpanded(!studioExpanded);
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && studioExpanded)
            studioSetExpanded(false);
    });
    if (window.ResizeObserver)
        new ResizeObserver(() => requestAnimationFrame(studioFit)).observe(document.querySelector('.studio-preview'));
    frame.addEventListener('load', studioFit);
    window.addEventListener('resize', studioFit);
    function studioOpen() {
        if (!pc.matches)
            return;
        desktopOverview();
        summary.hidden = true;
        studio.hidden = false;
        $('host-pc-overview').classList.remove('pc-selected');
        $('host-studio-nav').classList.add('pc-selected');
        studioDraft = null;
        studioSection = '';
        studioRender();
        studioPreview();
    }
    $('host-studio-nav').onclick = studioOpen;
    document.querySelectorAll('[data-device]').forEach(b => b.onclick = () => {
        studioDevice = b.dataset.device;
        studioZoom = false;
        if (studioExpanded && studioDevice !== 'pc') {
            studioExpanded = false;
            document.querySelector('.studio-preview').classList.remove('studio-expanded');
        }
        document.querySelectorAll('[data-device]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
        studioPreview();
    });
    document.querySelectorAll('[data-preview]').forEach(b => b.onclick = () => {
        studioView = b.dataset.preview;
        document.querySelectorAll('[data-preview]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
        studioPreview();
    });
    function studioField(key, label, type = 'text') {
        let l = node('label', 'host-field', label), i = node(type === 'textarea' ? 'textarea' : 'input');
        if (type !== 'textarea')
            i.type = type;
        i.value = studioDraft[key] ?? '';
        if (type === 'number') {
            i.min = key === 'capacity' ? 1 : 0;
            i.max = key === 'capacity' ? 30 : 100000;
            i.step = 1;
        }
        i.oninput = () => {
            studioDraft[key] = i.value;
            studioPreview();
        };
        l.append(i);
        return l;
    }
    function studioPhotos(arr, max, root) {
        const list = node('div', 'studio-photo-row'), input = node('input');
        input.type = 'file';
        input.accept = 'image/*';
        input.multiple = true;
        function draw() {
            list.replaceChildren();
            arr.forEach((src, i) => {
                const cell = node('div'), im = img(src, ''), b = node('button', 'host-remove', '移除');
                b.type = 'button';
                b.onclick = () => {
                    arr.splice(i, 1);
                    draw();
                    studioPreview();
                };
                cell.append(im, b);
                list.append(cell);
            });
        }
        input.onchange = async () => {
            studioBusy = true;
            input.disabled = true;
            const current = studioDraft;
            try {
                for (const f of [...input.files].slice(0, Math.max(0, max - arr.length))) {
                    try {
                        arr.push(await readPhoto(f));
                    }
                    catch (e) { }
                }
                if (studioDraft === current) {
                    draw();
                    studioPreview();
                }
            }
            finally {
                input.value = '';
                input.disabled = false;
                studioBusy = false;
            }
        };
        root.append(input, list);
        draw();
    }
    function studioFocus(on) {
        const root = document.getElementById('hostmanage');
        if (!root)
            return;
        root.classList.toggle('studio-editing', on);
        root.querySelectorAll('.studio-dimmed').forEach(el => {
            el.classList.remove('studio-dimmed');
            el.inert = false;
        });
        if (!on)
            return;
        const active = root.querySelector('.studio-block.studio-active');
        if (!active)
            return;
        // Lock every sibling branch, including preview, navigation and headings.
        for (let branch = active; branch !== root && branch.parentElement; branch = branch.parentElement) {
            for (const sibling of branch.parentElement.children) {
                if (sibling === branch || sibling.inert)
                    continue;
                sibling.classList.add('studio-dimmed');
                sibling.inert = true;
            }
        }
    }
    function studioRender() {
        canvas.replaceChildren();
        const d = studioDraft || getState();
        const configs = [['photos', '厨房相册', '必填'], ['basic', '厨房名称与介绍', '必填'], ['location', '地理位置', '必填'], ['visit', '做客费用与人数', '必填'], ['dishes', '我的拿手菜', '选填'], ['more', '更多生活细节', '选填']];
        for (const [k, title, req] of configs) {
            const block = node('article', 'studio-block'), head = node('div', 'studio-block-head'), label = node('div');
            label.append(node('h3', '', title), node('small', '', req));
            head.append(label);
            const b = node('button', 'studio-edit', studioSection === k ? '编辑中' : '编辑');
            b.type = 'button';
            b.disabled = !!studioDraft;
            b.onclick = () => {
                studioDraft = clone(getState());
                studioSection = k;
                studioRender();
                studioPreview();
            };
            head.append(b);
            block.append(head);
            if (studioSection !== k) {
                if (k === 'photos') {
                    const row = node('div', 'studio-cover');
                    if (d.photos.length)
                        d.photos.slice(0, 3).forEach(src => row.append(img(src, '')));
                    else
                        row.append(node('div', 'studio-placeholder', '添加日常厨房照片'));
                    block.append(row, node('p', 'host-note', '已上传 ' + d.photos.length + ' 张'));
                }
                if (k === 'basic')
                    block.append(node('h2', '', d.title || '我的家庭厨房'), node('p', '', d.intro || '尚未填写家庭介绍'));
                if (k === 'location')
                    block.append(node('p', '', d.area || '尚未设置位置'), studioMap(d, false), node('p', 'host-note', '仅展示自己的厨房 · 示意视图居中偏右，不改变已保存的位置'));
                if (k === 'visit')
                    block.append(node('h2', '', d.budget === '' ? '尚未设置费用' : '¥' + d.budget + ' / 次'), node('p', '', d.capacity === '' ? '尚未设置人数' : '最多接待 ' + d.capacity + ' 人'));
                if (k === 'dishes') {
                    if (!d.dishes.length)
                        block.append(node('p', 'host-note', '尚未介绍拿手菜 · 不单独定价'));
                    d.dishes.forEach(x => {
                        const r = node('div', 'studio-dish');
                        r.append(node('strong', '', x.name), node('p', '', x.intro));
                        const row = node('div', 'studio-photo-row');
                        (x.photos || []).forEach(src => row.append(img(src, '')));
                        r.append(row);
                        block.append(r);
                    });
                }
                if (k === 'more')
                    block.append(node('p', '', [d.stove && '灶台：' + d.stove, d.ingredients && '食材：' + d.ingredients, d.notes].filter(Boolean).join('\n') || '尚未填写'));
            }
            else {
                block.classList.add('studio-active');
                const area = node('div', 'studio-edit-area');
                const notice = node('div', 'studio-edit-notice', '正在编辑 · 请保存修改或取消后再编辑其他资料');
                notice.setAttribute('role', 'status');
                area.append(notice);
                if (k === 'basic')
                    area.append(studioField('title', '厨房名称'), studioField('intro', '家庭介绍', 'textarea'));
                if (k === 'location')
                    area.append(studioField('area', '所在村镇'), studioMap(d, true), node('p', 'host-note', '点击示意地图调整位置；保存后，展示视图会重新居中偏右。'));
                if (k === 'visit')
                    area.append(studioField('budget', '单次参考费用（元）', 'number'), studioField('capacity', '最多接待人数', 'number'));
                if (k === 'photos')
                    studioPhotos(d.photos, 6, area);
                if (k === 'more')
                    area.append(studioField('stove', '日常灶台'), studioField('ingredients', '食材来源'), studioField('notes', '其他说明', 'textarea'));
                if (k === 'dishes') {
                    const rows = node('div');
                    function draw() {
                        rows.replaceChildren();
                        d.dishes.forEach((x, i) => {
                            const r = node('div', 'studio-dish'), n = node('input'), t = node('textarea'), del = node('button', 'host-remove', '移除拿手菜');
                            n.placeholder = '拿手菜名称';
                            n.value = x.name;
                            n.oninput = () => {
                                x.name = n.value;
                                studioPreview();
                            };
                            t.placeholder = '日常做法（选填）';
                            t.value = x.intro;
                            t.oninput = () => {
                                x.intro = t.value;
                                studioPreview();
                            };
                            del.type = 'button';
                            del.onclick = () => {
                                d.dishes.splice(i, 1);
                                draw();
                                studioPreview();
                            };
                            r.append(n, t);
                            studioPhotos(x.photos, 3, r);
                            r.append(del);
                            rows.append(r);
                        });
                    }
                    const add = node('button', 'host-add', '＋ 添加拿手菜');
                    add.type = 'button';
                    add.onclick = () => {
                        d.dishes.push({ name: '', intro: '', photos: [] });
                        draw();
                        studioPreview();
                    };
                    area.append(rows, add);
                    draw();
                }
                const actions = node('div', 'studio-actions'), saveBtn = node('button', 'primary', '保存修改'), cancel = node('button', 'studio-cancel', '取消'), msg = node('span', 'studio-status');
                saveBtn.type = cancel.type = 'button';
                cancel.onclick = () => {
                    if (studioBusy)
                        return;
                    studioDraft = null;
                    studioSection = '';
                    studioRender();
                    studioPreview();
                };
                saveBtn.onclick = () => {
                    if (studioBusy) {
                        msg.textContent = '照片正在读取';
                        return;
                    }
                    if (k === 'location' && !d.area.trim()) {
                        msg.textContent = '请填写位置';
                        return;
                    }
                    if (k === 'visit' && ((d.budget !== '' && (!Number.isFinite(+d.budget) || +d.budget < 0 || +d.budget > 100000)) || (d.capacity !== '' && (!Number.isInteger(+d.capacity) || +d.capacity < 1 || +d.capacity > 30)))) {
                        msg.textContent = '请输入有效费用和人数';
                        return;
                    }
                    const confirmation = node('dialog', 'studio-confirm', '确认将这次修改保存到厨房资料？');
                    confirmation.setAttribute('aria-label', '确认将这次修改保存到厨房资料？');
                    const yes = node('button', 'primary', '确认保存'), no = node('button', 'studio-cancel', '返回修改');
                    yes.type = no.type = 'button';
                    yes.onclick = () => {
                        if (studioBusy)
                            return;
                        confirmation.close();
                        confirmation.remove();
                        d.dishes = d.dishes.filter(x => x.name.trim());
                        for (const key of ['title', 'intro', 'area'])
                            d[key] = d[key].trim();
                        studioDraft = null;
                        studioSection = "";
                        commit(d, { fromStudio: true });
                        studioRender();
                        studioPreview();
                    };
                    const back = () => {
                        confirmation.close();
                        confirmation.remove();
                        saveBtn.disabled = false;
                        saveBtn.focus({ preventScroll: true });
                    };
                    no.onclick = back;
                    confirmation.addEventListener('cancel', e => {
                        e.preventDefault();
                        back();
                    });
                    confirmation.append(node('div', 'studio-actions'));
                    confirmation.lastChild.append(yes, no);
                    document.body.append(confirmation);
                    saveBtn.disabled = true;
                    confirmation.showModal();
                    no.focus({ preventScroll: true });
                };
                actions.append(saveBtn, cancel, msg);
                area.append(actions);
                block.append(area);
            }
            canvas.append(block);
        }
        studioFocus(!!studioDraft);
    }
    function studioMap(d, editable) {
        const box = node('div', 'studio-map');
        box.innerHTML = '<svg viewBox="0 0 600 140" preserveAspectRatio="none" aria-hidden="true"><rect width="600" height="140" fill="#e5eadb"/><path d="M0 30Q180 120 600 40M180 0L230 140M430 0L400 140" fill="none" stroke="#fff" stroke-width="12"/><path d="M330 0Q280 70 350 140" fill="none" stroke="#a8c9cc" stroke-width="25"/></svg>';
        const pin = node('button', 'studio-map-pin');
        pin.type = 'button';
        pin.setAttribute('aria-label', '预览地图上的厨房');
        const cover = d.photos[0] || d.dishes.flatMap(x => x.photos || [])[0];
        pin.append(cover ? img(cover, '') : node('span', 'studio-map-empty', '暂无照片'), node('span', 'studio-map-price', d.budget === '' ? '待定' : '¥' + d.budget));
        function pos() {
            pin.style.left = (editable ? d.x : 64) + '%';
            pin.style.top = (editable ? d.y : 52) + '%';
        }
        pos();
        box.append(pin);
        const popup = node('div', 'studio-map-pop');
        popup.hidden = true;
        const close = node('button', 'studio-map-close', '×');
        close.type = 'button';
        close.setAttribute('aria-label', '关闭厨房预览');
        const gallery = node('div', 'studio-map-gallery');
        const photos = [...d.photos, ...d.dishes.flatMap(x => x.photos || [])];
        (photos.length ? photos : [null]).forEach(src => gallery.append(src ? img(src, '') : node('div', 'studio-map-empty', '尚未上传厨房照片')));
        const text = node('div', 'studio-map-copy');
        text.append(node('strong', '', d.title || '我的家庭厨房'), node('p', '', d.area || '位置待设置'), node('p', '', d.budget === '' ? '费用待设置' : '¥' + d.budget + ' / 次'));
        const more = node('button', 'studio-map-detail', '查看游客端详情 →');
        more.type = 'button';
        more.onclick = () => {
            document.querySelector('[data-preview="detail"]').click();
        };
        popup.append(close, gallery, text, more);
        box.append(popup);
        function placePopup() {
            if (popup.hidden)
                return;
            const r = box.getBoundingClientRect(), m = pin.getBoundingClientRect();
            popup.style.width = Math.min(245, Math.max(120, m.left - r.left - 10)) + 'px';
            popup.style.left = (m.left - r.left - popup.offsetWidth - 10) + 'px';
            popup.style.top = Math.max(0, Math.min(m.top - r.top, box.clientHeight - popup.offsetHeight)) + 'px';
        }
        pin.onclick = e => {
            e.stopPropagation();
            popup.hidden = !popup.hidden;
            placePopup();
        };
        close.onclick = e => {
            e.stopPropagation();
            popup.hidden = true;
        };
        popup.onclick = e => e.stopPropagation();
        if (editable)
            box.onclick = e => {
                const r = box.getBoundingClientRect();
                d.x = Math.max(5, Math.min(95, (e.clientX - r.left) / r.width * 100));
                d.y = Math.max(5, Math.min(95, (e.clientY - r.top) / r.height * 100));
                pos();
                placePopup();
                studioPreview();
            };
        else
            box.style.cursor = 'default';
        return box;
    }
    return { clearFocus: () => studioFocus(false) };
}
