import React, { useEffect, useState } from "react";
import { Calendar, MapPin, MessageCircle, X } from "lucide-react";
import { WhatsAppTicketRedirectBox } from "./CeeDeeCardPaymentBox";

export interface WhatsAppTicketOption {
  id: string;
  label: string;
  unitPrice: number;
  includeJersey?: boolean;
  subtitle?: string;
}

interface WhatsAppTicketOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialOption?: WhatsAppTicketOption;
  options?: WhatsAppTicketOption[];
  initialGmail?: string;
  initialQuantity?: number;
  eventHeadline?: string;
  venueLine?: string;
}

const DEFAULT_CEEDEE_OPTIONS: WhatsAppTicketOption[] = [
  {
    id: "ceedee-standard",
    label: "Public Meet & Greet",
    unitPrice: 100,
    includeJersey: false,
    subtitle: "Dec 26 · AT&T Stadium · Entry, photo & signed 8x10",
  },
  {
    id: "ceedee-jersey",
    label: "Signed #88 Jersey Option",
    unitPrice: 350,
    includeJersey: true,
    subtitle: "Dec 26 · AT&T Stadium · Entry + signed #88 jersey",
  },
];

export const WhatsAppTicketOrderModal: React.FC<WhatsAppTicketOrderModalProps> = ({
  isOpen,
  onClose,
  initialOption,
  options,
  initialGmail,
  initialQuantity = 1,
  eventHeadline = "CeeDee Lamb Public Meet & Greet",
  venueLine = "Saturday, December 26, 2026 · AT&T Stadium, Arlington, TX",
}) => {
  const availableOptions = options && options.length > 0 ? options : DEFAULT_CEEDEE_OPTIONS;
  const [selectedId, setSelectedId] = useState<string>(
    initialOption?.id || availableOptions[0].id
  );

  useEffect(() => {
    if (isOpen) {
      setSelectedId(initialOption?.id || availableOptions[0].id);
    }
  }, [isOpen, initialOption?.id]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const activeOption =
    availableOptions.find((o) => o.id === selectedId) ||
    initialOption ||
    availableOptions[0];

  return (
    <div
      className="fixed inset-0 z-[1200] flex items-center justify-center p-3 sm:p-5 bg-[#020612]/88 backdrop-blur-md overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wa-ticket-order-heading"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-xl my-auto rounded-2xl border border-white/[0.14] bg-[#040711] text-white shadow-2xl overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-white/[0.08] flex items-start justify-between gap-4">
          <div className="space-y-1.5 pr-4">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
              <MessageCircle className="w-3.5 h-3.5 shrink-0" />
              <span>WhatsApp Ticket Concierge</span>
            </p>
            <h2
              id="wa-ticket-order-heading"
              className="text-xl sm:text-2xl font-bold text-white leading-tight"
            >
              {eventHeadline}
            </h2>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#94A3B8]">
              <span className="inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-[#60A5FA]" />
                {venueLine}
              </span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[#60A5FA]" />
                Club Level
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close ticket request form"
            className="w-10 h-10 rounded-full bg-[#080F22] hover:bg-[#0D1633] border border-white/[0.12] flex items-center justify-center text-[#CBD5E1] hover:text-white transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          {availableOptions.length > 1 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#94A3B8]">Select Ticket Option</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {availableOptions.map((opt) => {
                  const isActive = opt.id === activeOption.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSelectedId(opt.id)}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        isActive
                          ? "bg-[#0D1633] border-[#2563EB] text-white"
                          : "bg-[#080F22] border-white/[0.08] text-[#94A3B8] hover:text-white hover:border-white/20"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-white">{opt.label}</span>
                        <span className="font-mono text-sm font-bold text-emerald-300 tabular-nums">
                          ${opt.unitPrice}
                        </span>
                      </div>
                      {opt.subtitle && (
                        <p className="text-[11px] text-[#94A3B8] mt-1 leading-snug">
                          {opt.subtitle}
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <WhatsAppTicketRedirectBox
            amountUsd={activeOption.unitPrice}
            includeJersey={activeOption.includeJersey}
            ticketTitle={activeOption.label}
            subtitle={activeOption.subtitle}
            initialGmail={initialGmail}
            initialQuantity={initialQuantity}
            label="Continue to WhatsApp"
          />
        </div>
      </div>
    </div>
  );
};
