"use client";

import { useEffect, type ReactNode } from "react";
import { X } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/Button";

interface PreviewModalProps {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}

/**
 * 响应式预览容器：
 * - 移动端（<md）：全屏模态覆盖
 * - Web（≥md）：内嵌面板
 */
export function PreviewModal({ open, onClose, children }: PreviewModalProps) {
  const { t } = useI18n();

  // 移动端全屏时禁止 body 滚动；Escape 关闭
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);

    const mql = window.matchMedia("(max-width: 767px)");
    if (mql.matches) {
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = "";
        document.removeEventListener("keydown", onKey);
      };
    }
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("preview.title")}
      className="fixed inset-0 z-50 flex flex-col bg-card animate-fade-in md:static md:z-auto md:mt-6 md:animate-none md:rounded-xl md:border md:shadow-md md:[role:region]"
    >
      <div className="flex shrink-0 items-center justify-between border-b border-border-soft bg-card px-4 py-2.5">
        <span className="text-sm font-medium text-secondary">{t("preview.title")}</span>
        <Button variant="ghost" size="sm" onClick={onClose} aria-label={t("preview.close")}>
          <span className="md:hidden">
            <X className="h-5 w-5" strokeWidth={2} />
          </span>
          <span className="hidden md:inline">{t("preview.close")}</span>
          <span className="hidden md:inline">
            <X className="h-4 w-4" strokeWidth={2} />
          </span>
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-auto md:max-h-[70vh]">{children}</div>
    </div>
  );
}
