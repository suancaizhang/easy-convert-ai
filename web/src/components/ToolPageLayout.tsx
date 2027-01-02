"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { AlertCircle, ArrowLeft, ArrowRight, Check, Download } from "lucide-react";
import type { ToolStage, ProgressDetail } from "@/lib/useToolPage";
import { FilePreview } from "@/components/preview";
import { useI18n } from "@/lib/i18n";
import type { TranslationKeys } from "@/i18n/types";
import { SiteNav } from "@/components/ui/SiteNav";
import { SiteFooter } from "@/components/ui/SiteFooter";
import { Button } from "@/components/ui/Button";
import { ToolGlyph, type GlyphKind } from "@/components/ui/ToolGlyph";
import { cn } from "@/lib/utils";

const STATUS_KEYS: Record<string, keyof TranslationKeys> = {
  waiting: "taskStatus.waiting", processing: "taskStatus.processing",
  success: "taskStatus.success", failed: "taskStatus.failed",
};

interface ToolPageLayoutProps {
  title: string;
  subtitle?: string;
  glyph?: GlyphKind;
  stage: ToolStage;
  uploadProgress: number;
  conversionProgress?: number;
  progressDetail?: ProgressDetail | null;
  taskStatus: string;
  error: string;
  taskId: string;
  taskType?: string;
  canPreview?: boolean;
  canCancel?: boolean;
  showPreview?: boolean;
  previewLabel?: string;
  downloadLabel?: string;
  convertingLabel?: string;
  progressLabel?: string;
  cancelLabel?: string;
  doneLabel?: string;
  backLabel?: string;
  uploadingLabel?: string;
  statusLabel?: string;
  retryLabel?: string;
  continueLabel?: string;
  onDownload: () => void;
  onPreview?: () => void;
  onClosePreview?: () => void;
  onReset: () => void;
  onCancel?: () => void;
  /** 结果/错误态的附加操作（如删除文件） */
  extraActions?: ReactNode;
  /** 空闲态下方children 之后的说明（如游客提示） */
  footer?: ReactNode;
  /** 空闲态的上传区与参数 */
  children: ReactNode;
}

/** 处理中：一页带折角的纸上有一道扫描带从上往下走，像正在被逐行读取 */
function ScanningSheet() {
  return (
    <svg width={56} height={64} viewBox="0 0 28 32" fill="none" aria-hidden="true">
      <defs>
        <clipPath id="tg-scan-clip">
          <path d="M4.5 1.5H17l6.5 6.5v21a2 2 0 0 1-2 2h-17a2 2 0 0 1-2-2v-25a2 2 0 0 1 2-2Z" />
        </clipPath>
      </defs>
      <path d="M4.5 1.5H17l6.5 6.5v21a2 2 0 0 1-2 2h-17a2 2 0 0 1-2-2v-25a2 2 0 0 1 2-2Z" fill="rgb(var(--surface-card))" stroke="rgb(var(--brand))" strokeWidth="1.5" />
      <path d="M17 1.5v4.5a2 2 0 0 0 2 2h4.5" stroke="rgb(var(--brand))" strokeWidth="1.5" />
      <g stroke="rgb(var(--brand))" strokeOpacity="0.45" strokeWidth="1.5" strokeLinecap="round">
        <path d="M7 12h10M7 16h10M7 20h7M7 24h9" />
      </g>
      <g clipPath="url(#tg-scan-clip)">
        <rect className="animate-scan" y="0" width="28" height="7" fill="rgb(var(--brand))" fillOpacity="0.18" />
      </g>
    </svg>
  );
}

export function ToolPageLayout({
  title,
  subtitle,
  glyph,
  stage,
  uploadProgress,
  conversionProgress = 0,
  progressDetail,
  taskStatus,
  error,
  taskId,
  taskType,
  canPreview = false,
  canCancel = false,
  showPreview = false,
  previewLabel,
  downloadLabel,
  convertingLabel,
  progressLabel,
  cancelLabel,
  doneLabel,
  backLabel,
  uploadingLabel,
  statusLabel,
  retryLabel,
  continueLabel,
  onDownload,
  onPreview,
  onClosePreview,
  onReset,
  onCancel,
  extraActions,
  footer,
  children,
}: ToolPageLayoutProps) {
  const { t } = useI18n();

  const busy = stage === "uploading" || stage === "converting";
  const percent = stage === "uploading" ? uploadProgress : conversionProgress;
  const indeterminate = stage === "converting" && conversionProgress <= 0;

  return (
    <div className="relative flex min-h-screen flex-col">
      <div className="paper-grain pointer-events-none fixed inset-0 z-0" aria-hidden="true" />
      <div className="relative z-10 flex flex-1 flex-col">
        <SiteNav />

        <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-20 pt-8 md:px-8">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-[13px] text-muted transition-colors hover:text-brand"
          >
            <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2} />
            {backLabel ?? t("nav.backHome")}
          </Link>

          <header className="mb-8 mt-6 flex items-start gap-4">
            {glyph && (
              <span className="mt-1 flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-card text-brand shadow-sm ring-1 ring-border">
                <ToolGlyph kind={glyph} size={32} />
              </span>
            )}
            <div className="min-w-0">
              <h1 className="font-content text-title-lg text-primary">{title}</h1>
              {subtitle && <p className="mt-1 text-sm text-tertiary">{subtitle}</p>}
            </div>
          </header>

          <section className="overflow-hidden rounded-xl border border-border bg-card shadow-md">
            {error && stage !== "error" && (
              <div role="alert" className="flex items-start gap-2.5 border-b border-error-bg bg-error-bg/60 px-5 py-3 text-sm text-error-fg">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} />
                <span>{error}</span>
              </div>
            )}

            {stage === "idle" && (
              <div className="space-y-6 p-5 md:p-7">
                {children}
                {footer}
              </div>
            )}

            {busy && (
              <div className="flex flex-col items-center px-6 py-12 text-center">
                <ScanningSheet />
                <p className="mt-7 text-[15px] font-medium text-primary">
                  {stage === "uploading"
                    ? (uploadingLabel ?? t("convert.uploading", { progress: uploadProgress }))
                    : (convertingLabel ?? t("convert.converting"))}
                </p>

                <div className="mt-5 w-full max-w-sm">
                  <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-well">
                    {indeterminate ? (
                      <div className="absolute inset-y-0 w-2/5 animate-slide rounded-full bg-brand/70" />
                    ) : (
                      <div
                        className="relative h-full rounded-full bg-brand transition-[width] duration-300 ease-out"
                        style={{ width: `${Math.max(percent, 2)}%` }}
                      />
                    )}
                  </div>
                  {/* 上传阶段标题里已有百分比；转换阶段给出"第 n / N 页"，排队时给出状态 */}
                  {!indeterminate && stage === "converting" && (
                    <p className="mt-2.5 text-[13px] text-muted tabular">
                      {progressLabel
                        ?? (progressDetail
                          ? t("progress.converting_pages", { current: progressDetail.current, total: progressDetail.total })
                          : `${percent}%`)}
                    </p>
                  )}
                  {indeterminate && (
                    <p className="mt-2.5 text-[13px] text-muted">
                      {statusLabel ?? t("convert.status", { status: STATUS_KEYS[taskStatus] ? t(STATUS_KEYS[taskStatus]) : taskStatus })}
                    </p>
                  )}
                </div>

                {canCancel && onCancel && (
                  <Button variant="ghost" size="sm" onClick={onCancel} className="mt-4">
                    {cancelLabel ?? t("cancel.button")}
                  </Button>
                )}
              </div>
            )}

            {stage === "done" && (
              <div className="flex flex-col items-center px-6 py-10 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-success-bg text-success-fg">
                  <Check className="h-7 w-7" strokeWidth={2.25} />
                </div>
                <h2 className="mt-5 font-content text-title-md text-primary">{doneLabel ?? t("convert.done")}</h2>

                <div className="mt-8 w-full max-w-sm space-y-2.5">
                  <Button size="lg" onClick={onDownload} className="w-full">
                    <Download className="h-4 w-4" strokeWidth={2} />
                    {downloadLabel ?? t("convert.download")}
                  </Button>
                  {canPreview && onPreview && (
                    <Button variant="secondary" size="lg" onClick={onPreview} className="w-full">
                      {previewLabel ?? t("convert.previewFile")}
                    </Button>
                  )}
                  {/* 继续转换：文字链，和上面两个实心/描边按钮拉开层级 */}
                  <button
                    type="button"
                    onClick={onReset}
                    className="inline-flex items-center gap-1 pt-2 text-sm text-muted underline decoration-border-strong underline-offset-4 transition-colors hover:text-brand hover:decoration-brand/40"
                  >
                    {continueLabel ?? t("convert.continue")}
                    <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />
                  </button>
                  {extraActions}
                </div>
              </div>
            )}

            {stage === "error" && (
              <div className="flex flex-col items-center px-6 py-10 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-error-bg text-error-fg">
                  <AlertCircle className="h-7 w-7" strokeWidth={2} />
                </div>
                <h2 className="mt-5 font-content text-title-md text-primary">{t("tool.errorTitle")}</h2>
                {/* 后端异常里常有长 trace id / URL 这类无空格长串：break-words 只在必要时断行，
                    overflow-wrap:anywhere 还会收缩 min-content，避免段落把卡片撑宽后被裁掉。 */}
                <p role="alert" className="mt-2 max-w-md break-words text-sm leading-relaxed text-tertiary [overflow-wrap:anywhere]">
                  {error}
                </p>
                <div className="mt-7 w-full max-w-sm space-y-2.5">
                  <Button variant="secondary" size="lg" onClick={onReset} className="w-full">
                    {retryLabel ?? t("convert.retry")}
                  </Button>
                  {extraActions}
                </div>
              </div>
            )}
          </section>

          {/* 站内预览：紧贴操作面板下方 */}
          {showPreview && taskId && taskType && onClosePreview && (
            <FilePreview
              taskId={taskId}
              taskType={taskType}
              open={showPreview}
              onClose={onClosePreview}
            />
          )}
        </main>

        <SiteFooter compact />
      </div>
    </div>
  );
}
