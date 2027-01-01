/*
 * 首页主视觉：两张真实的"纸"——左边是带折角的 PDF 页，右边是正在被编辑的文档，中间一支箭头。
 * 与工具卡片上的字形说同一种语言。光源统一来自左上方，纸的投影落在右下方；
 * 纸永远比桌面浅，不用地面椭圆（那是俯视透视，和平视的纸互相矛盾）。
 */
export function HeroSheets({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 440 360" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="hs-paper" x1="0" y1="0" x2="0.3" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#f6f4ee" />
        </linearGradient>
        <linearGradient id="hs-paper-2" x1="0" y1="0" x2="0.3" y2="1">
          <stop offset="0" stopColor="#fffefa" />
          <stop offset="1" stopColor="#f3f0e9" />
        </linearGradient>
        <filter id="hs-shadow" x="-20%" y="-20%" width="150%" height="160%">
          <feDropShadow dx="8" dy="16" stdDeviation="14" floodColor="#3a2e1c" floodOpacity="0.14" />
        </filter>
        <filter id="hs-shadow-2" x="-20%" y="-20%" width="150%" height="160%">
          <feDropShadow dx="6" dy="12" stdDeviation="11" floodColor="#3a2e1c" floodOpacity="0.11" />
        </filter>
      </defs>

      {/* 右：正在被编辑的文档 */}
      <g transform="rotate(5 315 185)" filter="url(#hs-shadow-2)">
        <path
          d="M240 62h140a10 10 0 0 1 10 10v226a10 10 0 0 1-10 10H240a10 10 0 0 1-10-10V72a10 10 0 0 1 10-10Z"
          fill="url(#hs-paper-2)"
          stroke="#e6e2d8"
        />
        {/* 标题 / 副标 */}
        <rect x="256" y="88" width="84" height="9" rx="3" fill="#3f3e39" />
        <rect x="256" y="103" width="52" height="9" rx="3" fill="#3f3e39" />
        <rect x="256" y="122" width="110" height="4" rx="2" fill="#a5a196" />
        {/* 正文：长短交错 */}
        <g fill="#c9c5ba">
          <rect x="256" y="144" width="112" height="3.5" rx="1.75" />
          <rect x="256" y="153" width="104" height="3.5" rx="1.75" />
          <rect x="256" y="162" width="98" height="3.5" rx="1.75" />
          <rect x="256" y="171" width="90" height="3.5" rx="1.75" />
          <rect x="256" y="196" width="108" height="3.5" rx="1.75" />
          <rect x="256" y="205" width="112" height="3.5" rx="1.75" />
          <rect x="256" y="214" width="70" height="3.5" rx="1.75" />
          <rect x="256" y="239" width="104" height="3.5" rx="1.75" />
          <rect x="256" y="248" width="96" height="3.5" rx="1.75" />
          <rect x="256" y="257" width="84" height="3.5" rx="1.75" />
        </g>
        {/* 正在被编辑的那一行：选区 + 光标 */}
        <rect x="256" y="180" width="76" height="11" rx="2" fill="#dbe6e2" />
        <rect x="332" y="178" width="2" height="15" rx="1" fill="#1f3d3b" />
        {/* 页脚 */}
        <rect x="256" y="278" width="34" height="3.5" rx="1.75" fill="#cfcabd" />
        <rect x="338" y="278" width="14" height="3.5" rx="1.75" fill="#cfcabd" />
      </g>

      {/* 左：PDF 页（带折角） */}
      <g transform="rotate(-7 120 185)" filter="url(#hs-shadow)">
        <path
          d="M44 68h116l30 30v198a10 10 0 0 1-10 10H44a10 10 0 0 1-10-10V78a10 10 0 0 1 10-10Z"
          fill="url(#hs-paper)"
          stroke="#e6e2d8"
        />
        {/* 折角：琥珀色正面，下面垫一层暗面表示纸背 */}
        <path d="M160 68v20a10 10 0 0 0 10 10h20Z" fill="#c4711f" opacity="0.35" transform="translate(2 2)" />
        <path d="M160 68v20a10 10 0 0 0 10 10h20Z" fill="#d9822b" />
        {/* 标题 / 副标 */}
        <rect x="60" y="100" width="78" height="9" rx="3" fill="#3f3e39" />
        <rect x="60" y="115" width="50" height="9" rx="3" fill="#3f3e39" />
        <rect x="60" y="134" width="96" height="4" rx="2" fill="#a5a196" />
        {/* 正文 */}
        <g fill="#c9c5ba">
          <rect x="60" y="150" width="104" height="3.5" rx="1.75" />
          <rect x="60" y="159" width="98" height="3.5" rx="1.75" />
          <rect x="60" y="168" width="90" height="3.5" rx="1.75" />
          <rect x="60" y="177" width="100" height="3.5" rx="1.75" />
        </g>
        {/* 一张小图 */}
        <rect x="60" y="194" width="60" height="44" rx="4" fill="#e8e5dc" />
        <path d="M65 234l17-20 12 13 9-8 12 15Z" fill="#aaa599" />
        <circle cx="108" cy="203" r="4.5" fill="#aaa599" />
        <g fill="#c9c5ba">
          <rect x="60" y="250" width="106" height="3.5" rx="1.75" />
          <rect x="60" y="259" width="88" height="3.5" rx="1.75" />
          <rect x="60" y="268" width="64" height="3.5" rx="1.75" />
        </g>
      </g>

      {/* 箭头 */}
      <g fill="none" stroke="#1f3d3b" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M198 192c12-3 22-5 32-7" />
        <path d="M224 177l8 8-11 5" />
      </g>
    </svg>
  );
}
