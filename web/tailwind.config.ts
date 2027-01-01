import type { Config } from "tailwindcss";

// 阴影统一用暖褐色而不是纯黑：在纸色底上，黑影会发灰发脏，暖影才像纸被光投下。
const shadow = {
  sm: "0 1px 2px rgba(58, 46, 28, 0.06), 0 1px 1px rgba(58, 46, 28, 0.03)",
  md: "0 1px 2px rgba(58, 46, 28, 0.05), 0 3px 8px rgba(58, 46, 28, 0.05)",
  lg: "0 2px 4px rgba(58, 46, 28, 0.05), 0 10px 24px rgba(58, 46, 28, 0.08)",
  xl: "0 6px 16px rgba(40, 30, 18, 0.08), 0 28px 64px rgba(40, 30, 18, 0.16)",
  none: "none",
  inner: "inset 0 1px 2px rgba(58, 46, 28, 0.08)",
};

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        page: "var(--surface-page)",
        card: "var(--surface-card)",
        well: "var(--surface-well)",
        brand: {
          DEFAULT: "var(--brand)",
          hover: "var(--brand-hover)",
          light: "var(--brand-light)",
          surface: "var(--brand-surface)",
          "surface-strong": "var(--brand-surface-strong)",
        },
        accent: {
          DEFAULT: "var(--accent)",
          hover: "var(--accent-hover)",
          text: "var(--accent-text)",
          surface: "var(--accent-surface)",
        },
        border: {
          DEFAULT: "var(--border)",
          soft: "var(--border-soft)",
          strong: "var(--border-strong)",
        },
        success: { bg: "var(--success-bg)", fg: "var(--success-fg)" },
        error: { bg: "var(--error-bg)", fg: "var(--error-fg)" },
        warning: { bg: "var(--warning-bg)", fg: "var(--warning-fg)" },
      },
      textColor: {
        primary: "var(--text-primary)",
        secondary: "var(--text-secondary)",
        tertiary: "var(--text-tertiary)",
        muted: "var(--text-muted)",
        faint: "var(--text-faint)",
        "on-brand": "var(--text-on-brand)",
      },
      fontFamily: {
        content: "var(--font-content)",
        ui: "var(--font-ui)",
        mono: "var(--font-mono)",
      },
      fontSize: {
        // 标题：衬线在常规字重下更好看，行高按 CJK 略放宽
        display: ["clamp(2.5rem, 5vw, 3.75rem)", { lineHeight: "1.15", letterSpacing: "-0.01em" }],
        "display-sm": ["clamp(2rem, 3.6vw, 2.75rem)", { lineHeight: "1.2", letterSpacing: "-0.01em" }],
        "title-lg": ["1.625rem", { lineHeight: "1.3", letterSpacing: "-0.005em" }],
        "title-md": ["1.25rem", { lineHeight: "1.35" }],
        "body-lg": ["1.0625rem", { lineHeight: "1.6" }],
      },
      borderRadius: {
        sm: "var(--radius-sm)",
        DEFAULT: "var(--radius-md)",
        md: "var(--radius-md)",
        lg: "var(--radius-lg)",
        xl: "var(--radius-xl)",
      },
      boxShadow: shadow,
      transitionTimingFunction: {
        out: "cubic-bezier(0.22, 1, 0.36, 1)",
      },
      keyframes: {
        "fade-up": {
          from: { opacity: "0", transform: "translateY(10px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        "fade-in": {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
        "scale-in": {
          from: { opacity: "0", transform: "scale(0.98) translateY(4px)" },
          to: { opacity: "1", transform: "scale(1) translateY(0)" },
        },
        // 处理中：一道扫描带从页面上方走到下方（SVG 用户单位）
        scan: {
          "0%": { transform: "translateY(-8px)" },
          "100%": { transform: "translateY(32px)" },
        },
        // 排队中：一段短条滑过轨道
        slide: {
          "0%": { left: "-40%" },
          "100%": { left: "100%" },
        },
      },
      animation: {
        "fade-up": "fade-up 0.5s cubic-bezier(0.22, 1, 0.36, 1) both",
        "fade-in": "fade-in 0.3s ease-out both",
        "scale-in": "scale-in 0.22s cubic-bezier(0.22, 1, 0.36, 1) both",
        scan: "scan 1.5s cubic-bezier(0.45, 0, 0.55, 1) infinite",
        slide: "slide 1.6s cubic-bezier(0.45, 0, 0.55, 1) infinite",
      },
    },
  },
  plugins: [require("@tailwindcss/typography")],
};

export default config;
