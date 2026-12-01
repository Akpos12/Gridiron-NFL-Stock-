import React, { useState, useEffect, useRef } from "react";
import {
  ShieldCheck,
  Lock,
  LifeBuoy,
  CheckCircle2,
  Printer,
  HeartHandshake,
  ExternalLink,
  CreditCard,
  Bitcoin,
  Loader2,
  Clock,
  ArrowRight,
  AlertCircle,
  Smartphone,
} from "lucide-react";
import { CHARITY_ALLOCATION } from "./GridironBrandMark";
import { usePaymentAvailability } from "../../hooks/usePaymentAvailability";
import { createOrUpdatePaymentSession } from "../../services/paymentControlService";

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

const VisaWordmark: React.FC = () => (
  <svg
    viewBox="0 0 64 22"
    className="h-5 w-auto"
    aria-label="Visa"
    xmlns="http://www.w3.org/2000/svg"
  >
    <rect width="64" height="22" rx="4" fill="#FFFFFF" fillOpacity="0.96" />
    <text
      x="32"
      y="15.5"
      textAnchor="middle"
      fill="#1A1F71"
      fontFamily="Arial, sans-serif"
      fontWeight="900"
      fontStyle="italic"
      fontSize="12"
      letterSpacing="0.8"
    >
      VISA
    </text>
  </svg>
);

const MastercardMark: React.FC = () => (
  <svg
    viewBox="0 0 64 22"
    className="h-5 w-auto"
    aria-label="Mastercard"
    xmlns="http://www.w3.org/2000/svg"
  >
    <rect width="64" height="22" rx="4" fill="#0B132B" stroke="#FFFFFF" strokeOpacity="0.18" />
    <circle cx="26.5" cy="11" r="6.2" fill="#EB001B" />
    <circle cx="37.5" cy="11" r="6.2" fill="#F79E1B" fillOpacity="0.92" />
  </svg>
);

export const StripeCardCheckoutPanel: React.FC<StripeCardCheckoutPanelProps> = ({
  amountUsd,
  itemName,
  itemDescription,
  sessionId,
  customerName,
  customerEmail,
  customerPhone,
  playerName,
  itemType = "experience",
  venue,
  isCharityEligible = true,
  preferredWallet = "card",
  applePayDiscountApplied = false,
  signedJerseyIncluded = false,
  hideCashApp = false,
  onCustomerDetailsNeeded,
  onReturnToOptions,
  onSwitchToBitcoin,
  onSwitchToOnramp,
  onContactSupport,
  onVerifiedSuccess,
}) => {
  const { loading, stripeConfigured, cardLinkConfigured, presets } = usePaymentAvailability({
    hideCashApp,
  });

  const [phase, setPhase] = useState<"ready" | "launching" | "receipt">("ready");
  const [launchError, setLaunchError] = useState<string | null>(null);
  const [verifiedReceipt, setVerifiedReceipt] = useState<VerifiedStripePaymentReceipt | null>(null);
  const onVerifiedSuccessRef = useRef(onVerifiedSuccess);
  onVerifiedSuccessRef.current = onVerifiedSuccess;
  const verifiedStripeSessionRef = useRef<string | null>(null);

  // Verify returning Stripe Hosted Checkout session
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const paymentStatus = params.get("payment_status");
    const stripeSessionId = params.get("stripe_session_id");
    if (paymentStatus === "success" && stripeSessionId && verifiedStripeSessionRef.current !== stripeSessionId) {
      verifiedStripeSessionRef.current = stripeSessionId;
      fetch(`/api/payments/verify-session?session_id=${encodeURIComponent(stripeSessionId)}`)
        .then((r) => r.json())
        .then((data) => {
          if (data?.ok && data.paymentStatus === "paid") {
            const receipt: VerifiedStripePaymentReceipt = {
              sessionId: data.id,
              amountTotal: (data.amountTotal || amountUsd * 100) / 100,
              currency: String(data.currency || "usd").toUpperCase(),
              customerEmail: data.customerEmail || customerEmail,
              customerName: data.customerName || customerName,
              paymentIntent: data.paymentIntent,
              timestamp: new Date().toLocaleString(),
              itemName,
            };
            setVerifiedReceipt(receipt);
            setPhase("receipt");
            onVerifiedSuccessRef.current?.(receipt);
          }
        })
        .catch(() => {});
    }
  }, [amountUsd, customerEmail, customerName, itemName]);

  const handleLaunchHostedStripeCheckout = async () => {
    if (onCustomerDetailsNeeded && !onCustomerDetailsNeeded()) {
      return;
    }
    setLaunchError(null);
    setPhase("launching");

    const resolvedName = (customerName || "Checkout Guest").trim();
    const resolvedVenue =
      venue ||
      (itemDescription?.includes("AT&T Stadium") || itemName.toLowerCase().includes("ceedee")
        ? "AT&T Stadium · Arlington, Texas"
        : "");

    void createOrUpdatePaymentSession({
      id: sessionId,
      orderId: sessionId,
      customerName: resolvedName,
      customerEmail,
      customerPhone,
      itemType,
      itemTitle: itemName,
      ...(resolvedVenue ? { venue: resolvedVenue } : {}),
      amount: amountUsd,
      paymentMethod: "card",
      status: "awaiting_admin_details",
    }).catch(() => {});

    try {
      const response = await fetch("/api/payments/create-checkout-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amountCents: Math.round(amountUsd * 100),
          itemName,
          itemDescription:
            itemDescription ||
            `${itemName}${playerName ? ` — ${playerName}` : ""}`,
          sessionId,
          customerEmail,
          customerName,
          preferredWallet,
          metadata: {
            inquiry_id: sessionId,
            player_name: playerName || "",
            customer_phone: customerPhone || "",
            apple_pay_discount: applePayDiscountApplied ? "5%" : "none",
            signed_jersey_addon: signedJerseyIncluded ? "included_$195" : "none",
            charity_beneficiary: CHARITY_ALLOCATION.beneficiary,
            charity_allocation_usd: isCharityEligible
              ? String(CHARITY_ALLOCATION.charitableContributionUsd)
              : "0",
          },
        }),
      });

      const payload = await response.json().catch(() => ({}));
      if (response.ok && payload?.ok && payload?.url) {
        window.location.assign(payload.url);
        return;
      }

      setLaunchError(
        payload?.error ||
          "Stripe hosted checkout is currently offline. Please select one of our active instant options below."
      );
      setPhase("ready");
    } catch {
      setLaunchError(
        "Unable to reach Stripe hosted checkout right now. Please select an active instant option below."
      );
      setPhase("ready");
    }
  };

  if (phase === "receipt" && verifiedReceipt) {
    return (
      <div className="rounded-2xl bg-[#050816] border border-emerald-500/35 p-6 space-y-5 shadow-2xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-6 h-6 text-emerald-400" />
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-widest text-emerald-400 block">
                Transaction Confirmed
              </span>
              <h4 className="text-lg font-bold text-white">Automatic Payment Receipt</h4>
            </div>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-bold text-white inline-flex items-center gap-2 cursor-pointer"
          >
            <Printer className="w-4 h-4 text-sky-400" />
            Print Receipt
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-[#03050C] border border-white/10">
            <span className="text-zinc-400 block">Receipt / Stripe Session ID</span>
            <span className="font-mono text-white font-semibold break-all">
              {verifiedReceipt.sessionId}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-[#03050C] border border-white/10">
            <span className="text-zinc-400 block">Verified Amount Paid</span>
            <span className="font-mono text-sky-300 font-bold text-base">
              ${verifiedReceipt.amountTotal.toFixed(2)} {verifiedReceipt.currency}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-[#03050C] border border-white/10">
            <span className="text-zinc-400 block">Passholder</span>
            <span className="text-white font-semibold">{verifiedReceipt.customerName}</span>
            <span className="text-zinc-400 block text-[11px]">{verifiedReceipt.customerEmail}</span>
          </div>
          <div className="p-3 rounded-xl bg-[#03050C] border border-white/10">
            <span className="text-zinc-400 block">Confirmed Timestamp</span>
            <span className="text-white font-mono">{verifiedReceipt.timestamp}</span>
          </div>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="rounded-2xl bg-[#050816] border border-white/10 p-6 flex items-center justify-center gap-2.5 text-xs text-zinc-300">
        <Loader2 className="w-4 h-4 animate-spin text-sky-400" />
        <span>Checking live gateway availability...</span>
      </div>
    );
  }

  // Honest Zero-KYC fallback: never collect card/CVV numbers or pretend Card is active if unconfigured
  if (!stripeConfigured && !cardLinkConfigured) {
    return (
      <div className="rounded-2xl bg-[#050816] border border-sky-500/30 p-5 sm:p-6 space-y-5 shadow-xl">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5 text-sky-300" />
          </div>
          <div className="space-y-1">
            <span className="text-[10px] font-black uppercase tracking-wider text-sky-300 block">
              Card Gateway Scheduled Maintenance · $0 Charged
            </span>
            <h4 className="text-sm sm:text-base font-extrabold text-white">
              Direct Card Processing Is Temporarily Offline
            </h4>
            <p className="text-xs text-zinc-300 leading-relaxed">
              We never ask for or collect card numbers or CVV codes when hosted card checkout is offline. Use any of our active Zero-KYC instant checkout options below to lock in your{" "}
              <strong className="text-white font-mono">${amountUsd.toFixed(2)} USD</strong> order immediately.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {onSwitchToBitcoin && (
            <button
              type="button"
              onClick={onSwitchToBitcoin}
              className="min-h-[48px] px-4 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-black text-xs uppercase tracking-wider inline-flex items-center justify-center gap-2 transition-all cursor-pointer shadow-lg"
            >
              <Bitcoin className="w-4 h-4 shrink-0" />
              <span>Pay with USDC / Bitcoin (5% Off)</span>
            </button>
          )}

          {(onSwitchToOnramp || onReturnToOptions) && (
            <button
              type="button"
              onClick={onSwitchToOnramp || onReturnToOptions}
              className="min-h-[48px] px-4 py-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-black font-black text-xs uppercase tracking-wider inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <Smartphone className="w-4 h-4 shrink-0" />
              <span>{onSwitchToOnramp ? "Apple Pay / Card → USDC" : "View Zero-KYC Methods"}</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
          <button
            type="button"
            onClick={onReturnToOptions}
            className="text-xs font-bold text-sky-300 hover:text-white inline-flex items-center gap-1 cursor-pointer"
          >
            <span>View All Active Payment Methods</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onContactSupport}
            className="text-xs font-semibold text-zinc-400 hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LifeBuoy className="w-3.5 h-3.5 text-sky-400" />
            <span>Contact Concierge Desk</span>
          </button>
        </div>
      </div>
    );
  }

  const coordinationFee = isCharityEligible
    ? Math.max(0, amountUsd - CHARITY_ALLOCATION.charitableContributionUsd)
    : amountUsd;
  const charityShare = isCharityEligible ? CHARITY_ALLOCATION.charitableContributionUsd : 0;

  return (
    <div className="rounded-2xl bg-[#050816] border border-[#013369]/60 overflow-hidden shadow-2xl">
      {/* Top Formal Navy Strip */}
      <div className="px-5 py-4 bg-gradient-to-r from-[#013369] via-[#08112B] to-[#050816] border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-blue-500/15 border border-blue-400/35 flex items-center justify-center">
            <Lock className="w-4 h-4 text-sky-300" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-white tracking-tight">
              {stripeConfigured ? "Hosted Stripe Card Checkout" : (presets?.cardLabel || "Verified Card Invoice Portal")}
            </h4>
            <p className="text-[11px] text-zinc-300">
              Completed securely off-site — card numbers are never entered on this page
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <VisaWordmark />
          <MastercardMark />
        </div>
      </div>

      {/* Payment Summary Breakdown */}
      <div className="p-5 sm:p-6 space-y-5">
        <div className="rounded-xl bg-[#03050C] border border-white/10 p-4 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-zinc-400">Item</span>
            <span className="font-semibold text-white text-right">{itemName}</span>
          </div>
          {playerName && (
            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-400">Requested Athlete</span>
              <span className="font-semibold text-white">{playerName}</span>
            </div>
          )}

          {isCharityEligible && (
            <div className="border-t border-white/10 pt-3 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">Concierge &amp; Event Coordination Fee</span>
                <span className="font-mono text-zinc-200">${coordinationFee.toFixed(2)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-300 flex items-center gap-1.5">
                  <HeartHandshake className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>Earmarked Allocation ({CHARITY_ALLOCATION.beneficiary})</span>
                </span>
                <span className="font-mono text-emerald-400 font-semibold">
                  ${charityShare.toFixed(2)}
                </span>
              </div>
            </div>
          )}

          {applePayDiscountApplied && (
            <div className="border-t border-white/10 pt-3 space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">Regular Public Meet &amp; Greet Ticket</span>
                <span className="font-mono text-zinc-400 line-through">$100.00</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-emerald-300 font-semibold">Apple Pay Fan Discount (5% OFF)</span>
                <span className="font-mono text-emerald-400 font-semibold">−$5.00</span>
              </div>
            </div>
          )}

          {signedJerseyIncluded && (
            <div className="border-t border-white/10 pt-2.5 flex items-center justify-between text-xs">
              <span className="text-sky-200 font-semibold">Add-On: Signed CeeDee Lamb #88 Jersey</span>
              <span className="font-mono text-white font-semibold">+$195.00</span>
            </div>
          )}

          <div className="border-t border-white/10 pt-3 flex items-baseline justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-zinc-300">
              Total Payment Amount
            </span>
            <span className="text-2xl sm:text-3xl font-mono font-extrabold text-white tabular-nums">
              ${amountUsd.toFixed(2)}
            </span>
          </div>
        </div>

        {/* Truthful Zero Card Storage Notice */}
        <div className="flex items-start gap-3 p-3.5 rounded-xl bg-[#08112B]/80 border border-white/10">
          <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="text-xs font-semibold text-white">
              Zero Card Data Collected On This Website
            </p>
            <p className="text-[11px] text-zinc-400 leading-relaxed">
              Debit/credit card numbers and CVV codes are never entered or stored on{" "}
              <span className="text-zinc-200">{CHARITY_ALLOCATION.websiteDomain}</span>. You will complete payment on the encrypted third-party hosted checkout page.
            </p>
          </div>
        </div>

        {launchError && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/35 text-rose-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{launchError}</span>
          </div>
        )}

        {/* Primary Action */}
        <div className="space-y-3">
          {stripeConfigured ? (
            <button
              type="button"
              disabled={phase === "launching"}
              onClick={handleLaunchHostedStripeCheckout}
              className="w-full min-h-[52px] px-6 py-4 rounded-xl bg-gradient-to-r from-[#013369] via-[#1D4ED8] to-[#2563EB] hover:from-[#1D4ED8] hover:to-[#3B82F6] disabled:opacity-60 text-white font-extrabold text-sm uppercase tracking-wider flex items-center justify-center gap-2.5 shadow-[0_10px_30px_rgba(37,99,235,0.3)] border border-blue-400/25 transition-all cursor-pointer"
            >
              {phase === "launching" ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Opening Hosted Stripe Checkout...</span>
                </>
              ) : (
                <>
                  <CreditCard className="w-4 h-4" />
                  <span>Continue to Hosted Card Checkout — ${amountUsd.toFixed(2)}</span>
                  <ExternalLink className="w-4 h-4" />
                </>
              )}
            </button>
          ) : (
            <a
              href={presets?.cardPaymentLink?.trim() || "#"}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[52px] px-6 py-4 rounded-xl bg-gradient-to-r from-[#013369] via-[#1D4ED8] to-[#2563EB] hover:brightness-110 text-white font-extrabold text-sm uppercase tracking-wider flex items-center justify-center gap-2.5 shadow-[0_10px_30px_rgba(37,99,235,0.3)] border border-blue-400/25 transition-all cursor-pointer"
            >
              <CreditCard className="w-4 h-4" />
              <span>Open Verified Card Portal — ${amountUsd.toFixed(2)}</span>
              <ExternalLink className="w-4 h-4" />
            </a>
          )}

          <button
            type="button"
            onClick={onReturnToOptions}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-transparent hover:bg-white/5 border border-white/10 text-xs font-semibold text-zinc-300 hover:text-white transition-colors cursor-pointer"
          >
            {hideCashApp
              ? "Prefer USDC / Bitcoin, Apple Pay Onramp, or Zelle? View Other Options"
              : "Prefer USDC / Bitcoin, Apple Pay Onramp, or P2P? View Other Options"}
          </button>
        </div>
      </div>
    </div>
  );
};
