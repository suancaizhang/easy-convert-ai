"use client";

import { useState, useCallback, useRef, useMemo, useEffect } from "react";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  rectSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { X } from "lucide-react";
import { api } from "@/lib/api";
import { useToolPage } from "@/lib/useToolPage";
import { ToolPageLayout } from "@/components/ToolPageLayout";
import { Dropzone } from "@/components/ui/Dropzone";
import { Button } from "@/components/ui/Button";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const MAX_FILES = 20;
const MAX_SIZE = 20 * 1024 * 1024;
const ALLOWED_EXTS = ["png", "jpg", "jpeg", "webp"];

interface ImageItem {
  id: string;
  file: File;
  preview: string;
}

function SortableImageCard({
  item,
  index,
  onRemove,
  removeLabel,
}: {
  item: ImageItem;
  index: number;
  onRemove: (id: string) => void;
  removeLabel: string;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: item.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.6 : 1,
    zIndex: isDragging ? 30 : undefined,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="group relative aspect-square overflow-hidden rounded-lg border border-border bg-well shadow-sm"
    >
      {/* 整张卡片都是拖拽把手 */}
      <div {...attributes} {...listeners} className="absolute inset-0 z-10 cursor-grab active:cursor-grabbing" />

      {/* 缩略图 */}
      <img
        src={item.preview}
        alt={item.file.name}
        className="h-full w-full object-cover"
        draggable={false}
      />

      {/* 序号 */}
      <span className="tabular absolute left-1.5 top-1.5 z-20 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand/85 px-1 text-[11px] font-medium text-on-brand">
        {index + 1}
      </span>

      {/* 移除 */}
      <button
        type="button"
        aria-label={removeLabel}
        title={removeLabel}
        onClick={(e) => {
          e.stopPropagation();
          onRemove(item.id);
        }}
        className="absolute right-1.5 top-1.5 z-20 flex h-5 w-5 items-center justify-center rounded-full bg-card/90 text-secondary opacity-0 shadow-sm transition-opacity hover:bg-error-bg hover:text-error-fg focus-visible:opacity-100 group-hover:opacity-100"
      >
        <X className="h-3 w-3" strokeWidth={2.5} />
      </button>

      {/* 文件名 */}
      <div className="absolute inset-x-0 bottom-0 z-20 truncate bg-gradient-to-t from-black/55 to-transparent px-1.5 pb-1 pt-4 text-[11px] text-white">
        {item.file.name}
      </div>
    </div>
  );
}

export default function ImagesToPdfPage() {
  const { t } = useI18n();
  const [items, setItems] = useState<ImageItem[]>([]);
  const [localError, setLocalError] = useState("");
  const previewUrls = useRef(new Set<string>());

  const releasePreview = useCallback((url: string) => {
    if (previewUrls.current.delete(url)) URL.revokeObjectURL(url);
  }, []);

  useEffect(() => {
    const urls = previewUrls.current;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const createTask = useCallback(async (documentIds: string[]) => {
    const task = await api.post<{ id: string }>("/api/tasks/create-merge", {
      document_ids: documentIds,
      task_type: "images_to_pdf",
    });
    return task.id;
  }, []);

  const tool = useToolPage({ createTask });

  const addFiles = useCallback((incoming: File[]) => {
    const valid: ImageItem[] = [];

    for (const f of incoming) {
      const ext = f.name.split(".").pop()?.toLowerCase() || "";
      if (!ALLOWED_EXTS.includes(ext)) {
        setLocalError(t("imagesToPdf.unsupportedFormat"));
        continue;
      }
      if (f.size > MAX_SIZE) {
        setLocalError(t("imagesToPdf.fileTooLarge", { name: f.name }));
        continue;
      }
      const preview = URL.createObjectURL(f);
      previewUrls.current.add(preview);
      valid.push({
        id: `${f.name}-${f.size}-${Date.now()}-${Math.random()}`,
        file: f,
        preview,
      });
    }

    setItems((prev) => {
      const combined = [...prev, ...valid];
      if (combined.length > MAX_FILES) {
        setLocalError(t("imagesToPdf.maxExceeded", { max: MAX_FILES }));
        combined.slice(MAX_FILES).forEach((item) => releasePreview(item.preview));
        return combined.slice(0, MAX_FILES);
      }
      return combined;
    });
  }, [t, releasePreview]);

  const handleRemove = useCallback((id: string) => {
    setItems((prev) => {
      const item = prev.find((i) => i.id === id);
      if (item) releasePreview(item.preview);
      return prev.filter((i) => i.id !== id);
    });
    setLocalError("");
  }, [releasePreview]);

  const handleDragEnd = useCallback((event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      setItems((prev) => {
        const oldIndex = prev.findIndex((i) => i.id === active.id);
        const newIndex = prev.findIndex((i) => i.id === over.id);
        return arrayMove(prev, oldIndex, newIndex);
      });
    }
  }, []);

  const handleStart = async () => {
    if (items.length < 2) {
      setLocalError(t("imagesToPdf.needAtLeast2"));
      return;
    }
    setLocalError("");
    await tool.uploadAndRun(items.map((i) => i.file));
  };

  const handleReset = () => {
    tool.reset();
    items.forEach((i) => releasePreview(i.preview));
    setItems([]);
    setLocalError("");
  };

  const itemIds = useMemo(() => items.map((i) => i.id), [items]);

  return (
    <ToolPageLayout
      title={t("imagesToPdf.title")}
      subtitle={t("imagesToPdf.subtitle")}
      glyph="images_to_pdf"
      stage={tool.stage}
      uploadProgress={tool.uploadProgress}
      conversionProgress={tool.conversionProgress}
      progressDetail={tool.progressDetail}
      progressLabel={tool.progressDetail ? t("progress.converting_images", { current: tool.progressDetail.current, total: tool.progressDetail.total }) : undefined}
      canCancel={tool.canCancel}
      onCancel={tool.cancel}
      taskStatus={tool.taskStatus}
      error={localError || tool.error}
      taskId={tool.taskId}
      taskType="images_to_pdf"
      canPreview
      showPreview={tool.showPreview}
      previewLabel={t("imagesToPdf.previewPdf")}
      downloadLabel={t("imagesToPdf.downloadPdf")}
      convertingLabel={t("imagesToPdf.merging")}
      doneLabel={t("imagesToPdf.done")}
      continueLabel={t("imagesToPdf.continue")}
      retryLabel={t("imagesToPdf.retry")}
      onDownload={tool.download}
      onPreview={tool.preview}
      onClosePreview={tool.closePreview}
      onReset={handleReset}
    >
      <Dropzone
        onFiles={addFiles}
        accept=".png,.jpg,.jpeg,.webp"
        multiple
        compact={items.length > 0}
        label={t("imagesToPdf.dropzone")}
        hint={t("imagesToPdf.dropzoneHint")}
      />

      {items.length > 0 && (
        <div className="space-y-3">
          <p className="text-[13px] font-medium text-secondary">
            {t("imagesToPdf.selected", { count: items.length })}
          </p>
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext items={itemIds} strategy={rectSortingStrategy}>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
                {items.map((item, index) => (
                  <SortableImageCard
                    key={item.id}
                    item={item}
                    index={index}
                    onRemove={handleRemove}
                    removeLabel={t("convert.removeFile")}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        </div>
      )}

      <Button size="lg" onClick={handleStart} disabled={items.length < 2} className="w-full">
        {t("imagesToPdf.startMerge", { count: items.length })}
      </Button>
    </ToolPageLayout>
  );
}
