# 小程序 API 契约（/api/mini/v1）

状态：随 0.46.0-rc.1 新增，供 `miniapp/` 使用。仅暴露公开目录、微信登录、预约、取消和评价；不改变 Web Cookie 登录、主人/管理员权限与数据库既有规则。数据库迁移 `006_miniapp.sql` 只新增表，不修改旧迁移。

## 通用约定

- 基础路径 `/api/mini/v1`，请求与响应均为 JSON，响应带 `Cache-Control: no-store`。
- 认证只用 `Authorization: Bearer <token>`。Web Cookie 不能调用写接口，小程序令牌也不能访问 Web 接口。令牌为 43 位随机字符，数据库只保存 SHA-256 摘要，默认 7 天过期。
- 失败响应 `{ "error": "中文提示", "code": "机器可读错误码" }`。错误码：`invalid_request`、`unauthorized`、`forbidden`、`not_found`、`conflict`、`too_large`、`unsupported_media_type`、`rate_limited`、`upstream_unavailable`、`unavailable`、`server_error`。
- 匿名 GET 不需要令牌。写接口需要令牌并经过与 Web 相同的限流策略（登录 `oauth`、预约 `booking`、评价 `review`）。
- 服务端以北京时间判断档期；客户端只负责显示。价格字段为整数分，参考价，不涉及支付。

## 接口

| 方法与路径 | 认证 | 说明 |
| --- | --- | --- |
| `GET /kitchens?q=&area=&province=&page=` | 否 | 公开厨房分页。`q≤80` 字、`area≤30` 字、`province` 为稳定省份码（如 `CN-SC`）、`page≥1`。返回 `{items,total,page,pageSize:24,more}`。 |
| `GET /kitchens/:slug` | 否 | 公开详情。返回 `{kitchen}`，含相册、五类图片、参考价、公开粗略位置和最多 30 条公开评价；不含草稿、精确住址、账号或媒体二进制。 |
| `GET /slots?kitchen=&page=` | 否 | 某厨房未来可约时段，每页 60 条。返回 `{slots:[{id,date,minute,remaining}],more}`。 |
| `POST /auth/wechat` | 否 | 请求 `{code}`（`wx.login` 一次性 code）。服务端调用 `jscode2session`，以 `(appid, openid)` 创建或复用独立小程序账号并签发令牌。返回 `{token,expiresAt,actor:{id,displayName,role}}`。未配置 `XJ_MINI_APPID` / `XJ_MINI_SECRET` 返回 503；code 无效返回 401。 |
| `GET /auth/session` | 是 | 返回 `{actor}`。 |
| `POST /auth/logout` | 可选 | 撤销当前 Bearer 会话，返回 `{ok:true}`。 |
| `GET /bookings?page=` | 是 | 当前账号的游客预约，每页 20 条，按即将到访优先。返回 `{items:[{id,status,mode,party,priceFen,kitchen:{title,slug},slot:{date,minute},reviewed,canCancel,canReview}],more}`。 |
| `POST /bookings` | 是 | 请求 `{kitchenId,slotId,mode,party,idempotencyKey}`。复用 `createBooking`：幂等键重放返回同一预约，待确认上限 20 笔，禁止预约自家厨房，容量与并发规则与 Web 一致。返回 `{booking:{id,status}}`。 |
| `PATCH /bookings` | 是 | 请求 `{bookingId,status:"cancelled"}`。小程序只允许取消，其他状态返回 400；取消规则与 Web 相同（已开始档期需联系主人）。返回 `{booking:{id,status}}`。 |
| `POST /reviews` | 是 | 请求 `{bookingId,score,note}`，`score` 1–5，`note` 1–600 字。仅真实完成且未评价的预约可提交一次。返回 `{review:{id}}`。 |

## 字段白名单

- 厨房摘要：`id,slug,title,area,province,activity,intro,priceFen,unit,capacity,modes,photos,categoryPhotos,geo,rating,updatedAt`。详情额外含 `reviews:[{id,name,score,note,reply}]`。
- 图片地址由服务端根据请求来源补成绝对 URL，客户端只消费批准的图片。
- 预约条目不含 `guest_id`、账号邮箱、其他游客信息或主人管理视图。
- 小程序账号使用 `@miniapp.invalid` 占位邮箱和不可登录的 `mini-only` 密码摘要，不与 Web 账号按邮箱、手机号或昵称自动合并。绑定已有账号需以后单独做显式流程。

## 环境变量

| 变量 | 说明 |
| --- | --- |
| `XJ_MINI_APPID` | 小程序 AppID，运维注入。 |
| `XJ_MINI_SECRET` | 小程序 AppSecret，仅服务端使用，不进日志、不下发。 |
| `XJ_MINI_WECHAT_ENDPOINT` | 可选，默认 `https://api.weixin.qq.com`，仅用于测试假微信服务或沙箱代理。 |