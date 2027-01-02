import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * 品牌标志：两张叠放的纸——前面的纸折了一角（琥珀色），后面是它将要变成的那张。
 * 在 16px（favicon）到任意尺寸都成立。
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={cn("h-6 w-6", className)}
      aria-hidden="true"
    >
      {/* 后面那张：将要从它变成的文档 */}
      <path
        d="M9.5 2.75h8.75a1.5 1.5 0 0 1 1.5 1.5v11.5a1.5 1.5 0 0 1-1.5 1.5h-1.25"
        fill="none"
        stroke="rgb(var(--brand))"
        strokeOpacity={0.4}
        strokeWidth={1.75}
        strokeLinecap="round"
      />
      {/* 前面那张：墨青实心，右上角折起 */}
      <path
        d="M5.25 6.75h6.25l4.5 4.5v9a1.5 1.5 0 0 1-1.5 1.5h-9.25a1.5 1.5 0 0 1-1.5-1.5v-12a1.5 1.5 0 0 1 1.5-1.5Z"
        fill="rgb(var(--brand))"
      />
      {/* 折角 */}
      <path
        d="M11.5 6.75v3.25a1.25 1.25 0 0 0 1.25 1.25h3.25Z"
        fill="rgb(var(--accent))"
      />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-baseline gap-1.5 whitespace-nowrap", className)}>
      <span
        className="text-[1.2rem] leading-none tracking-tight text-primary"
        style={{ fontFamily: "var(--font-newsreader)", fontWeight: 500 }}
      >
        Easy Convert
      </span>
      <span className="rounded-[0.3rem] bg-brand px-1.5 py-[0.2rem] text-[11px] font-semibold uppercase leading-none tracking-[0.06em] text-on-brand">
        AI
      </span>
    </span>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <Link
      href="/"
      className={cn("inline-flex items-center gap-2 rounded-md", className)}
      aria-label="Easy Convert AI"
    >
      <LogoMark />
      <Wordmark />
    </Link>
  );
}
