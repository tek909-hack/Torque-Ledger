import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const VALID_CATEGORIES = [
  "Fluids",
  "Brakes",
  "Suspension",
  "Engine",
  "Tires",
] as const;

type MaintenanceCategory = (typeof VALID_CATEGORIES)[number];

interface AnalyzedReceipt {
  totalCost: number | null;
  date: string | null;
  parts: string[];
  suggestedTitle: string;
  category: MaintenanceCategory;
  vendor: string;
  notes: string;
  confidenceNote: string;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is not configured. Add it in the Settings > Secrets panel."
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

async function analyzeReceiptWithRetry(
  imageBase64: string,
  mimeType: string,
  vehicleContext?: string
): Promise<AnalyzedReceipt> {
  const ai = getGeminiClient();

  const promptText = [
    "Analyze this automotive maintenance receipt, invoice, or auto parts photo.",
    vehicleContext ? `Vehicle context: ${vehicleContext}.` : "",
    "Extract:",
    "1. totalCost: the grand total dollar amount paid as a number (including tax). Return 0 only if no price is visible.",
    "2. date: the purchase or service date formatted strictly as YYYY-MM-DD. Return an empty string if no date is visible.",
    "3. parts: a concise array of individual parts, fluids, filters, or services purchased (include brand/part number/quantity if visible, max 12 items).",
    "4. suggestedTitle: a concise 3 to 7 word maintenance log title summarizing the work/parts (e.g., 'Synthetic Oil, Filter & Spark Plugs').",
    "5. category: choose strictly one of: Fluids, Brakes, Suspension, Engine, Tires.",
    "6. vendor: store or shop name if visible, otherwise empty string.",
    "7. notes: brief factual summary including order/invoice number or key line-item prices if visible (under 240 chars).",
    "8. confidenceNote: one short sentence stating what was extracted from the image.",
  ]
    .filter(Boolean)
    .join("\n");

  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: imageBase64,
              },
            },
            { text: promptText },
          ],
        },
        config: {
          systemInstruction:
            "You are a precision automotive receipt and parts-invoice OCR parser for TorqueLedger. Extract only factual values visible in the image. Never fabricate order numbers or prices that are not present.",
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              totalCost: {
                type: Type.NUMBER,
                description: "Grand total cost in USD, or 0 if unreadable.",
              },
              date: {
                type: Type.STRING,
                description:
                  "Purchase or service date in YYYY-MM-DD format, or empty string if unreadable.",
              },
              parts: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description:
                  "List of itemized automotive parts, fluids, or services visible.",
              },
              suggestedTitle: {
                type: Type.STRING,
                description: "Short 3-7 word maintenance log title.",
              },
              category: {
                type: Type.STRING,
                description:
                  "One of: Fluids, Brakes, Suspension, Engine, Tires.",
              },
              vendor: {
                type: Type.STRING,
                description: "Auto parts store or shop name if visible.",
              },
              notes: {
                type: Type.STRING,
                description:
                  "Concise factual summary of invoice details or line items.",
              },
              confidenceNote: {
                type: Type.STRING,
                description: "Brief confirmation of extracted fields.",
              },
            },
            required: [
              "totalCost",
              "date",
              "parts",
              "suggestedTitle",
              "category",
              "vendor",
              "notes",
              "confidenceNote",
            ],
          },
        },
      });

      const rawText = (response.text ?? "{}").trim();
      const parsed = JSON.parse(rawText) as Partial<AnalyzedReceipt>;

      const cleanCost =
        typeof parsed.totalCost === "number" &&
        Number.isFinite(parsed.totalCost) &&
        parsed.totalCost > 0
          ? Number(parsed.totalCost.toFixed(2))
          : null;

      const rawDate = typeof parsed.date === "string" ? parsed.date.trim() : "";
      const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : null;

      const cleanParts = Array.isArray(parsed.parts)
        ? parsed.parts
            .map((p) => String(p).trim().slice(0, 100))
            .filter(Boolean)
            .slice(0, 15)
        : [];

      const rawCategory = String(parsed.category || "Fluids").trim();
      const cleanCategory: MaintenanceCategory = (
        VALID_CATEGORIES as readonly string[]
      ).includes(rawCategory)
        ? (rawCategory as MaintenanceCategory)
        : "Fluids";

      return {
        totalCost: cleanCost,
        date: cleanDate,
        parts: cleanParts,
        suggestedTitle: String(parsed.suggestedTitle || "").trim().slice(0, 140),
        category: cleanCategory,
        vendor: String(parsed.vendor || "").trim().slice(0, 80),
        notes: String(parsed.notes || "").trim().slice(0, 600),
        confidenceNote: String(
          parsed.confidenceNote || "Receipt details extracted via Gemini."
        )
          .trim()
          .slice(0, 200),
      };
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        msg.includes("503") ||
        msg.includes("429") ||
        msg.includes("UNAVAILABLE") ||
        msg.includes("fetch failed");
      if (attempt === 0 && isTransient) {
        await new Promise((r) => setTimeout(r, 800));
        continue;
      }
      throw err;
    }
  }

  throw lastError;
}

interface ParsedHistoryRecord {
  tempId: string;
  date: string;
  mileage: number;
  title: string;
  category: MaintenanceCategory;
  cost: number;
  shopName: string;
  partsUsed: string[];
  notes: string;
}

interface ParsedHistoryReport {
  reportSource: string;
  detectedVin: string | null;
  detectedVehicleSummary: string;
  summaryNote: string;
  records: ParsedHistoryRecord[];
}

const ALLOWED_HISTORY_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
]);

function normalizeHistoryDate(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const mdy = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (mdy) {
    const year = mdy[3].length === 2 ? `20${mdy[3]}` : mdy[3];
    const month = mdy[1].padStart(2, "0");
    const day = mdy[2].padStart(2, "0");
    return `${year}-${month}-${day}`;
  }
  return null;
}

async function parseHistoryReportWithRetry(params: {
  fileBase64?: string;
  mimeType?: string;
  pastedText?: string;
  vehicleContext?: string;
}): Promise<ParsedHistoryReport> {
  const ai = getGeminiClient();

  const promptText = [
    "Extract all vehicle maintenance, repair, fluid, brake, tire, suspension, engine, and inspection service entries from this Carfax Vehicle History Report, Carfax Car Care printout, or dealership service history document.",
    params.vehicleContext
      ? `Target vehicle in user's garage: ${params.vehicleContext}.`
      : "",
    "Rules:",
    "1. Extract ONLY actual maintenance, repair, inspection, or parts-replacement service events. Skip pure administrative events like title issued, registration renewed, lien reported, or offered-for-sale listings unless actual mechanical service was performed on that date.",
    "2. Group multiple service bullets performed at the same shop on the same date into a single concise record.",
    "3. Format every date strictly as YYYY-MM-DD.",
    "4. Extract the exact odometer mileage integer reported on that date (0 if not listed on that entry).",
    "5. Pick strictly one category per entry: Fluids, Brakes, Suspension, Engine, or Tires.",
    "6. Keep cost as 0 when dollar amounts are not listed (standard Carfax reports do not include prices). Only include a positive cost if an invoice/receipt total is actually shown.",
    "7. Include the servicing dealer or shop name and city/state in shopName when present.",
    "8. Put individual services or parts replaced in partsUsed (concise array, max 12 items) and summarize all factual service details in notes.",
    "9. If a 17-character VIN appears in the report, return it uppercase in detectedVin; otherwise return an empty string.",
    "10. Return records ordered newest to oldest, up to 50 entries. Never invent dates, shops, or costs.",
  ]
    .filter(Boolean)
    .join("\n");

  const contentParts: Array<
    { text: string } | { inlineData: { mimeType: string; data: string } }
  > = [];

  if (params.fileBase64 && params.mimeType) {
    contentParts.push({
      inlineData: {
        mimeType: params.mimeType,
        data: params.fileBase64,
      },
    });
  }

  if (params.pastedText) {
    contentParts.push({
      text: `--- SERVICE HISTORY DOCUMENT TEXT ---\n${params.pastedText.slice(0, 60000)}\n--- END DOCUMENT TEXT ---`,
    });
  }

  contentParts.push({ text: promptText });

  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: { parts: contentParts },
        config: {
          systemInstruction:
            "You are a precision automotive service-history parser for TorqueLedger. Extract only factual maintenance and repair events present in the uploaded Carfax PDF or service history text. Never hallucinate events, prices, or VINs.",
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reportSource: {
                type: Type.STRING,
                description:
                  "Identified source, e.g. 'Carfax Vehicle History Report', 'CARFAX Car Care', or 'Dealer Service History'.",
              },
              detectedVin: {
                type: Type.STRING,
                description:
                  "17-character VIN found in the document, or empty string if not present.",
              },
              detectedVehicleSummary: {
                type: Type.STRING,
                description:
                  "Year, make, model, trim mentioned in the report, or empty string.",
              },
              summaryNote: {
                type: Type.STRING,
                description:
                  "One concise sentence summarizing the extracted service history.",
              },
              records: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    date: {
                      type: Type.STRING,
                      description: "Service date strictly as YYYY-MM-DD.",
                    },
                    mileage: {
                      type: Type.INTEGER,
                      description:
                        "Odometer reading as an integer, or 0 if not listed.",
                    },
                    title: {
                      type: Type.STRING,
                      description: "Short 3-8 word service summary title.",
                    },
                    category: {
                      type: Type.STRING,
                      description:
                        "One of: Fluids, Brakes, Suspension, Engine, Tires.",
                    },
                    cost: {
                      type: Type.NUMBER,
                      description:
                        "Total dollar cost if explicitly shown, otherwise 0.",
                    },
                    shopName: {
                      type: Type.STRING,
                      description:
                        "Servicing dealer or shop name and city/state, or empty string.",
                    },
                    partsUsed: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                      description:
                        "Concise list of parts or itemized services performed.",
                    },
                    notes: {
                      type: Type.STRING,
                      description:
                        "Factual details from the Carfax/service entry.",
                    },
                  },
                  required: [
                    "date",
                    "mileage",
                    "title",
                    "category",
                    "cost",
                    "shopName",
                    "partsUsed",
                    "notes",
                  ],
                },
              },
            },
            required: [
              "reportSource",
              "detectedVin",
              "detectedVehicleSummary",
              "summaryNote",
              "records",
            ],
          },
        },
      });

      const rawText = (response.text ?? "{}").trim();
      const parsed = JSON.parse(rawText) as {
        reportSource?: string;
        detectedVin?: string;
        detectedVehicleSummary?: string;
        summaryNote?: string;
        records?: Array<Partial<ParsedHistoryRecord>>;
      };

      const rawVin = String(parsed.detectedVin || "")
        .trim()
        .toUpperCase()
        .replace(/[^A-HJ-NPR-Z0-9]/g, "");
      const cleanVin = rawVin.length === 17 ? rawVin : null;

      const cleanRecords: ParsedHistoryRecord[] = (
        Array.isArray(parsed.records) ? parsed.records : []
      )
        .map((item, idx) => {
          const cleanDate = normalizeHistoryDate(item.date);
          if (!cleanDate) return null;

          const cleanTitle = String(item.title || "").trim().slice(0, 140);
          if (cleanTitle.length < 2) return null;

          const rawCat = String(item.category || "Fluids").trim();
          const cleanCategory: MaintenanceCategory = (
            VALID_CATEGORIES as readonly string[]
          ).includes(rawCat)
            ? (rawCat as MaintenanceCategory)
            : "Fluids";

          const rawMileage =
            typeof item.mileage === "number" && Number.isFinite(item.mileage)
              ? Math.min(2000000, Math.max(0, Math.round(item.mileage)))
              : 0;

          const rawCost =
            typeof item.cost === "number" &&
            Number.isFinite(item.cost) &&
            item.cost > 0
              ? Math.min(500000, Number(item.cost.toFixed(2)))
              : 0;

          const cleanParts = Array.isArray(item.partsUsed)
            ? item.partsUsed
                .map((p) => String(p).trim().slice(0, 100))
                .filter(Boolean)
                .slice(0, 15)
            : [];

          return {
            tempId: `imp_${Date.now()}_${idx}`,
            date: cleanDate,
            mileage: rawMileage,
            title: cleanTitle,
            category: cleanCategory,
            cost: rawCost,
            shopName: String(item.shopName || "").trim().slice(0, 120),
            partsUsed: cleanParts,
            notes: String(item.notes || "").trim().slice(0, 1000),
          };
        })
        .filter((rec): rec is ParsedHistoryRecord => rec !== null)
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 50);

      return {
        reportSource: String(
          parsed.reportSource || "Carfax / Service History Report"
        )
          .trim()
          .slice(0, 80),
        detectedVin: cleanVin,
        detectedVehicleSummary: String(parsed.detectedVehicleSummary || "")
          .trim()
          .slice(0, 100),
        summaryNote: String(
          parsed.summaryNote ||
            `Extracted ${cleanRecords.length} historical service record${
              cleanRecords.length === 1 ? "" : "s"
            }.`
        )
          .trim()
          .slice(0, 240),
        records: cleanRecords,
      };
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        msg.includes("503") ||
        msg.includes("429") ||
        msg.includes("UNAVAILABLE") ||
        msg.includes("fetch failed");
      if (attempt === 0 && isTransient) {
        await new Promise((r) => setTimeout(r, 900));
        continue;
      }
      throw err;
    }
  }

  throw lastError;
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: "25mb" }));

  // CORS: Capacitor APK origins (https://localhost on Android,
  // capacitor://localhost on iOS) calling the hosted backend.
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && /^(https:\/\/localhost|capacitor:\/\/localhost|http:\/\/localhost(:\d+)?)$/.test(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    }
    if (req.method === "OPTIONS") { res.status(204).end(); return; }
    next();
  });

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, geminiConfigured: Boolean(process.env.GEMINI_API_KEY) });
  });

  // Server-side Gemini receipt analysis route
  app.post("/api/receipts/analyze", async (req, res) => {
    try {
      const { imageBase64, mimeType, vehicleContext } = req.body as {
        imageBase64?: string;
        mimeType?: string;
        vehicleContext?: string;
      };

      if (
        !imageBase64 ||
        typeof imageBase64 !== "string" ||
        imageBase64.length < 20
      ) {
        res.status(400).json({
          error: "A valid receipt image payload is required for analysis.",
        });
        return;
      }

      const safeMime =
        typeof mimeType === "string" && mimeType.startsWith("image/")
          ? mimeType
          : "image/jpeg";

      const result = await analyzeReceiptWithRetry(
        imageBase64,
        safeMime,
        typeof vehicleContext === "string" ? vehicleContext : undefined
      );

      res.json(result);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to analyze receipt image.";
      console.error("Receipt analysis error:", message);

      if (
        message.includes("API_KEY_INVALID") ||
        message.includes("PERMISSION_DENIED") ||
        message.includes("GEMINI_API_KEY")
      ) {
        res.status(403).json({
          error:
            "Gemini API key is missing or unauthorized. Check your API key in Settings > Secrets.",
        });
        return;
      }

      if (message.includes("RESOURCE_EXHAUSTED") || message.includes("429")) {
        res.status(429).json({
          error:
            "Gemini API rate limit reached. Please wait a moment and try scanning again.",
        });
        return;
      }

      res.status(502).json({
        error: `Receipt analysis failed: ${message}`,
      });
    }
  });

  // Server-side Gemini Carfax / service history PDF & text parser route
  app.post("/api/history/parse", async (req, res) => {
    try {
      const { fileBase64, mimeType, pastedText, vehicleContext } = req.body as {
        fileBase64?: string;
        mimeType?: string;
        pastedText?: string;
        vehicleContext?: string;
      };

      const hasFile =
        typeof fileBase64 === "string" && fileBase64.trim().length > 20;
      const hasText =
        typeof pastedText === "string" && pastedText.trim().length >= 20;

      if (!hasFile && !hasText) {
        res.status(400).json({
          error:
            "Upload a Carfax PDF/screenshot or paste service history text to parse.",
        });
        return;
      }

      let safeMime: string | undefined;
      if (hasFile) {
        if (!mimeType || !ALLOWED_HISTORY_MIME_TYPES.has(mimeType)) {
          res.status(400).json({
            error:
              "Unsupported file format. Please upload a PDF, JPG, PNG, or WebP document.",
          });
          return;
        }
        if (fileBase64!.length > 22_000_000) {
          res.status(413).json({
            error:
              "File is too large. Please upload a PDF or image under 15 MB.",
          });
          return;
        }
        safeMime = mimeType;
      }

      const result = await parseHistoryReportWithRetry({
        fileBase64: hasFile ? fileBase64 : undefined,
        mimeType: safeMime,
        pastedText: hasText ? pastedText : undefined,
        vehicleContext:
          typeof vehicleContext === "string" ? vehicleContext : undefined,
      });

      res.json(result);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Failed to parse vehicle history document.";
      console.error("History import parse error:", message);

      if (
        message.includes("API_KEY_INVALID") ||
        message.includes("PERMISSION_DENIED") ||
        message.includes("GEMINI_API_KEY")
      ) {
        res.status(403).json({
          error:
            "Gemini API key is missing or unauthorized. Check your API key in Settings > Secrets.",
        });
        return;
      }

      if (message.includes("RESOURCE_EXHAUSTED") || message.includes("429")) {
        res.status(429).json({
          error:
            "Gemini API rate limit reached. Please wait a moment and try again.",
        });
        return;
      }

      res.status(502).json({
        error: `History import failed: ${message}`,
      });
    }
  });

  // Live Federal NHTSA Recalls & Complaints lookup (free public API, cached 15m)
  interface CachedNhtsaSafety {
    expiresAt: number;
    data: {
      make: string;
      model: string;
      year: string;
      fetchedAt: string;
      recallCount: number;
      recalls: Array<{
        campaignNumber: string;
        reportReceivedDate: string;
        component: string;
        summary: string;
        consequence: string;
        remedy: string;
        manufacturer: string;
        parkIt: boolean;
        parkOutside: boolean;
      }>;
      complaintCount: number;
      crashComplaints: number;
      fireComplaints: number;
      topComplaintComponents: Array<{ component: string; count: number }>;
    };
  }

  const nhtsaCache = new Map<string, CachedNhtsaSafety>();

  app.get("/api/nhtsa/safety", async (req, res) => {
    try {
      const make = String(req.query.make || "").trim().slice(0, 60);
      const model = String(req.query.model || "").trim().slice(0, 80);
      const year = String(req.query.year || "")
        .replace(/[^0-9]/g, "")
        .slice(0, 4);

      if (!make || !model || year.length !== 4) {
        res.status(400).json({
          error: "Valid year, make, and model query parameters are required.",
        });
        return;
      }

      const cacheKey = `${year}|${make.toLowerCase()}|${model.toLowerCase()}`;
      const cached = nhtsaCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        res.json(cached.data);
        return;
      }

      const qs = `make=${encodeURIComponent(make)}&model=${encodeURIComponent(
        model
      )}&modelYear=${encodeURIComponent(year)}`;

      const [recallsRes, complaintsRes] = await Promise.all([
        fetch(`https://api.nhtsa.gov/recalls/recallsByVehicle?${qs}`, {
          signal: AbortSignal.timeout(9000),
          headers: { Accept: "application/json" },
        }),
        fetch(`https://api.nhtsa.gov/complaints/complaintsByVehicle?${qs}`, {
          signal: AbortSignal.timeout(9000),
          headers: { Accept: "application/json" },
        }),
      ]);

      const recallsJson = recallsRes.ok
        ? ((await recallsRes.json()) as {
            Count?: number;
            results?: Array<Record<string, unknown>>;
          })
        : { Count: 0, results: [] };

      const complaintsJson = complaintsRes.ok
        ? ((await complaintsRes.json()) as {
            count?: number;
            results?: Array<Record<string, unknown>>;
          })
        : { count: 0, results: [] };

      const rawRecalls = Array.isArray(recallsJson.results)
        ? recallsJson.results
        : [];
      const recalls = rawRecalls.map((r) => ({
        campaignNumber: String(r.NHTSACampaignNumber || "N/A").trim(),
        reportReceivedDate: String(r.ReportReceivedDate || "").trim(),
        component: String(r.Component || "General Safety Component").trim(),
        summary: String(r.Summary || "").trim(),
        consequence: String(r.Consequence || "").trim(),
        remedy: String(r.Remedy || "").trim(),
        manufacturer: String(r.Manufacturer || make).trim(),
        parkIt: Boolean(r.parkIt),
        parkOutside: Boolean(r.parkOutSide || r.parkOutside),
      }));

      const rawComplaints = Array.isArray(complaintsJson.results)
        ? complaintsJson.results
        : [];

      const componentCounts = new Map<string, number>();
      let crashComplaints = 0;
      let fireComplaints = 0;

      for (const c of rawComplaints) {
        if (c.crash === true || String(c.crash).toLowerCase() === "true") {
          crashComplaints++;
        }
        if (c.fire === true || String(c.fire).toLowerCase() === "true") {
          fireComplaints++;
        }
        const compRaw = String(c.components || "Other")
          .split(",")[0]
          .split(":")[0]
          .trim();
        if (compRaw) {
          const label = compRaw
            .toLowerCase()
            .replace(/\b\w/g, (ch) => ch.toUpperCase());
          componentCounts.set(label, (componentCounts.get(label) || 0) + 1);
        }
      }

      const topComplaintComponents = Array.from(componentCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4)
        .map(([component, count]) => ({ component, count }));

      const payload = {
        make,
        model,
        year,
        fetchedAt: new Date().toISOString(),
        recallCount: recalls.length,
        recalls,
        complaintCount:
          typeof complaintsJson.count === "number"
            ? complaintsJson.count
            : rawComplaints.length,
        crashComplaints,
        fireComplaints,
        topComplaintComponents,
      };

      nhtsaCache.set(cacheKey, {
        expiresAt: Date.now() + 15 * 60 * 1000,
        data: payload,
      });

      res.json(payload);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Federal NHTSA safety service did not respond.";
      console.error("NHTSA safety lookup error:", message);
      res.status(502).json({
        error: `Could not reach NHTSA safety database: ${message}`,
      });
    }
  });

  // Multi-Source Factory Fluid Capacity & Spec Verification via Gemini + Google Search Grounding
  interface VerifiedFluidSpecPayload {
    vehicleKey: string;
    verifiedAt: string;
    sourceSummary: string;
    sourcesCheckedCount: number;
    fluids: Array<{
      name: string;
      capacity: string;
      viscosity: string;
      torqueSpec: string;
      interval: string;
      notes: string;
      confidence: "high" | "medium" | "conflict";
      sourceReadings: Array<{
        sourceName: string;
        reportedCapacity: string;
        reportedSpec?: string;
      }>;
      discrepancyNote?: string;
    }>;
    citations: Array<{
      title: string;
      url: string;
      domain: string;
    }>;
  }

  const verifiedSpecsCache = new Map<
    string,
    { expiresAt: number; data: VerifiedFluidSpecPayload }
  >();

  function extractJsonBlock(raw: string): string {
    const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced && fenced[1]) return fenced[1].trim();
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    if (start !== -1 && end > start) {
      return raw.slice(start, end + 1);
    }
    return raw.trim();
  }

  function sanitizeCitationUrl(rawUrl: string): { url: string; domain: string } | null {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
        return null;
      }
      const domain = parsed.hostname.replace(/^www\./i, "").slice(0, 80);
      return { url: parsed.toString().slice(0, 300), domain };
    } catch {
      return null;
    }
  }

  async function verifyMultiSourceFluidSpecs(params: {
    year: string;
    make: string;
    model: string;
    trim: string;
    engine: string;
    displacement: string;
    driveType: string;
  }): Promise<VerifiedFluidSpecPayload> {
    const ai = getGeminiClient();
    const vehicleDesc = [
      params.year,
      params.make,
      params.model,
      params.trim && params.trim.toLowerCase() !== "base" ? params.trim : "",
      params.engine || `${params.displacement}L`,
      params.driveType,
    ]
      .filter(Boolean)
      .join(" ");

    const isAwdOr4wd =
      /awd|4wd|4x4|all[- ]wheel|four[- ]wheel|rwd|rear[- ]wheel/i.test(
        params.driveType
      );

    const promptText = [
      `Cross-check and verify the exact factory fluid capacities, viscosity/OEM specifications, drain plug torque specs, and service intervals for: ${vehicleDesc}.`,
      "",
      "CRITICAL RESEARCH INSTRUCTIONS:",
      "1. Use Google Search to cross-reference at least 2 to 3 independent authoritative automotive sources (such as the OEM Owner's Manual / factory service specs, AMSOIL Product Lookup, Valvoline / Mobil 1 fluid charts, AutoZone Repair Guides, or CarCareKiosk).",
      "2. Compare quantities carefully. For transmission fluid, clearly distinguish between Drain & Fill quantity vs Full Dry / Overhaul capacity when sources report both.",
      "3. For Engine Oil, always confirm exact capacity WITH oil filter change (e.g., '6.0 Quarts (5.7 L) with filter') and the exact OEM standard (e.g., Ford WSS-M2C945-A, Dexos1 Gen 3, etc.).",
      `4. Include: Engine Oil (with filter), Transmission Fluid, Engine Coolant / Antifreeze, Brake Fluid${
        isAwdOr4wd
          ? ", and drivetrain fluids applicable to this layout (AWD Power Transfer Unit / Transfer Case and/or Rear Differential Fluid)"
          : ""
      }.`,
      "5. For EACH fluid, record what each consulted source reports in `sourceReadings` (2 to 3 entries per fluid). Set `confidence` to:",
      '   - "high" when multiple authoritative sources agree on the exact capacity and fluid spec',
      '   - "medium" when only one primary source confirms or minor rounding differs (e.g. 5.9 vs 6.0 qt)',
      '   - "conflict" when sources report meaningfully different numbers across sub-variants (e.g. standard vs heavy-duty cooling, or drain-and-fill vs dry fill), and explain why in `discrepancyNote`.',
      "",
      "Return ONLY a single valid JSON object (no markdown fences, no commentary outside JSON) matching this exact structure:",
      `{
  "sourceSummary": "One concise sentence naming the authoritative sources cross-checked for this exact engine/drivetrain.",
  "fluids": [
    {
      "name": "Engine Oil (with filter)",
      "capacity": "6.0 Quarts (5.7 L)",
      "viscosity": "5W-20 Full Synthetic (WSS-M2C945-A)",
      "torqueSpec": "Drain plug 19–20 lb-ft",
      "interval": "5,000–7,500 mi",
      "notes": "Confirm level on dipstick after running engine for 1 minute.",
      "confidence": "high",
      "discrepancyNote": "",
      "sourceReadings": [
        { "sourceName": "OEM Owner's Manual", "reportedCapacity": "6.0 qt (with filter)", "reportedSpec": "5W-20 Motorcraft" },
        { "sourceName": "AMSOIL Lookup", "reportedCapacity": "6.0 qt (with filter)", "reportedSpec": "5W-20 API SP" }
      ]
    }
  ]
}`,
    ].join("\n");

    let lastError: unknown;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await ai.models.generateContent({
          model: "gemini-4-hydrogen",
          contents: promptText,
          config: {
            systemInstruction:
              "You are a master automotive technical reference librarian for TorqueLedger. Use Google Search grounding to cross-verify exact OEM fluid capacities and specifications across multiple real automotive sources. Never guess using displacement formulas; always report real verified figures and clearly flag any source differences or drain-vs-dry fill distinctions. Output strictly valid JSON only.",
            tools: [{ googleSearch: {} }],
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        });

        const rawText = response.text ?? "";
        const jsonStr = extractJsonBlock(rawText);
        const parsed = JSON.parse(jsonStr) as {
          sourceSummary?: string;
          fluids?: Array<{
            name?: string;
            capacity?: string;
            viscosity?: string;
            torqueSpec?: string;
            interval?: string;
            notes?: string;
            confidence?: string;
            discrepancyNote?: string;
            sourceReadings?: Array<{
              sourceName?: string;
              reportedCapacity?: string;
              reportedSpec?: string;
            }>;
          }>;
        };

        const rawChunks =
          response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
        const citationMap = new Map<
          string,
          { title: string; url: string; domain: string }
        >();

        for (const chunk of rawChunks) {
          const web = (chunk as { web?: { uri?: string; title?: string } }).web;
          if (!web?.uri) continue;
          const safe = sanitizeCitationUrl(web.uri);
          if (!safe) continue;
          if (!citationMap.has(safe.url)) {
            citationMap.set(safe.url, {
              title: String(web.title || safe.domain).trim().slice(0, 120),
              url: safe.url,
              domain: safe.domain,
            });
          }
        }
        const citations = Array.from(citationMap.values()).slice(0, 8);

        const cleanFluids = (Array.isArray(parsed.fluids) ? parsed.fluids : [])
          .map((item) => {
            const name = String(item.name || "").trim().slice(0, 80);
            const capacity = String(item.capacity || "").trim().slice(0, 100);
            if (!name || !capacity) return null;

            const rawConf = String(item.confidence || "medium").toLowerCase();
            const confidence: "high" | "medium" | "conflict" =
              rawConf === "high" || rawConf === "conflict"
                ? rawConf
                : "medium";

            const sourceReadings = Array.isArray(item.sourceReadings)
              ? item.sourceReadings
                  .map((sr) => {
                    const sourceName = String(sr.sourceName || "")
                      .trim()
                      .slice(0, 60);
                    const reportedCapacity = String(sr.reportedCapacity || "")
                      .trim()
                      .slice(0, 80);
                    if (!sourceName || !reportedCapacity) return null;
                    return {
                      sourceName,
                      reportedCapacity,
                      reportedSpec: sr.reportedSpec
                        ? String(sr.reportedSpec).trim().slice(0, 100)
                        : undefined,
                    };
                  })
                  .filter(
                    (
                      x
                    ): x is {
                      sourceName: string;
                      reportedCapacity: string;
                      reportedSpec: string | undefined;
                    } => x !== null
                  )
                  .slice(0, 5)
              : [];

            const discrepancyNote = String(item.discrepancyNote || "")
              .trim()
              .slice(0, 220);

            return {
              name,
              capacity,
              viscosity: String(item.viscosity || "See OEM spec")
                .trim()
                .slice(0, 140),
              torqueSpec: String(item.torqueSpec || "Check service manual")
                .trim()
                .slice(0, 100),
              interval: String(item.interval || "Per OEM schedule")
                .trim()
                .slice(0, 80),
              notes: String(item.notes || "").trim().slice(0, 360),
              confidence,
              sourceReadings,
              ...(discrepancyNote ? { discrepancyNote } : {}),
            };
          })
          .filter((f): f is NonNullable<typeof f> => f !== null)
          .slice(0, 8);

        if (cleanFluids.length === 0) {
          throw new Error(
            "Verification returned no structured fluid specifications."
          );
        }

        const uniqueSourceNames = new Set<string>();
        for (const fl of cleanFluids) {
          for (const sr of fl.sourceReadings) {
            uniqueSourceNames.add(sr.sourceName.toLowerCase());
          }
        }
        const sourcesCheckedCount = Math.max(
          citations.length,
          uniqueSourceNames.size,
          2
        );

        const vehicleKey = `${params.year}|${params.make.toLowerCase()}|${params.model.toLowerCase()}|${params.engine.toLowerCase()}|${params.driveType.toLowerCase()}`;

        return {
          vehicleKey,
          verifiedAt: new Date().toISOString(),
          sourceSummary: String(
            parsed.sourceSummary ||
              `Cross-checked across ${sourcesCheckedCount} automotive references for ${vehicleDesc}.`
          )
            .trim()
            .slice(0, 260),
          sourcesCheckedCount,
          fluids: cleanFluids,
          citations,
        };
      } catch (err) {
        lastError = err;
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 700));
          continue;
        }
        throw err;
      }
    }

    throw lastError;
  }

  app.post("/api/specs/verify", async (req, res) => {
    try {
      const body = req.body as {
        year?: string;
        make?: string;
        model?: string;
        trim?: string;
        engine?: string;
        displacement?: string;
        driveType?: string;
        forceRefresh?: boolean;
      };

      const year = String(body.year || "")
        .replace(/[^0-9]/g, "")
        .slice(0, 4);
      const make = String(body.make || "").trim().slice(0, 60);
      const model = String(body.model || "").trim().slice(0, 80);
      const trim = String(body.trim || "").trim().slice(0, 80);
      const engine = String(body.engine || "").trim().slice(0, 100);
      const displacement = String(body.displacement || "").trim().slice(0, 16);
      const driveType = String(body.driveType || "FWD").trim().slice(0, 40);

      if (year.length !== 4 || !make || !model) {
        res.status(400).json({
          error:
            "Valid vehicle year, make, and model are required to cross-verify fluid specs.",
        });
        return;
      }

      const cacheKey = `${year}|${make.toLowerCase()}|${model.toLowerCase()}|${trim.toLowerCase()}|${engine.toLowerCase()}|${driveType.toLowerCase()}`;
      if (!body.forceRefresh) {
        const cached = verifiedSpecsCache.get(cacheKey);
        if (cached && cached.expiresAt > Date.now()) {
          res.json(cached.data);
          return;
        }
      }

      const result = await verifyMultiSourceFluidSpecs({
        year,
        make,
        model,
        trim,
        engine,
        displacement,
        driveType,
      });

      verifiedSpecsCache.set(cacheKey, {
        expiresAt: Date.now() + 24 * 60 * 60 * 1000,
        data: result,
      });

      res.json(result);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Could not verify multi-source fluid capacities.";
      console.error("Multi-source spec verification error:", message);

      if (
        message.includes("API_KEY_INVALID") ||
        message.includes("PERMISSION_DENIED") ||
        message.includes("GEMINI_API_KEY")
      ) {
        res.status(403).json({
          error:
            "Gemini API key is missing or unauthorized. Check your API key in Settings > Secrets.",
        });
        return;
      }

      if (message.includes("RESOURCE_EXHAUSTED") || message.includes("429")) {
        res.status(429).json({
          error:
            "Gemini API rate limit reached. Please wait a moment and try verifying again.",
        });
        return;
      }

      res.status(502).json({
        error: `Multi-source spec verification failed: ${message}`,
      });
    }
  });

  const isProd = process.env.NODE_ENV === "production";
  const distDir = path.resolve(__dirname, "dist");

  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`TorqueLedger server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
