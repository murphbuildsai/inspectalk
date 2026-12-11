// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { FloorPlan } from "@/components/FloorPlan";
import { ReportView } from "@/components/ReportView";
import { withAdditions } from "@/domain/additions";
import { addRoom, createInspection, recordFinding, selectRoom, setChecklistStatus } from "@/domain/operations";
import { buildProperty, findBuiltInTemplate } from "@/domain/templates";
import type { Inspection, OperationResult } from "@/domain/types";
import { WESTBROOK_RESIDENCE } from "@/domain/westbrook";
import { inspectionService } from "@/services/inspection-service";

vi.mock("@/services/inspection-service", () => ({
  inspectionService: { selectRoom: vi.fn(), getState: () => ({ mode: "local" }) },
}));
vi.mock("@/components/FindingPhotos", () => ({ usePhotoUrls: () => ({}) }));

const ctx = { actor: "inspector" as const, now: "2026-12-10T12:00:00.000Z" };
const note = "Attic viewed from the hatch only";
function success<T>(result: OperationResult<T>): Inspection {
  if (!result.ok) throw new Error(result.message);
  return result.inspection;
}
function home() {
  const template = findBuiltInTemplate("builtin-home")!;
  // Synthetic test data, exercising the real-property branch without real personal data.
  const property = buildProperty(template, { propertyName: "Example test house", addressLabel: "123 Example Lane, Test City" }, "prop-test");
  const inspection = createInspection(property, ctx, { embedProperty: true, type: template.type });
  return { property, inspection };
}
function limitedHome() {
  const { property, inspection } = home();
  const selected = success(selectRoom(inspection, property, { roomId: "attic-insulation" }, ctx));
  return { property, inspection: success(setChecklistStatus(selected, property, {
    checklistItemId: "insulation", status: "not_inspected", note,
  }, ctx)) };
}

beforeEach(() => vi.clearAllMocks());
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("automatic floor plan", () => {
  it("draws every room of the 11-room home once in three columns", () => {
    const props = home();
    render(<FloorPlan {...props} />);
    const plan = screen.getByTestId("floor-plan");
    expect(within(plan).getAllByRole("button")).toHaveLength(11);
    expect(plan.getAttribute("aria-label")).toBe("Example test house floor plan");
    expect(plan.getAttribute("viewBox")).toBe("0 0 820 560");
    props.property.rooms.forEach((room) => expect(screen.getAllByTestId(`plan-${room.id}`)).toHaveLength(1));
    expect(screen.queryByTestId("plan-added-rooms")).toBeNull();
    const boxes = within(plan).getAllByRole("button").map((room) => room.querySelector("rect")!);
    expect(boxes.slice(0, 3).map((box) => box.getAttribute("x"))).toEqual(["30", "290", "550"]);
    expect(boxes[3]!.getAttribute("y")).toBe("160");
  });

  it("preserves all four Westbrook shapes and its exterior wall", () => {
    render(<FloorPlan property={WESTBROOK_RESIDENCE} inspection={createInspection(WESTBROOK_RESIDENCE, ctx)} />);
    const plan = screen.getByTestId("floor-plan");
    expect(within(plan).getAllByRole("button")).toHaveLength(4);
    expect(plan.getAttribute("viewBox")).toBe("0 0 580 410");
    const expected = {
      "living-room": [30, 30, 300, 210], kitchen: [330, 30, 220, 130],
      bathroom: [330, 160, 220, 80], bedroom: [30, 240, 520, 140],
    };
    for (const [id, bounds] of Object.entries(expected)) {
      const rect = screen.getByTestId(`plan-${id}`).querySelector("rect")!;
      expect(["x", "y", "width", "height"].map((name) => Number(rect.getAttribute(name)))).toEqual(bounds);
    }
    expect(plan.querySelector('rect[stroke-width="7"]')).not.toBeNull();
  });

  it("draws added rooms once, even when the caller has already merged additions", () => {
    const { property, inspection } = home();
    const added = success(addRoom(inspection, property, { name: "Utility room" }, ctx));
    const { rerender } = render(<FloorPlan property={property} inspection={added} />);
    expect(within(screen.getByTestId("floor-plan")).getAllByRole("button")).toHaveLength(12);
    expect(screen.getByTestId("plan-utility-room").getAttribute("aria-pressed")).toBe("true");
    rerender(<FloorPlan property={withAdditions(property, added)} inspection={added} />);
    expect(screen.getAllByTestId("plan-utility-room")).toHaveLength(1);
    expect(screen.queryByTestId("plan-added-rooms")).toBeNull();
  });

  it("keeps added Westbrook rooms in its existing list", () => {
    const inspection = success(addRoom(createInspection(WESTBROOK_RESIDENCE, ctx), WESTBROOK_RESIDENCE, { name: "Utility room" }, ctx));
    render(<FloorPlan property={WESTBROOK_RESIDENCE} inspection={inspection} />);
    expect(within(screen.getByTestId("floor-plan")).getAllByRole("button")).toHaveLength(4);
    expect(screen.getByTestId("plan-added-rooms").textContent).toContain("Utility room");
  });

  it("fits 30 rooms vertically and contains long names", () => {
    const template = findBuiltInTemplate("builtin-home")!;
    const property = buildProperty({ ...template, rooms: Array.from({ length: 30 }, (_, index) => ({
      id: `room-${index}`, name: `Long room name with extra words ${index}`, checklist: [{ id: "condition", label: "Condition" }],
    })) }, { propertyName: "Large test house", addressLabel: "Example address" }, "prop-large");
    render(<FloorPlan property={property} inspection={createInspection(property, ctx, { embedProperty: true })} />);
    const plan = screen.getByTestId("floor-plan");
    expect(within(plan).getAllByRole("button")).toHaveLength(30);
    expect(plan.getAttribute("viewBox")).toBe("0 0 820 1340");
    expect(screen.getByTitle(property.rooms[29]!.name).className).toContain("text-ellipsis");
    const last = screen.getByTestId("plan-room-29").querySelector("rect")!;
    expect(Number(last.getAttribute("y")) + Number(last.getAttribute("height"))).toBeLessThan(1340);
  });

  it("reflows into two or one columns when its container narrows", () => {
    let resize: ResizeObserverCallback;
    const disconnect = vi.fn();
    vi.stubGlobal("ResizeObserver", class {
      constructor(callback: ResizeObserverCallback) { resize = callback; }
      observe() {}
      disconnect = disconnect;
    });
    const { unmount } = render(<FloorPlan {...home()} />);
    const setWidth = (width: number) => act(() => resize([{ contentRect: { width } } as ResizeObserverEntry], {} as ResizeObserver));
    setWidth(400);
    expect(screen.getByTestId("floor-plan").getAttribute("viewBox")).toBe("0 0 560 820");
    setWidth(320);
    expect(screen.getByTestId("floor-plan").getAttribute("viewBox")).toBe("0 0 300 1470");
    setWidth(800);
    expect(screen.getByTestId("floor-plan").getAttribute("viewBox")).toBe("0 0 820 560");
    unmount();
    expect(disconnect).toHaveBeenCalledOnce();
  });

  it("supports click and keyboard selection and locks both after review", () => {
    const props = home();
    const { rerender } = render(<FloorPlan {...props} />);
    const room = screen.getByTestId("plan-roof");
    fireEvent.click(room);
    fireEvent.keyDown(room, { key: "Enter" });
    fireEvent.keyDown(room, { key: " " });
    expect(inspectionService.selectRoom).toHaveBeenCalledTimes(3);
    expect(inspectionService.selectRoom).toHaveBeenLastCalledWith({ roomId: "roof" }, "inspector", "manual-ui");
    for (const status of ["ready_for_review", "approved"] as const) {
      rerender(<FloorPlan property={props.property} inspection={{ ...props.inspection, status }} />);
      expect(room.getAttribute("tabindex")).toBe("-1");
      fireEvent.click(room);
      fireEvent.keyDown(room, { key: "Enter" });
      fireEvent.keyDown(room, { key: " " });
    }
    expect(inspectionService.selectRoom).toHaveBeenCalledTimes(3);
  });

  it("counts not-inspected items as resolved with grey ticks and a grey completion mark", () => {
    const { property, inspection: initial } = limitedHome();
    let inspection = initial;
    for (const item of property.rooms.find((room) => room.id === "attic-insulation")!.checklist) {
      inspection = success(setChecklistStatus(inspection, property, { checklistItemId: item.id, status: "not_inspected", note }, ctx));
    }
    render(<FloorPlan property={property} inspection={inspection} />);
    const room = screen.getByTestId("plan-attic-insulation");
    expect(room.getAttribute("aria-label")).toContain("4 of 4 items resolved");
    expect(room.querySelectorAll('rect[fill="#88918d"]')).toHaveLength(4);
    expect(room.querySelector("circle")?.getAttribute("fill")).toBe("#88918d");
  });

  it("retains redline clouds and active highlighting for rooms with findings", () => {
    const { property, inspection } = home();
    const selected = success(selectRoom(inspection, property, { roomId: "roof" }, ctx));
    const recorded = success(recordFinding(selected, property, { checklistItemId: "roof-covering", description: "Test inspector reported damaged shingles", severity: "moderate" }, ctx));
    render(<FloorPlan property={property} inspection={recorded} />);
    const room = screen.getByTestId("plan-roof");
    expect(room.getAttribute("aria-pressed")).toBe("true");
    expect(room.querySelector("rect")?.getAttribute("fill")).toBe("#e3f3f0");
    expect(room.querySelector('path[stroke="#c23a2b"]')).not.toBeNull();
    expect(room.getAttribute("aria-label")).toContain("1 open findings");
  });
});

describe("report limitations", () => {
  it("shows the neutral status with its reason and a limitations list", () => {
    render(<ReportView {...limitedHome()} />);
    expect(screen.getByText(`Not inspected — ${note}`).className).toBe("text-pencil");
    expect(within(screen.getByRole("region", { name: "Limitations" })).getByText(`Attic & insulation — Insulation: ${note}`)).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Home inspection report: Example test house" })).toBeTruthy();
    expect(screen.getByText("123 Example Lane, Test City")).toBeTruthy();
    expect(screen.queryByText(/fictional demo property/i)).toBeNull();
  });

  it("omits limitations when no items are not inspected", () => {
    render(<ReportView {...home()} />);
    expect(screen.queryByRole("heading", { name: "Limitations" })).toBeNull();
  });

  it("retains the fictional notice for Westbrook", () => {
    render(<ReportView property={WESTBROOK_RESIDENCE} inspection={createInspection(WESTBROOK_RESIDENCE, ctx)} />);
    expect(screen.getByText("Fictional demo property — Unit 2B")).toBeTruthy();
  });
});
