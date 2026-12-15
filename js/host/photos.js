async function readPhoto(file) {
    return new Promise((resolve, reject) => {
        const img = new Image(), u = URL.createObjectURL(file);
        img.onload = () => {
            let c = document.createElement('canvas'), scale = Math.min(1, 850 / Math.max(img.width, img.height));
            c.width = Math.max(1, Math.round(img.width * scale));
            c.height = Math.max(1, Math.round(img.height * scale));
            c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
            URL.revokeObjectURL(u);
            resolve(c.toDataURL('image/jpeg', .72));
        };
        img.onerror = () => {
            URL.revokeObjectURL(u);
            reject();
        };
        img.src = u;
    });
}
function kitchenImage(src, cls) {
    let i = document.createElement('img');
    i.src = src;
    i.className = cls;
    i.alt = '厨房主人提供的本地照片';
    return i;
}
