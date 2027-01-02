"use client";

import { useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AlertCircle, ChevronLeft, ChevronRight, Download, Eye, FileText, Plus, RefreshCw, Trash2 } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { downloadTaskFile } from "@/lib/fetchTaskFile";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { FilePreview } from "@/components/preview";
import type { TranslationKeys } from "@/i18n/types";
import type { TaskStatusName, TaskType } from "@/task-types";
import { SiteNav } from "@/components/ui/SiteNav";
import { SiteFooter } from "@/components/ui/SiteFooter";
import { Button } from "@/components/ui/Button";
import { ToolGlyph, type GlyphKind } from "@/components/ui/ToolGlyph";
import { cn } from "@/lib/utils";

interface HistoryItem {
  id: string;
  filename: string;
  file_type: string;
  file_size: number;
  status: string;
  file_status: string;
  created_at: string;
  task_type: TaskType | null;
  task_status: TaskStatusName | null;
  task_id: string | null;
}

const TASK_TYPE_LABEL_KEYS: Record<TaskType, keyof TranslationKeys> = {
  pdf_to_word: "taskType.pdfToWord",
  word_to_pdf: "taskType.wordToPdf",
  excel_to_pdf: "taskType.excelToPdf",
  ppt_to_pdf: "taskType.pptToPdf",
  pdf_to_image: "taskType.pdfToImage",
  images_to_pdf: "taskType.imagesToPdf",
  ocr_to_word: "taskType.ocrToWord",
  pdf_merge: "taskType.pdfMerge",
  pdf_split: "taskType.pdfSplit",
  pdf_compress: "taskType.pdfCompress",
  pdf_rotate: "taskType.pdfRotate",
  pdf_watermark: "taskType.pdfWatermark",
};

const TASK_GLYPH: Record<TaskType, GlyphKind> = {
  pdf_to_word: "pdf_to_word",
  word_to_pdf: "word_to_pdf",
  excel_to_pdf: "excel_to_pdf",
  ppt_to_pdf: "ppt_to_pdf",
  pdf_to_image: "pdf_to_image",
  images_to_pdf: "images_to_pdf",
  ocr_to_word: "ocr_to_word",
  pdf_merge: "pdf_merge",
  pdf_split: "pdf_split",
  pdf_compress: "pdf_compress",
  pdf_rotate: "pdf_rotate",
  pdf_watermark: "pdf_watermark",
};

const STATUS_LABEL_KEYS: Record<TaskStatusName, keyof TranslationKeys> = {
  success: "taskStatus.success",
  failed: "taskStatus.failed",
  processing: "taskStatus.processing",
  waiting: "taskStatus.waiting",
};

/** 状态徽章：小圆点 + 文字，颜色只用语义色 */
function StatusBadge({ status, label }: { status: TaskStatusName; label: string }) {
  const tone =
    status === "success" ? "bg-success-bg text-success-fg"
    : status === "failed" ? "bg-error-bg text-error-fg"
    : status === "processing" ? "bg-brand-surface text-brand"
    : "bg-warning-bg text-warning-fg";
  const dot =
    status === "success" ? "bg-success-fg"
    : status === "failed" ? "bg-error-fg"
    : status === "processing" ? "bg-brand animate-pulse"
    : "bg-warning-fg";
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium", tone)}>
      <span className={cn("h-1.5 w-1.5 rounded-full", dot)} aria-hidden="true" />
      {label}
    </span>
  );
}

// 视觉规范要求 MM-DD HH:mm：Intl 在部分语言（如 zh-CN）下用 "/" 分隔，故取分段后自行拼接。
function formatTime(iso: string, locale: string) {
  const parts = new Intl.DateTimeFormat(locale, {
    month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false,
  }).formatToParts(new Date(iso));
  const pick = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${pick("month")}-${pick("day")} ${pick("hour")}:${pick("minute")}`;
}

function formatSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

export default function HistoryPage() {
  const { user, loading } = useAuth();
  const { t, locale } = useI18n();
  const router = useRouter();
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [fetching, setFetching] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const [downloadError, setDownloadError] = useState("");
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const downloadRef = useRef<AbortController | null>(null);
  useEffect(() => () => downloadRef.current?.abort(), []);

  const handleDownload = async (id: string) => {
    downloadRef.current?.abort();
    const controller = new AbortController();
    downloadRef.current = controller;
    setDownloadError("");
    try {
      await downloadTaskFile(id, controller.signal);
    } catch {
      if (!controller.signal.aborted) setDownloadError(t("history.downloadFailed"));
    }
  };
  const [previewTaskId, setPreviewTaskId] = useState<string | null>(null);
  const [previewTaskType, setPreviewTaskType] = useState<string | null>(null);

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await api.delete(`/api/documents/${id}`);
      setItems((prev) => prev.filter((item) => item.id !== id));
      setTotal((prev) => prev - 1);
      setConfirmId(null);
    } catch (err) {
      setConfirmId(null);
      setDownloadError(err instanceof ApiError ? err.message : t("history.deleteFailed"));
    } finally {
      setDeletingId(null);
    }
  };

  const handlePreview = (taskId: string, taskType: string) => {
    setPreviewTaskId(taskId);
    setPreviewTaskType(taskType);
  };

  const handleClosePreview = () => {
    setPreviewTaskId(null);
    setPreviewTaskType(null);
  };

  useEffect(() => {
    if (!loading && !user) {
      router.push("/login");
    }
  }, [loading, user, router]);

  useEffect(() => {
    if (!user) return;
    const controller = new AbortController();
    setFetching(true);
    setLoadFailed(false);
    api
      .get<{ items: HistoryItem[]; total: number }>(
        `/api/documents/history?page=${page}&page_size=20`,
        { signal: controller.signal }
      )
      .then((res) => {
        if (controller.signal.aborted) return;
        setItems(res.items);
        setTotal(res.total);
      })
      .catch(() => { if (!controller.signal.aborted) setLoadFailed(true); })
      .finally(() => { if (!controller.signal.aborted) setFetching(false); });
    return () => controller.abort();
  }, [user, page, reload]);

  if (loading || !user) return null;

  const totalPages = Math.ceil(total / 20);
  const showPagination = total > 20;

  return (
    <div className="relative flex min-h-screen flex-col">
      <div className="paper-grain pointer-events-none fixed inset-0 z-0" aria-hidden="true" />
      <div className="relative z-10 flex flex-1 flex-col">
        <SiteNav />
        <main className="mx-auto w-full max-w-4xl flex-1 px-4 pb-20 pt-8 md:px-8">
          <header className="mb-8 flex items-end justify-between gap-4">
            <div>
              <h1 className="font-content text-title-lg text-primary">{t("history.title")}</h1>
              {total > 0 && !fetching && (
                <p className="mt-1 text-sm text-muted tabular">{t("history.count", { count: total })}</p>
              )}
            </div>
            <Button variant="secondary" size="sm" href="/convert">
              <Plus className="h-4 w-4" strokeWidth={2} />
              {t("history.newConvert")}
            </Button>
          </header>

          {fetching && items.length === 0 && (
            <div className="space-y-2" aria-busy="true">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-[72px] animate-pulse rounded-lg border border-border bg-card" />
              ))}
            </div>
          )}

          {loadFailed && (
            <div role="alert" className="flex flex-col items-center gap-3 rounded-xl border border-error-bg bg-error-bg/50 px-6 py-10 text-center">
              <AlertCircle className="h-6 w-6 text-error-fg" strokeWidth={1.75} />
              <p className="text-sm text-error-fg">{t("history.loadFailed")}</p>
              <Button variant="secondary" size="sm" onClick={() => setReload((v) => v + 1)}>
                <RefreshCw className="h-3.5 w-3.5" strokeWidth={2} />
                {t("history.retry")}
              </Button>
            </div>
          )}
          {downloadError && (
            <div role="alert" className="mb-4 flex items-start gap-2.5 rounded-md bg-error-bg px-4 py-3 text-sm text-error-fg">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} />
              <span>{downloadError}</span>
            </div>
          )}

          {!fetching && !loadFailed && items.length === 0 && (
            <div className="flex flex-col items-center rounded-xl border border-dashed border-border-strong px-6 py-16 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-well text-faint">
                <FileText className="h-6 w-6" strokeWidth={1.5} />
              </span>
              <p className="mt-4 font-content text-title-md text-primary">{t("history.empty")}</p>
              <Button variant="secondary" size="sm" href="/convert" className="mt-5">
                {t("history.startFirst")}
              </Button>
            </div>
          )}

          {items.length > 0 && (
            <ul className="overflow-hidden rounded-xl border border-border bg-card shadow-md">
              {items.map((item, idx) => {
                const isExpired = item.file_status === "expired";
                const glyph = item.task_type ? TASK_GLYPH[item.task_type] : null;
                const canAct = !isExpired && item.task_id && item.task_status === "success";
                const confirming = confirmId === item.id;
                return (
                  <li
                    key={item.id}
                    className={cn(
                      "transition-colors",
                      idx !== 0 && "border-t border-border-soft",
                      isExpired && "bg-well/30"
                    )}
                  >
                    {/* ≤640px 换成两行：首行「图标 + 文件名 + 类型·大小·日期」，次行右对齐状态徽章与操作按钮。
                        原先三者挤在一行，会把文本列压到 74–152px，日期被 truncate 吃掉。 */}
                    <div className="flex flex-col gap-2.5 px-4 py-4 md:flex-row md:items-center md:gap-4 md:px-5">
                      <div className="flex min-w-0 items-center gap-3 md:flex-1 md:gap-4">
                        <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-lg", isExpired ? "bg-well text-faint" : "bg-brand-surface text-brand")}>
                          {glyph ? <ToolGlyph kind={glyph} size={28} /> : <FileText className="h-5 w-5" strokeWidth={1.75} />}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-primary">{item.filename}</p>
                          <p className="mt-0.5 truncate text-xs text-muted">
                            {item.task_type && TASK_TYPE_LABEL_KEYS[item.task_type] ? t(TASK_TYPE_LABEL_KEYS[item.task_type]) : item.task_type || "—"}
                            {" · "}{formatSize(item.file_size)}
                            {" · "}{formatTime(item.created_at, locale)}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center justify-end gap-2">
                        {isExpired && (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-well px-2.5 py-0.5 text-xs text-muted">
                            <span className="h-1.5 w-1.5 rounded-full border border-muted" aria-hidden="true" />
                            {t("history.expired")}
                          </span>
                        )}
                        {!isExpired && item.task_status && STATUS_LABEL_KEYS[item.task_status] && (
                          <StatusBadge status={item.task_status} label={t(STATUS_LABEL_KEYS[item.task_status])} />
                        )}
                        {canAct && (
                          <div className="ml-1 flex items-center gap-0.5">
                            <button
                              onClick={() => handlePreview(item.task_id!, item.task_type!)}
                              className="flex h-8 w-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-brand-surface hover:text-brand"
                              title={t("history.preview")}
                              aria-label={t("history.preview")}
                            >
                              <Eye className="h-4 w-4" strokeWidth={1.75} />
                            </button>
                            <button
                              onClick={() => handleDownload(item.task_id!)}
                              className="flex h-8 w-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-brand-surface hover:text-brand"
                              title={t("history.download")}
                              aria-label={t("history.download")}
                            >
                              <Download className="h-4 w-4" strokeWidth={1.75} />
                            </button>
                          </div>
                        )}
                        <button
                          onClick={() => setConfirmId(confirming ? null : item.id)}
                          className={cn(
                            "flex h-8 w-8 items-center justify-center rounded-md transition-colors",
                            confirming ? "bg-error-bg text-error-fg" : "text-muted hover:bg-error-bg hover:text-error-fg"
                          )}
                          title={t("history.delete")}
                          aria-label={t("history.delete")}
                          aria-expanded={confirming}
                        >
                          <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                        </button>
                      </div>
                    </div>
                    {confirming && (
                      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-soft bg-well/50 px-4 py-3 md:px-5 animate-fade-in">
                        <p className="text-[13px] text-secondary">{t("history.deleteTitle")}</p>
                        <div className="flex items-center gap-2">
                          <Button variant="ghost" size="sm" onClick={() => setConfirmId(null)}>
                            {t("cancel.button")}
                          </Button>
                          <Button variant="danger" size="sm" onClick={() => handleDelete(item.id)} disabled={deletingId === item.id}>
                            {t("history.delete")}
                          </Button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          {showPagination && (
            <nav className="mt-6 flex items-center justify-center gap-3" aria-label={t("history.pagination")}>
              <Button variant="secondary" size="sm" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}>
                <ChevronLeft className="h-4 w-4" strokeWidth={2} />
                {t("history.prevPage")}
              </Button>
              <span className="tabular text-sm text-tertiary">
                {t("history.pageInfo", { current: page, total: totalPages })}
              </span>
              <Button variant="secondary" size="sm" onClick={() => setPage((p) => p + 1)} disabled={page >= totalPages}>
                {t("history.nextPage")}
                <ChevronRight className="h-4 w-4" strokeWidth={2} />
              </Button>
            </nav>
          )}

          {/* 站内预览：紧贴列表下方 */}
          {previewTaskId && previewTaskType && (
            <FilePreview
              taskId={previewTaskId}
              taskType={previewTaskType}
              open={true}
              onClose={handleClosePreview}
            />
          )}
        </main>
        <SiteFooter compact width="wide" />
      </div>
    </div>
  );
}
