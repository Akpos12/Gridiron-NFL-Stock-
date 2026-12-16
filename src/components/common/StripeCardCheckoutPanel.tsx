import React from "react";
import { ArrowLeft } from "lucide-react";
import { isCeeDeePublicMeetGreetItem } from "../../services/paymentControlService";
import { PaymentsUnavailableNotice } from "./PaymentsUnavailableNotice";
import { CeeDeeCardPaymentBox } from "./CeeDeeCardPaymentBox";

export interface VerifiedStripePaymentReceipt {
  sessionId: string;
  amountTotal: number;
  currency: string;
  customerEmail: string;
  customerName: string;
  paymentIntent?: string;
  timestamp: string;
  itemName: string;
}

interface StripeCardCheckoutPanelProps {
  amountUsd: number;
  itemName: string;
  itemDescription?: string;
  sessionId: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  playerName?: string;
  itemType?: "ticket" | "experience" | "merchandise" | "deposit";
  venue?: string;
  isCharityEligible?: boolean;
  preferredWallet?: "apple_pay" | "card";
  applePayDiscountApplied?: boolean;
  signedJerseyIncluded?: boolean;
  hideCashApp?: boolean;
  onCustomerDetailsNeeded?: () => boolean;
  onReturnToOptions: () => void;
  onSwitchToBitcoin?: () => void;
  onSwitchToOnramp?: () => void;
  onContactSupport: () => void;
  onVerifiedSuccess?: (receipt: VerifiedStripePaymentReceipt) => void;
}

export const StripeCardCheckoutPanel: React.FC<StripeCardCheckoutPanelProps> = ({
  amountUsd,
  itemName,
  playerName,
  signedJerseyIncluded,
  sessionId,
  onReturnToOptions,
}) => {
  const isCeeDee =
    isCeeDeePublicMeetGreetItem(itemName, sessionId) ||
    String(playerName || "").toLowerCase().includes("ceedee");

  return (
    <div className="rounded-2xl bg-[#050816] border border-white/10 p-5 sm:p-6 space-y-4 shadow-xl">
      {isCeeDee ? (
        <CeeDeeCardPaymentBox
          amountUsd={amountUsd}
          includeJersey={Boolean(signedJerseyIncluded || itemName.toLowerCase().includes("jersey"))}
          referenceId={sessionId}
        />
      ) : (
        <PaymentsUnavailableNotice referenceId={sessionId} />
      )}
      <button
        type="button"
        onClick={onReturnToOptions}
        className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-zinc-200 hover:text-white transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Go Back</span>
      </button>
    </div>
  );
};
