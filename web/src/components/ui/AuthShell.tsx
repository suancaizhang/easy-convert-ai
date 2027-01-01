"use client";

import type { ReactNode } from "react";
import { AlertCircle } from "lucide-react";
import { SiteNav } from "@/components/ui/SiteNav";
import { LogoMark } from "@/components/ui/Logo";

/** 登录 / 注册共用：导航 + 居中的纸卡 */
export function AuthShell({ title, subtitle, error, children, below }: {
  title: string;
  subtitle: string;
  error?: string;
  children: ReactNode;
  below?: ReactNode;
}) {
  return (
    <div className="relative flex min-h-screen flex-col">
      <div className="paper-grain pointer-events-none fixed inset-0 z-0" aria-hidden="true" />
      <div className="relative z-10 flex flex-1 flex-col">
        <SiteNav authLinks={false} />
        <main className="mx-auto flex w-full max-w-sm flex-1 items-center px-4 py-12">
          <div className="w-full animate-fade-up">
            <div className="rounded-xl border border-border bg-card p-7 shadow-md md:p-8">
              <LogoMark className="h-8 w-8" />
              <h1 className="mt-5 font-content text-title-lg text-primary">{title}</h1>
              <p className="mt-1 text-sm text-tertiary">{subtitle}</p>

              {error && (
                <div role="alert" className="mt-6 flex items-start gap-2.5 rounded-md bg-error-bg px-3.5 py-2.5 text-[13px] leading-relaxed text-error-fg">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} />
                  <span>{error}</span>
                </div>
              )}

              <div className="mt-7">{children}</div>
            </div>
            {below && <div className="mt-6 text-center text-sm text-tertiary">{below}</div>}
          </div>
        </main>
      </div>
    </div>
  );
}
