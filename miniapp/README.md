# 乡间一餐微信小程序 · 游客端

原生微信小程序 TypeScript + WXML/WXSS，对应 [产品与试点计划](../docs/WECHAT-MINIPROGRAM-PLAN.md) 和 [代码迁移计划](../docs/WECHAT-MINIPROGRAM-MIGRATION.md)。后端复用 `web/` 的 PostgreSQL 与预约规则，接口见 [小程序 API 契约](../docs/MINIAPP-API.md)。

## 已实现范围

| 页面 | 能力 |
| --- | --- |
| 找厨房 `pages/index` | 匿名浏览公开厨房，关键词搜索、分页加载、下拉刷新 |
| 厨房详情 `pages/kitchen` | 封面与五类相册、家庭介绍、参考价、可约时段分页、体验方式、人数、提交预约 |
| 我的预约 `pages/trips` | 微信登录后查看自己的预约、取消待确认或已确认预约、进入评价、退出登录 |
| 评价 `pages/review` | 对已完成且未评价的预约提交 1–5 分评价与文字 |

首页和详情不强制登录。点击「提交预约请求」时才调用 `wx.login()`，用一次性 code 换取后端签发的 Bearer 会话。页面明确提示「待主人确认、不收费」，没有支付、地图 SDK、手机号授权或自由聊天。

## 本地联调

1. 先在 `web/` 启动服务：`npm run dev`，默认地址 `http://127.0.0.1:3000`。
2. 在 `web/.env.local` 配置微信登录凭据（不要提交到仓库）：
   ```bash
   XJ_MINI_APPID=你的测试或正式 AppID
   XJ_MINI_SECRET=对应 AppSecret
   ```
   未配置时预约登录接口返回 503「微信登录尚未配置。」，公开浏览不受影响。
3. 用微信开发者工具导入本目录，测试阶段 AppID 用 `touristappid` 或自己的测试号。生产 AppID 需运营提供并在 `project.config.json` 替换。
4. 在 `utils/config.ts` 修改 `API_BASE`。开发者工具本地调试可在「详情 → 本地设置」勾选不校验合法域名；正式版必须配置已备案的 HTTPS 请求域名并在后台登记，不能依赖该勾选。
5. 运行 `npx tsc -p miniapp/tsconfig.json --noEmit` 做类型检查（可复用 `web/node_modules` 的 TypeScript）。

## 尚未完成与上线门槛

- 未在微信开发者工具或真机运行过，当前只完成代码与后端接口测试。
- 真实 AppID、AppSecret、生产 HTTPS 域名、类目与隐私指引需要运营和运维提供。
- 微信登录只在配置了凭据时可用；本地测试使用模拟 `jscode2session` 服务，不代表已接通微信平台。
- 图片仍由 Web 的 `/api/media/:id` 提供，正式发布前需确认小程序图片域名或切换对象存储/CDN。
- 主人端、管理员审核、照片上传继续使用 Web，小程序不提供这些入口。