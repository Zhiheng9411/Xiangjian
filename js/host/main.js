(() => {
    const $ = id => document.getElementById(id), key = 'xiangjian-host-v28';
    let state = { area: '', phone: '', user: '', x: 50, y: 50, title: '', intro: '', photos: [], dishes: [], capacity: '', budget: '', stove: '', ingredients: '', notes: '', published: false, status: '暂时休息' };
    try {
        Object.assign(state, JSON.parse(localStorage.getItem(key) || '{}'));
    }
    catch (e) { }
    function save() {
        try {
            localStorage.setItem(key, JSON.stringify(state));
            return true;
        }
        catch (e) {
            return false;
        }
    }
    const pc = matchMedia('(min-width:1000px)');
    const editor = $('hostedit').querySelector('.host-sheet'), editorHome = editor.parentElement, editorSlot = $('host-pc-editor'), summary = $('host-pc-summary');
    function desktopOverview() {
        workspace.clearFocus();
        $('host-studio').hidden = true;
        $('host-studio-nav').classList.remove('pc-selected');
        $('host-pc-overview').classList.add('pc-selected');
        editorSlot.hidden = true;
        summary.hidden = false;
        document.querySelectorAll('#host-tasks .host-task').forEach(b => b.classList.remove('pc-selected'));
    }
    function desktopEdit() {
        workspace.clearFocus();
        $('host-studio').hidden = true;
        $('host-studio-nav').classList.remove('pc-selected');
        $('host-pc-overview').classList.remove('pc-selected');
        summary.hidden = true;
        editorSlot.hidden = false;
        document.querySelectorAll('#host-tasks .host-task').forEach(b => b.classList.toggle('pc-selected', b.dataset.task === formEditor.current));
    }
    function adaptHost() {
        if (pc.matches) {
            $('host-pc-task-slot').append($('host-tasks'));
            editorSlot.append(editor);
            if (location.hash === '#hostedit') {
                location.hash = 'hostmanage';
                desktopEdit();
            }
        }
        else {
            $('host-mobile-task-slot').append($('host-tasks'));
            editorHome.append(editor);
            desktopOverview();
        }
    }
    function go(id) {
        if (pc.matches && id === 'hostedit') {
            desktopEdit();
            return;
        }
        if (id === 'hostmanage')
            desktopOverview();
        location.hash = id;
        $(id).scrollTop = 0;
    }
    $('host-pc-overview').onclick = desktopOverview;
    editor.querySelector('.closeLink').addEventListener('click', e => {
        if (pc.matches) {
            e.preventDefault();
            desktopOverview();
        }
    });
    if (pc.addEventListener)
        pc.addEventListener('change', adaptHost);
    else
        pc.addListener(adaptHost);
    window.addEventListener('hashchange', () => {
        if (location.hash !== '#hostmanage')
            desktopOverview();
    });
    function pin() {
        $('host-pin').style.left = state.x + '%';
        $('host-pin').style.top = state.y + '%';
    }
    function move(x, y) {
        state.x = Math.max(5, Math.min(95, x));
        state.y = Math.max(12, Math.min(95, y));
        pin();
    }
    $('host-locate').onclick = () => {
        $('host-area').value = '成都 · 崇州乡村（模拟位置）';
        move(67, 55);
    };
    $('host-map').onclick = e => {
        const r = $('host-map').getBoundingClientRect();
        move((e.clientX - r.left) / r.width * 100, (e.clientY - r.top) / r.height * 100);
    };
    document.querySelectorAll('[data-move]').forEach(b => b.onclick = () => {
        let [x, y] = b.dataset.move.split(',').map(Number);
        move(state.x + x, state.y + y);
    });
    $('host-auth').onclick = () => {
        $('host-phone').value = '13800000000';
        state.user = '王大娘（模拟用户）';
        $('host-user').textContent = '已模拟授权：' + state.user + ' · 13800000000';
    };
    const entry = document.querySelector('header a[href="#hostpanel"]');
    function entryUpdate() {
        entry.textContent = state.area && state.phone ? '我的厨房' : '开放我的厨房';
        entry.href = state.area && state.phone ? '#hostmanage' : '#hostpanel';
    }
    $('host-start').onsubmit = e => {
        e.preventDefault();
        state.area = $('host-area').value.trim();
        state.phone = $('host-phone').value.trim();
        if (!state.area)
            return;
        state.title = state.title || ((state.user || '我的').replace('（模拟用户）', '') + '的家庭厨房').replace('我的的', '我的');
        save();
        entryUpdate();
        render();
        go('hostmanage');
    };
    const tasks = [['basic', '厨房基本信息', '名称、简单介绍', '必填'], ['photos', '厨房照片', '至少一张日常厨房照片', '必填'], ['visit', '做客费用与人数', '整次体验的参考费用', '必填'], ['dishes', '我的拿手菜', '介绍擅长的家常菜，不单独定价', '选填'], ['more', '更多生活细节', '灶台、食材来源、其他说明', '选填']];
    const complete = k => ({ basic: !!(state.title.trim() && state.intro.trim()), photos: state.photos.length > 0, visit: state.capacity !== '' && Number(state.capacity) >= 1 && state.budget !== '' && Number(state.budget) >= 0, dishes: state.dishes.some(d => d.name), more: !!(state.stove || state.ingredients || state.notes) })[k];
    function renderDashboard() {
        const root = $('host-dashboard');
        root.replaceChildren();
        const make = (tag, cls, text) => {
            const e = document.createElement(tag);
            if (cls)
                e.className = cls;
            if (text !== undefined)
                e.textContent = text;
            return e;
        };
        const metrics = make('div', 'dash-metrics');
        for (const [label, value, note] of [['发布状态', state.published ? '已发布' : '私人草稿', state.published ? '游客可以浏览' : '完善必填资料后发布'], ['接待状态', state.published ? state.status : '尚未开放接待', state.published ? '可在概览下方修改' : '发布后自主设置'], ['做客参考费用', state.budget !== '' ? '¥' + state.budget + ' / 次' : '尚未设置', state.capacity !== '' ? '最多 ' + state.capacity + ' 人' : '尚未设置接待人数']]) {
            const c = make('div', 'dash-metric');
            c.append(make('small', '', label), make('strong', '', value), make('p', '', note));
            metrics.append(c);
        }
        root.append(metrics);
        const heading = make('div', 'dash-head');
        heading.append(make('h3', '', '厨房资料概览'), make('small', '', '点击任意项目查看或编辑'));
        root.append(heading);
        const grid = make('div', 'dash-grid');
        const values = { basic: state.intro || '尚未填写家庭介绍', photos: state.photos.length ? '已上传 ' + state.photos.length + ' 张厨房照片' : '尚未上传厨房照片', visit: (state.budget !== '' ? '参考费用 ¥' + state.budget + ' / 次' : '参考费用未设置') + '\n' + (state.capacity !== '' ? '最多接待 ' + state.capacity + ' 人' : '接待人数未设置'), dishes: state.dishes.map(d => d.name).filter(Boolean).join('、') || '尚未介绍拿手菜（无需单独定价）', more: [state.stove && '灶台：' + state.stove, state.ingredients && '食材：' + state.ingredients, state.notes].filter(Boolean).join('\n') || '尚未填写灶台、食材来源及生活细节' };
        for (const [k, title, desc, req] of tasks) {
            const c = make('article', 'dash-card'), top = make('div', 'dash-card-top');
            top.append(make('h4', '', title), make('span', 'dash-badge ' + (complete(k) ? 'done' : req === '选填' ? 'optional' : ''), complete(k) ? '已完成' : req === '必填' ? '必填 · 待完善' : '选填 · 未填写'));
            c.append(top, make('p', '', values[k]));
            if (k === 'photos' && state.photos.length) {
                const row = make('div', 'dash-photos');
                state.photos.slice(0, 4).forEach(src => {
                    const im = make('img');
                    im.src = src;
                    im.alt = '厨房照片';
                    row.append(im);
                });
                c.append(row);
            }
            const b = make('button', '', complete(k) ? '查看 / 编辑 →' : '去完善 →');
            b.type = 'button';
            b.onclick = () => openEdit(k);
            c.append(b);
            grid.append(c);
        }
        root.append(grid);
    }
    function render() {
        let n = ['basic', 'photos', 'visit'].filter(complete).length;
        $('manage-title').textContent = state.title || '我的家庭厨房';
        $('manage-area').textContent = state.area + ' · ' + (state.user || '手机用户');
        $('host-progress').value = n;
        $('host-progress-text').textContent = '必填资料 ' + n + ' / 3';
        $('host-pub-state').textContent = state.published ? '已发布 · ' + state.status : '私人草稿 · 游客暂时看不到';
        $('host-publish').disabled = n !== 3;
        $('host-publish').textContent = state.published ? '更新已发布厨房' : '发布厨房';
        $('host-availability').hidden = !state.published;
        $('host-status-text').textContent = '当前：' + state.status;
        $('host-tasks').replaceChildren(...tasks.map(([k, title, desc, req]) => {
            let b = document.createElement('button');
            b.type = 'button';
            b.className = 'host-task';
            b.dataset.task = k;
            let l = document.createElement('span'), h = document.createElement('strong'), small = document.createElement('small'), r = document.createElement('b');
            h.textContent = title;
            small.textContent = desc;
            l.append(h, small);
            r.textContent = (complete(k) ? '已完成' : req) + ' ›';
            b.append(l, r);
            b.onclick = () => openEdit(k);
            return b;
        }));
        document.querySelectorAll('[data-status]').forEach(b => b.classList.toggle('active', b.dataset.status === state.status));
        renderDashboard();
    }
    $('host-publish').onclick = () => {
        if (!['basic', 'photos', 'visit'].every(complete))
            return;
        state.published = true;
        const ok = save();
        render();
        publishView();
        $('host-message').textContent = ok ? '已发布到本机游客端，可以设置接待状态。' : '已发布到当前页面，但本机存储失败。';
    };
    document.querySelectorAll('[data-status]').forEach(b => b.onclick = () => {
        if (!state.published)
            return;
        state.status = b.dataset.status;
        save();
        render();
        publishView();
    });
    function publishView() {
        renderPublishedKitchen(state, $);
    }
    function commit(next, { fromStudio = false } = {}) {
        state = next;
        if (state.published && !['basic', 'photos', 'visit'].every(complete)) {
            state.published = false;
            state.status = '暂时休息';
        }
        const ok = save();
        render();
        publishView();
        if (fromStudio) {
            entryUpdate();
            pin();
            $('host-area').value = state.area;
            $('host-message').textContent = ok ? '已保存资料。' : '已在当前页面保存；本机存储失败。';
        }
        else {
            $('host-message').textContent = ok ? '已保存。' : '已在当前页面保存；本机存储空间不足。';
        }
    }
    const getState = () => state;
    const formEditor = createKitchenEditor({ $, getState, tasks, go, commit });
    const { openEdit } = formEditor;
    const workspace = createKitchenStudio({ $, getState, commit, desktopOverview, summary, pc });
    adaptHost();
    $('host-area').value = state.area;
    $('host-phone').value = state.phone;
    if (state.user)
        $('host-user').textContent = state.user;
    pin();
    entryUpdate();
    render();
    publishView();
})();
