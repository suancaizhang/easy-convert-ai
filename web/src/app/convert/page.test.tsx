import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { I18nProvider, getTranslation } from "@/lib/i18n";
import ConvertPage from "./page";

const route = vi.hoisted(() => ({ task: "" }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => ({ get: () => route.task }),
}));
vi.mock("@/lib/auth", () => ({ useAuth: () => ({ user: null, loading: false }) }));

function open(task: string) {
  route.task = task;
  const { container } = render(<I18nProvider><ConvertPage /></I18nProvider>);
  return container.querySelector<HTMLInputElement>('input[type="file"]')!;
}

it("falls back to generic conversion for unknown presets", () => {
  expect(open("__proto__").accept.split(",")).toContain(".pdf");
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(getTranslation("convert.title"));
});

it("rejects a manually selected incompatible file even when the picker has a preset", () => {
  const input = open("word_to_pdf");
  expect(input.accept).toBe(".docx");
  fireEvent.change(input, { target: { files: [new File(["pdf"], "a.pdf", { type: "application/pdf" })] } });
  expect(screen.getByRole("alert")).toHaveTextContent(".docx");
  const submit = screen.getByRole("button", { name: getTranslation("convert.startConvert") });
  expect(submit).toBeDisabled();
  fireEvent.change(input, { target: { files: [new File(["doc"], "a.docx")] } });
  expect(submit).toBeEnabled();
  fireEvent.click(screen.getByTitle(getTranslation("convert.removeFile")));
  expect(submit).toBeDisabled();
});
