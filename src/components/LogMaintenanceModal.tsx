import { apiUrl } from "../lib/api";
import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Lock,
  RefreshCw,
  ScanLine,
  Upload,
  Wrench,
  X,
} from "lucide-react";
import { compressReceiptImage } from "../lib/torqueFirestore";
import {
  DistanceUnit,
  MaintenanceCategory,
  MaintenanceRecord,
  PlanTier,
  Vehicle,
} from "../types/torque";

interface AnalyzedReceiptResponse {
  totalCost: number | null;
  date: string | null;
  parts: string[];
  suggestedTitle: string;
  category: MaintenanceCategory;
  vendor: string;
  notes: string;
  confidenceNote: string;
}

interface LogMaintenanceModalProps {
  vehicle: Vehicle;
  unit: DistanceUnit;
  planTier: PlanTier;
  onClose: () => void;
  onRequireEnthusiastOcr: () => void;
  onSave: (
    entry: Omit<
      MaintenanceRecord,
      "id" | "ownerId" | "vehicleId" | "isPublicLedger"
    >
  ) => Promise<void>;
}

const SAMPLE_RECEIPTS = [
  {
    label: "Sample oil & plugs receipt",
    url: "/src/assets/images/receipt_oil_service_1795095634962.jpg",
  },
  {
    label: "Sample brake invoice",
    url: "/src/assets/images/receipt_brake_service_1795095634421.jpg",
  },
];

function fileToDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read receipt image."));
    reader.onload = () => resolve(String(reader.result || ""));
    reader.readAsDataURL(file);
  });
}

function parseDataUrl(dataUrl: string): { mimeType: string; base64: string } {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) {
    return { mimeType: "image/jpeg", base64: dataUrl };
  }
  return { mimeType: match[1], base64: match[2] };
}

export const LogMaintenanceModal: React.FC<LogMaintenanceModalProps> = ({
  vehicle,
  unit,
  planTier,
  onClose,
  onRequireEnthusiastOcr,
  onSave,
}) => {
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [mileage, setMileage] = useState(String(vehicle.mileage || ""));
  const [cost, setCost] = useState("");
  const [category, setCategory] = useState<MaintenanceCategory>("Fluids");
  const [parts, setParts] = useState("");
  const [notes, setNotes] = useState("");
  const [receiptPreview, setReceiptPreview] = useState<string | null>(null);
  const [scanSourceDataUrl, setScanSourceDataUrl] = useState<string | null>(
    null
  );
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [scanResultSummary, setScanResultSummary] = useState<string | null>(
    null
  );
  const [scanError, setScanError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const hasAiOcrAccess = planTier === "enthusiast";

  const runGeminiReceiptScan = async (sourceDataUrl: string) => {
    setIsAnalyzing(true);
    setScanError(null);
    setScanResultSummary(null);

    try {
      const { mimeType, base64 } = parseDataUrl(sourceDataUrl);
      const response = await fetch(apiUrl("/api/receipts/analyze"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64: base64,
          mimeType,
          vehicleContext: `${vehicle.year} ${vehicle.make} ${vehicle.model} ${vehicle.trim}`,
        }),
      });

      const payload =
        (await response.json()) as Partial<AnalyzedReceiptResponse> & {
          error?: string;
        };

      if (!response.ok) {
        throw new Error(
          payload.error || "Could not analyze receipt image with Gemini."
        );
      }

      const populatedFields: string[] = [];

      if (typeof payload.totalCost === "number" && payload.totalCost > 0) {
        setCost(payload.totalCost.toFixed(2));
        populatedFields.push(`cost ($${payload.totalCost.toFixed(2)})`);
      }

      if (payload.date && /^\d{4}-\d{2}-\d{2}$/.test(payload.date)) {
        setDate(payload.date);
        populatedFields.push(`date (${payload.date})`);
      }

      if (Array.isArray(payload.parts) && payload.parts.length > 0) {
        setParts(payload.parts.join(", "));
        populatedFields.push(`${payload.parts.length} parts`);
      }

      if (payload.category) {
        setCategory(payload.category);
      }

      if (payload.suggestedTitle && !title.trim()) {
        setTitle(payload.suggestedTitle);
      }

      if (payload.notes && !notes.trim()) {
        const vendorPrefix = payload.vendor ? `${payload.vendor}: ` : "";
        setNotes(`${vendorPrefix}${payload.notes}`.slice(0, 1000));
      }

      if (populatedFields.length > 0) {
        setScanResultSummary(
          `Extracted ${populatedFields.join(", ")}. Review and edit before saving.`
        );
      } else {
        setScanResultSummary(
          payload.confidenceNote ||
            "Image scanned, but no cost, date, or parts lines were legible."
        );
      }
    } catch (err) {
      setScanError(
        err instanceof Error
          ? err.message
          : "Receipt analysis failed. You can still enter fields manually."
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleReceiptChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    if (!hasAiOcrAccess) {
      e.target.value = "";
      onRequireEnthusiastOcr();
      return;
    }

    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg("");
    setScanError(null);
    setScanResultSummary(null);

    try {
      const [compressed, fullDataUrl] = await Promise.all([
        compressReceiptImage(file),
        fileToDataUrl(file),
      ]);
      setReceiptPreview(compressed);
      setScanSourceDataUrl(fullDataUrl);
      await runGeminiReceiptScan(fullDataUrl);
    } catch {
      setErrorMsg("Could not process that image file. Try a JPG or PNG.");
    }
  };

  const handleScanSampleReceipt = async (sampleUrl: string) => {
    if (!hasAiOcrAccess) {
      onRequireEnthusiastOcr();
      return;
    }

    setErrorMsg("");
    setScanError(null);
    setScanResultSummary(null);
    setIsAnalyzing(true);
    try {
      const res = await fetch(sampleUrl);
      if (!res.ok) throw new Error("Sample receipt image could not be loaded.");
      const blob = await res.blob();
      const dataUrl = await fileToDataUrl(blob);
      setReceiptPreview(sampleUrl);
      setScanSourceDataUrl(dataUrl);
      await runGeminiReceiptScan(dataUrl);
    } catch (err) {
      setIsAnalyzing(false);
      setScanError(
        err instanceof Error
          ? err.message
          : "Could not load sample receipt for analysis."
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 2) {
      setErrorMsg("Enter a short service title (at least 2 characters).");
      return;
    }

    setErrorMsg("");
    setIsSaving(true);
    try {
      await onSave({
        title: title.trim(),
        date,
        mileage: parseInt(mileage, 10) || vehicle.mileage,
        category,
        cost: parseFloat(cost) || 0,
        notes: notes.trim(),
        partsUsed: parts
          ? parts
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean)
              .slice(0, 15)
          : [],
        verified: Boolean(receiptPreview),
        receiptImage: receiptPreview || undefined,
      });
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to save maintenance log."
      );
    } finally {
      setIsSaving(false);
    }
  };

  const unitLabel = unit === "km" ? "km" : "mi";

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 dark:bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="log-modal-title"
    >
      <div className="bg-white dark:bg-[#131519] border border-zinc-200 dark:border-zinc-800 shadow-2xl w-full max-w-lg rounded-t-3xl sm:rounded-2xl max-h-[92vh] overflow-y-auto">
        <div className="sm:hidden w-10 h-1 bg-zinc-300 dark:bg-zinc-700 rounded-full mx-auto mt-3" />

        <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800/80 flex items-center justify-between">
          <div>
            <h2
              id="log-modal-title"
              className="text-base font-bold text-zinc-950 dark:text-white flex items-center gap-2"
            >
              <Wrench className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>Log Maintenance Action</span>
            </h2>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
              {vehicle.year} {vehicle.make} {vehicle.model} {vehicle.trim}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {errorMsg && (
            <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/70 rounded-xl text-xs text-red-800 dark:text-red-200">
              {errorMsg}
            </div>
          )}

          {/* AI RECEIPT OCR SECTION — GATED FOR FREE TIER ($9/MO ENTHUSIAST GARAGE) */}
          <div className="space-y-2.5 pb-4 border-b border-zinc-200 dark:border-zinc-800/80">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-zinc-800 dark:text-zinc-200 flex items-center gap-1.5">
                <ScanLine className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>AI Receipt OCR &amp; Auto-Fill</span>
              </span>
              {!hasAiOcrAccess ? (
                <button
                  type="button"
                  onClick={onRequireEnthusiastOcr}
                  className="text-xs text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300 inline-flex items-center gap-1 font-medium whitespace-nowrap"
                >
                  <Lock className="w-3 h-3" />
                  <span>Enthusiast · $9/mo</span>
                </button>
              ) : (
                scanSourceDataUrl &&
                !isAnalyzing && (
                  <button
                    type="button"
                    onClick={() => void runGeminiReceiptScan(scanSourceDataUrl)}
                    className="text-xs text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300 inline-flex items-center gap-1 font-medium whitespace-nowrap"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Re-scan</span>
                  </button>
                )
              )}
            </div>

            {hasAiOcrAccess ? (
              <>
                <div className="flex items-center gap-3">
                  <label className="flex-1 border border-dashed border-zinc-300 dark:border-zinc-700 hover:border-amber-500 dark:hover:border-amber-400 rounded-xl p-3.5 text-center cursor-pointer transition-colors bg-zinc-50 dark:bg-[#0B0C0E]/60">
                    <Upload className="w-4 h-4 text-zinc-500 dark:text-zinc-400 mx-auto mb-1" />
                    <span className="text-xs text-zinc-800 dark:text-zinc-200 block font-medium">
                      {receiptPreview
                        ? "Upload a different receipt photo"
                        : "Snap or upload receipt photo to auto-fill parts, cost & date"}
                    </span>
                    <span className="text-[11px] text-zinc-500 mt-0.5 block">
                      Powered by Gemini Vision · Attaches verified proof badge
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={(e) => void handleReceiptChange(e)}
                      className="hidden"
                    />
                  </label>

                  {receiptPreview && (
                    <div className="relative shrink-0">
                      <img
                        src={receiptPreview}
                        alt="Uploaded receipt preview"
                        referrerPolicy="no-referrer"
                        className="w-16 h-16 object-cover rounded-xl border border-zinc-300 dark:border-zinc-700"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setReceiptPreview(null);
                          setScanSourceDataUrl(null);
                          setScanResultSummary(null);
                          setScanError(null);
                        }}
                        aria-label="Remove receipt photo"
                        className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-zinc-900 border border-zinc-700 rounded-full flex items-center justify-center text-zinc-200 hover:text-white"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                  <span className="text-zinc-500">Test Gemini OCR:</span>
                  {SAMPLE_RECEIPTS.map((sample) => (
                    <button
                      key={sample.url}
                      type="button"
                      disabled={isAnalyzing}
                      onClick={() => void handleScanSampleReceipt(sample.url)}
                      className="text-zinc-700 dark:text-zinc-300 hover:text-amber-600 dark:hover:text-amber-400 disabled:opacity-50 underline decoration-zinc-300 dark:decoration-zinc-700 underline-offset-4 hover:decoration-amber-500 dark:hover:decoration-amber-400 transition-colors whitespace-nowrap"
                    >
                      {sample.label}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={onRequireEnthusiastOcr}
                  className="w-full border border-dashed border-zinc-300 dark:border-zinc-700 hover:border-amber-500/80 dark:hover:border-amber-500/70 rounded-xl p-4 text-left bg-zinc-50 dark:bg-[#0B0C0E]/70 transition-colors flex items-center justify-between gap-4 group"
                >
                  <div className="space-y-0.5">
                    <div className="text-xs font-semibold text-zinc-950 dark:text-white group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">
                      Snap a parts store receipt to auto-fill part numbers &amp;
                      dates
                    </div>
                    <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
                      Free Tier includes basic text logs below. Upgrade to
                      Enthusiast Garage ($9/mo) for Gemini AI Receipt OCR.
                    </p>
                  </div>
                  <span className="shrink-0 h-8 px-3 bg-amber-50 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-500/40 text-amber-700 dark:text-amber-400 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap">
                    <Lock className="w-3 h-3" />
                    <span>Unlock OCR</span>
                  </span>
                </button>
              </div>
            )}

            {isAnalyzing && (
              <div className="p-3 bg-amber-50 dark:bg-amber-500/10 border border-amber-300 dark:border-amber-500/30 rounded-xl text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2.5">
                <Loader2 className="w-4 h-4 text-amber-600 dark:text-amber-400 animate-spin shrink-0" />
                <span>
                  Analyzing receipt photo with Gemini to extract cost, parts,
                  and date...
                </span>
              </div>
            )}

            {scanResultSummary && !isAnalyzing && (
              <div className="p-3 bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800/60 rounded-xl text-xs text-emerald-800 dark:text-emerald-200 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span>{scanResultSummary}</span>
              </div>
            )}

            {scanError && !isAnalyzing && (
              <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/70 rounded-xl text-xs text-red-800 dark:text-red-200 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                <span>{scanError}</span>
              </div>
            )}
          </div>

          {/* BASIC TEXT LOG FIELDS (AVAILABLE ON FREE & ENTHUSIAST) */}
          <div>
            <label
              htmlFor="log-title"
              className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
            >
              Service Action / Title
            </label>
            <input
              id="log-title"
              type="text"
              required
              maxLength={140}
              placeholder="e.g. Engine Oil & Filter Change, Front Brake Service"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full h-10 bg-zinc-50 dark:bg-[#0B0C0E] border border-zinc-300 dark:border-zinc-800 rounded-xl px-3.5 text-sm text-zinc-950 dark:text-white placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="log-date"
                className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
              >
                Date
              </label>
              <input
                id="log-date"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full h-10 bg-zinc-50 dark:bg-[#0B0C0E] border border-zinc-300 dark:border-zinc-800 rounded-xl px-3 text-xs font-mono text-zinc-950 dark:text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label
                htmlFor="log-mileage"
                className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
              >
                Odometer ({unitLabel})
              </label>
              <input
                id="log-mileage"
                type="number"
                min={0}
                max={2000000}
                placeholder="84500"
                value={mileage}
                onChange={(e) => setMileage(e.target.value)}
                className="w-full h-10 bg-zinc-50 dark:bg-[#0B0C0E] border border-zinc-300 dark:border-zinc-800 rounded-xl px-3 text-xs font-mono tabular-nums text-zinc-950 dark:text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label
                htmlFor="log-cost"
                className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
              >
                Total Cost ($)
              </label>
              <input
                id="log-cost"
                type="number"
                step="0.01"
                min={0}
                max={500000}
                placeholder="65.00"
                value={cost}
                onChange={(e) => setCost(e.target.value)}
                className="w-full h-10 bg-zinc-50 dark:bg-[#0B0C0E] border border-zinc-300 dark:border-zinc-800 rounded-xl px-3 text-xs font-mono tabular-nums text-zinc-950 dark:text-white focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="log-category"
              className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
            >
              Category
            </label>
            <select
              id="log-category"
              value={category}
              onChange={(e) =>
                setCategory(e.target.value as MaintenanceCategory)
              }
              className="w-full h-10 bg-zinc-50 dark:bg-[#0B0C0E] border border-zinc-300 dark:border-zinc-800 rounded-xl px-3.5 text-sm text-zinc-950 dark:text-white focus:outline-none focus:border-amber-500"
            >
              <option value="Fluids">Fluids &amp; Filters</option>
              <option value="Brakes">Brakes &amp; Rotors</option>
              <option value="Suspension">Suspension &amp; Steering</option>
              <option value="Engine">Engine &amp; Ignition</option>
              <option value="Tires">Tires &amp; Alignment</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="log-parts"
              className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
            >
              Parts &amp; Brands Used (comma separated)
            </label>
            <input
              id="log-parts"
              type="text"
              placeholder="Mobil 1 0W-20, Wix XP 57060XP, OEM Crush Washer"
              value={parts}
              onChange={(e) => setParts(e.target.value)}
              className="w-full h-10 bg-zinc-50 dark:bg-[#0B0C0E] border border-zinc-300 dark:border-zinc-800 rounded-xl px-3.5 text-sm text-zinc-950 dark:text-white placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:border-amber-500"
            />
          </div>

          <div>
            <label
              htmlFor="log-notes"
              className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
            >
              Torque Specs &amp; Service Notes
            </label>
            <textarea
              id="log-notes"
              rows={2}
              maxLength={1000}
              placeholder="Torqued drain plug to 27 lb-ft, cleaned caliper slide pins..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full bg-zinc-50 dark:bg-[#0B0C0E] border border-zinc-300 dark:border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-zinc-950 dark:text-white placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="pt-2 flex gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 h-11 bg-zinc-100 hover:bg-zinc-200 dark:bg-[#1B1E24] dark:hover:bg-[#23272F] text-zinc-800 dark:text-zinc-200 border border-zinc-300 dark:border-transparent rounded-xl text-sm font-medium transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving || isAnalyzing}
              className="flex-1 h-11 bg-amber-500 hover:bg-amber-400 disabled:bg-zinc-200 dark:disabled:bg-zinc-800 disabled:text-zinc-400 dark:disabled:text-zinc-500 text-zinc-950 rounded-xl text-sm font-semibold transition-colors"
            >
              {isSaving ? "Saving..." : "Save Log Entry"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
