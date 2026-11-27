"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { withAdditions } from "@/domain/additions";
import { INSPECTION_STATUS_LABEL, INSPECTION_STATUS_PILL } from "@/domain/labels";
import type { Inspection } from "@/domain/types";
import { ensureEdgeMcpRegistered } from "@/edge-mcp";
import { HttpBackend } from "@/services/http-backend";
import { inspectionService } from "@/services/inspection-service";
import { purgeExpiredDemoPhotos } from "@/services/photos";
import { AccountMenu } from "./AccountMenu";
import { ActivityLog } from "./ActivityLog";
import { AveryPanel } from "./AveryPanel";
import { CaptionsPanel } from "./CaptionsPanel";
import { FindingsList } from "./FindingsList";
import { FloorPlan } from "./FloorPlan";
import { InspectionStatusBar } from "./InspectionStatusBar";
import { ManualControls } from "./ManualControls";
import { ReportView } from "./ReportView";
import { RoomSelector } from "./RoomSelector";
import { TitleBlock } from "./TitleBlock";
import { useInspection } from "./use-inspection";
import { useLiveSync } from "./use-live-sync";

export type CloudSession = {
  inspection: Inspection;
  userId: string;
  email: string | null;
  displayName: string | null;
  isDemo: boolean;
};

type View = "inspect" | "report";

export function InspectionWorkbench({ cloud }: { cloud: CloudSession | null }) {
  // Cloud mode: hand the BROWSER store the server-rendered inspection + the server backend, once per
  // inspection. Runs in a layout effect (browser only, before paint), never during render: connecting
  // notifies subscribers, which must not happen while React is rendering, and never during SSR (the
  // module singleton would be shared across requests).
  const connectedId = useRef<string | null>(null);
  const cloudInspection = cloud?.inspection ?? null;
  useLayoutEffect(() => {
    if (cloudInspection && connectedId.current !== cloudInspection.id) {
      connectedId.current = cloudInspection.id;
      inspectionService.connect(new HttpBackend(), cloudInspection);
    }
  }, [cloudInspection]);
  const [serverSnapshot] = useState(() => {
    const base = inspectionService.getState();
    return cloud ? { ...base, inspection: cloud.inspection, activity: [], mode: "cloud" as const } : base;
  });
  const { property: baseProperty, inspection, activity, mode } = useInspection(serverSnapshot);
  // Every panel sees the rooms and items added during this inspection (D-052).
  const property = useMemo(() => withAdditions(baseProperty, inspection), [baseProperty, inspection]);
  const sync = useLiveSync(cloud ? cloud.inspection.id : null);
  const [toolNames, setToolNames] = useState<string[]>([]);
  const [view, setView] = useState<View>("inspect");

  // Shared demo account: delete its photos older than 24 hours (D-059). Best effort, browser only.
  const isDemo = cloud?.isDemo ?? false;
  useEffect(() => {
    if (isDemo) void purgeExpiredDemoPhotos().catch(() => 0);
  }, [isDemo]);

  // Register the Edge MCP surface on mount (browser only), BEFORE any SDK init. Free; starts no session.
  useEffect(() => {
    ensureEdgeMcpRegistered();
    document.modelContext
      .getTools()
      .then((tools) => setToolNames(tools.map((t) => t.name)))
      .catch(() => setToolNames([]));
  }, []);

  const activeRoom = property.rooms.find((r) => r.id === inspection.activeRoomId) ?? null;

  return (
    <div className="mx-auto max-w-[1400px] px-4 pb-32 pt-4 sm:px-6 md:pb-10">
      <p role="note" className="no-print mb-3 text-xs text-pencil" data-testid="demo-banner">
        <strong className="font-semibold text-graphite">Demo mode.</strong> Westbrook Residence is fictional, so don&apos;t
        enter real tenant or property data.
        {mode === "cloud" ? null : " Local mode: state lives in this tab and resets on reload."}
      </p>

      <TitleBlock
        property={property}
        inspection={inspection}
        account={
          cloud ? (
            <AccountMenu email={cloud.email} initialName={cloud.displayName} userId={cloud.userId} isDemo={cloud.isDemo} sync={sync} />
          ) : undefined
        }
      />

      {/* Phone: one column (Avery docks while scrolled, D-046) · tablet: 300px Avery column · desktop: 380px. */}
      <div className="mt-5 grid gap-6 md:grid-cols-[300px_minmax(0,1fr)] lg:grid-cols-[380px_minmax(0,1fr)]">
        <aside className="no-print space-y-5 md:sticky md:top-4 md:max-h-[calc(100dvh-2rem)] md:self-start md:overflow-y-auto md:pb-1">
          <AveryPanel />
          <CaptionsPanel inspectionStatus={inspection.status} />
          <ActivityLog entries={activity} toolNames={toolNames} />
        </aside>

        <main className="min-w-0 space-y-5">
          <div className="no-print flex items-end justify-between gap-4 border-b border-draft">
            <div role="tablist" aria-label="View" className="flex gap-1">
              {(["inspect", "report"] as const).map((v) => (
                <button
                  key={v}
                  role="tab"
                  type="button"
                  aria-selected={view === v}
                  onClick={() => setView(v)}
                  data-testid={`view-${v}`}
                  className={`tap font-drafted -mb-px rounded-t-md border px-4 py-2 text-sm font-semibold transition-colors ${
                    view === v ? "border-draft border-b-sheet bg-sheet text-graphite" : "border-transparent text-pencil hover:text-graphite"
                  }`}
                >
                  {v === "inspect" ? "Inspect" : "Report"}
                </button>
              ))}
            </div>
            <span className="mb-2 flex items-center gap-2 text-xs text-pencil">
              <span className="sr-only sm:not-sr-only">Status</span>
              <span
                data-testid="inspection-status"
                data-status={inspection.status}
                className={`rounded-full px-2.5 py-0.5 font-semibold ${INSPECTION_STATUS_PILL[inspection.status]}`}
              >
                {INSPECTION_STATUS_LABEL[inspection.status]}
              </span>
            </span>
          </div>

          {view === "inspect" ? (
            <>
              <InspectionStatusBar property={property} inspection={inspection} />
              <div className="grid gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
                <FloorPlan property={property} inspection={inspection} />
                <div className="space-y-5">
                  <RoomSelector property={property} inspection={inspection} />
                  {activeRoom ? (
                    <ManualControls room={activeRoom} inspection={inspection} />
                  ) : (
                    <p className="rounded-lg border border-dashed border-draft bg-sheet p-4 text-sm text-pencil">
                      Pick a room on the plan, or tell Avery where you&apos;re starting.
                    </p>
                  )}
                </div>
              </div>
              <FindingsList property={property} inspection={inspection} />
            </>
          ) : (
            <ReportView property={property} inspection={inspection} />
          )}
        </main>
      </div>
    </div>
  );
}
