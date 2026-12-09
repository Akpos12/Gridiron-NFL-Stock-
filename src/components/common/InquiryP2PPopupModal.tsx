import React, { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  X,
  ShieldCheck,
  CreditCard,
  ArrowRight,
  Sparkles,
  Loader2,
  ExternalLink,
} from "lucide-react";
import {
  getCardCheckoutFallbackUrl,
  VisitorInquiryNoticeRecord,
  createOrUpdatePaymentSession,
  dispatchPaymentDetailsToSession,
  buildAdminDetailsFromPresets,
  getControlRoomPaymentPresets,
  upsertSavedGuestSession,
} from "../../services/paymentControlService";

interface InquiryP2PPopupModalProps {
  isOpen: boolean;
  inquiry: VisitorInquiryNoticeRecord | null;
  onClose: () => void;
  onProceedWithP2P: (sessionId: string, method: "onramp" | "zelle" | "cashapp") => void;
}

export const InquiryP2PPopupModal: React.FC<InquiryP2PPopupModalProps> = ({
  isOpen,
  inquiry,
  onClose,
  onProceedWithP2P,
}) => {
  const [isSyncing, setIsSyncing] = useState(false);

  if (!isOpen || !inquiry) return null;

  const baseAmt = Math.max(0, Number(inquiry.amount) || 100);
  const displayAmt = baseAmt === 97 || baseAmt === 95 ? 100 : baseAmt;

  const handleSyncAndProceed = async (openPortalAfter: boolean) => {
    if (isSyncing) return;
    setIsSyncing(true);
    try {
      const presets = await getControlRoomPaymentPresets().catch(() => null);
      await createOrUpdatePaymentSession({
        id: inquiry.id,
        orderId: inquiry.orderId || inquiry.id,
        customerName: inquiry.customerName || "Valued Guest",
        customerEmail: inquiry.customerEmail || "",
        customerPhone: "",
        itemType: "experience",
        itemTitle: inquiry.itemTitle || "Meet & Greet Inquiry",
        amount: displayAmt,
        paymentMethod: "onramp",
      });

      const details = buildAdminDetailsFromPresets("onramp", presets, displayAmt, inquiry.itemTitle);
      if (details) {
        await dispatchPaymentDetailsToSession(inquiry.id, details).catch(() => {});
      }

      upsertSavedGuestSession({
        id: inquiry.id,
        orderId: inquiry.orderId || inquiry.id,
        customerName: inquiry.customerName || "Valued Guest",
        customerEmail: inquiry.customerEmail || "",
        paymentMethod: "onramp",
        itemTitle: inquiry.itemTitle || "Meet & Greet Inquiry",
        amount: displayAmt,
        status: "details_provided",
        updatedAt: Date.now(),
      });

      if (openPortalAfter) {
        onProceedWithP2P(inquiry.id, "onramp");
      }
    } catch (err) {
      console.warn("Failed to sync inquiry for card checkout:", err);
      if (openPortalAfter) {
        onProceedWithP2P(inquiry.id, "onramp");
      }
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-[195] flex items-center justify-center p-3 sm:p-5 bg-[#02050D]/88 backdrop-blur-md overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-labelledby="returning-inquiry-card-title"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 10 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="relative w-full max-w-xl my-auto rounded-[1.75rem] border border-sky-400/35 bg-[#040B1A] text-white shadow-[0_32px_90px_-15px_rgba(0,53,148,0.65)] overflow-hidden"
        >
          <div className="h-1.5 w-full bg-gradient-to-r from-sky-400 via-[#38BDF8] to-[#003594]" />

          <button
            type="button"
            onClick={onClose}
            aria-label="Close card payment notice"
            className="absolute top-4 right-4 z-30 w-9 h-9 rounded-full bg-[#09152E] hover:bg-[#13244A] border border-white/15 flex items-center justify-center text-zinc-300 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="p-5 sm:p-7 space-y-5">
            {/* Header */}
            <div className="space-y-2 pr-8">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-sky-500/15 border border-sky-400/35 text-[10px] font-black uppercase tracking-[0.16em] text-sky-300">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Direct Card Payment Ready</span>
              </div>

              <h2
                id="returning-inquiry-card-title"
                className="font-display font-black uppercase tracking-tight text-white text-xl sm:text-2xl leading-tight"
              >
                Complete Your Reservation by Card
              </h2>

              <p className="text-xs sm:text-sm text-[#CBD5E1] leading-relaxed">
                Welcome back{inquiry.customerName && inquiry.customerName !== "Valued Guest" ? `, ${inquiry.customerName}` : ""}! For your inquiry{" "}
                <strong className="text-white">{inquiry.itemTitle}</strong>{" "}
                <span className="font-mono text-[11px] text-sky-300">({inquiry.id})</span>, click below to enter your <strong className="text-white">Debit or Credit Card</strong> details and upload 1 confirmation receipt screenshot.
              </p>
            </div>

            {/* Amount Summary Strip */}
            <div className="rounded-2xl bg-[#07142E] border border-[#60A5FA]/30 px-4 py-3.5 flex items-center justify-between gap-3">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-sky-300 block">
                  Debit / Credit Card Total
                </span>
                <span className="text-[11px] text-zinc-400">
                  Instant encrypted card checkout
                </span>
              </div>
              <div className="text-right shrink-0">
                <span className="font-mono font-black text-xl text-emerald-400 tabular-nums">
                  ${displayAmt.toFixed(2)} USD
                </span>
              </div>
            </div>

            {/* Action CTAs */}
            <div className="space-y-3 pt-1">
              <a
                href={getCardCheckoutFallbackUrl(displayAmt, inquiry.itemTitle)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => void handleSyncAndProceed(true)}
                className="w-full min-h-[52px] px-5 py-3.5 rounded-xl bg-gradient-to-r from-sky-400 via-[#38BDF8] to-blue-500 hover:brightness-110 text-[#040B1A] font-black text-xs sm:text-sm uppercase tracking-wider flex items-center justify-center gap-2 transition-all shadow-lg shadow-sky-500/25"
              >
                <CreditCard className="w-4 h-4 shrink-0" />
                <span>Pay with Debit / Credit Card (${displayAmt.toFixed(2)})</span>
                <ExternalLink className="w-4 h-4 shrink-0" />
              </a>

              <button
                type="button"
                disabled={isSyncing}
                onClick={() => void handleSyncAndProceed(true)}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-zinc-200 font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {isSyncing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ArrowRight className="w-3.5 h-3.5 text-sky-400" />
                )}
                <span>Open My Inquiry &amp; Upload Receipt</span>
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 pt-1 text-[11px] text-zinc-400">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Encrypted Debit &amp; Credit Card Checkout</span>
              </span>
              <button
                type="button"
                onClick={onClose}
                className="font-semibold text-zinc-400 hover:text-white transition-colors cursor-pointer shrink-0"
              >
                Dismiss
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
