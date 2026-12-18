# 乡间一餐

连接游客与真实乡村家庭厨房：到主人家做客，不做逐菜点单。

## 真实业务版 · 0.50.0-rc.1

游客端、主人端和管理员端共用同一套 Next.js 应用和数据库。前端用 React、TypeScript 和原生 CSS；服务端用 Node.js Route Handlers 和 PostgreSQL（pg + 版本化 SQL）。PGlite 只用于本机单进程联调。`miniapp/` 是原生微信小程序，通过 `/api/mini/v1` 复用同一套业务规则。

已实现独立厨房详情、发布审核、五类照片、主人认领、开放档期、预约确认与防超订、取消、完单评价、收藏、站内通知、预约留言和接待报表。示例厨房不会混入真实目录。

0.46.0 起新增小程序游客端：找厨房、详情、微信登录后预约、我的预约与评价。0.50.0 起新增：

- **预付定金与模拟担保账本**：厨房可配置“不收定金 / 固定金额 / 比例”（默认 30%），游客先付定金、主人再确认；未支付超时只关单不退款，已付款按拒绝/取消/过期规则退款，完单记录 10% 平台佣金和主人可结算金额。支付默认关闭（`XJ_PAYMENT_ENABLED=1` 启用），当前只有 mock 渠道和记账，未接微信支付、真实退款、分账或提现。
- **小程序主人经营**：厨房成员在“我的预约”看到经营入口，可确认、拒绝、完成、取消预约；留言、上传、档期编辑和报表仍在 Web。
- **Web 管理员统计**：`/admin/stats` 展示平台预约、定金、退款、托管余额、佣金和可结算金额。

升级已有 PostgreSQL 前先备份。停止旧版服务后，在 `web/` 使用目标库执行 `npm run db:migrate`（当前迁移至 `007_payments.sql`），再启动新版。PGlite 单进程连接时自动迁移。见[迁移、过期规则与账号配额](docs/BUSINESS-BACKEND.md#预约过期与账号配额)。

### Windows 本机运行

```powershell
cd web
npm ci
$env:XJ_LOCAL_DB = '1'
$env:XJ_BUILD_DIR = '.next-flow'
$env:SITE_URL = 'http://127.0.0.1:3001'
npm run build
npm run start -- --port 3001
```

打开 http://127.0.0.1:3001 。空目录是正常的：先按[后台启动与联调指南](docs/BUSINESS-BACKEND.md)建立管理员，提交并发布厨房，就能用另一账号预订。本机数据库不要上传到 Git。正式 PostgreSQL 使用独立 DATABASE_URL 和 npm run db:migrate，不共享本机 PGlite 数据。

小程序联调：用微信开发者工具导入 `miniapp/`，API 地址在 `miniapp/utils/config.ts`（默认 `http://127.0.0.1:3000`，需与实际服务端口一致）。微信登录需要服务端配置 `XJ_MINI_APPID` / `XJ_MINI_SECRET`；未配置时匿名浏览可用，登录接口返回 503。

- [小程序 API 契约与支付规则](docs/MINIAPP-API.md)
- [0.50.0 支付、主人端与管理员统计设计](docs/superpowers/specs/2026-12-18-0.50-payments-host-admin-design.md)
- [公网配置预检与云部署边界](docs/PUBLIC-CANDIDATE-RUNBOOK.md)
- [安全、隐私与抗滥用上线清单](docs/SECURITY-PRIVACY-ROADMAP.md)
- [四川六家测试版与上线备选](docs/PILOT-RELEASE-OPTIONS.md)
- [当前实现状态和已知限制](docs/IMPLEMENTATION_STATUS_CURRENT.md)
- [完整闭环和测试命令](docs/BUSINESS-BACKEND.md)
- [移动端验收与真机待测](docs/MOBILE-ACCEPTANCE.md)
- [原始产品设计](docs/PRODUCT_DESIGN.md)和 [更新记录](CHANGELOG.md)

## 历史静态审核稿

旧游客三页、单文件审核稿和旧主人工作台作为设计历史保留，与上面的账号、数据和预约不互通。根目录运行 node server.mjs 后，旧游客入口是 http://127.0.0.1:4173/front/ ，旧主人端是 http://127.0.0.1:4173/index.html#hostpanel 。下方为旧版说明，不代表业务版的当前能力。

## 版本与审核

在项目根目录运行 `npm run review`，按终端提示打开 `releases/` 下的单文件 HTML。可单独复制给审核者。相同版本如已有不同内容，先递增 package.json 中的候选编号，避免覆盖。需要恢复旧版时可从对应 Git 标签导出源码。原始标签 `v0.41.0` 直接包含单文件。

参阅 [更新记录](CHANGELOG.md) 和 [回归清单](docs/REGRESSION.md)。Git 只保存开发历史，生成文件和浏览器本地资料需另行保留。

**迁移基线：V0.41**  
**项目性质：** 可在本地浏览器运行的静态交互式原型，不是已上线的生产系统。

> 当前入口为 `index.html`，请连同 `css/` 和 `js/` 一起保留。原始单文件归档在 [baseline/index.html](./baseline/index.html)，SHA-256 见迁移记录。

## 1. 技术栈

- HTML5
- CSS3（主页面样式在 `css/`）
- 原生 JavaScript / DOM API（按功能保存在 `js/`）
- `localStorage`：保存厨房管理端的本地模拟资料
- SVG：页面内的示意插画与示意地图
- `iframe srcdoc`：生成管理端右侧的游客视角只读预览
- Node.js 内置模块：仅用于提供本地静态 HTTP 服务，不参与网页业务逻辑

**没有第三方运行时依赖，没有前端框架、打包器或构建步骤。** 项目未声明第三方依赖，因此不需要 `npm install`。

## 2. 项目结构

```text
xiangjian-codex-migration/
├── index.html                    # 页面结构、内联 SVG 和示例厨房
├── baseline/index.html           # V0.41 单文件归档，仅供比对和回退
├── css/                          # 基础、游客详情、桌面、主人、工作台样式
├── js/visitor/                   # 搜索、相册、分页、地图浮窗
├── js/host/                      # 管理、编辑、图片、本地发布和预览
├── package.json                  # 本地启动与脚本配置，无第三方依赖
├── server.mjs                    # Node.js 内置模块实现的静态文件服务器
├── AGENTS.md                     # Codex 协作约定与保护基线的规则
├── .gitignore
├── scripts/
│   └── check-inline-js.mjs        # 页面 JavaScript 语法检查
└── docs/
    ├── PRODUCT_DESIGN.md         # 产品理念、功能与交互决策
    ├── IMPLEMENTATION_STATUS.md  # 已实现、模拟、未实现与已知限制
    ├── MIGRATION_BASELINE.md     # 迁移来源、完整性与验证记录
    └── LOCAL_DATA_TRANSFER.md    # 浏览器 localStorage 数据迁移说明
```

## 3. 环境要求

- 推荐 Node.js 18 或更高版本（用于 `npm start`）。
- 也可以使用 Python 3（仅用于启动标准库静态服务器）。
- Chrome、Edge、Safari 或 Firefox 等现代浏览器。

## 4. 启动方法

### 方法 A：Node.js（推荐）

在项目根目录运行：

```bash
npm start
```

浏览器打开：

```text
http://127.0.0.1:4173
```

停止服务：在终端按 `Ctrl + C`。

如需更换端口：

```bash
# macOS / Linux
PORT=8080 npm start

# Windows PowerShell
$env:PORT=8080; npm start
```

### 方法 B：Python 标准库

在项目根目录运行：

```bash
python -m http.server 4173
```

Windows 如果使用 Python Launcher：

```powershell
py -m http.server 4173
```

然后访问 `http://127.0.0.1:4173`。

### 是否需要安装依赖？

不需要。当前原型不依赖 npm 包。`npm start` 直接使用 Node.js 自带模块启动静态服务器；Python 方法也只使用 Python 标准库。

## 5. 数据保存说明

厨房管理端使用浏览器 `localStorage`，键名为：

```text
xiangjian-host-v28
```

因此：

- 数据只保存在当前浏览器、当前站点来源（origin）下，不会自动上传云端。
- 不同浏览器、不同电脑、不同端口或不同协议可能对应不同存储空间。
- 建议始终使用同一个本地访问地址，例如 `http://127.0.0.1:4173`。
- 清理浏览器站点数据或使用隐私浏览模式，可能导致本地资料丢失。
- 上传图片会在浏览器端缩放并转成 JPEG Data URL，再写入 `localStorage`；浏览器存储容量有限，图片过多时可能保存失败。
- 本 ZIP 包含 HTML 内置的六个示例厨房与示意素材，但**不包含原浏览器运行环境中可能存在的用户自定义厨房资料和上传照片**。如需迁移这些数据，请参阅 `docs/LOCAL_DATA_TRANSFER.md`。

## 6. 语法检查

```bash
npm run check:js
```

该命令按 `index.html` 中的顺序读取外部和内嵌脚本，检查语法与跨文件重复声明。它不模拟浏览器 DOM，也不等同于完整的功能或视觉回归测试。

## 7. 维护入口

| 改动范围 | 对应文件 |
|---|---|
| 页面结构、六个示例厨房及第七个本地展示位 | index.html |
| 基础布局、详情与相册、桌面地图 | css/base.css、css/visitor-details.css、css/visitor-desktop.css |
| 管理中心和工作台 | css/host.css、css/studio.css |
| 搜索、相册和地图分页 | js/visitor/discovery.js |
| 桌面地图浮窗定位和拖动 | js/visitor/map-window.js |
| 主人资料、开设、概览、保存和接待状态 | js/host/main.js |
| 普通编辑与工作台编辑 | js/host/editor.js、js/host/studio.js |
| 图片处理与已发布厨房展示 | js/host/photos.js、js/host/publication.js |
| 只读 iframe 文档及其独立样式 | js/host/preview.js |

样式按入口引用顺序覆盖。页面底部按顺序加载普通脚本，管理端 main.js 最后初始化。两套编辑器通过 getState 读取当前资料，通过 commit 保存。工作台在确认之前只修改草稿。发布视图更新后通过 host-published 事件通知游客端重算分页。

单独运行原始版本时，可访问 /baseline/index.html。同一浏览器、协议、主机和端口下，两个版本共享本地资料。如需隔离测试，请使用另一端口。原始归档不应随日常开发同步编辑。

### 协作流程

1. 将 ZIP 解压到一个独立目录。
2. 在 Codex 中打开该目录作为项目。
3. 先让 Codex 阅读 `AGENTS.md`、`README.md` 与 `docs/` 下的文档。
4. 原始归档作为冻结基线；在你明确提出下一项任务前，不应改动现有 UI 或功能。
5. 开始后续开发时，先明确需求与验收条件，再修改并验证；保留可回退的 Git 提交会更稳妥。

## 8. 重要说明

产品设计文档整理的是此前讨论中已确定的方向；实现状态文档则以本次导出的 V0.41 源码为准。两者可能存在“已确定设计方向，但当前原型尚未实现”的情况，文档中会明确区分。
