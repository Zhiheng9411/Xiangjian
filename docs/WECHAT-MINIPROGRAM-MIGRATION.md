# 微信小程序代码迁移与复用计划

状态：技术计划已按 0.46.0-rc.1 落地 M0–M2 的离线代码与本地验证，未部署、未在微信开发者工具或真机验收。不改现有 Web 或数据库既有规则，迁移 `006_miniapp.sql` 只新增小程序身份与会话表。小程序首发范围见 [产品与试点计划](WECHAT-MINIPROGRAM-PLAN.md)，接口契约见 [小程序 API 契约](MINIAPP-API.md)。

## 技术选择

首发建议新建 miniapp/，用原生微信小程序 TypeScript + WXML/WXSS。Next 页面、React DOM、浏览器 CSS、Cookie 登录不会原样运行在微信客户端。若确实要同时维护第二种小程序并预算验证，再评估 Taro；[Taro 的 React 差异文档](https://docs.taro.zone/docs/react-overall) 说明仍需适配小程序组件和 API。第一期不为了复用按钮迁走现有 Web，也不引入新后端。

| 当前模块 | 小程序接法 |
| --- | --- |
| Next 公共目录与详情（web/lib/catalog.ts） | 通过版本化 /api/mini/v1 暴露匿名目录、详情、公开时段，服务端显式映射允许字段；不下发整张数据库记录、草稿或家庭精确住址。 |
| 预约与到访（web/lib/server/booking.mjs） | 同一套 createBooking、readTrips、updateBooking、readPublicSlots。小程序 API 解析自己的会话得到 actor 后再调用；继续使用 server 幂等键、库存事务与状态规则。 |
| Web 登录和个人中心（web/lib/server/auth.mjs） | Web 保留 Cookie 和同源保护；小程序新增专用登录、令牌与注销，不拿 Web Cookie 或 Referer 当认证，也不改主人/管理员权限。 |
| 厨房图片与高德 | 小程序只消费批准的图和粗略位置，基于 480/960/1600px 公共 WebP 选择尺寸。当前媒体仍从 Web 读取，待实际对象存储/CDN完成后切换同一媒体 DTO；高德 POI 审核入口仍在 Web。 |
| 首页设计与跨端字段 | 复用文案、尺寸/间距规则、色板、原创插画和数据契约；使用小程序组件重建导航、相册、按钮及状态页。图片可按平台要求预处理，不直接嵌一个 Web 页冒充迁移。 |

## 身份、接口与数据

- 小程序 wx.login 只取得短期 code。用单独 AppID/AppSecret 在服务器调用 [code2Session](https://developers.weixin.qq.com/miniprogram/dev/server/API/user-login/api_code2session.html)，以后端从微信收到的 (appid, openid) 为唯一映射。AppSecret、session_key 不下发、不进日志；也不以手机号、昵称或未验证邮箱自动合并 Web 账号。若需绑定已有账号，应另做显式流程，分别证明两端身份。
- 服务器签发可撤销、短时、仅供小程序使用的会话；受保护请求只接受专用 Bearer，令牌不塞 URL。匿名 GET 不误授身份；私有预约按所属关系读取，注销、过期或注销账号后撤销访问。继续使用速率限制、输入校验、资源级权限和经过脱敏的日志。
- 新 API 先规划公开目录/详情/档期，再做登录、预约创建、我的预约、允许的取消、评价。写请求价格和可用时段以服务器为准；无支付接口。Web 与小程序同用明确的北京时间业务日期；客户端仅格式化显示，避免本机时区改变档期。
- 请求、图片以及将来登录回调的域名分别管理。发布前配置正式 HTTPS、受信网络域名、隐私告知和数据用途；AppID/Key 由运维注入。参照 [小程序网络要求](https://developers.weixin.qq.com/miniprogram/dev/framework/ability/network.html)，不用开发工具的「不校验域名」当生产方案。

## 实施顺序与停止条件

1. **M0 契约**：锁定公开 DTO、错误码和权限边界；用六家 fixture 联调，测试数据与正式库隔离。
2. **M1 只读**：开发小程序首页、列表、相册和时段，立刻在双平台真机测弱网、加载失败和触屏。读 API 稳定才进入登录和写操作。
3. **M2 写入**：增加独立身份映射和会话、预约和取消。新增迁移只能向前增量，不修改原迁移；验证同一个时段 Web/小程序并发、重复提交和权限隔离。再开放通知/留言/评价等后续能力。
4. **M3 体验版**：运维补域名和白名单，运营做审核与隐私检查后发体验版。Web 保持部署独立。若小程序写入失败或发现权限问题，先用客户端开关退回只读；已有订单用 Web 处理。不要以降级为由回滚删除生产历史。

验收记录应分清模拟、实体手机和实际平台审核；未配置正式 AppID 时不宣称微信登录已经联通。
