import React from "react";
import { AlertCircle } from "lucide-react";
import { cn } from "../../lib/utils";
import { CHECKOUT_PAUSED, PAYMENTS_UNAVAILABLE_NOTICE } from "../../services/paymentControlService";

interface PaymentsUnavailableNoticeProps {
  className?: string;
  compact?: boolean;
  referenceId?: string;
  title?: string;
  message?: string;
}

export const PaymentsUnavailableNotice: React.FC<PaymentsUnavailableNoticeProps> = ({
  className,
  compact = false,
  referenceId,
  title,
  message,
}) => {
  const resolvedTitle =
    title || (CHECKOUT_PAUSED ? "All Payments Paused" : "Payments Currently Unavailable");
  const resolvedMessage = message || PAYMENTS_UNAVAILABLE_NOTICE;

  return (
    <div
      role="status"
      className={cn(
        "rounded-2xl bg-amber-500/12 border border-amber-400/40 text-zinc-100 shadow-lg",
        compact ? "p-3.5 space-y-1.5" : "p-4 sm:p-5 space-y-2.5",
        className
      )}
    >
      <div className="flex items-start gap-3">
        <div className="w-8 h-8 rounded-xl bg-amber-500/20 border border-amber-400/35 text-amber-300 flex items-center justify-center shrink-0 mt-0.5">
          <AlertCircle className="w-4 h-4" />
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-black uppercase tracking-wider text-amber-300">
              {resolvedTitle}
            </span>
            {referenceId && (
              <span className="text-[10px] font-mono text-zinc-300">
                Ref: <strong className="text-white select-all">{referenceId}</strong>
              </span>
            )}
          </div>
          <p className={cn("text-zinc-200 leading-relaxed", compact ? "text-xs" : "text-xs sm:text-sm")}>
            {resolvedMessage}
          </p>
        </div>
      </div>
    </div>
  );
};
