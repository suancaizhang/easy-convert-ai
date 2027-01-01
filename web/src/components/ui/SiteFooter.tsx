"use client";

import Link from "next/link";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { LogoMark, Wordmark } from "./Logo";
import { cn } from "@/lib/utils";
import type { TranslationKeys } from "@/i18n/types";

type TranslationKey = keyof TranslationKeys;

const CONVERT_LINKS = [
  ["home.pdfToWord", "/convert?taskType=pdf_to_word"],
  ["home.wordToPdf", "/convert?taskType=word_to_pdf"],
  ["home.excelToPdf", "/convert?taskType=excel_to_pdf"],
  ["home.pptToPdf", "/convert?taskType=ppt_to_pdf"],
  ["home.pdfToImage", "/convert?taskType=pdf_to_image"],
  ["home.imagesToPdf", "/tools/images-to-pdf"],
  ["home.ocrToWord", "/tools/ocr"],
] as const;

const PDF_LINKS = [
  ["home.mergePdf", "/tools/merge"],
  ["home.splitPdf", "/tools/split"],
  ["home.compressPdf", "/tools/compress"],
  ["home.rotatePdf", "/tools/rotate"],
  ["home.watermarkPdf", "/tools/watermark"],
] as const;

function Column({ title, links }: { title: string; links: readonly (readonly [key: TranslationKey, string])[] }) {
  const { t } = useI18n();
  return (
    <nav aria-label={title} className="text-sm">
      <p className="mb-3 text-xs font-medium uppercase tracking-[0.08em] text-muted">{title}</p>
      <ul className="space-y-2 text-secondary">
        {links.map(([key, href]) => (
          <li key={href}>
            <Link href={href} className="transition-colors hover:text-brand">{t(key)}</Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/**
 * 页脚。完整版用于首页；compact 用于工具页、历史页等应用页，
 * width 与所在页面的内容宽度保持一致，页脚的品牌字标才会和页面标题对齐。
 */
export function SiteFooter({ compact = false, width = "narrow" }: { compact?: boolean; width?: "narrow" | "wide" }) {
  const { user, loading } = useAuth();
  const { t } = useI18n();
  const year = new Date().getFullYear();

  if (compact) {
    return (
      <footer className="mt-auto border-t border-border-soft">
        <div className={cn("mx-auto flex w-full items-center justify-between px-4 py-5 text-xs text-faint md:px-8", width === "wide" ? "max-w-4xl" : "max-w-3xl")}>
          <Link href="/" className="flex items-center gap-2 transition-opacity hover:opacity-80" aria-label="Easy Convert AI">
            <LogoMark className="h-4 w-4" />
            <Wordmark />
          </Link>
          <span>{t("footer.rights", { year })}</span>
        </div>
      </footer>
    );
  }

  return (
    <footer className="mt-auto border-t border-border-soft">
      <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-12 sm:grid-cols-2 md:px-8 lg:grid-cols-[1.5fr_1fr_1fr_1fr]">
        <div className="sm:col-span-2 lg:col-span-1">
          <div className="flex items-center gap-2">
            <LogoMark className="h-5 w-5" />
            <Wordmark />
          </div>
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-tertiary">
            {t("footer.tagline")}
          </p>
        </div>

        <Column title={t("home.groupConvert")} links={CONVERT_LINKS} />
        <Column title={t("home.groupPdfTools")} links={PDF_LINKS} />

        <nav aria-label={t("footer.account")} className="text-sm">
          <p className="mb-3 text-xs font-medium uppercase tracking-[0.08em] text-muted">
            {t("footer.account")}
          </p>
          <ul className="space-y-2 text-secondary">
            {!loading && user ? (
              <>
                <li><Link href="/history" className="transition-colors hover:text-brand">{t("nav.history")}</Link></li>
                <li><Link href="/convert" className="transition-colors hover:text-brand">{t("history.newConvert")}</Link></li>
              </>
            ) : (
              <>
                <li><Link href="/login" className="transition-colors hover:text-brand">{t("nav.login")}</Link></li>
                <li><Link href="/register" className="transition-colors hover:text-brand">{t("nav.register")}</Link></li>
              </>
            )}
          </ul>
        </nav>
      </div>
      <div className="border-t border-border-soft">
        <div className="mx-auto w-full max-w-6xl px-4 py-5 text-xs text-muted md:px-8">
          {t("footer.rights", { year })}
        </div>
      </div>
    </footer>
  );
}
