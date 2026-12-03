import React, { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  X,
  Check,
  Copy,
  ShieldCheck,
  DollarSign,
  Smartphone,
  ArrowRight,
  Sparkles,
  Loader2,
} from "lucide-react";
import {
  DEFAULT_ZELLE_EMAIL,
  DEFAULT_CASHAPP_TAG,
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
  onProceedWithP2P: (sessionId: string, method: "zelle" | "cashapp") => void;
}

export const InquiryP2PPopupModal: React.FC<InquiryP2PPopupModalProps> = ({
  isOpen,
  inquiry,
  onClose,
  onProceedWithP2P,
}) => {
  const [copiedKey, setCopiedKey] = useState<"zelle" | "cashapp" | null>(null);
  const [switchingMethod, setSwitchingMethod] = useState<"zelle" | "cashapp" | null>(null);

  if (!isOpen || !inquiry) return null;

  const baseAmt = Math.max(0, Number(inquiry.amount) || 100);
  const discountedAmt = Math.max(0, Number(inquiry.discountedAmount) || Math.round(baseAmt * 0.97 * 100) / 100);
  const hasDiscountDiff = discountedAmt < baseAmt;

  const handleCopy = (value: string, key: "zelle" | "cashapp") => {
    try {
      void navigator.clipboard.writeText(value);
    } catch {
      // ignore clipboard errors
    }
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleSelectP2P = async (method: "zelle" | "cashapp") => {
    if (switchingMethod) return;
    setSwitchingMethod(method);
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
        amount: discountedAmt,
        paymentMethod: method,
      });

      const details = buildAdminDetailsFromPresets(method, presets);
      if (details) {
        await dispatchPaymentDetailsToSession(inquiry.id, details).catch(() => {});
      }

      upsertSavedGuestSession({
        id: inquiry.id,
        orderId: inquiry.orderId || inquiry.id,
        customerName: inquiry.customerName || "Valued Guest",
        customerEmail: inquiry.customerEmail || "",
        paymentMethod: method,
        itemTitle: inquiry.itemTitle || "Meet & Greet Inquiry",
        amount: discountedAmt,
        status: details ? "details_provided" : "awaiting_admin_details",
        updatedAt: Date.now(),
      });

      onProceedWithP2P(inquiry.id, method);
    } catch (err) {
      console.warn("Failed to switch inquiry to P2P:", err);
      onProceedWithP2P(inquiry.id, method);
    } finally {
      setSwitchingMethod(null);
    }
  };

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-[195] flex items-center justify-center p-3 sm:p-5 bg-[#02050D]/88 backdrop-blur-md overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-labelledby="returning-inquiry-p2p-title"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 10 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="relative w-full max-w-xl my-auto rounded-[1.75rem] border border-emerald-400/35 bg-[#040B1A] text-white shadow-[0_32px_90px_-15px_rgba(0,53,148,0.65)] overflow-hidden"
        >
          <div className="h-1.5 w-full bg-gradient-to-r from-emerald-400 via-[#38BDF8] to-[#003594]" />

          <button
            type="button"
            onClick={onClose}
            aria-label="Close P2P payment notice"
            className="absolute top-4 right-4 z-30 w-9 h-9 rounded-full bg-[#09152E] hover:bg-[#13244A] border border-white/15 flex items-center justify-center text-zinc-300 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="p-5 sm:p-7 space-y-5">
            {/* Header */}
            <div className="space-y-2 pr-8">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-emerald-500/15 border border-emerald-400/35 text-[10px] font-black uppercase tracking-[0.16em] text-emerald-300">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Important Update for Your Inquiry · 3% Off</span>
              </div>

              <h2
                id="returning-inquiry-p2p-title"
                className="font-display font-black uppercase tracking-tight text-white text-xl sm:text-2xl leading-tight"
              >
                Use Our P2P Options Instead (3% Off)
              </h2>

              <p className="text-xs sm:text-sm text-[#CBD5E1] leading-relaxed">
                Welcome back{inquiry.customerName && inquiry.customerName !== "Valued Guest" ? `, ${inquiry.customerName}` : ""}! For your inquiry{" "}
                <strong className="text-white">{inquiry.itemTitle}</strong>{" "}
                <span className="font-mono text-[11px] text-sky-300">({inquiry.id})</span>, please complete your reservation using our instant <strong className="text-emerald-300">P2P options (Zelle or Cash App)</strong> below and enjoy <strong className="text-white">3% off automatically</strong>.
              </p>
            </div>

            {/* Amount Summary Strip */}
            <div className="rounded-2xl bg-[#07142E] border border-[#60A5FA]/30 px-4 py-3 flex items-center justify-between gap-3">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-300 block">
                  Your P2P Discounted Total (3% Off)
                </span>
                <span className="text-[11px] text-zinc-400">
                  Instant verification · No external checkout sign-up
                </span>
              </div>
              <div className="text-right shrink-0">
                {hasDiscountDiff && (
                  <span className="font-mono text-xs text-zinc-500 line-through block">
                    ${baseAmt.toFixed(2)}
                  </span>
                )}
                <span className="font-mono font-black text-xl text-emerald-400 tabular-nums">
                  ${discountedAmt.toFixed(2)} USD
                </span>
              </div>
            </div>

            {/* Verified P2P Credentials Boxes */}
            <div className="space-y-2.5">
              {/* Zelle Box */}
              <div className="p-3.5 rounded-2xl bg-[#061229] border border-purple-400/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-black uppercase tracking-wider text-purple-300">
                      Zelle (First Choice · 3% Off)
                    </span>
                  </div>
                  <p className="font-mono text-xs sm:text-sm font-black text-white truncate select-all mt-0.5">
                    {DEFAULT_ZELLE_EMAIL}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(DEFAULT_ZELLE_EMAIL, "zelle")}
                  className="px-3 py-1.5 rounded-xl bg-purple-500/20 hover:bg-purple-500/30 border border-purple-400/40 text-purple-200 text-[11px] font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer self-start sm:self-auto"
                >
                  {copiedKey === "zelle" ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-300" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Zelle</span>
                    </>
                  )}
                </button>
              </div>

              {/* Cash App Box */}
              <div className="p-3.5 rounded-2xl bg-[#061229] border border-emerald-400/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-black uppercase tracking-wider text-emerald-300">
                      Cash App (Instant P2P · 3% Off)
                    </span>
                  </div>
                  <p className="font-mono text-xs sm:text-sm font-black text-white truncate select-all mt-0.5">
                    {DEFAULT_CASHAPP_TAG}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(DEFAULT_CASHAPP_TAG, "cashapp")}
                  className="px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-[11px] font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer self-start sm:self-auto"
                >
                  {copiedKey === "cashapp" ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-300" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Cashtag</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Action CTAs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                disabled={switchingMethod !== null}
                onClick={() => void handleSelectP2P("zelle")}
                className="min-h-[48px] px-4 py-3 rounded-xl bg-gradient-to-r from-white via-[#E2E8F0] to-white hover:brightness-105 disabled:opacity-60 text-[#040B1A] font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer shadow-lg"
              >
                {switchingMethod === "zelle" ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <DollarSign className="w-4 h-4 text-[#003594] shrink-0" />
                )}
                <span>Pay via Zelle (${discountedAmt.toFixed(2)})</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
              </button>

              <button
                type="button"
                disabled={switchingMethod !== null}
                onClick={() => void handleSelectP2P("cashapp")}
                className="min-h-[48px] px-4 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-black font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer shadow-lg shadow-emerald-500/20"
              >
                {switchingMethod === "cashapp" ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Smartphone className="w-4 h-4 shrink-0" />
                )}
                <span>Pay via Cash App (${discountedAmt.toFixed(2)})</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 pt-1 text-[11px] text-zinc-400">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>3% Off applies automatically on P2P confirmation</span>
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
