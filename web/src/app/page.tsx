"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { ArrowRight } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import type { TranslationKeys } from "@/i18n/types";
import { SiteNav } from "@/components/ui/SiteNav";
import { SiteFooter } from "@/components/ui/SiteFooter";
import { Button } from "@/components/ui/Button";
import { HeroSheets } from "@/components/ui/HeroSheets";
import { ToolGlyph, type GlyphKind } from "@/components/ui/ToolGlyph";
import { cn } from "@/lib/utils";

interface ToolCard {
  label: keyof TranslationKeys;
  desc: keyof TranslationKeys;
  href: string;
  glyph: GlyphKind;
}

const CONVERT_TOOLS: ToolCard[] = [
  { label: "home.pdfToWord", desc: "home.pdfToWord.desc", href: "/convert?taskType=pdf_to_word", glyph: "pdf_to_word" },
  { label: "home.wordToPdf", desc: "home.wordToPdf.desc", href: "/convert?taskType=word_to_pdf", glyph: "word_to_pdf" },
  { label: "home.excelToPdf", desc: "home.excelToPdf.desc", href: "/convert?taskType=excel_to_pdf", glyph: "excel_to_pdf" },
  { label: "home.pptToPdf", desc: "home.pptToPdf.desc", href: "/convert?taskType=ppt_to_pdf", glyph: "ppt_to_pdf" },
  { label: "home.pdfToImage", desc: "home.pdfToImage.desc", href: "/convert?taskType=pdf_to_image", glyph: "pdf_to_image" },
  { label: "home.imagesToPdf", desc: "home.imagesToPdf.desc", href: "/tools/images-to-pdf", glyph: "images_to_pdf" },
  { label: "home.ocrToWord", desc: "home.ocrToWord.desc", href: "/tools/ocr", glyph: "ocr_to_word" },
];

const PDF_TOOLS: ToolCard[] = [
  { label: "home.mergePdf", desc: "home.mergePdf.desc", href: "/tools/merge", glyph: "pdf_merge" },
  { label: "home.splitPdf", desc: "home.splitPdf.desc", href: "/tools/split", glyph: "pdf_split" },
  { label: "home.compressPdf", desc: "home.compressPdf.desc", href: "/tools/compress", glyph: "pdf_compress" },
  { label: "home.rotatePdf", desc: "home.rotatePdf.desc", href: "/tools/rotate", glyph: "pdf_rotate" },
  { label: "home.watermarkPdf", desc: "home.watermarkPdf.desc", href: "/tools/watermark", glyph: "pdf_watermark" },
];

type Tab = "convert" | "pdf";
const TABS: Tab[] = ["convert", "pdf"];

export default function Home() {
  const { t } = useI18n();
  const [tab, setTab] = useState<Tab>("convert");
  const panelId = useId();
  const tools = tab === "convert" ? CONVERT_TOOLS : PDF_TOOLS;

  const onTabKey = (e: React.KeyboardEvent) => {
    const i = TABS.indexOf(tab);
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      const next = TABS[(i + (e.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length];
      setTab(next);
      (e.currentTarget.parentElement?.children[TABS.indexOf(next)] as HTMLElement | undefined)?.focus();
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col">
      <div className="paper-grain pointer-events-none fixed inset-0 z-0" aria-hidden="true" />
      <div className="relative z-10">
        <SiteNav />

        <main className="flex-1">
          <section className="mx-auto grid w-full max-w-6xl items-center gap-10 px-4 pb-12 pt-14 md:grid-cols-[1.05fr_1fr] md:px-8 lg:gap-8 lg:pb-16 lg:pt-16">
            <div className="animate-fade-up">
              <p className="mb-5 inline-flex items-center gap-2 text-[13px] font-medium text-brand">
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
                {t("home.eyebrow")}
              </p>
              <h1 className="text-balance font-content text-display text-primary">
                {t("home.hero")}
              </h1>
              <p className="mt-6 max-w-xl text-balance text-body-lg text-tertiary">
                {t("home.subtitle")}
              </p>
              <div className="mt-9 flex flex-wrap items-center gap-x-5 gap-y-3">
                <Button size="lg" href="/convert">
                  {t("home.cta")}
                  <ArrowRight className="h-4 w-4" strokeWidth={2} />
                </Button>
                <p className="text-sm text-muted">{t("home.freeTrialNote")}</p>
              </div>
            </div>
            <div className="animate-fade-up [animation-delay:120ms] md:mx-auto md:max-w-[400px] lg:max-w-[480px]">
              <HeroSheets className="w-full" />
            </div>
          </section>

          <section className="mx-auto w-full max-w-6xl px-4 pb-24 md:px-8">
            <div role="tablist" aria-label={t("home.toolsLabel")} className="mb-6 inline-flex rounded-full bg-well p-1">
              {TABS.map((key) => (
                <button
                  key={key}
                  id={`${panelId}-tab-${key}`}
                  role="tab"
                  aria-selected={tab === key}
                  aria-controls={panelId}
                  tabIndex={tab === key ? 0 : -1}
                  onClick={() => setTab(key)}
                  onKeyDown={onTabKey}
                  className={cn(
                    "rounded-full px-4 py-1.5 text-sm transition-all duration-200",
                    tab === key
                      ? "bg-card font-medium text-primary shadow-sm"
                      : "text-tertiary hover:text-primary"
                  )}
                >
                  {t(key === "convert" ? "home.groupConvert" : "home.groupPdfTools")}
                </button>
              ))}
            </div>

            {/* 格式转换 7 项：4 列 + 末项跨 2 列补满；PDF 工具箱 5 项：3 列 + 末项跨 2 列补满 */}
            <div
              id={panelId}
              role="tabpanel"
              className={cn("grid grid-cols-2 gap-4 md:grid-cols-3", tab === "convert" ? "lg:grid-cols-4" : "lg:grid-cols-3")}
            >
              {tools.map((tool) => {
                const wide = tool.glyph === "ocr_to_word" || tool.glyph === "pdf_watermark";
                return (
                  <Link
                    key={tool.href}
                    href={tool.href}
                    className={cn(
                      "group flex flex-col gap-3 rounded-lg border border-border bg-card p-5 text-left shadow-sm transition-[transform,box-shadow,border-color] duration-200 ease-out hover:-translate-y-0.5 hover:border-brand/25 hover:shadow-lg",
                      wide ? "col-span-2 flex-row items-center gap-5" : "md:col-span-1",
                      tool.glyph === "ocr_to_word" && "md:col-span-3 lg:col-span-2",
                      tool.glyph === "pdf_watermark" && "md:col-span-2 lg:col-span-2"
                    )}
                  >
                    <ToolGlyph
                      kind={tool.glyph}
                      size={40}
                      className="shrink-0 text-brand transition-transform duration-200 ease-out group-hover:translate-x-0.5"
                    />
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-2 text-[15px] font-medium text-primary">
                        {t(tool.label)}
                        {tool.glyph === "ocr_to_word" && (
                          <span className="rounded-[0.3rem] bg-accent-surface px-1.5 py-[0.2rem] text-[11px] font-semibold uppercase leading-none tracking-[0.06em] text-accent-text">
                            AI
                          </span>
                        )}
                      </span>
                      <span className="mt-1 block text-[13px] leading-snug text-tertiary text-balance">{t(tool.desc)}</span>
                    </span>
                  </Link>
                );
              })}
            </div>
          </section>
        </main>

        <SiteFooter />
      </div>
    </div>
  );
}
