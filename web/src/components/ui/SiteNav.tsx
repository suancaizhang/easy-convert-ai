"use client";

import Link from "next/link";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Logo } from "./Logo";
import { LocaleMenu } from "./LocaleMenu";
import { Button } from "./Button";

/** 全站导航：首页、工具页、历史页共用同一套 */
export function SiteNav({ sticky = true, authLinks = true }: { sticky?: boolean; authLinks?: boolean }) {
  const { user, loading, logout } = useAuth();
  const { t } = useI18n();

  return (
    <header
      className={cn(
        "z-40 border-b border-border-soft bg-card",
        sticky && "sticky top-0"
      )}
    >
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4 md:px-8">
        <div className="flex items-center gap-8">
          <Logo />
          {!loading && user && (
            <Link
              href="/history"
              className="hidden text-sm text-secondary transition-colors hover:text-primary sm:inline"
            >
              {t("nav.history")}
            </Link>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <LocaleMenu />
          {authLinks && <span className="mx-1 h-5 w-px bg-border" aria-hidden="true" />}
          {authLinks && !loading && user && (
            <Button variant="ghost" size="sm" onClick={logout}>
              {t("nav.logout")}
            </Button>
          )}
          {authLinks && !loading && !user && (
            <>
              <Button variant="ghost" size="sm" href="/login">
                {t("nav.login")}
              </Button>
              <Button variant="primary" size="sm" href="/register">
                {t("nav.register")}
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
