"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";
import { ChevronLeft, ChevronRight, Minus, Plus } from "lucide-react";
import { useI18n } from "@/lib/i18n";

// Bundle the matching worker on this origin; cross-origin workers require an
// unreleased PDF.js wrapper Blob. React-PDF recommends this import form:
// https://github.com/wojtekmaj/react-pdf/tree/v9.2.1#configure-pdfjs-worker
pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url,
).toString();

interface PdfPreviewProps {
  /** PDF 文件的 Blob URL 或 ArrayBuffer */
  file: string | ArrayBuffer;
}

function ToolButton({ onClick, disabled, label, children }: { onClick: () => void; disabled: boolean; label: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="flex h-8 w-8 items-center justify-center rounded-md text-secondary transition-colors hover:bg-well hover:text-primary disabled:opacity-30 disabled:hover:bg-transparent"
    >
      {children}
    </button>
  );
}

export function PdfPreview({ file }: PdfPreviewProps) {
  const { t } = useI18n();
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState<number | undefined>(undefined);
  const [numPages, setNumPages] = useState(0);
  const [pageNumber, setPageNumber] = useState(1);
  const [scale, setScale] = useState(1.0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  // 监听容器宽度变化，实现自适应
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        // 减去 padding (p-4 = 32px)
        setContainerWidth(entry.contentRect.width - 32);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const onDocumentLoadSuccess = useCallback(({ numPages }: { numPages: number }) => {
    setNumPages(numPages);
    setLoading(false);
  }, []);

  const onDocumentLoadError = useCallback(() => {
    setError(true);
    setLoading(false);
  }, []);

  const prevPage = () => setPageNumber((p) => Math.max(1, p - 1));
  const nextPage = () => setPageNumber((p) => Math.min(numPages, p + 1));
  const zoomIn = () => setScale((s) => Math.min(2.5, s + 0.25));
  const zoomOut = () => setScale((s) => Math.max(0.5, s - 0.25));

  if (error) {
    return (
      <div className="py-12 text-center text-sm text-error-fg">
        {t("preview.loadFailed")}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center">
      {/* 工具栏：固定在预览区顶部 */}
      <div className="sticky top-0 z-10 flex w-full items-center justify-center gap-1 border-b border-border-soft bg-card/95 px-4 py-2 backdrop-blur">
        <ToolButton onClick={prevPage} disabled={pageNumber <= 1} label={t("history.prevPage")}>
          <ChevronLeft className="h-4 w-4" strokeWidth={2} />
        </ToolButton>
        <span className="tabular min-w-[84px] text-center text-[13px] text-secondary">
          {t("preview.page", { current: pageNumber, total: numPages })}
        </span>
        <ToolButton onClick={nextPage} disabled={pageNumber >= numPages} label={t("history.nextPage")}>
          <ChevronRight className="h-4 w-4" strokeWidth={2} />
        </ToolButton>
        <span className="mx-2 h-5 w-px bg-border" aria-hidden="true" />
        <ToolButton onClick={zoomOut} disabled={scale <= 0.5} label={t("preview.zoomOut")}>
          <Minus className="h-4 w-4" strokeWidth={2} />
        </ToolButton>
        <span className="tabular min-w-[48px] text-center text-[13px] text-secondary">
          {Math.round(scale * 100)}%
        </span>
        <ToolButton onClick={zoomIn} disabled={scale >= 2.5} label={t("preview.zoomIn")}>
          <Plus className="h-4 w-4" strokeWidth={2} />
        </ToolButton>
      </div>
      {/* PDF 渲染区域 */}
      <div ref={containerRef} className="flex w-full justify-center overflow-auto p-4">
        {loading && (
          <div className="py-12 text-sm text-muted">{t("preview.loading")}</div>
        )}
        <Document
          file={file}
          onLoadSuccess={onDocumentLoadSuccess}
          onLoadError={onDocumentLoadError}
          loading=""
        >
          <Page
            pageNumber={pageNumber}
            scale={scale}
            width={containerWidth}
            className="shadow-lg"
          />
        </Document>
      </div>
    </div>
  );
}
