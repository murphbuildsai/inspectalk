// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { TemplatesManager } from "@/components/TemplatesManager";
import { BUILT_IN_TEMPLATES, buildTemplateRooms, templateInputOf, type TemplateInput } from "@/domain/templates";
import { CLIENT_HEADER } from "@/napster/avery-session";

const id = "3e337823-5457-42cd-bc11-82f792a7d817";
const sample = { id, name: "My unit", description: "", type: "custom" as const, rooms: buildTemplateRooms([{ name: "Bedroom", items: ["Windows", "Walls"] }, { name: "Kitchen", items: ["Sink"] }]) };
const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockReset().mockImplementation(async (_url, options) => {
    if (options.method === "DELETE") return Response.json({ ok: true });
    const body = JSON.parse(options.body) as TemplateInput;
    return Response.json({ template: { id, name: body.name, description: body.description ?? "", type: "custom", rooms: buildTemplateRooms(body.rooms) } });
  });
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
function fill(label: string, value: string) { fireEvent.change(screen.getByLabelText(label), { target: { value } }); }
function click(name: string) { fireEvent.click(screen.getByRole("button", { name })); }

describe("TemplatesManager", () => {
  it("adds a room and item, moves an item up, and sends the ordered request", async () => {
    render(<TemplatesManager initialTemplates={{ builtIn: [], mine: [] }} />);
    click("New template");
    fill("Template name", "Fictional unit");
    fill("Description (optional)", "Reusable checks");
    fill("Room 1 name", "Bedroom");
    fill("Room 1, item 1", "Walls");
    click("Add item to room 1");
    fill("Room 1, item 2", "Windows");
    click("Move item 2 in room 1 up");
    expect((screen.getByLabelText("Room 1, item 1") as HTMLInputElement).value).toBe("Windows");
    click("Add room");
    fill("Room 2 name", "Kitchen");
    fill("Room 2, item 1", "Sink");
    click("Save template");
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("Saved Fictional unit"));
    expect(fetchMock).toHaveBeenCalledWith("/api/templates", {
      method: "POST", headers: { ...CLIENT_HEADER, "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Fictional unit", description: "Reusable checks", rooms: [{ name: "Bedroom", items: ["Windows", "Walls"] }, { name: "Kitchen", items: ["Sink"] }] }),
    });
    expect(screen.getByText("2 rooms · 3 items")).toBeTruthy();
  });
  it("moves rooms and items both ways, removes entries, and uses PUT for edits", async () => {
    render(<TemplatesManager initialTemplates={{ builtIn: [], mine: [sample] }} />);
    click("Edit My unit");
    click("Move room 1 down");
    expect((screen.getByLabelText("Room 1 name") as HTMLInputElement).value).toBe("Kitchen");
    click("Move room 2 up");
    click("Move item 1 in room 1 down");
    expect((screen.getByLabelText("Room 1, item 1") as HTMLInputElement).value).toBe("Walls");
    click("Remove item 2 in room 1");
    click("Remove room 2");
    click("Save template");
    await waitFor(() => expect(screen.getByRole("status")).toBeTruthy());
    expect(fetchMock.mock.calls[0]![0]).toBe(`/api/templates/${id}`);
    expect(fetchMock.mock.calls[0]![1].method).toBe("PUT");
    expect(JSON.parse(fetchMock.mock.calls[0]![1].body).rooms).toEqual([{ name: "Bedroom", items: ["Walls"] }]);
  });
  it("shows associated inline validation, focuses the first invalid field, and cancels without writes", () => {
    render(<TemplatesManager initialTemplates={{ builtIn: [], mine: [] }} />);
    click("New template");
    click("Save template");
    expect(screen.getByRole("alert").textContent).toContain("highlighted fields");
    expect(screen.getByLabelText("Template name").getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(screen.getByLabelText("Template name"));
    const errorId = screen.getByLabelText("Room 1, item 1").getAttribute("aria-describedby");
    expect(document.getElementById(errorId!)?.textContent).toBe("Enter an item label.");
    expect(fetchMock).not.toHaveBeenCalled();
    click("Cancel");
    expect(screen.queryByRole("form", { name: "Template editor" })).toBeNull();
  });
  it("copies a built-in into a custom member template with its description", async () => {
    const builtIn = BUILT_IN_TEMPLATES[0]!;
    render(<TemplatesManager initialTemplates={{ builtIn: [builtIn], mine: [] }} />);
    expect(screen.queryByRole("button", { name: `Edit ${builtIn.name}` })).toBeNull();
    click(`Copy ${builtIn.name} to edit`);
    await waitFor(() => expect(screen.getByRole("status")).toBeTruthy());
    expect(JSON.parse(fetchMock.mock.calls[0]![1].body)).toEqual({ ...templateInputOf(builtIn), name: `${builtIn.name} (copy)` });
    expect(screen.getByRole("button", { name: `Edit ${builtIn.name} (copy)` })).toBeTruthy();
  });
  it("requires a confirmation before deletion and preserves the card after a failed delete", async () => {
    render(<TemplatesManager initialTemplates={{ builtIn: [], mine: [sample] }} />);
    click("Delete My unit");
    expect(fetchMock).not.toHaveBeenCalled();
    click("Cancel delete");
    expect(fetchMock).not.toHaveBeenCalled();
    click("Delete My unit");
    fetchMock.mockResolvedValueOnce(Response.json({ error: "TEMPLATE_REQUEST_FAILED" }, { status: 500 }));
    click("Confirm delete");
    await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
    expect(screen.getByRole("heading", { name: "My unit" })).toBeTruthy();
    click("Confirm delete");
    await waitFor(() => expect(screen.queryByRole("heading", { name: "My unit" })).toBeNull());
    expect(fetchMock.mock.calls[1]![1].method).toBe("DELETE");
  });
  it("keeps unsaved values on a network error and permits retry", async () => {
    render(<TemplatesManager initialTemplates={{ builtIn: [], mine: [sample] }} />);
    click("Edit My unit");
    fill("Template name", "Renamed");
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    click("Save template");
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("try again"));
    expect((screen.getByLabelText("Template name") as HTMLInputElement).value).toBe("Renamed");
    click("Save template");
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("Saved Renamed"));
  });
  it("prevents additional creates at 50 but still allows editing", () => {
    render(<TemplatesManager initialTemplates={{ builtIn: [BUILT_IN_TEMPLATES[0]!], mine: Array.from({ length: 50 }, (_, i) => ({ ...sample, id: `${i}`, name: `Template ${i}` })) }} />);
    expect((screen.getByRole("button", { name: "New template" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: /Copy .* to edit/ }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Edit Template 0" }) as HTMLButtonElement).disabled).toBe(false);
  });
  it("keeps at least one room/item and disables controls at the upper limits", () => {
    const full = { ...sample, rooms: buildTemplateRooms(Array.from({ length: 30 }, (_, i) => ({ name: `Room ${i}`, items: Array.from({ length: i === 0 ? 30 : 1 }, (_, j) => `Item ${j}`) }))) };
    render(<TemplatesManager initialTemplates={{ builtIn: [], mine: [full] }} />);
    click("Edit My unit");
    const editor = within(screen.getByRole("form", { name: "Template editor" }));
    expect((editor.getByRole("button", { name: "Add room" }) as HTMLButtonElement).disabled).toBe(true);
    expect((editor.getByRole("button", { name: "Add item to room 1" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
