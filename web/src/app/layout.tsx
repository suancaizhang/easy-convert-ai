import type { Metadata, Viewport } from "next";
// 字体经 npm 自托管（@fontsource-variable 变量字体，均为 OFL 许可），随构建产物一起发布。
// 不用 next/font/google：它会在构建期向 Google Fonts 发起上百个请求，网络一抖
// CI 与镜像构建就会失败（release-check run 53089518407）。
// 引入的是 scripts/gen-font-css.mjs 从字体包生成的 CSS（已剔除 extra 兜底分片），回退度量见 globals.css。
// 界面字体：覆盖拉丁与越南语，CJK 由系统字体兜底
import "@/fonts/inter.css";
// 拉丁标题衬线：带光学尺寸轴，大字号下更精致；有越南语字形
import "@/fonts/newsreader.css";
// 泰语：Anuphan 是为与 Inter 类拉丁字体搭配而设计的泰语界面字体
import "@/fonts/anuphan.css";
// 泰语标题衬线：让泰语的大标题和其他语言一样有编辑感
import "@/fonts/noto-serif-thai.css";
// 中文标题衬线：思源宋体，按 unicode-range 切成上百个分片，浏览器只下载页面用到的那几片
import "@/fonts/noto-serif-sc.css";
import { AuthProvider } from "@/lib/auth";
import { I18nProvider } from "@/lib/i18n";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Easy Convert AI",
    template: "%s · Easy Convert AI",
  },
  description: "AI-powered document conversion platform",
};

export const viewport: Viewport = {
  themeColor: "#f4f2ec",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN">
      <body className="font-ui antialiased" suppressHydrationWarning>
        <I18nProvider>
          <AuthProvider>{children}</AuthProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
