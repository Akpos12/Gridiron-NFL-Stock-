import React from "react";
import { motion, AnimatePresence } from "motion/react";
import { X } from "lucide-react";
import { CHECKOUT_PAUSED, isCeeDeePublicMeetGreetItem } from "../../services/paymentControlService";
import { PaymentsUnavailableNotice } from "./PaymentsUnavailableNotice";
import { CeeDeeCardPaymentBox } from "./CeeDeeCardPaymentBox";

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
  itemTitle,
  amount,
}) => {
  const isCeeDee = isCeeDeePublicMeetGreetItem(itemTitle, sessionId);

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[1300] flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md overflow-y-auto">
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            className="relative w-full max-w-lg bg-[#080d22] border border-sky-400/35 rounded-3xl shadow-2xl overflow-hidden my-auto p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-black uppercase text-white tracking-wide">
                {CHECKOUT_PAUSED
                  ? isCeeDee
                    ? "No Tickets Available Currently"
                    : "All Payments Paused"
                  : isCeeDee
                    ? "Complete Card Payment"
                    : "Payment Status Notice"}
              </h3>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close notice"
                className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {isCeeDee ? (
              <CeeDeeCardPaymentBox
                amountUsd={amount}
                includeJersey={String(itemTitle || "").toLowerCase().includes("jersey")}
                referenceId={sessionId}
              />
            ) : (
              <PaymentsUnavailableNotice referenceId={sessionId} />
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
