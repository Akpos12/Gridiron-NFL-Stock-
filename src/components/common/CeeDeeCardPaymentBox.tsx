import React from "react";
import { CreditCard, ExternalLink, Lock, ShieldCheck } from "lucide-react";
import { cn } from "../../lib/utils";
import {
  CHECKOUT_PAUSED,
  CEEDEE_CARD_CHECKOUT_URL,
  CEEDEE_JERSEY_CHECKOUT_URL,
  CEEDEE_NO_TICKETS_NOTICE,
} from "../../services/paymentControlService";
import { PaymentsUnavailableNotice } from "./PaymentsUnavailableNotice";

interface CeeDeeCardPaymentBoxProps {
  className?: string;
  compact?: boolean;
  amountUsd?: number;
  includeJersey?: boolean;
  referenceId?: string;
  label?: string;
  subtitle?: string;
  onProceed?: () => void;
}

export const CeeDeeCardPaymentBox: React.FC<CeeDeeCardPaymentBoxProps> = ({
  className,
  compact = false,
  amountUsd,
  includeJersey = false,
  referenceId,
  label,
  subtitle,
  onProceed,
}) => {
  const resolvedAmount =
    typeof amountUsd === "number" && amountUsd > 0
      ? amountUsd
      : includeJersey
      ? 350
      : 100;

  const isJerseyCheckout = Boolean(
    includeJersey || Math.round(resolvedAmount) === 350 || Math.round(resolvedAmount) === 250
  );
  const targetCheckoutUrl = isJerseyCheckout
    ? CEEDEE_JERSEY_CHECKOUT_URL
    : Math.round(resolvedAmount) === 100
    ? CEEDEE_CARD_CHECKOUT_URL
    : "";

  if (CHECKOUT_PAUSED || !targetCheckoutUrl) {
    return (
      <PaymentsUnavailableNotice
        className={className}
        compact={compact}
        referenceId={referenceId}
        title="No Tickets Available Currently"
        message={CEEDEE_NO_TICKETS_NOTICE}
      />
    );
  }

  const buttonLabel =
    label || `Pay with Card — $${resolvedAmount.toFixed(2)}`;

  const resolvedSubtitle =
    subtitle ||
    (isJerseyCheckout
      ? "Debit / Credit Card · CeeDee Lamb #88 Signed Jersey"
      : "Debit / Credit Card · CeeDee Lamb Public Meet & Greet (Dec 26th)");

  return (
    <div
      className={cn(
        "rounded-2xl bg-gradient-to-br from-[#06183A] via-[#041E42] to-[#020B1A] border border-sky-400/45 text-white shadow-xl",
        compact ? "p-3.5 space-y-2.5" : "p-4 sm:p-5 space-y-3.5",
        className
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-sky-500/20 border border-sky-400/40 text-sky-300 flex items-center justify-center shrink-0 mt-0.5">
            <CreditCard className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-sky-300">
                Card Payment
              </span>
              <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/35 text-[9px] font-black uppercase tracking-wider text-emerald-300">
                Visa · Mastercard · Amex
              </span>
            </div>
            <p className="text-xs text-zinc-200 mt-0.5 leading-snug">
              {resolvedSubtitle}
            </p>
          </div>
        </div>

        {referenceId && (
          <span className="text-[10px] font-mono text-zinc-300 shrink-0">
            Ref: <strong className="text-white select-all">{referenceId}</strong>
          </span>
        )}
      </div>

      <a
        href={targetCheckoutUrl}
        target="_blank"
        rel="noopener noreferrer"
        onClick={onProceed}
        className={cn(
          "w-full rounded-xl bg-gradient-to-r from-[#2563EB] via-[#1D4ED8] to-[#2563EB] hover:brightness-110 text-white font-black uppercase tracking-wider inline-flex items-center justify-center gap-2.5 shadow-lg shadow-blue-900/40 border border-sky-300/30 transition-all cursor-pointer",
          compact ? "min-h-[44px] px-4 py-2.5 text-xs" : "min-h-[50px] px-5 py-3 text-xs sm:text-sm"
        )}
      >
        <CreditCard className="w-4 h-4 shrink-0" />
        <span>{buttonLabel}</span>
        <ExternalLink className="w-4 h-4 shrink-0 opacity-90" />
      </a>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px] text-zinc-300 leading-snug">
        <span className="inline-flex items-center gap-1.5">
          <Lock className="w-3.5 h-3.5 text-sky-300 shrink-0" />
          <span>
            Secure <strong className="text-white">Vulta</strong> Checkout · <strong className="text-white">KYC</strong> verifies attendees for AT&amp;T Stadium entry
          </span>
        </span>
        <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold shrink-0">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
          <span>CeeDee Lamb Experience</span>
        </span>
      </div>
    </div>
  );
};
