import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import dns from "dns/promises";
import net from "net";
import { GoogleGenAI, Type, ThinkingLevel } from "@google/genai";
import { createServer as createViteServer } from "vite";
import dotenv from "dotenv";
import * as XLSX from "xlsx";
import {
  inspectExcelTemplate,
  fillExcelTemplateInPlace,
  inspectWordTemplate,
  fillWordTemplateInPlace
} from "./serverTemplateEngine";
import { requireAuth, type AuthRequest } from "./src/middleware/auth.ts";
import {
  createWorkspaceLinkForUid,
  deleteWorkspaceLinkForUid,
  getOrCreateUser,
  getSchoolSnapshotByIdForUid,
  listSchoolSnapshotsForUid,
  listWorkspaceActivityForUid,
  listWorkspaceLinksForUid,
  recordWorkspaceActivityForUid,
  saveSchoolSnapshotForUid,
} from "./src/db/users.ts";

dotenv.config();

const DEFAULT_SMS_SENDER_ID = "03491434794";
const SCHOOL_SMS_BRAND_TAG = "GBELS AGSPM";

function getInteractionAiClient() {
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } }
  });
}

function parseJsonSafely<T = any>(rawText: string | undefined): T | null {
  if (!rawText) return null;
  const cleaned = rawText
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const startBrace = cleaned.indexOf("{");
    const endBrace = cleaned.lastIndexOf("}");
    if (startBrace !== -1 && endBrace > startBrace) {
      try {
        return JSON.parse(cleaned.slice(startBrace, endBrace + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

function isPrivateOrReservedIp(ip: string): boolean {
  const cleanIp = ip.replace(/^::ffff:/i, "");
  const version = net.isIP(cleanIp);
  if (version === 4) {
    const parts = cleanIp.split(".").map(Number);
    if (parts.length !== 4 || parts.some(n => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // multicast / reserved
    return false;
  }
  if (version === 6) {
    const lower = cleanIp.toLowerCase();
    if (lower === "::" || lower === "::1") return true;
    if (lower.startsWith("fc") || lower.startsWith("fd")) return true; // ULA
    if (lower.startsWith("fe8") || lower.startsWith("fe9") || lower.startsWith("fea") || lower.startsWith("feb")) return true; // link-local
    if (lower.startsWith("ff")) return true; // multicast
    return false;
  }
  return true;
}

async function validatePublicGatewayUrl(rawUrl: string): Promise<{ ok: boolean; url?: URL; error?: string }> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, error: "Invalid SMS Gateway URL format." };
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { ok: false, error: "Gateway URL must use http:// or https://." };
  }
  const hostname = parsed.hostname.toLowerCase();
  if (!hostname || hostname === "localhost" || hostname.endsWith(".local") || hostname.endsWith(".internal") || hostname.endsWith(".localhost")) {
    return { ok: false, error: "Private or localhost gateway URLs are not permitted." };
  }
  if (net.isIP(hostname) && isPrivateOrReservedIp(hostname)) {
    return { ok: false, error: "Private or reserved IP gateway addresses are not permitted." };
  }
  try {
    const resolved = await dns.lookup(hostname, { all: true });
    if (!resolved || resolved.length === 0 || resolved.some(r => isPrivateOrReservedIp(r.address))) {
      return { ok: false, error: "Gateway hostname resolves to a private or non-routable IP address." };
    }
  } catch {
    return { ok: false, error: "Unable to resolve SMS Gateway hostname." };
  }
  return { ok: true, url: parsed };
}

// Fix for __dirname in ESM and CJS
const isProduction = process.env.NODE_ENV === "production";
const PORT = 3000;

async function startServer() {
  const app = express();

  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));

  // Gemini API Proxy
  app.post("/api/gemini", async (req, res) => {
    try {
      const { prompt, systemInstruction } = req.body;

      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({ error: "Gemini API key is not configured." });
      }

      const ai = new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
      });

      const response = await ai.models.generateContent({
        model: "gemini-3.7-flash",
        contents: prompt,
        config: {
          systemInstruction: systemInstruction || "You are a helpful assistant for a school management system.",
        },
      });

      res.json({ text: response.text });
    } catch (error: any) {
      console.error("Gemini API Error:", error);
      res.status(500).json({ error: error.message || "An error occurred while calling Gemini API." });
    }
  });

  // AI Question Bank Parser & Extractor Endpoint
  app.post("/api/parse-questions", async (req, res) => {
    try {
      const { text, defaultSubject, defaultClass, defaultChapter } = req.body;
      if (!text || !text.trim()) {
        return res.status(400).json({ error: "No question text provided." });
      }

      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({ error: "Gemini API key is not configured." });
      }

      const ai = new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          }
        }
      });

      const systemInstruction = `You are an expert exam question parsing engine for school education in Sindh, Pakistan.
Your job is to read raw text (which may contain questions in English, Sindhi, Urdu, or mixed bilingual format, formatted as lists, tables, CSV, or paragraphs) and extract structured exam questions.

For each question, identify:
1. "subject": Subject name (e.g., "${defaultSubject || 'Mathematics (حساب / رياضي)'}", "General Science", "English", "Sindhi", "Social Studies", "Islamiat", etc.)
2. "targetClass": Target class (e.g., "${defaultClass || 'Class 8'}", "Class 6", "Class 7", "Class 5", etc.)
3. "chapter": Chapter or topic name (e.g., "${defaultChapter || 'General'}")
4. "type": "mcq" | "short" | "long"
5. "questionText": Main English or primary question text
6. "sindhiUrduText": Sindhi or Urdu translation / text of the question if present, or provide a high-quality Sindhi translation if not present
7. "options": Array of 4 string options for MCQs (e.g. ["101101", "110101", "101011", "100101"]). DO NOT include "A)", "B)" prefixes in the option text itself.
8. "correctAnswer": The exact correct answer string matching one of the options (or option letter like "A", "B", "C", "D")
9. "marks": Number of marks (default 1 for MCQ, 2-4 for short, 5-10 for long)
10. "difficulty": "Easy" | "Medium" | "Hard"
11. "tableData": Optional object { "headers": ["Column A", "Column B"], "rows": [["Word 1", "Match 1"], ...] } ONLY if the question contains a table (such as Match the Words, Match Columns, Comparison table, or Data table). Put only the instruction sentence in "questionText" and keep the exact table cells in "tableData".

Output STRICTLY a JSON array of questions.`;

      const response = await ai.models.generateContent({
        model: "gemini-3.7-flash",
        contents: `Extract all questions from the following text into a JSON array:\n\n${text}`,
        config: {
          responseMimeType: "application/json",
          systemInstruction: systemInstruction,
        }
      });

      const rawText = response.text ? response.text.trim() : '[]';
      let parsed = null;
      try {
        parsed = JSON.parse(rawText);
      } catch (e) {
        parsed = parseAiJsonResponse(rawText);
      }

      if (Array.isArray(parsed)) {
        res.json({ success: true, questions: parsed });
      } else if (parsed && Array.isArray(parsed.questions)) {
        res.json({ success: true, questions: parsed.questions });
      } else {
        res.json({ success: false, error: "Failed to parse JSON array from AI", rawText });
      }
    } catch (error: any) {
      console.error("Parse Questions API Error:", error);
      res.status(500).json({ error: error.message || "An error occurred while parsing questions." });
    }
  });

  // AI Handwritten Subjective Question Paper Scanner Endpoint (Images & PDFs, handles rough handwriting)
  app.post("/api/scan-handwritten-subjective", async (req, res) => {
    try {
      const {
        images,
        image,
        subject,
        targetClass,
        chapter,
        typeMode = "auto",
        defaultMarks = 4,
        difficulty = "Medium",
        autoTranslateSindhi = false
      } = req.body;

      const rawInputs: string[] = Array.isArray(images) && images.length > 0
        ? images.filter((x: unknown) => typeof x === "string" && x.trim().length > 0)
        : typeof image === "string" && image.trim().length > 0
          ? [image]
          : [];

      if (rawInputs.length === 0) {
        return res.status(400).json({ error: "No handwritten image or PDF page provided." });
      }

      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({ error: "Gemini API key is not configured. Please check Settings > Secrets." });
      }

      const ai = new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
        httpOptions: {
          headers: {
            "User-Agent": "aistudio-build",
          },
        },
      });

      const contentParts: any[] = [];
      rawInputs.forEach((item, idx) => {
        let base64Data = item;
        let mimeType = "image/jpeg";
        if (item.includes(";base64,")) {
          const parts = item.split(";base64,");
          mimeType = parts[0].replace(/^data:/, "") || "image/jpeg";
          base64Data = parts[1];
        } else if (item.includes("base64,")) {
          const parts = item.split("base64,");
          base64Data = parts[1];
        }
        contentParts.push({ text: `--- PAGE ${idx + 1} ---` });
        contentParts.push({
          inlineData: {
            mimeType,
            data: base64Data,
          },
        });
      });

      const typeInstruction =
        typeMode === "short"
          ? `Classify ALL extracted subjective questions as type "short" (default marks: ${defaultMarks}, unless explicit marks are clearly written on the page for a question).`
          : typeMode === "long"
            ? `Classify ALL extracted subjective questions as type "long" (default marks: ${defaultMarks}, unless explicit marks are clearly written on the page for a question).`
            : `Classify each question as "short" (short answer / Section B, typically 2-5 marks) or "long" (detailed / descriptive / essay / diagram question / Section C, typically 6-10+ marks) using section headings on the page ("Short Questions", "Section B", "Long Questions", "Section C", "مختصر سوال", "تفصيلي سوال"), written marks, or question length/style. Default marks: ${defaultMarks} for short, 8 for long if unmarked.`;

      const sindhiRule = autoTranslateSindhi
        ? `If a question on the page is written ONLY in English, put the exact English text in "questionText" AND provide accurate Sindh Textbook Board Sindhi (سنڌي) and Urdu (اردو) translations in "sindhiUrduText". If multiple languages (English, Sindhi, Urdu) are written on the page, transcribe all versions verbatim.`
        : `Preserve MULTI-LINGUALLY what is actually written on the page. Support English, Sindhi (سنڌي), and Urdu (اردو) simultaneously. If a question has English and Sindhi/Urdu text on the page, put English in "questionText" and Sindhi/Urdu in "sindhiUrduText". If written ONLY in Sindhi or Urdu, put that exact text in "questionText" and keep "sindhiUrduText" clean.`;

      const systemInstruction = `You are an elite multilingual handwriting recognition & paleography specialist for Pakistani school examinations in Sindh (supporting English, Sindhi سنڌي, and Urdu اردو).
Your job is to inspect photographed or scanned handwritten or printed pages — even when the handwriting is very rough, messy, cursive, hurried, tilted, smudged, faintly written, crossed-out in places, or on lined/ruled paper — and transcribe EVERY question accurately across ALL THREE languages (English, Sindhi, Urdu).

CRITICAL TRANSCRIPTION & EXTRACTION RULES:
1. TRILINGUAL SUPPORT (ENGLISH, SINDHI, URDU):
   - Accurately recognize and transcribe English text, Sindhi (سنڌي arabic script), and Urdu (اردو nastaliq/arabic script) without dropping any language.
   - For bilingual or trilingual questions, place the English prompt in "questionText" and the Sindhi/Urdu script in "sindhiUrduText". If a question is entirely in Sindhi or Urdu, place it in "questionText".
   - Handle Arabic/Sindhi/Urdu diacritics, nuqtas, loops, and script styling correctly.

2. READ ROUGH HANDWRITING WITH ACADEMIC CONTEXT:
   - Carefully examine letter shapes, strokes, slants, ligatures, and surrounding academic context for Subject: "${subject || "General"}", Class: "${targetClass || "Class 8"}", Chapter: "${chapter || "General"}".
   - Completely IGNORE words or lines that are clearly scribbled/crossed out with a pen strike-through.
   - Ignore page margins, dates, student scribbles, or decorative headers unless they are part of a question or section header.
   - NEVER invent or hallucinate questions that are not written on the page.

3. EXACT QUESTION TEXT & CLEANUP:
   - Remove leading question numbering prefixes like "Q1.", "Q.2:", "1)", "(3)", "سوال 1:" from "questionText" (since the Question Bank numbers questions automatically).
   - Keep sub-parts like (a), (b), (c) or equations intact inside the question text if they belong to the same question.
   - Remove trailing inline marks tags like "(4 marks)" or "[8]" from "questionText" and put the numeric value into "marks".
   - ${sindhiRule}

4. TABLES & MATCH-THE-WORDS FORMAT (CRITICAL):
   - If a question contains ANY table, grid, two-column or multi-column list (for example: "Match the words", "Match Column A with Column B", Word/Meaning, Word/Opposite, Singular/Plural, Masculine/Feminine, Compare X and Y, Grammar tables, or Science/Math data tables):
     * Put the question prompt/instruction sentence in "questionText" (e.g. "Match the words in Column A with Column B:").
     * Extract the EXACT table structure into "tableData": { "headers": [...], "rows": [[...], [...]] }.
     * Preserve EVERY column header and EVERY row cell in exact left-to-right order (including English, Sindhi, or Urdu cells). Do NOT flatten table rows into plain paragraph text!
   - If a question does NOT have a table, set "tableData": { "headers": [], "rows": [] }.

5. SCIENCE & MATHEMATICS DIAGRAMS / FIGURES (CRITICAL):
   - Carefully check if a question on the page includes an actual drawn or printed diagram, figure, picture, geometry shape (triangle, circle, angle, graph, Venn diagram, coordinate grid), or science diagram (cell, circuit, heart, ray diagram, apparatus, lever, map, etc.).
   - When a question HAS an accompanying diagram on the page:
     * Set "hasDiagram": true.
     * Set "diagramPageIndex" to the 1-based page number.
     * Set "diagramBox" to the TIGHT bounding box [ymin, xmin, ymax, xmax] in normalized 0..1000 integer coordinates around ONLY that question's diagram figure INCLUDING all vertex letters (A, B, C, O), side lengths, angle labels, arrows, and callout labels.
     * Set "diagramCaption" to any figure caption printed near the diagram (e.g. "Fig. 1" or "شکل 1") or empty string "".
   - When a question does NOT have a diagram on the page, set "hasDiagram": false, "diagramPageIndex": 1, "diagramBox": [], "diagramCaption": "".

6. CLASSIFICATION & METADATA:
   - ${typeInstruction}
   - Extract any handwritten model answer / key points / solution written right beneath a question (e.g. labeled "Ans:", "Answer:", "جواب:") into "modelAnswer"; otherwise set "modelAnswer" to "".
   - Detect chapter/unit name if explicitly written as a heading on the page, otherwise use "${chapter || "General"}".
   - Use difficulty "${difficulty || "Medium"}" unless clearly indicated otherwise.`;

      const userPrompt = `Carefully read the handwritten subjective question page(s) attached (${rawInputs.length} page${rawInputs.length > 1 ? "s" : ""}).
Even if the handwriting is very rough or messy, decipher every word accurately using the subject context (${subject || "School Subject"}, ${targetClass || "Class 8"}) and extract all subjective questions exactly as written in top-to-bottom reading order, including any tables and diagram bounding boxes.`;

      const responseSchema = {
        type: Type.OBJECT,
        properties: {
          isReadable: {
            type: Type.BOOLEAN,
            description: "True if readable handwritten or printed questions were found on the page(s)."
          },
          confidence: {
            type: Type.STRING,
            description: "High, Medium, or Low readability confidence."
          },
          warningMessage: {
            type: Type.STRING,
            description: "Optional warning if parts of the handwriting were smudged, cropped, or faint."
          },
          questions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                type: {
                  type: Type.STRING,
                  description: "Must be 'short' or 'long'."
                },
                questionText: {
                  type: Type.STRING,
                  description: "Exact transcribed question text without leading Q1/1. prefix or trailing marks tag."
                },
                sindhiUrduText: {
                  type: Type.STRING,
                  description: "Sindhi or Urdu text if bilingual on the page (or translated if requested); empty string otherwise."
                },
                modelAnswer: {
                  type: Type.STRING,
                  description: "Optional answer or key points if written on the page; empty string otherwise."
                },
                marks: {
                  type: Type.NUMBER,
                  description: "Marks for this question."
                },
                chapter: {
                  type: Type.STRING,
                  description: "Chapter or unit name."
                },
                difficulty: {
                  type: Type.STRING,
                  description: "Easy, Medium, or Hard."
                },
                tableData: {
                  type: Type.OBJECT,
                  description: "Structured table data if the question includes a table (e.g. Match the Words, Column A/B, comparison table). Empty arrays if no table.",
                  properties: {
                    headers: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                      description: "Column headers of the table (e.g. ['Column A', 'Column B'])."
                    },
                    rows: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING }
                      },
                      description: "2D array of table rows matching the headers column count."
                    }
                  },
                  required: ["headers", "rows"]
                },
                hasDiagram: {
                  type: Type.BOOLEAN,
                  description: "True only if a visual Science/Math diagram or picture is drawn or printed for this question on the page."
                },
                diagramPageIndex: {
                  type: Type.INTEGER,
                  description: "1-based page number containing the diagram (1 if single page)."
                },
                diagramBox: {
                  type: Type.ARRAY,
                  items: { type: Type.INTEGER },
                  description: "Normalized [ymin, xmin, ymax, xmax] coordinates (0 to 1000) around the diagram and its labels, or empty array [] if no diagram."
                },
                diagramCaption: {
                  type: Type.STRING,
                  description: "Optional diagram caption/label printed near the figure, or empty string."
                }
              },
              required: [
                "type",
                "questionText",
                "sindhiUrduText",
                "modelAnswer",
                "marks",
                "chapter",
                "difficulty",
                "tableData",
                "hasDiagram",
                "diagramPageIndex",
                "diagramBox",
                "diagramCaption"
              ]
            }
          }
        },
        required: ["isReadable", "confidence", "warningMessage", "questions"]
      };

      const scanContents = [
        ...contentParts,
        { text: userPrompt },
      ];

      let response: any;
      try {
        response = await ai.models.generateContent({
          model: "gemini-4-hydrogen",
          contents: scanContents,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: "application/json",
            responseSchema,
          }
        });
      } catch (primaryErr: any) {
        const errStatus = Number(primaryErr?.status) || 0;
        const errMsg = String(primaryErr?.message || "");
        if (errStatus === 400 || errStatus === 403 || errMsg.includes("API_KEY_INVALID")) {
          throw primaryErr;
        }
        // Fast fallback to lightweight vision model to avoid proxy timeouts
        response = await ai.models.generateContent({
          model: "gemini-3.1-flash-lite",
          contents: scanContents,
          config: {
            systemInstruction,
            responseMimeType: "application/json",
            responseSchema,
          }
        });
      }

      const rawText = (response?.text ?? "{}").trim();
      let parsed: any = null;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = parseAiJsonResponse(rawText);
      }

      if (!parsed || typeof parsed !== "object") {
        return res.status(502).json({
          error: "Could not interpret the scanner response. Please try taking a clearer, well-lit photo of the page."
        });
      }

      const rawList = Array.isArray(parsed.questions) ? parsed.questions : [];
      const today = new Date().toISOString().split("T")[0];

      const formattedQuestions = rawList
        .filter((q: any) => q && typeof q.questionText === "string" && q.questionText.trim().length > 0)
        .map((q: any, idx: number) => {
          const resolvedType =
            typeMode === "short"
              ? "short"
              : typeMode === "long"
                ? "long"
                : String(q.type || "").toLowerCase().includes("long")
                  ? "long"
                  : "short";

          const fallbackMarks = resolvedType === "long" ? Math.max(Number(defaultMarks) || 4, 8) : (Number(defaultMarks) || 4);
          const numericMarks = Number(q.marks);

          const rawTable = q.tableData;
          const cleanHeaders = Array.isArray(rawTable?.headers)
            ? rawTable.headers.map((h: any) => String(h ?? "").trim())
            : [];
          const cleanRows = Array.isArray(rawTable?.rows)
            ? rawTable.rows
                .filter((r: any) => Array.isArray(r))
                .map((r: any[]) => r.map((c: any) => String(c ?? "").trim()))
                .filter((r: string[]) => r.some(c => c.length > 0))
            : [];
          const hasValidTable =
            cleanHeaders.some((h: string) => h.length > 0) || cleanRows.length > 0;

          const validDiagramBox =
            Boolean(q.hasDiagram) &&
            Array.isArray(q.diagramBox) &&
            q.diagramBox.length === 4 &&
            q.diagramBox.every((n: any) => typeof n === "number" && !isNaN(n));
          const pageIdx = Math.max(1, Math.min(rawInputs.length, Number(q.diagramPageIndex) || 1));

          return {
            id: `q-scan-${Date.now()}-${idx + 1}`,
            subject: subject || "General Science (سائنس)",
            targetClass: targetClass || "Class 8",
            chapter: (typeof q.chapter === "string" && q.chapter.trim()) ? q.chapter.trim() : (chapter || "General"),
            type: resolvedType,
            difficulty: q.difficulty === "Easy" || q.difficulty === "Hard" ? q.difficulty : (difficulty || "Medium"),
            marks: !isNaN(numericMarks) && numericMarks > 0 && numericMarks <= 100 ? numericMarks : fallbackMarks,
            questionText: q.questionText.trim(),
            sindhiUrduText: typeof q.sindhiUrduText === "string" ? q.sindhiUrduText.trim() : "",
            ...(hasValidTable
              ? {
                  tableData: {
                    headers: cleanHeaders,
                    rows: cleanRows,
                  },
                }
              : {}),
            ...(validDiagramBox
              ? {
                  hasDiagram: true,
                  diagramPageIndex: pageIdx,
                  diagramBox: q.diagramBox.map((n: number) => Math.max(0, Math.min(1000, Math.round(n)))),
                  diagramCaption: typeof q.diagramCaption === "string" ? q.diagramCaption.trim() : "",
                }
              : {
                  hasDiagram: false,
                }),
            correctAnswer: typeof q.modelAnswer === "string" ? q.modelAnswer.trim() : "",
            createdAt: today,
          };
        });

      res.json({
        success: true,
        isReadable: parsed.isReadable !== false && formattedQuestions.length > 0,
        confidence: parsed.confidence || "Medium",
        warningMessage: parsed.warningMessage || "",
        questions: formattedQuestions,
      });
    } catch (error: any) {
      console.error("Handwritten Subjective Scan Error:", error);
      const status = Number(error?.status) || 500;
      const msg = String(error?.message || "Failed to scan handwritten page.");
      if (status === 403 || status === 400 || msg.includes("API_KEY_INVALID") || msg.includes("PERMISSION_DENIED")) {
        return res.status(status).json({
          error: "Gemini API key permission or validation error. Please check your API key in Settings > Secrets."
        });
      }
      if (status === 429 || msg.includes("RESOURCE_EXHAUSTED")) {
        return res.status(429).json({
          error: "Scanner rate limit reached. Please wait a few moments and try again."
        });
      }
      res.status(500).json({ error: msg });
    }
  });

  // AI Pakistani ID Document / CNIC / B-Form Number Extractor Endpoint
  app.post("/api/extract-id-document", async (req, res) => {
    try {
      const { imageBase64, documentType } = req.body;
      if (!imageBase64) {
        return res.status(400).json({ error: "No image provided." });
      }

      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({ error: "Gemini API key is not configured." });
      }

      const ai = new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          }
        }
      });

      // Strip data:image/...;base64, prefix if present
      let cleanBase64 = imageBase64;
      let mimeType = 'image/jpeg';
      if (imageBase64.includes(';base64,')) {
        const parts = imageBase64.split(';base64,');
        cleanBase64 = parts[1];
        mimeType = parts[0].replace('data:', '') || 'image/jpeg';
      }

      const systemInstruction = `You are a high-precision Pakistani NADRA Document OCR & Entity Extraction engine.
You specialize in extracting 100% accurate, real data from Pakistani National Identity Documents:
1. NADRA Child Registration Certificate / Form-B / B-Form (فارم ب / بي فارم / ب فارم)
2. NADRA Computerized National Identity Cards (CNIC / سڃاڻپ ڪارڊ / شناختي ڪارڊ - Smart Chip & Classic)

EVERY Pakistani identity number (CNIC or B-Form/CRC number) consists of EXACTLY 13 digits formatted as:
XXXXX-XXXXXXX-X (e.g. 41303-1234567-1, 43203-9876543-2).
- Part 1: 5 digits (Area/District/Taluka code)
- Part 2: 7 digits (Family/Tree code)
- Part 3: 1 digit (Gender/Check digit: Odd for Male, Even for Female)

CRITICAL RULES FOR NADRA B-FORM / FORM-B:
1. A B-Form has TWO distinct sections:
   - PARENTS INFORMATION (Top):
     * Father's Name (والد کا نام / نالو) & Father's 13-digit CNIC (والد کا شناختی نمبر)
     * Mother's Name (والدہ کا نام / نالو) & Mother's 13-digit CNIC (والدہ کا شناختی نمبر)
   - REGISTERED CHILDREN TABLE (بچوں کی تفصیل / اندراج شدہ بچے / ٻارن جي لسٽ):
     * Table contains columns: Serial No, Child Name, 13-digit Identity/B-Form No, Date of Birth, Gender.
     * Extract EVERY single child from this table into the "children" array.
     * DO NOT confuse the Parent CNIC with a child's B-Form number.
     * Set the top-level "idNumber" to the FIRST CHILD's B-Form number from the table.
     * Set "fatherCnic" and "motherCnic" to the respective parents' 13-digit CNIC.

CRITICAL RULES FOR CNIC (IDENTITY CARD):
1. Extract the cardholder's 13-digit CNIC number into "idNumber".
2. Extract Cardholder Name (name), Father/Husband Name (fatherName), Date of Birth (dob).

Output STRICTLY valid JSON conforming to:
{
  "documentType": "B_FORM" | "CNIC" | "UNKNOWN",
  "idNumber": "41303-1234567-1",
  "children": [
    {
      "serial": 1,
      "childName": "Full Child Name",
      "idNumber": "41303-1111111-1",
      "gender": "Male" | "Female",
      "dob": "YYYY-MM-DD"
    }
  ],
  "name": "Full Name",
  "fatherName": "Father Name",
  "fatherCnic": "41303-3333333-3",
  "motherName": "Mother Name",
  "motherCnic": "41303-4444444-4",
  "dob": "YYYY-MM-DD",
  "allDetectedIds": ["41303-1111111-1", "41303-3333333-3"],
  "confidence": 0.98
}`;

      let response;
      try {
        response = await ai.models.generateContent({
          model: "gemini-2.5-flash",
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: `Extract all exact 13-digit NADRA numbers (B-Form child list, Father CNIC, Mother CNIC, or Cardholder CNIC) from this ${documentType || 'document'} image. Read every digit carefully with 100% exact real precision.`
                },
                {
                  inlineData: {
                    mimeType: mimeType,
                    data: cleanBase64
                  }
                }
              ]
            }
          ],
          config: {
            responseMimeType: "application/json",
            systemInstruction: systemInstruction,
          }
        });
      } catch (err1) {
        console.warn("Retrying extract-id-document with gemini-3.7-flash...", err1);
        response = await ai.models.generateContent({
          model: "gemini-3.7-flash",
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: `${systemInstruction}\n\nExtract all exact 13-digit NADRA numbers (B-Form child list, Father CNIC, Mother CNIC, or Cardholder CNIC) from this ${documentType || 'document'} image. Read every digit carefully with 100% exact real precision.`
                },
                {
                  inlineData: {
                    mimeType: mimeType,
                    data: cleanBase64
                  }
                }
              ]
            }
          ],
          config: {
            responseMimeType: "application/json"
          }
        });
      }

      const rawText = response.text ? response.text.trim() : '{}';
      let parsed: any = {};
      try {
        parsed = JSON.parse(rawText);
      } catch (e) {
        parsed = parseAiJsonResponse(rawText);
      }

      const format13 = (num: string) => {
        if (!num) return '';
        const clean = (num || '').replace(/[^0-9]/g, '');
        if (clean.length === 13) {
          return `${clean.substring(0, 5)}-${clean.substring(5, 12)}-${clean.substring(12)}`;
        }
        return num.trim();
      };

      if (parsed.fatherCnic) parsed.fatherCnic = format13(parsed.fatherCnic);
      if (parsed.motherCnic) parsed.motherCnic = format13(parsed.motherCnic);

      const isBFormDoc = (documentType === 'B_FORM' || documentType === 'bForm' || parsed.documentType === 'B_FORM');

      if (Array.isArray(parsed.children)) {
        parsed.children = parsed.children.map((c: any, i: number) => ({
          serial: c.serial || i + 1,
          childName: (c.childName || c.name || `Child ${i + 1}`).trim(),
          idNumber: format13(c.idNumber || c.bFormNo || c.cnic || ''),
          gender: c.gender || '',
          dob: c.dob || ''
        })).filter((c: any) => c.idNumber && c.idNumber.replace(/\D/g, '').length === 13);
      } else {
        parsed.children = [];
      }

      if (parsed.idNumber) {
        parsed.idNumber = format13(parsed.idNumber);
      }

      if (isBFormDoc) {
        parsed.documentType = 'B_FORM';
        if (parsed.children.length > 0) {
          parsed.idNumber = parsed.children[0].idNumber;
          parsed.allDetectedIds = Array.from(new Set(parsed.children.map((c: any) => c.idNumber)));
        } else if (parsed.idNumber && parsed.idNumber.replace(/\D/g, '').length === 13) {
          parsed.allDetectedIds = [parsed.idNumber];
        } else {
          parsed.allDetectedIds = [];
        }
      } else {
        // CNIC Card Mode: Single exact 13-digit identification number
        parsed.documentType = 'CNIC';
        parsed.children = [];
        if (parsed.idNumber && parsed.idNumber.replace(/\D/g, '').length === 13) {
          parsed.allDetectedIds = [parsed.idNumber];
        } else if (parsed.fatherCnic && parsed.fatherCnic.replace(/\D/g, '').length === 13) {
          parsed.idNumber = parsed.fatherCnic;
          parsed.allDetectedIds = [parsed.fatherCnic];
        } else {
          // Check if single 13-digit match in rawText
          const rawMatches = rawText.match(/\b[1-8]\d{4}-?\d{7}-?\d\b/g);
          if (rawMatches && rawMatches.length > 0) {
            const firstClean = format13(rawMatches[0]);
            parsed.idNumber = firstClean;
            parsed.allDetectedIds = [firstClean];
          } else {
            parsed.allDetectedIds = [];
          }
        }
      }

      res.json({ success: true, ...parsed });
    } catch (error: any) {
      console.error("ID Document Extraction Error:", error);
      res.status(500).json({ error: error.message || "Failed to extract ID from image." });
    }
  });

  // AI Sindhi Question Translator Endpoint
  app.post("/api/translate-sindhi", async (req, res) => {
    try {
      const { items } = req.body; // Array of { id, text, subject, targetClass, options } or single item
      if (!items || (Array.isArray(items) && items.length === 0)) {
        return res.status(400).json({ error: "No questions provided for translation." });
      }

      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({ error: "Gemini API key is not configured." });
      }

      const ai = new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          }
        }
      });

      const systemInstruction = `You are a certified, senior Sindhi education curriculum specialist, textbook author, and academic translator for the Sindh Textbook Board (STBB), Jamshoro, Pakistan.
Your mission is to translate academic exam questions (Mathematics, General Science, Social Studies, English, Computer Science, Islamiat, etc.) from English into 100% accurate, complete, authentic, and grammatically flawless Sindhi (سنڌي رسم الخط).

TRANSLATION RULES:
1. Complete Exact Translation:
   - Translate the ENTIRE question sentence into natural, pure, idiomatic Sindhi used in Sindh government schools and textbooks.
   - Do NOT leave sentences half-English or half-Sindhi.
   - Do NOT use Urdu words where standard Sindhi words exist (e.g. use "ڪٽڪار / ڪٽ" instead of تفریق, use "جوڙ" instead of جمع, use "ونڊ" instead of تقسیم, use "ضرب" instead of ضرب, use "گھرڙو" instead of خلیہ, use "پکيڙ" instead of رقبہ, use "ٻڌي ۽ اِڪي" instead of جفت اور طاق).

2. Subject-Specific Vocabulary (STBB Standard):
   - MATHEMATICS:
     * Whole Numbers -> پورڻ عدد
     * Natural Numbers -> قدرتي عدد
     * Integers -> صحيح عدد
     * Rational / Irrational -> ناطق / غير ناطق عدد
     * Even / Odd numbers -> ٻڌي ۽ اِڪي عدد
     * Prime / Composite numbers -> مفرد ۽ مرڪب عدد
     * Predecessor -> اڳيون عدد
     * Successor -> ايندڙ عدد / پويون عدد
     * Commutative Law -> مٽاسٽا وارو قانون
     * Associative Law -> سنگتي قانون
     * Distributive Law -> ونڊيل قانون
     * Sets / Subset / Universal Set -> سيٽ / ماتحت سيٽ / يونيورسل سيٽ
     * Addition -> جوڙ (+)
     * Subtraction -> ڪٽڪار / ڪٽ (−)
     * Multiplication -> ضرب (×)
     * Division -> ونڊ (÷)
     * Fraction -> اڻپور
     * Ratio and Proportion -> نسبت ۽ تناسب
     * Percentage -> سيڪڙو (%)
     * Area -> پکيڙ / رقبو
     * Perimeter -> گهيرو / احاطو
     * Solve / Find -> حل ڪريو / ڳولي لڌو / معلوم ڪريو
     * Simplify -> سادو ڪريو / آسان صورت ۾ آڻيو
     * Evaluate -> قيمت معلوم ڪريو
     * Factorization -> ڏيئو ڀڃڻ / جزا معلوم ڪرڻ
     * Number System (Binary / Octal / Base-5) -> انگن جو نظام (ٻهائي نظام / اٺائي نظام / پنجائي نظام)

   - GENERAL SCIENCE:
     * Cell -> گھرڙو (سيل)
     * Tissue / Organ / Organ System -> بافت (ٽشو) / عضوو / عضون جو سرشتو
     * Photosynthesis -> روشنيءَ ذريعي غذا تيار ڪرڻ جو عمل (فوٽوسنٿيسس)
     * Respiration -> ساھ کڻڻ جو عمل (ريسپريريشن)
     * Digestive System -> هاضمي وارو سرشتو
     * Circulatory System -> رت جي گردش وارو سرشتو
     * Atom / Molecule / Element / Compound -> ايٽم / ماليڪيول / عنصر / مرڪب
     * Force / Friction / Gravity -> طاقت (زور) / گساءُ (رگڙ) / ڪشش ثقل
     * Heat / Temperature -> گرمي (حرارت) / درجو حرارت
     * Solar System / Planets -> شمسي نظام / گرهه

   - SOCIAL STUDIES / GENERAL KNOWLEDGE:
     * Continent / Ocean -> کنڊ / سمنڊ
     * Map / Latitude / Longitude -> نقشو / ويڪرائي ڦاڪ / ڊگھائي ڦاڪ
     * Equator -> خط استوا
     * Climate / Weather -> آب ۽ هوا / موسم
     * Indus Valley Civilization -> سنڌو ماٿريءَ جي تهذيب (موهن جو دڙو)
     * Constitution / Rights -> آئين / بنيادي حق

   - ENGLISH GRAMMAR TRANSLATIONS:
     * "Identify the part of speech..." -> "جمعي ۾ نشاني ٿيل لفظ جي گرامر واري حيثيت (Part of Speech) سڃاڻيو..."
     * "Change into passive voice..." -> "هن جملي کي مجهول فعل (Passive Voice) ۾ تبديل ڪريو..."
     * "Choose the correct synonym/antonym..." -> "ڏنل لفظ جي صحيح هم معنيٰ (Synonym) / متضاد (Antonym) لفظ چونڊيو..."
     * "Write an application to the Headmaster..." -> "پنهنجي اسڪول جي هيڊماستر صاحب ڏانهن درخواست لکو..."

3. Formulas, symbols, and mathematical values (like 25 + 15, 65₈, 5 × (2 + 3)) MUST be kept intact and properly placed.

4. Output Format:
   Respond STRICTLY with a valid JSON array of objects:
   [
     {
       "id": "q-1",
       "sindhiText": "سڀ کان ننڍو پورڻ عدد (Whole Number) ڪهڙو آهي؟"
     }
   ]`;

      const response = await ai.models.generateContent({
        model: "gemini-3.7-flash",
        contents: `Translate every single item completely and accurately into pure Sindh Textbook Board Sindhi:\n\n${JSON.stringify(items, null, 2)}`,
        config: {
          responseMimeType: "application/json",
          systemInstruction: systemInstruction,
        }
      });

      const rawText = response.text ? response.text.trim() : '[]';
      let parsed = null;
      try {
        parsed = JSON.parse(rawText);
      } catch (e) {
        parsed = parseAiJsonResponse(rawText);
      }

      res.json({ success: true, translations: parsed });
    } catch (error: any) {
      console.error("Sindhi Translation API Error:", error);
      res.status(500).json({ error: error.message || "Failed to translate questions into Sindhi." });
    }
  });

  // AI OMR Vision Scanner Endpoint with High-Precision Optical Bubble & Student Info Detection
  app.post("/api/omr-scan", async (req, res) => {
    try {
      const { image, numQuestions, expectedSections, answerKey, positiveMarks = 1, negativeMarks = 0 } = req.body;
      if (!image) {
        return res.status(400).json({ error: "No image provided for OMR scanning." });
      }

      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({ error: "Gemini API key is not configured." });
      }

      const ai = new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          }
        }
      });

      // Extract base64 data from data url if present
      let base64Data = image;
      let mimeType = "image/jpeg";
      if (image.includes("base64,")) {
        const parts = image.split("base64,");
        mimeType = image.split(";")[0].replace("data:", "") || "image/jpeg";
        base64Data = parts[1];
      }

      const totalQs = Number(numQuestions) || 100;
      const keyInfo = answerKey && typeof answerKey === 'object' 
        ? Object.entries(answerKey).map(([k, v]) => `Q${k}:${v}`).join(', ') 
        : 'N/A';

      const systemInstruction = `You are an elite Computer Vision Optical Mark Recognition (OMR) grading engine specializing in 100% precision bubble sheet analysis, operating identically to the EvalBee OMR standard.

YOUR OBJECTIVES:
0. MANDATORY SHEET DETECTION & REALITY CHECK (CRITICAL FIRST STEP):
   - FIRST evaluate if the image actually contains an official printed OMR bubble sheet / diagnostic assessment paper.
   - IF the image is a person, clothes, room, scenery, sky, ceiling, hand, furniture, or anything that is NOT a clear printed OMR bubble sheet on paper:
     * YOU MUST SET "isValidSheet": false, "confidence": "Low", "errorReason": "No printed OMR bubble sheet detected in the image. Please place the printed OMR sheet directly in front of the camera."
     * Set "studentName": "", "fatherName": "", "casteSurname": "", "currentClass": "", "rollNo": "", "answers": {}, "detectedMarks": []
     * DO NOT hallucinate or invent candidate names, roll numbers, or question answers for non-sheet images!

1. ACCURATE 5-DIGIT ROLL NUMBER & CANDIDATE IDENTIFICATION:
   - "rollNo": Look at the top-right ROLL NUMBER block. It contains 5 boxes for the 5-digit roll number and 5 vertical columns beneath them (with circular bubbles for digits 0, 1, 2, 3, 4, 5, 6, 7, 8, 9).
     * For each of the 5 columns (from left to right: digit 1, digit 2, digit 3, digit 4, digit 5), identify which circular digit bubble is filled/darkened with ink or pencil.
     * Cross-reference with the digits written inside the 5 boxes directly above the bubble grid.
     * Output the complete 5-digit roll number as a string (e.g. "40638", "40601", "40602"). If unshaded or blank, return "".
   - "studentName": Read candidate name printed or handwritten in the candidate header block (e.g. "ABDUL JABBAR").
   - "fatherName": Read candidate father name (e.g. "ABDUL REHMAN").
   - "casteSurname": Read surname/caste if present (e.g. "Samejo", "Nohri").
   - "currentClass": Read class name (e.g. "Class 8").
   - "section": Read section (e.g. "A").
   - "examTitle": Read exam title from top header.

2. ULTRA-ACCURATE BUBBLE DETECTION (EvalBee Optical Standard):
   - The sheet contains subject columns containing sequential question numbers (1, 2, 3... up to ${totalQs}).
   - Each question row has circular option bubbles: (A), (B), (C), (D) [and (E) if 5 options].
   - An empty bubble only contains the faint printed letter (A/B/C/D) on light background.
   - A marked bubble has dark ink (pen or pencil) filling, shading, or crossing the circle.
   - DO NOT confuse empty printed letter circles with marked bubbles.
   - STRICT EVALUATION RULES FOR EVERY QUESTION (1 to ${totalQs}):
     * If ONLY circle A is dark shaded -> "A"
     * If ONLY circle B is dark shaded -> "B"
     * If ONLY circle C is dark shaded -> "C"
     * If ONLY circle D is dark shaded -> "D"
     * If ONLY circle E is dark shaded -> "E"
     * If TWO OR MORE bubbles are shaded on the same question row, or crossed/scratched out with multiple choices -> "DOUBLE"
     * If NO bubbles are shaded (the row was left blank/empty) -> "SKIPPED"

3. COORDINATE MAPPING (Normalized 0 to 1000 for exact visual overlay):
   - Provide "detectedMarks": array of objects for each question:
     { "question": 1, "choice": "A", "box": [ymin, xmin, ymax, xmax] }
   - "rollNoGrid": array of detected roll number marks for the 5 columns:
     { "digit": 4, "col": 0, "box": [ymin, xmin, ymax, xmax] }

4. STRICT JSON OUTPUT FORMAT:
If valid sheet:
{
  "isValidSheet": true,
  "confidence": "High",
  "errorReason": "",
  "studentName": "ABDUL JABBAR",
  "fatherName": "ABDUL REHMAN",
  "casteSurname": "",
  "currentClass": "Class 8",
  "section": "A",
  "rollNo": "40638",
  "examTitle": "MONTHLY DIAGNOSTIC & MCQ ASSESSMENT",
  "answers": {
    "1": "A",
    "2": "B",
    "3": "SKIPPED",
    "4": "C",
    "5": "DOUBLE"
  },
  "detectedMarks": [
    { "question": 1, "choice": "A", "box": [280, 80, 300, 100] }
  ]
}

If NOT a valid OMR sheet:
{
  "isValidSheet": false,
  "confidence": "Low",
  "errorReason": "No printed OMR bubble sheet detected in the image. Please position the printed OMR sheet directly in front of the camera.",
  "studentName": "",
  "fatherName": "",
  "casteSurname": "",
  "currentClass": "",
  "rollNo": "",
  "answers": {},
  "detectedMarks": []
}`;

      const promptText = `Scan this OMR answer sheet using the EvalBee standard. Extract candidate credentials (student name, father name, 5-digit roll number, class) and accurately detect every marked bubble for questions 1 to ${totalQs}.
Master Answer Key Reference: ${keyInfo}
Return valid JSON only matching the schema.`;

      let response;
      try {
        response = await ai.models.generateContent({
          model: "gemini-3.7-flash",
          contents: [
            {
              inlineData: {
                mimeType: mimeType,
                data: base64Data
              }
            },
            {
              text: promptText
            }
          ],
          config: {
            responseMimeType: "application/json",
            systemInstruction: systemInstruction,
          }
        });
      } catch (err1) {
        console.warn("Retrying with gemini-flash-latest...", err1);
        response = await ai.models.generateContent({
          model: "gemini-flash-latest",
          contents: [
            {
              inlineData: {
                mimeType: mimeType,
                data: base64Data
              }
            },
            {
              text: `${systemInstruction}\n\n${promptText}`
            }
          ],
          config: {
            responseMimeType: "application/json"
          }
        });
      }

      const rawText = response.text ? response.text.trim() : '{}';
      let parsed = null;
      try {
        parsed = JSON.parse(rawText);
      } catch (e) {
        parsed = parseAiJsonResponse(rawText);
      }

      if (!parsed) {
        return res.status(500).json({ error: "Failed to parse JSON response from OMR vision model", rawText });
      }

      // If an answerKey was supplied, also calculate the exact EvalBee grading
      if (parsed.isValidSheet && answerKey && typeof answerKey === 'object') {
        const answers = parsed.answers || {};
        const qResults: Record<number, any> = {};
        let correctCount = 0;
        let wrongCount = 0;
        let skippedCount = 0;
        let doubleCount = 0;
        let attemptedCount = 0;
        let totalScore = 0;

        for (let q = 1; q <= totalQs; q++) {
          const rawAns = String(answers[q] || answers[String(q)] || '').trim().toUpperCase();
          const correctKey = String(answerKey[q] || answerKey[String(q)] || 'A').trim().toUpperCase();
          
          let status: 'CORRECT' | 'WRONG' | 'SKIPPED' | 'DOUBLE' = 'SKIPPED';
          let marks = 0;

          if (!rawAns || rawAns === 'SKIPPED' || rawAns === 'BLANK' || rawAns === 'NONE' || rawAns === '—') {
            status = 'SKIPPED';
            marks = 0;
            skippedCount++;
          } else if (rawAns === 'DOUBLE' || rawAns === 'MULTIPLE' || rawAns.length > 1) {
            status = 'DOUBLE';
            marks = -Number(negativeMarks || 0);
            doubleCount++;
            wrongCount++;
            attemptedCount++;
          } else if (rawAns === correctKey) {
            status = 'CORRECT';
            marks = Number(positiveMarks || 1);
            correctCount++;
            attemptedCount++;
          } else {
            status = 'WRONG';
            marks = -Number(negativeMarks || 0);
            wrongCount++;
            attemptedCount++;
          }

          totalScore += marks;
          qResults[q] = {
            questionNumber: q,
            detectedChoice: rawAns || 'SKIPPED',
            correctAnswer: correctKey,
            status,
            isCorrect: status === 'CORRECT',
            isWrong: status === 'WRONG' || status === 'DOUBLE',
            isSkipped: status === 'SKIPPED',
            isDouble: status === 'DOUBLE',
            marks
          };
        }

        parsed.evaluation = {
          totalQuestions: totalQs,
          attempted: attemptedCount,
          correct: correctCount,
          wrong: wrongCount,
          skipped: skippedCount,
          doubleMarked: doubleCount,
          totalScore,
          questionResults: qResults
        };
      }

      res.json({ success: true, result: parsed });
    } catch (error: any) {
      console.error("OMR Scan AI Error:", error);
      res.status(500).json({ error: error.message || "An error occurred during AI OMR scan." });
    }
  });

  // AI Teacher Document Vision Scanner Endpoint
  app.post("/api/scan-teacher-doc", async (req, res) => {
    try {
      const { image, docType } = req.body;
      if (!image) {
        return res.status(400).json({ error: "No document image provided." });
      }

      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({ error: "Gemini API key is not configured." });
      }

      const ai = new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          }
        }
      });

      let base64Data = image;
      let mimeType = "image/jpeg";
      if (image.includes("base64,")) {
        const parts = image.split("base64,");
        mimeType = image.split(";")[0].replace("data:", "") || "image/jpeg";
        base64Data = parts[1];
      }

      const response = await ai.models.generateContent({
        model: "gemini-3.7-flash",
        contents: [
          {
            inlineData: {
              mimeType: mimeType,
              data: base64Data
            }
          },
          {
            text: `You are an expert document OCR engine for Sindh Education & Literacy Department teachers in Pakistan.
Analyze this official document image (Type: ${docType || 'Teacher Document'}).
Carefully scan and extract all available teacher profile fields.

Fields to extract:
- name: Teacher's full name (e.g. "Abdul Sattar Kalhoro")
- fatherName: Father's or Spouse's Name (e.g. "Muhammad Usman")
- cnic: CNIC Number in format XXXXX-XXXXXXX-X
- personalNo: 8-digit Personal Number / Employee ID (e.g. "10482910")
- designation: Official Designation (e.g. "Headmaster", "PST", "JEST", "EST", "SLT", "PET", "Junior Clerk", "Naib Qasid")
- bpsGrade: Pay grade integer number (e.g. 14, 15, 16, 17)
- mobile: Contact / Phone / WhatsApp number
- email: Email address if present
- qualification: Academic or professional degrees (e.g. "M.Sc Physics, B.Ed")
- joiningDate: Date of appointment or joining in YYYY-MM-DD
- currentSchoolJoiningDate: Date of joining current school in YYYY-MM-DD
- address: District or residential address

Return ONLY a valid raw JSON object (no markdown, no formatting codeblocks):
{
  "name": "...",
  "fatherName": "...",
  "cnic": "...",
  "personalNo": "...",
  "designation": "...",
  "bpsGrade": 14,
  "mobile": "...",
  "email": "...",
  "qualification": "...",
  "joiningDate": "...",
  "currentSchoolJoiningDate": "...",
  "address": "..."
}`
          }
        ],
        config: {
          systemInstruction: "You are an AI document reader for teacher credentials. Output strictly JSON without markdown."
        }
      });

      const rawText = response.text ? response.text.trim() : '{}';
      let parsed: any = {};
      try {
        parsed = JSON.parse(rawText);
      } catch (e) {
        parsed = parseAiJsonResponse(rawText) || {};
      }

      // Format CNIC if present
      if (parsed.cnic) {
        const cleanDigits = parsed.cnic.replace(/\D/g, '');
        if (cleanDigits.length === 13) {
          parsed.cnic = `${cleanDigits.substring(0, 5)}-${cleanDigits.substring(5, 12)}-${cleanDigits.substring(12)}`;
        }
      }

      res.json({ success: true, text: rawText, data: parsed });
    } catch (error: any) {
      console.error("Teacher Doc Scan Error:", error);
      res.status(500).json({ error: error.message || "An error occurred during document scan." });
    }
  });

  // Helper function to extract and parse JSON safely from AI output
  function parseAiJsonResponse(text: string) {
    if (!text) return null;
    let cleaned = text.trim();
    // Remove markdown code fences
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
    
    // Direct parse attempt
    try {
      return JSON.parse(cleaned);
    } catch (e) {
      // Ignore
    }

    // Try finding outer JSON braces
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
      const candidate = cleaned.substring(firstBrace, lastBrace + 1);
      try {
        return JSON.parse(candidate);
      } catch (e2) {
        // Fix unescaped control characters
        try {
          const sanitized = candidate
            .replace(/[\u0000-\u001F\u007F-\u009F]/g, " ")
            .replace(/\\'/g, "'");
          return JSON.parse(sanitized);
        } catch (e3) {
          // Ignore
        }
      }
    }
    return null;
  }

  // AI Direct Text / Paragraph Translation Endpoint (Sindhi, Urdu, English)
  app.post("/api/translate-text", async (req, res) => {
    try {
      const { text, targetLang, sourceLang } = req.body;
      if (!text || !text.trim()) {
        return res.status(400).json({ error: "No text provided for translation." });
      }

      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({ error: "Gemini API key is not configured." });
      }

      const targetLangName =
        targetLang === 'sd'
          ? 'Sindhi (سنڌي - Official Sindh Education Department vocabulary & proper RTL grammar)'
          : targetLang === 'ur'
          ? 'Urdu (اردو - Official formal administrative correspondence vocabulary)'
          : 'Formal English (Administrative School Official Correspondence)';

      const ai = new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          }
        }
      });

      let response;
      const promptText = `You are an expert official educational translator for the School Education & Literacy Department (SELD), Government of Sindh, Pakistan.
Translate the following entire school text/letter body completely into ${targetLangName}.

STRICT RULES:
1. Translate EVERY single sentence and paragraph. Do NOT omit, summarize, shorten, or leave any words untranslated.
2. Maintain all original paragraph breaks (double newlines \\n\\n).
3. Use formal, authentic administrative terminology suitable for official Sindh school communication (e.g. سنڌي: موضوع، گذارش آهي ته، نهايت ادب سان عرض آهي ته، رخصت، غير حاضري، درسي ڪتاب، فرنيچر، ايس ايم سي، هيڊماستر، سرڪاري ڊيوٽي; اردو: موضوع، گزارش ہے کہ، مودبانہ التماس، چھٹی، غیر حاضری، درسی کتب، فرنیچر، ایس ایم سی، ہیڈ ماسٹر).
4. Preserve personal names (e.g. Abdul Ghafoor Samejo, Iqbal Ahmed Samejo), figures, percentages, dates, and reference numbers intact.
5. Return ONLY the translated text without any explanation, disclaimer, or markdown backticks.

TEXT TO TRANSLATE:
${text}`;

      try {
        response = await ai.models.generateContent({
          model: "gemini-3.7-flash",
          contents: promptText,
          config: {
            systemInstruction: "You are a professional educational document translator for Sindh, Pakistan. Output strictly the direct translation without extra commentary."
          }
        });
      } catch (mErr) {
        response = await ai.models.generateContent({
          model: "gemini-flash-latest",
          contents: promptText
        });
      }

      const translatedText = response.text ? response.text.trim() : text;
      res.json({ success: true, translatedText });
    } catch (error: any) {
      console.error("Text Translation Error:", error);
      res.status(500).json({ error: error.message || "An error occurred during text translation." });
    }
  });

  // AI Full Office Letter Translation Endpoint (Sindhi, Urdu, English)
  app.post("/api/translate-letter", async (req, res) => {
    try {
      const { letter, targetLang, sourceLang } = req.body;
      if (!letter) {
        return res.status(400).json({ error: "No letter data provided for translation." });
      }

      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({ error: "Gemini API key is not configured." });
      }

      const targetLangName =
        targetLang === 'sd'
          ? 'Sindhi (سنڌي - Standard official Sindh Education Department script & vocabulary)'
          : targetLang === 'ur'
          ? 'Urdu (اردو - Standard official formal government correspondence script & vocabulary)'
          : 'Formal English (Official administrative school correspondence)';

      const ai = new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          }
        }
      });

      const promptPayload = {
        subject: letter.subject || '',
        content: letter.content || '',
        addressedToTitle: letter.addressedToTitle || '',
        addressedToName: letter.addressedToName || '',
        addressedToAddress: letter.addressedToAddress || '',
        copiesTo: Array.isArray(letter.copiesTo) ? letter.copiesTo : [],
        signatoryDesignation: letter.signatoryDesignation || ''
      };

      const systemPrompt = `You are an expert bilingual official translator for the Sindh School Education & Literacy Department (SELD), Government of Sindh, Pakistan.
Your mission is to translate the ENTIRE official school/HM letter completely into ${targetLangName}.

CRITICAL TRANSLATION REQUIREMENTS:
1. Translate EVERY SINGLE FIELD thoroughly without leaving any English words untranslated:
   - "subject": Translate the entire subject line (e.g. "REQUEST FOR PROVISION OF NECESSARY CLASSROOM FURNITURE AND DUAL DESKS" -> "اسڪول ۾ ٻارن جي ويهڻ لاءِ ضروري ڪلاس روم فرنيچر ۽ بينچن (Dual Desks) جي فوري فراهمي بابت عرض." in Sindhi / "اسکول میں طلباء کے لیے ضروری کلاس روم فرنیچر اور ڈوئل ڈیسکس کی فراہمی کی درخواست۔" in Urdu).
   - "content": Translate ALL paragraphs of the body content completely. Do NOT truncate, summarize, or leave any sentences untranslated. Preserve double newlines (\\n\\n) between paragraphs.
   - "addressedToTitle": Translate recipient designation/title (e.g. "The Taluka Education Officer (E,S&HS)" -> "محترم تعلقا ايجوڪيشن آفيسر (ايليمينٽري، سيڪنڊري ۽ هائير سيڪنڊري)" / "جناب تعلقہ ایجوکیشن آفیسر (ایلیمنٹری، سیکنڈری و ہائیر سیکنڈری)").
   - "addressedToName": Translate recipient office/institution name (e.g. "Taluka Education Department Office" -> "تعلقا ايجوڪيشن آفيس ڏاهلي" / "دفتر تعلقہ ایجوکیشن آفیسر، تعلقہ ڈاھلی").
   - "addressedToAddress": Translate recipient address/district (e.g. "Taluka Dahli, District Tharparkar, Govt. of Sindh" -> "تعلقو ڏاهلي، ضلعو ٿرپارڪر، حڪومت سنڌ" / "تعلقہ ڈاھلی، ضلع تھرپارکر، حکومت سندھ").
   - "copiesTo": Translate every Carbon Copy (CC) item in the array completely (e.g. "The District Education Officer (E,S&HS) Tharparkar @ Mithi for favor of kind information." -> "محترم ڊسٽرڪٽ ايجوڪيشن آفيسر (E,S&HS) ٿرپارڪر مٺي، ڄاڻ ۽ مهرباني لاءِ پيش." / "محترم ڈسٹرکٹ ایجوکیشن آفیسر (E,S&HS) تھرپارکر بمقام مٹھی، برائے معلومات و ضروری کارروائی۔", "Office File Copy." -> "آفيس رڪارڊ / ماسٽر فائل ڪاپي.").
   - "signatoryDesignation": Translate signatory title (e.g. "HEAD MASTER" -> "هيڊماستر" in Sindhi, "ہیڈ ماسٹر" in Urdu).
2. Use authentic, prestigious government vocabulary for Sindh Education official communications.
3. Preserve personal names (e.g. Abdul Ghafoor Samejo, Iqbal Ahmed Samejo), reference numbers, dates, and numbers accurately.
4. Output must be a valid JSON object matching the input structure.`;

      let response;
      try {
        response = await ai.models.generateContent({
          model: "gemini-3.7-flash",
          contents: [
            {
              text: `${systemPrompt}\n\nINPUT LETTER JSON:\n${JSON.stringify(promptPayload, null, 2)}`
            }
          ],
          config: {
            responseMimeType: "application/json",
            systemInstruction: systemPrompt
          }
        });
      } catch (err1) {
        try {
          response = await ai.models.generateContent({
            model: "gemini-flash-latest",
            contents: [
              {
                text: `${systemPrompt}\n\nINPUT LETTER JSON:\n${JSON.stringify(promptPayload, null, 2)}`
              }
            ],
            config: {
              responseMimeType: "application/json"
            }
          });
        } catch (err2) {
          response = await ai.models.generateContent({
            model: "gemini-3.7-flash",
            contents: `${systemPrompt}\n\nINPUT LETTER JSON:\n${JSON.stringify(promptPayload, null, 2)}\n\nRespond with raw JSON only.`
          });
        }
      }

      const rawText = response.text ? response.text.trim() : '{}';
      const parsed = parseAiJsonResponse(rawText);

      if (parsed && (parsed.subject || parsed.content)) {
        res.json({
          success: true,
          translatedLetter: {
            subject: parsed.subject || letter.subject,
            content: parsed.content || letter.content,
            addressedToTitle: parsed.addressedToTitle || letter.addressedToTitle,
            addressedToName: parsed.addressedToName || letter.addressedToName,
            addressedToAddress: parsed.addressedToAddress || letter.addressedToAddress,
            copiesTo: Array.isArray(parsed.copiesTo) && parsed.copiesTo.length > 0
              ? parsed.copiesTo
              : letter.copiesTo,
            signatoryDesignation:
              parsed.signatoryDesignation ||
              (targetLang === 'sd' ? 'هيڊماستر' : targetLang === 'ur' ? 'ہیڈ ماسٹر' : 'HEAD MASTER')
          }
        });
      } else {
        // Fallback: direct content translation
        console.warn("Could not parse direct JSON from model, translating content directly...", rawText);
        
        try {
          const directContentResponse = await ai.models.generateContent({
            model: "gemini-3.7-flash",
            contents: `Translate this entire letter body into ${targetLangName}. Return only the translated text:\n\n${letter.content || ''}`
          });
          const directSubjectResponse = await ai.models.generateContent({
            model: "gemini-3.7-flash",
            contents: `Translate this letter subject into ${targetLangName}. Return only the translated subject:\n\n${letter.subject || ''}`
          });

          res.json({
            success: true,
            translatedLetter: {
              subject: directSubjectResponse.text?.trim() || letter.subject,
              content: directContentResponse.text?.trim() || letter.content,
              addressedToTitle: letter.addressedToTitle,
              addressedToName: letter.addressedToName,
              addressedToAddress: letter.addressedToAddress,
              copiesTo: letter.copiesTo,
              signatoryDesignation:
                targetLang === 'sd' ? 'هيڊماستر' : targetLang === 'ur' ? 'ہیڈ ماسٹر' : 'Head Master'
            }
          });
        } catch (innerErr) {
          res.json({
            success: false,
            error: "Could not parse translation JSON",
            rawText
          });
        }
      }
    } catch (error: any) {
      console.error("Letter Translation Error:", error);
      res.status(500).json({ error: error.message || "An error occurred during letter translation." });
    }
  });

  // AI QR Code & Barcode Vision Decoder Endpoint
  app.post("/api/scan-qr-barcode", async (req, res) => {
    try {
      const { image } = req.body;
      if (!image) {
        return res.status(400).json({ error: "No barcode or QR image provided." });
      }

      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({ error: "Gemini API key is not configured." });
      }

      const ai = new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          }
        }
      });

      let base64Data = image;
      let mimeType = "image/jpeg";
      if (image.includes("base64,")) {
        const parts = image.split("base64,");
        mimeType = image.split(";")[0].replace("data:", "") || "image/jpeg";
        base64Data = parts[1];
      }

      const response = await ai.models.generateContent({
        model: "gemini-3.7-flash",
        contents: [
          {
            inlineData: {
              mimeType: mimeType,
              data: base64Data
            }
          },
          {
            text: `Analyze this image containing a QR Code, Barcode (Code 128, EAN, UPC, Code 39, DataMatrix, PDF417), or official document tag (e.g. Sindh School Student Card, Teacher Personal ID, BISP Slip, SLC Certificate QR).
Identify and decode ALL QR codes or barcodes visible in the image.

Return strictly a JSON object with:
{
  "scannedText": "exact value decoded from the QR code or Barcode",
  "codeType": "QR_CODE | BARCODE_CODE128 | BARCODE_EAN13 | DATA_MATRIX | UNKNOWN",
  "description": "Brief description of what this code represents (e.g. Student GR No 1042, Teacher ID, BISP Slip, Website URL)",
  "confidence": "High | Medium | Low"
}
Return ONLY raw JSON, no markdown formatting blocks.`
          }
        ],
        config: {
          systemInstruction: "You are an AI Barcode & QR Code decoder. Output raw JSON strictly."
        }
      });

      res.json({ text: response.text });
    } catch (error: any) {
      console.error("QR/Barcode AI Decode Error:", error);
      res.status(500).json({ error: error.message || "An error occurred during AI QR scan." });
    }
  });

  // Google Links & Web Page Data Reader Proxy Endpoint
  app.post("/api/fetch-web-content", async (req, res) => {
    try {
      const { url } = req.body;
      if (!url) {
        return res.status(400).json({ error: "URL is required" });
      }

      let targetUrl = url.trim();
      if (!targetUrl.startsWith("http://") && !targetUrl.startsWith("https://")) {
        targetUrl = "https://" + targetUrl;
      }

      // Convert Google Docs / Sheets / Forms / Drive share links to embeddable preview URLs
      if (targetUrl.includes("docs.google.com/document/d/")) {
        if (!targetUrl.includes("/preview") && !targetUrl.includes("/pub")) {
          targetUrl = targetUrl.replace(/\/edit.*$/, "/preview").replace(/\/view.*$/, "/preview");
        }
      } else if (targetUrl.includes("docs.google.com/spreadsheets/d/")) {
        if (!targetUrl.includes("/pubhtml") && !targetUrl.includes("/preview")) {
          targetUrl = targetUrl.replace(/\/edit.*$/, "/preview").replace(/\/view.*$/, "/preview");
        }
      } else if (targetUrl.includes("docs.google.com/forms/d/")) {
        if (!targetUrl.includes("embedded=true")) {
          targetUrl += (targetUrl.includes("?") ? "&" : "?") + "embedded=true";
        }
      } else if (targetUrl.includes("drive.google.com/file/d/")) {
        targetUrl = targetUrl.replace(/\/view.*$/, "/preview");
      }

      // Try fetching HTML content directly for text reading & search indexing
      try {
        const fetchRes = await fetch(targetUrl, {
          headers: {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.9,ur;q=0.8"
          }
        });

        const htmlText = await fetchRes.text();

        // Extract Title from HTML
        let titleMatch = htmlText.match(/<title[^>]*>([^<]+)<\/title>/i);
        let pageTitle = titleMatch ? titleMatch[1].trim() : targetUrl;

        // Extract Meta Description
        let descMatch = htmlText.match(/<meta[^>]*name=["']description["'][^>]*content=["']([^"']+)["']/i);
        let metaDescription = descMatch ? descMatch[1] : "";

        // Clean body text preview (remove scripts, styles, html tags)
        let cleanedBody = htmlText
          .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, ' ')
          .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, ' ')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();

        let excerpt = cleanedBody.substring(0, 1200);

        return res.json({
          url: targetUrl,
          embedUrl: targetUrl,
          title: pageTitle,
          metaDescription,
          excerpt,
          canEmbed: true
        });
      } catch (fetchError: any) {
        // Fallback if direct fetch fails
        return res.json({
          url: targetUrl,
          embedUrl: targetUrl,
          title: targetUrl,
          metaDescription: "Embedded Web Link",
          excerpt: "",
          canEmbed: true
        });
      }
    } catch (error: any) {
      console.error("Web Content Proxy Error:", error);
      res.status(500).json({ error: error.message || "Failed to fetch web content" });
    }
  });

  // ============================================================================
  // POWERFUL MULTIMODAL AI ASSISTANT + EXACT TEMPLATE FILLER + UPPER-OFFICE SCANNER
  // Powered by @google/genai Interactions API (gemini-4-hydrogen)
  // ============================================================================

  app.post("/api/ai-assistant", async (req, res) => {
    try {
      const { prompt, history, attachments, schoolContext } = req.body || {};
      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({ error: "Gemini API key is not configured on the server." });
      }
      if (!prompt && (!Array.isArray(attachments) || attachments.length === 0)) {
        return res.status(400).json({ error: "Please type a question or attach an image/document." });
      }

      const ai = getInteractionAiClient();
      const inputBlocks: any[] = [];
      const extractedDocTexts: string[] = [];

      if (Array.isArray(attachments)) {
        for (const att of attachments.slice(0, 5)) {
          const fileName = String(att?.name || "attachment");
          const mimeType = String(att?.mimeType || "").toLowerCase();
          const base64Data = String(att?.base64Data || "");
          if (!base64Data) continue;

          if (mimeType.startsWith("image/")) {
            inputBlocks.push({
              type: "image",
              mime_type: mimeType,
              data: base64Data
            });
          } else if (mimeType === "application/pdf" || fileName.toLowerCase().endsWith(".pdf")) {
            inputBlocks.push({
              type: "document",
              mime_type: "application/pdf",
              data: base64Data
            });
          } else if (fileName.toLowerCase().endsWith(".xlsx")) {
            const inspected = await inspectExcelTemplate(base64Data);
            extractedDocTexts.push(`--- ATTACHED EXCEL TEMPLATE (${fileName}) ---\n${inspected.summaryText}`);
          } else if (fileName.toLowerCase().endsWith(".xls") || fileName.toLowerCase().endsWith(".csv")) {
            const wb = XLSX.read(Buffer.from(base64Data, "base64"), { type: "buffer" });
            const sheetTexts = wb.SheetNames.map(n => `Sheet "${n}":\n${XLSX.utils.sheet_to_csv(wb.Sheets[n])}`);
            extractedDocTexts.push(`--- ATTACHED SPREADSHEET (${fileName}) ---\n${sheetTexts.join("\n\n").slice(0, 45000)}`);
          } else if (fileName.toLowerCase().endsWith(".docx")) {
            const inspected = inspectWordTemplate(base64Data);
            extractedDocTexts.push(`--- ATTACHED WORD DOCUMENT (${fileName}) ---\n${inspected.summaryText}`);
          } else {
            const rawText = Buffer.from(base64Data, "base64").toString("utf8").slice(0, 25000);
            extractedDocTexts.push(`--- ATTACHED FILE (${fileName}) ---\n${rawText}`);
          }
        }
      }

      const contextBlock = schoolContext
        ? `\nLIVE SCHOOL DATABASE SNAPSHOT (Use ONLY these exact verified figures — never invent data):\n${JSON.stringify(schoolContext).slice(0, 65000)}\n`
        : "";

      const historyBlock =
        Array.isArray(history) && history.length > 0
          ? `\nRECENT CONVERSATION:\n${history
              .slice(-8)
              .map((h: any) => `${h.role === "user" ? "User" : "Assistant"}: ${String(h.content || "").slice(0, 1200)}`)
              .join("\n")}\n`
          : "";

      const combinedPrompt = [
        contextBlock,
        extractedDocTexts.length > 0 ? extractedDocTexts.join("\n\n") : "",
        historyBlock,
        `USER REQUEST:\n${String(prompt || "Analyze the attached picture/document and advise based on live school records.")}`
      ]
        .filter(Boolean)
        .join("\n\n");

      inputBlocks.push({ type: "text", text: combinedPrompt });

      const interaction = await ai.interactions.create({
        model: "gemini-4-hydrogen",
        input: inputBlocks,
        system_instruction: `You are the Chief Administrative AI Assistant for GBELS AGSPM (Govt. Boys Elementary Lower Secondary School), District Umerkot, Sindh Education & Literacy Department (SELD).
Rules:
1. Answer using ONLY the real live school data provided in the database snapshot and any attached images, PDFs, Word (.docx), or Excel (.xlsx) files. Never fabricate or guess statistics.
2. Support English, Sindhi (سنڌي), Urdu (اردو), and Roman Urdu seamlessly according to the user's question language.
3. If the user attaches a DEO/TEO/Director proforma, circular, or picture asking what data goes where, map exact school figures clearly and remind them they can also click "Auto-Fill Uploaded Template (.xlsx / .docx)" to download the exact filled original file without altering formatting.
4. Keep responses crisp, structured (tables/bullet lists), accurate, and ready for official Sindh Education use.`,
        store: false
      });

      const answer = interaction.output_text ?? "";
      return res.json({ text: answer });
    } catch (error: any) {
      console.error("AI Assistant Error:", error);
      return res.status(500).json({ error: error?.message || "Failed to process multimodal AI request." });
    }
  });

  app.post("/api/ai-fill-template", async (req, res) => {
    try {
      const { fileName, base64Data, userPrompt, schoolContext } = req.body || {};
      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({ error: "Gemini API key is not configured on the server." });
      }
      if (!fileName || !base64Data) {
        return res.status(400).json({ error: "Template file (.xlsx or .docx) is required." });
      }

      const lowerName = String(fileName).toLowerCase();
      const isExcel = lowerName.endsWith(".xlsx");
      const isWord = lowerName.endsWith(".docx");

      if (!isExcel && !isWord) {
        return res.status(400).json({
          error: "Only .xlsx (Excel) and .docx (Word) templates can be modified in-place with original formatting preserved."
        });
      }

      const ai = getInteractionAiClient();
      const contextStr = JSON.stringify(schoolContext || {}).slice(0, 75000);

      if (isExcel) {
        const inspected = await inspectExcelTemplate(base64Data);
        const promptText = `You are filling an official DEO / TEO / Director Education Excel (.xlsx) template WITHOUT modifying headers, formulas, borders, or layout.
Below is the exact coordinate structure of the uploaded workbook "${fileName}":
${inspected.summaryText}

LIVE VERIFIED SCHOOL DATABASE:
${contextStr}

USER INSTRUCTION:
${String(userPrompt || "Fill all matching school details, staff data, enrollment counts, and student rows into the appropriate empty/placeholder cells using the exact school data.")}

STRICT RULES:
- Return ONLY cells that should be filled with exact verified data from LIVE VERIFIED SCHOOL DATABASE.
- NEVER overwrite existing column headers, section titles, serial labels, or any cell marked (LOCKED_FORMULA).
- For class-wise tables (e.g. Kachi, Class 1..8, Boys, Girls, Total), fill exact counts from studentSummary.byClass.
- For staff tables, fill exact Teacher roster fields (Name, Father Name, Designation, BPS, Personal No, CNIC, Mobile, Qualification, Joining Date).
- For student tables, fill exact Student rows (GR No, Name, Father Name, Caste, Class, DOB, B-Form, Father CNIC, Guardian Phone).
- Leave cells untouched if no matching data exists (do not invent dummy values).`;

        const interaction = await ai.interactions.create({
          model: "gemini-4-hydrogen",
          input: promptText,
          system_instruction: "Return structured JSON containing exact Excel cell updates only for target fillable cells.",
          store: false,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: {
                notes: { type: "string" },
                fills: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      sheetName: { type: "string" },
                      cellAddress: { type: "string" },
                      value: { type: "string" },
                      reason: { type: "string" }
                    },
                    required: ["sheetName", "cellAddress", "value"]
                  }
                }
              },
              required: ["notes", "fills"]
            }
          }
        });

        const parsed = parseJsonSafely<{ notes?: string; fills?: any[] }>(interaction.output_text);
        if (!parsed || !Array.isArray(parsed.fills)) {
          return res.status(502).json({ error: "AI could not parse template fill coordinates. Please describe what data to fill." });
        }

        const result = await fillExcelTemplateInPlace(base64Data, parsed.fills);
        const outFileName = fileName.replace(/\.xlsx$/i, "") + "_FILLED.xlsx";
        return res.json({
          ok: true,
          fileType: "xlsx",
          fileName: outFileName,
          mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          filledBase64: result.filledBase64,
          appliedCount: result.appliedCount,
          skippedCount: result.skippedCount,
          appliedSummary: result.appliedSummary.slice(0, 40),
          notes: parsed.notes || `Populated ${result.appliedCount} cell(s) in exact original Excel layout.`
        });
      } else {
        const inspected = inspectWordTemplate(base64Data);
        const promptText = `You are filling an official DEO / TEO / Director Education Word (.docx) template WITHOUT changing the document layout, tables, logos, or fonts.
Below are the exact Paragraph (P|...) and Table Cell (T|...) slots in "${fileName}":
${inspected.summaryText}

LIVE VERIFIED SCHOOL DATABASE:
${contextStr}

USER INSTRUCTION:
${String(userPrompt || "Fill all blank/underscored/placeholder fields and table cells in this Word proforma using the exact verified school data.")}

STRICT RULES:
- Only return Slot IDs that exist in the list above and need to be populated or completed.
- If a paragraph has a label + blank placeholders like "Name of School: _______________" or "SEMIS Code: ______", return the COMPLETE updated line text preserving the label, e.g. "Name of School: GBELS AGSPM SAMEJO" (replacing only the underscores/blanks with the exact data!).
- If a table has a label in column 0 and "[EMPTY]" in column 1, ONLY update the "[EMPTY]" cell's Slot ID (T|...) with the exact value—never overwrite the label cell!
- Leave non-matching fields unchanged.`;

        const interaction = await ai.interactions.create({
          model: "gemini-4-hydrogen",
          input: promptText,
          system_instruction: "Return structured JSON containing exact Word document slot updates preserving all labels and table headers.",
          store: false,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: {
                notes: { type: "string" },
                fills: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      slotId: { type: "string" },
                      newText: { type: "string" },
                      reason: { type: "string" }
                    },
                    required: ["slotId", "newText"]
                  }
                }
              },
              required: ["notes", "fills"]
            }
          }
        });

        const parsed = parseJsonSafely<{ notes?: string; fills?: any[] }>(interaction.output_text);
        if (!parsed || !Array.isArray(parsed.fills)) {
          return res.status(502).json({ error: "AI could not parse Word template slots. Please try again with instructions." });
        }

        const result = fillWordTemplateInPlace(base64Data, parsed.fills);
        const outFileName = fileName.replace(/\.docx$/i, "") + "_FILLED.docx";
        return res.json({
          ok: true,
          fileType: "docx",
          fileName: outFileName,
          mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          filledBase64: result.filledBase64,
          appliedCount: result.appliedCount,
          skippedCount: result.skippedCount,
          appliedSummary: result.appliedSummary.slice(0, 40),
          notes: parsed.notes || `Populated ${result.appliedCount} field(s)/cell(s) in exact original Word template.`
        });
      }
    } catch (error: any) {
      console.error("AI Template Fill Error:", error);
      return res.status(500).json({ error: error?.message || "Failed to auto-fill template." });
    }
  });

  app.post("/api/scan-upper-office-doc", async (req, res) => {
    try {
      const { fileName, mimeType, base64Data, pages, targetModuleHint, customNotes } = req.body || {};
      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({ error: "Gemini API key is not configured on the server." });
      }
      const pageList: Array<{ fileName?: string; mimeType?: string; base64Data: string }> =
        Array.isArray(pages) && pages.length > 0
          ? pages.filter((p: any) => p && typeof p.base64Data === "string" && p.base64Data.length > 0)
          : base64Data
          ? [{ fileName, mimeType, base64Data }]
          : [];

      if (pageList.length === 0) {
        return res.status(400).json({ error: "Document image, PDF, Word, or Excel file is required." });
      }

      const ai = getInteractionAiClient();
      const inputBlocks: any[] = [];
      const extractedSegments: string[] = [];

      for (let i = 0; i < pageList.length; i++) {
        const pg = pageList[i];
        const lowerName = String(pg.fileName || fileName || `page_${i + 1}`).toLowerCase();
        const cleanMime = String(pg.mimeType || mimeType || "").toLowerCase();

        if (cleanMime.startsWith("image/")) {
          inputBlocks.push({ type: "image", mime_type: cleanMime, data: pg.base64Data });
        } else if (cleanMime === "application/pdf" || lowerName.endsWith(".pdf")) {
          inputBlocks.push({ type: "document", mime_type: "application/pdf", data: pg.base64Data });
        } else if (lowerName.endsWith(".xlsx")) {
          const inspected = await inspectExcelTemplate(pg.base64Data);
          extractedSegments.push(inspected.summaryText);
        } else if (lowerName.endsWith(".xls") || lowerName.endsWith(".csv")) {
          const wb = XLSX.read(Buffer.from(pg.base64Data, "base64"), { type: "buffer" });
          extractedSegments.push(
            wb.SheetNames.map(n => `Sheet ${n}:\n${XLSX.utils.sheet_to_csv(wb.Sheets[n])}`).join("\n\n").slice(0, 45000)
          );
        } else if (lowerName.endsWith(".docx")) {
          const inspected = inspectWordTemplate(pg.base64Data);
          extractedSegments.push(inspected.summaryText);
        } else {
          extractedSegments.push(Buffer.from(pg.base64Data, "base64").toString("utf8").slice(0, 35000));
        }
      }

      const textExtraction = extractedSegments.filter(Boolean).join("\n\n---\n\n").slice(0, 50000);
      const hintInstruction =
        targetModuleHint && targetModuleHint !== "digital_archive"
          ? `PRIORITY FOCUS: User chose module "${targetModuleHint}". Extract ALL matching rows for "${targetModuleHint}" with 100% accuracy and keep unrelated arrays empty.`
          : `Auto-detect the best matching school module and extract complete records.`;

      const promptText = `Fast & Exact Scan of official Upper Office document(s) (DEO / TEO / Director / SELD) from "${fileName || "scan"}" (${pageList.length} file/page).
${textExtraction ? `\nDOCUMENT CONTENT:\n${textExtraction}\n` : ""}
${hintInstruction}
${customNotes ? `\nInstruction: ${customNotes}\n` : ""}

Extract exact metadata + matching structured records:
- holidays (date YYYY-MM-DD, title, sindhiTitle, category: "Gazetted Public Holiday"|"Sindh Provincial Holiday"|"Educational Closure"|"Religious Holiday"|"Local / School Holiday", details, notificationRef) — if document mentions a vacation date range (e.g. from X to Y), include every date or start & end dates accurately.
- outwardLetters (dispatchDate YYYY-MM-DD, subject, recipient, category, referenceNo, remarks)
- students (grNo, name, fatherName, casteSurname, gender "Male"|"Female", currentClass, dob YYYY-MM-DD, bFormNo, fatherCnic, guardianPhone, address)
- teachers (personalNo, name, fatherName, designation, bpsGrade integer, cnic, mobile, qualification, joiningDate YYYY-MM-DD)
- timetableRows (periodLabel, timeLabel, monday, tuesday, wednesday, thursday, friday, saturday)
- textbooks (bookName, subjectOrCategory, classLevel, totalStock integer)
- estimateItems (itemName, itemDetails, quantity number, unit, unitPrice number, remarks)
- questions (questionText, subject, classLevel, questionType "mcq"|"short"|"long", options array, correctAnswer)

Pick recommendedModule from:
"holidays" | "outward_letters" | "digital_archive" | "students" | "teachers" | "timetables" | "textbooks" | "estimates" | "questions".`;

      inputBlocks.push({ type: "text", text: promptText });

      const interaction = await ai.interactions.create({
        model: "gemini-4-hydrogen",
        input: inputBlocks,
        system_instruction: "You are a fast, exact Sindh Education Department Document OCR & Data Extractor. Transcribe exact numbers, dates, names, GR/CNIC/phone/letter numbers with zero fabrication.",
        generation_config: {
          thinking_level: "minimal",
          temperature: 0.1
        },
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              documentTitle: { type: "string" },
              officeSource: { type: "string" },
              letterNo: { type: "string" },
              issueDate: { type: "string" },
              subject: { type: "string" },
              summary: { type: "string" },
              fullExtractedText: { type: "string" },
              recommendedModule: { type: "string" },
              holidays: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    date: { type: "string" },
                    title: { type: "string" },
                    sindhiTitle: { type: "string" },
                    category: { type: "string" },
                    notificationRef: { type: "string" },
                    details: { type: "string" }
                  }
                }
              },
              outwardLetters: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    dispatchDate: { type: "string" },
                    subject: { type: "string" },
                    recipient: { type: "string" },
                    category: { type: "string" },
                    referenceNo: { type: "string" },
                    remarks: { type: "string" }
                  }
                }
              },
              students: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    grNo: { type: "string" },
                    name: { type: "string" },
                    fatherName: { type: "string" },
                    casteSurname: { type: "string" },
                    gender: { type: "string" },
                    currentClass: { type: "string" },
                    dob: { type: "string" },
                    bFormNo: { type: "string" },
                    fatherCnic: { type: "string" },
                    guardianPhone: { type: "string" },
                    address: { type: "string" }
                  }
                }
              },
              teachers: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    personalNo: { type: "string" },
                    name: { type: "string" },
                    fatherName: { type: "string" },
                    designation: { type: "string" },
                    bpsGrade: { type: "number" },
                    cnic: { type: "string" },
                    mobile: { type: "string" },
                    qualification: { type: "string" },
                    joiningDate: { type: "string" }
                  }
                }
              },
              timetableRows: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    periodLabel: { type: "string" },
                    timeLabel: { type: "string" },
                    monday: { type: "string" },
                    tuesday: { type: "string" },
                    wednesday: { type: "string" },
                    thursday: { type: "string" },
                    friday: { type: "string" },
                    saturday: { type: "string" }
                  }
                }
              },
              textbooks: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    bookName: { type: "string" },
                    subjectOrCategory: { type: "string" },
                    classLevel: { type: "string" },
                    totalStock: { type: "number" }
                  }
                }
              },
              estimateItems: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    itemName: { type: "string" },
                    itemDetails: { type: "string" },
                    quantity: { type: "number" },
                    unit: { type: "string" },
                    unitPrice: { type: "number" },
                    remarks: { type: "string" }
                  }
                }
              },
              questions: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    questionText: { type: "string" },
                    subject: { type: "string" },
                    classLevel: { type: "string" },
                    questionType: { type: "string" },
                    options: { type: "array", items: { type: "string" } },
                    correctAnswer: { type: "string" }
                  }
                }
              }
            },
            required: ["documentTitle", "officeSource", "subject", "summary", "recommendedModule"]
          }
        }
      });

      const parsed = parseJsonSafely(interaction.output_text);
      if (!parsed) {
        return res.status(502).json({ error: "Unable to structure the scanned document. Please try a clearer image/PDF." });
      }
      return res.json({ ok: true, data: parsed });
    } catch (error: any) {
      console.error("Upper Office Doc Scanner Error:", error);
      return res.status(500).json({ error: error?.message || "Failed to scan upper office document." });
    }
  });

  function normalizePakistanPhoneServer(raw: string): string {
    const cleaned = raw.replace(/[^\d+]/g, "");
    const digits = cleaned.replace(/\D/g, "");
    if (digits.length === 11 && digits.startsWith("03")) return `+92${digits.slice(1)}`;
    if (digits.length === 10 && digits.startsWith("3")) return `+92${digits}`;
    if (digits.length === 12 && digits.startsWith("923")) return `+${digits}`;
    if (digits.length >= 10 && cleaned.startsWith("+")) return `+${digits}`;
    return digits.length >= 10 ? `+${digits}` : "";
  }

  function resolveServerSmsProvider(
    customWebhookUrl?: string,
    bodySenderId?: string,
    preferredDispatchMode?: string
  ) {
    const forced = process.env.SMS_PROVIDER?.trim().toLowerCase() || "";
    const hasSmsGate = Boolean(process.env.SMSGATE_USERNAME?.trim() && process.env.SMSGATE_PASSWORD?.trim());
    const hasTextBee = Boolean(process.env.TEXTBEE_API_KEY?.trim());
    const hasVeevoTech = Boolean(process.env.VEEVOTECH_API_HASH?.trim());
    const hasTwilio = Boolean(process.env.TWILIO_ACCOUNT_SID?.trim() && process.env.TWILIO_AUTH_TOKEN?.trim());
    const hasEnvGateway = Boolean(process.env.SMS_GATEWAY_URL?.trim());
    const hasCustomWebhook = Boolean(customWebhookUrl?.trim());
    const preferSimOnly = preferredDispatchMode !== "branded_masking";

    let mode: "smsgate" | "textbee" | "veevotech" | "twilio" | "env_gateway" | "custom_webhook" | "none" = "none";

    if (forced === "smsgate" && hasSmsGate) mode = "smsgate";
    else if (forced === "textbee" && hasTextBee) mode = "textbee";
    else if (forced === "veevotech" && hasVeevoTech) mode = "veevotech";
    else if (forced === "twilio" && hasTwilio) mode = "twilio";
    else if (forced === "env_gateway" && hasEnvGateway) mode = "env_gateway";
    else if (preferSimOnly) {
      // School mobile SIM 03491434794 gateways take strict first priority
      if (hasSmsGate) mode = "smsgate";
      else if (hasTextBee) mode = "textbee";
      else if (hasCustomWebhook) mode = "custom_webhook";
      else if (hasEnvGateway) mode = "env_gateway";
      else if (hasVeevoTech) mode = "veevotech";
      else if (hasTwilio) mode = "twilio";
    } else {
      if (hasVeevoTech) mode = "veevotech";
      else if (hasTwilio) mode = "twilio";
      else if (hasSmsGate) mode = "smsgate";
      else if (hasTextBee) mode = "textbee";
      else if (hasEnvGateway) mode = "env_gateway";
      else if (hasCustomWebhook) mode = "custom_webhook";
    }

    const simNumber = process.env.SMS_SIM_NUMBER?.trim() || "03491434794";
    const senderId = preferSimOnly
      ? simNumber
      : process.env.SMS_SENDER_ID?.trim() ||
        (typeof bodySenderId === "string" && bodySenderId.trim() && bodySenderId.trim() !== "GBELS"
          ? bodySenderId.trim()
          : SCHOOL_SMS_BRAND_TAG);

    const parsedSlot = parseInt(process.env.SMS_SIM_SLOT || "1", 10);
    const simSlot = Number.isFinite(parsedSlot) && parsedSlot >= 1 && parsedSlot <= 2 ? parsedSlot : 1;

    const labelMap: Record<typeof mode, string> = {
      veevotech: "VeevoTech Pakistan (Branded Masking: GBELS AGSPM)",
      twilio: "Twilio Cloud SMS",
      smsgate: `School SIM ${simNumber} (Android SMSGate)`,
      textbee: `School SIM ${simNumber} (TextBee Android)`,
      env_gateway: `Custom Server SMS Gateway (${simNumber})`,
      custom_webhook: `Custom SIM Webhook (${simNumber})`,
      none: "Not Configured on Server"
    };

    return {
      configured: mode !== "none",
      mode,
      providerLabel: labelMap[mode],
      senderId,
      simNumber,
      simSlot,
      supportsBrandedMasking: mode === "veevotech" || mode === "twilio" || mode === "env_gateway"
    };
  }

  async function dispatchSmsBatch(params: {
    messages: Array<{ id: string; to: string; body: string }>;
    customWebhookUrl?: string;
    senderId?: string;
    preferredDispatchMode?: string;
    prependSenderInSimMode?: boolean;
  }) {
    const provider = resolveServerSmsProvider(
      params.customWebhookUrl,
      params.senderId,
      params.preferredDispatchMode
    );
    const sanitizedMessages = params.messages.slice(0, 120).map(item => ({
      id: String(item.id || ""),
      to: normalizePakistanPhoneServer(item.to || ""),
      rawTo: item.to,
      body: (item.body || "").trim()
    }));

    if (!provider.configured) {
      return {
        httpStatus: 200,
        payload: {
          success: false,
          providerConfigured: false,
          mode: provider.mode,
          providerLabel: provider.providerLabel,
          senderId: provider.senderId,
          simNumber: provider.simNumber,
          sentCount: 0,
          total: sanitizedMessages.length,
          error: "SIM 03491434794 gateway credentials are not configured on the server yet.",
          results: sanitizedMessages.map(m => ({
            id: m.id,
            ok: false,
            error: "SIM gateway credentials not configured"
          }))
        }
      };
    }

    const formatForSimIfNeeded = (body: string) => {
      if (
        (provider.mode === "smsgate" || provider.mode === "textbee" || provider.mode === "custom_webhook") &&
        params.prependSenderInSimMode !== false &&
        !body.toUpperCase().includes(SCHOOL_SMS_BRAND_TAG)
      ) {
        return `${SCHOOL_SMS_BRAND_TAG} (${provider.simNumber}):\n${body}`;
      }
      return body;
    };

    const results: Array<{ id: string; ok: boolean; status?: number; error?: string }> = [];

    if (provider.mode === "smsgate") {
      const user = process.env.SMSGATE_USERNAME!.trim();
      const pass = process.env.SMSGATE_PASSWORD!.trim();
      const deviceId = process.env.SMSGATE_DEVICE_ID?.trim();
      const basicAuth = "Basic " + Buffer.from(`${user}:${pass}`).toString("base64");

      for (const msg of sanitizedMessages) {
        if (!msg.to || !msg.body) {
          results.push({ id: msg.id, ok: false, error: "Invalid mobile number or empty message" });
          continue;
        }
        try {
          const gwRes = await fetch("https://api.sms-gate.app/3rdparty/v1/messages", {
            method: "POST",
            headers: {
              Authorization: basicAuth,
              "Content-Type": "application/json"
            },
            body: JSON.stringify({
              textMessage: { text: formatForSimIfNeeded(msg.body) },
              phoneNumbers: [msg.to],
              simNumber: provider.simSlot,
              ...(deviceId ? { deviceId } : {})
            }),
            signal: AbortSignal.timeout(15000)
          });
          if (gwRes.ok) {
            results.push({ id: msg.id, ok: true, status: gwRes.status });
          } else {
            const errJson = await gwRes.json().catch(() => null);
            results.push({
              id: msg.id,
              ok: false,
              status: gwRes.status,
              error: errJson?.message || `Android SMS Gateway error (${gwRes.status})`
            });
          }
        } catch (err: any) {
          results.push({ id: msg.id, ok: false, error: err?.message || "Android SMS Gateway unreachable" });
        }
      }
    } else if (provider.mode === "textbee") {
      const apiKey = process.env.TEXTBEE_API_KEY!.trim();
      const deviceId = process.env.TEXTBEE_DEVICE_ID?.trim();

      for (const msg of sanitizedMessages) {
        if (!msg.to || !msg.body) {
          results.push({ id: msg.id, ok: false, error: "Invalid mobile number or empty message" });
          continue;
        }
        try {
          const gwRes = await fetch("https://api.textbee.dev/api/v1/gateway/send-sms", {
            method: "POST",
            headers: {
              "x-api-key": apiKey,
              "Content-Type": "application/json"
            },
            body: JSON.stringify({
              recipients: [msg.to],
              message: formatForSimIfNeeded(msg.body),
              simSlotIndex: Math.max(0, provider.simSlot - 1),
              ...(deviceId ? { deviceId } : {})
            }),
            signal: AbortSignal.timeout(15000)
          });
          if (gwRes.ok) {
            results.push({ id: msg.id, ok: true, status: gwRes.status });
          } else {
            const errJson = await gwRes.json().catch(() => null);
            results.push({
              id: msg.id,
              ok: false,
              status: gwRes.status,
              error: errJson?.message || errJson?.error || `TextBee Gateway error (${gwRes.status})`
            });
          }
        } catch (err: any) {
          results.push({ id: msg.id, ok: false, error: err?.message || "TextBee API unreachable" });
        }
      }
    } else if (provider.mode === "veevotech") {
      const apiHash = process.env.VEEVOTECH_API_HASH!.trim();

      for (const msg of sanitizedMessages) {
        if (!msg.to || !msg.body) {
          results.push({ id: msg.id, ok: false, error: "Invalid mobile number or empty message" });
          continue;
        }
        try {
          const gwRes = await fetch("https://api.veevotech.com/v3/sendsms", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              hash: apiHash,
              receivernum: msg.to,
              sendernum: provider.senderId,
              textmessage: msg.body
            }),
            signal: AbortSignal.timeout(15000)
          });
          const resJson = await gwRes.json().catch(() => null);
          const apiRejected =
            resJson &&
            typeof resJson.STATUS === "string" &&
            resJson.STATUS.toUpperCase() !== "SUCCESSFUL" &&
            resJson.STATUS.toUpperCase() !== "SUCCESS";

          if (gwRes.ok && !apiRejected) {
            results.push({ id: msg.id, ok: true, status: gwRes.status });
          } else {
            results.push({
              id: msg.id,
              ok: false,
              status: gwRes.status,
              error: resJson?.ERROR_DESCRIPTION || resJson?.message || `VeevoTech responded with ${gwRes.status}`
            });
          }
        } catch (err: any) {
          results.push({ id: msg.id, ok: false, error: err?.message || "VeevoTech API unreachable" });
        }
      }
    } else if (provider.mode === "twilio") {
      const accountSid = process.env.TWILIO_ACCOUNT_SID!.trim();
      const authToken = process.env.TWILIO_AUTH_TOKEN!.trim();
      const twilioFrom = process.env.TWILIO_FROM_NUMBER?.trim() || provider.senderId;
      const authHeader = "Basic " + Buffer.from(`${accountSid}:${authToken}`).toString("base64");
      const twilioEndpoint = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`;

      for (const msg of sanitizedMessages) {
        if (!msg.to || !msg.body) {
          results.push({ id: msg.id, ok: false, error: "Invalid mobile number or empty message" });
          continue;
        }
        try {
          const form = new URLSearchParams({
            To: msg.to,
            From: twilioFrom,
            Body: msg.body
          });
          const twRes = await fetch(twilioEndpoint, {
            method: "POST",
            headers: {
              Authorization: authHeader,
              "Content-Type": "application/x-www-form-urlencoded"
            },
            body: form.toString(),
            signal: AbortSignal.timeout(15000)
          });
          if (twRes.ok) {
            results.push({ id: msg.id, ok: true, status: twRes.status });
          } else {
            const errBody = await twRes.json().catch(() => null);
            results.push({
              id: msg.id,
              ok: false,
              status: twRes.status,
              error: errBody?.message || `Twilio responded with ${twRes.status}`
            });
          }
        } catch (err: any) {
          results.push({ id: msg.id, ok: false, error: err?.message || "Twilio API unreachable" });
        }
      }
    } else {
      const targetUrlRaw =
        provider.mode === "env_gateway"
          ? process.env.SMS_GATEWAY_URL!.trim()
          : (params.customWebhookUrl || "").trim();
      const resolvedKey =
        provider.mode === "env_gateway" ? process.env.SMS_GATEWAY_API_KEY?.trim() || "" : "";

      const validation = await validatePublicGatewayUrl(targetUrlRaw);
      if (!validation.ok || !validation.url) {
        return {
          httpStatus: 400,
          payload: { error: validation.error || "Invalid SMS Gateway URL." }
        };
      }

      for (const msg of sanitizedMessages) {
        if (!msg.to || !msg.body) {
          results.push({ id: msg.id, ok: false, error: "Invalid mobile number or empty message" });
          continue;
        }
        try {
          const headers: Record<string, string> = { "Content-Type": "application/json" };
          if (resolvedKey) {
            headers["Authorization"] = `Bearer ${resolvedKey}`;
            headers["X-API-Key"] = resolvedKey;
          }
          const gwRes = await fetch(validation.url.toString(), {
            method: "POST",
            headers,
            body: JSON.stringify({
              to: msg.to,
              phone: msg.to,
              message: msg.body,
              text: msg.body,
              sender: provider.senderId,
              sender_id: provider.senderId,
              mask: provider.senderId,
              unicode: true
            }),
            signal: AbortSignal.timeout(15000)
          });
          results.push({
            id: msg.id,
            ok: gwRes.ok,
            status: gwRes.status,
            error: gwRes.ok ? undefined : `Gateway responded with ${gwRes.status}`
          });
        } catch (err: any) {
          results.push({ id: msg.id, ok: false, error: err?.message || "Gateway unreachable" });
        }
      }
    }

    const sentCount = results.filter(r => r.ok).length;
    return {
      httpStatus: 200,
      payload: {
        success: sentCount > 0,
        providerConfigured: true,
        mode: provider.mode,
        providerLabel: provider.providerLabel,
        senderId: provider.senderId,
        simNumber: provider.simNumber,
        supportsBrandedMasking: provider.supportsBrandedMasking,
        sentCount,
        total: results.length,
        results,
        error: sentCount === 0 ? results.find(r => r.error)?.error || "Carrier dispatch failed" : undefined
      }
    };
  }

  // Server SMS Provider Status Endpoint (never returns secrets)
  app.get("/api/sms-status", (_req, res) => {
    const status = resolveServerSmsProvider();
    return res.json(status);
  });

  // Live Test SMS Diagnostic Endpoint
  app.post("/api/test-sms", async (req, res) => {
    try {
      const { to, message, senderId, gatewayUrl, preferredDispatchMode, prependSenderInSimMode } = req.body || {};
      const phone = typeof to === "string" ? to.trim() : "";
      if (!phone) {
        return res.status(400).json({ error: "Please enter a recipient mobile number (e.g. 03491434794)." });
      }
      const testBody =
        typeof message === "string" && message.trim()
          ? message.trim()
          : "اسلام عليڪم! هي اسڪول جي خودڪار سنڌي SMS سسٽم جو ٽيسٽ پيغام آهي.";

      const out = await dispatchSmsBatch({
        messages: [{ id: `test-${Date.now()}`, to: phone, body: testBody }],
        customWebhookUrl: typeof gatewayUrl === "string" ? gatewayUrl : undefined,
        senderId: typeof senderId === "string" ? senderId : undefined,
        preferredDispatchMode: typeof preferredDispatchMode === "string" ? preferredDispatchMode : undefined,
        prependSenderInSimMode: prependSenderInSimMode !== false
      });
      return res.status(out.httpStatus).json(out.payload);
    } catch (error: any) {
      console.error("Test SMS Error:", error);
      res.status(500).json({ error: error.message || "Failed to send test SMS." });
    }
  });

  // Automatic SMS Dispatch Proxy
  app.post("/api/send-sms", async (req, res) => {
    try {
      const { gatewayUrl, senderId, preferredDispatchMode, prependSenderInSimMode, messages } = req.body || {};
      if (!Array.isArray(messages) || messages.length === 0) {
        return res.status(400).json({ error: "No SMS messages provided." });
      }

      const out = await dispatchSmsBatch({
        messages: messages.map((item: any) => ({
          id: String(item?.id || ""),
          to: typeof item?.to === "string" ? item.to : "",
          body: typeof item?.message === "string" ? item.message : ""
        })),
        customWebhookUrl: typeof gatewayUrl === "string" ? gatewayUrl : undefined,
        senderId: typeof senderId === "string" ? senderId : undefined,
        preferredDispatchMode: typeof preferredDispatchMode === "string" ? preferredDispatchMode : undefined,
        prependSenderInSimMode: prependSenderInSimMode !== false
      });

      return res.status(out.httpStatus).json(out.payload);
    } catch (error: any) {
      console.error("SMS Gateway Proxy Error:", error);
      res.status(500).json({ error: error.message || "Failed to dispatch SMS via gateway." });
    }
  });

  // --- Cloud SQL (PostgreSQL) Authenticated Routes ---
  app.get("/api/sql/me", requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? "";
      const displayName = typeof req.user!.name === "string" ? req.user!.name : "";
      const user = await getOrCreateUser(uid, email, displayName);
      const snapshots = await listSchoolSnapshotsForUid(uid);
      const links = await listWorkspaceLinksForUid(uid);
      const activities = await listWorkspaceActivityForUid(uid);
      res.json({ user, snapshots, links, activities });
    } catch (error: unknown) {
      console.error("Cloud SQL profile sync error:", error);
      const message = error instanceof Error ? error.message : "Failed to load account sync data.";
      res.status(500).json({ error: message });
    }
  });

  app.get("/api/sql/school-sync", requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? "";
      const displayName = typeof req.user!.name === "string" ? req.user!.name : "";
      await getOrCreateUser(uid, email, displayName);
      const snapshots = await listSchoolSnapshotsForUid(uid);
      res.json({ snapshots });
    } catch (error: unknown) {
      console.error("Cloud SQL snapshot list error:", error);
      const message = error instanceof Error ? error.message : "Failed to load school backups.";
      res.status(500).json({ error: message });
    }
  });

  app.post("/api/sql/school-sync", requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? "";
      const displayName = typeof req.user!.name === "string" ? req.user!.name : "";
      const { schoolName, semisCode, studentCount, teacherCount, snapshotJson } = req.body || {};
      if (!snapshotJson || typeof snapshotJson !== "object") {
        return res.status(400).json({ error: "Invalid school snapshot payload." });
      }
      const saved = await saveSchoolSnapshotForUid({
        uid,
        email,
        displayName,
        schoolName: typeof schoolName === "string" && schoolName.trim() ? schoolName.trim() : "GBELS School",
        semisCode: typeof semisCode === "string" ? semisCode.trim() : "",
        studentCount: Number.isFinite(Number(studentCount)) ? Number(studentCount) : 0,
        teacherCount: Number.isFinite(Number(teacherCount)) ? Number(teacherCount) : 0,
        snapshotJson,
      });
      res.json({ snapshot: saved });
    } catch (error: unknown) {
      console.error("Cloud SQL snapshot save error:", error);
      const message = error instanceof Error ? error.message : "Failed to save school backup.";
      res.status(500).json({ error: message });
    }
  });

  app.get("/api/sql/school-sync/:id", requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const snapshotId = Number(req.params.id);
      if (!Number.isInteger(snapshotId) || snapshotId <= 0) {
        return res.status(400).json({ error: "Invalid backup ID." });
      }
      const snapshot = await getSchoolSnapshotByIdForUid(uid, snapshotId);
      if (!snapshot) {
        return res.status(404).json({ error: "Backup record not found." });
      }
      res.json({ snapshot });
    } catch (error: unknown) {
      console.error("Cloud SQL snapshot read error:", error);
      const message = error instanceof Error ? error.message : "Failed to load selected backup.";
      res.status(500).json({ error: message });
    }
  });

  app.get("/api/sql/workspace-links", requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const links = await listWorkspaceLinksForUid(uid);
      res.json({ links });
    } catch (error: unknown) {
      console.error("Cloud SQL workspace links list error:", error);
      const message = error instanceof Error ? error.message : "Failed to load saved Workspace links.";
      res.status(500).json({ error: message });
    }
  });

  app.post("/api/sql/workspace-links", requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? "";
      const displayName = typeof req.user!.name === "string" ? req.user!.name : "";
      const { title, url, category, description, isPinned } = req.body || {};
      if (typeof title !== "string" || !title.trim() || typeof url !== "string" || !url.trim()) {
        return res.status(400).json({ error: "Title and URL are required." });
      }
      const link = await createWorkspaceLinkForUid({
        uid,
        email,
        displayName,
        title: title.trim(),
        url: url.trim(),
        category: typeof category === "string" ? category : "custom",
        description: typeof description === "string" ? description.trim() : "",
        isPinned: Boolean(isPinned),
      });
      res.json({ link });
    } catch (error: unknown) {
      console.error("Cloud SQL workspace link save error:", error);
      const message = error instanceof Error ? error.message : "Failed to save Workspace link.";
      res.status(500).json({ error: message });
    }
  });

  app.delete("/api/sql/workspace-links/:id", requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const linkId = Number(req.params.id);
      if (!Number.isInteger(linkId) || linkId <= 0) {
        return res.status(400).json({ error: "Invalid link ID." });
      }
      const deleted = await deleteWorkspaceLinkForUid(uid, linkId);
      if (!deleted) {
        return res.status(404).json({ error: "Saved link not found." });
      }
      res.json({ deleted: true });
    } catch (error: unknown) {
      console.error("Cloud SQL workspace link delete error:", error);
      const message = error instanceof Error ? error.message : "Failed to remove Workspace link.";
      res.status(500).json({ error: message });
    }
  });

  app.get("/api/sql/workspace-activity", requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const activities = await listWorkspaceActivityForUid(uid);
      res.json({ activities });
    } catch (error: unknown) {
      console.error("Cloud SQL workspace activity list error:", error);
      const message = error instanceof Error ? error.message : "Failed to load activity log.";
      res.status(500).json({ error: message });
    }
  });

  app.post("/api/sql/workspace-activity", requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? "";
      const displayName = typeof req.user!.name === "string" ? req.user!.name : "";
      const { serviceName, action, summary, externalId } = req.body || {};
      if (typeof serviceName !== "string" || typeof action !== "string" || typeof summary !== "string") {
        return res.status(400).json({ error: "Missing activity details." });
      }
      const activity = await recordWorkspaceActivityForUid({
        uid,
        email,
        displayName,
        serviceName: serviceName.trim(),
        action: action.trim(),
        summary: summary.trim(),
        externalId: typeof externalId === "string" ? externalId.trim() : "",
      });
      res.json({ activity });
    } catch (error: unknown) {
      console.error("Cloud SQL workspace activity write error:", error);
      const message = error instanceof Error ? error.message : "Failed to record activity.";
      res.status(500).json({ error: message });
    }
  });

  // Vite integration
  if (!isProduction) {
    const vite = await createViteServer({
      plugins: [
        {
          name: "disable-hmr-client-websocket",
          enforce: "post",
          transform(code: string) {
            if (code.includes("transport.connect(createHMRHandler(handleMessage))")) {
              return code
                .replace(
                  "transport.connect(createHMRHandler(handleMessage));",
                  "/* HMR disabled: WebSocket transport skipped */"
                )
                .replace(
                  'throw new Error("send was called before connect");',
                  "return;"
                )
                .replace(
                  'throw new Error("invoke was called before connect");',
                  "return;"
                );
            }
          },
        },
      ],
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: process.env.DISABLE_HMR === "true" ? null : undefined,
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
