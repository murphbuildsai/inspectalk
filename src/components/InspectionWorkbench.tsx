"use client";

import { useEffect, useState } from "react";
import { ensureEdgeMcpRegistered } from "@/edge-mcp";
import { ActivityLog } from "./ActivityLog";
import { AveryPanel } from "./AveryPanel";
import { FindingsList } from "./FindingsList";
import { ManualControls } from "./ManualControls";
import { RoomSelector } from "./RoomSelector";
import { useInspection } from "./use-inspection";

export function InspectionWorkbench() {
  const { property, inspection, activity } = useInspection();
  const [toolNames, setToolNames] = useState<string[]>([]);

  // Register the Edge MCP surface on mount (browser only), BEFORE any SDK init.
  // This registers tools locally and costs nothing; it does not start a session.
  useEffect(() => {
    ensureEdgeMcpRegistered();
    document.modelContext
      .getTools()
      .then((tools) => setToolNames(tools.map((t) => t.name)))
      .catch(() => setToolNames([]));
  }, []);

  const activeRoom = property.rooms.find((r) => r.id === inspection.activeRoomId) ?? null;

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <div
        role="note"
        className="mb-4 rounded-md border border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-900"
        data-testid="demo-banner"
      >
        <strong>TEST / DEMO MODE</strong> — Phase 1 technical proof. Westbrook Residence is fictional. Inspection
        state is local to this tab and resets on reload. Do not enter real tenant or property data.
      </div>

      <header className="mb-6 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">SiteScribe</h1>
          <p className="text-sm text-gray-600">
            {property.name} · {property.addressLabel} · {inspection.type.replace("_", "-")} inspection ·{" "}
            <span data-testid="inspection-status">{inspection.status.replaceAll("_", " ")}</span>
          </p>
        </div>
        <p className="text-xs text-gray-500" data-testid="edge-mcp-tools">
          Edge MCP tools registered: {toolNames.length ? toolNames.join(", ") : "none yet"}
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
        <div className="space-y-6">
          <AveryPanel />
          <ActivityLog entries={activity} />
        </div>

        <div className="space-y-6">
          <RoomSelector property={property} inspection={inspection} />
          {activeRoom ? (
            <ManualControls room={activeRoom} inspection={inspection} />
          ) : (
            <p className="rounded-lg border border-dashed border-gray-300 bg-white p-4 text-sm text-gray-600">
              Select a room (by clicking or by asking Avery) to see its checklist and record findings.
            </p>
          )}
          <FindingsList property={property} inspection={inspection} />
        </div>
      </div>
    </div>
  );
}
