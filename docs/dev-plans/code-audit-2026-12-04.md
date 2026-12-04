# 全项目代码审查与修复：2026-12-04

目标：按「性能、删减、边界条件、技术方案、整体打磨」五个角度审查全部源码，只修复已确认的问题，并逐项验证。

前置：2026-11-21 已完成首屏性能、水合、Logo、GA 等优化（见 performance-fixes-2026-11-21.md），本轮不重复。

状态：代码已在本地完成并验证，**未提交、未部署**。

## 已修复（均先复现再修）

- [x] **P0 日期按构建机时区解析**：velite `s.isodate()` 随构建机时区变化。线上 `date: 2026-09-08 23:06:00` 显示为 9 月 9 日，动态时间偏 8 小时。改为按 `siteInfo.timeZone` 解析（支持夏令时、半小时时区）；`groupByYear`、文章页「更新于」同样改为站点时区。
- [x] **P0 动态 MDX 编译失败后页面崩溃**：`"compile error"` 字符串被 `new Function` 执行。改为编译失败时按纯 Markdown 重新编译。
- [x] **P1 站内搜索输入 `(` 等字符崩溃**：高亮正则转义，并改用 split 的奇偶位判断（原 `g` 标志的 `test()` 会漏标）。
- [x] **P1 文章间跳转后目录高亮失效**：按文章重新测量标题位置。
- [x] **P1 动态标签提取与渲染不一致**：侧栏与正文共用同一正则，跳过代码，去重。
- [x] **P1 分类栏滚轮拦截整页滚动**：监听移到分类栏自身，仅在可横向滚动时接管。
- [x] **P2 文章页数据重复**：loader 只返回页面所需字段。
- [x] **P2 节流丢弃最后一次调用**：改为带尾调用的节流，卸载时取消。
- [x] **P2 动态无限滚动向上加载越界**：起点小于 0 时截断，不再丢失最前几条。
- [x] **P2 相同 id 的动态导致列表残留旧卡片**：VirtualList 改用列表位置作 key（模拟数据测试中发现）。
- [x] **P2 `10:30`、`http://…` 被当成字段语法**：只认已知字段名。
- [x] **P2 搜索初始化竞态 / 索引下载失败后无法重试**。
- [x] **P2 搜索时整页跳回顶部**（每次输入都 `scrollTo(0)`）。
- [x] **P2 文章关键词 `keywords` 从未被搜索**（数组字段被跳过）。
- [x] **P2 纯图片动态显示多余的 `0`**；**搜索结果链接截断含 `.` 的 slug**。
- [x] **P3** `writeJson` 写入失败不再静默；主题内联脚本兼容禁用 localStorage；`Untagged` 计数与筛选一致。
- [x] 动态筛选的懒加载 chunk 不再包含 `react-dom/server`（`toHTML` 移入 rss.ts）。

## 已删除

- [x] 未引用的模块：`use-mdx.tsx`、`MemoSkeleton.tsx`、`posts.common.ts`、`lib/fs/observer.ts` 及类型、`lib/search/stopwords/`、`utils/type-utils.ts`、`rehype-tag.ts`、`rehype/hast-util/`、`flatsplit`、`TwoColLayout`、`useScrollTop`、`useMouseCoor`、`getStat/getLastModTime`、posts DB 的 `slugs/getBySlug`。
- [x] `lib/md-length.ts` 及其测试（仅被测试引用，且有模块级 `console.log`）。
- [x] 调试路由 `/test/:slug` 与预渲染 `/test/a`。
- [x] 搜索引擎的流式通知与每条数据一个 Promise 的包装。

## 验证结果

- [x] `bun run typecheck` 通过；`bun run test` 33 项通过，UTC / 上海 / 洛杉矶时区均通过。
- [x] velite 在 UTC / 上海 / 洛杉矶构建机时区下输出的日期完全一致。
- [x] 生产构建（与 HEAD 在独立 worktree 中构建对比，均为 220 篇文章）：

| 项目 | 修改前 | 修改后 | 变化 |
| --- | ---: | ---: | ---: |
| 文章页 HTML（220 个，gzip） | 5,747,021 B | 4,784,253 B | −16.8% |
| 文章 `.data`（站内跳转，gzip） | 2,499,940 B | 1,859,032 B | −25.6% |
| `/posts/16F/` HTML（原始） | 165,515 B | 119,533 B | −27.8% |
| 动态筛选懒加载 chunk | 403,999 B | 216,032 B | −46.5% |
| 首页 / 文章 / 动态首屏 JS（gzip） | — | — | 均略减，无回退 |
| 单次搜索（220 篇真实索引） | 2.52 ms | 0.18 ms | 约 14 倍 |
| `app` `lib` `utils` 的 TS/TSX 行数 | 7,085 | 5,957 | −16% |

- [x] Chrome（puppeteer-core）三个时区回归：日期、搜索 `(`、目录高亮、分类栏滚轮、动态时间，修改前均复现问题，修改后通过，无控制台错误和水合错误。
- [x] 45 条模拟动态：滚到底再回顶部，修改前最新 5 条无法加载、顶部空白 1243px；修改后恢复正常。重复 id 场景同样通过。

## 加载提速（第二轮）

参考 https://liudon.com/posts/hugo-blog-prefetch-practice/ ，目标是文章点开即现。

- [x] `app/components/common/Prefetch.tsx`：站内跳转只请求 `.data` 和路由 JS，所以用 `<PrefetchPageLinks>` 而不是 Speculation Rules。悬停 65ms、触摸或聚焦时预取；load + 空闲后预取可视区域链接（停留 150ms，每 300ms 两条，每页上限 24 条）。省流量和 2G 不预取。
- [x] `public/_headers`：`/assets/*` 设为 immutable；`/*.data` 加 `stale-while-revalidate=300`，否则预取的数据点击时仍要回源验证。
- [x] Cloudflare Speed Brain 对带 `Sec-Purpose: prefetch` 的未缓存请求返回 503，已在后台关闭（线上验证返回 200）。
- [x] 首页、文章目录、分类时间线、关于页的 CSS 并入根 CSS，首次站内跳转不再等路由 CSS。
- [x] `bottomFadeIn` 只做位移不改透明度：从透明开始时，Chrome 在水合前不把预渲染内容计为 LCP。

本地模拟 Cloudflare 响应头，点击到正文出现（三篇文章）：

| 场景 | 修改前 (ms) | 修改后 (ms) |
| --- | --- | --- |
| 手机（4 倍 CPU 降速），RTT 300ms | 798 / 497 / 469 | 155 / 97 / 100 |
| 手机（4 倍 CPU 降速），RTT 150ms | 517 / 357 / 324 | 166 / 117 / 110 |
| 桌面，RTT 300ms | 733 / 450 / 436 | 64 / 31 / 41 |
| 桌面，RTT 150ms | 408 / 316 / 283 | 51 / 51 / 45 |

Lighthouse 手机模式首屏：首页 95 分、LCP 2957ms → 100 分、903ms；文章页 LCP 1053 → 902ms。

## 未处理 / 待决定

- [ ] 提交与部署。部署后所有文章、动态的显示时间会变为 frontmatter 写的时间（线上目前偏 8 小时）。
- [ ] MDX 运行时错误（如正文写 `{a}`）仍会让该页渲染失败；首屏页面会在构建时报错，筛选和后续分页不会。可考虑加错误边界。
- [ ] `Dockerfile` 引用 `package-lock.json`（项目使用 pnpm），`deploy.sh` 是模板原作者的路径，均不可用。
- [ ] 搜索索引排除 `draft` 文章，但 `draft` 的约定只是「不推送 RSS」。
- [ ] 分类名为 `all` 时与 `/categories/all` 冲突；动态正文代码块内的 `## ` 会被当作分条。

本地命令使用 bun（`bun run pre`、`bunx react-router build`、`bun run test`）。
