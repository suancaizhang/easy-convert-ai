"use client";

import { useState, useCallback, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, Info, Trash2 } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { useToolPage } from "@/lib/useToolPage";
import { ToolPageLayout } from "@/components/ToolPageLayout";
import { Dropzone, FileChip } from "@/components/ui/Dropzone";
import { SegmentedChoice } from "@/components/ui/Form";
import { Button } from "@/components/ui/Button";
import type { GlyphKind } from "@/components/ui/ToolGlyph";
import type { TranslationKeys } from "@/i18n/types";

const ALLOWED_TYPES = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "image/png",
  "image/jpeg",
  "image/webp",
];

const MAX_SIZE = 20 * 1024 * 1024;

const TASK_TYPE_OPTIONS: Record<string, { labelKey: keyof TranslationKeys; value: string }[]> = {
  pdf: [
    { labelKey: "taskType.pdfToWord", value: "pdf_to_word" },
    { labelKey: "taskType.pdfToImage", value: "pdf_to_image" },
  ],
  docx: [{ labelKey: "taskType.wordToPdf", value: "word_to_pdf" }],
  xlsx: [{ labelKey: "taskType.excelToPdf", value: "excel_to_pdf" }],
  pptx: [{ labelKey: "taskType.pptToPdf", value: "ppt_to_pdf" }],
  png: [
    { labelKey: "taskType.ocrToWord", value: "ocr_to_word" },
    { labelKey: "taskType.imagesToPdf", value: "images_to_pdf" },
  ],
  jpg: [
    { labelKey: "taskType.ocrToWord", value: "ocr_to_word" },
    { labelKey: "taskType.imagesToPdf", value: "images_to_pdf" },
  ],
  webp: [
    { labelKey: "taskType.ocrToWord", value: "ocr_to_word" },
    { labelKey: "taskType.imagesToPdf", value: "images_to_pdf" },
  ],
};

const VALID_TASK_TYPES = [
  "pdf_to_word",
  "pdf_to_image",
  "word_to_pdf",
  "excel_to_pdf",
  "ppt_to_pdf",
  "images_to_pdf",
  "ocr_to_word",
] as const;

const TASK_TO_ACCEPT_EXT: Record<string, string[]> = {
  pdf_to_word: ["pdf"],
  pdf_to_image: ["pdf"],
  word_to_pdf: ["docx"],
  excel_to_pdf: ["xlsx"],
  ppt_to_pdf: ["pptx"],
  images_to_pdf: ["png", "jpg", "jpeg", "webp"],
  ocr_to_word: ["png", "jpg", "jpeg", "webp"],
};

const TASK_GLYPH: Record<string, GlyphKind> = {
  pdf_to_word: "pdf_to_word",
  pdf_to_image: "pdf_to_image",
  word_to_pdf: "word_to_pdf",
  excel_to_pdf: "excel_to_pdf",
  ppt_to_pdf: "ppt_to_pdf",
  images_to_pdf: "images_to_pdf",
  ocr_to_word: "ocr_to_word",
};

const PREVIEWABLE_TYPES: Record<string, boolean> = {
  pdf_to_word: true,
  pdf_to_image: true,
  word_to_pdf: true,
  excel_to_pdf: true,
  ppt_to_pdf: true,
  images_to_pdf: true,
  ocr_to_word: true,
};

const PREVIEW_LABEL_KEYS: Record<string, keyof TranslationKeys> = {
  pdf_to_image: "convert.previewImage",
  word_to_pdf: "convert.previewPdf",
  excel_to_pdf: "convert.previewPdf",
  ppt_to_pdf: "convert.previewPdf",
  images_to_pdf: "convert.previewPdf",
  pdf_to_word: "convert.previewDocx",
  ocr_to_word: "convert.previewDocx",
};

const TASK_LABEL_KEYS: Record<string, keyof TranslationKeys> = {
  pdf_to_word: "taskType.pdfToWord",
  pdf_to_image: "taskType.pdfToImage",
  word_to_pdf: "taskType.wordToPdf",
  excel_to_pdf: "taskType.excelToPdf",
  ppt_to_pdf: "taskType.pptToPdf",
  images_to_pdf: "taskType.imagesToPdf",
  ocr_to_word: "taskType.ocrToWord",
};

function extOf(f: File): string {
  const name = f.name.toLowerCase();
  if (name.endsWith(".pdf")) return "pdf";
  if (name.endsWith(".docx")) return "docx";
  if (name.endsWith(".xlsx")) return "xlsx";
  if (name.endsWith(".pptx")) return "pptx";
  if (name.endsWith(".png")) return "png";
  if (name.endsWith(".jpg") || name.endsWith(".jpeg")) return "jpg";
  if (name.endsWith(".webp")) return "webp";
  return "";
}

export default function ConvertPage() {
  return (
    <Suspense>
      <ConvertPageInner />
    </Suspense>
  );
}

function ConvertPageInner() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const { t } = useI18n();
  const searchParams = useSearchParams();

  const presetTaskType = (() => {
    const param = searchParams.get("taskType");
    if (param && (VALID_TASK_TYPES as readonly string[]).includes(param)) {
      return param;
    }
    return null;
  })();

  const [file, setFile] = useState<File | null>(null);
  const [taskType, setTaskType] = useState(presetTaskType || "");
  const [localError, setLocalError] = useState("");
  const [documentId, setDocumentId] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const createTask = useCallback(async (documentIds: string[]) => {
    setDocumentId(documentIds[0]);
    const task = await api.post<{ id: string; status: string }>(
      "/api/tasks/create",
      { document_id: documentIds[0], task_type: taskType }
    );
    return task.id;
  }, [taskType]);

  const tool = useToolPage({ createTask });

  const handleFiles = useCallback((picked: File[]) => {
    const f = picked[0];
    if (!f) return;
    if (!ALLOWED_TYPES.includes(f.type) && !extOf(f)) {
      setLocalError(t("convert.unsupportedFormat"));
      return;
    }
    if (f.size > MAX_SIZE) {
      setLocalError(t("convert.fileTooLarge"));
      return;
    }

    const ext = extOf(f);

    if (presetTaskType) {
      const allowedExts = TASK_TO_ACCEPT_EXT[presetTaskType] || [];
      if (!allowedExts.includes(ext)) {
        setLocalError(t("convert.formatMismatch", { formats: allowedExts.map((e) => `.${e}`).join(", ") }));
        return;
      }
    }

    setFile(f);
    setLocalError("");

    if (!presetTaskType) {
      const options = TASK_TYPE_OPTIONS[ext];
      if (options && options.length === 1) {
        setTaskType(options[0].value);
      } else {
        setTaskType("");
      }
    }
  }, [presetTaskType, t]);

  const handleUploadAndConvert = async () => {
    if (!file || !taskType || loading) return;
    if (taskType === "ocr_to_word" && !user) {
      router.push("/login");
      return;
    }
    setLocalError("");
    await tool.uploadAndRun([file]);
  };

  const handleReset = () => {
    tool.reset();
    setFile(null);
    setTaskType(presetTaskType || "");
    setLocalError("");
    setDocumentId("");
    setConfirmDelete(false);
  };

  const handleDelete = async () => {
    if (!documentId) return;
    setDeleting(true);
    try {
      await api.delete(`/api/documents/${documentId}`);
      handleReset();
    } catch (err) {
      setLocalError(err instanceof ApiError ? err.message : t("convert.deleteFailed"));
      setConfirmDelete(false);
    } finally {
      setDeleting(false);
    }
  };

  const handleRemoveFile = () => {
    setFile(null);
    if (!presetTaskType) {
      setTaskType("");
    }
    setLocalError("");
  };

  const ext = file ? extOf(file) : "";
  const options = ext ? TASK_TYPE_OPTIONS[ext] || [] : [];

  const acceptFilter = presetTaskType
    ? (TASK_TO_ACCEPT_EXT[presetTaskType] || []).map((e) => `.${e}`).join(",")
    : ".pdf,.docx,.xlsx,.pptx,.png,.jpg,.jpeg,.webp";

  const pageTitle = presetTaskType && TASK_LABEL_KEYS[presetTaskType]
    ? t(TASK_LABEL_KEYS[presetTaskType])
    : t("convert.title");

  const canPreview = !!(taskType && PREVIEWABLE_TYPES[taskType]);
  const previewLabel = taskType && PREVIEW_LABEL_KEYS[taskType]
    ? t(PREVIEW_LABEL_KEYS[taskType])
    : t("convert.previewFile");

  // 删除已上传文件：两步确认，不用浏览器原生 confirm
  const deleteButton = documentId ? (
    confirmDelete ? (
      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
        <span className="text-xs text-tertiary">{t("convert.deleteConfirm")}</span>
        <Button variant="danger" size="sm" onClick={handleDelete} disabled={deleting}>
          {t("convert.deleteFile")}
        </Button>
        <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(false)}>
          {t("cancel.button")}
        </Button>
      </div>
    ) : (
      <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(true)} className="text-muted">
        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
        {t("convert.deleteFile")}
      </Button>
    )
  ) : null;

  const guestFooter = !user ? (
    <p className="text-center text-[13px] text-muted">
      {t("convert.guestNote")}
      <a href="/register" className="font-medium text-brand underline decoration-brand/30 underline-offset-2 transition-colors hover:decoration-brand">
        {t("convert.guestRegister")}
      </a>
      {t("convert.guestSuffix")}
    </p>
  ) : null;

  const ocrNeedsLogin = !loading && !user && taskType === "ocr_to_word";

  return (
    <ToolPageLayout
      title={pageTitle}
      glyph={presetTaskType ? TASK_GLYPH[presetTaskType] : (taskType ? TASK_GLYPH[taskType] : "pdf_to_word")}
      stage={tool.stage}
      uploadProgress={tool.uploadProgress}
      conversionProgress={tool.conversionProgress}
      progressDetail={tool.progressDetail}
      canCancel={tool.canCancel}
      onCancel={tool.cancel}
      taskStatus={tool.taskStatus}
      error={localError || tool.error}
      taskId={tool.taskId}
      taskType={taskType}
      canPreview={canPreview}
      showPreview={tool.showPreview}
      previewLabel={previewLabel}
      downloadLabel={t("convert.download")}
      convertingLabel={tool.uploadProgress < 100 ? t("convert.uploading", { progress: tool.uploadProgress }) : t("convert.converting")}
      doneLabel={t("convert.done")}
      backLabel={t("nav.backHome")}
      uploadingLabel={t("convert.uploading", { progress: tool.uploadProgress })}
      retryLabel={t("convert.retry")}
      continueLabel={t("convert.continue")}
      onDownload={tool.download}
      onPreview={tool.preview}
      onClosePreview={tool.closePreview}
      onReset={handleReset}
      extraActions={deleteButton}
      footer={guestFooter}
    >
      <Dropzone
        onFiles={handleFiles}
        accept={acceptFilter}
        label={t("convert.dropzone")}
        hint={
          presetTaskType
            ? t("convert.dropzoneHintPreset", { formats: (TASK_TO_ACCEPT_EXT[presetTaskType] || []).map((e) => e.toUpperCase()).join(", ") })
            : t("convert.dropzoneHint")
        }
      >
        {file && (
          <FileChip file={file} onRemove={handleRemoveFile} removeLabel={t("convert.removeFile")} />
        )}
      </Dropzone>

      {file && !presetTaskType && options.length > 1 && (
        <div>
          <p className="mb-2 text-[13px] font-medium text-secondary">{t("convert.selectType")}</p>
          <SegmentedChoice
            label={t("convert.selectType")}
            options={options.map((opt) => ({ value: opt.value, label: t(opt.labelKey) }))}
            value={taskType}
            onChange={setTaskType}
          />
        </div>
      )}

      {file && !presetTaskType && options.length === 1 && (
        <div className="flex items-center gap-2.5 rounded-md bg-brand-surface/70 px-3.5 py-2.5 text-sm text-secondary">
          <Check className="h-4 w-4 shrink-0 text-brand" strokeWidth={2.25} />
          <span>
            {t("convert.conversionType")}
            <span className="font-medium text-primary">{t(options[0].labelKey)}</span>
          </span>
        </div>
      )}

      {ocrNeedsLogin && (
        <div className="flex items-start gap-2.5 rounded-md bg-accent-surface px-3.5 py-2.5 text-[13px] text-accent-text">
          <Info className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} />
          <span>
            {t("ocr.loginRequired")}
            <a href="/login" className="font-medium underline underline-offset-2 hover:text-accent">
              {t("ocr.loginLink")}
            </a>
          </span>
        </div>
      )}

      <Button
        size="lg"
        onClick={handleUploadAndConvert}
        disabled={!file || !taskType || loading}
        className="w-full"
      >
        {t("convert.startConvert")}
      </Button>
    </ToolPageLayout>
  );
}
