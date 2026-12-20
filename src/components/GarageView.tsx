import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  Camera,
  Car,
  ChevronRight,
  Cloud,
  Database,
  Lock,
  LogIn,
  Plus,
  QrCode,
  Search,
  UserCheck,
  X,
} from "lucide-react";
import { generateSpecs, SAMPLE_VINS } from "../data/specsEngine";
import {
  ActiveTab,
  DecodedVinPreview,
  DistanceUnit,
  MaintenanceRecord,
  PlanTier,
  UserProfile,
  Vehicle,
} from "../types/torque";

interface GarageViewProps {
  vehicles: Vehicle[];
  records: MaintenanceRecord[];
  userProfile: UserProfile | null;
  planTier: PlanTier;
  unlockedBuyerPackets: string[];
  isAuthenticated: boolean;
  isAuthLoading: boolean;
  isSeeding: boolean;
  unit: DistanceUnit;
  decodedPreview: DecodedVinPreview | null;
  onClearDecodedPreview: () => void;
  onDecodeVin: (vin: string) => Promise<void>;
  onSaveDecodedPreviewToGarage: (preview: DecodedVinPreview) => Promise<void>;
  onSelectVehicle: (vehicleId: string, destination?: ActiveTab) => void;
  onSignIn: () => Promise<void>;
  onOpenProfile: () => void;
  onOpenUpgradeEnthusiast: (reason: "second_vehicle") => void;
  onOpenBuyerPacketForVehicle: (vehicle: Vehicle) => void;
  onSeedSampleGarage: () => Promise<void>;
}

export const GarageView: React.FC<GarageViewProps> = ({
  vehicles,
  records,
  userProfile,
  planTier,
  unlockedBuyerPackets,
  isAuthenticated,
  isAuthLoading,
  isSeeding,
  unit,
  decodedPreview,
  onClearDecodedPreview,
  onDecodeVin,
  onSaveDecodedPreviewToGarage,
  onSelectVehicle,
  onSignIn,
  onOpenProfile,
  onOpenUpgradeEnthusiast,
  onOpenBuyerPacketForVehicle,
  onSeedSampleGarage,
}) => {
  const [vinInput, setVinInput] = useState("");
  const [isDecoding, setIsDecoding] = useState(false);
  const [decodeError, setDecodeError] = useState("");
  const [isScanning, setIsScanning] = useState(false);
  const [scannerNote, setScannerNote] = useState("");

  const videoRef = useRef<HTMLVideoElement>(null);
  const scanIntervalRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCamera = () => {
    if (scanIntervalRef.current !== null) {
      window.clearInterval(scanIntervalRef.current);
      scanIntervalRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsScanning(false);
    setScannerNote("");
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const handleDecodeSubmit = async (targetVin: string) => {
    const cleanVin = targetVin.trim().toUpperCase();
    if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(cleanVin)) {
      setDecodeError(
        "Enter a valid 17-character VIN (letters I, O, and Q are not used in standard VINs)."
      );
      return;
    }
    setDecodeError("");
    setIsDecoding(true);
    try {
      await onDecodeVin(cleanVin);
      setVinInput("");
    } catch (err) {
      setDecodeError(
        err instanceof Error
          ? err.message
          : "Could not decode VIN via the federal NHTSA vPIC API."
      );
    } finally {
      setIsDecoding(false);
    }
  };

  const startCameraScanner = async () => {
    setDecodeError("");
    setScannerNote("");
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setDecodeError(
        "Camera access is unavailable in this browser. Type a 17-digit VIN below."
      );
      return;
    }

    setIsScanning(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();

        if ("BarcodeDetector" in window) {
          const BarcodeDetectorCtor = (
            window as unknown as {
              BarcodeDetector: new (opts: { formats: string[] }) => {
                detect: (
                  video: HTMLVideoElement
                ) => Promise<Array<{ rawValue: string }>>;
              };
            }
          ).BarcodeDetector;

          const detector = new BarcodeDetectorCtor({
            formats: ["code_39", "code_128", "data_matrix", "qr_code"],
          });

          setScannerNote("Align the door-jamb VIN barcode inside the frame.");
          scanIntervalRef.current = window.setInterval(async () => {
            if (videoRef.current && !videoRef.current.paused) {
              try {
                const barcodes = await detector.detect(videoRef.current);
                if (barcodes.length > 0) {
                  const candidate = barcodes[0].rawValue
                    .trim()
                    .toUpperCase()
                    .replace(/[^A-Z0-9]/g, "");
                  if (candidate.length === 17) {
                    stopCamera();
                    setVinInput(candidate);
                    await handleDecodeSubmit(candidate);
                  }
                }
              } catch {
                // Ignore individual frame decode failures
              }
            }
          }, 400);
        } else {
          setScannerNote(
            "Camera preview active. Native BarcodeDetector is supported on Chrome/Android; type the VIN manually on desktop."
          );
        }
      }
    } catch {
      stopCamera();
      setDecodeError(
        "Camera permission was denied or no camera was detected. Enter the 17-digit VIN manually."
      );
    }
  };

  const previewSpecs = useMemo(() => {
    if (!decodedPreview) return null;
    return generateSpecs(
      decodedPreview.make,
      decodedPreview.engine,
      decodedPreview.displacement
    );
  }, [decodedPreview]);

  const totalFleetSpend = records.reduce((sum, rec) => sum + rec.cost, 0);
  const unitLabel = unit === "km" ? "km" : "mi";
  const isAtFreeVehicleLimit = planTier === "free" && vehicles.length >= 1;

  return (
    <div className="space-y-8">
      {/* TOP WORKSPACE SPLIT: VIN DECODER + ACCOUNT / PLAN SUMMARY */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* LEFT: LIVE NHTSA VIN DECODER (UNLIMITED ON FREE TIER) */}
        <div className="lg:col-span-7 bg-white dark:bg-[#131519] border border-zinc-200 dark:border-zinc-800/90 shadow-xs dark:shadow-none rounded-2xl p-6 flex flex-col justify-between gap-5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-zinc-950 dark:text-white">
                Decode any VIN for free
              </h1>
              <span className="text-xs text-zinc-500 dark:text-zinc-400 font-mono">
                Unlimited NHTSA lookups
              </span>
            </div>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-xl">
              Scan a door-jamb barcode or type any 17-character VIN to inspect
              factory fluid capacities, multi-source verified specs, and OEM
              part cross-references instantly.
            </p>
          </div>

          {isScanning && (
            <div className="relative rounded-xl overflow-hidden bg-black text-white border border-zinc-700 aspect-video flex items-center justify-center">
              <video
                ref={videoRef}
                className="w-full h-full object-cover"
                playsInline
                muted
              />
              <div className="absolute inset-x-10 inset-y-12 border-2 border-dashed border-amber-400/80 rounded-lg pointer-events-none" />
              <button
                type="button"
                onClick={stopCamera}
                aria-label="Close barcode scanner"
                className="absolute top-3 right-3 min-h-[40px] min-w-[40px] flex items-center justify-center bg-zinc-950/85 hover:bg-zinc-900 text-white rounded-lg border border-zinc-700 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
              {scannerNote && (
                <p className="absolute bottom-3 inset-x-4 text-center text-xs text-amber-200 bg-zinc-950/80 px-3 py-1.5 rounded-md">
                  {scannerNote}
                </p>
              )}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleDecodeSubmit(vinInput);
            }}
            className="space-y-3"
          >
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <input
                  type="text"
                  maxLength={17}
                  aria-label="17-digit Vehicle Identification Number"
                  placeholder="Enter 17-character VIN (e.g. 19XFC2F59GE201482)"
                  value={vinInput}
                  onChange={(e) => {
                    setVinInput(
                      e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "")
                    );
                    if (decodeError) setDecodeError("");
                  }}
                  className="w-full h-12 bg-zinc-50 dark:bg-[#0B0C0E] border border-zinc-300 dark:border-zinc-800 rounded-xl pl-4 pr-14 text-sm text-zinc-950 dark:text-white placeholder-zinc-400 dark:placeholder-zinc-500 font-mono tracking-wider focus:outline-none focus:border-amber-500 transition-colors"
                />
                <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-zinc-500 font-mono tabular-nums">
                  {vinInput.length}/17
                </span>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={isScanning ? stopCamera : startCameraScanner}
                  title="Scan VIN Barcode"
                  aria-label="Scan VIN Barcode with camera"
                  className="h-12 w-12 shrink-0 bg-zinc-100 hover:bg-zinc-200 dark:bg-[#1B1E24] dark:hover:bg-[#23272F] text-zinc-800 dark:text-zinc-200 rounded-xl border border-zinc-300 dark:border-zinc-700/80 flex items-center justify-center transition-colors"
                >
                  <Camera className="w-5 h-5" />
                </button>
                <button
                  type="submit"
                  disabled={isDecoding || vinInput.length !== 17}
                  className="h-12 flex-1 sm:flex-none bg-amber-500 hover:bg-amber-400 disabled:bg-zinc-200 dark:disabled:bg-zinc-800 disabled:text-zinc-400 dark:disabled:text-zinc-500 text-zinc-950 font-semibold px-5 rounded-xl text-sm transition-colors flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
                >
                  {isDecoding ? (
                    <span className="w-4 h-4 border-2 border-zinc-950 border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <Search className="w-4 h-4" />
                  )}
                  <span>{isDecoding ? "Decoding..." : "Decode VIN"}</span>
                </button>
              </div>
            </div>

            {decodeError && (
              <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/70 rounded-xl text-xs text-red-800 dark:text-red-200 flex items-center gap-2.5">
                <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                <span>{decodeError}</span>
              </div>
            )}
          </form>

          {/* QUICK SAMPLE VINS FOR LIVE NHTSA TESTING */}
          <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800/80 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            <span className="text-zinc-500">Try a real NHTSA VIN:</span>
            {SAMPLE_VINS.map((sample) => (
              <button
                key={sample.vin}
                type="button"
                onClick={() => {
                  setVinInput(sample.vin);
                  setDecodeError("");
                }}
                className="text-zinc-700 dark:text-zinc-300 hover:text-amber-600 dark:hover:text-amber-400 transition-colors font-medium underline decoration-zinc-300 dark:decoration-zinc-700 underline-offset-4 hover:decoration-amber-500 dark:hover:decoration-amber-400 whitespace-nowrap"
              >
                {sample.label} ({sample.summary})
              </button>
            ))}
          </div>
        </div>

        {/* RIGHT: GARAGE ACCOUNT & PLAN TIER PANEL */}
        <div className="lg:col-span-5 bg-white dark:bg-[#131519] border border-zinc-200 dark:border-zinc-800/90 shadow-xs dark:shadow-none rounded-2xl p-6 flex flex-col justify-between gap-5">
          {isAuthLoading ? (
            <div className="space-y-4 animate-pulse">
              <div className="h-5 w-36 bg-zinc-200 dark:bg-zinc-800 rounded" />
              <div className="h-14 w-full bg-zinc-100 dark:bg-zinc-800/70 rounded-xl" />
              <div className="h-10 w-44 bg-zinc-200 dark:bg-zinc-800 rounded-lg" />
            </div>
          ) : isAuthenticated && userProfile ? (
            <>
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                    <Cloud className="w-4 h-4" />
                    <span>
                      {planTier === "enthusiast"
                        ? "Enthusiast Garage · Active"
                        : "Free Tier · Cloud synced"}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenProfile}
                    className="text-xs text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white underline underline-offset-4 transition-colors whitespace-nowrap"
                  >
                    Account &amp; plan
                  </button>
                </div>

                <div>
                  <h2 className="text-xl font-bold text-zinc-950 dark:text-white">
                    {userProfile.garageName}
                  </h2>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">
                    {userProfile.displayName} · {userProfile.email}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4 py-4 border-y border-zinc-200 dark:border-zinc-800/80">
                <div>
                  <div className="text-xs text-zinc-500">Vehicles</div>
                  <div className="text-xl font-bold font-mono tabular-nums text-zinc-950 dark:text-white mt-0.5">
                    {vehicles.length}
                    {planTier === "free" && (
                      <span className="text-xs text-zinc-500 font-normal">
                        /1
                      </span>
                    )}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-zinc-500">Service Logs</div>
                  <div className="text-xl font-bold font-mono tabular-nums text-zinc-950 dark:text-white mt-0.5">
                    {records.length}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-zinc-500">Total Logged</div>
                  <div className="text-xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-0.5">
                    ${totalFleetSpend.toFixed(0)}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3">
                {planTier === "free" ? (
                  <>
                    <span className="text-xs text-zinc-600 dark:text-zinc-400">
                      1 vehicle + basic text logs
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenUpgradeEnthusiast("second_vehicle")}
                      className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300 transition-colors whitespace-nowrap"
                    >
                      Upgrade · $9/mo
                    </button>
                  </>
                ) : (
                  <span className="text-xs text-zinc-600 dark:text-zinc-400">
                    Unlimited vehicles · AI Receipt OCR unlocked
                  </span>
                )}
                {vehicles.length === 0 && (
                  <button
                    type="button"
                    disabled={isSeeding}
                    onClick={() => void onSeedSampleGarage()}
                    className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300 flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Database className="w-3.5 h-3.5" />
                    <span>{isSeeding ? "Loading..." : "Load sample"}</span>
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400 font-medium">
                    <UserCheck className="w-4 h-4" />
                    <span>
                      {planTier === "enthusiast"
                        ? "Enthusiast Garage Active"
                        : "Free Tier"}
                    </span>
                  </span>
                  <span className="font-mono text-zinc-600 dark:text-zinc-400 tabular-nums">
                    {vehicles.length}
                    {planTier === "free" ? "/1 vehicle" : " vehicles"}
                  </span>
                </div>
                <h2 className="text-xl font-bold text-zinc-950 dark:text-white">
                  {planTier === "enthusiast"
                    ? "Multi-vehicle garage & AI OCR active"
                    : "Track 1 vehicle free, decode unlimited VINs"}
                </h2>
                <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  Sign in with Google to persist your garage in Cloud Firestore,
                  or upgrade to Enthusiast Garage ($9/mo) for unlimited vehicles
                  and AI receipt OCR.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={() => void onSignIn()}
                  className="flex-1 h-10 px-4 bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-white dark:hover:bg-zinc-200 dark:text-zinc-950 font-semibold text-xs rounded-xl transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Sign in with Google</span>
                </button>
                {planTier === "free" && (
                  <button
                    type="button"
                    onClick={() => onOpenUpgradeEnthusiast("second_vehicle")}
                    className="h-10 px-4 bg-zinc-100 hover:bg-zinc-200 dark:bg-[#1B1E24] dark:hover:bg-[#23272F] text-amber-700 dark:text-amber-400 border border-zinc-300 dark:border-zinc-700/80 font-semibold text-xs rounded-xl transition-colors whitespace-nowrap"
                  >
                    Enthusiast · $9/mo
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </section>

      {/* FREE TIER UNLIMITED VIN DECODE PREVIEW CARD (SHOWN WHEN DECODING WHILE 1/1 SLOT USED) */}
      {decodedPreview && previewSpecs && (
        <section className="bg-white dark:bg-[#131519] border border-amber-400/70 dark:border-amber-500/40 shadow-xs dark:shadow-none rounded-2xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800/80 pb-4">
            <div className="space-y-1">
              <div className="text-xs font-medium text-amber-600 dark:text-amber-400">
                Live NHTSA VIN Decode Result · Free Unlimited Lookup
              </div>
              <h2 className="text-xl sm:text-2xl font-bold text-zinc-950 dark:text-white">
                {decodedPreview.year} {decodedPreview.make}{" "}
                {decodedPreview.model} {decodedPreview.trim}
              </h2>
              <p className="text-xs font-mono text-zinc-600 dark:text-zinc-400">
                VIN {decodedPreview.vin} · {decodedPreview.engine} ·{" "}
                {decodedPreview.driveType}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void onSaveDecodedPreviewToGarage(decodedPreview)}
                className="h-10 px-4 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-xs rounded-xl transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                {isAtFreeVehicleLimit ? (
                  <>
                    <Lock className="w-3.5 h-3.5" />
                    <span>Add 2nd Vehicle · $9/mo</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4" />
                    <span>Track in Garage</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={onClearDecodedPreview}
                aria-label="Dismiss decoded VIN preview"
                className="h-10 w-10 flex items-center justify-center bg-zinc-100 hover:bg-zinc-200 dark:bg-[#1B1E24] dark:hover:bg-[#23272F] text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white rounded-xl border border-zinc-300 dark:border-zinc-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Estimated Fluid Capacities (Track to cross-verify OEM sources)
              </h3>
              <div className="divide-y divide-zinc-200 dark:divide-zinc-800/80 text-xs">
                {previewSpecs.fluids.slice(0, 3).map((f) => (
                  <div
                    key={f.name}
                    className="py-2 flex items-baseline justify-between gap-2"
                  >
                    <span className="text-zinc-800 dark:text-zinc-200 font-medium">
                      {f.name}
                    </span>
                    <span className="font-mono text-amber-600 dark:text-amber-400">
                      {f.capacity} · {f.viscosity}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                OEM Part Cross-References
              </h3>
              <div className="divide-y divide-zinc-200 dark:divide-zinc-800/80 text-xs">
                {previewSpecs.parts.slice(0, 3).map((p) => (
                  <div
                    key={p.category}
                    className="py-2 flex items-baseline justify-between gap-2"
                  >
                    <span className="text-zinc-800 dark:text-zinc-200 font-medium">
                      {p.category}
                    </span>
                    <span className="font-mono text-zinc-600 dark:text-zinc-400">
                      OEM {p.oemNumber} →{" "}
                      <span className="text-zinc-950 dark:text-white">
                        {p.aftermarketNumber}
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* GARAGE VEHICLE FLEET */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800/80 pb-3">
          <div className="flex items-baseline gap-2.5">
            <h2 className="text-lg font-semibold text-zinc-950 dark:text-white">
              Tracked Vehicles ({vehicles.length}
              {planTier === "free" ? "/1 Free" : ""})
            </h2>
          </div>

          {isAtFreeVehicleLimit ? (
            <button
              type="button"
              onClick={() => onOpenUpgradeEnthusiast("second_vehicle")}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300 transition-colors whitespace-nowrap"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Add 2nd Vehicle (Enthusiast · $9/mo)</span>
            </button>
          ) : (
            <span className="text-xs text-zinc-500">
              Select a vehicle for specs, logs, analytics, or Buyer Packet
            </span>
          )}
        </div>

        {vehicles.length === 0 ? (
          <div className="bg-white dark:bg-[#131519] border border-zinc-200 dark:border-zinc-800/90 shadow-xs dark:shadow-none rounded-2xl p-10 text-center space-y-4">
            <div className="w-12 h-12 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center mx-auto text-zinc-500">
              <Car className="w-6 h-6" />
            </div>
            <div className="space-y-1 max-w-md mx-auto">
              <h3 className="text-base font-semibold text-zinc-950 dark:text-white">
                Your garage is empty
              </h3>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                Decode any 17-digit VIN above to track your first vehicle on the
                Free Tier, or load our sample vehicle to explore specs and
                analytics.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                disabled={isSeeding}
                onClick={() => void onSeedSampleGarage()}
                className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-sm rounded-xl transition-colors"
              >
                {isSeeding
                  ? "Populating garage..."
                  : "Load Sample Vehicle (2018 Camry SE)"}
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {vehicles.map((vehicle) => {
              const vRecords = records.filter(
                (r) => r.vehicleId === vehicle.id
              );
              const vSpend = vRecords.reduce((sum, r) => sum + r.cost, 0);
              const isPacketUnlocked = unlockedBuyerPackets.includes(
                vehicle.id
              );

              return (
                <article
                  key={vehicle.id}
                  className="bg-white dark:bg-[#131519] border border-zinc-200 dark:border-zinc-800/90 hover:border-zinc-300 dark:hover:border-zinc-700 shadow-xs dark:shadow-none rounded-2xl overflow-hidden transition-colors flex flex-col justify-between"
                >
                  {vehicle.heroImage && (
                    <div
                      onClick={() => onSelectVehicle(vehicle.id, "vehicle")}
                      className="relative aspect-[16/9] w-full bg-zinc-100 dark:bg-zinc-900 overflow-hidden cursor-pointer border-b border-zinc-200 dark:border-zinc-800/80"
                    >
                      <img
                        src={vehicle.heroImage}
                        alt={`${vehicle.year} ${vehicle.make} ${vehicle.model}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover hover:scale-[1.02] transition-transform duration-300"
                      />
                      <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-white via-white/30 dark:from-[#131519] dark:via-[#131519]/40 to-transparent" />
                    </div>
                  )}

                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div
                      onClick={() => onSelectVehicle(vehicle.id, "vehicle")}
                      className="cursor-pointer space-y-2"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="text-lg font-bold text-zinc-950 dark:text-white hover:text-amber-600 dark:hover:text-amber-400 transition-colors truncate">
                            {vehicle.year} {vehicle.make} {vehicle.model}{" "}
                            {vehicle.trim}
                          </h3>
                          <p className="text-xs font-mono text-zinc-600 dark:text-zinc-400 mt-0.5 truncate">
                            VIN {vehicle.vin}
                          </p>
                        </div>
                        <ChevronRight className="w-5 h-5 text-zinc-400 dark:text-zinc-600 shrink-0 mt-1" />
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-600 dark:text-zinc-400">
                        <span>{vehicle.engine}</span>
                        <span aria-hidden="true">·</span>
                        <span>{vehicle.driveType}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-zinc-800 dark:text-zinc-300">
                          {vehicle.mileage.toLocaleString()} {unitLabel}
                        </span>
                      </div>
                    </div>

                    <div className="pt-3.5 border-t border-zinc-200 dark:border-zinc-800/80 flex items-center justify-between gap-3">
                      <div className="text-xs text-zinc-600 dark:text-zinc-400 font-mono tabular-nums">
                        <span className="text-zinc-950 dark:text-white font-semibold">
                          ${vSpend.toFixed(2)}
                        </span>{" "}
                        · {vRecords.length}{" "}
                        {vRecords.length === 1 ? "log" : "logs"}
                      </div>

                      <div className="flex items-center gap-3 text-xs font-medium">
                        <button
                          type="button"
                          onClick={() =>
                            onSelectVehicle(vehicle.id, "analytics")
                          }
                          className="inline-flex items-center gap-1 text-zinc-700 dark:text-zinc-300 hover:text-amber-600 dark:hover:text-amber-400 transition-colors whitespace-nowrap"
                        >
                          <BarChart3 className="w-3.5 h-3.5" />
                          <span>Analytics</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenBuyerPacketForVehicle(vehicle)}
                          className="inline-flex items-center gap-1 text-zinc-700 dark:text-zinc-300 hover:text-amber-600 dark:hover:text-amber-400 transition-colors whitespace-nowrap"
                        >
                          {isPacketUnlocked ? (
                            <QrCode className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                          )}
                          <span>
                            {isPacketUnlocked ? "Sale Ledger" : "Buyer Packet"}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}

            {/* ADD 2ND VEHICLE UPGRADE CARD ON FREE TIER */}
            {isAtFreeVehicleLimit && (
              <button
                type="button"
                onClick={() => onOpenUpgradeEnthusiast("second_vehicle")}
                className="bg-white/60 dark:bg-[#131519]/50 border border-dashed border-zinc-300 dark:border-zinc-800 hover:border-amber-500/70 dark:hover:border-amber-500/60 rounded-2xl p-6 text-left flex flex-col justify-between gap-4 transition-colors group"
              >
                <div className="space-y-2">
                  <div className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-600 dark:text-amber-400">
                    <Lock className="w-3.5 h-3.5" />
                    <span>Enthusiast Garage · $9/month</span>
                  </div>
                  <h3 className="text-lg font-bold text-zinc-950 dark:text-white group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">
                    Add a 2nd vehicle to your garage
                  </h3>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    Free Tier tracks 1 vehicle with basic text logs. Upgrade to
                    Enthusiast Garage for unlimited vehicles and Gemini AI
                    receipt OCR.
                  </p>
                </div>

                <span className="text-xs font-semibold text-amber-600 dark:text-amber-400 inline-flex items-center gap-1">
                  <span>Upgrade to Enthusiast Garage</span>
                  <ChevronRight className="w-4 h-4" />
                </span>
              </button>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
