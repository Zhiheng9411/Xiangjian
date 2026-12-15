function createKitchenEditor({ $, getState, tasks, go, commit }) {
    let edit = "", workingPhotos = [], workingDishes = [];
    const field = (name, label, type = 'text', required = false) => {
        const l = document.createElement('label');
        l.className = 'host-field';
        l.textContent = label;
        const e = document.createElement(type === 'textarea' ? 'textarea' : 'input');
        e.name = name;
        if (type !== 'textarea')
            e.type = type;
        e.required = required;
        e.value = getState()[name] ?? '';
        if (type === 'number') {
            e.min = name === 'capacity' ? 1 : 0;
            e.max = name === 'capacity' ? 30 : 100000;
            e.step = 1;
        }
        l.append(e);
        return l;
    };
    function photoList(box, arr) {
        box.replaceChildren(...arr.map((src, i) => {
            const wrap = document.createElement('div'), img = document.createElement('img'), b = document.createElement('button');
            img.src = src;
            img.alt = '本地照片';
            b.type = 'button';
            b.className = 'host-remove';
            b.textContent = '移除';
            b.onclick = () => {
                arr.splice(i, 1);
                photoList(box, arr);
            };
            wrap.append(img, b);
            return wrap;
        }));
    }
    function picker(arr, limit = 6) {
        let wrap = document.createElement('div'), input = document.createElement('input'), box = document.createElement('div');
        input.type = 'file';
        input.accept = 'image/*';
        input.multiple = true;
        box.className = 'host-photo-list';
        input.onchange = async () => {
            input.disabled = true;
            const submit = $('host-edit-form').querySelector('[type=submit]');
            submit.disabled = true;
            for (const f of [...input.files].slice(0, Math.max(0, limit - arr.length))) {
                try {
                    arr.push(await readPhoto(f));
                }
                catch (e) { }
            }
            photoList(box, arr);
            input.value = '';
            input.disabled = false;
            submit.disabled = false;
        };
        wrap.append(input, box);
        photoList(box, arr);
        return wrap;
    }
    function dishRows(container) {
        container.replaceChildren();
        workingDishes.forEach((d, i) => {
            let row = document.createElement('div');
            row.className = 'host-dish';
            let name = document.createElement('input'), intro = document.createElement('textarea'), remove = document.createElement('button');
            name.placeholder = '拿手菜名称';
            name.value = d.name;
            name.oninput = () => d.name = name.value;
            intro.placeholder = '平时怎么做（选填）';
            intro.value = d.intro;
            intro.oninput = () => d.intro = intro.value;
            remove.type = 'button';
            remove.className = 'host-remove';
            remove.textContent = '移除这道介绍';
            remove.onclick = () => {
                workingDishes.splice(i, 1);
                dishRows(container);
            };
            row.append(name, intro, picker(d.photos, 3), remove);
            container.append(row);
        });
        let add = document.createElement('button');
        add.type = 'button';
        add.className = 'host-add';
        add.textContent = '＋ 添加拿手菜';
        add.onclick = () => {
            workingDishes.push({ name: '', intro: '', photos: [] });
            dishRows(container);
        };
        container.append(add);
    }
    function openEdit(k) {
        const state = getState();
        edit = k;
        let t = tasks.find(t => t[0] === k), box = $('host-edit-fields');
        $('host-edit-title').textContent = t[1];
        $('host-edit-note').textContent = t[2];
        box.replaceChildren();
        if (k === 'basic')
            box.append(field('title', '厨房名称', 'text', true), field('intro', '简单介绍自己的家和饮食习惯', 'textarea', true));
        if (k === 'photos') {
            workingPhotos = [...state.photos];
            box.append(picker(workingPhotos));
        }
        if (k === 'visit')
            box.append(field('budget', '一次做客参考费用（元）', 'number', true), field('capacity', '最多接待人数', 'number', true));
        if (k === 'dishes') {
            workingDishes = JSON.parse(JSON.stringify(state.dishes));
            dishRows(box);
        }
        if (k === 'more')
            box.append(field('stove', '日常灶台'), field('ingredients', '食材来源'), field('notes', '其他说明', 'textarea'));
        go('hostedit');
    }
    $('host-edit-form').onsubmit = e => {
        e.preventDefault();
        const state = getState();
        const data = new FormData(e.target);
        for (const [k, v] of data)
            if (typeof v === 'string')
                state[k] = v.trim();
        if (edit === 'photos')
            state.photos = [...workingPhotos];
        if (edit === 'dishes')
            state.dishes = workingDishes.filter(d => d.name.trim());
        commit(state);
        go("hostmanage");
    };
    return { openEdit, get current() {
            return edit;
        } };
}
