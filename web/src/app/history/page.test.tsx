import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { api } from "@/lib/api";
import { I18nProvider, getTranslation } from "@/lib/i18n";
import HistoryPage from "./page";
import { TASK_TYPES } from "@/task-types";
const session = { user: { id: "user" }, loading: false };
vi.mock("@/lib/auth", () => ({ useAuth: () => session }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
afterEach(() => vi.restoreAllMocks());
it("shows a failed history load separately from empty history and can retry", async () => {
  vi.spyOn(api, "get").mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ items: [], total: 0 });
  render(<I18nProvider><HistoryPage /></I18nProvider>);
  const alert = await screen.findByRole("alert");
  expect(screen.queryByText(getTranslation("history.empty"))).not.toBeInTheDocument();
  fireEvent.click(within(alert).getByRole("button"));
  expect(await screen.findByText(getTranslation("history.empty"))).toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});
it("offers preview and download for every successful conversion type", async () => {
  vi.spyOn(api, "get").mockResolvedValue({ total: TASK_TYPES.length, items: TASK_TYPES.map((task_type) => ({
    id: task_type, filename: task_type + ".pdf", task_type, task_id: task_type,
    task_status: "success", file_status: "active", file_size: 50, created_at: "2026-01-01T00:00:00Z",
  })) });
  render(<I18nProvider><HistoryPage /></I18nProvider>);
  await screen.findByText("pdf_watermark.pdf");
  expect(screen.getAllByRole("button", { name: getTranslation("history.preview") })).toHaveLength(TASK_TYPES.length);
  expect(screen.getAllByRole("button", { name: getTranslation("history.download") })).toHaveLength(TASK_TYPES.length);
});

it("requires confirmation and removes a history entry only after successful deletion", async () => {
  vi.spyOn(api, "get").mockResolvedValue({ total: 1, items: [{
    id: "source", filename: "a.pdf", file_type: "pdf", file_size: 50, created_at: "2026-01-01T00:00:00Z",
  }] });
  const remove = vi.spyOn(api, "delete").mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(undefined);
  vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValue(true);
  const alert = vi.spyOn(window, "alert").mockImplementation(() => {});
  render(<I18nProvider><HistoryPage /></I18nProvider>);
  const button = await screen.findByTitle(getTranslation("history.delete"));
  fireEvent.click(button);
  expect(remove).not.toHaveBeenCalled();
  fireEvent.click(button);
  await vi.waitFor(() => expect(alert).toHaveBeenCalledWith(getTranslation("history.deleteFailed")));
  expect(screen.getByText("a.pdf")).toBeInTheDocument();
  fireEvent.click(button);
  expect(await screen.findByText(getTranslation("history.empty"))).toBeInTheDocument();
  expect(remove).toHaveBeenCalledWith("/api/documents/source");
});
