---
title: OPPO Find X9 Pro（ColorOS 17）免 Root 精简、安装器限制与耗电排查记录
date: 2027-01-01 15:50:00
categories: 开发
tags:
  - OPPO
  - ColorOS 17
  - Android
  - ADB
  - 精简
  - 耗电排查
description: 记录 OPPO Find X9 Pro（ColorOS 17 / Android 17）免 Root 环境下实际执行的 ADB 精简清单与恢复命令、系统安装器与冻结保护机制实测，以及基于 batterystats 的耗电排查结果。
draft: false
---

这篇文章完整记录了一次针对 **OPPO Find X9 Pro（PLG110 国行，ColorOS 17.0.2.301 / Android 17）** 的免 Root 折腾过程：包含对手机实际做过的所有改动、一键恢复命令、ColorOS 17 在安装器与精简权限上的底层机制实测，以及基于 `dumpsys batterystats` 的详细耗电分析。

所有操作均在**不 Root、不解锁 Bootloader、保留应用分身（用户 999）**的前提下完成，且只作用于主用户（`--user 0`）。

## 一、本次对手机实际执行的全部改动

### 1. 通过 ADB 禁用的 7 个预装组件

使用 `adb shell pm disable-user --user 0 <包名>` 执行（状态变为 `enabled=3`，重启后持久生效）：

| 包名 | 对应组件 | 处理原因 |
| --- | --- | --- |
| `com.oplus.appdetail` | 应用安装安全详情壳 | 安装 APK 时弹出「个人信息收集提醒」「开发者身份未验证」以及应用商店导流，且会在安装时联网上报应用与来源信息 |
| `com.oplus.framework.network.drs` | 系统性能与体验改进 | 后台数据采集上报服务，耗电统计中 19 小时触发 60 次后台任务、39 次 `drs:upload` 唤醒锁，纯电池耗电 4.64 mAh |
| `com.oplus.upgradeguide` | 升级指南 | 系统升级说明入口，日常无用 |
| `com.coloros.operationManual` | 帮助与反馈 | 系统内置说明书与反馈入口 |
| `com.coloros.childrenspace` | 儿童模式 | 未使用 |
| `com.oplus.omoji` | Omoji | 虚拟形象组件，未使用 |
| `com.oppo.instant.local.service` | 快应用本地辅助服务 | 配合快应用框架运行，一并禁用 |

### 2. 通过 ADB 暂停的 3 个受保护组件

这 3 个系统包在 Manifest 中带有 `ForbidDisabled` 保护，ColorOS 17 会直接拦截 `pm uninstall --user 0` 和 `pm disable-user --user 0`，因此改用 `adb shell pm suspend --user 0 <包名>` 处理（状态变为 `suspended=true`，持久化写入 `package-restrictions.xml`，重启后保持暂停）：

| 包名 | 对应组件 | 处理原因 |
| --- | --- | --- |
| `com.heytap.pictorial` | 乐划锁屏 | 锁屏画报推荐与广告内容 |
| `com.nearme.instant.platform` | 快应用服务框架 | 防止跳转拉起快应用，19 小时内纯电池耗电约 1.00 mAh |
| `com.opos.ads` | 智能推荐服务 | 系统内置广告与商业推荐组件 |

### 3. 手动调整与明确保留项

- **壁纸已手动切回原生静态壁纸**：此前桌面和锁屏表面看像静态图，但 `dumpsys wallpaper` 实测绑定的是 `com.heytap.colorfulengine/.wallpaper.service.ColorfulWallpaperService`（`SET_LIVE` 动态壁纸模式），19 小时内纯电池耗电高达 20.26 mAh（其中视频解码占 17.4 mAh）。手动重设为普通静态图片壁纸后，系统已切回原生 `com.android.systemui/.wallpapers.ImageWallpaper`（`SET_STATIC`），多彩引擎不再有任何活跃服务绑定。
- **OPPO 自带浏览器（`com.heytap.browser`）**：测试期间曾暂停，随后已通过 `pm unsuspend --user 0 com.heytap.browser` 恢复正常（`suspended=false, enabled=0`）。
- **手机管家（`com.coloros.phonemanager`）**：保持启用，未做修改。
- **应用分身空间（用户 999 / 微信分身）**：全程未触碰任何数据与状态。
- **系统设置项（`settings`）**：未通过 ADB 修改任何开关。
- **历史已禁用项（本次操作前即处于禁用状态）**：`com.oplus.statistics.rom`、`com.oplus.logtrial`、`com.oplus.customize.coreapp`、`com.debug.loggerui`、`com.mediatek.gnssdebugreport`、`com.google.android.projection.gearhead`、`com.android.virtualization.terminal`。

### 4. 一键恢复命令

如果后续系统更新或使用中需要还原本次所有 ADB 改动，连接电脑执行以下命令即可无损恢复：

```bash
# 恢复本次禁用的 7 个组件
for pkg in \
  com.oplus.appdetail \
  com.oplus.framework.network.drs \
  com.oplus.upgradeguide \
  com.coloros.operationManual \
  com.coloros.childrenspace \
  com.oplus.omoji \
  com.oppo.instant.local.service; do
  adb shell pm enable --user 0 "$pkg"
done

# 恢复本次暂停的 3 个组件
for pkg in \
  com.heytap.pictorial \
  com.nearme.instant.platform \
  com.opos.ads; do
  adb shell pm unsuspend --user 0 "$pkg"
done
```

## 二、ColorOS 17 底层机制实测记录

在动手精简前，拉取了系统框架（`services.jar`、`oplus-services.jar`）以及原生安装器、安全详情壳和手机管家的 APK 做了只读分析，几个关键结论记录如下：

### 1. 为什么免 Root 很难彻底替换 OPPO 安装器

- **Device Owner 激活被分身和账号拦截**：Android 原生 `DevicePolicyManagerService` 在激活 Dhizuku 等 Device Owner 时，会校验整机用户数和已登录账号。手机开启微信分身后存在 `UserInfo{999:MultiApp}`（`CLONE` 类型），即便指定 `--user 0` 也无法绕过多用户检查。
- **默认安装器在系统配置层被强绑定**：`/my_region/etc/extension/default_app_list.xml` 中为 `com.android.packageinstaller`（实际 APK 为 `/system_ext/priv-app/OppoPackageInstaller/OppoPackageInstaller.apk`）配置了 `role="installer" category="force"`，系统会在 `PreferredActivityHelper` 之前强制拦截安装意图。

### 2. 安装 APK 时三个烦人步骤分别归谁管

日常点开本地 APK 时，系统会依次触发：

1. 「个人信息将会被第三方收集」弹窗
2. 安装前安全扫描
3. 「开发者身份未验证」确认弹窗

实测拆解结果：

- 第 1 步与第 3 步来自 **`com.oplus.appdetail`**，禁用该包后这两个弹窗和商店导流会直接消失。
- 第 2 步的安全扫描由手机管家中的 **`com.coloros.phonemanager/com.oplus.phonemanager.virusdetect.service.AutoTestScanApksService`**（监听 `oplus.intent.action.CHECK_APK_VIRUS`）负责。由于 ADB Shell 无权单独禁用系统应用内的单个 Service 组件，且保留手机管家用于日常清理，这一步最终选择保留。

### 3. ColorOS 17 对免 Root 精简的权限边界

| ADB 操作 | ColorOS 17 实测结果 | 原因 |
| --- | --- | --- |
| `pm uninstall --user 0 <系统包>` | 失败 | 返回 `only root can delete system app for a particular user` |
| `pm disable-user --user 0 <带保护的系统包>` | 被静默还原为 `default` | `OplusForbidHideOrDisableManager.isPackageForbidDisabled` 拦截 Manifest 中声明 `ForbidDisabled` 的包 |
| `pm suspend --user 0 <系统包>` | **成功且重启持久生效** | 仅检查 `ForbidSuspend`，乐划锁屏、快应用、系统广告等均未加该标记，状态写入 `package-restrictions.xml` |
| `cmd appops set` | 失败 | 开发者选项未开启「禁止权限监控」时，UID 2000 缺少 `MANAGE_APP_OPS_MODES` 权限 |
| `am set-standby-bucket restricted` | 对豁免系统包无效 | 系统白名单应用始终维持 `EXEMPTED (5)` |

## 三、耗电深度排查结果

采集了设备**上次充满电至排查时刻（19 小时 44 分钟，亮屏 6h32m、灭屏 13h11m，总估算放电 4982 mAh）**的完整 `dumpsys batterystats --charged` 数据，并关联用户 0 / 用户 999 包名与亮灭屏、充放电状态做了归因。

### 1. 整机耗电大盘

| 类别 | 数量 | 估算总耗电 | 说明 |
| --- | ---: | ---: | --- |
| 用户自装第三方 App | 51 个 | 2233.8 mAh | 亮屏 1890.4 + 灭屏 244.4，微信与王者荣耀合计超过 1523 mAh |
| 系统底层与核心组件 | 48 个 | 1274.7 mAh | 含内核、`system_server`、`surfaceflinger`、桌面、系统 UI、相机、相册等 |
| OPPO 预装功能与后台组件 | 84 个 | 116.7 mAh | **纯电池耗电仅 83.2 mAh**（亮屏 46.4 + 灭屏 36.8），其余约 33.5 mAh 为充电时运行，仅占 7500 mAh 电池约 1.1% |
| Google 服务框架 | 2 个 | 15.6 mAh | `gms` + Play 商店，纯电池耗电 14.2 mAh |

### 2. 重点 OPPO 预装组件耗电明细（按纯电池耗电排序）

需要特别区分**纯电池耗电**与**插电充电时耗电**——很多 AI 或扫描类服务看起来总耗电靠前，但实际上大部分是在充电空闲时执行的：

| 组件（包名） | 用途 | 纯电池耗电（亮 + 灭） | 充电时耗电 | 后台特征 |
| --- | --- | ---: | ---: | --- |
| 多彩引擎（`com.heytap.colorfulengine`） | 动态/灵感壁纸引擎 | **20.26 mAh**（8.32 + 11.94） | 4.52 mAh | 视频解码 17.4 mAh，已通过换回静态壁纸解决 |
| 场景感知引擎（`com.oplus.metis`） | 场景触发与上下文感知 | **6.95 mAh**（3.39 + 3.56） | 0.89 mAh | CPU 136s，Wi-Fi ↓732KB ↑217KB |
| 游戏助手（`com.oplus.games`） | 游戏工具箱 | **6.76 mAh**（6.39 + 0.37） | 0.11 mAh | 玩游戏时前台伴随，灭屏几乎不耗电 |
| 系统体验改进（`com.oplus.framework.network.drs`） | 体验数据上报（已禁用） | **4.64 mAh**（2.80 + 1.84） | 0.68 mAh | 60 次后台任务，39 次唤醒锁，上传 1.54MB |
| 智慧数据平台（`com.oplus.dmp`） | 本机索引与 AI 记忆库 | **4.34 mAh**（2.62 + 1.72） | 2.83 mAh | 41 次后台任务，支撑桌面搜索索引 |
| 潘塔纳尔中枢（`com.oplus.pantanal.ums`） | 流体云 / 小布建议 | **3.93 mAh**（2.23 + 1.70） | 0.87 mAh | CPU 67s，Wi-Fi ↓1.28MB ↑338KB |
| 智慧大脑（`com.oplus.deepthinker`） | 习惯学习与事件中枢 | **3.77 mAh**（1.88 + 1.89） | 1.42 mAh | CPU 93s，含通知监听服务 |
| 软件商店（`com.heytap.market`） | 官方应用商店 | **3.45 mAh**（2.67 + 0.78） | 0.38 mAh | Wi-Fi ↓5.45MB ↑1.95MB |
| 设备互联（`com.heytap.accessory`） | 耳机/穿戴/跨屏互联 | **3.30 mAh**（1.82 + 1.48） | 0.36 mAh | CPU 93s |
| 游戏稳帧（`com.oplus.cosa`） | HyperBoost 游戏调度 | **2.83 mAh**（2.49 + 0.34） | 0.07 mAh | 亮屏游戏伴随 |
| 端侧 AI 底座（`com.oplus.aiunit`） | 本地 AI 推理公共引擎 | **2.41 mAh**（1.36 + 1.05） | **9.66 mAh** | 近 80% 在充电时跑；被相册、壁纸、密码本、手机管家等 7 个系统件实时绑定 |
| 密码本（`com.coloros.codebook`） | 自动填充密码 | **2.05 mAh**（1.61 + 0.43） | 0.16 mAh | 亮屏填充密码时消耗为主 |
| 全局搜索（`com.heytap.quicksearchbox`） | 桌面上拉/抽屉搜应用 | **1.91 mAh**（0.90 + 1.01） | 0.12 mAh | 桌面上拉搜应用依赖它，保留 |
| 天气服务（`com.coloros.weather.service`） | 后台定时更新天气 | **1.84 mAh**（0.99 + 0.85） | 0.22 mAh | Wi-Fi ↓1.47MB ↑576KB |
| 速览（`com.coloros.assistantscreen`） | 桌面负一屏 | **1.47 mAh**（0.61 + 0.86） | 0.85 mAh | 可在系统设置关闭 |
| 智能侧边栏（`com.coloros.smartsidebar`） | 侧滑浮窗栏 | **1.35 mAh**（0.70 + 0.65） | 0.09 mAh | 可在系统设置关闭 |
| 小布助手（`com.heytap.speechassist`） | 语音助手 | **1.33 mAh**（0.32 + 1.01） | 0.04 mAh | 持锁 95s（`UploadJobScheduler`），前台服务挂了 4 小时 |
| 小布识屏（`com.coloros.accessibilityassistant`） | 屏幕内容识别 | **1.02 mAh**（0.47 + 0.56） | 0.08 mAh | 可在系统设置关闭 |
| 手机管家（`com.coloros.phonemanager`） | 安全清理与病毒扫描 | **0.31 mAh**（0.14 + 0.17） | **6.51 mAh** | 95% 以上在插电充电时运行，平时几乎不耗电池 |

另外两个细节点：

- **四个 AI / 智慧底座不建议强行禁用**：`com.oplus.aiunit`（本地模型引擎）、`com.oplus.deepthinker`（习惯学习与事件中枢）、`com.oplus.dmp`（本机索引与 AI 档案）、`com.oplus.metis`（场景感知触发器）与相册、壁纸、密码本、手机管家、桌面上拉搜索耦合较深，实测 `aiunit` 同时被 7 个系统应用绑定，且纯电池耗电极低，没必要冒异常风险去禁用。
- **欢太推送（`com.heytap.mcs`）**挂在系统共享进程 `uid=1000` 下，19 小时内触发了 287 次唤醒闹钟与 139 秒 CPU，但它是国产应用离线推送的系统级通道，同样不建议动。
- **AI 闪记 / 自动记账服务（`com.oplus.gleanerservice`）**纯电池仅耗 0.63 mAh，但在后台通过 Wi-Fi 下载了 33.11 MB 数据。

### 3. 真正拖累灭屏续航的问题与建议关闭的系统开关

从实际数据看，真正影响灭屏待机表现的并不是 OPPO 预装件，而是下面几类情况：

1. **微博与微信音频唤醒锁（`AudioMix`）长时间卡死未释放**：在 13h11m 的灭屏期内，微博的 `AudioMix` 锁持续挂起 13 小时 11 分钟，微信也挂了 11 小时 24 分钟，直接阻碍 CPU 深度休眠。强行停止对应应用或重启手机可立即释放。
2. **Google 框架后台活动**：`com.google.android.gms` 持有 Wi-Fi 组播锁（`WiFi Multicast Wakelock`）长达 6 小时 30 分钟（拉高整机 Wi-Fi 活跃率至 94.5%）；Play 商店灭屏偷电 5.70 mAh、后台下载 556 MB 应用更新。建议关闭附近设备扫描，并将 Play 商店改为手动更新应用。
3. **第三方 App 后台唤醒**：代理工具 `moe.nb4a` 灭屏耗电 14.1 mAh，因状态栏网速通知触发 10,236 次通知唤醒锁；QQ（灭屏 25.0 mAh）、小红书（灭屏 15.7 mAh）、优酷（灭屏 8.65 mAh）等非即时通讯应用建议在系统电池管理中限制后台活动。
4. **可直接在系统设置关闭的冗余开关**（无需 ADB）：
   - 位置服务 → 关闭「WLAN 扫描」和「蓝牙扫描」（当前均开启）
   - AI → 小布记忆 / AI 闪记 → 关闭不需要的读屏采集与自动记账
   - AI → 小布助手 / 小布识屏 → 关闭语音唤醒、小布识屏与智能侧边栏
   - 桌面与锁屏 → 关闭「速览（负一屏）」

## 小结

在 ColorOS 17 免 Root 环境下，最稳妥的优化思路是**精准处理骚扰与上报源，而不是盲目大面积禁用系统组件**：

- 禁用 `com.oplus.appdetail` 和 `com.oplus.framework.network.drs`，加上 `pm suspend` 暂停乐划锁屏、快应用和系统广告，就能在零副作用的前提下解决安装隐私弹窗、广告推荐和后台数据上报。
- 耗电优化的收益大头在**把灵感动态壁纸切回原生静态壁纸**、**清理异常持锁的第三方 App（如卡死的 `AudioMix` 与高频网速通知）**以及**关闭位置扫描和 Play 商店自动更新**，远比强拆底层智慧框架更安全有效。
