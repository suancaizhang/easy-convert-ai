"use client";

import { useState, useCallback } from "react";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useToolPage } from "@/lib/useToolPage";
import { ToolPageLayout } from "@/components/ToolPageLayout";
import { Dropzone, FileChip } from "@/components/ui/Dropzone";
import { Field, SegmentedChoice } from "@/components/ui/Form";
import { Button } from "@/components/ui/Button";

const MAX_SIZE = 20 * 1024 * 1024;
const QUALITY_OPTIONS = [
  { value: "low", label: "pdf.compress.low" },
  { value: "medium", label: "pdf.compress.medium" },
  { value: "high", label: "pdf.compress.high" },
] as const;

export default function CompressPage() {
  const { t } = useI18n();
  const [file, setFile] = useState<File | null>(null);
  const [quality, setQuality] = useState("medium");
  const [localError, setLocalError] = useState("");

  const createTask = useCallback(async (documentIds: string[]) => {
    const task = await api.post<{ id: string }>("/api/tasks/create", {
      document_id: documentIds[0],
      task_type: "pdf_compress",
      params: { quality },
    });
    return task.id;
  }, [quality]);

  const tool = useToolPage({ createTask });

  const handleFiles = (picked: File[]) => {
    const f = picked[0];
    if (!f) return;
    if (!f.name.toLowerCase().endsWith(".pdf")) {
      setLocalError(t("pdf.onlyPdf"));
      return;
    }
    if (f.size > MAX_SIZE) {
      setLocalError(t("convert.fileTooLarge"));
      return;
    }
    setFile(f);
    setLocalError("");
  };

  const handleStart = async () => {
    if (!file) return;
    setLocalError("");
    await tool.uploadAndRun([file]);
  };

  const handleReset = () => {
    tool.reset();
    setFile(null);
    setQuality("medium");
    setLocalError("");
  };

  return (
    <ToolPageLayout
      title={t("taskType.pdfCompress")}
      subtitle={t("pdf.compress.subtitle")}
      glyph="pdf_compress"
      stage={tool.stage}
      uploadProgress={tool.uploadProgress}
      conversionProgress={tool.conversionProgress}
      progressDetail={tool.progressDetail}
      canCancel={tool.canCancel}
      onCancel={tool.cancel}
      taskStatus={tool.taskStatus}
      error={localError || tool.error}
      taskId={tool.taskId}
      taskType="pdf_compress"
      canPreview
      showPreview={tool.showPreview}
      previewLabel={t("convert.previewPdf")}
      downloadLabel={t("pdf.compress.download")}
      convertingLabel={t("pdf.compress.busy")}
      doneLabel={t("pdf.compress.done")}
      onDownload={tool.download}
      onPreview={tool.preview}
      onClosePreview={tool.closePreview}
      onReset={handleReset}
    >
      <Dropzone
        onFiles={handleFiles}
        accept=".pdf"
        label={t("pdf.dropzone")}
        hint={t("pdf.maxSize")}
      >
        {file && (
          <FileChip file={file} onRemove={() => setFile(null)} removeLabel={t("convert.removeFile")} />
        )}
      </Dropzone>

      {file && (
        <Field label={t("pdf.compress.quality")}>
          <SegmentedChoice
            label={t("pdf.compress.quality")}
            options={QUALITY_OPTIONS.map((opt) => ({ value: opt.value, label: t(opt.label) }))}
            value={quality}
            onChange={setQuality}
          />
        </Field>
      )}

      <Button size="lg" onClick={handleStart} disabled={!file} className="w-full">
        {t("pdf.compress.start")}
      </Button>
    </ToolPageLayout>
  );
}
