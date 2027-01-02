import type { ReactNode, SVGProps } from "react";

export type GlyphKind =
  | "pdf_to_word"
  | "word_to_pdf"
  | "excel_to_pdf"
  | "ppt_to_pdf"
  | "pdf_to_image"
  | "images_to_pdf"
  | "ocr_to_word"
  | "pdf_merge"
  | "pdf_split"
  | "pdf_compress"
  | "pdf_rotate"
  | "pdf_watermark";

type GlyphProps = Omit<SVGProps<SVGSVGElement>, "strokeWidth"> & {
  kind: GlyphKind;
  /** 尺寸（像素）。默认 36。 */
  size?: number;
};

/*
 * 工具字形系统（36×36 网格，1.5 描边，圆头）
 *
 * 词汇：Page = 普通页面；PdfPage = 带折角的页面（折角是 PDF 的身份记号）；
 * Slide = 演示；Grid = 表格；Lines = 正文；Mountain = 图片；Pencil = 可编辑文字。
 * 转换类 = 源（左，淡）→ 目标（右，深）；PDF 工具类 = 单页 + 操作记号。
 * 唯一的颜色点缀：OCR 的琥珀识别徽章——"AI 时刻"。
 */

const W = 13;
const H = 17;
const EAR = 4;
const R = 1.5;

function right(x: number) {
  return x + W;
}

/** 普通页面轮廓 */
function pagePath(x: number, y: number) {
  const b = y + H;
  return `M${x + R} ${y}H${right(x) - R}Q${right(x)} ${y} ${right(x)} ${y + R}V${b - R}Q${right(x)} ${b} ${right(x) - R} ${b}H${x + R}Q${x} ${b} ${x} ${b - R}V${y + R}Q${x} ${y} ${x + R} ${y}Z`;
}

/** 带折角的页面轮廓（右上角切去一个三角） */
function earPath(x: number, y: number) {
  const b = y + H;
  return `M${x + R} ${y}H${right(x) - EAR}L${right(x)} ${y + EAR}V${b - R}Q${right(x)} ${b} ${right(x) - R} ${b}H${x + R}Q${x} ${b} ${x} ${b - R}V${y + R}Q${x} ${y} ${x + R} ${y}Z`;
}

function Lines({ x, y }: { x: number; y: number }) {
  return (
    <>
      <path d={`M${x + 3} ${y + 7.5}H${x + 10}`} />
      <path d={`M${x + 3} ${y + 10.5}H${x + 10}`} />
      <path d={`M${x + 3} ${y + 13.5}H${x + 7.5}`} />
    </>
  );
}

function Grid({ x, y }: { x: number; y: number }) {
  return (
    <>
      <path d={`M${x + 3} ${y + 7.5}H${x + 10}V${y + 14}H${x + 3}Z`} />
      <path d={`M${x + 6.5} ${y + 7.5}V${y + 14}M${x + 3} ${y + 10.75}H${x + 10}`} />
    </>
  );
}

function Mountain({ x, y }: { x: number; y: number }) {
  return (
    <>
      <path d={`M${x + 3} ${y + 14}L${x + 6.5} ${y + 9.5}L${x + 9} ${y + 12.5}L${x + 10} ${y + 11.5}V${y + 14}Z`} />
      <circle cx={x + 9.4} cy={y + 8.6} r={1} fill="currentColor" stroke="none" />
    </>
  );
}

/** 可编辑文字：两行正文 + 铅笔 */
function Editable({ x, y }: { x: number; y: number }) {
  return (
    <>
      <path d={`M${x + 3} ${y + 7.5}H${x + 10}`} />
      <path d={`M${x + 3} ${y + 10.5}H${x + 7}`} />
      <path d={`M${x + 6.2} ${y + 14.8}L${x + 10.6} ${y + 10.4}L${x + 12.2} ${y + 12}L${x + 7.8} ${y + 16.4}H${x + 6.2}Z`} />
    </>
  );
}

function PdfPage({ x, y }: { x: number; y: number }) {
  return (
    <>
      <path d={earPath(x, y)} />
      <path d={`M${right(x) - EAR} ${y}V${y + EAR - R}Q${right(x) - EAR} ${y + EAR} ${right(x) - EAR + R} ${y + EAR}H${right(x)}`} />
      <Lines x={x} y={y} />
    </>
  );
}

function WordPage({ x, y }: { x: number; y: number }) {
  return (
    <>
      <path d={pagePath(x, y)} />
      <Editable x={x} y={y} />
    </>
  );
}

function ExcelPage({ x, y }: { x: number; y: number }) {
  return (
    <>
      <path d={pagePath(x, y)} />
      <Grid x={x} y={y} />
    </>
  );
}

function ImagePage({ x, y }: { x: number; y: number }) {
  return (
    <>
      <path d={pagePath(x, y)} />
      <Mountain x={x} y={y} />
    </>
  );
}

/** 横版幻灯片 17×13 */
function Slide({ x, y }: { x: number; y: number }) {
  return (
    <>
      <rect x={x} y={y} width={17} height={13} rx={1.5} />
      <path d={`M${x + 4.5} ${y + 9.5}V${y + 6.5}M${x + 8.5} ${y + 9.5}V${y + 3.5}M${x + 12.5} ${y + 9.5}V${y + 7.5}`} />
    </>
  );
}

/** 识别中的图片：山形 + 右上角琥珀徽章里的字母 A（用路径画，不依赖字体） */
function OcrSource() {
  const { x, y } = SRC;
  const cx = x + 10.5;
  const top = y + 2.9;
  const bottom = y + 6.7;
  return (
    <>
      <path d={pagePath(x, y)} />
      <Mountain x={x} y={y} />
      <rect x={x + 5.5} y={y + 1} width={10} height={8} rx={2} fill="rgb(var(--accent))" stroke="none" />
      <path
        d={`M${cx - 1.9} ${bottom}L${cx} ${top}L${cx + 1.9} ${bottom}M${cx - 1.1} ${bottom - 1.4}H${cx + 1.1}`}
        stroke="rgb(var(--text-on-brand))"
        strokeWidth={1.1}
      />
    </>
  );
}

function Arrow({ x1, x2, y }: { x1: number; x2: number; y: number }) {
  return <path d={`M${x1} ${y}H${x2}M${x2 - 2.5} ${y - 2.5}L${x2} ${y}L${x2 - 2.5} ${y + 2.5}`} />;
}

const SRC = { x: 2, y: 8 };
const DST = { x: 21, y: 8 };

function Convert({ from, to }: { from: ReactNode; to: ReactNode }) {
  return (
    <>
      <g opacity={0.5}>{from}</g>
      <Arrow x1={15.75} x2={20.25} y={16.5} />
      <g>{to}</g>
    </>
  );
}

function Body({ kind }: { kind: GlyphKind }) {
  switch (kind) {
    case "pdf_to_word":
      return <Convert from={<PdfPage x={SRC.x} y={SRC.y} />} to={<WordPage x={DST.x} y={DST.y} />} />;
    case "word_to_pdf":
      return <Convert from={<WordPage x={SRC.x} y={SRC.y} />} to={<PdfPage x={DST.x} y={DST.y} />} />;
    case "excel_to_pdf":
      return <Convert from={<ExcelPage x={SRC.x} y={SRC.y} />} to={<PdfPage x={DST.x} y={DST.y} />} />;
    case "ppt_to_pdf":
      return <Convert from={<Slide x={1.5} y={10} />} to={<PdfPage x={DST.x} y={DST.y} />} />;
    case "pdf_to_image":
      return <Convert from={<PdfPage x={SRC.x} y={SRC.y} />} to={<ImagePage x={DST.x} y={DST.y} />} />;
    case "images_to_pdf":
      // 一叠图片：后面只露出一张的边
      return (
        <>
          <g opacity={0.3}>
            <path d={pagePath(4.5, 5.5)} />
          </g>
          <g opacity={0.5}>
            <path d={pagePath(SRC.x, SRC.y)} />
            <Mountain x={SRC.x} y={SRC.y} />
          </g>
          <Arrow x1={15.75} x2={20.25} y={16.5} />
          <PdfPage x={DST.x} y={DST.y} />
        </>
      );
    case "ocr_to_word":
      return <Convert from={<OcrSource />} to={<WordPage x={DST.x} y={DST.y} />} />;

    case "pdf_merge":
      // 两张叠在一起的纸 → 合成一页（去掉纸上的线，减少 36px 下的杂讯）
      return (
        <>
          <g opacity={0.5}>
            <path d={earPath(2.5, 6)} />
            <path d={earPath(4.5, 12)} />
          </g>
          <Arrow x1={16.5} x2={21} y={18} />
          <PdfPage x={22} y={9} />
        </>
      );
    case "pdf_split":
      // 一页被虚线从中间切开，两支小箭头向外
      return (
        <>
          <PdfPage x={11.5} y={9} />
          <path d="M18 3.5V30.5" strokeDasharray="2 2.5" />
          <path d="M14 16.5H11M12.5 15L11 16.5L12.5 18M22 16.5H25M23.5 15L25 16.5L23.5 18" />
        </>
      );
    case "pdf_compress":
      // 后面是原来的大页，前面是被压小的页；两支箭头抵住它向内压
      return (
        <>
          <g opacity={0.3}>
            <path d={earPath(7, 3.5)} />
          </g>
          <PdfPage x={11.5} y={10} />
          <path d="M4 18.5H10M6 16L3.5 18.5L6 21" />
          <path d="M32 18.5H26M30 16L32.5 18.5L30 21" />
        </>
      );
    case "pdf_rotate":
      return (
        <>
          <g opacity={0.5}>
            <g transform="rotate(-14 17.5 18.5)">
              <path d={earPath(11, 10)} />
            </g>
          </g>
          <PdfPage x={11} y={10} />
          <path d="M27 10.5A11 11 0 0 0 7 13M7 13V7.5M7 13H12.5" />
        </>
      );
    case "pdf_watermark":
      // 一条斜跨页面的半透明色带——水印的通用记号，不依赖字体
      return (
        <>
          <clipPath id="tg-wm-clip">
            <path d={earPath(11, 8)} />
          </clipPath>
          <path d={earPath(11, 8)} />
          <path d={`M${right(11) - EAR} 8V${8 + EAR - R}Q${right(11) - EAR} ${8 + EAR} ${right(11) - EAR + R} ${8 + EAR}H${right(11)}`} />
          <path
            d="M6 26L24 6L31 12L13 32Z"
            fill="currentColor"
            stroke="none"
            opacity={0.28}
            clipPath="url(#tg-wm-clip)"
          />
        </>
      );
  }
}

export function ToolGlyph({ kind, size = 36, className, ...rest }: GlyphProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      {...rest}
    >
      <Body kind={kind} />
    </svg>
  );
}
