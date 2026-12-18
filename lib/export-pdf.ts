import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { normalizeProposalDocument } from "@/lib/estimation-proposal-engine";
import { normalizeScopeDiffReport } from "@/lib/scope-diff-engine";
import type { ProjectBrief } from "@/types/brief";
import type {
  EstimationDraft,
  ProposalDocument,
  ScopeDiffReport,
} from "@/types/workspace";

/**
 * Multi-page consultancy-grade PDF report generator using jsPDF + jspdf-autotable.
 * Uses DejaVuSans TTF fonts for Unicode + Indian Rupee (₹) support.
 * Always reads from the latest edited ProjectBrief.
 */

let cachedFonts: { regular: string; bold: string } | null = null;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

async function loadDejaVuFonts(): Promise<{ regular: string; bold: string } | null> {
  if (cachedFonts) return cachedFonts;

  try {
    if (typeof window === "undefined") {
      // Node.js runtime (automated tests / SSR)
      const fs = await import("node:fs");
      const path = await import("node:path");
      const regularPath = path.join(process.cwd(), "public", "fonts", "DejaVuSans.ttf");
      const boldPath = path.join(process.cwd(), "public", "fonts", "DejaVuSans-Bold.ttf");
      if (fs.existsSync(regularPath) && fs.existsSync(boldPath)) {
        cachedFonts = {
          regular: fs.readFileSync(regularPath).toString("base64"),
          bold: fs.readFileSync(boldPath).toString("base64"),
        };
        return cachedFonts;
      }
      return null;
    }

    const [regRes, boldRes] = await Promise.all([
      fetch("/fonts/DejaVuSans.ttf"),
      fetch("/fonts/DejaVuSans-Bold.ttf"),
    ]);

    if (!regRes.ok || !boldRes.ok) return null;

    const [regBuf, boldBuf] = await Promise.all([
      regRes.arrayBuffer(),
      boldRes.arrayBuffer(),
    ]);

    cachedFonts = {
      regular: arrayBufferToBase64(regBuf),
      bold: arrayBufferToBase64(boldBuf),
    };
    return cachedFonts;
  } catch {
    return null;
  }
}

function registerFonts(
  doc: jsPDF,
  fonts: { regular: string; bold: string } | null
): string {
  if (!fonts) return "helvetica";
  doc.addFileToVFS("DejaVuSans.ttf", fonts.regular);
  doc.addFont("DejaVuSans.ttf", "DejaVuSans", "normal");
  doc.addFileToVFS("DejaVuSans-Bold.ttf", fonts.bold);
  doc.addFont("DejaVuSans-Bold.ttf", "DejaVuSans", "bold");
  return "DejaVuSans";
}

function safeText(value: string | null | undefined, fallback = "Not specified"): string {
  const trimmed = value?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : fallback;
}

function ensureSpace(doc: jsPDF, currentY: number, neededHeight: number): number {
  const pageHeight = doc.internal.pageSize.getHeight();
  if (currentY + neededHeight > pageHeight - 22) {
    doc.addPage();
    return 26;
  }
  return currentY;
}

function drawSectionHeading(
  doc: jsPDF,
  fontFamily: string,
  title: string,
  y: number
): number {
  const nextY = ensureSpace(doc, y, 16);
  doc.setFont(fontFamily, "bold");
  doc.setFontSize(12);
  doc.setTextColor(11, 31, 58); // #0b1f3a
  doc.text(title, 14, nextY);
  doc.setDrawColor(13, 148, 136); // #0d9488
  doc.setLineWidth(0.6);
  doc.line(14, nextY + 2.2, 52, nextY + 2.2);
  return nextY + 7;
}

function drawWorkflowDiagram(
  doc: jsPDF,
  fontFamily: string,
  startY: number
): number {
  let y = drawSectionHeading(doc, fontFamily, "Project Scoping Workflow", startY);
  y = ensureSpace(doc, y, 28);

  const steps = [
    { num: "1", title: "Client Request", sub: "Raw brief & quotes" },
    { num: "2", title: "Gap & Risk Audit", sub: "Clarity & evidence" },
    { num: "3", title: "Client Q&A", sub: "Resolve unknowns" },
    { num: "4", title: "Scope Sign-Off", sub: "Deliverables locked" },
  ];

  const boxWidth = 40;
  const gap = 7;
  const startX = 14;

  steps.forEach((step, idx) => {
    const x = startX + idx * (boxWidth + gap);
    doc.setFillColor(244, 247, 251);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(x, y, boxWidth, 19, 2.5, 2.5, "FD");

    doc.setFillColor(13, 148, 136);
    doc.circle(x + 5.5, y + 6, 3, "F");
    doc.setFont(fontFamily, "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(255, 255, 255);
    doc.text(step.num, x + 4.3, y + 7.2);

    doc.setFont(fontFamily, "bold");
    doc.setFontSize(8.2);
    doc.setTextColor(11, 31, 58);
    doc.text(step.title, x + 10.5, y + 7.2);

    doc.setFont(fontFamily, "normal");
    doc.setFontSize(7);
    doc.setTextColor(71, 85, 105);
    doc.text(step.sub, x + 3.5, y + 14.5);

    if (idx < steps.length - 1) {
      const arrowX = x + boxWidth + 1.5;
      const arrowY = y + 9.5;
      doc.setDrawColor(13, 148, 136);
      doc.setLineWidth(0.5);
      doc.line(arrowX, arrowY, arrowX + 4, arrowY);
      doc.line(arrowX + 2.8, arrowY - 1.2, arrowX + 4, arrowY);
      doc.line(arrowX + 2.8, arrowY + 1.2, arrowX + 4, arrowY);
    }
  });

  return y + 26;
}

const TABLE_MARGIN = { top: 22, right: 14, bottom: 22, left: 14 };

function getLastAutoTableY(doc: jsPDF, fallbackY: number): number {
  const withTable = doc as jsPDF & { lastAutoTable?: { finalY?: number } };
  return (withTable.lastAutoTable?.finalY ?? fallbackY) + 9;
}

export async function generateBriefPdfDoc(brief: ProjectBrief): Promise<jsPDF> {
  const fonts = await loadDejaVuFonts();
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const fontFamily = registerFonts(doc, fonts);
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  // ========================
  // PAGE 1: COVER PAGE
  // ========================
  doc.setFillColor(11, 31, 58); // Navy band
  doc.rect(0, 0, pageWidth, 68, "F");

  doc.setFillColor(13, 148, 136); // Teal accent bar
  doc.rect(0, 68, pageWidth, 2.5, "F");

  doc.setFont(fontFamily, "bold");
  doc.setFontSize(10);
  doc.setTextColor(94, 234, 212);
  doc.text("BRIEFREADY  |  PROJECT SCOPING & ANALYSIS REPORT", 14, 20);

  doc.setFont(fontFamily, "bold");
  doc.setFontSize(20);
  doc.setTextColor(255, 255, 255);
  const titleLines = doc.splitTextToSize(safeText(brief.briefTitle), pageWidth - 28);
  doc.text(titleLines, 14, 34);

  const metaLineY = 34 + titleLines.length * 8 + 4;
  doc.setFont(fontFamily, "normal");
  doc.setFontSize(9);
  doc.setTextColor(203, 213, 225);
  const modeLabel =
    brief.sourceMode === "ai"
      ? `${brief.analysisProvider.providerName} (AI Analysis)`
      : "Rule-Based Preview (Non-AI)";
  doc.text(
    `Category: ${brief.projectCategory}   |   ${modeLabel}   |   Generated: ${new Date(brief.generatedAt).toLocaleDateString()}`,
    14,
    Math.min(metaLineY, 62)
  );

  // Executive Summary Box
  let y = 82;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  const summaryLines = doc.splitTextToSize(
    safeText(brief.executiveSummary),
    pageWidth - 36
  );
  const summaryBoxHeight = Math.max(26, summaryLines.length * 5 + 16);
  doc.roundedRect(14, y, pageWidth - 28, summaryBoxHeight, 3, 3, "FD");

  doc.setFont(fontFamily, "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(13, 148, 136);
  doc.text("EXECUTIVE SUMMARY", 19, y + 8);

  doc.setFont(fontFamily, "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(30, 41, 59);
  doc.text(summaryLines, 19, y + 15);
  y += summaryBoxHeight + 10;

  // 4 KPI Cards on Cover Page
  const kpis = [
    {
      label: "Indicative Score",
      value: `${brief.completeness.score}%`,
      sub: brief.completeness.statusLabel,
      color: [13, 148, 136] as [number, number, number],
    },
    {
      label: "Confirmed Reqs",
      value: String(brief.confirmedRequirements.length),
      sub: `${brief.confirmedRequirements.filter((r) => r.evidenceStatus === "verified").length} verified quotes`,
      color: [5, 150, 105] as [number, number, number],
    },
    {
      label: "Open Gaps",
      value: String(brief.unclearInformation.length + brief.missingDecisions.length),
      sub: `${brief.missingDecisions.length} missing decisions`,
      color: [217, 119, 6] as [number, number, number],
    },
    {
      label: "Scope Risks",
      value: String(brief.scopeRisks.length),
      sub: `${brief.scopeRisks.filter((r) => r.severity === "High").length} high severity`,
      color: [220, 38, 38] as [number, number, number],
    },
  ];

  const cardWidth = (pageWidth - 28 - 9) / 4;
  kpis.forEach((kpi, idx) => {
    const x = 14 + idx * (cardWidth + 3);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, y, cardWidth, 26, 2.5, 2.5, "FD");
    doc.setFillColor(...kpi.color);
    doc.rect(x, y, cardWidth, 2, "F");

    doc.setFont(fontFamily, "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(kpi.label, x + 3.5, y + 8);

    doc.setFont(fontFamily, "bold");
    doc.setFontSize(14);
    doc.setTextColor(11, 31, 58);
    doc.text(kpi.value, x + 3.5, y + 16.5);

    doc.setFont(fontFamily, "normal");
    doc.setFontSize(7);
    doc.setTextColor(71, 85, 105);
    doc.text(kpi.sub, x + 3.5, y + 22.5);
  });
  y += 36;

  // Project Information & Objectives Table on Cover Page
  const readinessConfirmed = brief.readinessChecklist.filter((r) => r.completed).length;
  autoTable(doc, {
    startY: y,
    margin: TABLE_MARGIN,
    theme: "grid",
    styles: {
      font: fontFamily,
      fontSize: 8.5,
      cellPadding: 3,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      overflow: "linebreak",
    },
    headStyles: {
      fillColor: [11, 31, 58],
      textColor: [255, 255, 255],
      fontStyle: "bold",
    },
    columnStyles: { 0: { cellWidth: 46, fontStyle: "bold" } },
    head: [["Project Metadata", "Details"]],
    body: [
      ["Project Objective", safeText(brief.projectObjective)],
      ["Target Audience", safeText(brief.targetAudience)],
      ["Project Category", safeText(brief.projectCategory)],
      ["Readiness Status", `${readinessConfirmed} of ${brief.readinessChecklist.length} core decisions confirmed`],
      ["Analysis Engine", modeLabel],
      [
        "Completeness Note",
        `${brief.completeness.score}% (${brief.completeness.statusLabel}) - Indicative heuristic metric only, not guaranteed accuracy.`,
      ],
    ],
  });

  // Cover footer note
  doc.setFont(fontFamily, "normal");
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    "Prepared with BriefReady. Missing details are explicitly marked 'Not specified' or 'Evidence unavailable'.",
    14,
    pageHeight - 14
  );

  // ========================
  // PAGE 2+: DETAILED SECTIONS
  // ========================
  doc.addPage();
  y = 26;

  // Completeness Progress Visualization
  y = drawSectionHeading(
    doc,
    fontFamily,
    "1. Indicative Completeness & Scope Overview",
    y
  );
  doc.setFont(fontFamily, "normal");
  doc.setFontSize(9);
  doc.setTextColor(51, 65, 85);
  const compSummary = doc.splitTextToSize(
    `Score: ${brief.completeness.score}% (${brief.completeness.statusLabel}) — ${brief.completeness.summary}`,
    pageWidth - 28
  );
  doc.text(compSummary, 14, y);
  y += compSummary.length * 4.5 + 2;

  // Horizontal progress bar
  const barWidth = pageWidth - 28;
  doc.setFillColor(226, 232, 240);
  doc.roundedRect(14, y, barWidth, 4.5, 2, 2, "F");
  doc.setFillColor(13, 148, 136);
  doc.roundedRect(
    14,
    y,
    Math.max(4, (barWidth * brief.completeness.score) / 100),
    4.5,
    2,
    2,
    "F"
  );
  y += 10;

  if (brief.completeness.whyNotHigher.length > 0 || brief.completeness.toImprove.length > 0) {
    autoTable(doc, {
      startY: y,
      margin: TABLE_MARGIN,
      showHead: "everyPage",
      rowPageBreak: "avoid",
      styles: {
        font: fontFamily,
        fontSize: 8.5,
        cellPadding: 2.8,
        overflow: "linebreak",
        lineColor: [226, 232, 240],
      },
      headStyles: { fillColor: [15, 41, 66], textColor: 255, fontStyle: "bold" },
      head: [["Why Score Is Not Higher", "What to Clarify to Improve"]],
      body: Array.from({
        length: Math.max(
          brief.completeness.whyNotHigher.length,
          brief.completeness.toImprove.length
        ),
      }).map((_, idx) => [
        brief.completeness.whyNotHigher[idx] ?? "-",
        brief.completeness.toImprove[idx] ?? "-",
      ]),
    });
    y = getLastAutoTableY(doc, y);
  }

  // Workflow Diagram
  y = drawWorkflowDiagram(doc, fontFamily, y);

  // Confirmed Requirements Table
  y = drawSectionHeading(doc, fontFamily, "2. Confirmed Requirements & Evidence", y);
  autoTable(doc, {
    startY: y,
    margin: TABLE_MARGIN,
    showHead: "everyPage",
    rowPageBreak: "avoid",
    styles: {
      font: fontFamily,
      fontSize: 8.5,
      cellPadding: 2.8,
      overflow: "linebreak",
      lineColor: [226, 232, 240],
    },
    headStyles: { fillColor: [5, 150, 105], textColor: 255, fontStyle: "bold" },
    columnStyles: {
      0: { cellWidth: 10 },
      2: { cellWidth: 26 },
      3: { cellWidth: 68 },
    },
    head: [["#", "Requirement", "Evidence", "Original Quote"]],
    body:
      brief.confirmedRequirements.length > 0
        ? brief.confirmedRequirements.map((req, idx) => [
            String(idx + 1),
            safeText(req.text),
            req.evidenceStatus === "verified" ? "Verified" : "Unavailable",
            req.evidenceStatus === "verified" && req.sourceQuote
              ? `"${req.sourceQuote}"`
              : "Evidence unavailable",
          ])
        : [["-", "Not specified", "-", "Evidence unavailable"]],
  });
  y = getLastAutoTableY(doc, y);

  // Unclear & Missing Decisions Tables
  y = drawSectionHeading(doc, fontFamily, "3. Unclear Information", y);
  autoTable(doc, {
    startY: y,
    margin: TABLE_MARGIN,
    showHead: "everyPage",
    rowPageBreak: "avoid",
    styles: {
      font: fontFamily,
      fontSize: 8.5,
      cellPadding: 2.8,
      overflow: "linebreak",
      lineColor: [226, 232, 240],
    },
    headStyles: { fillColor: [217, 119, 6], textColor: 255, fontStyle: "bold" },
    columnStyles: { 0: { cellWidth: 12 } },
    head: [["#", "Unclear Requirement / Ambiguous Term"]],
    body:
      brief.unclearInformation.length > 0
        ? brief.unclearInformation.map((item, idx) => [
            String(idx + 1),
            safeText(item.text),
          ])
        : [["-", "None flagged"]],
  });
  y = getLastAutoTableY(doc, y);

  y = drawSectionHeading(doc, fontFamily, "4. Missing Decisions", y);
  autoTable(doc, {
    startY: y,
    margin: TABLE_MARGIN,
    showHead: "everyPage",
    rowPageBreak: "avoid",
    styles: {
      font: fontFamily,
      fontSize: 8.5,
      cellPadding: 2.8,
      overflow: "linebreak",
      lineColor: [226, 232, 240],
    },
    headStyles: { fillColor: [234, 88, 12], textColor: 255, fontStyle: "bold" },
    columnStyles: { 0: { cellWidth: 12 }, 2: { cellWidth: 32 } },
    head: [["#", "Open Decision", "Current Status"]],
    body:
      brief.missingDecisions.length > 0
        ? brief.missingDecisions.map((item, idx) => [
            String(idx + 1),
            safeText(item.text),
            "Not specified",
          ])
        : [["-", "No missing decisions flagged", "-"]],
  });
  y = getLastAutoTableY(doc, y);

  // Original Request Evidence Table
  y = drawSectionHeading(doc, fontFamily, "5. Original Request Evidence", y);
  autoTable(doc, {
    startY: y,
    margin: TABLE_MARGIN,
    showHead: "everyPage",
    rowPageBreak: "avoid",
    styles: {
      font: fontFamily,
      fontSize: 8.5,
      cellPadding: 2.8,
      overflow: "linebreak",
      lineColor: [226, 232, 240],
    },
    headStyles: { fillColor: [37, 99, 235], textColor: 255, fontStyle: "bold" },
    columnStyles: { 0: { cellWidth: 36 }, 2: { cellWidth: 26 } },
    head: [["Category", "Verbatim Quote", "Status"]],
    body:
      brief.originalRequestEvidence.length > 0
        ? brief.originalRequestEvidence.map((evi) => [
            safeText(evi.label),
            safeText(evi.quote, "Evidence unavailable"),
            evi.verified ? "Verified" : "Unverified",
          ])
        : [["-", "Evidence unavailable", "Unverified"]],
  });
  y = getLastAutoTableY(doc, y);

  // Deliverables Checklist
  y = drawSectionHeading(doc, fontFamily, "6. Deliverables Checklist", y);
  autoTable(doc, {
    startY: y,
    margin: TABLE_MARGIN,
    showHead: "everyPage",
    rowPageBreak: "avoid",
    styles: {
      font: fontFamily,
      fontSize: 8.5,
      cellPadding: 2.8,
      overflow: "linebreak",
      lineColor: [226, 232, 240],
    },
    headStyles: { fillColor: [13, 148, 136], textColor: 255, fontStyle: "bold" },
    columnStyles: { 0: { cellWidth: 24 } },
    head: [["Status", "Deliverable"]],
    body:
      brief.deliverablesChecklist.length > 0
        ? brief.deliverablesChecklist.map((d) => [
            d.completed ? "[x] Done" : "[ ] Open",
            safeText(d.text),
          ])
        : [["-", "Not specified"]],
  });
  y = getLastAutoTableY(doc, y);

  // Risk Assessment Matrix
  y = drawSectionHeading(doc, fontFamily, "7. Risk Assessment Matrix", y);
  autoTable(doc, {
    startY: y,
    margin: TABLE_MARGIN,
    showHead: "everyPage",
    rowPageBreak: "avoid",
    styles: {
      font: fontFamily,
      fontSize: 8.5,
      cellPadding: 2.8,
      overflow: "linebreak",
      lineColor: [226, 232, 240],
    },
    headStyles: { fillColor: [190, 18, 60], textColor: 255, fontStyle: "bold" },
    columnStyles: {
      0: { cellWidth: 22, fontStyle: "bold" },
      1: { cellWidth: 47 },
      3: { cellWidth: 46 },
    },
    head: [["Severity", "Potential Scope Risk", "Why It Matters", "Related Evidence"]],
    body:
      brief.scopeRisks.length > 0
        ? brief.scopeRisks.map((r) => [
            r.severity,
            safeText(r.title),
            safeText(r.whyItMatters),
            r.sourceEvidence ? `"${r.sourceEvidence}"` : "Inferred from gap",
          ])
        : [["Low", "No specific risks logged", "-", "-"]],
    didParseCell(data) {
      if (data.section === "body" && data.column.index === 0) {
        const val = String(data.cell.raw);
        if (val === "High") data.cell.styles.textColor = [185, 28, 28];
        else if (val === "Medium") data.cell.styles.textColor = [180, 83, 9];
        else data.cell.styles.textColor = [21, 128, 61];
      }
    },
  });
  y = getLastAutoTableY(doc, y);

  // Priority Actions
  y = drawSectionHeading(doc, fontFamily, "8. Priority Actions", y);
  autoTable(doc, {
    startY: y,
    margin: TABLE_MARGIN,
    showHead: "everyPage",
    rowPageBreak: "avoid",
    styles: {
      font: fontFamily,
      fontSize: 8.5,
      cellPadding: 2.8,
      overflow: "linebreak",
      lineColor: [226, 232, 240],
    },
    headStyles: { fillColor: [11, 31, 58], textColor: 255, fontStyle: "bold" },
    columnStyles: { 0: { cellWidth: 20 } },
    head: [["Priority", "Action Item", "Why It Matters", "Suggested Next Step"]],
    body:
      brief.priorityActions.length > 0
        ? brief.priorityActions.map((a) => [
            a.priority,
            safeText(a.title),
            safeText(a.whyItMatters),
            safeText(a.suggestedAction),
          ])
        : [["-", "No priority actions", "-", "-"]],
  });
  y = getLastAutoTableY(doc, y);

  // Client Clarification Questions
  y = drawSectionHeading(doc, fontFamily, "9. Client Clarification Questions", y);
  autoTable(doc, {
    startY: y,
    margin: TABLE_MARGIN,
    showHead: "everyPage",
    rowPageBreak: "avoid",
    styles: {
      font: fontFamily,
      fontSize: 8.5,
      cellPadding: 2.8,
      overflow: "linebreak",
      lineColor: [226, 232, 240],
    },
    headStyles: { fillColor: [2, 132, 199], textColor: 255, fontStyle: "bold" },
    columnStyles: { 0: { cellWidth: 20 }, 3: { cellWidth: 32 } },
    head: [["Priority", "Question", "Reason to Clarify", "Status & Notes"]],
    body:
      brief.questionsForClient.length > 0
        ? brief.questionsForClient.map((q) => [
            q.priority,
            safeText(q.question),
            safeText(q.reason),
            q.answerNotes?.trim()
              ? `${q.status} — ${safeText(q.answerNotes)}`
              : q.status,
          ])
        : [["-", "No questions listed", "-", "-"]],
  });
  y = getLastAutoTableY(doc, y);

  // Assumptions, Dependencies & Constraints
  y = drawSectionHeading(
    doc,
    fontFamily,
    "10. Assumptions, Dependencies & Constraints",
    y
  );
  const adcRows: string[][] = [
    ...brief.assumptionsToConfirm.map((a) => [
      "Assumption",
      safeText(a.feature),
      `${a.statusLabel} - ${safeText(a.rationale)}`,
    ]),
    ...brief.dependencies.map((d) => ["Dependency", safeText(d.text), "Required before or during execution"]),
    ...brief.projectConstraints.map((c) => ["Constraint", safeText(c.text), "Scope / delivery boundary"]),
  ];
  autoTable(doc, {
    startY: y,
    margin: TABLE_MARGIN,
    showHead: "everyPage",
    rowPageBreak: "avoid",
    styles: {
      font: fontFamily,
      fontSize: 8.5,
      cellPadding: 2.8,
      overflow: "linebreak",
      lineColor: [226, 232, 240],
    },
    headStyles: { fillColor: [109, 40, 217], textColor: 255, fontStyle: "bold" },
    columnStyles: { 0: { cellWidth: 28, fontStyle: "bold" } },
    head: [["Type", "Item", "Details"]],
    body: adcRows.length > 0 ? adcRows : [["-", "Not specified", "-"]],
  });
  y = getLastAutoTableY(doc, y);

  // Recommended Next Steps
  y = drawSectionHeading(doc, fontFamily, "11. Recommended Next Steps", y);
  autoTable(doc, {
    startY: y,
    margin: TABLE_MARGIN,
    showHead: "everyPage",
    rowPageBreak: "avoid",
    styles: {
      font: fontFamily,
      fontSize: 8.5,
      cellPadding: 2.8,
      overflow: "linebreak",
      lineColor: [226, 232, 240],
    },
    headStyles: { fillColor: [15, 41, 66], textColor: 255, fontStyle: "bold" },
    columnStyles: { 0: { cellWidth: 12 } },
    head: [["#", "Recommended Next Step"]],
    body:
      brief.recommendedNextSteps.length > 0
        ? brief.recommendedNextSteps.map((s, idx) => [
            String(idx + 1),
            safeText(s.text),
          ])
        : [["1", "Confirm missing decisions and client questions before quoting."]],
  });
  y = getLastAutoTableY(doc, y);

  // Project Readiness Checklist
  y = drawSectionHeading(doc, fontFamily, "12. Project Readiness Checklist", y);
  autoTable(doc, {
    startY: y,
    margin: TABLE_MARGIN,
    showHead: "everyPage",
    rowPageBreak: "avoid",
    styles: {
      font: fontFamily,
      fontSize: 8.5,
      cellPadding: 2.8,
      overflow: "linebreak",
      lineColor: [226, 232, 240],
    },
    headStyles: { fillColor: [13, 148, 136], textColor: 255, fontStyle: "bold" },
    columnStyles: {
      0: { cellWidth: 36, fontStyle: "bold" },
      1: { cellWidth: 26 },
      2: { cellWidth: 28 },
    },
    head: [["Readiness Area", "Status", "Source", "Evidence / Confirmation Note"]],
    body:
      brief.readinessChecklist.length > 0
        ? brief.readinessChecklist.map((r) => [
            safeText(r.label),
            r.completed ? "Confirmed" : "Open",
            r.confirmedBy === "user"
              ? "User confirmed"
              : r.confirmedBy === "request"
                ? "From request"
                : "Pending",
            safeText(r.evidenceNote),
          ])
        : [["-", "Not specified", "-", "-"]],
  });
  y = getLastAutoTableY(doc, y);

  // Client Communication Draft
  y = drawSectionHeading(doc, fontFamily, "13. Client Communication Draft", y);
  autoTable(doc, {
    startY: y,
    margin: TABLE_MARGIN,
    showHead: "everyPage",
    rowPageBreak: "avoid",
    styles: {
      font: fontFamily,
      fontSize: 8.5,
      cellPadding: 3.5,
      overflow: "linebreak",
      lineColor: [226, 232, 240],
      fillColor: [248, 250, 252],
    },
    headStyles: { fillColor: [2, 132, 199], textColor: 255, fontStyle: "bold" },
    head: [["Prepared Follow-Up Message"]],
    body: [[safeText(brief.clientMessageDraft, "No message draft prepared.")]],
  });

  // Add running Header & Page X of Y Footer on pages 2..N
  const totalPages = doc.getNumberOfPages();
  for (let pageNum = 2; pageNum <= totalPages; pageNum++) {
    doc.setPage(pageNum);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(14, 15, pageWidth - 14, 15);
    doc.setFont(fontFamily, "bold");
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `BriefReady Report  |  ${safeText(brief.briefTitle).slice(0, 60)}`,
      14,
      12
    );

    doc.line(14, pageHeight - 15, pageWidth - 14, pageHeight - 15);
    doc.setFont(fontFamily, "normal");
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      "BriefReady Project Scoping Report (Verify open items before final commitment)",
      14,
      pageHeight - 10
    );
    doc.text(
      `Page ${pageNum} of ${totalPages}`,
      pageWidth - 34,
      pageHeight - 10
    );
  }

  return doc;
}

export async function generateBriefPdfBytes(brief: ProjectBrief): Promise<Uint8Array> {
  const doc = await generateBriefPdfDoc(brief);
  return new Uint8Array(doc.output("arraybuffer"));
}

export async function generateBriefPdfBlob(brief: ProjectBrief): Promise<Blob> {
  const doc = await generateBriefPdfDoc(brief);
  return doc.output("blob");
}

export async function downloadBriefAsPdf(brief: ProjectBrief): Promise<void> {
  const doc = await generateBriefPdfDoc(brief);
  const slug =
    brief.briefTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "briefready-project-brief";
  doc.save(`${slug}.pdf`);
}

export async function generateScopeDiffPdfDoc(
  projectName: string,
  rawDiff: ScopeDiffReport,
  fallbackBaselineText = ""
): Promise<jsPDF> {
  const diff = normalizeScopeDiffReport(rawDiff, fallbackBaselineText);
  const fonts = await loadDejaVuFonts();
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const fontFamily = registerFonts(doc, fonts);
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  // Header Banner
  doc.setFillColor(11, 31, 58);
  doc.rect(0, 0, pageWidth, 46, "F");
  doc.setFillColor(13, 148, 136);
  doc.rect(0, 46, pageWidth, 2, "F");

  doc.setFont(fontFamily, "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(94, 234, 212);
  doc.text("BRIEFREADY  |  INTELLIGENT SCOPE CHANGE COMPARISON", 14, 15);

  doc.setFont(fontFamily, "bold");
  doc.setFontSize(16);
  doc.setTextColor(255, 255, 255);
  doc.text(safeText(projectName).slice(0, 62), 14, 27);

  doc.setFont(fontFamily, "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  const engineLabel =
    diff.sourceMode === "ai"
      ? `AI Analysis (${diff.providerName ?? "AI"})`
      : "Rule-Based Preview (Non-AI)";
  const baselineLabel =
    diff.baselineSource === "approved-brief"
      ? "Approved Brief Scope"
      : "Original Client Request";
  doc.text(
    `Baseline: ${baselineLabel}   |   ${engineLabel}   |   Analyzed: ${new Date(diff.analyzedAt).toLocaleString()}`,
    14,
    38
  );

  let y = 56;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  const sumLines = doc.splitTextToSize(safeText(diff.changeSummary), pageWidth - 36);
  const sumHeight = Math.max(18, sumLines.length * 4.8 + 10);
  doc.roundedRect(14, y, pageWidth - 28, sumHeight, 2.5, 2.5, "FD");
  doc.setFont(fontFamily, "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(13, 148, 136);
  doc.text("CHANGE SUMMARY (DETECTED FACTS)", 18, y + 6.5);
  doc.setFont(fontFamily, "normal");
  doc.setFontSize(9);
  doc.setTextColor(30, 41, 59);
  doc.text(sumLines, 18, y + 12.5);
  y += sumHeight + 8;

  // 1. Quantity, Price, Budget & Deadline Parameter Shifts
  y = drawSectionHeading(
    doc,
    fontFamily,
    "1. Quantity, Price, Budget & Deadline Shifts (Factual Side-by-Side)",
    y
  );
  autoTable(doc, {
    startY: y,
    margin: TABLE_MARGIN,
    showHead: "everyPage",
    rowPageBreak: "avoid",
    styles: {
      font: fontFamily,
      fontSize: 8.2,
      cellPadding: 2.6,
      overflow: "linebreak",
      lineColor: [226, 232, 240],
    },
    headStyles: { fillColor: [11, 31, 58], textColor: 255, fontStyle: "bold" },
    columnStyles: {
      0: { cellWidth: 28, fontStyle: "bold" },
      1: { cellWidth: 32 },
      2: { cellWidth: 38 },
      3: { cellWidth: 38 },
    },
    head: [["Category", "Parameter", "Original Value", "Revised Value", "Delta / Notes"]],
    body:
      diff.parameterChanges.length > 0
        ? diff.parameterChanges.map((p) => [
            safeText(p.category),
            safeText(p.parameter),
            safeText(p.originalValue),
            safeText(p.revisedValue),
            safeText(p.directionNote),
          ])
        : [["-", "No quantity, budget, or deadline shifts detected", "-", "-", "-"]],
  });
  y = getLastAutoTableY(doc, y);

  // 2. Added & Removed Requirements (with Verified Source Quotes)
  y = drawSectionHeading(
    doc,
    fontFamily,
    "2. Added & Removed Requirements (Verified Source Quotes)",
    y
  );
  const addRemoveRows: string[][] = [
    ...diff.addedItems.map((a) => [
      "Added",
      safeText(a.description),
      a.sourceQuote
        ? `${a.verified ? "[Verified in Revised]" : "[Unverified]"} "${safeText(a.sourceQuote)}"`
        : "No verbatim quote",
    ]),
    ...diff.removedItems.map((r) => [
      "Removed",
      safeText(r.description),
      r.sourceQuote
        ? `${r.verified ? "[Verified in Baseline]" : "[Unverified]"} "${safeText(r.sourceQuote)}"`
        : "No verbatim quote",
    ]),
  ];
  autoTable(doc, {
    startY: y,
    margin: TABLE_MARGIN,
    showHead: "everyPage",
    rowPageBreak: "avoid",
    styles: {
      font: fontFamily,
      fontSize: 8.2,
      cellPadding: 2.6,
      overflow: "linebreak",
      lineColor: [226, 232, 240],
    },
    headStyles: { fillColor: [5, 150, 105], textColor: 255, fontStyle: "bold" },
    columnStyles: { 0: { cellWidth: 22, fontStyle: "bold" }, 1: { cellWidth: 74 } },
    head: [["Change", "Requirement", "Verified Source Quote"]],
    body: addRemoveRows.length > 0 ? addRemoveRows : [["-", "None detected", "-"]],
  });
  y = getLastAutoTableY(doc, y);

  // 3. Modified Requirements (Side-by-Side)
  y = drawSectionHeading(doc, fontFamily, "3. Modified Requirements (Side-by-Side)", y);
  autoTable(doc, {
    startY: y,
    margin: TABLE_MARGIN,
    showHead: "everyPage",
    rowPageBreak: "avoid",
    styles: {
      font: fontFamily,
      fontSize: 8.2,
      cellPadding: 2.6,
      overflow: "linebreak",
      lineColor: [226, 232, 240],
    },
    headStyles: { fillColor: [217, 119, 6], textColor: 255, fontStyle: "bold" },
    columnStyles: { 0: { cellWidth: 36, fontStyle: "bold" }, 1: { cellWidth: 72 } },
    head: [["Aspect", "Original Baseline", "Revised Request"]],
    body:
      diff.modifiedItems.length > 0
        ? diff.modifiedItems.map((m) => [
            safeText(m.aspect),
            safeText(m.originalValue),
            safeText(m.revisedValue),
          ])
        : [["-", "No clause-level modifications", "-"]],
  });
  y = getLastAutoTableY(doc, y);

  // 4. Indicative Impact Assessment & Potential Scope Creep
  y = drawSectionHeading(
    doc,
    fontFamily,
    "4. Indicative Impact & Scope Creep Assessment (Unapproved Estimate)",
    y
  );
  autoTable(doc, {
    startY: y,
    margin: TABLE_MARGIN,
    showHead: "everyPage",
    rowPageBreak: "avoid",
    styles: {
      font: fontFamily,
      fontSize: 8.2,
      cellPadding: 2.6,
      overflow: "linebreak",
      lineColor: [226, 232, 240],
    },
    headStyles: { fillColor: [109, 40, 217], textColor: 255, fontStyle: "bold" },
    columnStyles: { 0: { cellWidth: 38, fontStyle: "bold" } },
    head: [["Dimension", "Indicative Assessment (Confirm Before Quoting)"]],
    body: [
      ["Disclaimer", safeText(diff.impactAssessment.disclaimer)],
      ["Workload Impact", safeText(diff.impactAssessment.workloadImpact)],
      ["Cost Impact", safeText(diff.impactAssessment.costImpact)],
      ["Timeline Impact", safeText(diff.impactAssessment.timelineImpact)],
      ...(diff.potentialScopeExpansion.length > 0
        ? diff.potentialScopeExpansion.map((s, idx) => [`Scope Creep #${idx + 1}`, safeText(s)])
        : [["Scope Creep", "None flagged"]]),
      ...(diff.conflictingRequirements.length > 0
        ? diff.conflictingRequirements.map((c, idx) => [`Conflict #${idx + 1}`, safeText(c)])
        : []),
    ],
  });
  y = getLastAutoTableY(doc, y);

  // 5. Clarification Questions
  y = drawSectionHeading(doc, fontFamily, "5. Clarification Questions Before Approval", y);
  autoTable(doc, {
    startY: y,
    margin: TABLE_MARGIN,
    showHead: "everyPage",
    rowPageBreak: "avoid",
    styles: {
      font: fontFamily,
      fontSize: 8.2,
      cellPadding: 2.6,
      overflow: "linebreak",
      lineColor: [226, 232, 240],
    },
    headStyles: { fillColor: [2, 132, 199], textColor: 255, fontStyle: "bold" },
    columnStyles: { 0: { cellWidth: 12 } },
    head: [["#", "Clarification Question"]],
    body:
      diff.approvalQuestions.length > 0
        ? diff.approvalQuestions.map((q, idx) => [String(idx + 1), safeText(q)])
        : [["-", "No open clarification questions."]],
  });

  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont(fontFamily, "normal");
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      "BriefReady Scope Comparison — Factual diffs separated from indicative impact.",
      14,
      pageHeight - 10
    );
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - 32, pageHeight - 10);
  }

  return doc;
}

export async function generateScopeDiffPdfBytes(
  projectName: string,
  diff: ScopeDiffReport,
  fallbackBaselineText = ""
): Promise<Uint8Array> {
  const doc = await generateScopeDiffPdfDoc(projectName, diff, fallbackBaselineText);
  return new Uint8Array(doc.output("arraybuffer"));
}

export async function downloadScopeDiffAsPdf(
  projectName: string,
  diff: ScopeDiffReport,
  fallbackBaselineText = ""
): Promise<void> {
  const doc = await generateScopeDiffPdfDoc(projectName, diff, fallbackBaselineText);
  const slug =
    projectName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "briefready";
  doc.save(`${slug}-scope-comparison.pdf`);
}

export async function generateProposalPdfDoc(
  projectName: string,
  brief: ProjectBrief,
  rawProposal: ProposalDocument,
  estimation?: EstimationDraft | null
): Promise<jsPDF> {
  const proposal = normalizeProposalDocument(rawProposal, brief, estimation);
  const fonts = await loadDejaVuFonts();
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const fontFamily = registerFonts(doc, fonts);
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  // Header Banner
  doc.setFillColor(11, 31, 58);
  doc.rect(0, 0, pageWidth, 48, "F");
  doc.setFillColor(13, 148, 136);
  doc.rect(0, 48, pageWidth, 2.2, "F");

  doc.setFont(fontFamily, "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(94, 234, 212);
  doc.text("BRIEFREADY  |  FREELANCER PROJECT PROPOSAL & ESTIMATE", 14, 15);

  doc.setFont(fontFamily, "bold");
  doc.setFontSize(17);
  doc.setTextColor(255, 255, 255);
  doc.text(safeText(projectName).slice(0, 62), 14, 27);

  doc.setFont(fontFamily, "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  const sourceLabel =
    proposal.sourceMode === "ai"
      ? `AI Analysis (${proposal.providerName ?? "AI"}) — Indicative`
      : "Rule-Based Preview (Non-AI) — Indicative";
  doc.text(
    `Category: ${brief.projectCategory}   |   ${sourceLabel}   |   Date: ${new Date(
      proposal.generatedAt
    ).toLocaleDateString()}`,
    14,
    39
  );

  let y = 58;

  // 1. Project Overview & 3. Proposed Solution
  y = drawSectionHeading(doc, fontFamily, "1. Project Overview & Proposed Solution", y);
  autoTable(doc, {
    startY: y,
    margin: TABLE_MARGIN,
    showHead: "everyPage",
    rowPageBreak: "avoid",
    styles: {
      font: fontFamily,
      fontSize: 8.5,
      cellPadding: 2.8,
      overflow: "linebreak",
      lineColor: [226, 232, 240],
    },
    headStyles: { fillColor: [11, 31, 58], textColor: 255, fontStyle: "bold" },
    columnStyles: { 0: { cellWidth: 38, fontStyle: "bold" } },
    head: [["Section", "Proposal Details"]],
    body: [
      ["Project Overview", safeText(proposal.projectOverview)],
      ["Proposed Solution", safeText(proposal.proposedSolution)],
    ],
  });
  y = getLastAutoTableY(doc, y);

  // 2. Confirmed Client Requirements & Deliverables
  y = drawSectionHeading(
    doc,
    fontFamily,
    "2. Confirmed Client Requirements & Deliverables",
    y
  );
  const maxScopeLen = Math.max(
    proposal.scopeOfWork.length,
    proposal.deliverables.length,
    1
  );
  autoTable(doc, {
    startY: y,
    margin: TABLE_MARGIN,
    showHead: "everyPage",
    rowPageBreak: "avoid",
    styles: {
      font: fontFamily,
      fontSize: 8.5,
      cellPadding: 2.8,
      overflow: "linebreak",
      lineColor: [226, 232, 240],
    },
    headStyles: { fillColor: [5, 150, 105], textColor: 255, fontStyle: "bold" },
    columnStyles: { 0: { cellWidth: 10 }, 1: { cellWidth: 85 } },
    head: [["#", "Confirmed Requirements (Scope)", "Included Deliverables"]],
    body: Array.from({ length: maxScopeLen }).map((_, idx) => [
      String(idx + 1),
      safeText(proposal.scopeOfWork[idx] ?? "-", "-"),
      safeText(proposal.deliverables[idx] ?? "-", "-"),
    ]),
  });
  y = getLastAutoTableY(doc, y);

  // 3. Task Breakdown & Indicative Effort Estimation
  if (estimation?.tasks && estimation.tasks.length > 0) {
    y = drawSectionHeading(
      doc,
      fontFamily,
      "3. Task Breakdown & Indicative Effort (Hours)",
      y
    );
    autoTable(doc, {
      startY: y,
      margin: TABLE_MARGIN,
      showHead: "everyPage",
      rowPageBreak: "avoid",
      styles: {
        font: fontFamily,
        fontSize: 8,
        cellPadding: 2.5,
        overflow: "linebreak",
        lineColor: [226, 232, 240],
      },
      headStyles: { fillColor: [13, 148, 136], textColor: 255, fontStyle: "bold" },
      columnStyles: {
        0: { cellWidth: 46, fontStyle: "bold" },
        1: { cellWidth: 20 },
        2: { cellWidth: 24 },
        3: { cellWidth: 42 },
      },
      head: [["Task & Phase", "Priority", "Effort (Min–Max)", "Dependencies", "Uncertainty / Notes"]],
      body: [
        ...estimation.tasks.map((t) => [
          `${safeText(t.name)}\n(${safeText(t.phaseLabel)})`,
          `${t.priority}${t.isCriticalPath ? "\n[Critical]" : ""}`,
          `${t.minHours}–${t.maxHours} hrs`,
          safeText(t.dependencies.join(", "), "None"),
          safeText(t.uncertaintyNote, "-"),
        ]),
        [
          "TOTAL INDICATIVE EFFORT",
          estimation.complexity,
          safeText(estimation.effortRange),
          "Duration:",
          safeText(estimation.durationRange),
        ],
      ],
    });
    y = getLastAutoTableY(doc, y);
  }

  // 4. Task-Wise Indicative Timeline
  y = drawSectionHeading(doc, fontFamily, "4. Timeline Schedule (Indicative Only)", y);
  autoTable(doc, {
    startY: y,
    margin: TABLE_MARGIN,
    showHead: "everyPage",
    rowPageBreak: "avoid",
    styles: {
      font: fontFamily,
      fontSize: 8.2,
      cellPadding: 2.6,
      overflow: "linebreak",
      lineColor: [226, 232, 240],
    },
    headStyles: { fillColor: [2, 132, 199], textColor: 255, fontStyle: "bold" },
    columnStyles: { 0: { cellWidth: 38, fontStyle: "bold" }, 1: { cellWidth: 38 } },
    head: [["Phase", "Indicative Duration", "Dependencies & Included Tasks"]],
    body:
      proposal.timelineSchedule && proposal.timelineSchedule.length > 0
        ? [
            ...proposal.timelineSchedule.map((p) => [
              `${safeText(p.phase)}${p.hasCriticalTask ? " [Critical Path]" : ""}`,
              safeText(p.durationRange),
              `Depends on: ${safeText(p.dependsOn)} | Tasks: ${safeText(p.tasks.join(", "))}`,
            ]),
            ["Timeline Note", "No fixed calendar guarantee", safeText(proposal.timelineNote)],
          ]
        : [["Timeline Summary", "Indicative only", safeText(proposal.timelineNote)]],
  });
  y = getLastAutoTableY(doc, y);

  // 5. Commercial Estimate, Base Cost, Contingency & Payment Milestones
  y = drawSectionHeading(
    doc,
    fontFamily,
    "5. Cost Estimate & Payment Milestones",
    y
  );
  const costRows: string[][] = [
    ["Cost Summary", safeText(proposal.budgetNote)],
    ...(estimation
      ? [
          ["Base Estimated Cost", safeText(estimation.baseCostSummary, "Rate not specified")],
          [
            "Optional Contingency (Separate)",
            safeText(estimation.contingencyCostSummary, "Calculated separately when rate is entered"),
          ],
        ]
      : []),
    ...(proposal.paymentMilestones ?? []).map((m) => [
      safeText(m.title),
      `${safeText(m.amountLabel)} — ${safeText(m.dueTrigger)}`,
    ]),
  ];
  autoTable(doc, {
    startY: y,
    margin: TABLE_MARGIN,
    showHead: "everyPage",
    rowPageBreak: "avoid",
    styles: {
      font: fontFamily,
      fontSize: 8.2,
      cellPadding: 2.6,
      overflow: "linebreak",
      lineColor: [226, 232, 240],
    },
    headStyles: { fillColor: [11, 31, 58], textColor: 255, fontStyle: "bold" },
    columnStyles: { 0: { cellWidth: 48, fontStyle: "bold" } },
    head: [["Commercial Item", "Details"]],
    body: costRows,
  });
  y = getLastAutoTableY(doc, y);

  // 6. Assumptions, Exclusions, Revision Policy & Client Responsibilities
  y = drawSectionHeading(
    doc,
    fontFamily,
    "6. Assumptions, Exclusions, Revision Policy & Terms",
    y
  );
  const termsRows: string[][] = [
    ...(proposal.assumptions ?? []).map((a) => ["Assumption", safeText(a)]),
    ...proposal.exclusions.map((e) => ["Excluded / Unconfirmed", safeText(e)]),
    ["Revision Policy", safeText(proposal.revisionPolicy)],
    ...proposal.clientResponsibilities.map((c) => ["Client Responsibility", safeText(c)]),
    ...(proposal.nextSteps ?? []).map((n, i) => [`Next Step ${i + 1}`, safeText(n)]),
    ["Approval & Sign-Off", safeText(proposal.approvalSection)],
  ];
  autoTable(doc, {
    startY: y,
    margin: TABLE_MARGIN,
    showHead: "everyPage",
    rowPageBreak: "avoid",
    styles: {
      font: fontFamily,
      fontSize: 8.2,
      cellPadding: 2.6,
      overflow: "linebreak",
      lineColor: [226, 232, 240],
    },
    headStyles: { fillColor: [109, 40, 217], textColor: 255, fontStyle: "bold" },
    columnStyles: { 0: { cellWidth: 42, fontStyle: "bold" } },
    head: [["Clause / Term", "Specification"]],
    body: termsRows,
  });

  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont(fontFamily, "normal");
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      "BriefReady Proposal — Indicative estimates subject to confirmed scope & open questions.",
      14,
      pageHeight - 10
    );
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - 32, pageHeight - 10);
  }

  return doc;
}

export async function generateProposalPdfBytes(
  projectName: string,
  brief: ProjectBrief,
  proposal: ProposalDocument,
  estimation?: EstimationDraft | null
): Promise<Uint8Array> {
  const doc = await generateProposalPdfDoc(projectName, brief, proposal, estimation);
  return new Uint8Array(doc.output("arraybuffer"));
}

export async function downloadProposalAsPdf(
  projectName: string,
  brief: ProjectBrief,
  proposal: ProposalDocument,
  estimation?: EstimationDraft | null
): Promise<void> {
  const doc = await generateProposalPdfDoc(projectName, brief, proposal, estimation);
  const slug =
    projectName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "briefready";
  doc.save(`${slug}-proposal.pdf`);
}
