"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, Globe } from "lucide-react";
import { useI18n, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export const LOCALE_LABELS: Record<Locale, string> = {
  "zh-CN": "中文",
  en: "English",
  id: "Bahasa Indonesia",
  vi: "Tiếng Việt",
  th: "ภาษาไทย",
  fil: "Filipino",
  ms: "Bahasa Melayu",
};

const ORDER: Locale[] = ["zh-CN", "en", "id", "vi", "th", "fil", "ms"];

/** 语言切换：自绘菜单，替代原生 select（原生控件在不同系统上外观不可控） */
export function LocaleMenu({ align = "right", compact = false }: { align?: "left" | "right"; compact?: boolean }) {
  const { locale, setLocale, t } = useI18n();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<Locale>(locale);
  const rootRef = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onFocus = (e: FocusEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("focusin", onFocus);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("focusin", onFocus);
    };
  }, [open]);

  const choose = (l: Locale) => {
    setLocale(l);
    setOpen(false);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const i = ORDER.indexOf(active);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive(ORDER[(i + 1) % ORDER.length]);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive(ORDER[(i - 1 + ORDER.length) % ORDER.length]);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (!open) {
        setActive(locale);
        setOpen(true);
      } else {
        choose(active);
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
    }
  };

  return (
    <div ref={rootRef} className="relative" onKeyDown={onKeyDown}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={LOCALE_LABELS[locale]}
        onClick={() => {
          setActive(locale);
          setOpen((v) => !v);
        }}
        className={cn(
          "inline-flex h-9 items-center gap-1.5 rounded-md px-2.5 text-[13px] text-secondary transition-colors hover:bg-well hover:text-primary",
          compact && "px-2"
        )}
      >
        <Globe className="h-4 w-4" strokeWidth={1.75} />
        {!compact && <span className="hidden sm:inline">{LOCALE_LABELS[locale]}</span>}
      </button>

      {open && (
        <ul
          role="listbox"
          id={id}
          aria-label={t("common.language")}
          aria-activedescendant={`${id}-${active}`}
          className={cn(
            "absolute top-full z-50 mt-2 min-w-[11rem] overflow-hidden rounded-lg border border-border bg-card p-1 shadow-lg animate-scale-in",
            align === "right" ? "right-0" : "left-0"
          )}
        >
          {ORDER.map((l) => {
            const selected = l === locale;
            return (
              <li key={l}>
                <button
                  id={`${id}-${l}`}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onMouseEnter={() => setActive(l)}
                  onClick={() => choose(l)}
                  className={cn(
                    "flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-[13px] transition-colors",
                    active === l ? "bg-brand-surface text-primary" : "text-secondary"
                  )}
                >
                  <span className={cn(selected && "font-medium")}>{LOCALE_LABELS[l]}</span>
                  {selected && <Check className="h-3.5 w-3.5 text-brand" strokeWidth={2.25} />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
