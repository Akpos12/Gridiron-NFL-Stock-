import React, { useState, useEffect } from "react";
import {
  X,
  CheckCircle2,
  Download,
  Printer,
  ShieldCheck,
  Ticket,
  Copy,
  Check,
  ExternalLink,
  Sparkles,
  ArrowRight,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { CeeDeeVipTicketCard } from "./AlbertoBenavidezVipTicketModal";
import {
  buildCeeDeeVipConfigAndPassesFromOrder,
  buildCeeDeeVipInstructions,
  renderCeeDeeVipTicketPng,
} from "../utils/ceedeeVipTicketExport";
import { generateTicketPDF } from "../utils/ticketPdfGenerator";
import { isCeeDeeMeetGreetRecord } from "../utils/ceedeeOrderInvalidation";
import { cn } from "../lib/utils";
import { CeeDeeCardPaymentBox } from "./common/CeeDeeCardPaymentBox";
import {
  CHECKOUT_PAUSED,
  CEEDEE_CARD_CHECKOUT_URL,
  CEEDEE_JERSEY_CHECKOUT_URL,
} from "../services/paymentControlService";
import ceedeeSignedJerseyImg from "../assets/images/ceedee_lamb_signed_jersey_1795712835942.jpg";

interface ApprovedPassWelcomeModalProps {
  isOpen: boolean;
  orders: Record<string, any>[];
  onClose: () => void;
  onOpenTicketPortal?: (query: string) => void;
  onRequestSignedJerseyP2P?: (order: Record<string, any>) => void;
}

export const ApprovedPassWelcomeModal: React.FC<ApprovedPassWelcomeModalProps> = ({
  isOpen,
  orders,
  onClose,
  onOpenTicketPortal,
  onRequestSignedJerseyP2P,
}) => {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [isExportingPng, setIsExportingPng] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [jerseyPromptDismissed, setJerseyPromptDismissed] = useState(false);
  const [jerseyYesSelected, setJerseyYesSelected] = useState(false);

  useEffect(() => {
    setSelectedIndex(0);
    setJerseyPromptDismissed(false);
    setJerseyYesSelected(false);
  }, [orders.length, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!isOpen || !orders || orders.length === 0) return null;

  const activeOrder = orders[Math.min(selectedIndex, orders.length - 1)];
  const origin =
    typeof window !== "undefined" && window.location.origin
      ? window.location.origin
      : "https://www.nflgridiron.company";

  const isCeeDeeTicket = isCeeDeeMeetGreetRecord(activeOrder);
  const ceeDeeBundle = isCeeDeeTicket
    ? buildCeeDeeVipConfigAndPassesFromOrder(activeOrder, origin)
    : null;
  const ceeDeeInstructions =
    ceeDeeBundle
      ? buildCeeDeeVipInstructions(ceeDeeBundle.config, ceeDeeBundle.passes)
      : [];

  const passCode = String(
    activeOrder.ticketCode ||
      activeOrder.qrCode ||
      activeOrder.passCode ||
      activeOrder.orderId ||
      activeOrder.id ||
      ""
  ).trim();
  const holderName = String(
    activeOrder.buyerName ||
      activeOrder.passholderName ||
      activeOrder.senderName ||
      activeOrder.customerName ||
      "Valued Guest"
  ).trim();

  const handleCopyCode = async () => {
    if (!passCode) return;
    try {
      await navigator.clipboard.writeText(passCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2400);
    } catch {
      // ignore clipboard restriction
    }
  };

  const handleDownloadPng = async () => {
    if (!ceeDeeBundle) return;
    try {
      setIsExportingPng(true);
      await renderCeeDeeVipTicketPng("both", ceeDeeBundle.config, ceeDeeBundle.passes);
    } catch (err) {
      console.error("Failed to download PNG ticket:", err);
    } finally {
      setIsExportingPng(false);
    }
  };

  const handleDownloadPdf = async () => {
    try {
      setIsExportingPdf(true);
      await generateTicketPDF({
        ...activeOrder,
        id: activeOrder.id || activeOrder.orderId || passCode,
        orderId: activeOrder.orderId || activeOrder.id,
        ticketCode: passCode,
        qrCode: passCode,
        buyerName: holderName,
        status: "approved",
        isApproved: true,
        ...(ceeDeeBundle ? { customEventConfig: ceeDeeBundle.config } : {}),
      });
    } catch (err) {
      console.error("Failed to download PDF pass:", err);
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center p-2 sm:p-5 bg-[#02050E]/92 backdrop-blur-lg overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="approved-pass-welcome-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-5xl my-auto rounded-3xl border border-emerald-400/40 bg-[#030712] text-white shadow-[0_32px_100px_rgba(4,30,66,0.9)] overflow-hidden">
        {/* Metallic Silver & Emerald Approval Ribbon */}
        <div className="h-1.5 w-full bg-gradient-to-r from-emerald-400 via-[#E2E8F0] to-[#041E42]" />

        {/* Header Banner */}
        <div className="no-print px-5 sm:px-7 py-4 sm:py-5 bg-gradient-to-r from-emerald-950/75 via-[#041E42]/90 to-[#020B1A] border-b border-white/10 flex items-start sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-emerald-500/20 border border-emerald-400/50 flex items-center justify-center shrink-0 text-emerald-300 shadow-lg">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-[0.2em] text-emerald-300">
                  Pass Approved &amp; Issued
                </span>
                <span className="text-[10px] font-mono text-[#C4CED4]">
                  · Ref: {activeOrder.orderId || activeOrder.id}
                </span>
              </div>
              <h2
                id="approved-pass-welcome-title"
                className="font-display text-xl sm:text-2xl font-extrabold uppercase tracking-tight text-white mt-0.5"
              >
                Welcome Back, {holderName} — Your Pass Is Approved!
              </h2>
              <p className="text-xs text-[#CBD5E1] mt-0.5">
                Your payment has been verified and approved by the Box Office. Your official digital ticket is ready below.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close approved pass dialog"
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-zinc-200 hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Multi-Order Tabs (if visitor has >1 approved order) */}
        {orders.length > 1 && (
          <div className="no-print px-5 sm:px-7 pt-3 pb-1 bg-[#020816] border-b border-white/10 flex flex-wrap items-center gap-2">
            {orders.map((ord, idx) => {
              const code = ord.ticketCode || ord.qrCode || ord.orderId || ord.id;
              return (
                <button
                  key={`${code}-${idx}`}
                  type="button"
                  onClick={() => setSelectedIndex(idx)}
                  className={cn(
                    "px-3.5 py-1.5 rounded-xl text-xs font-bold uppercase tracking-wider border transition-all cursor-pointer",
                    idx === selectedIndex
                      ? "bg-emerald-500 text-black border-emerald-400"
                      : "bg-white/5 text-zinc-300 border-white/10 hover:bg-white/10"
                  )}
                >
                  Pass #{idx + 1} · {code}
                </button>
              );
            })}
          </div>
        )}

        {/* Body */}
        <div className="p-4 sm:p-7 max-h-[82vh] overflow-y-auto space-y-5">
          {/* Quick Passcode Confirmation Bar */}
          <div className="no-print rounded-2xl bg-emerald-500/10 border border-emerald-400/35 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
              <div className="text-xs">
                <span className="font-bold text-emerald-300 uppercase tracking-wider block sm:inline">
                  Status: APPROVED · PASS ISSUED
                </span>
                <span className="hidden sm:inline text-zinc-500 mx-2">|</span>
                <span className="text-zinc-200 font-mono">
                  Passcode: <strong className="text-white select-all">{passCode}</strong>
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleCopyCode}
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copiedCode ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[#C4CED4]" />
                  <span>Copy Ticket ID</span>
                </>
              )}
            </button>
          </div>

          {ceeDeeBundle ? (
            <>
              {/* Exact Liliana Reyna Dallas Cowboys Navy & Metallic Silver Horizontal Ticket */}
              <div className="space-y-5">
                {ceeDeeBundle.passes.map((singlePass) => (
                  <CeeDeeVipTicketCard
                    key={singlePass.ticketId}
                    pass={singlePass}
                    config={ceeDeeBundle.config}
                    origin={origin}
                  />
                ))}
              </div>
            </>
          ) : (
            /* Fallback Verified Digital Pass Card for non-CeeDee Orders */
            <div className="rounded-2xl bg-gradient-to-br from-[#041E42] via-[#071936] to-[#020B1A] border border-[#C4CED4]/45 p-5 sm:p-6 flex flex-col sm:flex-row items-center justify-between gap-6">
              <div className="space-y-2 text-center sm:text-left">
                <span className="text-[10px] font-black uppercase tracking-[0.2em] text-emerald-300">
                  Official Verified Digital Pass
                </span>
                <h3 className="font-display text-2xl font-extrabold uppercase text-white">
                  {activeOrder.experienceTitle || activeOrder.itemName || activeOrder.gameName || "NFL Gridiron Pass"}
                </h3>
                <p className="text-sm text-[#E2E8F0]">
                  Passholder: <strong className="text-white">{holderName}</strong>
                </p>
                <p className="text-xs font-mono text-[#C4CED4]">
                  Ticket ID: <strong className="text-white select-all">{passCode}</strong>
                </p>
                {activeOrder.venue && (
                  <p className="text-xs text-[#CBD5E1]">Venue: {activeOrder.venue}</p>
                )}
              </div>

              <div className="p-3 rounded-2xl bg-white border-2 border-[#C4CED4] shrink-0">
                <QRCodeSVG
                  value={`${origin}/?verifyTicket=${encodeURIComponent(passCode)}`}
                  size={128}
                  level="H"
                  fgColor="#041E42"
                  bgColor="#FFFFFF"
                />
              </div>
            </div>
          )}

          {/* Clear Pickup Instructions */}
          <div className="no-print rounded-2xl bg-[#041E42]/65 border border-[#C4CED4]/35 px-4 py-3 text-xs text-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span>
              <strong className="text-emerald-300 uppercase tracking-wider">Payment Received:</strong>{" "}
              Click <strong className="text-white">Download Ticket (PNG)</strong> (best for your phone photos) or{" "}
              <strong className="text-white">Download Official Pass (PDF)</strong> below to save your ticket. You can return anytime and click <strong className="text-emerald-300">Download Pass</strong> at the top of the site.
            </span>
          </div>

          {/* Action Toolbar */}
          <div className="no-print flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2.5">
              {ceeDeeBundle && (
                <button
                  type="button"
                  onClick={handleDownloadPng}
                  disabled={isExportingPng}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white hover:bg-[#E2E8F0] text-[#041E42] font-extrabold uppercase text-xs tracking-wider inline-flex items-center gap-2 transition-all shadow-lg cursor-pointer disabled:opacity-60"
                >
                  <Download className="w-4 h-4" />
                  <span>{isExportingPng ? "Rendering PNG..." : "Download Ticket (PNG)"}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={isExportingPdf}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold uppercase text-xs tracking-wider inline-flex items-center gap-2 transition-all shadow-lg cursor-pointer disabled:opacity-60"
              >
                <Download className="w-4 h-4" />
                <span>{isExportingPdf ? "Building PDF..." : "Download Official Pass (PDF)"}</span>
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#041E42] hover:bg-[#072A5E] border border-[#C4CED4]/45 text-white font-bold uppercase text-xs tracking-wider inline-flex items-center gap-2 transition-all cursor-pointer"
              >
                <Printer className="w-4 h-4 text-[#C4CED4]" />
                <span>Print Ticket</span>
              </button>
            </div>

            {onOpenTicketPortal && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenTicketPortal(passCode || activeOrder.orderId || activeOrder.id);
                }}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-zinc-200 hover:text-white font-bold uppercase text-xs tracking-wider inline-flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open Check Ticket Portal</span>
              </button>
            )}
          </div>

          {/* Signed Jersey Follow-Up Prompt (Right after ticket & download controls) */}
          {isCeeDeeTicket &&
            !/signed jersey/i.test(
              `${activeOrder.itemName || ""} ${activeOrder.experienceTitle || ""} ${activeOrder.tier || ""}`
            ) && (
              <div className="no-print rounded-2xl bg-gradient-to-br from-[#06183A] via-[#041E42] to-[#08152E] border border-sky-400/45 p-4 sm:p-5 shadow-2xl">
                {jerseyPromptDismissed ? (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs text-[#CBD5E1]">
                      No problem — your approved CeeDee Lamb Meet &amp; Greet ticket is saved and ready above.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setJerseyPromptDismissed(false);
                        setJerseyYesSelected(false);
                      }}
                      className="text-xs font-bold text-sky-300 hover:text-white underline cursor-pointer"
                    >
                      Re-open Signed Jersey Offer ($350)
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-5">
                    <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-2xl overflow-hidden border-2 border-[#C4CED4]/55 shrink-0 bg-[#020B1A] shadow-xl">
                      <img
                        src={ceedeeSignedJerseyImg}
                        alt="CeeDee Lamb #88 Autographed Dallas Cowboys Jersey"
                        className="w-full h-full object-cover"
                      />
                    </div>

                    <div className="flex-1 space-y-2.5 text-center sm:text-left min-w-0">
                      <div className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.18em] text-sky-300">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Optional VIP Add-On · Limited 4-Day Offer</span>
                      </div>

                      <h3 className="font-display text-lg sm:text-xl font-extrabold uppercase tracking-tight text-white">
                        Would You Love a CeeDee Lamb #88 Signed Jersey?
                      </h3>

                      <p className="text-xs text-[#CBD5E1] leading-relaxed">
                        Add an authentic <strong className="text-white">CeeDee Lamb #88 Signed Cowboys Jersey</strong> to your December 26th AT&amp;T Stadium Meet &amp; Greet for{" "}
                        <strong className="text-emerald-300">$350</strong>{" "}
                        <span className="line-through text-zinc-400">$450</span> (returns to $450 in 4 days).
                      </p>

                      {jerseyYesSelected ? (
                        <div className="space-y-2.5 pt-1 text-left">
                          <CeeDeeCardPaymentBox
                            compact
                            amountUsd={350}
                            includeJersey={true}
                            label="Pay with Card — $350 (Signed Jersey Option)"
                            subtitle="Debit / Credit Card · CeeDee Lamb Public Meet & Greet + Signed #88 Jersey"
                          />
                          <button
                            type="button"
                            onClick={() => setJerseyYesSelected(false)}
                            className="text-xs font-bold text-zinc-400 hover:text-white underline cursor-pointer"
                          >
                            Hide card payment
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5 pt-1">
                          {CHECKOUT_PAUSED || !CEEDEE_JERSEY_CHECKOUT_URL ? (
                            <button
                              type="button"
                              onClick={() => setJerseyYesSelected(true)}
                              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-white/15 text-zinc-200 font-extrabold uppercase text-xs tracking-wider inline-flex items-center gap-2 cursor-pointer"
                            >
                              <span>Yes — I&apos;d Love a Signed Jersey</span>
                              <ArrowRight className="w-4 h-4" />
                            </button>
                          ) : (
                            <a
                              href={CEEDEE_JERSEY_CHECKOUT_URL}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => setJerseyYesSelected(true)}
                              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-400 hover:brightness-110 text-black font-extrabold uppercase text-xs tracking-wider inline-flex items-center gap-2 shadow-lg cursor-pointer"
                            >
                              <span>Yes — I&apos;d Love a Signed Jersey</span>
                              <ArrowRight className="w-4 h-4" />
                            </a>
                          )}

                          <button
                            type="button"
                            onClick={() => setJerseyPromptDismissed(true)}
                            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-zinc-300 hover:text-white font-bold uppercase text-xs tracking-wider cursor-pointer"
                          >
                            No Thanks
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

          {/* Event Check-In & Arrival Instructions */}
          {ceeDeeBundle && (
            <div className="rounded-2xl bg-[#041E42]/35 border border-[#C4CED4]/30 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                <div className="flex items-center gap-2">
                  <Ticket className="w-4 h-4 text-[#C4CED4]" />
                  <h3 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-white">
                    Event Check-In &amp; Arrival Instructions
                  </h3>
                </div>
                <span className="text-xs font-mono text-[#C4CED4]">{passCode}</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {ceeDeeInstructions.map((inst, idx) => (
                  <div
                    key={inst.title}
                    className="p-3.5 rounded-xl bg-[#020B1A]/85 border border-white/10 space-y-1"
                  >
                    <p className="text-xs font-bold uppercase tracking-wide text-white">
                      {idx + 1}. {inst.title}
                    </p>
                    <p className="text-xs text-[#CBD5E1] leading-relaxed">{inst.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
