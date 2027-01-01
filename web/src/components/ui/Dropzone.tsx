"use client";

import { useRef, useState, type ReactNode } from "react";
import { FileText, X } from "lucide-react";
import { cn } from "@/lib/utils";

type DropzoneProps = {
  onFiles: (files: File[]) => void;
  accept?: string;
  multiple?: boolean;
  /** 主文案 */
  label: string;
  /** 次级提示（格式、大小） */
  hint?: string;
  /** 已选内容：传入后上传区进入"已选择"状态 */
  children?: ReactNode;
  className?: string;
  /** 紧凑模式：用于已有多文件列表下方的小型追加区 */
  compact?: boolean;
};

/**
 * 上传区。拖入时边框与底色一起变化，并轻微放大，给出"放进来"的反馈。
 * 键盘可达：Tab 聚焦，Enter / Space 打开文件选择。
 */
export function Dropzone({ onFiles, accept, multiple, label, hint, children, className, compact }: DropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  const open = () => inputRef.current?.click();

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setOver(false);
    const files = Array.from(e.dataTransfer.files);
    if (files.length) onFiles(multiple ? files : files.slice(0, 1));
  };

  return (
    <div
      role={children ? undefined : "button"}
      tabIndex={children ? undefined : 0}
      aria-label={children ? undefined : label}
      onClick={(e) => {
        // 子元素上的按钮（如移除）自行处理，不触发选择文件
        if ((e.target as HTMLElement).closest("button")) return;
        open();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          open();
        }
      }}
      onDrop={handleDrop}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false);
      }}
      className={cn(
        "relative w-full cursor-pointer rounded-lg border-[1.5px] border-dashed transition-[background-color,border-color,transform] duration-200 ease-out",
        over
          ? "scale-[1.01] border-brand bg-brand-surface"
          : "border-border-strong bg-well/60 hover:border-brand-light hover:bg-well",
        compact ? "px-4 py-4" : "px-6 py-10",
        className
      )}
    >
      <input
        ref={inputRef}
        type="file"
        className="sr-only"
        tabIndex={-1}
        accept={accept}
        multiple={multiple}
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          if (files.length) onFiles(files);
          e.target.value = "";
        }}
      />
      {children ? (
        children
      ) : (
        <div className="flex flex-col items-center gap-3 text-center">
          <span
            className={cn(
              "flex items-center justify-center rounded-full bg-card text-brand shadow-sm",
              compact ? "h-9 w-9" : "h-12 w-12"
            )}
          >
            <svg
              width={compact ? 18 : 22}
              height={compact ? 18 : 22}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.75}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M7 21h10a2 2 0 0 0 2-2V9.414a1 1 0 0 0-.293-.707l-5.414-5.414A1 1 0 0 0 12.586 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2z" />
              <path d="M12 16v-5m0 0l-2.5 2.5M12 11l2.5 2.5" />
            </svg>
          </span>
          <div>
            <p className="text-[15px] font-medium text-primary">{label}</p>
            {hint && <p className="mt-1 text-[13px] text-muted">{hint}</p>}
          </div>
        </div>
      )}
    </div>
  );
}

/** 单个已选文件：类型图标 + 名称 + 大小 + 移除 */
export function FileChip({ file, onRemove, removeLabel, className }: { file: File; onRemove: () => void; removeLabel: string; className?: string }) {
  const ext = (file.name.split(".").pop() ?? "").toUpperCase();
  return (
    <div
      className={cn(
        "flex w-full items-center gap-3 rounded-lg bg-card px-4 py-3 text-left",
        className
      )}
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-brand-surface text-brand">
        <FileText className="h-5 w-5" strokeWidth={1.75} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-primary">{file.name}</p>
        <p className="mt-0.5 text-xs text-muted">
          <span className="uppercase">{ext}</span> · <span className="tabular">{formatSize(file.size)}</span>
        </p>
      </div>
      <button
        type="button"
        onClick={onRemove}
        title={removeLabel}
        aria-label={removeLabel}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:bg-error-bg hover:text-error-fg"
      >
        <X className="h-4 w-4" strokeWidth={2} />
      </button>
    </div>
  );
}

export function formatSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(bytes < 10 * 1024 * 1024 ? 2 : 1)} MB`;
}
