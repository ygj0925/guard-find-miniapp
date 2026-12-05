# 泊之湾小程序 3D 设计

「湾湾」是一滴住在蓝色屋檐下的小水滴，手里拿着一把金色钥匙。首页用它标识品牌和服务入口，登录页用它作为主插画。冰蓝背景、深海军蓝标题、半透明白色卡片和圆润的 3D 图标沿用「我的」页的视觉语言。

## 原型

| 页面 | 设计图 |
| --- | --- |
| 首页和房源筛选入口 | [首页](prototypes/01-home.png) |
| 看房预约和预约记录 | [预约](prototypes/02-bookings.png) |
| 业务通知入口和会话列表 | [消息](prototypes/03-messages.png) |
| 手机号授权及协议确认 | [登录](prototypes/04-login.png) |
| 城市搜索、定位和地图找房 | [选城与地图](prototypes/05-city-and-map.png) |
| 房源详情、预约详情和租约列表 | [房源与预约详情](prototypes/06-secondary.png) |
| 业务通知、聊天和个人资料 | [消息与资料详情](prototypes/07-secondary-services.png) |
| 租期、签约和实名认证 | [租约流程](prototypes/08-lease-flow.png) |
| 收藏与浏览记录、管家工作台、房源编辑 | [房源管理](prototypes/09-property-management.png) |
| 活动、客服、协议与隐私政策 | [服务与协议](prototypes/10-services-and-legal.png) |

原型中的姓名、金额和记录用于展示版式。小程序的房源、预约、聊天和租约均从现有接口读取，保留各自的空态和权限检查。

## 素材

小程序从 OSS 的 `assats/3d/` 加载这七张 PNG，地址统一定义在 [rentalArt.ts](../../src/utils/rentalArt.ts)。透明原图保存在 [assets](assets)，便于后续替换或重新上传。

| 文件 | 生成描述 |
| --- | --- |
| [湾湾](assets/wanwan.png) | 海蓝色陶瓷水滴，浅蓝屋檐，金色钥匙 |
| [预约](assets/calendar.png) | 带蓝紫色勾选标识的 3D 周历与小钥匙 |
| [消息](assets/chat.png) | 珠光蓝与紫色的立体对话泡泡 |
| [定位](assets/location.png) | 冰蓝色立体地图定位针与折叠地图 |
| [楼宇](assets/building.png) | 蓝白公寓、绿树与金色钥匙 |
| [通知](assets/notice.png) | 带橙红提示点的金色立体铃铛 |
| [合同](assets/contract.png) | 白蓝租赁文件和带金属光泽的签字笔 |

首页使用已确认的蓝色曲线背景，「我的」使用楼宇背景。旧版首页与登录的未使用图片保存在 [previous-art](previous-art)，供后续设计查阅。

## 手机号快捷登录

微信小程序在用户勾选协议并主动授权后获取手机号凭证，配合 `uni.login` 的会话凭证提交到 `POST /miniapp/auth/login`。Java 服务向微信校验两份凭证，按原有 OpenID 找到或创建账号，并把微信验证的号码写入现有手机号字段。客户端完成发布中的协议记录后保存登录态。

小程序与 Java 接口需要配套运行。手机号真实授权需要该 AppID 已开通微信手机号验证能力，并使用具备授权条件的微信账号和设备验证。
