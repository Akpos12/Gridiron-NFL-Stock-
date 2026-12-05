import React from "react";
import { ShieldAlert } from "lucide-react";
import { cn } from "../../lib/utils";

interface AttendeeVerificationNoticeProps {
  className?: string;
  compact?: boolean;
}

export const AttendeeVerificationNotice: React.FC<AttendeeVerificationNoticeProps> = ({
  className,
  compact = false,
}) => {
  return (
    <div
      role="note"
      aria-label="Important Attendee Notice"
      className={cn(
        "rounded-2xl border border-amber-400/35 bg-[#060E20]/95 text-left shadow-lg",
        compact ? "p-3.5 space-y-1.5" : "p-4 sm:p-5 space-y-2.5",
        className
      )}
    >
      <div className="flex items-center gap-2 text-amber-300">
        <ShieldAlert className="w-4 h-4 shrink-0 text-amber-400" />
        <span className="text-[11px] font-black uppercase tracking-[0.18em]">
          IMPORTANT ATTENDEE NOTICE
        </span>
      </div>

      <div
        className={cn(
          "text-[#E2E8F0] leading-relaxed space-y-2",
          compact ? "text-[11px]" : "text-xs"
        )}
      >
        <p>
          For security and payment-processing purposes, attendees may be required to complete identity verification (KYC) before their booking can be confirmed.
        </p>
        <p>
          Please have a valid government-issued identification document available if requested during checkout.
        </p>
        <p className="text-[#CBD5E1]">
          Identity verification will be conducted through the designated payment or verification provider. Please review the provider&apos;s privacy policy before submitting your personal information.
        </p>
      </div>
    </div>
  );
};
