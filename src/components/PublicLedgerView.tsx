import React, { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import {
  ArrowLeft,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  Globe,
  Lock,
  Printer,
  Share2,
  ShieldCheck,
} from "lucide-react";
import { generateSpecs } from "../data/specsEngine";
import { DistanceUnit, MaintenanceRecord, Vehicle } from "../types/torque";
import { NhtsaSafetyPanel } from "./NhtsaSafetyPanel";

interface PublicLedgerViewProps {
  vehicle: Vehicle;
  records: MaintenanceRecord[];
  unit: DistanceUnit;
  isOwner: boolean;
  isBuyerPacketUnlocked: boolean;
  isReadOnlyGuestLink?: boolean;
  onBackToDashboard: () => void;
  onRequestBuyerPacketCheckout: () => void;
  onTogglePublicLedger?: (nextPublic: boolean) => Promise<void>;
  onInspectReceipt: (record: MaintenanceRecord) => void;
}

export const PublicLedgerView: React.FC<PublicLedgerViewProps> = ({
  vehicle,
  records,
  unit,
  isOwner,
  isBuyerPacketUnlocked,
  isReadOnlyGuestLink = false,
  onBackToDashboard,
  onRequestBuyerPacketCheckout,
  onTogglePublicLedger,
  onInspectReceipt,
}) => {
  const [qrCodeUrl, setQrCodeUrl] = useState("");
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedListingBlurb, setCopiedListingBlurb] = useState(false);
  const [isUpdatingVisibility, setIsUpdatingVisibility] = useState(false);

  const canAccessPacket = isBuyerPacketUnlocked || isReadOnlyGuestLink;

  const { fluids: baselineFluids, parts } = useMemo(
    () => generateSpecs(vehicle.make, vehicle.engine, vehicle.displacement),
    [vehicle.make, vehicle.engine, vehicle.displacement]
  );

  const hasVerifiedFluids = Boolean(
    vehicle.verifiedFluidSpecs?.fluids &&
      vehicle.verifiedFluidSpecs.fluids.length > 0
  );
  const fluids = hasVerifiedFluids
    ? vehicle.verifiedFluidSpecs!.fluids
    : baselineFluids;

  const shareUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/?view=ledger&slug=${encodeURIComponent(
          vehicle.publicSlug
        )}`
      : `https://torqueledger.io/v/${vehicle.publicSlug}`;

  useEffect(() => {
    QRCode.toDataURL(shareUrl, {
      width: 360,
      margin: 2,
      color: { dark: "#0B0C0E", light: "#FFFFFF" },
    })
      .then(setQrCodeUrl)
      .catch(console.error);
  }, [shareUrl]);

  const totalInvested = records.reduce((sum, r) => sum + r.cost, 0);
  const verifiedCount = records.filter((r) => r.verified).length;
  const verifiedPct =
    records.length > 0 ? Math.round((verifiedCount / records.length) * 100) : 0;
  const unitLabel = unit === "km" ? "km" : "mi";

  const copyText = async (text: string, onDone: () => void) => {
    try {
      await navigator.clipboard.writeText(text);
      onDone();
    } catch {
      const el = document.createElement("textarea");
      el.value = text;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
      onDone();
    }
  };

  const handleCopyLink = () => {
    if (!canAccessPacket) {
      onRequestBuyerPacketCheckout();
      return;
    }
    void copyText(shareUrl, () => {
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2400);
    });
  };

  const handleCopyMarketplaceBlurb = () => {
    if (!canAccessPacket) {
      onRequestBuyerPacketCheckout();
      return;
    }
    const blurb = [
      `${vehicle.year} ${vehicle.make} ${vehicle.model} ${vehicle.trim} — Verified Maintenance Ledger`,
      `VIN: ${vehicle.vin} | Odometer: ${vehicle.mileage.toLocaleString()} ${unitLabel}`,
      `Documented Service History: ${records.length} logged services ($${totalInvested.toFixed(
        0
      )} documented, ${verifiedCount} receipt-verified)`,
      `Inspect full receipt thumbnails, OEM part cross-references, and chronological timeline: ${shareUrl}`,
    ].join("\n");

    void copyText(blurb, () => {
      setCopiedListingBlurb(true);
      window.setTimeout(() => setCopiedListingBlurb(false), 2600);
    });
  };

  const handleExportPdf = () => {
    if (!canAccessPacket) {
      onRequestBuyerPacketCheckout();
      return;
    }
    window.print();
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* TOOLBAR */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToDashboard}
          className="inline-flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>
            {isReadOnlyGuestLink ? "Open TorqueLedger" : "Back to Dashboard"}
          </span>
        </button>

        {canAccessPacket ? (
          <div className="flex flex-wrap items-center gap-2">
            {isOwner && onTogglePublicLedger && (
              <button
                type="button"
                disabled={isUpdatingVisibility}
                onClick={async () => {
                  setIsUpdatingVisibility(true);
                  try {
                    await onTogglePublicLedger(!vehicle.isPublicLedger);
                  } finally {
                    setIsUpdatingVisibility(false);
                  }
                }}
                className="h-9 px-3 bg-white hover:bg-zinc-100 dark:bg-[#131519] dark:hover:bg-[#1B1E24] border border-zinc-300 dark:border-zinc-800 rounded-lg text-xs font-medium text-zinc-800 dark:text-zinc-200 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                {vehicle.isPublicLedger ? (
                  <>
                    <Globe className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Public Link Live</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
                    <span>Private Only</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={handleCopyMarketplaceBlurb}
              className="h-9 px-3 bg-white hover:bg-zinc-100 dark:bg-[#131519] dark:hover:bg-[#1B1E24] border border-zinc-300 dark:border-zinc-800 rounded-lg text-xs font-medium text-zinc-800 dark:text-zinc-200 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              {copiedListingBlurb ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Listing Copy Ready</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
                  <span>Copy BaT / C&amp;B Blurb</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleExportPdf}
              className="h-9 px-3 bg-white hover:bg-zinc-100 dark:bg-[#131519] dark:hover:bg-[#1B1E24] border border-zinc-300 dark:border-zinc-800 rounded-lg text-xs font-medium text-zinc-800 dark:text-zinc-200 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
              <span>Export PDF / Print</span>
            </button>

            <button
              type="button"
              onClick={handleCopyLink}
              className="h-9 px-3.5 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold rounded-lg text-xs inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              {copiedLink ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Link Copied</span>
                </>
              ) : (
                <>
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Copy Read-Only Link</span>
                </>
              )}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onRequestBuyerPacketCheckout}
            className="h-9 px-4 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold rounded-lg text-xs inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Generate Shareable Sale Ledger / PDF Packet — $19</span>
          </button>
        )}
      </div>

      {/* PAYWALL TRIGGER 1 GATE BANNER (WHEN NOT YET UNLOCKED FOR THIS VEHICLE) */}
      {!canAccessPacket && (
        <section className="bg-white dark:bg-[#131519] border border-amber-400/70 dark:border-amber-500/40 shadow-xs dark:shadow-none rounded-2xl p-6 sm:p-8 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
                <FileText className="w-4 h-4" />
                <span>Buyer Packet Export · $19 One-Time</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-white">
                Generate Shareable Sale Ledger &amp; PDF Packet
              </h1>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                Package your{" "}
                <strong className="text-zinc-900 dark:text-zinc-200">
                  {vehicle.year} {vehicle.make} {vehicle.model} {vehicle.trim}
                </strong>{" "}
                with verified receipt thumbnails, OEM part cross-references,
                printable PDF export, and a public read-only link formatted for{" "}
                <strong className="text-zinc-900 dark:text-zinc-200">
                  Bring a Trailer
                </strong>
                ,{" "}
                <strong className="text-zinc-900 dark:text-zinc-200">
                  Cars &amp; Bids
                </strong>
                , and{" "}
                <strong className="text-zinc-900 dark:text-zinc-200">
                  Facebook Marketplace
                </strong>
                .
              </p>
            </div>

            <div className="shrink-0">
              <button
                type="button"
                onClick={onRequestBuyerPacketCheckout}
                className="w-full sm:w-auto h-11 px-5 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-sm rounded-xl transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <Lock className="w-4 h-4" />
                <span>Unlock Buyer Packet — $19</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-zinc-200 dark:border-zinc-800/80 text-xs">
            <div className="space-y-1">
              <div className="text-zinc-500">Service Proof Compiled</div>
              <div className="text-sm font-mono font-semibold text-zinc-950 dark:text-white">
                {records.length} logs · {verifiedCount} receipt photos
              </div>
            </div>
            <div className="space-y-1">
              <div className="text-zinc-500">Spec Sheet Included</div>
              <div className="text-sm font-mono font-semibold text-zinc-950 dark:text-white">
                {fluids.length} fluid specs · {parts.length} OEM cross-refs
              </div>
            </div>
            <div className="space-y-1">
              <div className="text-zinc-500">Listing Channels</div>
              <div className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                BaT · Cars &amp; Bids · FB Marketplace
              </div>
            </div>
          </div>
        </section>
      )}

      {/* PUBLIC LEDGER BINDER CARD */}
      <article className="print-ledger bg-white dark:bg-[#131519] border border-zinc-200 dark:border-zinc-800 shadow-xs dark:shadow-none rounded-2xl p-6 sm:p-8 space-y-8 relative">
        {/* DOSSIER HEADER + WINDOW QR CODE */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pb-7 border-b border-zinc-200 dark:border-zinc-800/80 items-start">
          <div className="lg:col-span-8 space-y-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
              <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-semibold">
                <CheckCircle2 className="w-4 h-4" />
                Verified Maintenance Ledger
              </span>
              <span
                aria-hidden="true"
                className="text-zinc-300 dark:text-zinc-600"
              >
                ·
              </span>
              <span className="font-mono text-zinc-600 dark:text-zinc-400">
                {canAccessPacket
                  ? `Slug: ${vehicle.publicSlug}`
                  : "Preview mode · Unlock $19 export to publish"}
              </span>
            </div>

            <div>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-white">
                {vehicle.year} {vehicle.make} {vehicle.model} {vehicle.trim}
              </h2>
              <p className="text-xs font-mono text-zinc-600 dark:text-zinc-400 mt-1.5">
                VIN {vehicle.vin} · {vehicle.engine} · {vehicle.driveType} ·{" "}
                {vehicle.mileage.toLocaleString()} {unitLabel}
              </p>
            </div>

            {/* 3 BUYER SUMMARY STATS */}
            <div className="grid grid-cols-3 gap-4 pt-3">
              <div className="border-t border-zinc-200 dark:border-zinc-800 pt-3">
                <div className="text-xs text-zinc-500">Service Logs</div>
                <div className="text-xl font-bold font-mono tabular-nums text-zinc-950 dark:text-white mt-0.5">
                  {records.length}
                </div>
              </div>
              <div className="border-t border-zinc-200 dark:border-zinc-800 pt-3">
                <div className="text-xs text-zinc-500">Documented Spend</div>
                <div className="text-xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
                  ${totalInvested.toFixed(0)}
                </div>
              </div>
              <div className="border-t border-zinc-200 dark:border-zinc-800 pt-3">
                <div className="text-xs text-zinc-500">Receipt Proof</div>
                <div className="text-xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-0.5">
                  {verifiedPct}%
                </div>
              </div>
            </div>
          </div>

          {/* PRINTABLE WINDOW STICKER QR PANEL */}
          <div className="lg:col-span-4 bg-zinc-50 dark:bg-[#0B0C0E] border border-zinc-200 dark:border-zinc-800/90 rounded-2xl p-4 flex sm:flex-row lg:flex-col items-center gap-4 text-left lg:text-center">
            <div className="relative shrink-0">
              {qrCodeUrl ? (
                <img
                  src={qrCodeUrl}
                  alt={`QR code for ${vehicle.year} ${vehicle.make} ${vehicle.model} maintenance ledger`}
                  className={`w-28 h-28 sm:w-32 sm:h-32 rounded-xl bg-white p-1.5 border border-zinc-200 dark:border-transparent transition ${
                    canAccessPacket ? "" : "blur-sm opacity-45"
                  }`}
                />
              ) : (
                <div className="w-28 h-28 rounded-xl bg-zinc-200 dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800" />
              )}
              {!canAccessPacket && (
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="p-2 rounded-lg bg-zinc-950/90 border border-zinc-700 text-amber-400">
                    <Lock className="w-5 h-5" />
                  </span>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
                Buyer Window QR &amp; Listing Link
              </h3>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                {canAccessPacket
                  ? "Ready for test-drive windows, Bring a Trailer, Cars & Bids, and Facebook Marketplace."
                  : "Unlock the $19 Buyer Packet to activate the public read-only QR link and PDF export."}
              </p>
              {canAccessPacket && qrCodeUrl ? (
                <a
                  href={qrCodeUrl}
                  download={`torqueledger-qr-${vehicle.publicSlug}.png`}
                  className="no-print inline-flex items-center gap-1.5 text-xs font-medium text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300 pt-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download QR PNG</span>
                </a>
              ) : (
                <button
                  type="button"
                  onClick={onRequestBuyerPacketCheckout}
                  className="no-print inline-flex items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300 pt-1"
                >
                  <span>Unlock for $19</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* LIVE FEDERAL NHTSA RECALL & SAFETY CHECK */}
        <NhtsaSafetyPanel vehicle={vehicle} variant="packet" />

        {/* OEM PART CROSS-REFERENCES & FACTORY FLUID SPECS (INCLUDED IN BUYER PACKET) */}
        <section className="space-y-4 pb-7 border-b border-zinc-200 dark:border-zinc-800/80">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-semibold text-zinc-950 dark:text-white">
                OEM Part Cross-References &amp; Factory Fluid Specs
              </h3>
              {hasVerifiedFluids && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Multi-source verified
                </span>
              )}
            </div>
            <span className="text-xs text-zinc-500">
              Included in printable PDF Buyer Packet
            </span>
          </div>

          <div
            className={`grid grid-cols-1 md:grid-cols-2 gap-6 ${
              canAccessPacket ? "" : "opacity-55 select-none"
            }`}
          >
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800/80 text-xs">
              {parts.map((p) => (
                <div
                  key={p.category}
                  className="py-2.5 flex items-baseline justify-between gap-3"
                >
                  <span className="font-medium text-zinc-800 dark:text-zinc-200">
                    {p.category}
                  </span>
                  <span className="font-mono text-zinc-600 dark:text-zinc-400 text-right">
                    OEM {p.oemNumber} ·{" "}
                    <span className="text-amber-600 dark:text-amber-400">
                      {p.aftermarketBrand} {p.aftermarketNumber}
                    </span>
                  </span>
                </div>
              ))}
            </div>

            <div className="divide-y divide-zinc-200 dark:divide-zinc-800/80 text-xs">
              {fluids.map((f) => (
                <div
                  key={f.name}
                  className="py-2.5 flex items-baseline justify-between gap-3"
                >
                  <span className="font-medium text-zinc-800 dark:text-zinc-200">
                    {f.name}
                  </span>
                  <span className="font-mono text-zinc-600 dark:text-zinc-400 text-right">
                    {f.capacity} ·{" "}
                    <span className="text-sky-700 dark:text-sky-300">
                      {f.viscosity}
                    </span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ITEMIZED CHRONOLOGICAL SERVICE TIMELINE */}
        <div className="space-y-5">
          <div className="flex items-baseline justify-between">
            <h3 className="text-base font-semibold text-zinc-950 dark:text-white">
              Itemized Service Record &amp; Receipt Thumbnails
            </h3>
            <span className="text-xs text-zinc-500">
              Ordered newest to oldest
            </span>
          </div>

          {records.length === 0 ? (
            <p className="text-sm text-zinc-600 dark:text-zinc-400 py-6">
              No service records have been documented for this vehicle yet.
            </p>
          ) : (
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800/80">
              {records.map((record) => (
                <div
                  key={record.id}
                  className="py-5 first:pt-1 last:pb-1 grid grid-cols-1 md:grid-cols-12 gap-4 items-start"
                >
                  <div className="md:col-span-3 space-y-0.5 text-xs font-mono tabular-nums text-zinc-600 dark:text-zinc-400">
                    <div className="text-zinc-900 dark:text-zinc-200 font-semibold">
                      {record.date}
                    </div>
                    <div>
                      {record.mileage.toLocaleString()} {unitLabel}
                    </div>
                    <div className="text-zinc-500 font-sans">
                      {record.category}
                    </div>
                  </div>

                  <div className="md:col-span-7 space-y-2">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <h4 className="text-sm sm:text-base font-semibold text-zinc-950 dark:text-white">
                        {record.title}
                      </h4>
                      {record.source === "carfax_import" && (
                        <span className="inline-flex items-center gap-1 text-xs text-sky-600 dark:text-sky-400 font-medium">
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                          Carfax import
                        </span>
                      )}
                      {record.shopName && (
                        <span className="inline-flex items-center gap-1 text-xs text-zinc-600 dark:text-zinc-400">
                          <Building2 className="w-3 h-3 text-zinc-400 dark:text-zinc-500" />
                          {record.shopName}
                        </span>
                      )}
                      {record.verified && (
                        <span className="inline-flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Receipt verified
                        </span>
                      )}
                    </div>

                    {record.notes && (
                      <p className="text-xs sm:text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                        {record.notes}
                      </p>
                    )}

                    {record.partsUsed.length > 0 && (
                      <p className="text-xs font-mono text-zinc-600 dark:text-zinc-400">
                        Parts: {record.partsUsed.join(" · ")}
                      </p>
                    )}

                    {record.receiptImage && (
                      <div className="pt-1.5">
                        {canAccessPacket ? (
                          <button
                            type="button"
                            onClick={() => onInspectReceipt(record)}
                            className="group inline-flex items-center gap-2.5 text-left"
                          >
                            <img
                              src={record.receiptImage}
                              alt={`Verified receipt for ${record.title}`}
                              referrerPolicy="no-referrer"
                              className="w-24 h-16 object-cover rounded-lg border border-zinc-300 dark:border-zinc-700 group-hover:border-amber-500 dark:group-hover:border-amber-400 transition-colors"
                            />
                            <span className="no-print text-xs text-zinc-600 dark:text-zinc-400 group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">
                              View receipt proof
                            </span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={onRequestBuyerPacketCheckout}
                            className="inline-flex items-center gap-2.5 text-left group"
                          >
                            <div className="relative w-24 h-16 rounded-lg overflow-hidden border border-zinc-300 dark:border-zinc-700">
                              <img
                                src={record.receiptImage}
                                alt="Locked receipt thumbnail preview"
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover blur-[3px] opacity-50"
                              />
                              <span className="absolute inset-0 flex items-center justify-center text-amber-500 dark:text-amber-400">
                                <Lock className="w-4 h-4" />
                              </span>
                            </div>
                            <span className="text-xs text-amber-600 dark:text-amber-400 group-hover:text-amber-700 dark:group-hover:text-amber-300 font-medium">
                              Unlock receipt thumbnail ($19 Buyer Packet)
                            </span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="md:col-span-2 md:text-right font-mono font-bold tabular-nums text-sm sm:text-base text-zinc-950 dark:text-white">
                    {record.source === "carfax_import" && record.cost === 0 ? (
                      <span className="text-xs font-normal text-zinc-500">
                        History only
                      </span>
                    ) : (
                      `$${record.cost.toFixed(2)}`
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* FOOTER */}
        <footer className="pt-5 border-t border-zinc-200 dark:border-zinc-800/80 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
          <span>
            Documented on{" "}
            <strong className="text-zinc-700 dark:text-zinc-300">
              TorqueLedger
            </strong>
          </span>
          <span className="font-mono">VIN {vehicle.vin}</span>
        </footer>
      </article>
    </div>
  );
};
