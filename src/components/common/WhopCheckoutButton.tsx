import React from "react";
import { ExternalLink } from "lucide-react";
import { cn } from "../../lib/utils";

export const CEEDEE_WHOP_CHECKOUT_URL =
  "https://whop.com/nfl-gridiron-f572/ceedee-lamb-meet-greet-at-t-stadium-dec-26/";

export const ENQUIRY_WHOP_CHECKOUT_URL =
  "https://whop.com/nfl-gridiron-f572/50-enquiry-fee/";

interface WhopCheckoutButtonProps {
  className?: string;
  compact?: boolean;
  label?: string;
  sublabel?: string;
  href?: string;
}

export const WhopLogoMark: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 28 28"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    className={cn("w-5 h-5 shrink-0", className)}
  >
    <rect width="28" height="28" rx="7" fill="#FA4616" />
    <path
      d="M5.5 9.25H8.8L11.15 16.55L13.55 9.25H16.45L18.85 16.55L21.2 9.25H24.5L20.55 20.25H17.3L15 13.2L12.7 20.25H9.45L5.5 9.25Z"
      fill="#FFFFFF"
    />
  </svg>
);

export const WhopCheckoutButton: React.FC<WhopCheckoutButtonProps> = ({
  className,
  compact = false,
  label = "Pay with Whop",
  sublabel,
  href = CEEDEE_WHOP_CHECKOUT_URL,
}) => {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${label} (opens external Whop checkout in a new tab)`}
      className={cn(
        "group inline-flex items-center justify-center gap-2.5 rounded-xl bg-[#030712]/95 hover:bg-[#08122B] text-white border border-[#FA4616]/55 hover:border-[#FA4616] font-extrabold uppercase tracking-wider shadow-[0_12px_28px_-10px_rgba(250,70,22,0.35)] transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 cursor-pointer whitespace-nowrap",
        compact ? "min-h-[46px] px-4 py-2.5 text-xs" : "min-h-[54px] px-6 py-3.5 text-sm sm:text-base",
        className
      )}
    >
      <WhopLogoMark className={compact ? "w-4 h-4" : "w-5 h-5"} />
      <span className="flex flex-col items-start leading-tight text-left">
        <span>{label}</span>
        {sublabel && (
          <span className="text-[10px] font-semibold normal-case tracking-normal text-[#CBD5E1]">
            {sublabel}
          </span>
        )}
      </span>
      <ExternalLink className="w-4 h-4 text-[#FA4616] group-hover:text-white transition-colors shrink-0" />
    </a>
  );
};
