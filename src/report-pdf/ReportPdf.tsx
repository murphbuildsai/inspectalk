import { Document, Font, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { ReactNode } from "react";
import { COMPARISON_LABEL, formatInspectionDate, type ComparisonChange, type InspectionReport } from "@/domain/report";
import { checklistLabel, severityLabel } from "@/domain/labels";
import type { Severity } from "@/domain/types";

/** D-078: presentation only; the PDF and on-screen report share buildReport's data. */
Font.registerHyphenationCallback((word) => [word]);

const C = {
  forest: "#102825", teal: "#14766E", mint: "#77DDC4", porcelain: "#F7F8F5",
  graphite: "#172421", pencil: "#5E676C", hairline: "#DDE3E2", redline: "#C8372D",
  amber: "#B7791F", amberWash: "#FBF3E5", stamp: "#2D7A5F", stampWash: "#EAF4EE",
};
const s = StyleSheet.create({
  // All continuation pages start below the running header. The first-page band consumes this inset.
  page: { paddingTop: 64, paddingBottom: 56, paddingHorizontal: 40, fontFamily: "Helvetica", fontSize: 9.5, color: C.graphite, lineHeight: 1.4 },
  band: { marginTop: -64, marginHorizontal: -40, paddingHorizontal: 40, height: 92, backgroundColor: C.forest, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  brand: { fontFamily: "Helvetica-Bold", fontSize: 16, color: "#FFFFFF" },
  brandLabel: { fontSize: 8, letterSpacing: 1, color: C.mint, marginTop: 3 },
  bandMeta: { color: C.porcelain, textAlign: "right", fontSize: 9 },
  titleArea: { flexDirection: "row", alignItems: "center", marginTop: 22, marginBottom: 20 },
  titleCopy: { flex: 1, paddingRight: 20 },
  title: { fontFamily: "Helvetica-Bold", fontSize: 20, lineHeight: 1.2, marginBottom: 7 },
  address: { color: C.pencil },
  markArea: { width: 145, paddingHorizontal: 8, paddingVertical: 8 },
  stamp: { borderWidth: 2, borderColor: C.stamp, borderRadius: 4, paddingVertical: 9, paddingHorizontal: 12, transform: "rotate(-6deg)", alignItems: "center", color: C.stamp },
  draftMark: { borderWidth: 1.5, borderStyle: "dashed", borderColor: C.pencil, borderRadius: 4, padding: 8, transform: "rotate(-6deg)", alignItems: "center", color: C.pencil },
  facts: { flexDirection: "row", gap: 8 },
  fact: { flex: 1, backgroundColor: C.porcelain, borderWidth: 0.75, borderColor: C.hairline, borderRadius: 4, padding: 10, minHeight: 70 },
  factLabel: { fontSize: 8, color: C.pencil, marginBottom: 6 },
  factValue: { fontSize: 18, fontFamily: "Helvetica-Bold", lineHeight: 1.15 },
  progressTrack: { height: 3, backgroundColor: C.hairline, borderRadius: 2, marginTop: 8 },
  progressFill: { height: 3, backgroundColor: C.teal, borderRadius: 2 },
  chips: { flexDirection: "row", gap: 6, marginTop: 8 },
  badge: { fontSize: 7.5, fontFamily: "Helvetica-Bold", paddingVertical: 2, paddingHorizontal: 6, borderRadius: 3 },
  heading: { marginTop: 18, marginBottom: 9, paddingBottom: 6, borderBottomWidth: 0.75, borderBottomColor: C.hairline },
  sectionLabel: { fontSize: 8, fontFamily: "Helvetica-Bold", color: C.teal, letterSpacing: 1, marginBottom: 3 },
  sectionTitle: { fontSize: 13, fontFamily: "Helvetica-Bold" },
  summaryLine: { flexDirection: "row", marginBottom: 4 },
  bullet: { width: 12, color: C.teal },
  room: { borderWidth: 0.75, borderColor: C.hairline, borderRadius: 4, marginBottom: 12 },
  roomHeader: { backgroundColor: C.porcelain, padding: 10, flexDirection: "row", alignItems: "center", gap: 8, borderBottomWidth: 0.75, borderBottomColor: C.hairline },
  roomName: { fontFamily: "Helvetica-Bold", fontSize: 11 },
  roomChip: { fontSize: 7, paddingHorizontal: 5, paddingVertical: 2, borderRadius: 3 },
  checklist: { paddingHorizontal: 10, paddingTop: 10, paddingBottom: 4 },
  itemsRow: { flexDirection: "row" },
  item: { width: "50%", paddingRight: 14, marginBottom: 8 },
  itemStatus: { flexDirection: "row", alignItems: "center", marginTop: 2 },
  dot: { width: 4, height: 4, borderRadius: 2, marginRight: 5 },
  note: { fontSize: 8, color: C.pencil, marginTop: 3, paddingLeft: 9 },
  finding: { marginHorizontal: 10, paddingVertical: 8, borderTopWidth: 0.75, borderTopColor: C.hairline, flexDirection: "row", alignItems: "flex-start", gap: 8 },
  findingMeta: { color: C.pencil, fontSize: 8, marginTop: 3 },
  cmpIntro: { color: C.pencil, fontSize: 8.5, marginBottom: 8 },
  cmpRoom: { fontFamily: "Helvetica-Bold", fontSize: 9.5, marginTop: 10, marginBottom: 3 },
  cmpRow: { flexDirection: "row", fontSize: 8, lineHeight: 1.3, paddingVertical: 3, paddingHorizontal: 6, borderBottomWidth: 0.5, borderBottomColor: C.hairline },
  cmpHead: { flexDirection: "row", fontSize: 7.5, fontFamily: "Helvetica-Bold", color: "#FFFFFF", backgroundColor: C.forest, paddingVertical: 3, paddingHorizontal: 6 },
  cmpItem: { width: "30%", paddingRight: 6 },
  cmpIn: { width: "30%", paddingRight: 6 },
  cmpOut: { width: "18%", paddingRight: 6 },
  cmpChange: { width: "22%" },
  muted: { color: C.pencil, fontSize: 8 },
  limitations: { backgroundColor: C.amberWash, borderLeftWidth: 3, borderLeftColor: C.amber, padding: 11 },
  photoGrid: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -4, marginTop: 9 },
  photoCell: { width: "33.333%", paddingHorizontal: 4, marginBottom: 10 },
  photoFrame: { borderWidth: 0.75, borderColor: C.hairline, padding: 5, borderRadius: 3 },
  photo: { width: "100%", height: 110, objectFit: "contain", backgroundColor: C.porcelain },
  auditRow: { flexDirection: "row", fontSize: 7.5, lineHeight: 1.4, paddingVertical: 3, paddingHorizontal: 7 },
  auditTime: { width: 108, paddingRight: 8 },
  auditBy: { width: 52, paddingRight: 8 },
  detailsGrid: { flexDirection: "row", flexWrap: "wrap", marginBottom: 14, borderTopWidth: 0.75, borderTopColor: C.hairline, paddingTop: 10 },
  detailCell: { width: "33.33%", paddingRight: 10, marginBottom: 8 },
  detailLabel: { fontSize: 7.5, color: C.pencil, marginBottom: 1 },
  detailValue: { fontFamily: "Helvetica-Bold", fontSize: 9.5 },
  signIntro: { color: C.pencil, fontSize: 8.5, marginBottom: 12 },
  signRow: { flexDirection: "row", gap: 16 },
  signBlock: { flex: 1, borderWidth: 0.75, borderColor: C.hairline, borderRadius: 4, padding: 12 },
  signRole: { fontFamily: "Helvetica-Bold", fontSize: 10, marginBottom: 10 },
  signLine: { borderBottomWidth: 0.75, borderBottomColor: C.graphite, height: 22, marginBottom: 2, justifyContent: "flex-end" },
  signCaption: { fontSize: 7, color: C.pencil, marginBottom: 10 },
  checkRow: { flexDirection: "row", alignItems: "flex-start", marginBottom: 6 },
  checkBox: { width: 9, height: 9, borderWidth: 0.9, borderColor: C.graphite, marginRight: 6, marginTop: 1 },
  ruled: { borderBottomWidth: 0.5, borderBottomColor: C.pencil, height: 16 },
  disclaimer: { marginTop: 16, paddingTop: 8, borderTopWidth: 0.75, borderTopColor: C.hairline, fontSize: 7.5, color: C.pencil },
  runningHeader: { position: "absolute", top: 26, left: 40, right: 40, height: 18 },
  runningLine: { flexDirection: "row", justifyContent: "space-between", fontSize: 7.5, lineHeight: 1.4, color: C.pencil, paddingBottom: 6, borderBottomWidth: 0.75, borderBottomColor: C.teal },
  footer: { position: "absolute", bottom: 24, left: 40, right: 40, height: 20, flexDirection: "row", justifyContent: "space-between", borderTopWidth: 0.75, borderTopColor: C.hairline, paddingTop: 6, fontSize: 7, lineHeight: 1.4, color: C.pencil },
});

const BADGE: Record<Severity, { backgroundColor: string; color: string; borderWidth?: number; borderColor?: string }> = {
  major: { backgroundColor: C.redline, color: "#FFFFFF" },
  moderate: { backgroundColor: C.amberWash, color: C.amber },
  minor: { backgroundColor: C.hairline, color: C.graphite },
  cosmetic: { backgroundColor: "#FFFFFF", color: C.pencil, borderWidth: 0.75, borderColor: C.hairline },
};
const SEVERITY_ORDER: Severity[] = ["major", "moderate", "minor", "cosmetic"];

function heading(label: string, title: string) {
  return <View style={s.heading} wrap={false} minPresenceAhead={45}>
    <Text style={s.sectionLabel}>{label}</Text>
    <Text style={s.sectionTitle}>{title}</Text>
  </View>;
}

function checklistRow(room: InspectionReport["rooms"][number], row: number) {
  return <View key={row} style={s.itemsRow} wrap={false}>
    {room.items.slice(row * 2, row * 2 + 2).map((item, index) => {
      const color = item.status === "satisfactory" ? C.stamp : item.status === "attention" ? C.redline : C.pencil;
      return <View key={index} style={s.item}>
        <Text>{item.label}{item.added && !room.added ? <Text style={s.muted}> (added)</Text> : null}</Text>
        <View style={s.itemStatus}>
          <View style={[s.dot, { backgroundColor: color }]} />
          <Text style={{ color, fontSize: 8, fontFamily: item.status === "attention" ? "Helvetica-Bold" : "Helvetica" }}>{checklistLabel(item.status)}</Text>
        </View>
        {item.note ? <Text style={s.note}>{item.note}</Text> : null}
      </View>;
    })}
  </View>;
}

const CHANGE_STYLE: Record<ComparisonChange, { color: string; bold?: boolean }> = {
  new_issue: { color: C.redline, bold: true },
  still_noted: { color: C.amber },
  improved: { color: C.stamp },
  no_change: { color: C.pencil },
  not_compared: { color: C.pencil },
  not_in_move_in: { color: C.pencil },
};

/** Move-in comparison (D-080): each item's move-in condition beside today's, and what changed. */
function comparisonSection(cmp: NonNullable<InspectionReport["comparison"]>) {
  const c = cmp.counts;
  return <View>
    {heading("COMPARISON", "Move-in comparison")}
    <Text style={s.cmpIntro}>
      Compared with the move-in inspection of {formatInspectionDate(cmp.moveIn.inspectedOn)}
      {cmp.moveIn.approvedBy ? `, approved by ${cmp.moveIn.approvedBy}` : " (the move-in report was not approved)"}. Move-in results are a copy
      taken when the comparison was set. {c.new_issue} new since move-in · {c.still_noted} noted at move-in · {c.improved} improved · {c.no_change} unchanged.
    </Text>
    {cmp.rooms.map((room) => <View key={room.id}>
      <View wrap={false} minPresenceAhead={40}>
        <Text style={s.cmpRoom}>{room.name}</Text>
        <View style={s.cmpHead}>
          <Text style={s.cmpItem}>Item</Text><Text style={s.cmpIn}>Move-in</Text><Text style={s.cmpOut}>Now</Text><Text style={s.cmpChange}>Change</Text>
        </View>
      </View>
      {room.items.map((item, i) => <View key={i} style={s.cmpRow} wrap={false}>
        <Text style={s.cmpItem}>{item.label}</Text>
        <View style={s.cmpIn}>
          <Text>{item.moveIn ? checklistLabel(item.moveIn.status) : "—"}</Text>
          {item.moveIn?.findings.map((f, j) => <Text key={j} style={{ color: C.pencil, fontSize: 7.5 }}>{severityLabel(f.severity)}: {f.description}</Text>)}
        </View>
        <Text style={s.cmpOut}>{checklistLabel(item.moveOut.status)}</Text>
        <Text style={[s.cmpChange, { color: CHANGE_STYLE[item.change].color, fontFamily: CHANGE_STYLE[item.change].bold ? "Helvetica-Bold" : "Helvetica" }]}>{COMPARISON_LABEL[item.change]}</Text>
      </View>)}
    </View>)}
  </View>;
}

function detailCell(label: string, value: string) {
  return <View key={label} style={s.detailCell}>
    <Text style={s.detailLabel}>{label}</Text>
    <Text style={s.detailValue}>{value}</Text>
  </View>;
}

/** A blank line to sign on, with a printed name above it when we know it (D-079). */
function signLine(caption: string, prefill?: string | null) {
  return <View>
    <View style={s.signLine}>{prefill ? <Text style={{ fontSize: 9.5 }}>{prefill}</Text> : null}</View>
    <Text style={s.signCaption}>{caption}</Text>
  </View>;
}

function signBlock(role: string, name: string | null, extra?: ReactNode) {
  return <View style={s.signBlock}>
    <Text style={s.signRole}>{role}</Text>
    {signLine("Printed name", name)}
    {signLine("Signature")}
    {signLine("Date")}
    {extra}
  </View>;
}

function checkLine(text: string) {
  return <View style={s.checkRow}>
    <View style={s.checkBox} />
    <Text style={{ flex: 1, fontSize: 8.5 }}>{text}</Text>
  </View>;
}

/** Signature page (D-079): rentals are signed by landlord and tenant; other inspections by inspector and client. */
function signatures(report: InspectionReport) {
  const d = report.details;
  const party = (role: string) => d.parties.find((p) => p.role === role)?.name ?? null;
  const inspector = d.inspectorName ? `${d.inspectorName}${d.inspectorLicense ? ` (License ${d.inspectorLicense})` : ""}` : null;
  return <View wrap={false} style={{ marginTop: 18 }}>
    {heading("ACKNOWLEDGEMENT", "Signatures")}
    <Text style={s.signIntro}>Sign by hand on a printed copy, or with your e-signature tool. Each party keeps a signed copy.</Text>
    {d.kind === "rental" ? (
      <View style={s.signRow}>
        {signBlock("Landlord / manager", party("Landlord / manager"))}
        {signBlock("Tenant(s)", party("Tenant(s)"), <View style={{ marginTop: 2 }}>
          {checkLine("I agree this report fairly represents the condition of the property.")}
          {checkLine("I do not agree, for these reasons:")}
          <View style={s.ruled} /><View style={s.ruled} /><View style={s.ruled} />
        </View>)}
      </View>
    ) : (
      <View style={s.signRow}>
        {signBlock("Inspector", inspector)}
        {signBlock("Client acknowledgement", party("Client"), <Text style={{ fontSize: 8.5, color: C.pencil }}>I have received this report.</Text>)}
      </View>
    )}
  </View>;
}

function auditRow(event: InspectionReport["audit"][number], index: number) {
  return <View key={`${event.at}-${index}`} style={[s.auditRow, { backgroundColor: index % 2 === 0 ? C.porcelain : "#FFFFFF" }]} wrap={false}>
    <Text style={s.auditTime}>{new Date(event.at).toLocaleString()}</Text>
    <Text style={s.auditBy}>{event.actor === "avery" ? "Avery" : "Inspector"}</Text>
    <Text style={{ flex: 1 }}>{event.summary.replaceAll("→", "->")}</Text>
  </View>;
}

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
  const needsAttention = report.severityCounts.major + report.severityCounts.moderate;
  const photoFindings = report.rooms.flatMap((r) => r.findings).filter((f) => f.photos.length > 0);
  const limitations = report.rooms.flatMap((room) => room.items
    .filter((item) => item.status === "not_inspected")
    .map((item) => `${room.name} — ${item.label}: ${item.note ?? ""}`));
  const status = report.inspection.status === "approved" ? "Approved"
    : report.inspection.status === "ready_for_review" ? "Ready for review" : "Draft";
  const progress = report.progress.total ? Math.min(100, Math.max(0, report.progress.resolved / report.progress.total * 100)) : 0;

  return (
    <Document title={report.title} author="Inspectalk" subject="Inspection report" creator="Inspectalk" producer="Inspectalk">
      <Page size="A4" style={s.page}>
        <View fixed style={s.runningHeader} render={({ pageNumber }) => pageNumber > 1 ? (
          <View style={s.runningLine}>
            <Text style={{ flex: 1, paddingRight: 12 }}>{`Inspectalk · ${report.property.name}`}</Text>
            <Text>{`${report.inspection.type} report · v${report.inspection.version} · ${report.approval ? "APPROVED" : "DRAFT"}`}</Text>
          </View>
        ) : null} />

        {/* Fresh text styles prevent 4.9 from multiplying resolved line heights during relayout. */}
        <View style={s.footer} fixed render={({ pageNumber, totalPages }: { pageNumber: number; totalPages?: number }) => (
          <View style={{ flexDirection: "row", width: "100%", fontSize: 7, lineHeight: 1.4 }}>
            <Text style={{ flex: 1, paddingRight: 12 }}>{`Generated ${generatedAt} · Prepared with Inspectalk (inspectalk.app)`}</Text>
            <Text>{`Page ${pageNumber} of ${totalPages ?? ""}`}</Text>
          </View>
        )} />

        <View wrap={false}>
          <View style={s.band}>
            <View>
              <Text style={s.brand}>Inspectalk</Text>
              <Text style={s.brandLabel}>INSPECTION REPORT</Text>
            </View>
            <View style={s.bandMeta}>
              <Text>{report.inspection.type}</Text>
              <Text>Revision v{report.inspection.version}</Text>
            </View>
          </View>
          <View style={s.titleArea}>
            <View style={s.titleCopy}>
              <Text style={s.title}>{report.title}</Text>
              <Text style={s.address}>{report.property.addressLabel}</Text>
            </View>
            <View style={s.markArea}>
              {report.approval ? (
                <View style={s.stamp}>
                  <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 14, letterSpacing: 1, marginBottom: 3 }}>APPROVED</Text>
                  <Text style={{ fontSize: 8, fontFamily: "Helvetica-Bold", textAlign: "center" }}>{report.approval.approvedBy}</Text>
                  <Text style={{ fontSize: 7, textAlign: "center" }}>{new Date(report.approval.approvedAt).toLocaleString()}</Text>
                </View>
              ) : (
                <View style={s.draftMark}><Text style={{ fontFamily: "Helvetica-Bold", fontSize: 12 }}>DRAFT</Text></View>
              )}
            </View>
          </View>
        </View>

        <View style={s.detailsGrid} wrap={false}>
          {detailCell("Inspection date", formatInspectionDate(report.details.inspectedOn))}
          {detailCell("Inspector", report.details.inspectorName
            ? `${report.details.inspectorName}${report.details.inspectorLicense ? ` · License ${report.details.inspectorLicense}` : ""}`
            : "—")}
          {report.details.parties.map((p) => detailCell(p.role, p.name || "—"))}
          {detailCell("Report revision", `v${report.inspection.version}`)}
        </View>

        <View wrap={false}>
          <View style={s.facts}>
            <View style={s.fact}>
              <Text style={s.factLabel}>Checklist</Text>
              <Text style={s.factValue}>{report.progress.resolved}/{report.progress.total}</Text>
              <View style={s.progressTrack}><View style={[s.progressFill, { width: `${progress}%` }]} /></View>
            </View>
            <View style={s.fact}><Text style={s.factLabel}>Findings</Text><Text style={s.factValue}>{findingCount}</Text></View>
            <View style={s.fact}>
              <Text style={s.factLabel}>Needs attention</Text>
              <Text style={[s.factValue, { color: needsAttention ? C.redline : C.graphite }]}>{needsAttention}</Text>
            </View>
            <View style={s.fact}>
              <Text style={s.factLabel}>Status</Text>
              <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 11, color: report.approval ? C.stamp : C.graphite }}>{status}</Text>
            </View>
          </View>
          <View style={s.chips}>
            {SEVERITY_ORDER.filter((severity) => report.severityCounts[severity] > 0).map((severity) => (
              <Text key={severity} style={[s.badge, BADGE[severity]]}>{severityLabel(severity)} {report.severityCounts[severity]}</Text>
            ))}
          </View>
        </View>

        {heading("OVERVIEW", "Summary")}
        {report.summary.map((line, index) => (
          <View key={index} style={s.summaryLine} wrap={false}>
            <Text style={s.bullet}>•</Text><Text style={{ flex: 1 }}>{line}</Text>
          </View>
        ))}

        {heading("INSPECTION DETAILS", "Rooms & findings")}
        {report.rooms.map((room) => (
          <View key={room.id} style={s.room}>
            {/* Keep the first checklist row with its header even when a nested keep-ahead is ignored. */}
            <View wrap={false}>
            <View style={s.roomHeader} wrap={false} minPresenceAhead={60}>
              <View style={{ flex: 1 }}>
                <Text style={s.roomName}>{room.name}</Text>
                {room.added ? <Text style={s.muted}>Added during inspection</Text> : null}
              </View>
              <Text style={[s.roomChip, { color: room.complete ? C.stamp : C.pencil, backgroundColor: room.complete ? C.stampWash : C.hairline }]}>{room.complete ? "Complete" : "Incomplete"}</Text>
              <Text style={s.muted}>{room.items.filter((item) => item.status !== "pending").length}/{room.items.length} items</Text>
            </View>
              <View style={[s.checklist, { paddingBottom: 0 }]}>{checklistRow(room, 0)}</View>
            </View>
            <View style={[s.checklist, { paddingTop: 0 }]}>
              {room.items.filter((_, index) => index % 2 === 0).slice(1).map((_, index) => checklistRow(room, index + 1))}
            </View>
            {room.findings.map((f) => (
              <View key={f.id} style={s.finding} wrap={false}>
                <Text style={[s.badge, BADGE[f.severity]]}>{severityLabel(f.severity)}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: "Helvetica-Bold" }}>{f.description}</Text>
                  <Text style={s.findingMeta}>{f.itemLabel ? `${f.itemLabel} · ` : ""}{f.id}{f.edited ? " · corrected" : ""}{f.photos.length ? ` · ${f.photos.length} photo${f.photos.length === 1 ? "" : "s"}` : ""}{f.sinceMoveIn ? <Text style={{ color: f.sinceMoveIn === "new" ? C.redline : C.pencil, fontFamily: f.sinceMoveIn === "new" ? "Helvetica-Bold" : "Helvetica" }}>{f.sinceMoveIn === "new" ? " · New since move-in" : " · Noted at move-in"}</Text> : null}</Text>
                </View>
              </View>
            ))}
          </View>
        ))}

        {report.comparison ? comparisonSection(report.comparison) : null}

        {limitations.length ? <View>
          {heading("SCOPE", "Limitations")}
          <View style={s.limitations}>{limitations.map((limitation, index) => (
            <Text key={index} style={{ marginBottom: 3 }} wrap={false}>• {limitation}</Text>
          ))}</View>
        </View> : null}

        {photoFindings.length ? <View>
          {heading("EVIDENCE", "Photo evidence")}
          <Text style={s.muted}>Photos taken by the inspector. Captions are the inspector&apos;s words.</Text>
          <View style={s.photoGrid}>
            {photoFindings.flatMap((f) => f.photos.map((p) => (
              <View key={p.id} style={s.photoCell} wrap={false}>
                <View style={s.photoFrame}>
                  {photoData[p.path] ? <Image src={photoData[p.path]!} style={s.photo} /> : (
                    <View style={[s.photo, { justifyContent: "center", alignItems: "center" }]}><Text style={s.muted}>Photo unavailable</Text></View>
                  )}
                  <Text style={{ fontSize: 8, marginTop: 5 }}>{p.caption}</Text>
                  <Text style={[s.muted, { marginTop: 2 }]}>{f.roomName} · {f.id}</Text>
                </View>
              </View>
            )))}
          </View>
        </View> : null}

        {report.removedFindings.length ? <View>
          {heading("REVISIONS", "Removed findings")}
          {report.removedFindings.map((f) => (
            <Text key={f.id} style={{ color: C.pencil, marginBottom: 6 }} wrap={false}>
              <Text style={{ textDecoration: "line-through" }}>{f.description}</Text> ({f.roomName}, {f.id}): removed by{" "}
              {f.removedBy === "avery" ? "Avery at the inspector's request" : "the inspector"}: &quot;{f.reason}&quot;
            </Text>
          ))}
        </View> : null}

        <Text style={s.disclaimer}>{report.disclaimer}</Text>

        {signatures(report)}

        <View wrap={false}>
          {heading("APPENDIX", "Audit trail")}
          <View style={[s.auditRow, { backgroundColor: C.forest, color: "#FFFFFF", fontFamily: "Helvetica-Bold" }]}>
            <Text style={s.auditTime}>Time</Text><Text style={s.auditBy}>By</Text><Text style={{ flex: 1 }}>Change</Text>
          </View>
          {report.audit[0] ? auditRow(report.audit[0], 0) : null}
        </View>
        {report.audit.slice(1).map((event, index) => auditRow(event, index + 1))}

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
