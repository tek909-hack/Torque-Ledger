import React, { useMemo, useState } from "react";
import {
  ArrowLeft,
  BarChart3,
  Building2,
  Check,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Lock,
  Pencil,
  Plus,
  QrCode,
  Search,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { generateSpecs } from "../data/specsEngine";
import {
  DistanceUnit,
  MaintenanceCategory,
  MaintenanceRecord,
  Vehicle,
  VerifiedFluidSpecs,
} from "../types/torque";
import { FluidSpecsPanel } from "./FluidSpecsPanel";
import { NhtsaSafetyPanel } from "./NhtsaSafetyPanel";

interface VehicleDashboardProps {
  vehicle: Vehicle;
  records: MaintenanceRecord[];
  unit: DistanceUnit;
  isBuyerPacketUnlocked: boolean;
  onBackToGarage: () => void;
  onOpenLogModal: () => void;
  onOpenImportHistory: () => void;
  onOpenAnalytics: () => void;
  onGenerateBuyerPacket: () => void;
  onUpdateMileage: (vehicleId: string, mileage: number) => Promise<void>;
  onSaveVerifiedSpecs: (
    vehicleId: string,
    specs: VerifiedFluidSpecs
  ) => Promise<void>;
  onDeleteRecord: (vehicleId: string, recordId: string) => Promise<void>;
  onDeleteVehicle: (vehicleId: string) => Promise<void>;
  onInspectReceipt: (record: MaintenanceRecord) => void;
}

const CATEGORIES: Array<"All" | MaintenanceCategory> = [
  "All",
  "Fluids",
  "Brakes",
  "Suspension",
  "Engine",
  "Tires",
];

export const VehicleDashboard: React.FC<VehicleDashboardProps> = ({
  vehicle,
  records,
  unit,
  isBuyerPacketUnlocked,
  onBackToGarage,
  onOpenLogModal,
  onOpenImportHistory,
  onOpenAnalytics,
  onGenerateBuyerPacket,
  onUpdateMileage,
  onSaveVerifiedSpecs,
  onDeleteRecord,
  onDeleteVehicle,
  onInspectReceipt,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<
    "All" | MaintenanceCategory
  >("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [isEditingMileage, setIsEditingMileage] = useState(false);
  const [mileageDraft, setMileageDraft] = useState(String(vehicle.mileage));
  const [confirmDeleteRecordId, setConfirmDeleteRecordId] = useState<
    string | null
  >(null);
  const [confirmDeleteVehicle, setConfirmDeleteVehicle] = useState(false);

  const { parts } = useMemo(
    () => generateSpecs(vehicle.make, vehicle.engine, vehicle.displacement),
    [vehicle.make, vehicle.engine, vehicle.displacement]
  );

  const filteredRecords = useMemo(() => {
    return records.filter((rec) => {
      const matchesCat =
        selectedCategory === "All" || rec.category === selectedCategory;
      const q = searchQuery.trim().toLowerCase();
      const matchesQuery =
        !q ||
        rec.title.toLowerCase().includes(q) ||
        rec.notes.toLowerCase().includes(q) ||
        rec.partsUsed.some((p) => p.toLowerCase().includes(q));
      return matchesCat && matchesQuery;
    });
  }, [records, selectedCategory, searchQuery]);

  const totalInvested = records.reduce((sum, r) => sum + r.cost, 0);
  const verifiedCount = records.filter((r) => r.verified).length;
  const unitLabel = unit === "km" ? "km" : "mi";

  const handleSaveMileage = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseInt(mileageDraft, 10);
    if (!Number.isNaN(parsed) && parsed >= 0) {
      await onUpdateMileage(vehicle.id, parsed);
    }
    setIsEditingMileage(false);
  };

  return (
    <div className="space-y-8">
      {/* VEHICLE HEADER BANNER */}
      <section className="bg-white dark:bg-[#131519] border border-zinc-200 dark:border-zinc-800/90 shadow-xs dark:shadow-none rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBackToGarage}
            className="inline-flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Garage</span>
          </button>

          {confirmDeleteVehicle ? (
            <div className="flex items-center gap-2 text-xs">
              <span className="text-red-600 dark:text-red-300">
                Remove vehicle &amp; logs?
              </span>
              <button
                type="button"
                onClick={() => void onDeleteVehicle(vehicle.id)}
                className="px-2.5 py-1 bg-red-600 hover:bg-red-500 text-white font-semibold rounded-md transition-colors"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteVehicle(false)}
                className="px-2.5 py-1 bg-zinc-200 hover:bg-zinc-300 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-300 rounded-md transition-colors"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDeleteVehicle(true)}
              className="text-xs text-zinc-500 hover:text-red-600 dark:hover:text-red-400 transition-colors"
            >
              Remove vehicle
            </button>
          )}
        </div>

        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-1.5">
            <div className="text-xs text-zinc-600 dark:text-zinc-400 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>{vehicle.driveType}</span>
              <span aria-hidden="true">·</span>
              <span>{vehicle.engine}</span>
              {vehicle.fuelType && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{vehicle.fuelType}</span>
                </>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-white">
              {vehicle.year} {vehicle.make} {vehicle.model} {vehicle.trim}
            </h1>
            <p className="text-xs font-mono text-zinc-600 dark:text-zinc-400">
              VIN {vehicle.vin}
            </p>
          </div>

          {/* KEY METRICS STRIP */}
          <div className="flex flex-wrap items-center gap-6 sm:gap-8">
            <div>
              <div className="text-xs text-zinc-500">Current Odometer</div>
              {isEditingMileage ? (
                <form
                  onSubmit={handleSaveMileage}
                  className="flex items-center gap-1.5 mt-1"
                >
                  <input
                    type="number"
                    min={0}
                    max={2000000}
                    value={mileageDraft}
                    onChange={(e) => setMileageDraft(e.target.value)}
                    className="w-28 bg-zinc-50 dark:bg-[#0B0C0E] border border-amber-500 rounded-lg px-2 py-1 text-sm font-mono tabular-nums text-zinc-950 dark:text-white focus:outline-none"
                    autoFocus
                  />
                  <button
                    type="submit"
                    aria-label="Save odometer"
                    className="p-1.5 bg-amber-500 text-zinc-950 rounded-lg hover:bg-amber-400"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMileageDraft(String(vehicle.mileage));
                    setIsEditingMileage(true);
                  }}
                  className="group flex items-center gap-1.5 text-lg font-bold font-mono tabular-nums text-zinc-950 dark:text-white hover:text-amber-600 dark:hover:text-amber-400 transition-colors mt-0.5"
                >
                  <span>
                    {vehicle.mileage.toLocaleString()} {unitLabel}
                  </span>
                  <Pencil className="w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500 group-hover:text-amber-600 dark:group-hover:text-amber-400" />
                </button>
              )}
            </div>

            <div>
              <div className="text-xs text-zinc-500">Total Invested</div>
              <div className="text-lg font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
                ${totalInvested.toFixed(2)}
              </div>
            </div>

            <div>
              <div className="text-xs text-zinc-500">Verified Proof</div>
              <div className="text-lg font-bold font-mono tabular-nums text-zinc-950 dark:text-white mt-0.5">
                {verifiedCount}/{records.length}
              </div>
            </div>
          </div>
        </div>

        {/* PRIMARY WORKSPACE ACTIONS */}
        <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800/80 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenLogModal}
            className="h-10 px-4 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-sm rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Log Maintenance</span>
          </button>
          <button
            type="button"
            onClick={onOpenImportHistory}
            className="h-10 px-4 bg-zinc-100 hover:bg-zinc-200 dark:bg-[#1B1E24] dark:hover:bg-[#23272F] text-zinc-800 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700/80 font-medium text-sm rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-4 h-4 text-sky-600 dark:text-sky-400" />
            <span>Import Carfax PDF</span>
          </button>
          <button
            type="button"
            onClick={onGenerateBuyerPacket}
            className="h-10 px-4 bg-zinc-100 hover:bg-zinc-200 dark:bg-[#1B1E24] dark:hover:bg-[#23272F] text-zinc-800 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700/80 font-medium text-sm rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            {isBuyerPacketUnlocked ? (
              <>
                <QrCode className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>Open Sale Ledger / PDF Packet</span>
              </>
            ) : (
              <>
                <FileText className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>Generate Shareable Sale Ledger / PDF Packet</span>
                <span className="text-xs font-mono text-amber-600 dark:text-amber-400 inline-flex items-center gap-1">
                  <Lock className="w-3 h-3" />
                  $19
                </span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={onOpenAnalytics}
            className="h-10 px-4 bg-zinc-100 hover:bg-zinc-200 dark:bg-[#1B1E24] dark:hover:bg-[#23272F] text-zinc-800 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700/80 font-medium text-sm rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <BarChart3 className="w-4 h-4 text-zinc-600 dark:text-zinc-300" />
            <span>Maintenance Analytics</span>
          </button>
        </div>
      </section>

      {/* MAIN TWO-COLUMN WORKSPACE: SPECS & SAFETY LEFT, SERVICE LOGS RIGHT */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: NHTSA RECALLS, MULTI-SOURCE FLUID CAPACITIES & OEM PART CROSS-REFERENCES */}
        <div className="lg:col-span-5 space-y-6">
          <NhtsaSafetyPanel vehicle={vehicle} variant="dashboard" />

          <FluidSpecsPanel
            vehicle={vehicle}
            onSaveVerifiedSpecs={onSaveVerifiedSpecs}
          />

          {/* OEM PART CROSS-REFERENCES */}
          <section className="bg-white dark:bg-[#131519] border border-zinc-200 dark:border-zinc-800/90 shadow-xs dark:shadow-none rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800/80">
              <h2 className="text-base font-semibold text-zinc-950 dark:text-white">
                OEM Part Cross-References
              </h2>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
                Factory part numbers matched to trusted aftermarket equivalents
              </p>
            </div>

            <div className="divide-y divide-zinc-200 dark:divide-zinc-800/80">
              {parts.map((part) => (
                <div
                  key={part.category}
                  className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-zinc-50 dark:hover:bg-zinc-900/50 transition-colors"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-sm font-medium text-zinc-950 dark:text-white">
                      {part.category}
                    </div>
                    <div className="text-xs font-mono text-zinc-600 dark:text-zinc-400 truncate">
                      OEM{" "}
                      <span className="text-zinc-900 dark:text-zinc-200">
                        {part.oemNumber}
                      </span>{" "}
                      · {part.aftermarketBrand}{" "}
                      <span className="text-amber-600 dark:text-amber-400">
                        {part.aftermarketNumber}
                      </span>
                    </div>
                  </div>
                  <a
                    href={part.buyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-8 px-3 bg-zinc-100 hover:bg-zinc-200 dark:bg-[#1B1E24] dark:hover:bg-[#23272F] text-zinc-800 dark:text-zinc-200 border border-zinc-300 dark:border-zinc-700/80 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>Find</span>
                    <ExternalLink className="w-3 h-3 text-zinc-500 dark:text-zinc-400" />
                  </a>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN: SERVICE HISTORY LOGS */}
        <section className="lg:col-span-7 bg-white dark:bg-[#131519] border border-zinc-200 dark:border-zinc-800/90 shadow-xs dark:shadow-none rounded-2xl overflow-hidden">
          <div className="p-5 border-b border-zinc-200 dark:border-zinc-800/80 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-zinc-950 dark:text-white">
                  Service History ({records.length})
                </h2>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
                  Chronological maintenance logs and verified receipt proofs
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={onOpenImportHistory}
                  className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:text-sky-700 dark:hover:text-sky-300 transition-colors whitespace-nowrap"
                >
                  Import Carfax PDF
                </button>
                <span
                  aria-hidden="true"
                  className="text-zinc-300 dark:text-zinc-700"
                >
                  ·
                </span>
                <button
                  type="button"
                  onClick={onOpenLogModal}
                  className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300 transition-colors whitespace-nowrap"
                >
                  + Add entry
                </button>
              </div>
            </div>

            {/* SEARCH + CATEGORY FILTER BAR */}
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-zinc-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search services, parts, or torque notes..."
                  className="w-full h-9 bg-zinc-50 dark:bg-[#0B0C0E] border border-zinc-300 dark:border-zinc-800 rounded-lg pl-9 pr-3 text-xs text-zinc-950 dark:text-white placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:border-amber-500 transition-colors"
                />
              </div>

              <div className="flex items-center gap-1 p-1 bg-zinc-100 dark:bg-[#0B0C0E] border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-x-auto">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      selectedCategory === cat
                        ? "bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-xs dark:shadow-none"
                        : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-200"
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {filteredRecords.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                {records.length === 0
                  ? "No service records logged for this vehicle yet."
                  : "No maintenance entries match your current filter."}
              </p>
              {records.length === 0 ? (
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={onOpenLogModal}
                    className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-xs rounded-lg transition-colors"
                  >
                    Log First Service
                  </button>
                  <button
                    type="button"
                    onClick={onOpenImportHistory}
                    className="px-4 py-2 bg-zinc-100 hover:bg-zinc-200 dark:bg-[#1B1E24] dark:hover:bg-[#23272F] border border-zinc-300 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 font-medium text-xs rounded-lg transition-colors"
                  >
                    Import Carfax PDF
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory("All");
                    setSearchQuery("");
                  }}
                  className="text-xs text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300 underline underline-offset-4"
                >
                  Reset filters
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800/80">
              {filteredRecords.map((record) => (
                <article
                  key={record.id}
                  className="p-5 hover:bg-zinc-50 dark:hover:bg-zinc-900/35 transition-colors space-y-3"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-1 min-w-0">
                      <h3 className="text-sm sm:text-base font-semibold text-zinc-950 dark:text-white">
                        {record.title}
                      </h3>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-600 dark:text-zinc-400">
                        <span className="font-mono tabular-nums">
                          {record.date}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {record.mileage > 0
                            ? `${record.mileage.toLocaleString()} ${unitLabel}`
                            : "Odometer N/A"}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="text-amber-600 dark:text-amber-400/90 font-medium">
                          {record.category}
                        </span>
                        {record.source === "carfax_import" && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400 font-medium">
                              <FileSpreadsheet className="w-3.5 h-3.5" />
                              Carfax import
                            </span>
                          </>
                        )}
                        {record.shopName && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 text-zinc-700 dark:text-zinc-300">
                              <Building2 className="w-3 h-3 text-zinc-400 dark:text-zinc-500" />
                              {record.shopName}
                            </span>
                          </>
                        )}
                        {record.verified && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                              <ShieldCheck className="w-3.5 h-3.5" />
                              Receipt verified
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      {record.source === "carfax_import" &&
                      record.cost === 0 ? (
                        <div className="text-xs font-mono text-zinc-500">
                          History only
                        </div>
                      ) : (
                        <div className="text-sm sm:text-base font-mono font-bold tabular-nums text-zinc-950 dark:text-white">
                          ${record.cost.toFixed(2)}
                        </div>
                      )}
                    </div>
                  </div>

                  {record.notes && (
                    <p className="text-xs sm:text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                      {record.notes}
                    </p>
                  )}

                  {record.partsUsed.length > 0 && (
                    <p className="text-xs font-mono text-zinc-600 dark:text-zinc-400">
                      <span className="text-zinc-500">Parts: </span>
                      {record.partsUsed.join(" · ")}
                    </p>
                  )}

                  <div className="flex items-center justify-between gap-3 pt-1">
                    {record.receiptImage ? (
                      <button
                        type="button"
                        onClick={() => onInspectReceipt(record)}
                        className="group inline-flex items-center gap-2.5 text-left"
                      >
                        <img
                          src={record.receiptImage}
                          alt={`Receipt proof for ${record.title}`}
                          referrerPolicy="no-referrer"
                          className="w-16 h-12 object-cover rounded-lg border border-zinc-300 dark:border-zinc-700 group-hover:border-amber-500 dark:group-hover:border-amber-400 transition-colors"
                        />
                        <span className="text-xs text-zinc-600 dark:text-zinc-400 group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">
                          Inspect receipt proof
                        </span>
                      </button>
                    ) : (
                      <span className="text-xs text-zinc-500">
                        No receipt photo attached
                      </span>
                    )}

                    {confirmDeleteRecordId === record.id ? (
                      <div className="flex items-center gap-2 text-xs">
                        <button
                          type="button"
                          onClick={async () => {
                            await onDeleteRecord(vehicle.id, record.id);
                            setConfirmDeleteRecordId(null);
                          }}
                          className="px-2.5 py-1 bg-red-600 hover:bg-red-500 text-white font-medium rounded-md"
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteRecordId(null)}
                          className="px-2.5 py-1 text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteRecordId(record.id)}
                        aria-label={`Delete ${record.title}`}
                        className="p-1.5 text-zinc-400 dark:text-zinc-500 hover:text-red-600 dark:hover:text-red-400 transition-colors rounded-md"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
