# Web 视觉升级 §3 前 5 项：实际渲染复核与修复清单

> 复核日期 2027-01-02 · 基线提交 `30f9c77`（`master`，与 `origin/master` 一致，工作区干净）
> 对照文档：[WEB_VISUAL_UPGRADE.md](WEB_VISUAL_UPGRADE.md) §3 的第 1–5 项
> 结论：**5 项中 3 项通过、2 项存在真实缺陷**；另发现 1 个影响面更大的系统性缺陷（Tailwind 透明度修饰符全部失效）。
> 更新（同日）：**P0-1、P0-2、P1-1、P2-2 已全部修复并复测，32/32 检查项通过**（基线 23/30），见 §4。

## 1. 复核方法

| 项目 | 取值 |
|---|---|
| 运行方式 | `npm ci --ignore-scripts` → `npm run build`（17 路由全部静态生成）→ `npx next start -H 127.0.0.1 -p 3000` |
| 渲染内核 | Chromium 156.0.8078.129（Playwright，`/usr/bin/chromium`） |
| 视口 | 390×844、`deviceScaleFactor=2`、`isMobile`、`hasTouch`；另取 1440 宽对照 |
| 语言 / 时区 | `localStorage.locale=zh-CN`；容器时区为 UTC（页面按浏览器本地时区渲染，属预期行为） |
| 数据来源 | 拦截 `**/api/**` 返回 mock：`auth/me`、`documents/upload`、`tasks/create`、`tasks/{id}/status`、`tasks/{id}/cancel`、`documents/history`、`DELETE documents/{id}` |
| 登录态 | `localStorage.token` + mock `/api/auth/me` |
| 产物 | 截图 31 张与 `metrics.json` 存于 `.scratch/visual-review/`（已 gitignore）；脚本 `render_states.py` 可重跑，修复前基线存于同目录 `before/` 与 `metrics.before.json` |

复核过程中两处**自测脚本的误判**需记录，避免后来者重复踩坑：判断「扫描带是否被裁到纸外」不能只看 `rect.getBoundingClientRect()`（带在纸外时该盒子本就在 SVG 视框之外），也不能用近似的「矩形 + 折角三角形」判据——它会把折角斜线下方（其实仍在纸面上）的高对比边缘误判为越界，实测误报 639 px。**唯一可靠的做法**是把纸张路径交给浏览器几何判定（`isPointInFill` 采样成像素掩码），再以「动画未启动态」截图为基线做逐帧像素差；详见 §4.3。

## 2. 结论汇总

| # | §3 复核项 | 结论 | 关键证据 |
|---|---|---|---|
| 1 | 390px 移动端合并列表（两行网格） | **通过** | 4 个列表项高度均为 90px；文件名行 y=482.8 / 按钮行 y=516.8，稳定两行；第二行 `scrollW=clientW=202` 未裁切；页面 `scrollWidth=390` 无横向溢出 |
| 2 | `ScanningSheet` 扫描动画 | **通过（节奏有瑕疵）** | transform 采样在 −7.7 ~ 32.0 用户单位间往返；8 帧像素差按精确纸面掩码判定**纸外像素 = 0**，裁剪正确；扫描带 y 覆盖 2.2→29.5 用户单位。但**每周期约 30.2%（≈453ms）纸面无扫描带**，见 P2-1 |
| 3 | 错误态长文案 | **通过**（P1-1 已修） | 带空格的长英文异常正常换行：`scrollW=clientW=322`、卡片高 564.8px；无空格长串（约 300 字符 trace id）修复后同样不溢出（页面 `scrollWidth=390`，卡片高 497px） |
| 4 | 完成态「继续转换」链接对齐 | **通过** | 下载按钮左右对称差 0px；文字链对称差 0px；与预览按钮间距 10px；箭头与文字垂直居中偏差 0.5px；命中高 28px |
| 5 | 历史页日期与过期徽章 | **通过**（P0-1、P0-2、P2-2 已修） | 过期行底色 `rgba(236,235,228,0.3)`；390px 下元信息与日期完整可见（行高 119px、`scrollW=clientW=268`）；日期格式 `01-02 03:32` 符合 `MM-DD HH:mm`；确认删除行正常（危险色按钮 `rgb(246,226,219)` / 文字 `rgb(166,61,42)`，删除闭环成功） |

## 3. 修复清单

### P0-1　系统性：Tailwind v3 下所有 `/<alpha>` 透明度修饰符静默失效（16 处）

- **状态：已修复**（按建议改法 a 实施，2027-01-02，见 §4 修复记录）。
- **现象**：`.next` 产物中 `bg-well\/30`、`bg-brand\/70`、`bg-well\/50`、`bg-well\/60`、`bg-error-bg\/50` 等规则**完全不存在**；对应元素计算样式为 `rgba(0, 0, 0, 0)`。
- **根因**：`web/tailwind.config.ts` 的颜色令牌是裸 CSS 变量（`well: "var(--surface-well)"`、`brand: { DEFAULT: "var(--brand)" }` 等）。Tailwind v3 无法为裸 `var()` 值合成 alpha 通道，因此 `bg-well/30` 这类类名既不报错也不生成 CSS。
- **实测影响（均可复现）**：

  | 位置 | 类名 | 可见后果 |
  |---|---|---|
  | `components/ToolPageLayout.tsx:176` | `bg-brand/70` | **排队中滑动进度条不可见**，轨道全空（截图 `s2-busy-waiting-390-card.png`） |
  | `app/history/page.tsx:254` | `bg-well/30` | 过期行无独立底色（§3 第 5 项直接失败） |
  | `app/history/page.tsx:314` | `bg-well/50` | 删除确认条无底色 |
  | `components/ui/Dropzone.tsx:67` | `bg-well/60` | 上传区静止态无浅色底，只剩虚线框 |
  | `components/ToolPageLayout.tsx:151`、`app/history/page.tsx:213` | `bg-error-bg/60`、`bg-error-bg/50` | 错误提示条底色缺失 |
  | `components/preview/PdfPreview.tsx`、`ImagePreview.tsx`、`app/tools/images-to-pdf/page.tsx`、`app/convert/page.tsx` | `bg-card/95`、`bg-brand/85`×2、`bg-card/90`、`bg-brand-surface/70` | 预览遮罩/浮层底色缺失 |
  | `components/ui/Button.tsx`、`Form.tsx` | `border-error-fg/30`、`border-error-fg/60`、`ring-error-fg/25` | 表单错误描边/聚焦环缺失 |
  | `components/ToolPageLayout.tsx`、`app/convert/page.tsx`、`app/login/page.tsx` | `decoration-brand/40`、`decoration-brand/30`×3 | 下划线悬停色失效 |

- **建议改法（任选其一，推荐 a）**：
  - a. 令牌改为带 alpha 占位的通道变量：`--surface-well: 236 235 228;` + `well: "rgb(var(--surface-well) / <alpha-value>)"`；同时把 `globals.css` 内 `var(--surface-well)` 等直接用法改为 `rgb(var(--surface-well))`。正统、一次修完，但需全量回归。
  - b. 仅对必要位置改用任意值：`bg-[color-mix(in_srgb,var(--surface-well)_30%,transparent)]`（Tailwind 3.4 支持任意值，现代浏览器可用）。
  - c. 保守做法：为需要透明的场景新增实色令牌（如 `--surface-well-soft: #e6e4dc`），类名改为不带 alpha 的实色。
- **验收**：`grep -c 'bg-well\\/30' web/.next/static/css/*.css` 非零；上表 5 个可见位置在 390px 截图中呈现底色。
- **验收结果**：16 个修饰符全部生成规则；上传区、过期行、删除确认条、排队进度条四处已在 390px 截图中确认呈现底色（见 §4.2）。

### P0-2　历史页 390px 行内信息被截断，日期完全不可见

- **状态：已修复**（2027-01-02，见 §4.5）。
- **证据**：`metrics.s5_meta_trunc` 6/6 行 `truncated=true`；第 1 行 `clientW=74 / scrollW=214`，实际只显示「PDF → Wo…」；所有行的日期都被挤掉（截图 `s5-history-390-full.png`）。
- **根因**：`app/history/page.tsx:257-268` 用单行 flex 布局，44px 图标 + 状态徽章 + 最多 3 个 32px 操作按钮，把文本列压到 74–152px，而 meta 行带 `truncate`。
- **建议改法**：≤640px 时改为两行网格——第一行图标 + 文件名，第二行类型 · 大小 · 日期；徽章与操作按钮移到第二行右侧或独立列。同时把 meta 的 `truncate` 改为允许换行（`line-clamp-2` 或 `break-words`），保证日期始终可见。
- **验收**：390px 下所有行 `scrollW <= clientW`，且日期文本可见。
- **验收结果**：6/6 行元信息 `scrollW=clientW=268`、日期全部可见、无横向溢出（见 §4.5）。

### P1-1　错误态：无空格长文案横向溢出并被裁切

- **状态：已修复**（2027-01-02，见 §4.6）。
- **证据**：`S3.4` 失败。`<p role="alert">` 的 `x=-29 / w=448 / right=419 / scrollW=1941 / clientW=448`——段落比卡片宽，且被父级 `overflow-hidden` 裁掉两侧（截图 `s3b-error-unbroken-390-card.png` 可见首尾字符被切）。带空格的长英文异常文案则表现正常。
- **根因**：`components/ToolPageLayout.tsx:245` 的错误段落只有 `max-w-md text-sm leading-relaxed`，没有 `break-words` / `overflow-wrap: anywhere`；后端若返回含长 trace id、URL、无空格错误码的异常（`ERR_CONVERT_UNSUPPORTED` + trace id 的形态很常见），就会溢出。
- **建议改法**：给该 `<p>` 增加 `break-words [overflow-wrap:anywhere]`；如担心超长文案把卡片撑高，可加 `max-h-[40vh] overflow-auto` 或「展开详情」。
- **验收**：把 `error_message` 设为 300+ 无空格字符，断言 `scrollW <= clientW` 且截图无横向裁切。
- **验收结果**：无空格长串修复后页面 `scrollWidth=390`、段落 `scrollW<=clientW`、卡片高 497px，截图无裁切（见 §4.6）。

### P1-2　排队中（waiting）状态没有任何进度反馈

- **状态：主要问题已随 P0-1 修复**（滑动进度条恢复可见，S2.6 通过）；剩余为 `prefers-reduced-motion` 下的静态指示建议，见 §4.4。
- **证据**：`s2-busy-waiting-390-card.png` 中进度轨道为一条空灰线，滑动条不可见（由 P0-1 的 `bg-brand/70` 缺失导致）；此时仅有「状态：等待中」与「取消」。
- **建议改法**：修复 P0-1 后复查；另外建议给排队态补一个不依赖透明度修饰符的可见元素（如 `bg-brand` 实色 + `animate-pulse` 的圆点，或静态 20% 实色条），避免 `prefers-reduced-motion` 关闭动画后该状态完全空白。
- **验收**：排队态截图中轨道内存在可见滑动条。
- **验收结果**：修复后滑块计算样式 `rgba(31,61,59,0.7)`、尺寸 123×6，位于 308px 轨道内，动画 `slide` 运行中；`prefers-reduced-motion` 下的静态指示仍待补。

### P2-1　扫描动画每周期约 30% 时间纸面空白

- **证据**：keyframes `scan` 为 `translateY(-8px) → translateY(32px)`，纸张有效范围为 1.5–31 用户单位，缓动 `cubic-bezier(0.45,0,0.55,1)`。按贝塞尔求解：扫描带可见区间对应进度 p ∈ [0.062, 0.975]，即**单周期 1.5s 内约 30.2%（≈453ms）纸面上没有扫描带**。实测 8 帧采样中 5 帧只见基线位置，`s2-scan-phase-b.png` 为空白纸面。
- **建议改法**：把行程收紧到约 `-6px → 30px`（或把带高由 7 提到 9 并缩短行程），保证任意时刻扫描带都与纸面有交集；若想保持 1.5s 节奏，可将缓动改为 `linear` 或 `cubic-bezier(0.4,0,0.6,1)` 以减少端点停顿。
- **验收**：按 50ms 采样整周期，断言每帧都存在纸内差异像素。

### P2-2　历史页日期格式与文档描述不符，且缺年份

- **状态：已修复**（2027-01-02，见 §4.6；年份仍省略，见该节残留）。
- **证据**：`S5.3` 失败。实际渲染为 `01/02 03:32`（zh-CN 下 `Intl.DateTimeFormat` 用 `/` 分隔），文档写的是 `MM-DD HH:mm`；且不含年份，`12/30` 与 `01/02` 无法区分年份。（时间为浏览器本地时区，属预期行为。）
- **建议改法**：统一为文档描述，用 `Intl.DateTimeFormat(locale, { year: "2-digit", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false })` 后按语言需要拼接，或直接手工拼 `MM-DD HH:mm`，跨年时补年份。
- **验收**：文本匹配 `\d{2}-\d{2} \d{2}:\d{2}`。
- **验收结果**：6/6 行匹配 `\d{2}-\d{2} \d{2}:\d{2}`（如 `01-02 03:32`、`12-30 12:01`）。

### P2-3　过期行「空心点」徽章几乎不可见

- **证据**：`s5-history-390-expired-row.png` 中徽章只剩「已过期」文字，`h-1.5 w-1.5 border border-muted` 的 6px 空心点在 2x 下不可辨。
- **建议改法**：点尺寸提到 8px（`h-2 w-2`）或边框改 `border-current` 并加 1.5px 线宽。
- **验收**：截图中能看清空心圆点。

### P2-4　移动端图标按钮触控目标偏小

- **证据**：合并列表第二行按钮 `28×28`（`h-7 w-7`）；历史页操作按钮 `32×32`（`h-8 w-8`）；「继续转换」文字链 `74.6×28`。
- **建议改法**：视觉尺寸可不变，用 `p-2 -m-2` 或伪元素把命中区扩到 ≥40px；「继续转换」加 `py-2`。
- **验收**：命中区 ≥ 40px。

## 4. 修复记录（2027-01-02 完成，尚未提交）

### 4.1 改动

| 文件 | 改动 |
|---|---|
| `web/tailwind.config.ts` | 27 个调色板令牌由 `"var(--x)"` 改为 `"rgb(var(--x) / <alpha-value>)"`（`colors` 21 个 + `textColor` 6 个） |
| `web/src/app/globals.css` | `:root` 内 28 个颜色变量由 `#rrggbb` 改为 `R G B` 三元组；文件内 17 处直接引用包成 `rgb(var(--x))`；`--ring` 改为 `rgb(var(--brand) / 0.35)` |
| `ToolPageLayout.tsx`、`ui/Logo.tsx`、`ui/ToolGlyph.tsx` | 10 处 SVG 呈现属性（`fill` / `stroke`）包成 `rgb(var(--x))` |

非颜色变量（`--pct`、`--radius-*`、`--font-*`、字体回退度量）未动。改写由 `.scratch/visual-review/apply_alpha_tokens.py` 执行，脚本内置计数断言（`:root` 必须命中 28 个变量，否则报错退出），可重跑。

### 4.2 证据

**CSS 产物**：16 个修饰符全部生成规则且取值正确，抽样：

```css
.bg-well\/30{background-color:rgb(var(--surface-well)/.3)}
.bg-brand\/70{background-color:rgb(var(--brand)/.7)}
.hover\:border-error-fg\/30:hover{border-color:rgb(var(--error-fg)/.3)}
.focus\:ring-error-fg\/25:focus{--tw-ring-color:rgb(var(--error-fg)/0.25)}
.hover\:decoration-brand\/40:hover{text-decoration-color:rgb(var(--brand)/.4)}
```

**运行时复测**（`render_states.py`，390×844、dsf=2、mock API）：

| 检查项 | 修复前 | 修复后 |
|---|---|---|
| S1.5 上传区静止态有浅色底（`bg-well/60`） | FAIL `rgba(0,0,0,0)` | PASS `rgba(236,235,228,0.6)` |
| S5.4 过期行有独立底色（`bg-well/30`） | FAIL 全透明 | PASS `rgba(236,235,228,0.3)` |
| S5.9 删除确认条有底色（`bg-well/50`） | FAIL `rgba(0,0,0,0)` | PASS `rgba(236,235,228,0.5)` |
| S2.6 排队滑动进度条可见（`bg-brand/70`，本次新增检查） | 规则不存在，轨道全空 | PASS 滑块 `rgba(31,61,59,0.7)` 123×6，轨道 `rgb(236,235,228)` 308px，动画 `slide` 运行中 |
| 检查项通过数 | 23/30 | 29/32 |

**跨页冒烟**（`.scratch/visual-review/smoke_alpha_pages.py`，`/convert`、`/tools/images-to-pdf`、`/tools/compress`、`/tools/watermark`、`/tools/split`、`/history` 六个页面）：0 条控制台错误、0 条失败请求、无横向溢出；各页上传区底色均为 `rgba(236,235,228,0.6)`。

### 4.3 复测中修正的一处判据错误（S2.3b）

S2.3b 原先用「矩形 + 折角三角形」的近似判据判断扫描带是否越出纸面。该判据把折角斜线**下方**（其实仍在纸面上）的高对比边缘判成纸外，误报 639 px；更早一版判据又几乎不设边界，导致同一现象时而「通过」时而「失败」。现已改为向浏览器询问真实几何：对纸张路径做 `SVGGeometryElement.isPointInFill` 采样生成像素级掩码（本次覆盖率 9674/14560 = 66.4%，与纸面在视框中的占比相符），并加了覆盖率 15%–80% 的合理性断言。

用同一批像素复核：修复前 639 px、修复后 640 px 被旧判据标记为越界，按真实纸面多边形**真正越界均为 0 px**。即该项在修复前后都没有真实缺陷，属判据误报，与本次 CSS 改动无关（两次运行的帧像素逐字节一致，`outside_px` 由 639 → 0 完全来自判据修正）。

### 4.4 残留与待办

- **未提交**：改动只在沙箱工作区（6 个文件改动 + 本文件新增），未 commit、未 push。
- **未目视复核的令牌**：`bg-brand/85`、`bg-card/90`、`bg-card/95`、`bg-brand-surface/70` 只在预览 / 转换结果态出现，本次捕获的状态未渲染到（S4.6 探针 `found=[]`，属空过），目前仅在 CSS 层面验证取值正确；需要进预览态补一次目视。
- **检查项**：32/32 全部通过（基线 23/30），无遗留失败项。
- `prefers-reduced-motion: reduce` 下排队态进度条静止，仍建议按 P1-2 补一个不依赖动画的可见指示。

### 4.5 P0-2 历史页 390px 行内信息被截断（已修复）

- **改动**：`web/src/app/history/page.tsx` 行容器由单行 flex 改为 `flex flex-col gap-2.5 md:flex-row md:items-center md:gap-4`，并新增一层 `flex min-w-0 items-center gap-3 md:flex-1` 包住「图标 + 文件名/元信息」；操作列改为 `flex shrink-0 items-center justify-end gap-2`。桌面端仍是图标 + 文本 + 操作同一行，布局未变。
- **效果**：≤640px 时首行是「图标 + 文件名 + 类型 · 大小 · 日期」，次行右对齐状态徽章与操作按钮，文本列不再被操作列挤压。
- **实测（390×844，`.scratch/visual-review/check_history_layout.py`）**：6/6 行元信息 `scrollW=clientW=268`（修复前第 1 行仅 74px，日期完全不可见）；日期全部可见；行高 119px；`scrollWidth=390` 无横向溢出；操作列右边界 357，与行内边距对齐。
- **桌面端对照（1440×900）**：行高 76–77px、元信息未截断、操作列仍在右侧同一行，无横向溢出。
- **仪器**：`S5.8` 沿用原选择器 `ul li p:nth-of-type(2)`（DOM 结构未变），检查代码无需改动；新增脚本 `check_history_layout.py` 断言移动端 6/6 行不截断、日期可见、两端无溢出。
- **残留**：当时日期格式仍为 `MM/DD HH:mm` 且无年份；格式部分已由 §4.6 修掉，年份省略仍保留。

### 4.6 P1-1 无空格长串换行 + P2-2 日期格式（已修复）

- **改动**：
  - `web/src/components/ToolPageLayout.tsx`：错误段落加 `break-words` 与 `[overflow-wrap:anywhere]`。`anywhere` 会收缩 min-content，段落不再把卡片撑宽后被父级 `overflow-hidden` 裁掉两侧。
  - `web/src/app/history/page.tsx`：`formatTime` 改用 `Intl.DateTimeFormat(...).formatToParts()` 取分段后自行拼 `MM-DD HH:mm`，不再受 zh-CN 的 `/` 分隔符影响。
- **实测**：
  - S3.4：约 300 字符的无空格 trace id 修复后页面 `scrollWidth=390`、无横向溢出，卡片高 497px（阈值 900），文案完整换行无裁切（`s3b-error-unbroken-390-card.png`）。
  - S5.3：6/6 行日期为 `01-02 03:32`、`12-30 12:01` 等，匹配 `\d{2}-\d{2} \d{2}:\d{2}`。
- **单元测试**：`npx vitest run` 13 个文件 / 42 个用例全部通过（历史页测试未断言时间格式，无回归）。
- **残留**：日期不含年份，跨年记录（如 `12-30` 与 `01-02`）在文本上无法区分，属 P2-2 建议里提到的次要项；本次按要求只统一了格式。

## 5. 通过项（可直接关闭）

- **§3-1 合并列表**：390px 下 4 项均为 90px 高两行网格；文件名独占首行并正确截断（`年度财务报表-2026年第三季…`）；第二行「类型 · 大小 + 上移/下移/删除」完整可见（`scrollW=clientW=202`）；首末行上移/下移按钮正确置灰；页面无横向溢出（`scrollWidth=390`）。1440 宽对照正常（单行 6 列网格）。
- **§3-2 扫描动画**：`animate-scan` 真实运行（transform 采样 −7.7→32.0）；`rect` 位于 `clipPath url(#tg-scan-clip)` 分组内；8 帧像素差**纸外像素 = 0**，扫描带随纸张圆角与折角被正确裁剪；扫描带纵向覆盖 2.2→29.5 用户单位；等待态提供「取消」按钮，进度确定态正确显示「正在转换第 3 页，共 12 页」。
- **§3-3 错误态**：约 460 字符的带空格英文异常正常换行、无横向溢出、卡片高 564.8px；无空格长串（trace id 形态）修复后同样不溢出，卡片高 497px。
- **§3-4 完成态**：下载/预览按钮与「继续转换」文字链均水平居中（对称差 0px）；文字链与预览按钮间距 10px；箭头与文字垂直居中偏差 0.5px；层级区分清晰。
- **§3-5 历史页**：页面无横向溢出；390px 下两行布局让「类型 · 大小 · 日期」完整可见（`scrollW=clientW=268`）；日期格式为 `MM-DD HH:mm`；状态徽章（完成/等待中/处理中/失败/已过期）配色正确；过期行有独立底色；删除确认条在 390px 下正常渲染，危险按钮 `rgb(246,226,219)`/`rgb(166,61,42)` 符合语义色；确认删除后行被移除、`DELETE /api/documents/{id}` 正确发出。

## 6. 本次未覆盖 / 无法验证

- 仅验证 Chromium；Safari / Firefox 未测（自定义滑杆 `-webkit-` 前缀、`text-wrap: balance` 降级未看）。
- 后端全部为 mock，真实 API 的进度节奏、取消、过期表现未验证。
- 无 iOS / Android 真机，触摸态与输入法弹出后的布局未测。
- §3 的第 6–11 项（登录注册副标题、EN/TH/VI hero 字重、820px 平板、PDF 预览工具栏、`LocaleMenu` 展开态、390px 首页卡片）未在本次范围内。
- 未做读屏实测与 axe 扫描；`prefers-reduced-motion` 下各动画的逐一表现未测。
