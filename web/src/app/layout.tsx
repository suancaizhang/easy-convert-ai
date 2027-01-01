import type { Metadata, Viewport } from "next";
import { Anuphan, Inter, Newsreader, Noto_Serif_SC, Noto_Serif_Thai } from "next/font/google";
import { AuthProvider } from "@/lib/auth";
import { I18nProvider } from "@/lib/i18n";
import "./globals.css";

// 界面字体：Inter 覆盖拉丁与越南语，CJK 由系统字体兜底
const inter = Inter({
  subsets: ["latin", "latin-ext", "vietnamese"],
  display: "swap",
  variable: "--font-inter",
});

// 拉丁标题衬线：带光学尺寸轴，大字号下更精致；有越南语字形
const newsreader = Newsreader({
  subsets: ["latin", "latin-ext", "vietnamese"],
  style: ["normal", "italic"],
  display: "swap",
  variable: "--font-newsreader",
});

// 泰语：Anuphan 是为与 Inter 类拉丁字体搭配而设计的泰语界面字体
const anuphan = Anuphan({
  subsets: ["latin", "latin-ext", "thai", "vietnamese"],
  display: "swap",
  variable: "--font-anuphan",
});

// 中文标题衬线：思源宋体。原来的 Luo woff2 只是 1129 字的子集，"驱""册"等常用字都会回退到系统宋体
const notoSerifSC = Noto_Serif_SC({
  weight: ["400", "500"],
  display: "swap",
  // 中文字体被切成上百个按 unicode-range 的分片，只预载会拖慢首屏
  preload: false,
  variable: "--font-noto-serif-sc",
});

// 泰语标题衬线：让泰语的大标题和其他语言一样有编辑感
const notoSerifThai = Noto_Serif_Thai({
  subsets: ["latin", "thai"],
  weight: ["400", "500"],
  display: "swap",
  variable: "--font-thai-serif",
});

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
    <html
      lang="zh-CN"
      className={`${inter.variable} ${newsreader.variable} ${anuphan.variable} ${notoSerifThai.variable} ${notoSerifSC.variable}`}
    >
      <body className="font-ui antialiased" suppressHydrationWarning>
        <I18nProvider>
          <AuthProvider>{children}</AuthProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
