"use client";

import { useState, useCallback } from "react";
import { ArrowDown, ArrowUp, FileText, X } from "lucide-react";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useToolPage } from "@/lib/useToolPage";
import { ToolPageLayout } from "@/components/ToolPageLayout";
import { Dropzone, formatSize } from "@/components/ui/Dropzone";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";

const MAX_FILES = 20;
const MAX_SIZE = 20 * 1024 * 1024;
const ALLOWED_TYPES = ["application/pdf", "image/png", "image/jpeg", "image/webp"];

export default function MergePage() {
  const { t } = useI18n();
  const [files, setFiles] = useState<File[]>([]);
  const [localError, setLocalError] = useState("");

  const createTask = useCallback(async (documentIds: string[]) => {
    const task = await api.post<{ id: string }>("/api/tasks/create", {
      document_id: documentIds[0],
      task_type: "pdf_merge",
      source_document_ids: documentIds,
    });
    return task.id;
  }, []);

  const tool = useToolPage({ createTask });

  const addFiles = (incoming: File[]) => {
    const valid: File[] = [];

    for (const f of incoming) {
      const ext = f.name.split(".").pop()?.toLowerCase() || "";
      if (!ALLOWED_TYPES.includes(f.type) && !["pdf", "png", "jpg", "jpeg", "webp"].includes(ext)) {
        setLocalError(t("pdf.merge.unsupported"));
        continue;
      }
      if (f.size > MAX_SIZE) {
        setLocalError(t("imagesToPdf.fileTooLarge", { name: f.name }));
        continue;
      }
      valid.push(f);
    }

    setFiles((prev) => {
      const combined = [...prev, ...valid];
      if (combined.length > MAX_FILES) {
        setLocalError(t("pdf.merge.maxFiles", { max: MAX_FILES }));
        return combined.slice(0, MAX_FILES);
      }
      return combined;
    });
  };

  const handleRemove = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
    setLocalError("");
  };

  const handleMove = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= files.length) return;
    setFiles((prev) => {
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const handleStart = async () => {
    if (files.length < 2) {
      setLocalError(t("pdf.merge.minFiles"));
      return;
    }
    setLocalError("");
    await tool.uploadAndRun(files);
  };

  const handleReset = () => {
    tool.reset();
    setFiles([]);
    setLocalError("");
  };

  return (
    <ToolPageLayout
      title={t("taskType.pdfMerge")}
      subtitle={t("pdf.merge.subtitle")}
      glyph="pdf_merge"
      stage={tool.stage}
      uploadProgress={tool.uploadProgress}
      conversionProgress={tool.conversionProgress}
      progressDetail={tool.progressDetail}
      canCancel={tool.canCancel}
      onCancel={tool.cancel}
      taskStatus={tool.taskStatus}
      error={localError || tool.error}
      taskId={tool.taskId}
      taskType="pdf_merge"
      canPreview
      showPreview={tool.showPreview}
      previewLabel={t("convert.previewPdf")}
      downloadLabel={t("imagesToPdf.downloadPdf")}
      convertingLabel={t("pdf.merge.busy")}
      doneLabel={t("pdf.merge.done")}
      onDownload={tool.download}
      onPreview={tool.preview}
      onClosePreview={tool.closePreview}
      onReset={handleReset}
    >
      <Dropzone
        onFiles={addFiles}
        accept=".pdf,.png,.jpg,.jpeg,.webp"
        multiple
        compact={files.length > 0}
        label={files.length ? t("pdf.dropzone") : t("convert.dropzone")}
        hint={t("pdf.merge.hint", { max: MAX_FILES })}
      />

      {files.length > 0 && (
        <div className="space-y-2">
          <p className="text-[13px] font-medium text-secondary">
            {t("pdf.merge.selected", { count: files.length })}
          </p>
          <ol className="space-y-1.5">
            {files.map((f, i) => {
              const ext = (f.name.split(".").pop() ?? "").toUpperCase();
              const isImage = ["PNG", "JPG", "JPEG", "WEBP"].includes(ext);
              return (
                <li
                  key={`${f.name}-${f.size}-${i}`}
                  className="grid grid-cols-[auto_auto_1fr_auto] items-center gap-x-3 gap-y-2 rounded-lg border border-border bg-well/50 px-3 py-2.5 transition-colors hover:bg-well sm:grid-cols-[auto_auto_minmax(0,1fr)_auto_auto_auto]"
                >
                  <span className="tabular w-5 text-center text-xs text-faint">{i + 1}</span>
                  <span className={cn("flex h-8 w-8 items-center justify-center rounded-md", isImage ? "bg-accent-surface text-accent-text" : "bg-brand-surface text-brand")}>
                    <FileText className="h-4 w-4" strokeWidth={1.75} />
                  </span>
                  {/* 文件名：永远拿到剩余宽度，不被类型/大小挤掉 */}
                  <span className="min-w-0 truncate text-sm text-primary">{f.name}</span>
                  <span className="col-start-3 flex items-center gap-2 text-xs text-muted sm:col-start-auto sm:shrink-0">
                    <span>{ext} · {formatSize(f.size)}</span>
                    <span className="inline-flex sm:hidden">
                      <button type="button" onClick={() => handleMove(i, -1)} aria-label={t("pdf.merge.moveUp")} disabled={i === 0} className="flex h-7 w-7 items-center justify-center rounded-md text-muted hover:bg-card hover:text-brand disabled:opacity-30">
                        <ArrowUp className="h-3.5 w-3.5" strokeWidth={2} />
                      </button>
                      <button type="button" onClick={() => handleMove(i, 1)} aria-label={t("pdf.merge.moveDown")} disabled={i === files.length - 1} className="flex h-7 w-7 items-center justify-center rounded-md text-muted hover:bg-card hover:text-brand disabled:opacity-30">
                        <ArrowDown className="h-3.5 w-3.5" strokeWidth={2} />
                      </button>
                      <button type="button" onClick={() => handleRemove(i)} aria-label={t("convert.removeFile")} className="flex h-7 w-7 items-center justify-center rounded-md text-muted hover:bg-error-bg hover:text-error-fg">
                        <X className="h-4 w-4" strokeWidth={2} />
                      </button>
                    </span>
                  </span>
                  <span className="hidden shrink-0 sm:inline-flex">
                    <button type="button" onClick={() => handleMove(i, -1)} aria-label={t("pdf.merge.moveUp")} disabled={i === 0} className="flex h-8 w-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-card hover:text-brand disabled:opacity-30 disabled:hover:bg-transparent">
                      <ArrowUp className="h-4 w-4" strokeWidth={2} />
                    </button>
                    <button type="button" onClick={() => handleMove(i, 1)} aria-label={t("pdf.merge.moveDown")} disabled={i === files.length - 1} className="flex h-8 w-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-card hover:text-brand disabled:opacity-30 disabled:hover:bg-transparent">
                      <ArrowDown className="h-4 w-4" strokeWidth={2} />
                    </button>
                    <button type="button" onClick={() => handleRemove(i)} aria-label={t("convert.removeFile")} className="flex h-8 w-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-error-bg hover:text-error-fg">
                      <X className="h-4 w-4" strokeWidth={2} />
                    </button>
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      )}

      <Button size="lg" onClick={handleStart} disabled={files.length < 2} className="w-full">
        {t("pdf.merge.start", { count: files.length })}
      </Button>
    </ToolPageLayout>
  );
}
