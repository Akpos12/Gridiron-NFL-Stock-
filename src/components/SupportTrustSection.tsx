import React, { useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "../lib/utils";
import { CHARITY_ALLOCATION } from "./common/GridironBrandMark";
import type { LegalTabId } from "./LegalPoliciesModal";

interface FAQItem {
  q: string;
  a: string;
}

const SUPPORT_FAQS: FAQItem[] = [
  {
    q: "How does the $50 enquiry fee work?",
    a: "The $50 covers the enquiry only; ticket price is separate. When you submit a request using 'Submit a ticket enquiry – $50', our team places your chosen favorite player in our hospitality scheduling queue. Enquiries are subject to player availability, confirmed events, and authorized arrangements, and a direct message is sent to you as soon as an opportunity opens."
  },
  {
    q: "What is your refund and cancellation policy?",
    a: "If a meet-and-greet enquiry cannot be scheduled within 60 days of payment verification — or if an administrator declines your request — you may request a full refund to your original payment method. Please allow 5–7 business days for processing."
  },
  {
    q: "Are payments currently available?",
    a: "Card payments are available for the CeeDee Lamb Public Meet & Greet experience ($100 general or $350 signed jersey option). For other experiences, merchandise, and custom player enquiries, payments cannot be made right now due to a high volume of customers attempting to complete their purchases. Please try again later."
  },
  {
    q: "Does my ticket include a game?",
    a: "No, your ticket provides meet & greet admission only and does not include admission to an NFL game."
  }
];

interface SupportTrustSectionProps {
  onOpenCustomerCare: () => void;
  onOpenTrackInquiry: () => void;
  onOpenTicketCheck: () => void;
  onOpenLegalModal?: (tab: LegalTabId) => void;
  compact?: boolean;
}

export const SupportTrustSection: React.FC<SupportTrustSectionProps> = ({
  onOpenCustomerCare,
  onOpenTrackInquiry,
  onOpenTicketCheck,
  compact = false
}) => {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <div className={cn("space-y-8", compact ? "" : "max-w-[1140px] mx-auto px-6 py-12 md:py-20")}>
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-2 border-b border-white/[0.08]">
        <div className="space-y-2">
          <p className="text-[13px] font-medium text-[#93C5FD]">
            Customer support &amp; frequently asked questions
          </p>
          <h2
            className="text-[26px] sm:text-[32px] font-semibold tracking-tight text-white leading-[1.2]"
            style={{ textWrap: "balance" }}
          >
            Support &amp; FAQ
          </h2>
        </div>
        <p className="text-[15px] leading-[1.6] font-normal text-[#94A3B8] max-w-[48ch]">
          Contact our concierge desk, track an existing enquiry, retrieve verified passes, or review common questions below.
        </p>
      </div>

      <div className="rounded-[14px] bg-[#080F22] border border-white/[0.1] p-6 sm:p-8 shadow-[0_12px_32px_-12px_rgba(3,7,18,0.65)] space-y-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Contact Details & Support Actions */}
          <div className="lg:col-span-5 space-y-6">
            <div className="space-y-4">
              <h3 className="text-[20px] font-semibold text-white">
                Direct concierge &amp; billing
              </h3>

              <div className="space-y-3 text-[15px] leading-[1.6] font-normal text-[#94A3B8]">
                <p>
                  Concierge:{" "}
                  <a
                    href={`mailto:${CHARITY_ALLOCATION.supportEmail}`}
                    className="text-white hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded"
                  >
                    {CHARITY_ALLOCATION.supportEmail}
                  </a>
                </p>
                <p>
                  Billing desk:{" "}
                  <a
                    href="mailto:billing@nflgridiron.company"
                    className="text-white hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded"
                  >
                    billing@nflgridiron.company
                  </a>
                </p>
                <p>
                  701 Fifth Avenue, Suite 4200, Seattle, WA 98104 · Daily 9 AM – 8 PM PT
                </p>
                {/* TODO: Add verified support phone number here once active */}
              </div>
            </div>

            <div className="flex flex-col gap-3">
              <button
                type="button"
                onClick={onOpenCustomerCare}
                className="w-full min-h-[48px] px-5 py-3 rounded-[12px] bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-[15px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 focus-visible:ring-offset-[#080F22] cursor-pointer"
              >
                Contact customer care
              </button>
              <button
                type="button"
                onClick={onOpenTrackInquiry}
                className="w-full min-h-[48px] px-5 py-3 rounded-[12px] bg-[#040711] hover:bg-[#0D1633] border border-white/[0.08] text-white font-semibold text-[15px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] cursor-pointer"
              >
                Track order or inquiry
              </button>
              <button
                type="button"
                onClick={onOpenTicketCheck}
                className="w-full min-h-[48px] px-5 py-3 rounded-[12px] bg-[#040711] hover:bg-[#0D1633] border border-white/[0.08] text-[#94A3B8] hover:text-white font-semibold text-[15px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] cursor-pointer"
              >
                Verify or download pass
              </button>
            </div>
          </div>

          {/* 4 Merged FAQ Items */}
          <div className="lg:col-span-7 space-y-4">
            <h3 className="text-[20px] font-semibold text-white">
              Frequently asked questions
            </h3>

            <div className="divide-y divide-white/[0.08] border border-white/[0.08] rounded-[12px] bg-[#040711]">
              {SUPPORT_FAQS.map((faq, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={faq.q}>
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="w-full px-5 py-4 min-h-[48px] text-left flex items-center justify-between gap-4 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-inset"
                    >
                      <span className="text-[16px] font-semibold text-white leading-snug">
                        {faq.q}
                      </span>
                      <ChevronDown
                        className={cn(
                          "w-4 h-4 text-[#94A3B8] shrink-0 transition-transform duration-150",
                          isOpen && "rotate-180"
                        )}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-5 pb-5 text-[15px] leading-[1.6] font-normal text-[#94A3B8] max-w-[65ch]">
                        {faq.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
