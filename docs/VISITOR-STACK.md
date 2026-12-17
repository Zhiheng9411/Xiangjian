# Xiangjian：技术栈决策建议（尚未迁移）

## 建议先定什么
- 现有候选：原生 HTML/CSS/JS + Node 静态服务。游客端新入口 `/front/`，原主人端与审核单文件分开。先验证三页流程，不因动画换栈，不影响现有主人侧本机资料。
- 下一步正式开发：**TypeScript + PostgreSQL + Prisma + 对象存储**。一个应用、一个数据库、私有媒体按权限访问。前端需要公开厨房独立页、主人/管理员共享组件和真实权限时，优先迁到 **Next.js App Router + TypeScript**，服务端用 Node Route Handlers。先迁游客三页并接只读 API，不把主人后台一起重写。也不要求同时加 Tailwind 或换掉已打磨的 CSS。
- 若近期最重要的是保留现有前端、尽快接真实数据，可改为 **Fastify + TypeScript + PostgreSQL** 的独立 API，客户端继续现状。除非确定要同一后端同时供网页和小程序使用，先不引入两个独立服务，也不加 Redis、消息队列或支付。拍板时用“是否马上需要独立 API”和“公开详情是否需要搜索引擎收录”作分界。

## 前端与动画
| 能力 | 原生前端 | 迁框架的理由 |
| --- | --- | --- |
| 酒红色首页、真实照片、暗部过渡 | CSS 叠色、对比、布局即可 | 无 |
| 首屏内容淡入、悬停、相册切换 | CSS 过渡；复杂时间轴再评估 Motion JS | 无；Motion 不依赖 React |
| 跨页筛选、返回保留搜索、基础表单 | URL + 原生事件可做，现版已按此分离 | 大量共享状态和同类表单后，组件边界、类型及测试更省维护 |
| 公开厨房链接、搜索收录、主人权限 | 可以另写服务端页面及 API | Next 的服务端渲染和同项目的服务端路由更顺手 |

首页方向先试**暗绛红 + 柔和黑紫**，参考灶火在真实照片里的红和暗，不铺满大红背景；只做一处可感知的动效，如照片的轻微交叉淡化，交互即时，固定「找一家厨房」入口。列表与详情继续冷灰白。不做自动循环、滚动劫持或重视频；减少动态效果时直接给静态图。此视觉方向为下一轮探索，不是当前候选的已实现动效。

## 后端最小闭环
1. **公开浏览**。数据库有 `users`、`kitchens`、`media`。首版一厨一体验，不拆体验目录；以厨房为列表/详情主体。按发布状态、地区、关键词查询。公开页面只暴露乡镇级信息，完整地址和私人电话不进公开响应。
2. **主人认领与编辑**。 `kitchen_members` 记录拥有者和协作者，不用一个全局“是主人”标志判权限。管理员可代录草稿；邀请码区分新建、认领、加入，关联目标和权限，有效期、一次性使用。采用经审阅的认证库、服务端会话及服务端角色检查，不信任 localStorage 中的身份。保留重要变更的操作者与时间。
3. **预约**。 `availability_slots` 和 `bookings` 分开。游客发申请，主人确认，完成后进入评价；取消或拒绝不进入评价。容量按厨房实际接待规则定义，确认与扣容量放进同一事务；测试同时确认两笔请求不超订。第一阶段不接支付。
4. **评价**。 `reviews` 绑定已完成的 `booking_id`，数据库唯一约束防重复，发评人必须是该预约的游客。公开总分和真实评价数。主人可回应或举报，不能删除对自己不利的评价。公开图片与私有原件分开，过敏与安全事件不靠星级判断。

最先写 **公开厨房列表和详情**，验证实际数据库里的六家示例数据能替换前端 fixtures；然后做一次「管理员录入 → 主人认领 → 发布」闭环。对生产数据的上传、域名、运行地区和登录方式都等环境决策确认；若用中国大陆节点，另核查备案与现场移动网络可达性。

## 一手资料
- 原生动效与偏好：[Motion JavaScript animate](https://motion.dev/docs/animate)；[MDN prefers-reduced-motion](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-motion)
- 后端候选：[Next.js Route Handlers](https://nextjs.org/docs/app/getting-started/route-handlers)；[Next.js authentication](https://nextjs.org/docs/app/guides/authentication)
- 数据约束：[PostgreSQL constraints](https://www.postgresql.org/docs/current/ddl-constraints.html)；[Prisma transactions](https://www.prisma.io/docs/orm/prisma-client/queries/transactions)
