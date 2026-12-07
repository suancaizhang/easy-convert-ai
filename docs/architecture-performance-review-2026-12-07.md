# Easy Convert AI：架构、核心数据流与性能瓶颈分析

> **审查日期：** 2026-12-07  
> **仓库：** `suancaizhang/easy-convert-ai`  
> **内容：** 系统架构图、上传/建任务/派发/转换/预览下载数据流，以及 API、数据库、Dispatcher、Celery、Worker、OCR、共享文件存储和 Web 前端的潜在性能瓶颈与优化建议。

> 审查对象：`suancaizhang/easy-convert-ai`，基于当前 `master` 分支静态代码和配置检查，未修改代码，也未调用真实收费 OCR。结论需要用目标环境的压测数据进一步验证。

## 总体判断

项目采用“PostgreSQL 持久化任务状态 + Dispatcher 可靠派发 + Redis/Celery 异步执行 + 共享文件卷保存产物”的架构。可靠性设计已经比较完整：任务采用至少一次派发，Worker 使用数据库锁避免重复执行，OCR 已持久化服务商任务 ID，结果路径与任务状态分离。

当前没有发现必然导致全站不可用的 P0 性能问题。主要瓶颈会在并发或大文件场景下表现为排队时间增加、P95/P99 延迟变长、API/数据库连接池压力上升，以及浏览器端内存峰值过高。

## 1. 架构图与核心数据流

```mermaid
flowchart LR
    U[Web 浏览器 / 微信小程序]
    W[Next.js Web]
    MP[Taro 微信小程序]
    API[FastAPI API]
    PG[(PostgreSQL)]
    D[Dispatcher\n每秒扫描 waiting 任务]
    R[(Redis\nCelery Broker + Progress)]
    C[Celery Worker]
    DEF[default 队列\nPDF/图片工具]
    OFF[office 队列\nWord/Excel/PPT]
    OCR[PaddleOCR-VL 云服务]
    FS[(共享文件卷\nuploads / results)]
    LO[LibreOffice Headless]

    U --> W
    U --> MP
    W -->|上传/创建任务/查询状态| API
    MP -->|上传/创建任务/查询状态| API
    API -->|源文件写入、结果读取| FS
    API -->|用户、文档、任务、配额| PG
    API -->|waiting 任务| D
    D -->|发送 Celery 消息| R
    R --> DEF
    R --> OFF
    DEF --> C
    OFF --> C
    C -->|任务状态、结果路径、计费结算| PG
    C -->|读取源文件/写结果| FS
    C --> LO
    C --> OCR
    API -->|processing 进度| R
    W -->|FileResponse / 预览 / 下载| API
    MP -->|FileResponse / 结果| API
```

### 上传与建任务

1. 客户端调用 `POST /api/documents/upload`。
2. multipart 数据先进入 Starlette 的临时文件，再由 API 以 1 MiB 分块复制到 `/tmp/uploads` 或 `/tmp/guest`。
3. 文件写入完成后，API 才提交 `documents` 元数据。
4. 创建任务时，API 校验源文档、参数、权限和物理文件；登录用户还会锁定用户配额行和源文档行。
5. 配额扣减和 `tasks` 插入在同一数据库事务中完成，任务初始状态为 `waiting`。

参考：[`documents.py`](https://github.com/suancaizhang/easy-convert-ai/blob/master/api/app/routers/documents.py)、[`task_service.py`](https://github.com/suancaizhang/easy-convert-ai/blob/master/api/app/task_service.py)。

### 派发与执行

1. Dispatcher 每秒扫描 `waiting AND dispatched_at IS NULL` 的任务。
2. 它先锁住一条任务，再调用 Celery/Redis 发布消息，成功后写入 `dispatched_at`。
3. Worker 收到消息后获取 PostgreSQL advisory lock，并把任务从 `waiting` 转为 `processing`。
4. Worker 同步执行转换器：PDF/图片转换使用 Python 库，Office 转换调用 LibreOffice，OCR 任务调用云服务并轮询。
5. 结果写入共享 `RESULT_DIR`，数据库保存有序 `result_paths`、引擎信息和最终状态。
6. 失败任务按错误类型重试或退款；OCR 提交状态不确定时停止自动重提，避免重复收费。

参考：[`dispatcher.py`](https://github.com/suancaizhang/easy-convert-ai/blob/master/api/app/dispatcher.py)、[`worker/tasks.py`](https://github.com/suancaizhang/easy-convert-ai/blob/master/worker/worker/tasks.py)、[`ADR-0004`](https://github.com/suancaizhang/easy-convert-ai/blob/master/docs/adr/0004-task-ownership-delivery-and-artifacts.md)。

### 查询、预览与下载

客户端先调用任务状态接口。API 从 PostgreSQL 获取权威状态；任务处于 `processing` 时再从 Redis 读取进度。成功后，PDF/DOCX 预览通常先把完整文件下载到浏览器 Blob；多页图片则逐页调用下载接口。普通下载由 API `FileResponse` 返回共享卷中的结果文件。

## 2. 主要性能瓶颈

### P1：Worker 槽位被长任务占满

Docker 当前 Worker 并发为 2。OCR 任务同步轮询服务商，最长约 300 秒；Office 转换也可能持续较长时间。虽然任务分为 `default` 和 `office` 队列，但默认部署仍由同一个 Worker 进程、同一组执行槽位消费。两个 OCR 或 Office 任务就可能让普通 PDF/图片任务全部排队。

位置：`worker/Dockerfile`、`worker/worker/config.py`、`worker/worker/services/paddle_vl.py`、`worker/worker/converters/office_pdf.py`。

**建议优先级：** 拆分为 `default`、`office`、`ocr` 三类 Worker 部署，分别设置并发、CPU/内存、队列长度告警和 `worker_prefetch_multiplier=1`。这对降低短任务 P95 延迟最有效，但会增加部署和运维成本。

### P1：转换期间长期持有 PostgreSQL 连接和 advisory lock

Worker 在获取任务锁后，整个同步转换过程都保持数据库连接和 advisory lock。对于 OCR，这意味着外部网络上传、轮询、下载期间连接一直被占用。提高 Worker 并发后，数据库连接池和锁资源会被长任务放大消耗。

位置：`worker/worker/tasks.py` 的 `_run_conversion` 及任务执行路径。

**建议：** 中期将“执行所有权”改为数据库状态 + lease/heartbeat：领取任务时短暂事务提交，转换期间不持有数据库锁；完成时重新获取任务锁并用条件更新提交结果。这样能释放数据库连接，但需要额外处理 Worker 崩溃、租约过期、重复结果和 OCR 恢复。

### P1：OCR 是最大单任务延迟和资源占用来源

OCR 当前是同步任务：提交后大约每 3 秒轮询一次，最长等待 300 秒，再下载完整 JSONL 并本地生成 DOCX、TXT 或 searchable PDF。轮询期间既占 Worker 槽位，也保持任务执行上下文。结果响应还存在全量读取内存的路径。

**建议：** 将 OCR 拆为 `submit → poll → fetch → render` 多阶段任务。已经存在的 `ocr_job_id` 很适合支持这种状态机。结果 JSONL 应流式解析，并设置总字节数、页数和单页文本大小上限；轮询应使用指数退避和服务商限流。

### P1：PDF 转 Word、PDF 压缩的解码内存缺少统一预算

PDF 转图片已经有页数、像素和输出字节预算，但 PDF 转 Word 中内嵌图片提取，以及 PDF 压缩中的 Pixmap 解码，没有完全复用同等强度的解码像素预算。20 MiB 的输入文件解码后可能产生远大于 20 MiB 的内存占用。

位置：`worker/worker/converters/pdf_to_word.py`、`pdf_compress.py`、`resource_limits.py`。

**建议：** 在所有 Pixmap/embedded image 解码前统一检查单图像素、累计像素、输出字节和墙钟时间；超限返回可理解的错误，并提示用户拆分文件或降低质量。

### P1：Dispatcher 是逐条串行发布

Dispatcher 每次只领取一条任务，在数据库事务仍持有行锁时同步调用 broker，然后提交 `dispatched_at`。高 backlog 或 broker 抖动时，数据库锁持有时间直接受到网络 RTT 影响。当前每秒轮询一次，也会带来约 0–1 秒的基础派发延迟。

位置：`api/app/dispatcher.py`。

**建议：** 短期增加 `(created_at, id)` 部分索引、配置 broker 超时并监控发布耗时。中期改为批量 claim/outbox：数据库短事务批量认领任务，事务外发布，成功后批量确认；需要 lease 和稳定 task ID 来维持当前的至少一次语义。

### P1：状态轮询放大 PostgreSQL 和 Redis 请求量

前端会反复调用任务状态接口。每次请求都查询任务和源文档权限；processing 状态还会调用 Redis。多源任务最多加载 20 个源文档，因此状态查询成本会随来源数线性增加，而状态接口其实不需要每次重新验证全部来源。

位置：`web/src/lib/useToolPage.ts`、`api/app/routers/tasks.py`、`api/app/task_service.py`。

**建议：** 将任务所有权在创建时固化，状态接口只读取任务级投影；增加 1–2 秒短 TTL 缓存、批量状态接口或 SSE。前端在后台标签页降频，采用指数退避；Redis 进度读取失败应快速降级。

### P1：预览和下载会产生不必要的全量传输和浏览器内存峰值

PDF 预览只显示当前页，但前端通常先下载完整 PDF Blob；DOCX 也会先读完整 ArrayBuffer 再渲染。多页图片预览则串行下载全部页面，即使用户只查看第一页，并长期保留多个 Blob URL。普通下载同样先执行 `res.blob()`，文件完整传输后才触发保存。

位置：`web/src/components/preview/FilePreview.tsx`、`DocxPreview.tsx`、`ImagePreview.tsx`、`web/src/lib/fetchTaskFile.ts`。

**建议：** PDF 使用 Range/按页预览或后端缩略图；图片改为当前页按需加载，只有限预取相邻页；下载使用短期签名 URL 和浏览器原生下载，或使用流式写盘。成功结果可增加 ETag/Last-Modified 和短期缓存。

### P1：上传存在双重文件 I/O

multipart parser 已经将上传数据写入临时文件，API 随后再读取并写入目标卷。并发上传时会同时消耗 API 同步线程池、临时盘和共享卷带宽。转换 Worker 与 API 还会争用本地存储 I/O。

**建议：** 中长期迁移到对象存储 multipart 直传，API 只接收完成回调和元数据。短期应隔离上传卷与结果卷、限制并发上传、监控磁盘空间和 I/O 延迟，并评估是否能安全复用 spool 文件。

## 3. P2 级优化项

- Redis 进度上报每次执行 `HSET + EXPIRE` 两次同步命令；可用 pipeline 合并，并按百分比变化或 100–250ms 节流。
- 历史接口每次执行 `COUNT(*)`，再执行分页和最新任务查询；数据量较大后应改 keyset/cursor pagination，总数改为可选或短缓存。
- 为 `tasks(user_id, status)`、`tasks(created_at, id) WHERE waiting...`、`tasks(user_id, document_id, created_at, id)` 增加符合实际谓词的复合索引，并用 `EXPLAIN (ANALYZE, BUFFERS)` 验证。
- `source_document_ids` 使用 JSONB 做来源关联查询；长期可规范化为 `task_sources(task_id, document_id, ordinal)`，减少 JSONB 包含查询和 Python 侧解析。
- 图片转 PDF、PDF 压缩和多页 PNG 生成存在中间 bytes 副本或大量小文件写入，应结合真实文件基准再优化，避免为了减少复制而损害格式兼容性。
- Dispatcher 空闲时固定每秒查库，可改为指数退避或 PostgreSQL `LISTEN/NOTIFY` 唤醒。

## 4. 推荐落地顺序

1. **先做观测基线：** 记录各队列 ready/reserved/active、排队时间、执行时间 P50/P95/P99、数据库锁等待、连接池 checkout 等待、Redis RTT、转换器 RSS/CPU、临时目录字节数和 OCR 各阶段耗时。
2. **低风险优化：** Worker 显式设置 `prefetch=1`；拆分 OCR/Office/default Worker；Redis 进度 pipeline + 节流；状态接口列投影；补关键复合索引；前端后台轮询降频。
3. **预览协议优化：** 图片按需加载，PDF 支持 Range/单页或缩略图，下载避免先聚合 Blob，成功结果加入条件缓存。
4. **资源预算统一化：** 覆盖 embedded image 解码、压缩 Pixmap、DOCX 中间图像、OCR JSONL 和 OCR 图片下载。
5. **调度与任务所有权重构：** Dispatcher 批量 claim/outbox；Worker 用 lease/heartbeat 替代转换期间持有数据库连接和 advisory lock。
6. **大文件和规模化存储：** 在吞吐确实受本地卷限制时，再迁移到对象存储和签名 URL，避免过早引入网络存储复杂度。

## 5. 压测验证重点

建议至少准备四类基准文件：文本型 PDF、复杂矢量/图片型 PDF、长 Office 文档、20 页以上图片或 OCR 文档。分别测量：

- 上传端到端耗时、API CPU、临时盘和目标卷写入带宽；
- 队列等待时间与 Worker 槽位占用；
- 转换 RSS、CPU、临时目录峰值和结果写放大；
- PostgreSQL 连接池等待、锁等待和慢查询；
- Redis 进度 QPS 与 RTT；
- 浏览器预览的下载字节数、JS heap、Blob 数量和移动端首屏时间。

尤其要验证两组对比：`2 个 OCR + 1 个普通 PDF` 的尾延迟，以及 `20 页图片预览只查看第 1 页` 的实际下载量。它们最能直接暴露当前架构的主要瓶颈。
