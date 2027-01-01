"use client";

import { useState, useCallback } from "react";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useToolPage } from "@/lib/useToolPage";
import { ToolPageLayout } from "@/components/ToolPageLayout";
import { Dropzone, FileChip } from "@/components/ui/Dropzone";
import { ChoiceButton, Field, RangeInput, TextInput } from "@/components/ui/Form";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";

const MAX_SIZE = 20 * 1024 * 1024;
const POSITION_OPTIONS = [
  { value: "center", label: "pdf.watermark.center" },
  { value: "top-left", label: "pdf.watermark.topLeft" },
  { value: "top-right", label: "pdf.watermark.topRight" },
  { value: "bottom-left", label: "pdf.watermark.bottomLeft" },
  { value: "bottom-right", label: "pdf.watermark.bottomRight" },
] as const;

export default function WatermarkPage() {
  const { t } = useI18n();
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState("");
  const [opacity, setOpacity] = useState(0.3);
  const [position, setPosition] = useState("center");
  const [localError, setLocalError] = useState("");

  const createTask = useCallback(async (documentIds: string[]) => {
    const task = await api.post<{ id: string }>("/api/tasks/create", {
      document_id: documentIds[0],
      task_type: "pdf_watermark",
      params: { text, opacity, position },
    });
    return task.id;
  }, [text, opacity, position]);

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
    if (!text.trim()) {
      setLocalError(t("pdf.watermark.textRequired"));
      return;
    }
    setLocalError("");
    await tool.uploadAndRun([file]);
  };

  const handleReset = () => {
    tool.reset();
    setFile(null);
    setText("");
    setOpacity(0.3);
    setPosition("center");
    setLocalError("");
  };

  return (
    <ToolPageLayout
      title={t("taskType.pdfWatermark")}
      subtitle={t("pdf.watermark.subtitle")}
      glyph="pdf_watermark"
      stage={tool.stage}
      uploadProgress={tool.uploadProgress}
      conversionProgress={tool.conversionProgress}
      progressDetail={tool.progressDetail}
      canCancel={tool.canCancel}
      onCancel={tool.cancel}
      taskStatus={tool.taskStatus}
      error={localError || tool.error}
      taskId={tool.taskId}
      taskType="pdf_watermark"
      canPreview
      showPreview={tool.showPreview}
      previewLabel={t("convert.previewPdf")}
      downloadLabel={t("imagesToPdf.downloadPdf")}
      convertingLabel={t("pdf.watermark.busy")}
      doneLabel={t("pdf.watermark.done")}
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
        <>
          <Field label={t("pdf.watermark.text")} htmlFor="wm-text">
            <TextInput
              id="wm-text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={t("pdf.watermark.placeholder")}
            />
          </Field>

          <Field label={t("pdf.watermark.opacity", { value: Math.round(opacity * 100) })} htmlFor="wm-opacity">
            <RangeInput
              id="wm-opacity"
              min={5}
              max={100}
              value={Math.round(opacity * 100)}
              onChange={(e) => setOpacity(Number(e.target.value) / 100)}
            />
          </Field>

          {/* 位置：居中独占一行，四个角一行，和页面上的实际方位对应 */}
          <Field label={t("pdf.watermark.position")}>
            <div role="radiogroup" aria-label={t("pdf.watermark.position")} className="grid grid-cols-4 gap-2">
              {POSITION_OPTIONS.map((opt) => (
                <ChoiceButton
                  key={opt.value}
                  option={{ value: opt.value, label: t(opt.label) }}
                  selected={position === opt.value}
                  onChange={setPosition}
                  className={cn(opt.value === "center" && "col-span-4")}
                />
              ))}
            </div>
          </Field>
        </>
      )}

      <Button size="lg" onClick={handleStart} disabled={!file || !text.trim()} className="w-full">
        {t("pdf.watermark.start")}
      </Button>
    </ToolPageLayout>
  );
}
