import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';

const entry = new URL('../index.html', import.meta.url);
const html = await readFile(entry, 'utf8');
const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
if (!scripts.length) throw new Error('未找到页面脚本');

const sources = [];
for (const [, attributes, inline] of scripts) {
  const src = attributes.match(/\bsrc=["']([^"']+)["']/i)?.[1];
  const source = src ? await readFile(new URL(src, entry), 'utf8') : inline;
  const filename = src || 'index.html';
  new Script(source, { filename });
  sources.push(source);
  console.log(filename + ' 语法通过');
}
// 所有经典脚本共享全局作用域，额外检查跨文件重复声明。
new Script(sources.join('\n;\n'), { filename: 'page-scripts.js' });
console.log('页面脚本检查通过，共 ' + scripts.length + ' 个');
