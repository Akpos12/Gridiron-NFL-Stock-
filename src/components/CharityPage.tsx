import React, { useEffect, useState } from "react";
import { motion } from "motion/react";
import { ArrowLeft, FileText, HeartHandshake } from "lucide-react";
import { collection, onSnapshot, orderBy, query } from "firebase/firestore";
import { db } from "../lib/firebase";
import charityYouthImg from "../assets/images/charity_youth_mentorship_1794821885584.jpg";
import { CHARITY_ALLOCATION } from "./common/GridironBrandMark";
import { ConvergeItem, EDITORIAL_EASE } from "./common/KineticMotion";

export interface CharityRecordEntry {
  id: string;
  beneficiary: string;
  periodLabel: string;
  allocatedAmount: number;
  disbursedAmount?: number;
  status: "earmarked" | "scheduled" | "transferred" | "verified";
  transferMethod?: string;
  transferReference?: string;
  notes?: string;
  createdAt?: number;
  transferredAt?: number;
}

interface CharityPageProps {
  onNavigateHome: () => void;
  onOpenInquiry?: () => void;
}

export const CharityPage: React.FC<CharityPageProps> = ({
  onNavigateHome,
  onOpenInquiry,
}) => {
  const [charityRecords, setCharityRecords] = useState<CharityRecordEntry[]>([]);

  useEffect(() => {
    const q = query(collection(db, "charity_records"), orderBy("createdAt", "desc"));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const items: CharityRecordEntry[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data() as Omit<CharityRecordEntry, "id">;
          items.push({ id: docSnap.id, ...d });
        });
        setCharityRecords(items);
      },
      () => {
        // silent fallback if offline
      }
    );
    return () => unsub();
  }, []);

  return (
    <div className="flex-1 bg-[#040711] text-white">
      <main className="max-w-[1120px] mx-auto px-6 py-14 md:py-24 space-y-14 md:space-y-24">
        {/* Intro & Mission */}
        <section className="space-y-8">
          <div className="space-y-4">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onNavigateHome();
              }}
              className="inline-flex items-center gap-2 min-h-[44px] text-[15px] font-normal text-[#94A3B8] hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-[12px]"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to homepage</span>
            </a>

            <p className="text-[14px] font-normal text-[#94A3B8]">
              Community &amp; youth development initiative
            </p>
            <motion.h1
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, ease: EDITORIAL_EASE }}
              className="font-semibold tracking-tight text-white leading-[1.15]"
              style={{ fontSize: "clamp(1.75rem, 3vw, 2.25rem)", textWrap: "balance" }}
            >
              Charitable initiative &amp; fee policy
            </motion.h1>
            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.1, ease: EDITORIAL_EASE }}
              className="text-[17px] leading-[1.6] font-normal text-[#94A3B8] max-w-[65ch]"
            >
              $25 of every $50 enquiry goes to {CHARITY_ALLOCATION.beneficiary}. Contributions are pooled and transferred monthly through consolidated organizational disbursements supporting education, mentorship, and community programs.
            </motion.p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <ConvergeItem index={0} columns={2} immediate className="lg:col-span-5 space-y-4">
              <div className="group aspect-video w-full overflow-hidden rounded-[12px] border border-white/[0.08] bg-[#080F22]">
                <img
                  src={charityYouthImg}
                  alt="Youth mentorship and community education workshop"
                  className="w-full h-full object-cover saturate-[0.92] transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                />
              </div>
              <div className="space-y-1">
                <p className="text-[14px] font-semibold text-white">
                  {CHARITY_ALLOCATION.beneficiary}
                </p>
                <p className="text-[15px] leading-[1.6] font-normal text-[#94A3B8] max-w-[65ch]">
                  Supports young people nationwide through education, mentorship, leadership development, and safe community programs.
                </p>
              </div>
            </ConvergeItem>

            <ConvergeItem index={1} columns={2} immediate className="lg:col-span-7 space-y-8">
              {/* Fee Breakdown Table */}
              <div className="rounded-[12px] bg-[#080F22] border border-white/[0.08] overflow-hidden">
                <div className="px-6 py-4 border-b border-white/[0.08]">
                  <h2 className="text-lg font-semibold text-white">
                    $50 enquiry allocation breakdown
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[15px] tabular-nums">
                    <thead className="border-b border-white/[0.08] text-[#94A3B8]">
                      <tr>
                        <th className="px-6 py-3 font-semibold">Component</th>
                        <th className="px-6 py-3 font-semibold">Amount</th>
                        <th className="px-6 py-3 font-semibold">Purpose</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.08]">
                      <tr>
                        <td className="px-6 py-4 font-semibold text-white">Total enquiry fee</td>
                        <td className="px-6 py-4 font-mono text-white">
                          ${CHARITY_ALLOCATION.invitationTotalUsd}.00
                        </td>
                        <td className="px-6 py-4 text-[#94A3B8]">
                          Paid per concierge enquiry
                        </td>
                      </tr>
                      <tr>
                        <td className="px-6 py-4 font-semibold text-white">Platform coordination fee</td>
                        <td className="px-6 py-4 font-mono text-white">
                          ${CHARITY_ALLOCATION.coordinationFeeUsd}.00
                        </td>
                        <td className="px-6 py-4 text-[#94A3B8]">
                          Coordination, research, and verification operations
                        </td>
                      </tr>
                      <tr>
                        <td className="px-6 py-4 font-semibold text-white">Allocated to charity</td>
                        <td className="px-6 py-4 font-mono text-white">
                          ${CHARITY_ALLOCATION.charitableContributionUsd}.00
                        </td>
                        <td className="px-6 py-4 text-[#94A3B8]">
                          {CHARITY_ALLOCATION.charitablePercent}% earmarked for {CHARITY_ALLOCATION.beneficiary}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Transfer Process & Disclosure */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-8">
                <div className="p-6 rounded-[12px] bg-[#080F22] border border-white/[0.08] space-y-2">
                  <p className="font-semibold text-white flex items-center gap-2 text-[17px]">
                    <HeartHandshake className="w-4 h-4 text-[#94A3B8]" />
                    <span>How Contributions Are Transferred</span>
                  </p>
                  <p className="text-[15px] leading-[1.6] font-normal text-[#94A3B8]">
                    Each verified paid enquiry automatically records a ${CHARITY_ALLOCATION.charitableContributionUsd}.00 allocation in our ledger. Contributions are pooled and transferred monthly via consolidated organizational disbursement to {CHARITY_ALLOCATION.beneficiary}.
                  </p>
                </div>

                <div className="p-6 rounded-[12px] bg-[#080F22] border border-white/[0.08] space-y-2">
                  <p className="font-semibold text-white flex items-center gap-2 text-[17px]">
                    <FileText className="w-4 h-4 text-[#94A3B8]" />
                    <span>Independence &amp; Disclosure</span>
                  </p>
                  <p className="text-[15px] leading-[1.6] font-normal text-[#94A3B8]">
                    {CHARITY_ALLOCATION.operatorLegalName} operates this initiative independently and does not claim an official partnership or endorsement agreement with {CHARITY_ALLOCATION.beneficiary}. Because $25 covers concierge event fees, the full $50 is not represented as a 100% pass-through donation.
                  </p>
                </div>
              </div>
            </ConvergeItem>
          </div>
        </section>

        {/* Disbursement Ledger */}
        <section className="space-y-8">
          <div className="rounded-[12px] bg-[#080F22] border border-white/[0.08] overflow-hidden">
            <div className="px-6 py-5 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <h2 className="text-lg font-semibold text-white">
                  Charitable donation &amp; disbursement ledger
                </h2>
                <p className="text-[15px] leading-[1.6] font-normal text-[#94A3B8]">
                  Verified monthly allocations and consolidated organizational transfers to {CHARITY_ALLOCATION.beneficiary}.
                </p>
              </div>
              <span className="text-[14px] font-mono font-normal text-[#94A3B8]">
                {charityRecords.length === 0
                  ? "First monthly transfer in progress"
                  : `${charityRecords.length} recorded batch${charityRecords.length === 1 ? "" : "es"}`}
              </span>
            </div>

            {charityRecords.length === 0 ? (
              <div className="p-6 text-[15px] leading-[1.6] text-[#94A3B8]">
                Disbursement batches appear here automatically as administrators reconcile verified monthly transfers to {CHARITY_ALLOCATION.beneficiary}.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[15px] tabular-nums">
                  <thead className="border-b border-white/[0.08] text-[#94A3B8]">
                    <tr>
                      <th className="px-6 py-3 font-semibold">Period / Batch</th>
                      <th className="px-6 py-3 font-semibold">Beneficiary</th>
                      <th className="px-6 py-3 font-semibold">Allocated</th>
                      <th className="px-6 py-3 font-semibold">Disbursed</th>
                      <th className="px-6 py-3 font-semibold">Transfer Method / Ref</th>
                      <th className="px-6 py-3 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.08] text-white">
                    {charityRecords.map((rec) => (
                      <tr key={rec.id}>
                        <td className="px-6 py-4 font-semibold text-white">{rec.periodLabel}</td>
                        <td className="px-6 py-4 text-[#94A3B8]">{rec.beneficiary}</td>
                        <td className="px-6 py-4 font-mono text-[#94A3B8]">
                          ${Number(rec.allocatedAmount || 0).toFixed(2)}
                        </td>
                        <td className="px-6 py-4 font-mono font-semibold text-white">
                          ${Number(rec.disbursedAmount ?? rec.allocatedAmount ?? 0).toFixed(2)}
                        </td>
                        <td className="px-6 py-4 text-[#94A3B8]">
                          {rec.transferMethod || "ACH / Direct"}
                          {rec.transferReference ? ` · ${rec.transferReference}` : ""}
                        </td>
                        <td className="px-6 py-4 text-[#94A3B8]">{rec.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
            {onOpenInquiry && (
              <button
                type="button"
                onClick={onOpenInquiry}
                className="min-h-[48px] px-6 py-3 rounded-[12px] bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-[15px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 focus-visible:ring-offset-[#040711] cursor-pointer w-full sm:w-auto"
              >
                Submit a ticket enquiry — $50
              </button>
            )}
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onNavigateHome();
              }}
              className="min-h-[48px] px-6 py-3 rounded-[12px] border border-white/[0.08] bg-[#080F22] hover:bg-[#0E1833] text-white font-semibold text-[15px] inline-flex items-center justify-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] w-full sm:w-auto"
            >
              Return to homepage
            </a>
          </div>
        </section>
      </main>
    </div>
  );
};
