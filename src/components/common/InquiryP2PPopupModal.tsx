import React from "react";
import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import { VisitorInquiryNoticeRecord } from "../../services/paymentControlService";
import { PaymentsUnavailableNotice } from "./PaymentsUnavailableNotice";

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
}) => {
  if (!isOpen || !inquiry) return null;

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-[195] flex items-center justify-center p-3 sm:p-5 bg-[#02050D]/88 backdrop-blur-md overflow-y-auto"
        role="dialog"
        aria-modal="true"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 10 }}
          className="relative w-full max-w-xl my-auto rounded-[1.75rem] border border-amber-400/35 bg-[#040B1A] text-white shadow-2xl overflow-hidden p-5 sm:p-7 space-y-4"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display font-black uppercase tracking-tight text-white text-lg sm:text-xl">
              Payment Status Update
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close payment notice"
              className="w-9 h-9 rounded-full bg-[#09152E] hover:bg-[#13244A] border border-white/15 flex items-center justify-center text-zinc-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <PaymentsUnavailableNotice referenceId={inquiry.id} />
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
