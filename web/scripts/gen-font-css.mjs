// 从 @fontsource-variable 包生成字体 CSS 到 src/fonts/，layout.tsx 引入的是这些生成文件。
//
// 不直接 import 包里的 index.css，是因为 Fontsource 会给每个字体附一个 "-extra-" 兜底分片，
// 覆盖其余分片没有的码位：Inter 的有 102KB（"→" 就在里面），思源宋体的有 6.4MB——
// 标题里只要出现一个生僻字，浏览器就会把它整包下载。去掉它，这些码位和 Google 原生分片一样
// 回退到系统字体。升级字体包后重新运行：npm run fonts:gen
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const PACKAGES = ["inter", "newsreader", "anuphan", "noto-serif-thai", "noto-serif-sc"];

mkdirSync(join(root, "src", "fonts"), { recursive: true });

for (const pkg of PACKAGES) {
  const source = readFileSync(join(root, "node_modules", "@fontsource-variable", pkg, "index.css"), "utf8");
  const faces = source.match(/@font-face\s*\{[^}]*\}/g) ?? [];
  const kept = faces
    .filter((face) => !/-extra-/.test(face))
    .map((face) =>
      face.replace(
        /url\(\.\/files\/([^)]+)\)/g,
        `url("../../node_modules/@fontsource-variable/${pkg}/files/$1")`,
      ),
    );
  const header = `/* 由 scripts/gen-font-css.mjs 生成，请勿手改：来源 @fontsource-variable/${pkg}，已剔除 extra 兜底分片。 */\n`;
  writeFileSync(join(root, "src", "fonts", `${pkg}.css`), header + kept.join("\n\n") + "\n");
  console.log(`${pkg}: ${faces.length} -> ${kept.length} @font-face`);
}
