import ExcelJS from "exceljs";
import PizZip from "pizzip";
import { DOMParser, XMLSerializer, type Document as XmlDocument, type Element as XmlElement } from "@xmldom/xmldom";

export interface ExcelFillInstruction {
  sheetName: string;
  cellAddress: string;
  value: string | number;
  reason?: string;
}

export interface WordFillInstruction {
  slotId: string;
  newText: string;
  reason?: string;
}

function excelCellValueToString(val: ExcelJS.CellValue): string {
  if (val === null || val === undefined) return "";
  if (typeof val === "string") return val;
  if (typeof val === "number" || typeof val === "boolean") return String(val);
  if (val instanceof Date) return val.toISOString().split("T")[0];
  if (typeof val === "object") {
    if ("formula" in val || "sharedFormula" in val) {
      const res = (val as ExcelJS.CellFormulaValue).result;
      const fStr = (val as ExcelJS.CellFormulaValue).formula || "formula";
      return res !== undefined && res !== null ? `${res} [FORMULA:=${fStr}]` : `[FORMULA:=${fStr}]`;
    }
    if ("richText" in val && Array.isArray((val as ExcelJS.CellRichTextValue).richText)) {
      return (val as ExcelJS.CellRichTextValue).richText.map(rt => rt.text || "").join("");
    }
    if ("text" in val && typeof (val as any).text === "string") {
      return (val as any).text;
    }
    if ("error" in val) return "";
  }
  return String(val);
}

/**
 * Parses an Excel (.xlsx) base64 buffer with ExcelJS and emits an AI-friendly
 * cell-coordinate map preserving sheet names, merged cell anchors, and formulas.
 */
export async function inspectExcelTemplate(base64Data: string): Promise<{
  summaryText: string;
  sheetNames: string[];
}> {
  const buf = Buffer.from(base64Data, "base64");
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buf as any);

  const lines: string[] = [];
  const sheetNames: string[] = [];

  for (const ws of workbook.worksheets) {
    sheetNames.push(ws.name);
    lines.push(`=== SHEET: "${ws.name}" (rows: ${ws.rowCount}, cols: ${ws.columnCount}) ===`);

    const merges = (ws.model as any)?.merges as string[] | undefined;
    if (merges && merges.length > 0) {
      lines.push(`Merged ranges (top-left cell holds value): ${merges.slice(0, 60).join(", ")}`);
    }

    const maxRows = Math.min(Math.max(ws.rowCount, 40), 180);
    const maxCols = Math.min(Math.max(ws.columnCount, 12), 28);

    let consecutiveBlankRows = 0;
    for (let r = 1; r <= maxRows; r++) {
      const row = ws.getRow(r);
      const cellParts: string[] = [];
      let rowHasAnyText = false;

      for (let c = 1; c <= maxCols; c++) {
        const cell = row.getCell(c);
        // Skip merged slave cells
        if (cell.isMerged && cell.master && cell.master.address !== cell.address) {
          continue;
        }
        const rawText = excelCellValueToString(cell.value).replace(/\s+/g, " ").trim();
        const isFormula = Boolean(
          cell.formula ||
            (typeof cell.value === "object" &&
              cell.value !== null &&
              ("formula" in cell.value || "sharedFormula" in cell.value))
        );

        if (rawText) {
          rowHasAnyText = true;
          cellParts.push(`${cell.address}: "${rawText.slice(0, 140)}"${isFormula ? " (LOCKED_FORMULA)" : ""}`);
        } else {
          // Include empty cell coordinate if within active columns or near labels
          cellParts.push(`${cell.address}: [EMPTY]`);
        }
      }

      if (rowHasAnyText) {
        consecutiveBlankRows = 0;
        // Trim trailing consecutive [EMPTY] slots so token budget stays tight
        while (
          cellParts.length > 2 &&
          cellParts[cellParts.length - 1].endsWith(": [EMPTY]") &&
          cellParts[cellParts.length - 2].endsWith(": [EMPTY]")
        ) {
          cellParts.pop();
        }
        lines.push(`Row ${r}: ${cellParts.join(" | ")}`);
      } else {
        consecutiveBlankRows++;
        // Show up to 5 empty rows after headers/content so AI sees row slots for tables
        if (consecutiveBlankRows <= 5) {
          lines.push(`Row ${r}: (blank row — fillable cols A..${ws.getColumn(Math.min(maxCols, 12)).letter})`);
        }
      }
    }
    lines.push("");
  }

  return {
    summaryText: lines.join("\n").slice(0, 65000),
    sheetNames
  };
}

function coerceExcelValue(raw: string | number): string | number {
  if (typeof raw === "number") return raw;
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) return "";
  // Keep phone numbers, CNICs, GR numbers, SEMIS codes with leading zeros or hyphens as strings
  if (/^0\d+/.test(trimmed) || trimmed.includes("-") || trimmed.includes("/")) {
    return trimmed;
  }
  if (/^-?\d+(\.\d+)?$/.test(trimmed) && trimmed.length <= 10) {
    const num = Number(trimmed);
    if (Number.isFinite(num)) return num;
  }
  return trimmed;
}

/**
 * Updates targeted cells in an existing Excel (.xlsx) buffer in-place using ExcelJS,
 * preserving 100% of original fonts, borders, column widths, merged cells, and formulas.
 */
export async function fillExcelTemplateInPlace(
  base64Data: string,
  fills: ExcelFillInstruction[]
): Promise<{
  filledBase64: string;
  appliedCount: number;
  skippedCount: number;
  appliedSummary: Array<{ sheetName: string; cellAddress: string; value: string | number; reason?: string }>;
}> {
  const buf = Buffer.from(base64Data, "base64");
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buf as any);

  let appliedCount = 0;
  let skippedCount = 0;
  const appliedSummary: Array<{ sheetName: string; cellAddress: string; value: string | number; reason?: string }> = [];

  for (const item of fills) {
    if (!item || !item.cellAddress) continue;
    const sheet =
      workbook.getWorksheet(item.sheetName) ||
      workbook.worksheets.find(s => s.name.trim().toLowerCase() === String(item.sheetName || "").trim().toLowerCase()) ||
      workbook.worksheets[0];

    if (!sheet) {
      skippedCount++;
      continue;
    }

    try {
      let cell = sheet.getCell(item.cellAddress.trim().toUpperCase());
      if (cell.isMerged && cell.master) {
        cell = cell.master;
      }
      // Never destroy existing Excel formulas
      const isFormula = Boolean(
        cell.formula ||
          (typeof cell.value === "object" &&
            cell.value !== null &&
            ("formula" in cell.value || "sharedFormula" in cell.value))
      );
      if (isFormula) {
        skippedCount++;
        continue;
      }

      const coerced = coerceExcelValue(item.value);
      cell.value = coerced;
      appliedCount++;
      appliedSummary.push({
        sheetName: sheet.name,
        cellAddress: cell.address,
        value: coerced,
        reason: item.reason
      });
    } catch {
      skippedCount++;
    }
  }

  const outBuffer = await workbook.xlsx.writeBuffer();
  const filledBase64 = Buffer.from(outBuffer as ArrayBuffer).toString("base64");
  return { filledBase64, appliedCount, skippedCount, appliedSummary };
}

// ============================================================================
// WORD (.DOCX) NON-DESTRUCTIVE XML SLOT INSPECTOR & WRITER (PizZip + xmldom)
// ============================================================================

const W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

function getDirectChildrenByTag(parent: XmlElement, localName: string): XmlElement[] {
  const out: XmlElement[] = [];
  const children = parent.childNodes;
  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    if (child.nodeType === 1) {
      const el = child as XmlElement;
      const ln = el.localName || el.nodeName.split(":").pop();
      if (ln === localName) out.push(el);
    }
  }
  return out;
}

function getParagraphVisibleText(pEl: XmlElement): string {
  const tNodes = pEl.getElementsByTagNameNS(W_NS, "t");
  const fallbackT = tNodes.length > 0 ? tNodes : pEl.getElementsByTagName("w:t");
  const parts: string[] = [];
  for (let i = 0; i < fallbackT.length; i++) {
    parts.push(fallbackT[i].textContent || "");
  }
  return parts.join("");
}

function getCellVisibleText(tcEl: XmlElement): string {
  const ps = getDirectChildrenByTag(tcEl, "p");
  return ps.map(p => getParagraphVisibleText(p)).join(" / ").trim();
}

/**
 * Replaces the visible text inside a single <w:p> element while preserving its
 * existing <w:pPr>, first run's <w:rPr> (font/size/bold/color), and any drawings.
 */
function setParagraphTextPreservingStyle(doc: XmlDocument, pEl: XmlElement, newText: string): void {
  const runs = getDirectChildrenByTag(pEl, "r");

  // Find the first text-capable run (or any run with no drawing if available)
  let targetRun: XmlElement | null = null;
  let templateRPr: XmlElement | null = null;

  for (const r of runs) {
    const hasDrawing = r.getElementsByTagName("w:drawing").length > 0 || r.getElementsByTagName("w:pict").length > 0;
    const rPrList = getDirectChildrenByTag(r, "rPr");
    if (!templateRPr && rPrList.length > 0) {
      templateRPr = rPrList[0].cloneNode(true) as XmlElement;
    }
    if (!targetRun && !hasDrawing) {
      targetRun = r;
    }
  }

  // Clear text in ALL existing runs (without deleting drawings/breaks outside text)
  for (const r of runs) {
    const ts = getDirectChildrenByTag(r, "t");
    for (const t of ts) {
      if (r !== targetRun) {
        t.textContent = "";
      }
    }
  }

  if (!targetRun) {
    targetRun = doc.createElementNS(W_NS, "w:r");
    if (templateRPr) {
      targetRun.appendChild(templateRPr);
    } else {
      const pPrs = getDirectChildrenByTag(pEl, "pPr");
      const pPrRPr = pPrs[0] ? getDirectChildrenByTag(pPrs[0], "rPr")[0] : undefined;
      if (pPrRPr) {
        targetRun.appendChild(pPrRPr.cloneNode(true));
      }
    }
    pEl.appendChild(targetRun);
  }

  // Clear any previous <w:t> and <w:br> inside targetRun so multiline text writes cleanly
  const oldTs = getDirectChildrenByTag(targetRun, "t");
  for (const ot of oldTs) {
    targetRun.removeChild(ot);
  }
  const oldBrs = getDirectChildrenByTag(targetRun, "br");
  for (const ob of oldBrs) {
    targetRun.removeChild(ob);
  }

  const lines = String(newText ?? "").split("\n");
  lines.forEach((line, idx) => {
    if (idx > 0) {
      const br = doc.createElementNS(W_NS, "w:br");
      targetRun!.appendChild(br);
    }
    const tEl = doc.createElementNS(W_NS, "w:t");
    tEl.setAttribute("xml:space", "preserve");
    tEl.appendChild(doc.createTextNode(line));
    targetRun!.appendChild(tEl);
  });
}

/**
 * Inspects a Word (.docx) base64 buffer with PizZip + xmldom, extracting every
 * top-level paragraph and table cell with deterministic Slot IDs.
 */
export function inspectWordTemplate(base64Data: string): {
  summaryText: string;
  slotIds: string[];
} {
  const buf = Buffer.from(base64Data, "base64");
  const zip = new PizZip(buf);

  const xmlPaths = Object.keys(zip.files)
    .filter(name => /^word\/(document|header\d+|footer\d+)\.xml$/i.test(name))
    .sort((a, b) => (a === "word/document.xml" ? -1 : b === "word/document.xml" ? 1 : a.localeCompare(b)));

  const lines: string[] = [];
  const slotIds: string[] = [];

  for (const xmlPath of xmlPaths) {
    const fileObj = zip.file(xmlPath);
    if (!fileObj) continue;
    const xmlStr = fileObj.asText();
    const doc = new DOMParser().parseFromString(xmlStr, "text/xml");
    const root = doc.documentElement;
    if (!root) continue;

    // For document.xml, iterate inside <w:body>; for header/footer, root itself holds paragraphs/tables
    const bodyEl = getDirectChildrenByTag(root, "body")[0] || root;
    lines.push(`=== WORD XML PART: ${xmlPath} ===`);

    let pIdx = 0;
    let tblIdx = 0;
    const children = bodyEl.childNodes;

    for (let i = 0; i < children.length; i++) {
      const node = children[i];
      if (node.nodeType !== 1) continue;
      const el = node as XmlElement;
      const ln = el.localName || el.nodeName.split(":").pop();

      if (ln === "p") {
        const slotId = `P|${xmlPath}|${pIdx}`;
        const text = getParagraphVisibleText(el).trim();
        slotIds.push(slotId);
        if (text) {
          lines.push(`[${slotId}] "${text}"`);
        } else {
          lines.push(`[${slotId}] [EMPTY_PARAGRAPH]`);
        }
        pIdx++;
      } else if (ln === "tbl") {
        const rows = getDirectChildrenByTag(el, "tr");
        lines.push(`-- Table ${tblIdx} (${rows.length} rows) --`);
        rows.forEach((tr, rIdx) => {
          const cells = getDirectChildrenByTag(tr, "tc");
          const cellStrings: string[] = [];
          cells.forEach((tc, cIdx) => {
            const slotId = `T|${xmlPath}|${tblIdx}|${rIdx}|${cIdx}`;
            slotIds.push(slotId);
            const cellText = getCellVisibleText(tc);
            cellStrings.push(`[${slotId}]: "${cellText || "[EMPTY]"}"`);
          });
          lines.push(`  Row ${rIdx}: ${cellStrings.join(" | ")}`);
        });
        tblIdx++;
      }
    }
    lines.push("");
  }

  return {
    summaryText: lines.join("\n").slice(0, 65000),
    slotIds
  };
}

/**
 * Updates targeted Word (.docx) paragraphs and table cells in-place while preserving
 * 100% of original Word styling, tables, logos, headers, margins, and fonts.
 */
export function fillWordTemplateInPlace(
  base64Data: string,
  fills: WordFillInstruction[]
): {
  filledBase64: string;
  appliedCount: number;
  skippedCount: number;
  appliedSummary: Array<{ slotId: string; newText: string; reason?: string }>;
} {
  const buf = Buffer.from(base64Data, "base64");
  const zip = new PizZip(buf);

  // Group fills by xmlPath
  const fillsByXmlPath = new Map<string, WordFillInstruction[]>();
  for (const item of fills) {
    if (!item || !item.slotId) continue;
    const parts = item.slotId.split("|");
    const xmlPath = parts[1];
    if (!xmlPath) continue;
    if (!fillsByXmlPath.has(xmlPath)) fillsByXmlPath.set(xmlPath, []);
    fillsByXmlPath.get(xmlPath)!.push(item);
  }

  let appliedCount = 0;
  let skippedCount = 0;
  const appliedSummary: Array<{ slotId: string; newText: string; reason?: string }> = [];

  for (const [xmlPath, pathFills] of fillsByXmlPath.entries()) {
    const fileObj = zip.file(xmlPath);
    if (!fileObj) {
      skippedCount += pathFills.length;
      continue;
    }

    const doc = new DOMParser().parseFromString(fileObj.asText(), "text/xml");
    const root = doc.documentElement;
    if (!root) {
      skippedCount += pathFills.length;
      continue;
    }

    const bodyEl = getDirectChildrenByTag(root, "body")[0] || root;
    const paragraphList: XmlElement[] = [];
    const tableList: XmlElement[] = [];

    const children = bodyEl.childNodes;
    for (let i = 0; i < children.length; i++) {
      const node = children[i];
      if (node.nodeType !== 1) continue;
      const el = node as XmlElement;
      const ln = el.localName || el.nodeName.split(":").pop();
      if (ln === "p") paragraphList.push(el);
      else if (ln === "tbl") tableList.push(el);
    }

    for (const item of pathFills) {
      const parts = item.slotId.split("|");
      const kind = parts[0];

      if (kind === "P") {
        const pIdx = Number(parts[2]);
        const targetP = paragraphList[pIdx];
        if (!targetP) {
          skippedCount++;
          continue;
        }
        setParagraphTextPreservingStyle(doc, targetP, item.newText);
        appliedCount++;
        appliedSummary.push({ slotId: item.slotId, newText: item.newText, reason: item.reason });
      } else if (kind === "T") {
        const tblIdx = Number(parts[2]);
        const rIdx = Number(parts[3]);
        const cIdx = Number(parts[4]);
        const tbl = tableList[tblIdx];
        const tr = tbl ? getDirectChildrenByTag(tbl, "tr")[rIdx] : undefined;
        const tc = tr ? getDirectChildrenByTag(tr, "tc")[cIdx] : undefined;
        if (!tc) {
          skippedCount++;
          continue;
        }
        const cellPs = getDirectChildrenByTag(tc, "p");
        let targetP = cellPs[0];
        if (!targetP) {
          targetP = doc.createElementNS(W_NS, "w:p");
          tc.appendChild(targetP);
        }
        setParagraphTextPreservingStyle(doc, targetP, item.newText);
        // Clear extra blank/placeholder paragraphs in the same cell so old underscores don't remain
        for (let k = 1; k < cellPs.length; k++) {
          setParagraphTextPreservingStyle(doc, cellPs[k], "");
        }
        appliedCount++;
        appliedSummary.push({ slotId: item.slotId, newText: item.newText, reason: item.reason });
      } else {
        skippedCount++;
      }
    }

    const updatedXml = new XMLSerializer().serializeToString(doc);
    zip.file(xmlPath, updatedXml);
  }

  const outBuf = zip.generate({ type: "nodebuffer", compression: "DEFLATE" });
  return {
    filledBase64: outBuf.toString("base64"),
    appliedCount,
    skippedCount,
    appliedSummary
  };
}
