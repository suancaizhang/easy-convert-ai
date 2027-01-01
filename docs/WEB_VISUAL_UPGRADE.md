# Web 视觉升级：未完成项与已知缺陷

> 更新于 2027-01-01。本文记录 `web/` 端「纸墨」设计系统重构（两轮）之后的**真实状态**：哪些已验证、哪些代码已改但尚未实际渲染检查、哪些已知有缺陷、哪些无法在本机验证。接手者请先读 §3 和 §6。

## 1. 这次做了什么（概要）

- **设计系统**：`web/src/app/globals.css` 定义全部令牌——纸色底（`--surface-page #f4f2ec`）、墨青品牌色（`--brand #1f3d3b`）、琥珀强调色（`--accent #d9822b`，仅用于「AI 时刻」）、暖褐阴影（不用纯黑）、纸纹 `.paper-grain`、统一 `:focus-visible`、自定义滑杆 `.range-input`；`web/tailwind.config.ts` 负责映射。
- **字体**：经 npm 包自托管（`@fontsource-variable/*`：Inter 界面、Newsreader 拉丁衬线 / 字标、Anuphan + Noto Serif Thai 泰文、Noto Serif SC 中文衬线标题），按语言设置 `--font-content`。`web/scripts/gen-font-css.mjs` 从字体包生成 `web/src/fonts/*.css`（剔除 Fontsource 的 `extra` 兜底分片），回退度量的 `@font-face` 写在 `globals.css`。不用 `next/font/google`：它会在构建期向 Google Fonts 发起上百个请求，CI 与镜像构建都因此失败过（release-check run 53089518407）。原先 `public/fonts/Luo-Regular.woff2` 只有 1129 字的子集（「驱」「册」等常用字会回退到系统宋体），已删除。
- **基础组件**（`web/src/components/ui/`）：`ToolGlyph`（12 个手绘 SVG 工具图标：狗耳 = PDF 身份，源→目标语法）、`Logo`、`Button`、`Dropzone` / `FileChip`、`Form`（Field / TextInput / ChoiceButton / SegmentedChoice / RangeInput）、`LocaleMenu`（自定义列表框替代原生 select）、`SiteNav`、`SiteFooter`、`HeroSheets`、`AuthShell`。
- **页面**：首页、转换、登录、注册、历史、7 个工具页全部迁移；`ToolPageLayout` 统一 空闲 / 上传 / 排队 / 处理中 / 完成 / 错误 六态；favicon `src/app/icon.svg`。
- **i18n**：7 种语言（zh-CN / en / id / vi / th / fil / ms）补齐新键，中文标点规范化。
- **流程**：第一轮完成后由独立子代理做盲审（评分 5.5/10），第二轮针对其 P0 / P1 / P2 项修复。

## 2. 已实际验证

| 项目 | 方式 | 结果 |
|---|---|---|
| `npx tsc --noEmit` | 本机 | 通过 |
| `npx vitest run` | 本机 | 13 个文件 42 个用例通过 |
| `npx next build` | 本机（先停掉 dev server） | 通过，17 个路由全部静态生成 |
| `npx next build`，代理指向死端口 | 本机 | 通过，日志里零抓取 / 零重试；产物 118 个字体文件共 6.16MB，无 `extra` 分片、无 Google URL |
| 生产服务器（`next start`）zh / en 首页 | 内置浏览器 | `h1` 计算字体栈分别为 `"Noto Serif SC Variable"…` / `"Newsreader Variable"…`，字体真实加载，排版与评审时一致 |
| 首页（zh-CN，1440）格式转换 / PDF 工具箱两个 Tab | 内置浏览器截图 | 第二轮改回竖排卡片后已复核：网格填满、无空洞、描述单行 |
| 第一轮全量矩阵：12 页面 × 六态 × zh / en / th / vi × 1440 / 820 / 390 | 内置浏览器截图 + mock API | 第一轮时通过；**第二轮改动后大部分未重新截图**（见 §3） |

## 3. 待验证（代码已改，尚未实际渲染检查）

按优先级：

1. **移动端 390px 合并列表**：两行网格（文件名一行，类型 / 大小 + 上移 / 下移 / 删除按钮第二行）——截图动作被中断，未确认换行是否正确、长文件名是否截断。
2. **处理中指示器**：新的 `ScanningSheet`（扫描带动画 `animate-scan`，SVG 用户单位 -8px → 32px）——未看实际动画节奏与裁剪范围。
3. **错误态**：衬线标题 + `role="alert"` 的原因分行——未看长错误文案（如后端返回整段英文异常）是否会撑破卡片。
4. **完成态**：「继续转换」改为带 ArrowRight 的下划线文字链接——未看它与下载 / 预览两个按钮的对齐。
5. **历史页**：`Intl.DateTimeFormat` 日期（MM-DD HH:mm）、已过期行 `bg-well/30` + 空心点徽章、确认删除行的危险色背景。
6. **登录 / 注册卡片**：新副标题「继续使用 Easy Convert AI」。
7. **EN / TH / VI 首页 hero**：切换 Noto Serif SC、标题字重保持 400 之后的观感——审查方建议 en / th 用 500，暂未采纳，**需要看图再定**。
8. **820px 平板**：首页 hero 双栏、卡片 3 列 + 宽卡跨列。
9. **PDF 预览**工具栏（图标按钮 + 等宽数字）与 docx 预览页样式。
10. **`LocaleMenu` 下拉展开态**：定位、键盘上下 / Escape——只验证了收起态。
11. **390px 首页卡片**：改回竖排紧凑布局后未在移动端复核。

## 4. 已知缺陷与未解决项

### 4.1 范围外、未动

- **小程序**：仍是 Ant 蓝 / Taro 默认样式，与 Web 的墨青品牌色不一致；本机未装微信开发者工具，无法验证。
- **promo 宣传片 / marketing 素材**：未同步新品牌色。
- **后端与 worker**：未改。工作区另有 6 处 Windows 本地开发改动（`.env.example`、`api/app/config.py`、`api/app/retention.py`、`api/app/routers/documents.py`、`worker/worker/converters/office_pdf.py`、`worker/tests/test_office_release.py`），与本次无关，未提交。

### 4.2 设计上有意不做 / 暂缓

- 水印位置只提供 5 个（居中 + 四角）：API 不支持 3×3。
- 深色模式：无。「纸墨」只有纸色一套，未适配 `prefers-color-scheme: dark`。
- 打印样式：无。
- 英文 / 泰文标题字重：审查建议 500，目前统一 400（等 §3 第 7 项看图后定）。

### 4.3 技术风险

- **字体不再预载**：`next/font` 原本会预载 Inter / Newsreader 的拉丁分片，Fontsource 不会，字体请求要等 CSS 解析后才发出。回退度量保证了不跳动，但交换时刻晚约一个往返。可用 `ReactDOM.preload` 补回。
- **英文页也在下载中文分片**：服务端默认渲染中文，客户端再切到英文，中文首屏已触发思源宋体分片的请求（实测英文首页加载了 7 片）。要按请求语言做 SSR，或在首帧前切换语言，才能省掉。
- **中文衬线首屏**：Noto Serif SC `preload: false` + `display: "swap"`，慢网下标题可能先闪一下系统宋体。
- **纸纹层**：`.paper-grain` 用 feTurbulence 数据 URI 的固定全屏层，低端设备未做性能 profiling。
- **无障碍**：补了 aria 标签与 `:focus-visible`，但未做读屏实测、未跑 axe。
- **减少动态**：全局处理了 `prefers-reduced-motion`，逐个动画未实测。

## 5. 无法在本机验证的部分

- **浏览器**：只验证了 Chromium（ZCode 内置浏览器）；Safari / Firefox 未测，自定义滑杆的 `-webkit-` 前缀、`text-wrap: balance` 在旧浏览器的降级未看。
- **真机**：无 iOS / Android 真机；触摸态、输入法弹出后的布局未测。
- **真实后端**：所有上传 / 进度 / 完成 / 错误状态都用 mock `fetch` / `XMLHttpRequest` 驱动，真实 API 的进度节奏、取消、过期表现未实际看到。
- **悬停 / 按下 / 聚焦态**：通过检查 CSS 确认，未逐个截图。
- **文件选择**：内置浏览器不能真实选择文件，用 `DataTransfer` 注入 `File`，未走真实文件选择对话框。

## 6. 如何继续

```bash
cd web
npx next dev -H 127.0.0.1 -p 3000      # 开发预览
npx tsc --noEmit && npx vitest run     # 提交前必过
npx next build                          # 生产构建：必须先停掉 dev server，否则 dev 会 500
npm run fonts:gen                       # 升级 @fontsource-variable/* 后重新生成 src/fonts/*.css
```

- **截图存档**：`.scratch/visual-review/`（已 gitignore，仅本机；25 张全屏 + 13 张 2x 裁切，未按轮次整理）。
- **复现各状态**：内置浏览器注入 `File`（`DataTransfer` + `change` 事件）；mock `/api/*` 的 `fetch` / `XMLHttpRequest` 驱动 上传中 / 排队 / 处理中 / 完成 / 错误；登录态通过 mock `/api/auth/login` + `/api/auth/me`。
- **建议顺序**：先做 §3 的 1–5（核心流程的状态），再做 6–11（多语言 / 响应式），最后处理 §4.3 的 Google Fonts 构建风险。
