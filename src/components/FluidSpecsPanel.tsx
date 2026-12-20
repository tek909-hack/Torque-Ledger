import { apiUrl } from "../lib/api";
import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Globe,
  Loader2,
  Pencil,
  RefreshCw,
  ShieldCheck,
  X,
} from "lucide-react";
import { generateSpecs } from "../data/specsEngine";
import {
  FluidSpec,
  SpecConfidence,
  Vehicle,
  VerifiedFluidSpecs,
} from "../types/torque";

interface FluidSpecsPanelProps {
  vehicle: Vehicle;
  onSaveVerifiedSpecs: (
    vehicleId: string,
    specs: VerifiedFluidSpecs
  ) => Promise<void>;
}

function getConfidenceBadge(confidence?: SpecConfidence, isManual?: boolean) {
  if (isManual) {
    return {
      label: "Owner confirmed",
      className: "text-sky-700 dark:text-sky-300",
    };
  }
  if (confidence === "high") {
    return {
      label: "Sources agree",
      className: "text-emerald-600 dark:text-emerald-400",
    };
  }
  if (confidence === "conflict") {
    return {
      label: "Check variant",
      className: "text-amber-700 dark:text-amber-400",
    };
  }
  if (confidence === "medium") {
    return {
      label: "Verified",
      className: "text-zinc-600 dark:text-zinc-400",
    };
  }
  return null;
}

export const FluidSpecsPanel: React.FC<FluidSpecsPanelProps> = ({
  vehicle,
  onSaveVerifiedSpecs,
}) => {
  const [isVerifying, setIsVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [expandedFluidName, setExpandedFluidName] = useState<string | null>(
    null
  );
  const [showCitations, setShowCitations] = useState(false);

  // Inline manual override state
  const [editingFluidIndex, setEditingFluidIndex] = useState<number | null>(
    null
  );
  const [draftCapacity, setDraftCapacity] = useState("");
  const [draftViscosity, setDraftViscosity] = useState("");
  const [draftTorque, setDraftTorque] = useState("");
  const [draftNotes, setDraftNotes] = useState("");
  const [isSavingOverride, setIsSavingOverride] = useState(false);

  const baselineSpecs = useMemo(
    () => generateSpecs(vehicle.make, vehicle.engine, vehicle.displacement),
    [vehicle.make, vehicle.engine, vehicle.displacement]
  );

  const verified = vehicle.verifiedFluidSpecs;
  const activeFluids: FluidSpec[] = verified?.fluids?.length
    ? verified.fluids
    : baselineSpecs.fluids;

  const isMultiSourceVerified = Boolean(verified && verified.fluids.length > 0);

  const handleRunVerification = async (forceRefresh = false) => {
    setIsVerifying(true);
    setVerifyError(null);
    setEditingFluidIndex(null);

    try {
      const response = await fetch(apiUrl("/api/specs/verify"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          year: vehicle.year,
          make: vehicle.make,
          model: vehicle.model,
          trim: vehicle.trim,
          engine: vehicle.engine,
          displacement: vehicle.displacement,
          driveType: vehicle.driveType,
          forceRefresh,
        }),
      });

      const payload = (await response.json()) as Partial<VerifiedFluidSpecs> & {
        error?: string;
      };

      if (!response.ok || !Array.isArray(payload.fluids)) {
        throw new Error(
          payload.error ||
            "Could not cross-check fluid capacities from external sources."
        );
      }

      const verifiedPayload: VerifiedFluidSpecs = {
        vehicleKey:
          payload.vehicleKey ||
          `${vehicle.year}|${vehicle.make}|${vehicle.model}`,
        verifiedAt: payload.verifiedAt || new Date().toISOString(),
        sourceSummary:
          payload.sourceSummary ||
          "Cross-checked across multiple automotive service references.",
        sourcesCheckedCount: payload.sourcesCheckedCount || 2,
        fluids: payload.fluids,
        citations: Array.isArray(payload.citations) ? payload.citations : [],
      };

      await onSaveVerifiedSpecs(vehicle.id, verifiedPayload);
      setShowCitations(true);
    } catch (err) {
      setVerifyError(
        err instanceof Error
          ? err.message
          : "Multi-source fluid verification failed. Please try again."
      );
    } finally {
      setIsVerifying(false);
    }
  };

  const startEditingFluid = (index: number, fluid: FluidSpec) => {
    setEditingFluidIndex(index);
    setDraftCapacity(fluid.capacity);
    setDraftViscosity(fluid.viscosity);
    setDraftTorque(fluid.torqueSpec);
    setDraftNotes(fluid.notes);
  };

  const handleSaveManualOverride = async (index: number) => {
    const cleanCapacity = draftCapacity.trim();
    if (!cleanCapacity) return;

    setIsSavingOverride(true);
    try {
      const updatedFluids = activeFluids.map((item, i) =>
        i === index
          ? {
              ...item,
              capacity: cleanCapacity.slice(0, 100),
              viscosity: (draftViscosity.trim() || item.viscosity).slice(
                0,
                140
              ),
              torqueSpec: (draftTorque.trim() || item.torqueSpec).slice(0, 100),
              notes: draftNotes.trim().slice(0, 360),
              isManualOverride: true,
              confidence: "high" as SpecConfidence,
            }
          : item
      );

      const nextSpecRecord: VerifiedFluidSpecs = verified
        ? {
            ...verified,
            verifiedAt: new Date().toISOString(),
            fluids: updatedFluids,
          }
        : {
            vehicleKey: `${vehicle.year}|${vehicle.make.toLowerCase()}|${vehicle.model.toLowerCase()}`,
            verifiedAt: new Date().toISOString(),
            sourceSummary:
              "Includes owner-confirmed fluid specifications from factory manual.",
            sourcesCheckedCount: 1,
            fluids: updatedFluids,
            citations: [],
          };

      await onSaveVerifiedSpecs(vehicle.id, nextSpecRecord);
      setEditingFluidIndex(null);
    } finally {
      setIsSavingOverride(false);
    }
  };

  const verifiedDateLabel = verified?.verifiedAt
    ? new Date(verified.verifiedAt).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : null;

  return (
    <section className="bg-white dark:bg-[#131519] border border-zinc-200 dark:border-zinc-800/90 shadow-xs dark:shadow-none rounded-2xl overflow-hidden">
      {/* HEADER */}
      <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800/80 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-zinc-950 dark:text-white">
                Factory Fluid Capacities
              </h2>
              {isMultiSourceVerified ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>
                    Verified · {verified?.sourcesCheckedCount || 2} sources
                  </span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-400">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>VIN Estimate</span>
                </span>
              )}
            </div>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5 leading-relaxed">
              {isMultiSourceVerified
                ? verified?.sourceSummary
                : `Estimated from ${vehicle.displacement}L displacement — cross-check OEM manuals & lubricant charts for exact ${vehicle.year} ${vehicle.make} ${vehicle.model} capacities.`}
            </p>
          </div>

          <button
            type="button"
            disabled={isVerifying}
            onClick={() => void handleRunVerification(isMultiSourceVerified)}
            className={`h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              isMultiSourceVerified
                ? "bg-zinc-100 hover:bg-zinc-200 dark:bg-[#1B1E24] dark:hover:bg-[#23272F] text-zinc-800 dark:text-zinc-200 border border-zinc-300 dark:border-zinc-700/80"
                : "bg-amber-500 hover:bg-amber-400 text-zinc-950"
            } disabled:opacity-50`}
          >
            {isVerifying ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Checking...</span>
              </>
            ) : isMultiSourceVerified ? (
              <>
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Re-verify</span>
              </>
            ) : (
              <>
                <Globe className="w-3.5 h-3.5" />
                <span>Cross-Check Sources</span>
              </>
            )}
          </button>
        </div>

        {isVerifying && (
          <div className="p-3 bg-amber-50 dark:bg-amber-500/10 border border-amber-300 dark:border-amber-500/35 rounded-xl text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
            <Loader2 className="w-4 h-4 text-amber-600 dark:text-amber-400 animate-spin shrink-0 mt-0.5" />
            <span>
              Cross-checking {vehicle.year} {vehicle.make} {vehicle.model}{" "}
              {vehicle.engine} ({vehicle.driveType}) across OEM owner&apos;s
              manuals, AMSOIL, Valvoline, and repair databases...
            </span>
          </div>
        )}

        {verifyError && !isVerifying && (
          <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/70 rounded-xl text-xs text-red-800 dark:text-red-200 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            <span>{verifyError}</span>
          </div>
        )}
      </div>

      {/* FLUID ROWS */}
      <div className="divide-y divide-zinc-200 dark:divide-zinc-800/80">
        {activeFluids.map((fluid, idx) => {
          const isEditing = editingFluidIndex === idx;
          const hasReadings =
            Array.isArray(fluid.sourceReadings) &&
            fluid.sourceReadings.length > 0;
          const isExpanded = expandedFluidName === fluid.name;
          const badge = getConfidenceBadge(
            fluid.confidence,
            fluid.isManualOverride
          );

          return (
            <div key={`${fluid.name}-${idx}`} className="p-5 space-y-2">
              {isEditing ? (
                <div className="space-y-3 bg-zinc-50 dark:bg-[#0B0C0E] border border-zinc-300 dark:border-zinc-800 rounded-xl p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-zinc-950 dark:text-white">
                      Edit {fluid.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => setEditingFluidIndex(null)}
                      aria-label="Cancel fluid edit"
                      className="text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                        Exact Capacity
                      </label>
                      <input
                        type="text"
                        value={draftCapacity}
                        onChange={(e) => setDraftCapacity(e.target.value)}
                        placeholder="e.g. 6.0 Quarts (5.7 L)"
                        className="w-full h-8 bg-white dark:bg-[#131519] border border-zinc-300 dark:border-zinc-700 rounded-lg px-2.5 text-xs font-mono text-zinc-950 dark:text-white focus:outline-none focus:border-amber-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                        Viscosity / OEM Spec
                      </label>
                      <input
                        type="text"
                        value={draftViscosity}
                        onChange={(e) => setDraftViscosity(e.target.value)}
                        placeholder="e.g. 5W-20 Motorcraft"
                        className="w-full h-8 bg-white dark:bg-[#131519] border border-zinc-300 dark:border-zinc-700 rounded-lg px-2.5 text-xs font-mono text-zinc-950 dark:text-white focus:outline-none focus:border-amber-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                      Torque Spec
                    </label>
                    <input
                      type="text"
                      value={draftTorque}
                      onChange={(e) => setDraftTorque(e.target.value)}
                      className="w-full h-8 bg-white dark:bg-[#131519] border border-zinc-300 dark:border-zinc-700 rounded-lg px-2.5 text-xs text-zinc-950 dark:text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                      Service Notes
                    </label>
                    <textarea
                      rows={2}
                      value={draftNotes}
                      onChange={(e) => setDraftNotes(e.target.value)}
                      className="w-full bg-white dark:bg-[#131519] border border-zinc-300 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-950 dark:text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingFluidIndex(null)}
                      className="h-8 px-3 text-xs text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={isSavingOverride || !draftCapacity.trim()}
                      onClick={() => void handleSaveManualOverride(idx)}
                      className="h-8 px-3 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 font-semibold text-xs rounded-lg inline-flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{isSavingOverride ? "Saving..." : "Save Spec"}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="text-sm font-semibold text-zinc-950 dark:text-white">
                          {fluid.name}
                        </span>
                        {badge && (
                          <span
                            className={`text-[11px] font-medium ${badge.className}`}
                          >
                            · {badge.label}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-sm font-mono font-semibold tabular-nums text-amber-600 dark:text-amber-400 text-right">
                        {fluid.capacity}
                      </span>
                      <button
                        type="button"
                        onClick={() => startEditingFluid(idx, fluid)}
                        title={`Override ${fluid.name} spec`}
                        aria-label={`Edit ${fluid.name} specification`}
                        className="p-1 text-zinc-400 hover:text-zinc-900 dark:text-zinc-500 dark:hover:text-zinc-200 rounded transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="text-xs font-mono text-sky-700 dark:text-sky-300">
                    {fluid.viscosity}
                  </div>

                  <div className="text-xs text-zinc-600 dark:text-zinc-400 flex flex-wrap gap-x-2">
                    <span>{fluid.torqueSpec}</span>
                    <span aria-hidden="true">·</span>
                    <span>Interval: {fluid.interval}</span>
                  </div>

                  {fluid.notes && (
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed pt-0.5">
                      {fluid.notes}
                    </p>
                  )}

                  {fluid.discrepancyNote && (
                    <div className="p-2.5 bg-amber-50 dark:bg-amber-500/10 border border-amber-300/80 dark:border-amber-500/35 rounded-lg text-[11px] text-amber-900 dark:text-amber-200 flex items-start gap-2">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      <span>{fluid.discrepancyNote}</span>
                    </div>
                  )}

                  {hasReadings && (
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedFluidName(isExpanded ? null : fluid.name)
                        }
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200 transition-colors"
                      >
                        {isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                        <span>
                          Compare {fluid.sourceReadings!.length} source
                          {fluid.sourceReadings!.length === 1 ? "" : "s"}
                        </span>
                      </button>

                      {isExpanded && (
                        <div className="mt-2 bg-zinc-50 dark:bg-[#0B0C0E] border border-zinc-200 dark:border-zinc-800 rounded-xl divide-y divide-zinc-200 dark:divide-zinc-800/80 text-[11px]">
                          {fluid.sourceReadings!.map((reading, rIdx) => (
                            <div
                              key={`${reading.sourceName}-${rIdx}`}
                              className="px-3 py-2 flex items-baseline justify-between gap-3"
                            >
                              <span className="font-medium text-zinc-700 dark:text-zinc-300">
                                {reading.sourceName}
                              </span>
                              <span className="font-mono text-zinc-900 dark:text-zinc-100 text-right">
                                {reading.reportedCapacity}
                                {reading.reportedSpec && (
                                  <span className="text-zinc-500 dark:text-zinc-400">
                                    {" "}
                                    · {reading.reportedSpec}
                                  </span>
                                )}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          );
        })}
      </div>

      {/* VERIFIED CITATIONS FOOTER */}
      {isMultiSourceVerified && (
        <div className="px-5 py-3.5 bg-zinc-50 dark:bg-[#0B0C0E]/60 border-t border-zinc-200 dark:border-zinc-800/80 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>
                Saved to vehicle specs
                {verifiedDateLabel ? ` · ${verifiedDateLabel}` : ""}
              </span>
            </span>

            {verified?.citations && verified.citations.length > 0 && (
              <button
                type="button"
                onClick={() => setShowCitations((prev) => !prev)}
                className="text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300 font-medium inline-flex items-center gap-1"
              >
                <span>
                  {showCitations
                    ? "Hide web sources"
                    : `View ${verified.citations.length} web sources`}
                </span>
                {showCitations ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            )}
          </div>

          {showCitations &&
            verified?.citations &&
            verified.citations.length > 0 && (
              <div className="space-y-1 pt-1 border-t border-zinc-200 dark:border-zinc-800/80">
                {verified.citations.map((cit) => (
                  <a
                    key={cit.url}
                    href={cit.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-2 py-1 text-[11px] text-zinc-700 dark:text-zinc-300 hover:text-amber-600 dark:hover:text-amber-400 transition-colors"
                  >
                    <span className="truncate">{cit.title}</span>
                    <span className="font-mono text-zinc-500 inline-flex items-center gap-1 shrink-0">
                      <span>{cit.domain}</span>
                      <ExternalLink className="w-3 h-3" />
                    </span>
                  </a>
                ))}
              </div>
            )}
        </div>
      )}
    </section>
  );
};
