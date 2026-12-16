import React, { useEffect, useMemo, useState } from "react";
import {
  X,
  CheckCircle2,
  Download,
  Copy,
  Check,
  Mail,
  Send,
  Ticket,
  SlidersHorizontal,
  RefreshCw,
  Loader2,
  Sparkles,
  ExternalLink,
} from "lucide-react";
import { CeeDeeVipTicketCard } from "../AlbertoBenavidezVipTicketModal";
import {
  ALBERTO_CEEDEE_EVENT_DEFAULTS,
  CeeDeeVipEventConfig,
  CeeDeeVipSinglePass,
  buildGenericCeeDeeEmailContent,
  generateUniqueCeeDeeTicketCode,
  renderCeeDeeSinglePassDataUrl,
  renderCeeDeeVipTicketPng,
} from "../../utils/ceedeeVipTicketExport";
import { createAndApproveCeeDeeVipOrder } from "../../utils/orderSync";
import { generateTicketPDF } from "../../utils/ticketPdfGenerator";

export interface CeeDeeTicketCreatorPrefill {
  buyerName?: string;
  buyerEmail?: string;
  tier?: "standard" | "jersey";
  quantity?: number;
  amountUsd?: number;
  linkedSessionId?: string;
  ticketCode?: string;
  customNote?: string;
  alreadyIssued?: boolean;
}

interface CeeDeeTicketCreatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  prefill?: CeeDeeTicketCreatorPrefill | null;
  reviewedBy?: string;
  onIssued?: (result: {
    orderId: string;
    ticketCode: string;
    buyerName: string;
    buyerEmail: string;
  }) => void;
}

export const CeeDeeTicketCreatorModal: React.FC<CeeDeeTicketCreatorModalProps> = ({
  isOpen,
  onClose,
  prefill,
  reviewedBy = "NFL Gridiron Box Office Admin",
  onIssued,
}) => {
  const [buyerName, setBuyerName] = useState("");
  const [buyerEmail, setBuyerEmail] = useState("");
  const [tier, setTier] = useState<"standard" | "jersey">("standard");
  const [quantity, setQuantity] = useState<number>(1);
  const [ticketCode, setTicketCode] = useState<string>(() => generateUniqueCeeDeeTicketCode());
  const [eventDate, setEventDate] = useState(ALBERTO_CEEDEE_EVENT_DEFAULTS.eventDate);
  const [eventTime, setEventTime] = useState(ALBERTO_CEEDEE_EVENT_DEFAULTS.eventTime);
  const [venue, setVenue] = useState(ALBERTO_CEEDEE_EVENT_DEFAULTS.venue);
  const [customNote, setCustomNote] = useState("");
  const [showCustomize, setShowCustomize] = useState(false);

  const [isIssuing, setIsIssuing] = useState(false);
  const [issuedResult, setIssuedResult] = useState<{
    orderId: string;
    ticketCode: string;
    buyerName: string;
    buyerEmail: string;
    orderRecord: Record<string, any>;
  } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [isExportingPng, setIsExportingPng] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [emailStatus, setEmailStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const rawTier = prefill?.tier || ((prefill?.amountUsd || 0) >= 350 ? "jersey" : "standard");
    setBuyerName(prefill?.buyerName || "");
    setBuyerEmail(prefill?.buyerEmail || "");
    setTier(rawTier);
    setQuantity(Math.max(1, Math.min(4, prefill?.quantity || 1)));
    setTicketCode(prefill?.ticketCode?.trim() || generateUniqueCeeDeeTicketCode());
    setEventDate(ALBERTO_CEEDEE_EVENT_DEFAULTS.eventDate);
    setEventTime(ALBERTO_CEEDEE_EVENT_DEFAULTS.eventTime);
    setVenue(ALBERTO_CEEDEE_EVENT_DEFAULTS.venue);
    setCustomNote(prefill?.customNote || "");
    setShowCustomize(false);
    setActionError(null);
    setEmailStatus(null);
    setIssuedResult(
      prefill?.alreadyIssued && prefill?.ticketCode
        ? {
            orderId: prefill.ticketCode,
            ticketCode: prefill.ticketCode,
            buyerName: prefill.buyerName || "Verified VIP Guest",
            buyerEmail: prefill.buyerEmail || "",
            orderRecord: {
              id: prefill.ticketCode,
              orderId: prefill.ticketCode,
              ticketCode: prefill.ticketCode,
              qrCode: prefill.ticketCode,
              buyerName: prefill.buyerName || "Verified VIP Guest",
              buyerEmail: prefill.buyerEmail || "",
              quantity: prefill.quantity || 1,
              signedJerseyIncluded: rawTier === "jersey",
              status: "approved",
              isApproved: true,
            },
          }
        : null
    );
  }, [isOpen, prefill]);

  const origin =
    typeof window !== "undefined" && window.location.origin
      ? window.location.origin
      : "https://www.nflgridiron.company";

  const effectiveConfig: CeeDeeVipEventConfig = useMemo(() => {
    const isJersey = tier === "jersey";
    return {
      customerName: buyerName.trim() || "Verified VIP Guest",
      customerEmail: buyerEmail.trim(),
      eventTitle: ALBERTO_CEEDEE_EVENT_DEFAULTS.eventTitle,
      eventName: isJersey
        ? "An Exclusive Evening with CeeDee Lamb + Signed #88 Jersey"
        : ALBERTO_CEEDEE_EVENT_DEFAULTS.eventName,
      eventDate: eventDate.trim() || ALBERTO_CEEDEE_EVENT_DEFAULTS.eventDate,
      eventTime: eventTime.trim() || ALBERTO_CEEDEE_EVENT_DEFAULTS.eventTime,
      venue: venue.trim() || ALBERTO_CEEDEE_EVENT_DEFAULTS.venue,
      admission: isJersey ? "VIP ACCESS · #88 JERSEY" : "VIP ACCESS",
      admitLabel: "ADMIT ONE",
      customNote: customNote.trim(),
    };
  }, [buyerName, buyerEmail, tier, eventDate, eventTime, venue, customNote]);

  const effectivePasses: CeeDeeVipSinglePass[] = useMemo(() => {
    const baseCode = ticketCode.trim().toUpperCase() || "DAL-CD88-VIP-2026-NEW1";
    return Array.from({ length: quantity }, (_, idx) => {
      const id = quantity === 1 ? baseCode : `${baseCode}-${String(idx + 1).padStart(2, "0")}`;
      return {
        ticketId: id,
        passNumber: idx + 1,
        totalPasses: quantity,
        seatLabel: `VIP Club Level · Pass ${idx + 1} of ${quantity}`,
        verifyUrl: `${origin}/?verifyTicket=${encodeURIComponent(id)}`,
      };
    });
  }, [ticketCode, quantity, origin]);

  const emailBundle = useMemo(
    () => buildGenericCeeDeeEmailContent(effectiveConfig, effectivePasses, origin),
    [effectiveConfig, effectivePasses, origin]
  );

  if (!isOpen) return null;

  const copyText = async (value: string, key: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2200);
    } catch {
      // ignore clipboard restriction
    }
  };

  const handleConfirmPaymentAndIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    if (!buyerName.trim()) {
      setActionError("Enter the customer's full name as shown on their Selar payment receipt.");
      return;
    }

    setIsIssuing(true);
    try {
      const res = await createAndApproveCeeDeeVipOrder({
        buyerName: buyerName.trim(),
        buyerEmail: buyerEmail.trim(),
        tier,
        quantity,
        eventTitle: effectiveConfig.eventTitle,
        eventName: effectiveConfig.eventName,
        eventDate: effectiveConfig.eventDate,
        eventTime: effectiveConfig.eventTime,
        venue: effectiveConfig.venue,
        admitLabel: effectiveConfig.admitLabel,
        customNote: effectiveConfig.customNote,
        reviewedBy,
        linkedSessionId: prefill?.linkedSessionId,
        ticketCodeOverride: ticketCode.trim().toUpperCase(),
      });

      setTicketCode(res.ticketCode);
      setIssuedResult({
        orderId: res.orderId,
        ticketCode: res.ticketCode,
        buyerName: buyerName.trim(),
        buyerEmail: buyerEmail.trim(),
        orderRecord: res.orderRecord,
      });

      onIssued?.({
        orderId: res.orderId,
        ticketCode: res.ticketCode,
        buyerName: buyerName.trim(),
        buyerEmail: buyerEmail.trim(),
      });
    } catch (err: any) {
      setActionError(err?.message || "Could not save VIP ticket to Firestore. Please retry.");
    } finally {
      setIsIssuing(false);
    }
  };

  const handleDownloadPng = async () => {
    setIsExportingPng(true);
    try {
      await renderCeeDeeVipTicketPng("both", effectiveConfig, effectivePasses);
    } finally {
      setIsExportingPng(false);
    }
  };

  const handleDownloadPdf = async () => {
    setIsExportingPdf(true);
    try {
      const baseCode = effectivePasses[0]?.ticketId || ticketCode;
      await generateTicketPDF({
        id: baseCode,
        orderId: baseCode,
        ticketCode: baseCode,
        qrCode: baseCode,
        buyerName: effectiveConfig.customerName,
        buyerEmail: effectiveConfig.customerEmail,
        experienceTitle: effectiveConfig.eventName,
        gameName: effectiveConfig.eventName,
        stadium: effectiveConfig.venue,
        date: effectiveConfig.eventDate,
        timeSlot: effectiveConfig.eventTime,
        tier: effectiveConfig.admission,
        quantity,
        guestsCount: quantity,
        totalPrice: (tier === "jersey" ? 350 : 100) * quantity,
        status: "approved",
        isApproved: true,
        customEventConfig: effectiveConfig,
      });
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleSendOfficialEmail = async () => {
    const cleanEmail = buyerEmail.trim();
    if (!cleanEmail || !cleanEmail.includes("@")) {
      setEmailStatus({
        ok: false,
        text: "Enter the customer's email address above first so we know where to deliver their PNG tickets.",
      });
      return;
    }

    setIsSendingEmail(true);
    setEmailStatus(null);
    try {
      const attachments = await Promise.all(
        effectivePasses.map(async (p) => {
          const png = await renderCeeDeeSinglePassDataUrl(p, effectiveConfig, origin);
          return { filename: png.filename, dataUrl: png.dataUrl };
        })
      );

      const res = await fetch("/api/admin/send-vip-ticket-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          toEmail: cleanEmail,
          customerName: effectiveConfig.customerName,
          eventTitle: effectiveConfig.eventTitle,
          eventName: effectiveConfig.eventName,
          eventDate: effectiveConfig.eventDate,
          eventTime: effectiveConfig.eventTime,
          venue: effectiveConfig.venue,
          admission: effectiveConfig.admission,
          admitLabel: effectiveConfig.admitLabel,
          customNote: effectiveConfig.customNote || "",
          directPassUrl: emailBundle.directPassUrl,
          subject: emailBundle.subject,
          htmlBody: emailBundle.htmlBody,
          textBody: emailBundle.textBody,
          attachments,
        }),
      });

      const data: any = await res.json().catch(() => ({}));
      if (res.ok && data?.ok) {
        setEmailStatus({
          ok: true,
          text: `Ticket PNG & Download Pass instructions emailed to ${cleanEmail}!`,
        });
      } else {
        setEmailStatus({
          ok: false,
          text:
            data?.code === "EMAIL_NOT_CONFIGURED"
              ? "Server email isn't configured yet — click 'Copy Buyer Download Instructions' or 'Open Email App' below."
              : data?.message || "Could not send automated email; copy the instructions below.",
        });
      }
    } catch {
      setEmailStatus({
        ok: false,
        text: "Network error sending automated email. Copy the instructions or download PNGs below.",
      });
    } finally {
      setIsSendingEmail(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[1150] flex items-center justify-center p-2 sm:p-5 bg-black/85 backdrop-blur-lg overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Create & Issue CeeDee Lamb VIP Ticket"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-5xl my-auto rounded-3xl border border-[#C4CED4]/45 bg-[#030712] text-white shadow-2xl overflow-hidden">
        <div className="h-1.5 w-full bg-gradient-to-r from-emerald-400 via-[#E2E8F0] to-[#041E42]" />

        {/* Header */}
        <div className="px-5 sm:px-7 py-4 bg-gradient-to-r from-[#041E42] via-[#072A5E] to-[#020B1A] border-b border-white/10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-white/10 border border-[#C4CED4]/40 flex items-center justify-center shrink-0">
              <Ticket className="w-5 h-5 text-[#E2E8F0]" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-black uppercase tracking-[0.2em] text-emerald-300">
                Dallas Cowboys #88 VIP Box Office · Unlimited Issuance
              </p>
              <h3 className="font-display text-lg sm:text-xl font-extrabold uppercase tracking-tight text-white truncate">
                Create &amp; Issue CeeDee Lamb VIP Ticket
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close ticket creator"
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-zinc-200 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-6 max-h-[84vh] overflow-y-auto space-y-6">
          {/* Form + Confirmation Action */}
          <form onSubmit={handleConfirmPaymentAndIssue} className="space-y-4 bg-zinc-950/90 border border-white/10 rounded-2xl p-4 sm:p-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="space-y-1.5">
                <label className="block text-[11px] font-black uppercase tracking-wider text-zinc-300">
                  Buyer Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  placeholder="e.g. Jordan Alvarez"
                  className="w-full min-h-[42px] bg-zinc-900 border border-white/15 focus:border-emerald-400 rounded-xl px-3.5 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-[11px] font-black uppercase tracking-wider text-zinc-300">
                  Buyer Email (for Download Pass)
                </label>
                <input
                  type="email"
                  value={buyerEmail}
                  onChange={(e) => setBuyerEmail(e.target.value)}
                  placeholder="buyer@example.com"
                  className="w-full min-h-[42px] bg-zinc-900 border border-white/15 focus:border-emerald-400 rounded-xl px-3.5 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-[11px] font-black uppercase tracking-wider text-zinc-300">
                  Ticket Tier
                </label>
                <select
                  value={tier}
                  onChange={(e) => setTier(e.target.value as "standard" | "jersey")}
                  className="w-full min-h-[42px] bg-zinc-900 border border-white/15 focus:border-emerald-400 rounded-xl px-3 py-2 text-xs font-bold text-white focus:outline-none cursor-pointer"
                >
                  <option value="standard">Public Meet &amp; Greet ($100 · VIP ACCESS)</option>
                  <option value="jersey">Signed #88 Jersey Option ($350)</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-[11px] font-black uppercase tracking-wider text-zinc-300">
                  Number of Passes
                </label>
                <select
                  value={quantity}
                  onChange={(e) => setQuantity(Number(e.target.value))}
                  className="w-full min-h-[42px] bg-zinc-900 border border-white/15 focus:border-emerald-400 rounded-xl px-3 py-2 text-xs font-bold text-white focus:outline-none cursor-pointer"
                >
                  <option value={1}>1 Pass (Admit One)</option>
                  <option value={2}>2 Passes (Like Liliana Reyna)</option>
                  <option value={3}>3 Passes (Admit One Each)</option>
                  <option value={4}>4 Passes (Admit One Each)</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-bold uppercase text-zinc-400">Ticket ID:</span>
                <input
                  type="text"
                  value={ticketCode}
                  onChange={(e) => setTicketCode(e.target.value.toUpperCase())}
                  className="bg-zinc-900 border border-white/15 rounded-lg px-2.5 py-1 text-xs font-mono font-bold text-emerald-300 w-52 focus:outline-none focus:border-emerald-400"
                />
                <button
                  type="button"
                  onClick={() => setTicketCode(generateUniqueCeeDeeTicketCode())}
                  className="px-2.5 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-white/10 text-[10px] font-bold uppercase text-zinc-300 inline-flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" /> New ID
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowCustomize((prev) => !prev)}
                className="text-xs font-bold text-sky-300 hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>{showCustomize ? "Hide Event Overrides" : "Customize Date / Venue / Note"}</span>
              </button>
            </div>

            {showCustomize && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/10">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase text-zinc-400">Event Date</label>
                  <input
                    type="text"
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="w-full bg-zinc-900 border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase text-zinc-400">Time Window</label>
                  <input
                    type="text"
                    value={eventTime}
                    onChange={(e) => setEventTime(e.target.value)}
                    className="w-full bg-zinc-900 border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase text-zinc-400">Venue</label>
                  <input
                    type="text"
                    value={venue}
                    onChange={(e) => setVenue(e.target.value)}
                    className="w-full bg-zinc-900 border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase text-zinc-400">Optional Concierge Note</label>
                  <input
                    type="text"
                    value={customNote}
                    onChange={(e) => setCustomNote(e.target.value)}
                    placeholder="e.g. Verified Selar order #1234"
                    className="w-full bg-zinc-900 border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>
            )}

            {actionError && (
              <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs font-bold text-rose-200">
                {actionError}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="text-xs text-zinc-400">
                Total Value:{" "}
                <strong className="font-mono text-emerald-400">
                  ${((tier === "jersey" ? 350 : 100) * quantity).toLocaleString()} USD
                </strong>{" "}
                · Unlocks immediately in <strong className="text-white">Download Pass</strong>
              </div>

              <button
                type="submit"
                disabled={isIssuing}
                className="min-h-[46px] px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-black font-black uppercase text-xs tracking-wider inline-flex items-center gap-2 shadow-lg shadow-emerald-500/20 cursor-pointer"
              >
                {isIssuing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Saving &amp; Issuing Ticket...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {issuedResult
                        ? "Update Ticket & Keep Confirmed"
                        : "Yes, Payment Has Been Received — Issue Ticket"}
                    </span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Issued Confirmation + Ready-to-Share Buyer Instructions */}
          {issuedResult && (
            <div className="p-4 sm:p-5 rounded-2xl bg-emerald-500/10 border border-emerald-400/45 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-emerald-300">
                  <Sparkles className="w-4 h-4" />
                  <h4 className="text-xs font-black uppercase tracking-wider">
                    Payment Confirmed &amp; Ticket Live in Database ({issuedResult.ticketCode})
                  </h4>
                </div>
                <span className="text-[11px] font-mono text-emerald-200">
                  Buyer can retrieve anytime via Download Pass
                </span>
              </div>

              <p className="text-xs text-zinc-200 leading-relaxed">
                <strong className="text-white">{issuedResult.buyerName}</strong>&apos;s pass is now active! If they have the site open, it unlocks live; otherwise send them the copyable instructions below telling them to click{" "}
                <strong className="text-emerald-300">Download Pass</strong> at the top of the page.
              </p>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => copyText(emailBundle.pickupMessage, "pickup")}
                  className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-black uppercase text-[11px] tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedKey === "pickup" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>
                    {copiedKey === "pickup" ? "Copied Instructions!" : 'Copy Buyer "Download Pass" Instructions'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => copyText(emailBundle.directPassUrl, "link")}
                  className="px-4 py-2 rounded-xl bg-white hover:bg-zinc-200 text-[#041E42] font-black uppercase text-[11px] tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedKey === "link" ? <Check className="w-3.5 h-3.5" /> : <ExternalLink className="w-3.5 h-3.5" />}
                  <span>{copiedKey === "link" ? "Link Copied!" : "Copy Direct Ticket Link"}</span>
                </button>

                <button
                  type="button"
                  onClick={handleSendOfficialEmail}
                  disabled={isSendingEmail}
                  className="px-4 py-2 rounded-xl bg-[#041E42] hover:bg-[#0A2B5E] border border-[#C4CED4]/45 text-white font-black uppercase text-[11px] tracking-wider inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isSendingEmail ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                  <span>{isSendingEmail ? "Sending Email..." : "Email Ticket PNG + Instructions"}</span>
                </button>

                {buyerEmail.trim().includes("@") && (
                  <a
                    href={emailBundle.mailtoUrl}
                    className="px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-white/15 text-zinc-200 font-bold uppercase text-[11px] tracking-wider inline-flex items-center gap-1.5"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Open Mail App</span>
                  </a>
                )}
              </div>

              {emailStatus && (
                <p className={`text-xs font-bold ${emailStatus.ok ? "text-emerald-300" : "text-amber-300"}`}>
                  {emailStatus.text}
                </p>
              )}
            </div>
          )}

          {/* Live Horizontal Ticket Preview + Exports */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs font-black uppercase tracking-wider text-zinc-400">
                Live Official Ticket Preview ({quantity} {quantity === 1 ? "Pass" : "Passes"} · Dallas Cowboys Navy &amp; Silver)
              </p>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadPng}
                  disabled={isExportingPng}
                  className="px-4 py-2 rounded-xl bg-white hover:bg-zinc-200 text-[#041E42] font-extrabold uppercase text-[11px] tracking-wider inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{isExportingPng ? "Rendering PNG..." : "Download Ticket (PNG)"}</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  disabled={isExportingPdf}
                  className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold uppercase text-[11px] tracking-wider inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{isExportingPdf ? "Building PDF..." : "Download Official Pass (PDF)"}</span>
                </button>
              </div>
            </div>

            <div className="space-y-4">
              {effectivePasses.map((singlePass) => (
                <CeeDeeVipTicketCard
                  key={singlePass.ticketId}
                  pass={singlePass}
                  config={effectiveConfig}
                  origin={origin}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
