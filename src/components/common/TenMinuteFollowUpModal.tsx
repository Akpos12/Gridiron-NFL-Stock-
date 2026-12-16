import React from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Mail,
  ShieldCheck,
  Clock,
  X,
  CheckCircle2,
} from "lucide-react";

interface TenMinuteFollowUpModalProps {
  isOpen: boolean;
  onClose: () => void;
  sessionId: string;
  customerName?: string;
  customerEmail?: string;
  itemTitle?: string;
  amount: number;
  currentMethod: string;
  elapsedMinutes?: number;
  isSwitching?: boolean;
  onSwitchToP2P?: (method: "zelle" | "cashapp") => void;
  onSwitchToBitcoin?: () => void;
  onSwitchToOnramp?: () => void;
}

export const TenMinuteFollowUpModal: React.FC<TenMinuteFollowUpModalProps> = ({
  isOpen,
  onClose,
  sessionId,
  customerName,
  customerEmail,
  itemTitle,
  amount,
  elapsedMinutes = 3,
  isSwitching = false,
  onSwitchToP2P,
}) => {
  const displayName =
    customerName && !["customer", "vip guest", "ticket guest", "guest"].includes(customerName.trim().toLowerCase())
      ? customerName.trim()
      : "there";
  const displayEmail = customerEmail?.trim() || "Verified Guest Session";
  const formattedAmount = `$${Number(amount || 100).toLocaleString()}`;

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[1300] flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md overflow-y-auto">
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            className="relative w-full max-w-lg bg-[#080d22] border border-sky-400/35 rounded-3xl shadow-2xl shadow-sky-950/60 overflow-hidden my-auto"
          >
            {/* Top accent bar */}
            <div className="h-1.5 w-full bg-gradient-to-r from-emerald-400 via-sky-400 to-blue-600" />

            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-white/10 bg-[#050816] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-sky-500/15 border border-sky-400/35 text-sky-300 flex items-center justify-center shrink-0">
                  <Mail className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] font-black uppercase tracking-wider text-emerald-300">
                      Cash App Vendor Active ($janvel123)
                    </span>
                    <span className="text-[10px] font-mono text-zinc-400">
                      · {Math.max(3, elapsedMinutes)}m elapsed
                    </span>
                  </div>
                  <h3 className="text-sm font-black uppercase text-white tracking-wide truncate">
                    Official Reservation Status Update
                  </h3>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close reservation status update"
                className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Email-style Envelope Metadata */}
            <div className="px-5 py-3 bg-zinc-950/80 border-b border-white/10 space-y-1.5 text-xs">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500 w-14 shrink-0">
                  To:
                </span>
                <span className="font-mono text-zinc-200 truncate">{displayEmail}</span>
              </div>
              <div className="flex items-start gap-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500 w-14 shrink-0 pt-0.5">
                  Subject:
                </span>
                <span className="font-bold text-white">
                  Complete via Cash App ($janvel123) · {itemTitle || "NFL experience booking"} ({sessionId})
                </span>
              </div>
            </div>

            {/* Reconstructed Calm, Transparent Body */}
            <div className="p-5 sm:p-6 space-y-4">
              <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 flex items-center gap-2.5 text-[11px] text-emerald-200">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>
                  <strong className="text-white">$0.00 charged</strong> — Card payments are temporarily unavailable due to an unusually high volume of people trying to make payments at the moment. In the meantime, we recommend using the P2P payment option (<strong className="text-white">$janvel123 · Janelle Velenchenko</strong>) to complete your purchase. We apologize for the inconvenience and appreciate your patience and understanding.
                </span>
              </div>

              <div className="space-y-3 text-xs sm:text-[13px] text-zinc-200 leading-relaxed">
                <p className="font-bold text-white">Hi {displayName},</p>
                <p>
                  Complete your <strong className="text-white">{formattedAmount}</strong> payment directly via Cash App to <strong className="text-emerald-300">$janvel123 (Janelle Velenchenko)</strong> and drop a screenshot of your receipt on the payment screen right after paying.
                </p>
              </div>

              {onSwitchToP2P && (
                <button
                  type="button"
                  disabled={isSwitching}
                  onClick={() => onSwitchToP2P("cashapp")}
                  className="w-full min-h-[46px] px-4 py-2.5 rounded-2xl bg-emerald-500/25 hover:bg-emerald-500/35 border border-emerald-400/40 text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>Complete via Cash App ($janvel123)</span>
                </button>
              )}

              <button
                type="button"
                disabled={isSwitching}
                onClick={onClose}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-zinc-900 hover:bg-zinc-800 border border-white/10 text-zinc-200 hover:text-white font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Clock className="w-3.5 h-3.5 text-emerald-400" />
                <span>Return to Cash App Payment Screen</span>
              </button>

              <div className="flex items-center justify-center gap-2 text-[10px] text-zinc-400 pt-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Verified Vendor Cash App · Upload Receipt After Payment</span>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
