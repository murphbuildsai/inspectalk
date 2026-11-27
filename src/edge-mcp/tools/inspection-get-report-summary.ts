import type { ToolDescriptor } from "@napster-corp/edge-mcp";
import { z } from "zod";
import { buildReport } from "@/domain/report";
import { inspectionService } from "@/services/inspection-service";
import { toInputSchema } from "./_shared";

export const tool: ToolDescriptor = {
  name: "inspection_get_report_summary",
  title: "Get report summary",
  description:
    "Read the inspection report summary, built only from recorded data: status, progress, findings by severity and room, " +
    "major findings, removed findings and pending items. Use it when the inspector asks you to summarize or review the report. " +
    "Read it faithfully; do not add findings, causes, costs or opinions. You cannot approve the report.",
  inputSchema: toInputSchema(z.object({}).strict()),
  annotations: { readOnlyHint: true },
  async execute() {
    const { inspection, property } = inspectionService.getState();
    const report = buildReport(inspection, property);
    inspectionService.getSnapshot("avery", "agent-tool"); // logs the read in the activity panel
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({
            ok: true,
            status: report.inspection.status,
            isDraft: report.isDraft,
            approval: report.approval,
            summary: report.summary,
            severityCounts: report.severityCounts,
            disclaimer: report.disclaimer,
          }),
        },
      ],
    };
  },
};
