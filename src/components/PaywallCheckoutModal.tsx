import React, { useState } from "react";
import {
  Car,
  Check,
  CreditCard,
  FileText,
  Lock,
  ScanLine,
  ShieldCheck,
  X,
} from "lucide-react";
import { PaywallTrigger } from "../types/torque";

interface PaywallCheckoutModalProps {
  trigger: PaywallTrigger;
  userEmail?: string;
  onClose: () => void;
  onCompleteCheckout: (trigger: PaywallTrigger) => Promise<void>;
}

export const PaywallCheckoutModal: React.FC<PaywallCheckoutModalProps> = ({
  trigger,
  userEmail,
  onClose,
  onCompleteCheckout,
}) => {
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isBuyerPacket = trigger.kind === "buyer_packet";

  const handleConfirmPurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsProcessing(true);
    try {
      await new Promise((resolve) => setTimeout(resolve, 450));
      await onCompleteCheckout(trigger);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not complete checkout. Please try again."
      );
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 dark:bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="paywall-modal-title"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-[#131519] border border-zinc-200 dark:border-zinc-800 shadow-2xl w-full max-w-xl rounded-t-3xl sm:rounded-2xl max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden w-10 h-1 bg-zinc-300 dark:bg-zinc-700 rounded-full mx-auto mt-3" />

        {/* HEADER */}
        <div className="px-6 py-5 border-b border-zinc-200 dark:border-zinc-800/80 flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-600 dark:text-amber-400">
              {isBuyerPacket ? (
                <>
                  <FileText className="w-3.5 h-3.5" />
                  <span>One-Time Export Pass</span>
                </>
              ) : (
                <>
                  {trigger.reason === "ai_receipt_ocr" ? (
                    <ScanLine className="w-3.5 h-3.5" />
                  ) : (
                    <Car className="w-3.5 h-3.5" />
                  )}
                  <span>Enthusiast Garage Membership</span>
                </>
              )}
            </div>
            <h2
              id="paywall-modal-title"
              className="text-xl font-bold tracking-tight text-zinc-950 dark:text-white"
            >
              {isBuyerPacket
                ? "Unlock Buyer Packet Export"
                : "Upgrade to Enthusiast Garage"}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close checkout modal"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleConfirmPurchase} className="p-6 space-y-5">
          {/* CONTEXTUAL TRIGGER REASON */}
          <div className="bg-zinc-50 dark:bg-[#0B0C0E] border border-zinc-200 dark:border-zinc-800/90 rounded-xl p-4 flex items-baseline justify-between gap-4">
            <div className="space-y-1 min-w-0">
              {isBuyerPacket ? (
                <>
                  <div className="text-sm font-semibold text-zinc-950 dark:text-white truncate">
                    {trigger.vehicleLabel}
                  </div>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400">
                    {trigger.recordCount} service{" "}
                    {trigger.recordCount === 1 ? "log" : "logs"} ·{" "}
                    {trigger.verifiedReceiptCount} receipt{" "}
                    {trigger.verifiedReceiptCount === 1 ? "photo" : "photos"}{" "}
                    ready to export
                  </p>
                </>
              ) : (
                <>
                  <div className="text-sm font-semibold text-zinc-950 dark:text-white">
                    {trigger.reason === "second_vehicle"
                      ? "Free Tier includes 1 tracked vehicle"
                      : "AI Receipt OCR requires Enthusiast Garage"}
                  </div>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    {trigger.reason === "second_vehicle"
                      ? `You can decode unlimited VINs on Free. Upgrade to track ${
                          trigger.pendingVehicleLabel || "a 2nd vehicle"
                        } and build a multi-vehicle garage.`
                      : "Free accounts support manual text maintenance logs. Upgrade to snap parts store receipts and auto-fill part numbers, costs, and dates via Gemini AI."}
                  </p>
                </>
              )}
            </div>

            <div className="text-right shrink-0">
              <div className="text-2xl font-bold font-mono tabular-nums text-zinc-950 dark:text-white">
                {isBuyerPacket ? "$19" : "$9"}
              </div>
              <div className="text-xs text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                {isBuyerPacket ? "one-time" : "per month"}
              </div>
              {!isBuyerPacket && (
                <div className="text-xs text-amber-600 dark:text-amber-400 whitespace-nowrap">or $39 lifetime</div>
              )}
            </div>
          </div>

          {/* CONCRETE DELIVERABLES OR TIER COMPARISON */}
          {isBuyerPacket ? (
            <div className="space-y-3">
              <div className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Included in this vehicle&apos;s Buyer Packet
              </div>
              <ul className="space-y-2.5 text-sm text-zinc-700 dark:text-zinc-200">
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-zinc-950 dark:text-white">
                      Printable PDF Sale Ledger
                    </strong>{" "}
                    with embedded receipt thumbnails and odometer timeline
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-zinc-950 dark:text-white">
                      OEM Part Cross-References &amp; Fluid Spec Sheet
                    </strong>{" "}
                    compiled alongside every service entry
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-zinc-950 dark:text-white">
                      Public Read-Only Link &amp; Window QR Sticker
                    </strong>{" "}
                    formatted for Bring a Trailer, Cars &amp; Bids, and Facebook
                    Marketplace listings
                  </span>
                </li>
              </ul>
            </div>
          ) : (
            <div className="border border-zinc-200 dark:border-zinc-800/90 rounded-xl overflow-hidden">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0B0C0E]/70 text-zinc-600 dark:text-zinc-400">
                    <th className="py-2.5 px-3.5 font-medium">Capability</th>
                    <th className="py-2.5 px-3 font-medium">Free Tier</th>
                    <th className="py-2.5 px-3.5 font-semibold text-amber-600 dark:text-amber-400">
                      Enthusiast ($9/mo)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800/70">
                  <tr>
                    <td className="py-2.5 px-3.5 text-zinc-700 dark:text-zinc-300">
                      NHTSA VIN Decodes
                    </td>
                    <td className="py-2.5 px-3 font-mono text-zinc-600 dark:text-zinc-400">
                      Unlimited
                    </td>
                    <td className="py-2.5 px-3.5 font-mono text-zinc-950 dark:text-white font-medium">
                      Unlimited
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3.5 text-zinc-700 dark:text-zinc-300">
                      Tracked Vehicles
                    </td>
                    <td className="py-2.5 px-3 font-mono text-zinc-600 dark:text-zinc-400">
                      1 vehicle
                    </td>
                    <td className="py-2.5 px-3.5 font-mono text-zinc-950 dark:text-white font-medium">
                      Unlimited
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3.5 text-zinc-700 dark:text-zinc-300">
                      Maintenance Logging
                    </td>
                    <td className="py-2.5 px-3 text-zinc-600 dark:text-zinc-400">
                      Basic text logs
                    </td>
                    <td className="py-2.5 px-3.5 text-zinc-950 dark:text-white font-medium">
                      AI Receipt OCR + Photos
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3.5 text-zinc-700 dark:text-zinc-300">
                      Fleet Analytics
                    </td>
                    <td className="py-2.5 px-3 text-zinc-600 dark:text-zinc-400">
                      Single car
                    </td>
                    <td className="py-2.5 px-3.5 text-zinc-950 dark:text-white font-medium">
                      All vehicles
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          {/* SIMULATED CHECKOUT PAYMENT SUMMARY */}
          <div className="bg-zinc-50 dark:bg-[#0B0C0E] border border-zinc-200 dark:border-zinc-800/80 rounded-xl p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 text-zinc-700 dark:text-zinc-300 font-medium">
                <CreditCard className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
                <span>Demo Checkout Method</span>
              </span>
              <span className="font-mono text-zinc-600 dark:text-zinc-400">
                Visa ···· 4242
              </span>
            </div>
            <div className="flex items-center justify-between text-xs text-zinc-500">
              <span>Billing account</span>
              <span className="font-mono truncate max-w-[220px]">
                {userEmail || "Local Preview Account"}
              </span>
            </div>
            <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800/80 flex items-center justify-between text-sm">
              <span className="text-zinc-700 dark:text-zinc-300 font-medium">
                Due today
              </span>
              <span className="font-mono font-bold tabular-nums text-zinc-950 dark:text-white">
                {isBuyerPacket ? "$19.00" : "$9.00"}
              </span>
            </div>
          </div>

          {error && (
            <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/70 rounded-xl text-xs text-red-800 dark:text-red-200">
              {error}
            </div>
          )}

          <div className="space-y-2.5">
            <button
              type="submit"
              disabled={isProcessing}
              className="w-full h-11 bg-amber-500 hover:bg-amber-400 disabled:bg-zinc-200 dark:disabled:bg-zinc-800 disabled:text-zinc-400 dark:disabled:text-zinc-500 text-zinc-950 font-semibold text-sm rounded-xl transition-colors inline-flex items-center justify-center gap-2"
            >
              {isProcessing ? (
                <>
                  <span className="w-4 h-4 border-2 border-zinc-950 border-t-transparent rounded-full animate-spin" />
                  <span>Completing checkout...</span>
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4" />
                  <span>
                    {isBuyerPacket
                      ? "Unlock Buyer Packet — $19 One-Time"
                      : "Start Enthusiast Garage — $9/month"}
                  </span>
                </>
              )}
            </button>

            <div className="flex items-center justify-center gap-1.5 text-[11px] text-zinc-500">
              <ShieldCheck className="w-3.5 h-3.5 text-zinc-400" />
              <span>
                Instant unlock in sandbox mode · No real card is charged
              </span>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
