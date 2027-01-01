"use client";

import { useState, useCallback, Suspense } from "react";
import { useRouter } from "next/navigation";
import { Info } from "lucide-react";
import { api } from "@/lib/api";
import type { OcrOutputFormat as OutputFormat } from "@/task-types";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { useToolPage } from "@/lib/useToolPage";
import { ToolPageLayout } from "@/components/ToolPageLayout";
import { Dropzone, FileChip } from "@/components/ui/Dropzone";
import { Field, SegmentedChoice } from "@/components/ui/Form";
import { Button } from "@/components/ui/Button";

const ACCEPTED_TYPES = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
];

const MAX_SIZE = 20 * 1024 * 1024;

const OUTPUT_FORMATS: { value: OutputFormat; labelKey: "ocr.formatDocx" | "ocr.formatTxt" | "ocr.formatSearchablePdf" }[] = [
  { value: "docx", labelKey: "ocr.formatDocx" },
  { value: "txt", labelKey: "ocr.formatTxt" },
  { value: "searchable_pdf", labelKey: "ocr.formatSearchablePdf" },
];

export default function OcrPage() {
  return (
    <Suspense>
      <OcrPageInner />
    </Suspense>
  );
}

function OcrPageInner() {
  const { user, loading } = useAuth();
  const { t } = useI18n();
  const router = useRouter();

  const [file, setFile] = useState<File | null>(null);
  const [outputFormat, setOutputFormat] = useState<OutputFormat>("docx");
  const [localError, setLocalError] = useState("");

  const createTask = useCallback(
    async (documentIds: string[]) => {
      const task = await api.post<{ id: string; status: string }>(
        "/api/tasks/create",
        {
          document_id: documentIds[0],
          task_type: "ocr_to_word",
          params: { output_format: outputFormat },
        }
      );
      return task.id;
    },
    [outputFormat]
  );

  const tool = useToolPage({ createTask });

  const handleFiles = (picked: File[]) => {
    const f = picked[0];
    if (!f) return;
    const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
    const validExts = ["pdf", "png", "jpg", "jpeg", "webp"];
    if (!ACCEPTED_TYPES.includes(f.type) && !validExts.includes(ext)) {
      setLocalError(t("convert.unsupportedFormat"));
      return;
    }
    if (f.size > MAX_SIZE) {
      setLocalError(t("convert.fileTooLarge"));
      return;
    }
    setFile(f);
    setLocalError("");
  };

  const handleSubmit = async () => {
    if (!file || loading) return;
    if (!user) {
      router.push("/login");
      return;
    }
    setLocalError("");
    await tool.uploadAndRun([file]);
  };

  const handleReset = () => {
    tool.reset();
    setFile(null);
    setLocalError("");
  };

  return (
    <ToolPageLayout
      title={t("ocr.title")}
      subtitle={t("ocr.subtitle")}
      glyph="ocr_to_word"
      stage={tool.stage}
      uploadProgress={tool.uploadProgress}
      conversionProgress={tool.conversionProgress}
      progressDetail={tool.progressDetail}
      canCancel={tool.canCancel}
      onCancel={tool.cancel}
      taskStatus={tool.taskStatus}
      error={localError || tool.error}
      taskId={tool.taskId}
      taskType="ocr_to_word"
      canPreview
      showPreview={tool.showPreview}
      previewLabel={t("ocr.preview")}
      downloadLabel={t("ocr.download")}
      convertingLabel={
        tool.uploadProgress < 100
          ? t("ocr.uploading", { progress: tool.uploadProgress })
          : t("ocr.converting")
      }
      doneLabel={t("ocr.done")}
      backLabel={t("nav.backHome")}
      uploadingLabel={t("ocr.uploading", { progress: tool.uploadProgress })}
      retryLabel={t("ocr.retry")}
      continueLabel={t("ocr.continue")}
      onDownload={tool.download}
      onPreview={tool.preview}
      onClosePreview={tool.closePreview}
      onReset={handleReset}
    >
      <Dropzone
        onFiles={handleFiles}
        accept=".pdf,.png,.jpg,.jpeg,.webp"
        label={t("ocr.dropzone")}
        hint={t("ocr.dropzoneHint")}
      >
        {file && (
          <FileChip file={file} onRemove={() => setFile(null)} removeLabel={t("convert.removeFile")} />
        )}
      </Dropzone>

      <Field label={t("ocr.outputFormat")}>
        <SegmentedChoice
          label={t("ocr.outputFormat")}
          options={OUTPUT_FORMATS.map((fmt) => ({ value: fmt.value, label: t(fmt.labelKey) }))}
          value={outputFormat}
          onChange={setOutputFormat}
          className="max-sm:!grid-cols-1"
        />
      </Field>

      {!loading && !user && (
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

      <Button size="lg" onClick={handleSubmit} disabled={!file || loading} className="w-full">
        {t("ocr.startConvert")}
      </Button>
    </ToolPageLayout>
  );
}
