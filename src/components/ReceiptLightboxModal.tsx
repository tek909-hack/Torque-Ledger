import React from "react";
import { ShieldCheck, X } from "lucide-react";
import { DistanceUnit, MaintenanceRecord } from "../types/torque";

interface ReceiptLightboxModalProps {
  record: MaintenanceRecord;
  unit: DistanceUnit;
  onClose: () => void;
}

export const ReceiptLightboxModal: React.FC<ReceiptLightboxModalProps> = ({
  record,
  unit,
  onClose,
}) => {
  const unitLabel = unit === "km" ? "km" : "mi";

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 dark:bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-lightbox-title"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-[#131519] border border-zinc-200 dark:border-zinc-800 shadow-2xl rounded-2xl max-w-2xl w-full overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800/80 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2
              id="receipt-lightbox-title"
              className="text-base font-semibold text-zinc-950 dark:text-white truncate"
            >
              {record.title}
            </h2>
            <div className="text-xs text-zinc-600 dark:text-zinc-400 font-mono tabular-nums mt-0.5 flex flex-wrap items-center gap-x-2">
              <span>{record.date}</span>
              <span aria-hidden="true">·</span>
              <span>
                {record.mileage.toLocaleString()} {unitLabel}
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-zinc-950 dark:text-white font-semibold">
                ${record.cost.toFixed(2)}
              </span>
              {record.verified && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-sans font-medium">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Receipt verified
                  </span>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close receipt viewer"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="bg-zinc-100 dark:bg-[#0B0C0E] p-4 flex items-center justify-center max-h-[68vh] overflow-auto">
          {record.receiptImage ? (
            <img
              src={record.receiptImage}
              alt={`Receipt proof for ${record.title}`}
              referrerPolicy="no-referrer"
              className="max-h-[62vh] w-auto object-contain rounded-xl border border-zinc-300 dark:border-zinc-800"
            />
          ) : (
            <p className="text-sm text-zinc-500 py-12">
              No receipt image attached to this entry.
            </p>
          )}
        </div>

        {(record.notes || record.partsUsed.length > 0) && (
          <div className="px-5 py-4 border-t border-zinc-200 dark:border-zinc-800/80 space-y-1.5 text-xs">
            {record.notes && (
              <p className="text-zinc-700 dark:text-zinc-300 leading-relaxed">
                {record.notes}
              </p>
            )}
            {record.partsUsed.length > 0 && (
              <p className="font-mono text-zinc-600 dark:text-zinc-400">
                Parts: {record.partsUsed.join(" · ")}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
