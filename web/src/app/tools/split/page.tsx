"use client";

import { useState, useCallback } from "react";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useToolPage } from "@/lib/useToolPage";
import { ToolPageLayout } from "@/components/ToolPageLayout";
import { Dropzone, FileChip } from "@/components/ui/Dropzone";
import { Field, TextInput } from "@/components/ui/Form";
import { Button } from "@/components/ui/Button";

const MAX_SIZE = 20 * 1024 * 1024;

export default function SplitPage() {
  const { t } = useI18n();
  const [file, setFile] = useState<File | null>(null);
  const [pages, setPages] = useState("");
  const [localError, setLocalError] = useState("");

  const createTask = useCallback(async (documentIds: string[]) => {
    const task = await api.post<{ id: string }>("/api/tasks/create", {
      document_id: documentIds[0],
      task_type: "pdf_split",
      params: { pages },
    });
    return task.id;
  }, [pages]);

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
    if (!pages.trim()) {
      setLocalError(t("pdf.split.pagesRequired"));
      return;
    }
    setLocalError("");
    await tool.uploadAndRun([file]);
  };

  const handleReset = () => {
    tool.reset();
    setFile(null);
    setPages("");
    setLocalError("");
  };

  return (
    <ToolPageLayout
      title={t("taskType.pdfSplit")}
      subtitle={t("pdf.split.subtitle")}
      glyph="pdf_split"
      stage={tool.stage}
      uploadProgress={tool.uploadProgress}
      conversionProgress={tool.conversionProgress}
      progressDetail={tool.progressDetail}
      canCancel={tool.canCancel}
      onCancel={tool.cancel}
      taskStatus={tool.taskStatus}
      error={localError || tool.error}
      taskId={tool.taskId}
      taskType="pdf_split"
      canPreview
      showPreview={tool.showPreview}
      previewLabel={t("convert.previewPdf")}
      downloadLabel={t("imagesToPdf.downloadPdf")}
      convertingLabel={t("pdf.split.busy")}
      doneLabel={t("pdf.split.done")}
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
        <Field label={t("pdf.split.pages")} htmlFor="split-pages" hint={t("pdf.split.hint")}>
          <TextInput
            id="split-pages"
            value={pages}
            onChange={(e) => setPages(e.target.value)}
            placeholder={t("pdf.split.placeholder")}
            className="tabular"
            autoComplete="off"
            spellCheck={false}
          />
        </Field>
      )}

      <Button size="lg" onClick={handleStart} disabled={!file || !pages.trim()} className="w-full">
        {t("pdf.split.start")}
      </Button>
    </ToolPageLayout>
  );
}
