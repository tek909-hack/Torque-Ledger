import { apiUrl } from "../lib/api";
import React, { useEffect, useState } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { NhtsaSafetyReport, Vehicle } from "../types/torque";

const clientSafetyCache = new Map<string, NhtsaSafetyReport>();

export function useNhtsaSafety(
  vehicle: Pick<Vehicle, "year" | "make" | "model">
) {
  const cacheKey = `${vehicle.year}|${vehicle.make.toLowerCase()}|${vehicle.model.toLowerCase()}`;
  const [report, setReport] = useState<NhtsaSafetyReport | null>(
    () => clientSafetyCache.get(cacheKey) || null
  );
  const [isLoading, setIsLoading] = useState<boolean>(
    () => !clientSafetyCache.has(cacheKey)
  );
  const [error, setError] = useState<string | null>(null);
  const [refreshNonce, setRefreshNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const cached = refreshNonce === 0 ? clientSafetyCache.get(cacheKey) : null;
    if (cached) {
      setReport(cached);
      setIsLoading(false);
      setError(null);
      return;
    }

    setIsLoading(true);
    setError(null);

    const params = new URLSearchParams({
      year: vehicle.year,
      make: vehicle.make,
      model: vehicle.model,
    });

    fetch(apiUrl(`/api/nhtsa/safety?${params.toString()}`))
      .then(async (res) => {
        const data = (await res.json()) as Partial<NhtsaSafetyReport> & {
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error || "Could not fetch NHTSA safety data.");
        }
        return data as NhtsaSafetyReport;
      })
      .then((data) => {
        if (cancelled) return;
        clientSafetyCache.set(cacheKey, data);
        setReport(data);
        setIsLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err instanceof Error
            ? err.message
            : "Federal NHTSA safety check is temporarily unavailable."
        );
        setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [cacheKey, vehicle.year, vehicle.make, vehicle.model, refreshNonce]);

  return {
    report,
    isLoading,
    error,
    refresh: () => setRefreshNonce((n) => n + 1),
  };
}

interface NhtsaSafetyPanelProps {
  vehicle: Vehicle;
  variant?: "dashboard" | "packet";
}

export const NhtsaSafetyPanel: React.FC<NhtsaSafetyPanelProps> = ({
  vehicle,
  variant = "dashboard",
}) => {
  const { report, isLoading, error, refresh } = useNhtsaSafety(vehicle);
  const [expandedCampaign, setExpandedCampaign] = useState<string | null>(null);
  const [showAllRecalls, setShowAllRecalls] = useState(false);

  const nhtsaVinUrl = `https://www.nhtsa.gov/recalls?vin=${encodeURIComponent(
    vehicle.vin
  )}`;

  // COMPACT BUYER PACKET VARIANT
  if (variant === "packet") {
    return (
      <section className="space-y-4 pb-7 border-b border-zinc-200 dark:border-zinc-800/80">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex items-center gap-2">
            {isLoading ? (
              <Loader2 className="w-4 h-4 text-amber-600 dark:text-amber-400 animate-spin" />
            ) : report && report.recallCount === 0 ? (
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            )}
            <h3 className="text-base font-semibold text-zinc-950 dark:text-white">
              Federal NHTSA Recall &amp; Safety Check
            </h3>
          </div>
          <a
            href={nhtsaVinUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="no-print text-xs text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300 inline-flex items-center gap-1 font-medium"
          >
            <span>Verify VIN completion on NHTSA.gov</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>

        {isLoading ? (
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            Querying live NHTSA database for {vehicle.year} {vehicle.make}{" "}
            {vehicle.model} recalls and owner complaints...
          </p>
        ) : error ? (
          <p className="text-xs text-zinc-600 dark:text-zinc-400">{error}</p>
        ) : report ? (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div className="border-t border-zinc-200 dark:border-zinc-800 pt-2.5">
                <div className="text-zinc-500">Model-Year Recalls</div>
                <div
                  className={`text-base font-bold font-mono tabular-nums mt-0.5 ${
                    report.recallCount === 0
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-amber-600 dark:text-amber-400"
                  }`}
                >
                  {report.recallCount}{" "}
                  {report.recallCount === 1 ? "Campaign" : "Campaigns"}
                </div>
              </div>

              <div className="border-t border-zinc-200 dark:border-zinc-800 pt-2.5">
                <div className="text-zinc-500">NHTSA Owner Complaints</div>
                <div className="text-base font-bold font-mono tabular-nums text-zinc-950 dark:text-white mt-0.5">
                  {report.complaintCount.toLocaleString()}
                </div>
              </div>

              <div className="border-t border-zinc-200 dark:border-zinc-800 pt-2.5">
                <div className="text-zinc-500">VIN-Specific Status</div>
                <div className="text-xs text-zinc-700 dark:text-zinc-300 mt-1">
                  {report.recallCount === 0
                    ? "No federal recalls issued for this model year"
                    : "Confirm open/completed recall status via NHTSA VIN lookup"}
                </div>
              </div>
            </div>

            {report.recalls.length > 0 && (
              <div className="divide-y divide-zinc-200 dark:divide-zinc-800/80 text-xs pt-1">
                {report.recalls.slice(0, 5).map((r) => (
                  <div
                    key={r.campaignNumber}
                    className="py-2 flex flex-col sm:flex-row sm:items-baseline justify-between gap-1.5"
                  >
                    <div className="min-w-0">
                      <span className="font-mono font-semibold text-amber-600 dark:text-amber-400">
                        {r.campaignNumber}
                      </span>
                      <span className="text-zinc-400 dark:text-zinc-600 mx-1.5">
                        ·
                      </span>
                      <span className="text-zinc-800 dark:text-zinc-200 font-medium">
                        {r.component}
                      </span>
                    </div>
                    <span className="font-mono text-zinc-500 shrink-0">
                      {r.reportReceivedDate || "NHTSA"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}
      </section>
    );
  }

  // FULL INTERACTIVE DASHBOARD VARIANT
  const visibleRecalls =
    report && !showAllRecalls
      ? report.recalls.slice(0, 3)
      : report?.recalls || [];

  return (
    <section className="bg-white dark:bg-[#131519] border border-zinc-200 dark:border-zinc-800/90 shadow-xs dark:shadow-none rounded-2xl overflow-hidden">
      <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800/80 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-zinc-950 dark:text-white flex items-center gap-2">
            {isLoading ? (
              <Loader2 className="w-4 h-4 text-amber-600 dark:text-amber-400 animate-spin" />
            ) : report && report.recallCount === 0 ? (
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            )}
            <span>NHTSA Safety &amp; Recalls</span>
          </h2>
          <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
            Live federal safety campaigns &amp; owner complaints for{" "}
            {vehicle.year} {vehicle.make} {vehicle.model}
          </p>
        </div>

        <button
          type="button"
          onClick={refresh}
          disabled={isLoading}
          aria-label="Refresh NHTSA safety check"
          className="p-1.5 text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white disabled:opacity-40 rounded-lg transition-colors"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`}
          />
        </button>
      </div>

      {isLoading ? (
        <div className="p-5 flex items-center gap-2.5 text-xs text-zinc-600 dark:text-zinc-400">
          <Loader2 className="w-4 h-4 text-amber-600 dark:text-amber-400 animate-spin shrink-0" />
          <span>Querying live federal NHTSA database...</span>
        </div>
      ) : error ? (
        <div className="p-5 space-y-2.5 text-xs">
          <p className="text-red-700 dark:text-red-300 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            <span>{error}</span>
          </p>
          <button
            type="button"
            onClick={refresh}
            className="text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300 font-medium underline underline-offset-4"
          >
            Retry NHTSA check
          </button>
        </div>
      ) : report ? (
        <div className="divide-y divide-zinc-200 dark:divide-zinc-800/80">
          {/* SUMMARY METRICS STRIP */}
          <div className="px-5 py-4 grid grid-cols-2 gap-4">
            <div>
              <div className="text-xs text-zinc-500">Federal Recalls</div>
              <div
                className={`text-lg font-bold font-mono tabular-nums mt-0.5 ${
                  report.recallCount === 0
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-amber-600 dark:text-amber-400"
                }`}
              >
                {report.recallCount === 0
                  ? "0 Recalls"
                  : `${report.recallCount} Campaign${
                      report.recallCount === 1 ? "" : "s"
                    }`}
              </div>
            </div>
            <div>
              <div className="text-xs text-zinc-500">NHTSA Complaints</div>
              <div className="text-lg font-bold font-mono tabular-nums text-zinc-950 dark:text-white mt-0.5">
                {report.complaintCount.toLocaleString()}
              </div>
              {(report.crashComplaints > 0 || report.fireComplaints > 0) && (
                <div className="text-[11px] font-mono text-zinc-600 dark:text-zinc-400 mt-0.5">
                  {report.crashComplaints > 0 &&
                    `${report.crashComplaints} crash`}
                  {report.crashComplaints > 0 && report.fireComplaints > 0
                    ? " · "
                    : ""}
                  {report.fireComplaints > 0 && `${report.fireComplaints} fire`}
                </div>
              )}
            </div>
          </div>

          {/* RECALL CAMPAIGNS LIST */}
          {report.recalls.length === 0 ? (
            <div className="px-5 py-4 text-xs text-emerald-700 dark:text-emerald-300/90 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>
                No NHTSA safety recall campaigns reported for the{" "}
                {vehicle.year} {vehicle.make} {vehicle.model}.
              </span>
            </div>
          ) : (
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800/70">
              {visibleRecalls.map((recall) => {
                const isExpanded = expandedCampaign === recall.campaignNumber;
                return (
                  <div key={recall.campaignNumber} className="px-5 py-3.5">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedCampaign(
                          isExpanded ? null : recall.campaignNumber
                        )
                      }
                      className="w-full text-left flex items-start justify-between gap-3 group"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                          <span className="font-mono font-semibold text-amber-600 dark:text-amber-400">
                            {recall.campaignNumber}
                          </span>
                          {recall.reportReceivedDate && (
                            <>
                              <span
                                aria-hidden="true"
                                className="text-zinc-400 dark:text-zinc-600"
                              >
                                ·
                              </span>
                              <span className="font-mono text-zinc-600 dark:text-zinc-400">
                                {recall.reportReceivedDate}
                              </span>
                            </>
                          )}
                          {(recall.parkIt || recall.parkOutside) && (
                            <span className="inline-flex items-center gap-1 text-red-600 dark:text-red-400 font-semibold">
                              <AlertOctagon className="w-3.5 h-3.5" />
                              {recall.parkIt ? "Do Not Drive" : "Park Outside"}
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-medium text-zinc-800 dark:text-zinc-200 group-hover:text-zinc-950 dark:group-hover:text-white transition-colors">
                          {recall.component}
                        </div>
                      </div>
                      <span className="text-zinc-400 dark:text-zinc-500 group-hover:text-zinc-700 dark:group-hover:text-zinc-300 pt-0.5 shrink-0">
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </span>
                    </button>

                    {isExpanded && (
                      <div className="mt-3 pt-3 border-t border-zinc-200 dark:border-zinc-800/80 space-y-2.5 text-xs leading-relaxed">
                        {recall.summary && (
                          <div>
                            <div className="text-zinc-500 font-medium mb-0.5">
                              Summary
                            </div>
                            <p className="text-zinc-700 dark:text-zinc-300">
                              {recall.summary}
                            </p>
                          </div>
                        )}
                        {recall.consequence && (
                          <div>
                            <div className="text-zinc-500 font-medium mb-0.5">
                              Safety Risk
                            </div>
                            <p className="text-zinc-700 dark:text-zinc-300">
                              {recall.consequence}
                            </p>
                          </div>
                        )}
                        {recall.remedy && (
                          <div>
                            <div className="text-zinc-500 font-medium mb-0.5">
                              Dealer Remedy (Free)
                            </div>
                            <p className="text-emerald-700 dark:text-emerald-300/90">
                              {recall.remedy}
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {report.recalls.length > 3 && (
                <div className="px-5 py-2.5">
                  <button
                    type="button"
                    onClick={() => setShowAllRecalls((prev) => !prev)}
                    className="text-xs font-medium text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300"
                  >
                    {showAllRecalls
                      ? "Show fewer recalls"
                      : `Show all ${report.recalls.length} recall campaigns`}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* TOP COMPLAINT COMPONENTS */}
          {report.topComplaintComponents.length > 0 && (
            <div className="px-5 py-4 space-y-2">
              <div className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Most Reported NHTSA Owner Complaint Areas
              </div>
              <div className="space-y-1.5">
                {report.topComplaintComponents.map((item) => (
                  <div
                    key={item.component}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="text-zinc-700 dark:text-zinc-300 truncate">
                      {item.component}
                    </span>
                    <span className="font-mono tabular-nums text-zinc-600 dark:text-zinc-400 shrink-0">
                      {item.count}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* VIN COMPLETION VERIFICATION FOOTER */}
          <div className="px-5 py-3.5 bg-zinc-50 dark:bg-[#0B0C0E]/55 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-zinc-600 dark:text-zinc-500">
              Check if recalls are open on this exact VIN
            </span>
            <a
              href={nhtsaVinUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300 font-semibold inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span>NHTSA.gov VIN Lookup</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      ) : null}
    </section>
  );
};
