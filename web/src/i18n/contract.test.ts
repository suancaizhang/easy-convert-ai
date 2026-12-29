import { existsSync, readFileSync } from "node:fs";
import { parse } from "postcss";
import { expect, it } from "vitest";
import * as translations from "./index";
import type { TranslationKeys } from "./types";
import { isLocale } from "../lib/i18n";
import tailwind from "../../tailwind.config";

const placeholders = (s: string) => s.match(/\{\w+\}/g)?.sort() ?? [];

it("keeps translation placeholders and locale-specific fonts in sync", () => {
  const styles = parse(readFileSync("src/app/globals.css", "utf8"));
  const fonts = new Set<string>();
  const variables = new Set<string>();
  styles.walkDecls((decl) => {
    if (decl.prop.startsWith("--")) variables.add(decl.prop);
    if (decl.prop === "--font-content" && decl.parent?.type === "rule") {
      for (const match of decl.parent.selector.matchAll(/html\[lang="([^"]+)"\]/g)) fonts.add(match[1]);
    }
    if (decl.prop === "src") {
      for (const match of decl.value.matchAll(/url\(["']?(\/fonts\/[^"')]+)["']?\)/g)) {
        expect(existsSync("public" + match[1]), match[1]).toBe(true);
      }
    }
  });
  for (const [, variable] of (styles.toString() + JSON.stringify(tailwind.theme)).matchAll(/var\((--[\w-]+)/g)) {
    expect(variables.has(variable), variable).toBe(true);
  }
  for (const [name, dictionary] of Object.entries(translations)) {
    const locale = name === "zhCN" ? "zh-CN" : name;
    expect(isLocale(locale) && fonts.has(locale), locale).toBe(true);
    for (const key of Object.keys(translations.zhCN) as (keyof TranslationKeys)[]) {
      expect(placeholders(dictionary[key]), locale + "." + key).toEqual(placeholders(translations.zhCN[key]));
    }
  }
});
