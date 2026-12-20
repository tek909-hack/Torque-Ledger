import { apiUrl } from "../lib/api";
import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  CheckSquare,
  FileSpreadsheet,
  FileText,
  Loader2,
  Square,
  Upload,
  X,
} from "lucide-react";
import {
  DistanceUnit,
  ImportedHistoryCandidate,
  MaintenanceCategory,
  MaintenanceRecord,
  ParsedHistoryReport,
  Vehicle,
} from "../types/torque";

interface ImportHistoryModalProps {
  vehicle: Vehicle;
  existingRecords: MaintenanceRecord[];
  unit: DistanceUnit;
  onClose: () => void;
  onImportRecords: (
    entries: Array<
      Omit<MaintenanceRecord, "id" | "ownerId" | "vehicleId" | "isPublicLedger">
    >
  ) => Promise<void>;
}

const CATEGORIES: MaintenanceCategory[] = [
  "Fluids",
  "Brakes",
  "Suspension",
  "Engine",
  "Tires",
];

function fileToBase64(
  file: File
): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read selected file."));
    reader.onload = () => {
      const result = String(reader.result || "");
      const match = result.match(/^data:([^;]+);base64,(.+)$/);
      if (!match) {
        reject(new Error("Unsupported file encoding."));
        return;
      }
      resolve({ mimeType: match[1] || file.type, base64: match[2] });
    };
    reader.readAsDataURL(file);
  });
}

function buildSampleCarfaxTranscript(vehicle: Vehicle): string {
  const baseMiles = Math.max(42000, vehicle.mileage || 78000);
  const m1 = Math.max(5000, baseMiles - 34200);
  const m2 = Math.max(10000, baseMiles - 24800);
  const m3 = Math.max(15000, baseMiles - 14900);
  const m4 = Math.max(20000, baseMiles - 6150);

  return `CARFAX Vehicle History Report
Vehicle: ${vehicle.year} ${vehicle.make} ${vehicle.model} ${vehicle.trim}
VIN: ${vehicle.vin}
Engine: ${vehicle.engine} | Drivetrain: ${vehicle.driveType}

DETAILED HISTORY

05/14/2021 | ${m1.toLocaleString()} mi | ${vehicle.make} of Austin — Austin, TX
- Maintenance inspection completed
- Recommended maintenance performed
- Oil and filter changed (Full Synthetic)
- Tires rotated and pressure checked
- Cabin air filter replaced

08/19/2022 | ${m2.toLocaleString()} mi | Precision Auto Works — Round Rock, TX
- Brake fluid flushed/changed
- Front brake pads replaced
- Front brake rotor(s) resurfaced
- Four wheel alignment performed

06/08/2023 | ${m3.toLocaleString()} mi | ${vehicle.make} of Austin — Austin, TX
- 60,000 mile service performed
- Engine oil and filter changed
- Engine air filter replaced
- Automatic transmission fluid drained and filled
- Coolant/antifreeze flushed/changed

01/22/2024 | ${m4.toLocaleString()} mi | Discount Tire — Cedar Park, TX
- Four tires mounted and balanced (Michelin Pilot Sport All Season 4)
- TPMS sensors inspected and reset
- Tire condition and pressure checked

02/02/2024 | — | Texas Motor Vehicle Dept.
- Registration issued or renewed (non-service administrative entry)`;
}

function isPotentialDuplicate(
  candidate: ImportedHistoryCandidate,
  existing: MaintenanceRecord[]
): boolean {
  return existing.some((rec) => {
    if (rec.date !== candidate.date) return false;
    const mileageClose =
      candidate.mileage === 0 ||
      rec.mileage === 0 ||
      Math.abs(rec.mileage - candidate.mileage) <= 150;
    const titleWords = candidate.title
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length > 3);
    const recTitleLower = rec.title.toLowerCase();
    const titleOverlap =
      titleWords.length === 0 ||
      titleWords.some((w) => recTitleLower.includes(w));
    return mileageClose && titleOverlap;
  });
}

export const ImportHistoryModal: React.FC<ImportHistoryModalProps> = ({
  vehicle,
  existingRecords,
  unit,
  onClose,
  onImportRecords,
}) => {
  const [inputMode, setInputMode] = useState<"file" | "paste">("file");
  const [pastedText, setPastedText] = useState("");
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);

  const [parsedReport, setParsedReport] = useState<ParsedHistoryReport | null>(
    null
  );
  const [editableRecords, setEditableRecords] = useState<
    ImportedHistoryCandidate[]
  >([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [duplicateIds, setDuplicateIds] = useState<Set<string>>(new Set());
  const [isImporting, setIsImporting] = useState(false);

  const unitLabel = unit === "km" ? "km" : "mi";
  const vehicleContext = `${vehicle.year} ${vehicle.make} ${vehicle.model} ${vehicle.trim} (VIN ${vehicle.vin})`;

  const applyParsedReport = (report: ParsedHistoryReport) => {
    setParsedReport(report);
    setEditableRecords(report.records);

    const dupSet = new Set<string>();
    const selSet = new Set<string>();
    for (const rec of report.records) {
      if (isPotentialDuplicate(rec, existingRecords)) {
        dupSet.add(rec.tempId);
      } else {
        selSet.add(rec.tempId);
      }
    }
    setDuplicateIds(dupSet);
    setSelectedIds(selSet);
  };

  const runParseRequest = async (body: {
    fileBase64?: string;
    mimeType?: string;
    pastedText?: string;
  }) => {
    setIsParsing(true);
    setParseError(null);
    try {
      const response = await fetch(apiUrl("/api/history/parse"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...body,
          vehicleContext,
        }),
      });

      const payload =
        (await response.json()) as Partial<ParsedHistoryReport> & {
          error?: string;
        };

      if (!response.ok) {
        throw new Error(
          payload.error || "Could not parse vehicle history report."
        );
      }

      const report: ParsedHistoryReport = {
        reportSource: payload.reportSource || "Carfax / Service History Report",
        detectedVin: payload.detectedVin || null,
        detectedVehicleSummary: payload.detectedVehicleSummary || "",
        summaryNote: payload.summaryNote || "",
        records: Array.isArray(payload.records) ? payload.records : [],
      };

      applyParsedReport(report);
    } catch (err) {
      setParseError(
        err instanceof Error
          ? err.message
          : "Failed to parse service history document."
      );
    } finally {
      setIsParsing(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";

    if (file.size > 15 * 1024 * 1024) {
      setParseError(
        "File exceeds 15 MB limit. Try a smaller PDF or screenshot."
      );
      return;
    }

    setUploadedFileName(file.name);
    setParseError(null);

    try {
      const { base64, mimeType } = await fileToBase64(file);
      await runParseRequest({ fileBase64: base64, mimeType });
    } catch (err) {
      setParseError(
        err instanceof Error
          ? err.message
          : "Could not read file. Upload a PDF, PNG, or JPG."
      );
    }
  };

  const handleParsePastedText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pastedText.trim().length < 20) {
      setParseError(
        "Paste at least a few lines of service history text from Carfax or your dealer portal."
      );
      return;
    }
    setUploadedFileName("Pasted Carfax / Dealer Text");
    await runParseRequest({ pastedText: pastedText.trim() });
  };

  const handleRunSampleCarfax = async () => {
    const sampleText = buildSampleCarfaxTranscript(vehicle);
    setUploadedFileName(`Sample_CARFAX_${vehicle.year}_${vehicle.model}.pdf`);
    await runParseRequest({ pastedText: sampleText });
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === editableRecords.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(editableRecords.map((r) => r.tempId)));
    }
  };

  const updateCandidate = (
    tempId: string,
    patch: Partial<ImportedHistoryCandidate>
  ) => {
    setEditableRecords((prev) =>
      prev.map((rec) => (rec.tempId === tempId ? { ...rec, ...patch } : rec))
    );
  };

  const selectedRecords = useMemo(
    () => editableRecords.filter((r) => selectedIds.has(r.tempId)),
    [editableRecords, selectedIds]
  );

  const vinMatches = Boolean(
    parsedReport?.detectedVin &&
      parsedReport.detectedVin.toUpperCase() === vehicle.vin.toUpperCase()
  );
  const vinMismatch = Boolean(
    parsedReport?.detectedVin &&
      parsedReport.detectedVin.toUpperCase() !== vehicle.vin.toUpperCase()
  );

  const handleConfirmImport = async () => {
    if (selectedRecords.length === 0) return;
    setIsImporting(true);
    setParseError(null);
    try {
      const isCarfax = (parsedReport?.reportSource || "")
        .toLowerCase()
        .includes("carfax");

      const formattedEntries = selectedRecords.map((rec) => {
        const shopPrefix = rec.shopName ? `${rec.shopName} — ` : "";
        const mergedNotes = rec.notes
          ? `${shopPrefix}${rec.notes}`.slice(0, 1000)
          : rec.shopName || "Imported from historical service report.";

        return {
          title: rec.title.trim().slice(0, 140),
          date: rec.date,
          mileage: rec.mileage,
          category: rec.category,
          cost: rec.cost,
          notes: mergedNotes,
          partsUsed: rec.partsUsed,
          verified: false,
          source: (isCarfax ? "carfax_import" : "shop_invoice") as
            | "carfax_import"
            | "shop_invoice",
          shopName: rec.shopName || undefined,
        };
      });

      await onImportRecords(formattedEntries);
      onClose();
    } catch (err) {
      setParseError(
        err instanceof Error
          ? err.message
          : "Failed to save imported service history."
      );
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 dark:bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-history-title"
    >
      <div className="bg-white dark:bg-[#131519] border border-zinc-200 dark:border-zinc-800 shadow-2xl w-full max-w-2xl rounded-t-3xl sm:rounded-2xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="sm:hidden w-10 h-1 bg-zinc-300 dark:bg-zinc-700 rounded-full mx-auto mt-3 shrink-0" />

        {/* HEADER */}
        <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800/80 flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2
              id="import-history-title"
              className="text-base font-bold text-zinc-950 dark:text-white flex items-center gap-2"
            >
              <FileSpreadsheet className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>Import Carfax / Dealer Service History</span>
            </h2>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
              {vehicle.year} {vehicle.make} {vehicle.model} {vehicle.trim} · VIN{" "}
              <span className="font-mono">{vehicle.vin}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close import modal"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* SCROLLABLE BODY */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {parseError && (
            <div className="p-3.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/70 rounded-xl text-xs text-red-800 dark:text-red-200 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
              <span>{parseError}</span>
            </div>
          )}

          {/* STEP 1: UPLOAD OR PASTE */}
          {!parsedReport ? (
            <div className="space-y-4">
              <p className="text-xs sm:text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                Upload a{" "}
                <strong className="text-zinc-950 dark:text-white">
                  Carfax PDF
                </strong>
                , a printed{" "}
                <strong className="text-zinc-950 dark:text-white">
                  CARFAX Car Care
                </strong>{" "}
                report, or dealer service history PDF. Gemini automatically
                extracts dates, mileage, shops, and service items while skipping
                title/registration rows.
              </p>

              {/* MODE SWITCHER */}
              <div className="inline-flex p-1 bg-zinc-100 dark:bg-[#0B0C0E] border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs">
                <button
                  type="button"
                  onClick={() => setInputMode("file")}
                  className={`px-3.5 py-1.5 rounded-lg font-medium transition-colors ${
                    inputMode === "file"
                      ? "bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-xs dark:shadow-none"
                      : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-200"
                  }`}
                >
                  Upload PDF / Screenshot
                </button>
                <button
                  type="button"
                  onClick={() => setInputMode("paste")}
                  className={`px-3.5 py-1.5 rounded-lg font-medium transition-colors ${
                    inputMode === "paste"
                      ? "bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-xs dark:shadow-none"
                      : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-200"
                  }`}
                >
                  Paste Carfax Text
                </button>
              </div>

              {isParsing ? (
                <div className="border border-amber-300 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/5 rounded-2xl p-8 text-center space-y-3">
                  <Loader2 className="w-7 h-7 text-amber-600 dark:text-amber-400 animate-spin mx-auto" />
                  <div className="space-y-1">
                    <div className="text-sm font-semibold text-zinc-950 dark:text-white">
                      Parsing service history with Gemini...
                    </div>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400">
                      Reading {uploadedFileName || "document"}, extracting
                      dates, odometer readings, shops, and maintenance items.
                    </p>
                  </div>
                </div>
              ) : inputMode === "file" ? (
                <label className="block border border-dashed border-zinc-300 dark:border-zinc-700 hover:border-amber-500 dark:hover:border-amber-400 rounded-2xl p-8 text-center cursor-pointer transition-colors bg-zinc-50 dark:bg-[#0B0C0E]/65">
                  <Upload className="w-6 h-6 text-amber-600 dark:text-amber-400 mx-auto mb-2.5" />
                  <span className="text-sm font-semibold text-zinc-950 dark:text-white block">
                    Choose Carfax PDF or Service History Screenshot
                  </span>
                  <span className="text-xs text-zinc-600 dark:text-zinc-400 mt-1 block">
                    Supports multi-page PDF, PNG, JPG, or WebP up to 15 MB
                  </span>
                  <input
                    type="file"
                    accept="application/pdf,image/png,image/jpeg,image/webp"
                    onChange={(e) => void handleFileChange(e)}
                    className="hidden"
                  />
                </label>
              ) : (
                <form onSubmit={handleParsePastedText} className="space-y-3">
                  <textarea
                    rows={7}
                    value={pastedText}
                    onChange={(e) => setPastedText(e.target.value)}
                    placeholder="Copy and paste the Detailed History table from CARFAX Car Care or your dealership portal here..."
                    className="w-full bg-zinc-50 dark:bg-[#0B0C0E] border border-zinc-300 dark:border-zinc-800 rounded-xl p-3.5 text-xs font-mono text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:border-amber-500"
                  />
                  <button
                    type="submit"
                    className="h-10 px-4 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-xs rounded-xl transition-colors"
                  >
                    Extract Service Records
                  </button>
                </form>
              )}

              {/* ONE-CLICK LIVE SAMPLE TEST */}
              {!isParsing && (
                <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800/80 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <span className="text-zinc-600 dark:text-zinc-400">
                    Don&apos;t have a Carfax PDF handy right now?
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleRunSampleCarfax()}
                    className="text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300 font-semibold inline-flex items-center gap-1.5 underline decoration-amber-500/40 underline-offset-4 transition-colors"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Test with Sample Carfax Report</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            /* STEP 2: REVIEW & SELECT EXTRACTED RECORDS */
            <div className="space-y-4">
              {/* PARSED SUMMARY HEADER */}
              <div className="p-4 bg-zinc-50 dark:bg-[#0B0C0E] border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{parsedReport.reportSource}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setParsedReport(null);
                      setEditableRecords([]);
                      setSelectedIds(new Set());
                      setParseError(null);
                    }}
                    className="text-xs text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white underline underline-offset-4"
                  >
                    Upload different file
                  </button>
                </div>

                {parsedReport.summaryNote && (
                  <p className="text-xs text-zinc-700 dark:text-zinc-300">
                    {parsedReport.summaryNote}
                  </p>
                )}

                {vinMatches && (
                  <div className="text-xs text-emerald-600 dark:text-emerald-400/90 font-mono">
                    VIN verified match: {parsedReport.detectedVin}
                  </div>
                )}

                {vinMismatch && (
                  <div className="p-2.5 bg-amber-50 dark:bg-amber-500/10 border border-amber-300 dark:border-amber-500/40 rounded-lg text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <span>
                      Report VIN{" "}
                      <strong className="font-mono">
                        {parsedReport.detectedVin}
                      </strong>{" "}
                      differs from this vehicle&apos;s VIN (
                      <strong className="font-mono">{vehicle.vin}</strong>).
                      Verify before importing.
                    </span>
                  </div>
                )}
              </div>

              {editableRecords.length === 0 ? (
                <div className="p-8 text-center border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-2">
                  <p className="text-sm text-zinc-800 dark:text-zinc-300 font-medium">
                    No maintenance entries were detected in that document.
                  </p>
                  <p className="text-xs text-zinc-500">
                    Make sure the uploaded PDF includes the Detailed History
                    service rows.
                  </p>
                </div>
              ) : (
                <>
                  {/* SELECTION TOOLBAR */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={toggleSelectAll}
                      className="inline-flex items-center gap-1.5 text-zinc-800 dark:text-zinc-200 hover:text-amber-600 dark:hover:text-amber-400 font-medium transition-colors"
                    >
                      {selectedIds.size === editableRecords.length ? (
                        <CheckSquare className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                      ) : (
                        <Square className="w-4 h-4 text-zinc-400 dark:text-zinc-500" />
                      )}
                      <span>
                        {selectedIds.size} of {editableRecords.length} selected
                      </span>
                    </button>
                    <span className="text-zinc-500">
                      Carfax reports omit prices — edit cost if known or leave
                      at $0
                    </span>
                  </div>

                  {/* EXTRACTED RECORDS LIST */}
                  <div className="divide-y divide-zinc-200 dark:divide-zinc-800/90 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden bg-zinc-50 dark:bg-[#0B0C0E]/55">
                    {editableRecords.map((rec) => {
                      const isSelected = selectedIds.has(rec.tempId);
                      const isDup = duplicateIds.has(rec.tempId);

                      return (
                        <div
                          key={rec.tempId}
                          className={`p-4 space-y-2.5 transition-colors ${
                            isSelected
                              ? "bg-white dark:bg-[#131519]/70"
                              : "opacity-55"
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            <button
                              type="button"
                              onClick={() => toggleSelect(rec.tempId)}
                              aria-label={`Select ${rec.title}`}
                              className="mt-0.5 text-amber-600 dark:text-amber-400 shrink-0"
                            >
                              {isSelected ? (
                                <CheckSquare className="w-4 h-4" />
                              ) : (
                                <Square className="w-4 h-4 text-zinc-400 dark:text-zinc-600" />
                              )}
                            </button>

                            <div className="flex-1 min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
                                  {rec.title}
                                </h3>
                                {isDup && (
                                  <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                                    Possible duplicate · unchecked
                                  </span>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-600 dark:text-zinc-400">
                                <span className="font-mono tabular-nums text-zinc-800 dark:text-zinc-200">
                                  {rec.date}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums">
                                  {rec.mileage > 0
                                    ? `${rec.mileage.toLocaleString()} ${unitLabel}`
                                    : "Mileage not listed"}
                                </span>
                                {rec.shopName && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400">
                                      <Building2 className="w-3 h-3" />
                                      {rec.shopName}
                                    </span>
                                  </>
                                )}
                              </div>

                              {rec.notes && (
                                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed pt-0.5">
                                  {rec.notes}
                                </p>
                              )}

                              {rec.partsUsed.length > 0 && (
                                <p className="text-[11px] font-mono text-zinc-500">
                                  Items: {rec.partsUsed.join(" · ")}
                                </p>
                              )}
                            </div>
                          </div>

                          {/* INLINE CATEGORY + OPTIONAL COST CONTROLS */}
                          <div className="pl-7 flex flex-wrap items-center gap-3 text-xs">
                            <label className="inline-flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400">
                              <span>Category</span>
                              <select
                                value={rec.category}
                                onChange={(e) =>
                                  updateCandidate(rec.tempId, {
                                    category: e.target
                                      .value as MaintenanceCategory,
                                  })
                                }
                                className="h-7 bg-zinc-50 dark:bg-[#0B0C0E] border border-zinc-300 dark:border-zinc-800 rounded-lg px-2 text-xs text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-amber-500"
                              >
                                {CATEGORIES.map((cat) => (
                                  <option key={cat} value={cat}>
                                    {cat}
                                  </option>
                                ))}
                              </select>
                            </label>

                            <label className="inline-flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400">
                              <span>Cost ($)</span>
                              <input
                                type="number"
                                min={0}
                                max={500000}
                                step="0.01"
                                value={rec.cost === 0 ? "" : rec.cost}
                                placeholder="0.00"
                                onChange={(e) =>
                                  updateCandidate(rec.tempId, {
                                    cost: Math.max(
                                      0,
                                      parseFloat(e.target.value) || 0
                                    ),
                                  })
                                }
                                className="w-24 h-7 bg-zinc-50 dark:bg-[#0B0C0E] border border-zinc-300 dark:border-zinc-800 rounded-lg px-2 text-xs font-mono tabular-nums text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-amber-500"
                              />
                            </label>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* FOOTER */}
        <div className="px-6 py-4 border-t border-zinc-200 dark:border-zinc-800/80 flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 bg-zinc-100 hover:bg-zinc-200 dark:bg-[#1B1E24] dark:hover:bg-[#23272F] text-zinc-800 dark:text-zinc-200 border border-zinc-300 dark:border-transparent rounded-xl text-sm font-medium transition-colors"
          >
            Cancel
          </button>
          {parsedReport && (
            <button
              type="button"
              disabled={selectedRecords.length === 0 || isImporting}
              onClick={() => void handleConfirmImport()}
              className="h-10 px-5 bg-amber-500 hover:bg-amber-400 disabled:bg-zinc-200 dark:disabled:bg-zinc-800 disabled:text-zinc-400 dark:disabled:text-zinc-500 text-zinc-950 font-semibold text-sm rounded-xl transition-colors inline-flex items-center gap-2"
            >
              {isImporting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Importing...</span>
                </>
              ) : (
                <span>
                  Import {selectedRecords.length} Service Record
                  {selectedRecords.length === 1 ? "" : "s"}
                </span>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
