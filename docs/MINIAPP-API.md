# 小程序 API 契约（/api/mini/v1）

状态：随 0.50.0-rc.1 更新，供 `miniapp/` 使用。当前覆盖公开目录、微信登录、游客预约、定金模拟支付、评价，以及厨房成员的预约处理。不改变 Web Cookie 登录、管理员权限与数据库既有预约状态机。数据库迁移为 `006_miniapp.sql` 和 `007_payments.sql`，只新增表和字段，不修改旧迁移。

## 通用约定

- 基础路径 `/api/mini/v1`，请求与响应均为 JSON，响应带 `Cache-Control: no-store`。
- 认证只用 `Authorization: Bearer <token>`。Web Cookie 不能调用小程序接口，小程序令牌也不能访问 Web 管理接口。令牌为 43 位随机字符，数据库只保存 SHA-256 摘要，默认 7 天过期。
- 失败响应为 `{ "error": "中文提示", "code": "机器可读错误码" }`。错误码包括 `invalid_request`、`unauthorized`、`forbidden`、`not_found`、`conflict`、`too_large`、`unsupported_media_type`、`rate_limited`、`upstream_unavailable`、`unavailable`、`server_error`。
- 匿名 GET 不需要令牌。写接口需要令牌并经过与 Web 相同的限流策略（登录 `oauth`、预约和主人操作 `booking`、评价 `review`）。
- 服务端以北京时间判断档期和支付截止时间；客户端只负责显示。金额字段均为整数分。
- 支付默认关闭。只有 `XJ_PAYMENT_ENABLED=1` 时，创建预约才生成定金单；模拟支付还要求 `XJ_PAYMENT_MOCK=1`、`XJ_PAYMENT_PROVIDER=mock` 且 `NODE_ENV` 不是 `production`。

## 游客接口

| 方法与路径 | 认证 | 说明 |
| --- | --- | --- |
| `GET /kitchens?q=&area=&province=&page=` | 否 | 公开厨房分页。`q≤80` 字、`area≤30` 字、`province` 为稳定省份码（如 `CN-SC`）、`page≥1`。返回 `{items,total,page,pageSize:24,more}`。 |
| `GET /kitchens/:slug` | 否 | 公开详情。返回 `{kitchen}`，含相册、五类图片、参考价、公开粗略位置和最多 30 条公开评价。支付开启时额外返回 `deposit:{mode,amountFen,deadlineMinutes}`；不收定金或支付关闭时为 `null`。 |
| `GET /slots?kitchen=&page=` | 否 | 某厨房未来可约时段，每页 60 条。返回 `{slots:[{id,date,minute,remaining}],more}`。 |
| `POST /auth/wechat` | 否 | 请求 `{code}`。服务端调用微信 `jscode2session`，以 `(appid, openid)` 创建或复用独立小程序账号并签发令牌。未配置 `XJ_MINI_APPID` / `XJ_MINI_SECRET` 返回 503；code 无效返回 401。 |
| `GET /auth/session` | 是 | 返回 `{actor,host}`。`host` 在用户是任意厨房成员或管理员时为 `true`，用于显示经营入口。 |
| `POST /auth/logout` | 可选 | 撤销当前 Bearer 会话，返回 `{ok:true}`。 |
| `GET /bookings?page=` | 是 | 当前账号的游客预约，每页 20 条。返回 `{items,more}`。 |
| `POST /bookings` | 是 | 请求 `{kitchenId,slotId,mode,party,idempotencyKey}`。复用 Web 预约规则、幂等键、待确认上限、禁订自家厨房和容量并发控制。支付关闭时返回 `{booking,payment:null}`；支付开启且预约为 `pending` 时返回定金单 `payment`。 |
| `PATCH /bookings` | 是 | 请求 `{bookingId,status:"cancelled"}`。小程序游客只允许取消；已付款预约的退款由服务端按取消规则结算。 |
| `GET /bookings/:id/payment` | 是 | 返回 `{payment}`；没有定金单时 `payment` 为 `null`。仅预约游客、对应厨房成员或管理员可查询。 |
| `POST /bookings/:id/payment` | 是 | 模拟支付定金，返回 `{payment}`。仅预约游客本人可调用；模拟渠道未开启返回 503，订单超时或状态不可支付返回 409。该接口不是微信支付下单或回调。 |
| `POST /reviews` | 是 | 请求 `{bookingId,score,note}`，`score` 1–5，`note` 1–600 字。仅真实完成且未评价的预约可提交一次。 |

预约条目字段：

```text
id,status,mode,party,priceFen,depositFen,paidFen,paymentStatus,payDeadline,
kitchen:{title,slug},slot:{date,minute},reviewed,canCancel,canPay,canReview
```

`paymentStatus` 为 `none`、`due`、`paid`、`closed`、`refund_pending`、`refunded` 或 `partially_refunded`。`canPay` 只在预约仍为 `pending`、定金单仍可支付且未超时时为 `true`。

支付单字段：

```text
id,orderNo,bookingId,amountFen,refundedFen,status,settlementStatus,
expiresAt,paidAt,mock,canPay
```

## 主人经营接口

厨房成员或管理员可访问。权限仍来自 `kitchen_members` 和 Web 管理员角色。

| 方法与路径 | 说明 |
| --- | --- |
| `GET /host/bookings?page=` | 返回 `{items,kitchens,more}`。`items` 在游客预约字段上增加 `guestName` 和当前可执行的 `actions`。待确认单可执行 `confirmed`、`rejected`；已确认单可执行 `completed`、`cancelled`。 |
| `POST /host/bookings/action` | 请求 `{bookingId,status}`，`status` 限 `confirmed`、`rejected`、`completed`、`cancelled`。复用 Web `updateBooking` 的权限、容量和状态机；未支付定金的待确认单不能确认。拒绝、取消、过期和完单后的退款、留存、佣金由服务端结算。 |

主人端本轮只覆盖预约列表和四个高频状态操作。留言、拍照上传、档期编辑、经营摘要和提现仍使用 Web。

## 字段白名单与账号边界

- 厨房摘要：`id,slug,title,area,province,activity,intro,priceFen,unit,capacity,modes,photos,categoryPhotos,geo,rating,updatedAt`；详情额外含 `reviews`。
- 图片地址由服务端根据请求来源补成绝对 URL，客户端只消费批准的图片。
- 预约 DTO 不输出 `guest_id`、账号邮箱、其他游客信息、支付渠道密钥或数据库整行。主人视图额外输出的 `guestName` 来自预约游客展示名。
- 小程序账号使用 `@miniapp.invalid` 占位邮箱和不可登录的 `mini-only` 密码摘要，不与 Web 账号按邮箱、手机号或昵称自动合并。绑定已有账号需以后单独做显式流程。

## 支付业务规则

- 定金基于厨房参考价 `price_fen` 计算。`percent` 使用基点，`30% = 3000`；`fixed` 使用固定分数；`none` 为不收定金。定金不超过参考价。
- 默认支付期限 30 分钟，由 `XJ_DEPOSIT_MINUTES` 调整。未支付超时只关闭定金单并把仍为 `pending` 的预约转为 `expired`，不产生退款。
- 付款成功后资金在模拟账本中记为平台托管，主人确认时仍不直接进入主人可提现余额。
- 主人拒绝、主人取消、预约过期，或游客在免费取消时限内取消：已付定金全额退款。
- 已确认预约在到访前不足 `XJ_GUEST_FREE_CANCEL_HOURS`（默认 24 小时）由游客取消时，可按规则留存定金。
- 完单时按 `XJ_PLATFORM_FEE_BPS` 记录平台佣金，默认 `1000` 基点（10%），并计算扣除佣金后的主人可结算金额。
- 退款使用确定性幂等键；重复状态结算不重复插入退款。当前 `payment_ledger` 只是模拟记账，不代表真实托管、转账、提现或分账。

## 环境变量

| 变量 | 说明 |
| --- | --- |
| `XJ_MINI_APPID` | 小程序 AppID，运维注入。 |
| `XJ_MINI_SECRET` | 小程序 AppSecret，仅服务端使用，不进日志、不下发。 |
| `XJ_MINI_WECHAT_ENDPOINT` | 可选，默认 `https://api.weixin.qq.com`，用于测试假微信服务或沙箱代理。 |
| `XJ_PAYMENT_ENABLED` | `1` 时启用定金单和预约支付字段；默认关闭。 |
| `XJ_PAYMENT_MOCK` | `1` 且非生产环境时允许调用模拟支付动作。 |
| `XJ_PAYMENT_PROVIDER` | 支付提供方标识，当前仅支持 `mock`。 |
| `XJ_DEPOSIT_MINUTES` | 待支付定金单有效分钟数，默认 30，最大 1440。 |
| `XJ_GUEST_FREE_CANCEL_HOURS` | 已确认预约免费取消时限，默认 24 小时，最大 720 小时。 |
| `XJ_PLATFORM_FEE_BPS` | 完单佣金基点，默认 1000，最大 10000。 |

## 尚未提供

- 微信支付下单、支付回调、退款回调、签名验签、真实查单、对账、提现和电商收付通分账。
- 小程序内主人留言、照片上传、档期增删改、完整经营报表和厨房定金配置；定金配置目前在 Web 主人表单。
- 小程序真机、微信开发者工具、HTTPS 合法域名、类目和隐私审核验收。
