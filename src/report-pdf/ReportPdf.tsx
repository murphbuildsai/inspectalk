import { Document, Font, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { InspectionReport } from "@/domain/report";
import { checklistLabel } from "@/domain/labels";
import type { Severity } from "@/domain/types";

/**
 * PDF version of the inspection report (D-039). Built from the SAME `buildReport` data as
 * the on-screen report, so the two can't diverge. Uses the PDF built-in Helvetica (no font
 * download) and the Inspectalk palette.
 */
// Never hyphenate (react-pdf's default splits words like "Resi-dence" across lines).
Font.registerHyphenationCallback((word) => [word]);

const C = {
  graphite: "#1f2428",
  pencil: "#5e676c",
  draft: "#b8c1c2",
  draftSoft: "#dde3e2",
  redline: "#c8372d",
  redlineWash: "#f8e4e1",
  stamp: "#2d7a5f",
};

const s = StyleSheet.create({
  page: { paddingTop: 40, paddingBottom: 56, paddingHorizontal: 44, fontFamily: "Helvetica", fontSize: 10, color: C.graphite, lineHeight: 1.4 },
  titleBlock: { borderWidth: 2, borderColor: C.graphite, flexDirection: "row", marginBottom: 16 },
  brandCell: { width: 150, padding: 8, borderRightWidth: 2, borderRightColor: C.graphite },
  brand: { fontFamily: "Helvetica-Bold", fontSize: 16 },
  cell: { flex: 1, padding: 6, borderRightWidth: 1, borderRightColor: C.draft },
  cellLast: { flex: 1, padding: 6 },
  cellLabel: { fontSize: 7, color: C.pencil },
  cellValue: { fontFamily: "Helvetica-Bold", fontSize: 9 },
  title: { fontFamily: "Helvetica-Bold", fontSize: 17, lineHeight: 1.25, marginBottom: 4, maxWidth: 340 },
  sub: { color: C.pencil, marginBottom: 10, maxWidth: 340 },
  h2: { fontFamily: "Helvetica-Bold", fontSize: 12, marginTop: 14, marginBottom: 4, paddingBottom: 2, borderBottomWidth: 1, borderBottomColor: C.draft },
  summaryLine: { marginBottom: 2 },
  itemsRow: { flexDirection: "row", flexWrap: "wrap" },
  item: { width: "50%", flexDirection: "row", justifyContent: "space-between", paddingRight: 14, marginBottom: 2 },
  finding: { flexDirection: "row", alignItems: "flex-start", marginTop: 4 },
  badge: { fontSize: 7, fontFamily: "Helvetica-Bold", paddingVertical: 1.5, paddingHorizontal: 4, borderRadius: 2, marginRight: 6, marginTop: 1 },
  muted: { color: C.pencil, fontSize: 8 },
  audit: { fontSize: 7.5, color: C.pencil, marginBottom: 1 },
  disclaimer: { marginTop: 16, paddingTop: 6, borderTopWidth: 1, borderTopColor: C.draft, fontSize: 7.5, color: C.pencil },
  stamp: { position: "absolute", top: 104, right: 44, borderWidth: 3, borderColor: C.stamp, borderRadius: 4, paddingVertical: 5, paddingHorizontal: 10, transform: "rotate(-8deg)", alignItems: "center" },
  draftMark: { position: "absolute", top: 104, right: 44, borderWidth: 1.5, borderStyle: "dashed", borderColor: C.pencil, borderRadius: 4, paddingVertical: 3, paddingHorizontal: 10, transform: "rotate(-8deg)" },
  photoGrid: { flexDirection: "row", flexWrap: "wrap", marginTop: 4 },
  photoCell: { width: "33.33%", paddingRight: 8, marginBottom: 8 },
  photo: { width: "100%", height: 110, objectFit: "contain", backgroundColor: C.draftSoft },
  footer: { position: "absolute", bottom: 24, left: 44, right: 44, flexDirection: "row", justifyContent: "space-between", fontSize: 7, color: C.pencil },
});

const BADGE: Record<Severity, { backgroundColor: string; color: string; borderWidth?: number; borderColor?: string }> = {
  major: { backgroundColor: C.redline, color: "#ffffff" },
  moderate: { backgroundColor: C.redlineWash, color: C.redline },
  minor: { backgroundColor: C.draftSoft, color: C.graphite },
  cosmetic: { backgroundColor: "#ffffff", color: C.pencil, borderWidth: 0.75, borderColor: C.draft },
};

const statusText = (s: string) => s.replaceAll("_", " ");

export function ReportPdf({
  report,
  generatedAt,
  photoData = {},
}: {
  report: InspectionReport;
  generatedAt: string;
  /** Photo path → data URL, loaded before rendering (private storage). Missing = expired. */
  photoData?: Record<string, string | null>;
}) {
  const findingCount = Object.values(report.severityCounts).reduce((a, b) => a + b, 0);
  const photoFindings = report.rooms.flatMap((r) => r.findings).filter((f) => f.photos.length > 0);
  const limitations = report.rooms.flatMap((room) => room.items
    .filter((item) => item.status === "not_inspected")
    .map((item) => `${room.name} — ${item.label}: ${item.note ?? ""}`));
  return (
    <Document title={report.title} author="Inspectalk" subject="Inspection report" creator="Inspectalk" producer="Inspectalk">
      <Page size="A4" style={s.page}>
        <View style={s.titleBlock} fixed>
          <View style={s.brandCell}>
            <Text style={s.brand}>Inspectalk</Text>
            <Text style={s.cellLabel}>Inspect by conversation</Text>
          </View>
          <View style={s.cell}>
            <Text style={s.cellLabel}>Property</Text>
            <Text style={s.cellValue}>{report.property.name}</Text>
          </View>
          <View style={s.cell}>
            <Text style={s.cellLabel}>Inspection</Text>
            <Text style={s.cellValue}>{report.inspection.type} condition report</Text>
          </View>
          <View style={s.cellLast}>
            <Text style={s.cellLabel}>Revision</Text>
            <Text style={s.cellValue}>v{report.inspection.version}</Text>
          </View>
        </View>

        {report.approval ? (
          <View style={s.stamp}>
            <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 15, color: C.stamp }}>APPROVED</Text>
            <Text style={{ fontSize: 8, color: C.stamp, fontFamily: "Helvetica-Bold" }}>{report.approval.approvedBy}</Text>
            <Text style={{ fontSize: 7, color: C.stamp }}>{new Date(report.approval.approvedAt).toLocaleString()}</Text>
          </View>
        ) : (
          <View style={s.draftMark}>
            <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 12, color: C.pencil }}>DRAFT</Text>
          </View>
        )}

        <Text style={s.title}>{report.title}</Text>
        <Text style={s.sub}>
          {report.property.addressLabel}. Status: {statusText(report.inspection.status)}. Checklist {report.progress.resolved}/
          {report.progress.total} resolved. {findingCount} finding{findingCount === 1 ? "" : "s"}.
        </Text>

        <Text style={s.h2}>Summary</Text>
        {report.summary.map((line) => (
          <Text key={line} style={s.summaryLine}>
            {line}
          </Text>
        ))}

        {report.rooms.map((room) => (
          <View key={room.id} wrap={false}>
            <Text style={s.h2}>
              {room.name} <Text style={s.muted}>({room.added ? "added during inspection, " : ""}{room.complete ? "complete" : "incomplete"})</Text>
            </Text>
            <View style={s.itemsRow}>
              {room.items.map((item) => (
                <View key={item.label} style={item.status === "not_inspected" ? [s.item, { width: "100%" }] : s.item}>
                  <Text>
                    {item.label}
                    {item.added && !room.added ? <Text style={s.muted}> (added)</Text> : null}
                  </Text>
                  <Text
                    style={{
                      color: item.status === "satisfactory" ? C.stamp : item.status === "attention" ? C.redline : C.pencil,
                      fontFamily: item.status === "attention" ? "Helvetica-Bold" : "Helvetica",
                      ...(item.status === "not_inspected" ? { flex: 1, marginLeft: 8 } : {}),
                    }}
                  >
                    {checklistLabel(item.status)}
                    {item.status === "not_inspected" && item.note ? ` — ${item.note}` : null}
                  </Text>
                </View>
              ))}
            </View>
            {room.findings.map((f) => (
              <View key={f.id} style={s.finding}>
                <Text style={[s.badge, BADGE[f.severity]]}>{f.severity}</Text>
                <Text style={{ flex: 1 }}>
                  <Text style={{ fontFamily: "Helvetica-Bold" }}>{f.description}</Text>
                  <Text style={s.muted}>
                    {"  "}
                    {f.itemLabel ? `${f.itemLabel}, ` : ""}
                    {f.id}
                    {f.edited ? ", corrected" : ""}
                    {f.photos.length ? `, ${f.photos.length} photo${f.photos.length === 1 ? "" : "s"}` : ""}
                  </Text>
                </Text>
              </View>
            ))}
          </View>
        ))}

        {limitations.length ? (
          <View>
            <Text style={s.h2}>Limitations</Text>
            {limitations.map((limitation, index) => (
              <Text key={index} style={{ color: C.pencil, marginBottom: 2 }}>• {limitation}</Text>
            ))}
          </View>
        ) : null}

        {photoFindings.length ? (
          <View>
            <Text style={s.h2}>Photo evidence</Text>
            <Text style={s.muted}>Photos taken by the inspector. Captions are the inspector's words.</Text>
            <View style={s.photoGrid}>
              {photoFindings.flatMap((f) =>
                f.photos.map((p) => (
                  <View key={p.id} style={s.photoCell} wrap={false}>
                    {photoData[p.path] ? (
                      <Image src={photoData[p.path]!} style={s.photo} />
                    ) : (
                      <View style={[s.photo, { justifyContent: "center", alignItems: "center" }]}>
                        <Text style={s.muted}>Photo unavailable</Text>
                      </View>
                    )}
                    <Text style={{ fontSize: 8, marginTop: 2 }}>{p.caption}</Text>
                    <Text style={s.muted}>
                      {f.roomName}, {f.id}
                    </Text>
                  </View>
                )),
              )}
            </View>
          </View>
        ) : null}

        {report.removedFindings.length ? (
          <View wrap={false}>
            <Text style={s.h2}>Removed findings</Text>
            {report.removedFindings.map((f) => (
              <Text key={f.id} style={{ color: C.pencil, marginBottom: 2 }}>
                <Text style={{ textDecoration: "line-through" }}>{f.description}</Text> ({f.roomName}, {f.id}): removed by{" "}
                {f.removedBy === "avery" ? "Avery at the inspector's request" : "the inspector"}: "{f.reason}"
              </Text>
            ))}
          </View>
        ) : null}

        <Text style={s.h2}>Audit trail</Text>
        {report.audit.map((e, i) => (
          <Text key={`${e.at}-${i}`} style={s.audit}>
            {new Date(e.at).toLocaleString()}  {e.actor === "avery" ? "Avery" : "Inspector"}: {e.summary.replace("→", "->")}
          </Text>
        ))}

        <Text style={s.disclaimer}>{report.disclaimer}</Text>

        <View style={s.footer} fixed>
          <Text>
            {report.property.name}, {report.inspection.type.toLowerCase()} report. Generated {generatedAt}.
          </Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

/** File name like "westbrook-residence-move-out-report-v24.pdf". */
export function reportFileName(report: InspectionReport): string {
  const slug = `${report.property.name}-${report.inspection.type}-report-v${report.inspection.version}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `${slug}.pdf`;
}
