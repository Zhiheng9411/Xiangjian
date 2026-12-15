import { readFileSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { Script } from 'node:vm';

const root = new URL('../', import.meta.url);
const read = file => readFileSync(new URL(file, root), 'utf8');
const { version } = JSON.parse(read('package.json'));
if (!/^\d+\.\d+\.\d+(-rc\.\d+)?$/.test(version)) throw Error('请检查版本号');

// 保留样式覆盖顺序和各经典脚本的执行边界，预览 iframe 仍使用自己的样式。
const html = read('index.html')
  .replace(/<link rel="stylesheet" href="(css\/[^"]+)">/g,
    (_, file) => `<style>${read(file)}</style>`)
  .replace(/<script src="(js\/[^"]+)"><\/script>/g, (_, file) => {
    const code = read(file);
    if (/<\/script\b/i.test(code)) throw Error(`${file} 含有内嵌脚本结束标记`);
    new Script(code, { filename: file });
    return `<script>${code}</script>`;
  });
if (/<link\b[^>]*stylesheet|<script\b[^>]*\bsrc\s*=/i.test(html)) {
  throw Error('审核版仍引用外部样式或脚本');
}

const dir = new URL(`releases/v${version}/`, root);
const file = new URL(`xiangjian-v${version}.html`, dir);
mkdirSync(dir, { recursive: true });
if (!existsSync(file)) writeFileSync(file, html, { flag: 'wx' });
else if (readFileSync(file, 'utf8') !== html) {
  throw Error('该版本已存在且内容不同，请先更新 package.json 的版本号');
}
console.log(`审核文件 releases/v${version}/xiangjian-v${version}.html`);
