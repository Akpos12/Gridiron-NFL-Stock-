import React, { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  X,
  Check,
  Sparkles,
  Calendar,
  MapPin,
  ArrowRight,
  User,
  Mail,
  CheckCircle2,
  AlertCircle,
  CreditCard,
  ShieldCheck,
} from "lucide-react";
import ceedeeSignedJerseyImg from "../assets/images/ceedee_lamb_signed_jersey_1795712835942.jpg";
import { CeeDeeLiveAvailabilityBar } from "./common/CeeDeeLiveAvailabilityBar";
import { cn } from "../lib/utils";

export const CEEDEE_REGULAR_TICKET_USD = 100;
export const CEEDEE_P2P_DISCOUNT_USD = 0;
export const CEEDEE_P2P_TICKET_USD = 100;
export const CEEDEE_CRYPTO_DISCOUNT_USD = 0;
export const CEEDEE_DISCOUNTED_TICKET_USD = 100;
export const CEEDEE_SIGNED_JERSEY_ADDON_USD = 250;
export const CEEDEE_COMBINED_BUNDLE_USD = 350;

export interface CeeDeePromoSelection {
  includeJersey: boolean;
  totalUsd: number;
  discountUsd: number;
  paymentPreference: "p2p" | "crypto" | "regular" | "other_methods";
  customerName?: string;
  customerEmail?: string;
}

interface CeeDeePublicPromoOfferModalProps {
  isOpen: boolean;
  initialIncludeJersey?: boolean;
  initialCustomerName?: string;
  initialCustomerEmail?: string;
  sessionId?: string;
  onClose: () => void;
  onSelectOffer: (selection: CeeDeePromoSelection) => void;
  onCustomerDetailsChange?: (name: string, email: string) => void;
}

export const CeeDeePublicPromoOfferModal: React.FC<CeeDeePublicPromoOfferModalProps> = ({
  isOpen,
  initialIncludeJersey = false,
  initialCustomerName = "",
  initialCustomerEmail = "",
  onClose,
  onSelectOffer,
  onCustomerDetailsChange,
}) => {
  const [includeJersey, setIncludeJersey] = useState<boolean>(initialIncludeJersey);
  const [customerName, setCustomerName] = useState<string>(
    () => initialCustomerName || localStorage.getItem("nfl_guest_sender_name") || ""
  );
  const [customerEmail, setCustomerEmail] = useState<string>(
    () => initialCustomerEmail || localStorage.getItem("nfl_guest_buyer_email") || ""
  );
  const [validationError, setValidationError] = useState<string | null>(null);

  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const emailInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setIncludeJersey(initialIncludeJersey);
  }, [initialIncludeJersey]);

  useEffect(() => {
    if (initialCustomerName) setCustomerName(initialCustomerName);
  }, [initialCustomerName]);

  useEffect(() => {
    if (initialCustomerEmail) setCustomerEmail(initialCustomerEmail);
  }, [initialCustomerEmail]);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) {
      setValidationError(null);
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onCloseRef.current();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  if (!isOpen) return null;

  const trimmedName = customerName.trim();
  const trimmedEmail = customerEmail.trim();
  const isValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail);
  const hasValidForm = trimmedName.length >= 2 && isValidEmail;

  const jerseyAddonTotal = includeJersey ? CEEDEE_SIGNED_JERSEY_ADDON_USD : 0;
  const bundleSavings = includeJersey ? (CEEDEE_REGULAR_TICKET_USD + CEEDEE_SIGNED_JERSEY_ADDON_USD - CEEDEE_COMBINED_BUNDLE_USD) : 0;
  const regularTotal = includeJersey ? CEEDEE_COMBINED_BUNDLE_USD : CEEDEE_REGULAR_TICKET_USD;

  const handleNameChange = (val: string) => {
    setCustomerName(val);
    setValidationError(null);
    onCustomerDetailsChange?.(val, customerEmail);
  };

  const handleEmailChange = (val: string) => {
    setCustomerEmail(val);
    setValidationError(null);
    onCustomerDetailsChange?.(customerName, val);
  };

  const handleValidationFailure = () => {
    if (trimmedName.length < 2) {
      setValidationError("Please enter your Full Name above before continuing.");
      nameInputRef.current?.focus();
      return;
    }
    if (!isValidEmail) {
      setValidationError("Please enter a valid Gmail address above before continuing.");
      emailInputRef.current?.focus();
    }
  };

  const persistLocalCustomerDetails = () => {
    try {
      if (trimmedName) localStorage.setItem("nfl_guest_sender_name", trimmedName);
      if (trimmedEmail) localStorage.setItem("nfl_guest_buyer_email", trimmedEmail);
      sessionStorage.setItem("nfl_ceedee_public_promo_jersey_v1", String(includeJersey));
    } catch {
      // ignore storage errors
    }
    onCustomerDetailsChange?.(trimmedName, trimmedEmail);
  };

  const handleContinueCardCheckout = () => {
    if (!hasValidForm) {
      handleValidationFailure();
      return;
    }
    persistLocalCustomerDetails();
    onSelectOffer({
      includeJersey,
      totalUsd: regularTotal,
      discountUsd: 0,
      paymentPreference: "regular",
      customerName: trimmedName,
      customerEmail: trimmedEmail,
    });
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.24, ease: "easeOut" }}
        className="fixed inset-0 z-[170] flex items-center justify-center p-3 sm:p-5 bg-[#020612]/88 backdrop-blur-md overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ceedee-promo-offer-headline"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 10 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          className="relative w-full max-w-3xl my-auto rounded-[1.75rem] border border-[#B0B7BC]/35 bg-[#040B1A] text-white shadow-[0_32px_90px_-15px_rgba(0,53,148,0.65)] overflow-hidden"
        >
          {/* Subtle Stadium Overhead Lighting & Metallic Silver Accent Hairline */}
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                "radial-gradient(ellipse 85% 45% at 50% -5%, rgba(56, 189, 248, 0.22) 0%, rgba(0, 53, 148, 0.28) 38%, rgba(4, 11, 26, 0.96) 75%)",
            }}
          />
          <div
            aria-hidden="true"
            className="h-1 w-full bg-gradient-to-r from-[#002244] via-[#E2E8F0] to-[#002244]"
          />

          {/* Close Button */}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close exclusive fan offer"
            className="absolute top-4 right-4 z-30 w-10 h-10 rounded-full bg-[#09152E]/90 hover:bg-[#13244A] border border-[#B0B7BC]/30 flex items-center justify-center text-[#E2E8F0] hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          {/* Scrollable Container */}
          <div className="relative z-10 p-5 sm:p-8 max-h-[88vh] overflow-y-auto space-y-5">
            {/* 1. Clean Header + Live Slot Count */}
            <div className="space-y-3 pr-8">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-[#002244]/90 border border-[#B0B7BC]/35 text-[10px] font-black uppercase tracking-[0.2em] text-[#93C5FD]">
                <Sparkles className="w-3.5 h-3.5 text-[#7DD3FC]" />
                <span>December 26th · AT&amp;T Stadium, Arlington, TX</span>
              </div>

              <div>
                <h2
                  id="ceedee-promo-offer-headline"
                  className="font-display font-black uppercase tracking-tight text-white leading-[1.05] text-2xl sm:text-3xl"
                >
                  CEEDÉE LAMB PUBLIC MEET &amp; GREET
                </h2>
                <p className="text-xs sm:text-sm text-[#CBD5E1] mt-1.5 leading-relaxed max-w-2xl">
                  Headlined by CeeDee Lamb with special guest Dallas Cowboys players &amp; Dallas Cowboys Cheerleaders at AT&amp;T Stadium. Choose <strong className="text-white">Public Meet &amp; Greet ($100 · reg. $200)</strong> or <strong className="text-white">Signed Jersey Option ($350 · reg. $450)</strong>. Card payments are temporarily unavailable due to an unusually high volume of people trying to make payments at the moment — in the meantime, we recommend using the P2P payment option (<strong className="text-emerald-300">Cash App: $janvel123</strong>) to complete your purchase and drop your receipt after payment.
                </p>
              </div>

              <CeeDeeLiveAvailabilityBar variant="compact" />
            </div>

            {/* 2. Pass Rate & Signed Jersey Upgrade */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
              {/* Left: Admission Details */}
              <div className="md:col-span-5 rounded-2xl border border-[#7DD3FC]/30 bg-gradient-to-br from-[#07142E] to-[#030917] p-4 sm:p-5 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-black uppercase tracking-[0.18em] text-[#93C5FD]">
                      Public Meet &amp; Greet
                    </span>
                    <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-[10px] font-black uppercase text-emerald-300">
                      Cash App Active
                    </span>
                  </div>

                  <div className="flex items-baseline gap-2.5 pt-1">
                    <span className="font-mono font-semibold text-[#94A3B8] text-lg line-through tabular-nums">
                      $200
                    </span>
                    <span className="font-mono font-black text-white text-4xl leading-none tabular-nums">
                      ${CEEDEE_REGULAR_TICKET_USD.toFixed(2)}
                    </span>
                    <span className="text-xs font-bold text-[#94A3B8]">USD</span>
                  </div>
                  <p className="text-[11px] text-[#CBD5E1] leading-relaxed">
                    Includes December 26th meet &amp; greet entry, photo op, and signed 8x10. Reverts to $200 in 4 days. Game ticket not included.
                  </p>
                </div>

                <div className="pt-3 border-t border-white/10 space-y-1 text-[11px] text-[#94A3B8]">
                  <div className="flex items-center gap-2 text-[#E2E8F0]">
                    <Calendar className="w-3.5 h-3.5 text-[#60A5FA] shrink-0" />
                    <span>Saturday, December 26, 2026 · 11:00am–3:00pm</span>
                  </div>
                  <div className="flex items-center gap-2 text-[#E2E8F0]">
                    <MapPin className="w-3.5 h-3.5 text-[#60A5FA] shrink-0" />
                    <span>AT&amp;T Stadium · Club Level, Arlington, TX</span>
                  </div>
                  <div className="flex items-center gap-2 text-[#E2E8F0]">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#7DD3FC] shrink-0" />
                    <span>Instant checkout · Limited to 75 attendees</span>
                  </div>
                </div>
              </div>

              {/* Right: Optional Signed CeeDee Lamb #88 Jersey */}
              <div
                className={cn(
                  "md:col-span-7 rounded-2xl border transition-all duration-200 p-4 sm:p-5 flex flex-col justify-between gap-3.5",
                  includeJersey
                    ? "border-[#7DD3FC]/65 bg-gradient-to-br from-[#0A1A3A] to-[#040B1A] shadow-[0_0_28px_rgba(56,189,248,0.18)]"
                    : "border-[#B0B7BC]/25 bg-[#050E22]/90 hover:border-[#B0B7BC]/45"
                )}
              >
                <div className="flex flex-col sm:flex-row gap-4 items-start">
                  <div className="w-full sm:w-32 aspect-[4/3] sm:aspect-square rounded-xl overflow-hidden border border-[#B0B7BC]/35 bg-[#030816] shrink-0">
                    <img
                      src={ceedeeSignedJerseyImg}
                      alt="Authentic Hand-Signed CeeDee Lamb #88 Dallas Cowboys Jersey"
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <div className="space-y-1.5 flex-1">
                    <span className="text-[10px] font-black uppercase tracking-[0.18em] text-[#93C5FD] block">
                      Option 2 · All-In / Combined Tier
                    </span>
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="font-display font-black uppercase tracking-tight text-white text-base sm:text-lg leading-tight">
                        Signed Jersey Option
                      </h3>
                      <div className="flex items-baseline gap-1.5 shrink-0">
                        <span className="font-mono text-xs text-[#94A3B8] line-through">$450</span>
                        <span className="font-mono font-black text-[#7DD3FC] text-sm">
                          ${CEEDEE_COMBINED_BUNDLE_USD}
                        </span>
                      </div>
                    </div>
                    <p className="text-[11px] text-[#CBD5E1] leading-relaxed">
                      Includes Public Meet &amp; Greet (entry, photo op &amp; signed 8x10) plus an authentic hand-signed CeeDee Lamb Dallas Cowboys #88 jersey &amp; pro photo emailed after ($350.00 USD for 4 days; returns to $450).
                    </p>
                  </div>
                </div>

                <label
                  htmlFor="ceedee-signed-jersey-toggle"
                  className={cn(
                    "flex items-center justify-between gap-3 p-3 rounded-xl border cursor-pointer transition-all select-none",
                    includeJersey
                      ? "bg-[#003594]/50 border-[#7DD3FC] text-white"
                      : "bg-[#030816]/85 border-[#B0B7BC]/25 hover:border-[#B0B7BC]/50 text-[#E2E8F0]"
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <input
                      id="ceedee-signed-jersey-toggle"
                      type="checkbox"
                      checked={includeJersey}
                      onChange={(e) => setIncludeJersey(e.target.checked)}
                      className="sr-only"
                    />
                    <span
                      className={cn(
                        "w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors",
                        includeJersey
                          ? "bg-[#38BDF8] border-[#38BDF8] text-[#030816]"
                          : "bg-[#040B1A] border-[#B0B7BC]/50 text-transparent"
                      )}
                    >
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    </span>
                    <span className="text-xs font-extrabold tracking-tight truncate">
                      {includeJersey
                        ? "Signed Jersey Option Selected ($350.00)"
                        : "Upgrade to Signed Jersey Option ($350.00)"}
                    </span>
                  </div>
                  <span className="font-mono text-xs font-black text-[#7DD3FC] shrink-0 tabular-nums">
                    +$250.00
                  </span>
                </label>
              </div>
            </div>

            {/* 3. Guest Name, Gmail & Order Total */}
            <div className="rounded-2xl bg-[#061229]/90 border border-[#60A5FA]/30 p-4 sm:p-5 space-y-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-white/10">
                <div>
                  <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider text-white">
                    Your Registration Details &amp; Total
                  </h3>
                  <p className="text-[11px] text-[#94A3B8]">
                    {includeJersey
                      ? "Combined Ticket + Signed Jersey for December 26th"
                      : "General Meet & Greet Ticket for December 26th"}
                  </p>
                </div>
                <div className="flex items-baseline gap-2 sm:text-right">
                  <span className="text-lg font-mono font-black text-white tabular-nums">
                    ${regularTotal.toFixed(2)} USD
                  </span>
                </div>
              </div>

              {/* Itemized Price Breakdown Before Checkout */}
              <div className="rounded-xl bg-[#030816]/90 border border-white/10 p-3.5 space-y-1.5 text-xs">
                <div className="flex items-center justify-between text-[#CBD5E1]">
                  <span>General Meet &amp; Greet Ticket (Dec 26th)</span>
                  <span className="font-mono font-bold text-white tabular-nums">
                    ${CEEDEE_REGULAR_TICKET_USD.toFixed(2)}
                  </span>
                </div>
                {includeJersey && (
                  <>
                    <div className="flex items-center justify-between text-[#7DD3FC]">
                      <span>Exclusive Signed CeeDee Lamb Jersey</span>
                      <span className="font-mono font-bold tabular-nums">
                        +${jerseyAddonTotal.toFixed(2)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-emerald-300">
                      <span>Combined Bundle Savings</span>
                      <span className="font-mono font-bold tabular-nums">
                        -${bundleSavings.toFixed(2)}
                      </span>
                    </div>
                  </>
                )}
                <div className="pt-2 mt-1 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-black uppercase tracking-wider text-amber-300 text-[11px]">
                    {includeJersey
                      ? "Combined Ticket + Signed Jersey Total"
                      : "Total Due"}
                  </span>
                  <span className="font-mono font-black text-base text-emerald-300 tabular-nums">
                    ${regularTotal.toFixed(2)} USD
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="promo-customer-name"
                    className="text-[10px] font-black uppercase tracking-wider text-[#CBD5E1] flex items-center gap-1.5"
                  >
                    <User className="w-3.5 h-3.5 text-[#60A5FA]" />
                    Full Name <span className="text-rose-400">*</span>
                  </label>
                  <input
                    ref={nameInputRef}
                    id="promo-customer-name"
                    type="text"
                    required
                    autoComplete="name"
                    placeholder="Enter your full name"
                    value={customerName}
                    onChange={(e) => handleNameChange(e.target.value)}
                    className="w-full min-h-[46px] bg-[#030816] border border-[#B0B7BC]/30 focus:border-[#60A5FA] rounded-xl px-3.5 py-2.5 text-sm text-white font-semibold placeholder-[#64748B] focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="promo-customer-gmail"
                    className="text-[10px] font-black uppercase tracking-wider text-[#CBD5E1] flex items-center gap-1.5"
                  >
                    <Mail className="w-3.5 h-3.5 text-[#60A5FA]" />
                    Gmail Address <span className="text-rose-400">*</span>
                  </label>
                  <input
                    ref={emailInputRef}
                    id="promo-customer-gmail"
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="yourname@gmail.com"
                    value={customerEmail}
                    onChange={(e) => handleEmailChange(e.target.value)}
                    className="w-full min-h-[46px] bg-[#030816] border border-[#B0B7BC]/30 focus:border-[#60A5FA] rounded-xl px-3.5 py-2.5 text-sm text-white font-semibold placeholder-[#64748B] focus:outline-none"
                  />
                </div>
              </div>

              {validationError && (
                <div className="flex items-center gap-2 text-xs font-bold text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl px-3 py-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{validationError}</span>
                </div>
              )}
            </div>

            {/* 4. Cash App Checkout CTA */}
            <div className="space-y-3">
              <button
                type="button"
                onClick={handleContinueCardCheckout}
                className="w-full min-h-[54px] px-6 py-4 rounded-xl bg-gradient-to-r from-white via-[#E2E8F0] to-white hover:brightness-105 text-[#040B1A] font-black text-xs sm:text-sm uppercase tracking-wider shadow-[0_12px_28px_-8px_rgba(226,232,240,0.4)] border border-white flex items-center justify-center gap-2.5 transition-all cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 shrink-0 text-[#003594]" />
                <span>Proceed to Cash App Checkout ($janvel123) — ${regularTotal.toFixed(2)}</span>
                <ArrowRight className="w-4 h-4 shrink-0 text-[#003594]" />
              </button>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
};
