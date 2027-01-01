"use client";

import { useState, useCallback } from "react";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useToolPage } from "@/lib/useToolPage";
import { ToolPageLayout } from "@/components/ToolPageLayout";
import { Dropzone, FileChip } from "@/components/ui/Dropzone";
import { Field, SegmentedChoice, TextInput } from "@/components/ui/Form";
import { Button } from "@/components/ui/Button";

const MAX_SIZE = 20 * 1024 * 1024;
const ANGLE_OPTIONS = [
  { value: 90, label: "pdf.rotate.clockwise" },
  { value: 180, label: "pdf.rotate.halfTurn" },
  { value: 270, label: "pdf.rotate.counterclockwise" },
] as const;

export default function RotatePage() {
  const { t } = useI18n();
  const [file, setFile] = useState<File | null>(null);
  const [angle, setAngle] = useState(90);
  const [pages, setPages] = useState("all");
  const [localError, setLocalError] = useState("");

  const createTask = useCallback(async (documentIds: string[]) => {
    const task = await api.post<{ id: string }>("/api/tasks/create", {
      document_id: documentIds[0],
      task_type: "pdf_rotate",
      params: { angle, pages },
    });
    return task.id;
  }, [angle, pages]);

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
    setAngle(90);
    setPages("all");
    setLocalError("");
  };

  return (
    <ToolPageLayout
      title={t("taskType.pdfRotate")}
      subtitle={t("pdf.rotate.subtitle")}
      glyph="pdf_rotate"
      stage={tool.stage}
      uploadProgress={tool.uploadProgress}
      conversionProgress={tool.conversionProgress}
      progressDetail={tool.progressDetail}
      canCancel={tool.canCancel}
      onCancel={tool.cancel}
      taskStatus={tool.taskStatus}
      error={localError || tool.error}
      taskId={tool.taskId}
      taskType="pdf_rotate"
      canPreview
      showPreview={tool.showPreview}
      previewLabel={t("convert.previewPdf")}
      downloadLabel={t("imagesToPdf.downloadPdf")}
      convertingLabel={t("pdf.rotate.busy")}
      doneLabel={t("pdf.rotate.done")}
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
          <Field label={t("pdf.rotate.angle")}>
            <SegmentedChoice
              label={t("pdf.rotate.angle")}
              options={ANGLE_OPTIONS.map((opt) => ({ value: opt.value, label: t(opt.label) }))}
              value={angle}
              onChange={setAngle}
            />
          </Field>

          <Field label={t("pdf.rotate.pages")} htmlFor="rotate-pages" hint={t("pdf.rotate.hint")}>
            <TextInput
              id="rotate-pages"
              value={pages}
              onChange={(e) => setPages(e.target.value)}
              placeholder={t("pdf.rotate.placeholder")}
              className="tabular"
              autoComplete="off"
              spellCheck={false}
            />
          </Field>
        </>
      )}

      <Button size="lg" onClick={handleStart} disabled={!file} className="w-full">
        {t("pdf.rotate.start")}
      </Button>
    </ToolPageLayout>
  );
}
