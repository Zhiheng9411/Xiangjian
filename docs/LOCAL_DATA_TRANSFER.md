# 厨房管理端本地数据迁移（可选）

## 重要说明

`index.html` 本身不包含运行期间保存的厨房主人资料。当前应用将状态写入浏览器 `localStorage`，使用的键名是：

```text
xiangjian-host-v28
```

如果原浏览器里曾经填写过厨房资料或上传过照片，而这些资料需要带到本地版本，可以尝试以下方式。是否能够导出，取决于你是否仍能访问原页面所在的浏览器环境和站点来源。

## 从原页面导出

1. 在原来使用原型的浏览器中打开原页面，并确认是此前保存资料的同一个浏览器和站点来源。
2. 打开开发者工具（Chrome/Edge 通常按 `F12` 或 `Ctrl + Shift + J`）。
3. 切换到 Console（控制台）。
4. 执行：

```js
copy(localStorage.getItem('xiangjian-host-v28') || '{}');
```

5. 将剪贴板内容保存到一个本地文本文件，例如 `xiangjian-host-backup.json`。注意该文件可能含手机号和用户上传图片的 Data URL，不要公开分享。

如果控制台没有 `copy()`，可以执行：

```js
JSON.stringify(localStorage.getItem('xiangjian-host-v28') || '{}');
```

然后手动复制输出内容。此表达式会返回 JSON 字符串形式的存储值；导入时需要使用对应的字符串值。

## 导入到本地版本

1. 启动本地版本并打开 `http://127.0.0.1:4173`。
2. 打开开发者工具 Console。
3. 将备份文件中的**完整存储字符串值**放入下面代码的 `PASTE_BACKUP_VALUE` 位置：

```js
localStorage.setItem('xiangjian-host-v28', PASTE_BACKUP_VALUE);
location.reload();
```

其中 `PASTE_BACKUP_VALUE` 必须是 JavaScript 字符串字面量。例如可以使用双引号包裹并正确转义，或先将备份 JSON 文件内容读入变量后再设置。

4. 刷新后检查厨房管理端资料、照片、位置和接待状态是否恢复。

## 注意事项

- 原环境和本地版本必须分别在可访问的浏览器上下文中操作。若原 ChatGPT 预览环境不允许打开开发者工具或访问 `localStorage`，则无法按此方式导出。
- `file://`、`http://127.0.0.1:4173`、`http://localhost:4173` 和不同端口通常属于不同存储来源；建议固定使用 `http://127.0.0.1:4173`。
- 导入前建议先备份本地版本现有的 `xiangjian-host-v28` 值，以免覆盖。
- 若原数据已经因清理缓存、浏览器更换或存储配额问题丢失，本迁移包无法从 HTML 源码重建这些运行时数据。
