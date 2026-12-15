# 迁移基线与完整性记录

> 本文记录迁移时的原始单文件。结构拆分后，原件保存在 [baseline/index.html](../baseline/index.html)。下文的文件大小和哈希值适用于该归档。当前入口及配套资源见 [README](../README.md)。

## 1. 基线来源

- 提供给本次迁移的源文件：`xiangjian_v41.html`
- 源文件位置（本次工作环境）：`/mnt/data/xiangjian_v41.html`
- 页面标题：`乡间一餐 V0.41 · 双端厨房管理`
- 源文件大小：308,820 bytes
- SHA-256：

```text
204ac61c2b4a657389a47d8df8a8c9fe46d4a67421324bdee346be260c9dffd3
```

- 迁移后文件：项目根目录 `index.html`
- 迁移方式：直接复制，不经过格式化、压缩、重排或代码转换。

## 2. 源码完整性检查

对原文件进行静态检查后确认：

- 1 个 HTML 页面文件。
- CSS 内嵌在 HTML 的 `<style>` 中。
- 3 个 JavaScript `<script>` 块，均为内嵌脚本。
- 没有外部 JavaScript `<script src>`。
- 没有外部 CSS `<link rel="stylesheet">`。
- 未发现第三方模块导入或 `@import` 样式依赖。
- 管理端游客预览通过 `iframe srcdoc` 在页面内生成。
- 页面包含示意 SVG 和动态 DOM 生成的图片/卡片；没有需要另行复制的静态图片目录。
- 厨房主人资料使用浏览器 `localStorage`，键名为 `xiangjian-host-v28`。

原文件与迁移后的 `index.html` 应保持相同 SHA-256；如需复核，可在项目根目录运行：

```bash
# macOS / Linux
shasum -a 256 baseline/index.html

# Windows PowerShell
Get-FileHash .\baseline\index.html -Algorithm SHA256
```

## 3. 本次新增的迁移文件

- `package.json`：仅定义启动和语法检查脚本，没有第三方依赖。
- `server.mjs`：用 Node.js 内置 HTTP 模块提供本地静态服务。
- `scripts/check-inline-js.mjs`：语法检查工具，不执行或修改应用代码。
- `README.md`：安装、启动和使用说明。
- `docs/PRODUCT_DESIGN.md`：历史产品理念与设计决策整理。
- `docs/IMPLEMENTATION_STATUS.md`：当前功能、模拟项、未实现项与已知限制。
- `docs/LOCAL_DATA_TRANSFER.md`：本地运行时数据的可选导出/导入说明。
- `AGENTS.md`：Codex 开发约定。

## 4. 验证结果

- 原始 HTML 可被 HTML 解析器读取。
- 三个内嵌 JavaScript 块均通过 `node --check` 语法检查。
- 本地静态服务器对源 HTML 的 HTTP HEAD 请求返回 `200 OK`，Content-Length 与源文件大小一致。
- 自动化 Chromium 浏览器测试在当前工作环境中被 `ERR_BLOCKED_BY_ADMINISTRATOR` 阻止，无法进行实际 DOM 交互、视觉和端到端验收。

因此，本次可以确认源文件复制完整、静态依赖无缺失、内嵌 JS 语法通过、本地静态服务可提供文件；**不能据此声称所有交互已经在本次环境中完整回归测试通过**。

## 5. 无法从当前材料完整导出的内容

### 5.1 浏览器运行时数据

当前源码使用 `localStorage` 保存厨房主人资料、图片 Data URL、位置、费用、接待状态和发布状态。但这些数据存储在运行时浏览器的站点存储中，不在 `xiangjian_v41.html` 文件内。

本次只获得 HTML 源文件，没有获得原预览环境的 `localStorage` 导出文件，也不能直接读取用户电脑浏览器的站点存储。因此：

- ZIP 保留了源码内置的六个示例厨房、示意插画、页面状态和交互代码。
- ZIP **不能保证包含原浏览器中此前填写的王大娘厨房资料或用户上传图片**。
- 如果原环境中有需要保留的实际编辑数据，应按 `LOCAL_DATA_TRANSFER.md` 尝试从原浏览器导出，再导入本地版本。

### 5.2 历史代码版本与外部服务

本次只取得 V0.41 单文件，没有取得 V0.01–V0.40 的完整文件、Git 历史、外部后端、数据库、API、真实地图服务配置或微信授权配置。因此不能恢复历史版本差异，也不能确认此前讨论但未写入 V0.41 的所有临时实验代码。

### 5.3 设计讨论与实现差异

产品设计文档根据当前可用的项目讨论记录整理；如果某项历史讨论没有在 V0.41 源码中出现，会标为设计决策或未实现方向，不会伪装成现成功能。
