# 四川封闭测试与上线备选

## 目前阶段
本机功能 Alpha / 封闭联调候选。游客、主人和管理员的非支付核心业务已走通；六个测试厨房仅供模拟供给，不能对外营业。正式上线还缺真实供给及人工审核、外部身份和地图联调、对象存储与现场设备/网络验收、正式部署环境。本轮不推送、不上线，也不接支付。

开始外部试点之前，先通过 [安全、隐私与抗滥用清单](SECURITY-PRIVACY-ROADMAP.md)。
## 可复现的六家测试库
在 web/ 目录使用独立的 3002，数据只进 web/.xj-data/sichuan-preview。3001 仍是独立业务数据，3000 是旧演示版。六家保留原名称、地区和参考价；五类照片是此前授权素材组合，不代表真实厨房。种子创建短期测试时段，不造评价或真实订单，重复运行不覆盖用户试订、也不重复插入。

Windows PowerShell（先停止你自己运行的 3002 测试服务，再运行种子或设测试密码）：
```powershell
Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
$env:XJ_FIXTURE_PREVIEW = '1'
$env:XJ_LOCAL_DB = '1'
$env:XJ_DATA_DIR = '.xj-data/sichuan-preview'
$env:SITE_URL = 'http://127.0.0.1:3002'
$env:XJ_BUILD_DIR = '.next-sichuan'
$env:XJ_PUBLIC_INDEX = '0'
$env:XJ_DEMO = '0'
node scripts/seed-sichuan.mjs
npm run build
npm run start -- --port 3002
```
普通测试游客可注册，不会寄邮件。六家测试主人是同一个隔离身份 sichuan-owner@example.test，默认禁用；如果明确需要测试主人确认，可在运行种子前用 Read-Host -MaskInput 填入 XJ_FIXTURE_OWNER_PASSWORD（至少 12 字符，种子只在首次启用时设置，不会重置已有密码）；运行后立即删除该环境变量。也可在同一个测试库按 [管理员初始化](BUSINESS-BACKEND.md) 建测试管理员。不把测试数据、凭据或目录提交进 Git。

## 图片：对象存储、派生图与 CDN
[Airbnb 房东照片说明](https://www.airbnb.com/help/article/477)可验证的是按房间整理相册、封面/照片顺序和画质要求；[Airbnb 高分辨率图片帮助](https://www.airbnb.com/help/article/2568)说明存在高分辨率图片与页面版本的区别。[Klook 成都川菜体验](https://www.klook.com/en-US/activity/111854-a-journey-to-the-mecca-of-sichuan-culinary-art/)可观察到图片、评价、可订日期和确认规则的呈现。没有用这些页面猜两家底层云供应商、裁切服务或数据库结构。

已确认的上线设计（尚未接云服务）：
1. 申请上传时服务端检验操作者是否能编辑该厨房、照片类别与大小；生成唯一对象名及短时上传授权，浏览器直接传私有隔离桶。前端上传完成不等于可发布。
2. 服务端确认对象与上传记录匹配，检查真实格式/像素/大小；去 EXIF/GPS、旋正并通过 Sharp 生成固定 480/960/1600px 的 WebP（不放大原图），保存可编辑的裁切焦点与替代文本。检查失败则不发布，保留可重试状态。
3. 私有原图按保留规则清理，审核后的派生图以带版本的对象 Key 上 CDN。登录前不可读草稿、原图和敏感家庭资料。撤图/隐私申诉要关闭源访问并清 CDN，而非只隐藏卡片。
4. PostgreSQL 只保留媒体 ID、厨房、类别、对象 Key、尺寸、版本、排序、审核/可见性及授权记录；旧 bytea 数据逐步复制和校验，双读验证后再清理，先备份。保留 5 类发布门槛和封面选择。

**备选 A（无既有云账号时的默认候选）**：同一个中国大陆区域的阿里云 ECS + 托管 PostgreSQL + OSS + CDN，HTTPS 域名，私有桶签名上传。**备选 B**：若团队已有腾讯云账号、发票或运维体系，同区域 CVM + TencentDB for PostgreSQL + COS + CDN。初期保留当前单体、Sharp 和版本化 SQL，不拆微服务，不安装两套图片处理。购买前按实际地区核对域名备案/接入、成本、备份与对象出网费用；本轮不开户或购买。
[OSS 签名直传](https://www.alibabacloud.com/help/en/oss/user-guide/upload-files-using-presigned-urls) · [腾讯 COS 数据万象](https://cloud.tencent.com/document/product/436/42215)。

## 微信、公众号和短信接入
- 电脑微信扫码登录：微信开放平台「网站应用」的扫码授权；填写审核通过的 AppID/HTTPS 回调。
- 公众号内登录：微信内打开公众号菜单的网页，走公众号的网页 OAuth。公众号关注二维码只是打开/关注公众号，不能替代网站登录；关注事件也不能直接让桌面会话登录。
- 网站扫码与公众号 OAuth 是不同渠道，分别配置。回调核验一次性 state，服务端换码，按提供方渠道的用户标识绑定；在微信返回且条件满足时才能按 UnionID 组织身份，不能拿昵称、手机号或当前未验证邮箱直接合并旧账号。用户主动绑定时还要再次验证当前身份。
- 短信验证码和预约通知分开：验证码须短时有效、一次性、仅存安全摘要并限流；预约通知走单独审核模板、收件同意和防重复。不要让短信成功返回就代表认证成功。
- 目前后端有能力查询、微信导航/回调、短信申请/核验的契约和关闭态，不发短信、不换取令牌、不建第三方会话。启用前要补持久化一次性 state、账号绑定、验证码核验及外部渠道真实联调。
[网站扫码登录](https://developers.weixin.qq.com/doc/oplatform/Website_App/WeChat_Login/Wechat_Login.html) · [公众号网页授权](https://developers.weixin.qq.com/doc/offiaccount/OA_Web_Apps/Wechat_webpage_authorization.html) · [阿里云短信 API](https://help.aliyun.com/zh/sms/developer-reference/api-dysmsapi-2017-05-25-sendsms)。

## 高德：地址搜索和公开地图拆开
已确认游客端不公开私宅坐标。管理端输入村镇/地标，使用高德 JS 2.0 输入提示和 POI 搜索；选定后拿地理编码候选，主人或运营确认落点。农村地址找不到可选公共集合点，别自动把行政区中心当成实际厨房。字段区分 GCJ-02 和 WGS84，不直接混用；正式配置走高德安全密钥的服务端代理方案。公开目录只展示经许可的乡镇/公共集合点，精确住址只给已确认游客，并且不进入公开响应、图片、埋点或分享。核对高德协议后才存其地址解析数据。地图加载失败，列表继续可用。当前只有内部粗略位置与示意层，未接真实高德 SDK。
[高德输入提示与 POI 搜索](https://lbs.amap.com/api/javascript-api-v2/guide/services/autocomplete) · [地理编码](https://lbs.amap.com/api/javascript-api-v2/guide/services/geocoder) · [安全密钥](https://lbs.amap.com/api/javascript-api-v2/guide/abc/jscode) · [服务条款](https://lbs.amap.com/pages/terms)。

## 已确认的搜索和推荐方向：六家不用模型
- 先做硬筛选：地区、已发布、指定日期/人数可接待。关键词按标题、村镇、体验方式和别名加权匹配，再提供按价格等显式排序；没结果时说明哪个条件无结果，不偷偷放松硬条件。
- 首页可人工精选两三家轮换；详情找同一乡镇或同一体验方式的两家，并写明理由。评分可显示，不作为默认排序；避免只有一条好评的店压过新上架厨房。
- 有足够曝光和真实到访再试基于内容的推荐与排序对照实验。优先观察实际预约、取消和供给曝光是否均衡；现成模型能用于后续实验，但现在数据少，个性化和向量检索不值复杂度。

## 账号、主人入口与权限
邮箱+密码的注册、登录、退出和会话已经可用。正常业务版与四川测试版使用不同 Cookie 名，避免在同一个 localhost 浏览器登录测试版时覆盖业务版会话。两边的数据库也完全分开。

不把注册分成两个互斥账号。注册时的「找厨房 / 开放厨房」只是推荐注册后去哪儿；认领邀请等已明确的目标继续优先。每个账号都能作为游客；是否能管理某家厨房由创建/认领后记录的厨房成员关系决定；上架仍需管理员审批，管理员权限不能由注册页面赋予。

已确认：游客主导航保持浏览任务，预约从登录后的头像/用户名进入个人中心。游客预约按到访时间与历史区分，主人接待与开放档期从厨房工作台进入，不混排。小表单用原生可访问组件即可，不为了按钮更换整套项目。对外版若引入认证库，可评估 Next.js 官方列出的 Better Auth 或 Auth.js 自定义 OAuth Provider；会话、微信和短信是否合适取决于官方回调约束及既有账号迁移，不能把某库的通用 OAuth 当作已经支持微信的证据。
[Next.js 认证指南](https://nextjs.org/docs/app/guides/authentication) · [Auth.js 自定义 OAuth](https://authjs.dev/guides/configuring-oauth-providers)。
