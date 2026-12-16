import React, { useState, useEffect } from "react";
import {
  X,
  Download,
  Printer,
  Copy,
  Check,
  Mail,
  Send,
  ShieldCheck,
  Calendar,
  MapPin,
  Ticket,
  ExternalLink,
  AlertCircle,
  CheckCircle2,
  SlidersHorizontal,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import {
  ALBERTO_CEEDEE_EVENT_DEFAULTS,
  ALBERTO_CEEDEE_PASSES,
  ALBERTO_VIP_INSTRUCTIONS,
  CEEDEE_PLAYER_PHOTO_URL,
  NFL_SHIELD_LOGO_URL,
  CeeDeeVipEventConfig,
  CeeDeeVipSinglePass,
  buildAlbertoEmailContent,
  renderCeeDeeVipTicketDataUrl,
  renderCeeDeeVipTicketPng,
} from "../utils/ceedeeVipTicketExport";
import { generateTicketPDF } from "../utils/ticketPdfGenerator";
import { cn } from "../lib/utils";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "../lib/firebase";

export const ALBERTO_BENAVIDEZ_TICKET_RECORDS = ALBERTO_CEEDEE_PASSES.map((pass) => ({
  id: pass.ticketId,
  orderId: pass.ticketId,
  refCode: pass.ticketId,
  ticketCode: pass.ticketId,
  qrCode: pass.ticketId,
  passCode: pass.ticketId,
  passNumber: pass.passNumber,
  totalPasses: pass.totalPasses,
  buyerName: ALBERTO_CEEDEE_EVENT_DEFAULTS.customerName,
  senderName: ALBERTO_CEEDEE_EVENT_DEFAULTS.customerName,
  userEmail: "",
  buyerEmail: "",
  homeTeam: "Dallas Cowboys",
  awayTeam: "CeeDee Lamb #88",
  eventTitle: ALBERTO_CEEDEE_EVENT_DEFAULTS.eventTitle,
  experienceTitle: `${ALBERTO_CEEDEE_EVENT_DEFAULTS.eventName} · VIP Access (${pass.seatLabel})`,
  gameName: ALBERTO_CEEDEE_EVENT_DEFAULTS.eventName,
  date: ALBERTO_CEEDEE_EVENT_DEFAULTS.eventDate,
  time: ALBERTO_CEEDEE_EVENT_DEFAULTS.eventTime,
  timeSlot: ALBERTO_CEEDEE_EVENT_DEFAULTS.eventTime,
  stadium: "AT&T Stadium · Club Level",
  city: "Arlington, TX",
  venue: ALBERTO_CEEDEE_EVENT_DEFAULTS.venue,
  tier: ALBERTO_CEEDEE_EVENT_DEFAULTS.admission,
  seatDetails: pass.seatLabel,
  quantity: 2,
  guestsCount: 2,
  status: "approved",
  isApproved: true,
  isCeeDeeAlbertoVip: true,
}));

/** Metallic Silver & Navy Dallas Cowboys Five-Point Star Emblem */
const CowboysStarCrestSvg: React.FC<{ className?: string }> = ({ className }) => {
  const gradId = React.useId();
  return (
    <svg
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Dallas Cowboys Star"
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="50%" stopColor="#C4CED4" />
          <stop offset="100%" stopColor="#8A99A8" />
        </linearGradient>
      </defs>
      <polygon
        points="50,4 61.5,36 95,36 68,56 78,89 50,69 22,89 32,56 5,36 38.5,36"
        fill="#041E42"
        stroke={`url(#${gradId})`}
        strokeWidth="5"
        strokeLinejoin="round"
      />
      <polygon
        points="50,15 58.5,39.5 84,39.5 63.5,54.5 71,79 50,64 29,79 36.5,54.5 16,39.5 41.5,39.5"
        fill="#0A2B5E"
        stroke="#FFFFFF"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
    </svg>
  );
};

interface CeeDeeVipTicketCardProps {
  pass: CeeDeeVipSinglePass;
  config: CeeDeeVipEventConfig;
  origin: string;
}

export const CeeDeeVipTicketCard: React.FC<CeeDeeVipTicketCardProps> = ({
  pass,
  config,
  origin,
}) => {
  const verifyUrl =
    pass.verifyUrl ||
    (pass.ticketId.toUpperCase().startsWith("DAL-CD88-VIP-2026-AB")
      ? `${origin}/?vipInvite=liliana_reyna&verifyTicket=${encodeURIComponent(pass.ticketId)}`
      : `${origin}/?verifyTicket=${encodeURIComponent(pass.ticketId)}`);

  return (
    <div
      className="relative rounded-2xl overflow-hidden border border-[#C4CED4]/70 shadow-[0_24px_70px_rgba(4,30,66,0.72)] text-white"
      style={{
        background:
          "linear-gradient(125deg, #020B1A 0%, #041E42 44%, #072A5E 76%, #020B1A 100%)",
      }}
    >
      {/* Top Metallic Brushed Silver Trim */}
      <div
        className="h-1.5 w-full"
        style={{
          background:
            "linear-gradient(90deg, #8A99A8 0%, #F8FAFC 28%, #C4CED4 50%, #F8FAFC 76%, #8A99A8 100%)",
        }}
      />

      {/* Stadium Overhead Floodlight Glows */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/4 w-96 h-64 rounded-full bg-[radial-gradient(circle,rgba(226,232,240,0.16)_0%,transparent_68%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 right-1/4 w-80 h-60 rounded-full bg-[radial-gradient(circle,rgba(196,206,212,0.12)_0%,transparent_70%)]"
      />

      {/* Inner Metallic Silver Hairline Bezel */}
      <div className="relative m-2.5 sm:m-3 rounded-xl border border-[#C4CED4]/35 overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          {/* LEFT + CENTER MAIN TICKET BODY (9 cols) */}
          <div className="lg:col-span-9 p-4 sm:p-6 flex flex-col sm:flex-row gap-5 items-stretch border-b lg:border-b-0 lg:border-r border-dashed border-[#C4CED4]/45 relative">
            {/* Ticket Punch Notches on Perforation Line (Desktop) */}
            <div className="hidden lg:block absolute -right-3 -top-3 w-6 h-6 rounded-full bg-[#030712] border border-[#C4CED4]/60 z-20" />
            <div className="hidden lg:block absolute -right-3 -bottom-3 w-6 h-6 rounded-full bg-[#030712] border border-[#C4CED4]/60 z-20" />

            {/* CeeDee Lamb Photograph Frame */}
            <div className="sm:w-48 md:w-52 shrink-0 relative rounded-xl overflow-hidden border-2 border-[#E2E8F0]/60 bg-[#041E42] shadow-xl min-h-[240px]">
              <img
                src={CEEDEE_PLAYER_PHOTO_URL}
                alt="CeeDee Lamb in Dallas Cowboys #88 Uniform"
                className="w-full h-full object-cover object-top"
                referrerPolicy="no-referrer"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#020B1A] via-[#020B1A]/35 to-transparent"
              />
              <div className="absolute inset-x-0 bottom-0 p-3 text-left">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#C4CED4]">
                  Dallas Cowboys · WR #88
                </p>
                <p className="font-display text-2xl font-extrabold uppercase tracking-tight text-white leading-none mt-0.5">
                  CeeDee Lamb
                </p>
              </div>
            </div>

            {/* Center Event & Pass Details */}
            <div className="flex-1 min-w-0 flex flex-col justify-between space-y-4">
              {/* Top Authorization Logos & Admission Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#C4CED4]/25">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={NFL_SHIELD_LOGO_URL}
                    alt="Official NFL Shield"
                    className="w-6 h-8 object-contain shrink-0 drop-shadow"
                  />
                  <CowboysStarCrestSvg className="w-7 h-7 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#E2E8F0] truncate">
                      Official NFL &amp; Dallas Cowboys VIP Pass
                    </p>
                    <p className="text-[11px] font-mono text-[#94A3B8] tabular-nums">
                      Pass {pass.passNumber} of {pass.totalPasses} · Arlington, TX
                    </p>
                  </div>
                </div>

                <div className="text-left sm:text-right shrink-0">
                  <span className="block text-[9px] font-semibold uppercase tracking-[0.2em] text-[#94A3B8]">
                    Admission
                  </span>
                  <span className="font-display text-lg font-extrabold uppercase tracking-wider text-white">
                    {config.admission}
                  </span>
                </div>
              </div>

              {/* Main Titles */}
              <div className="space-y-1">
                <h2
                  className="font-display text-2xl sm:text-3xl md:text-[2.15rem] font-extrabold uppercase tracking-tight leading-[1.02] text-white"
                  style={{ textWrap: "balance" }}
                >
                  {config.eventTitle}
                </h2>
                <p className="font-luxury italic text-lg sm:text-xl font-semibold text-[#E2E8F0] leading-snug">
                  {config.eventName}
                </p>
              </div>

              {/* Customer Name & Unique Ticket ID Box */}
              <div className="rounded-xl bg-[#020B1A]/80 border border-[#C4CED4]/35 p-3.5 sm:p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                <div className="sm:col-span-7 space-y-0.5 min-w-0">
                  <span className="block text-[10px] font-bold uppercase tracking-[0.18em] text-[#94A3B8]">
                    Customer Name
                  </span>
                  <p className="text-xl sm:text-2xl font-bold tracking-tight text-white truncate">
                    {config.customerName}
                  </p>
                  <p className="text-xs text-[#C4CED4] font-medium">
                    Verified Holder · {pass.seatLabel}
                  </p>
                </div>

                <div className="sm:col-span-5 sm:pl-4 sm:border-l border-[#C4CED4]/20 space-y-1">
                  <span className="block text-[10px] font-bold uppercase tracking-[0.18em] text-[#94A3B8]">
                    Ticket ID
                  </span>
                  <p className="font-mono text-sm sm:text-[15px] font-bold text-white tracking-wider select-all break-all tabular-nums">
                    {pass.ticketId}
                  </p>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#C4CED4]">
                    {config.admission}
                  </p>
                </div>
              </div>

              {/* Date & Venue Details Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#C4CED4]/25 text-xs">
                <div className="space-y-0.5">
                  <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#94A3B8] flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-[#C4CED4]" />
                    Event Date
                  </span>
                  <p className="text-sm font-bold text-white tabular-nums">{config.eventDate}</p>
                  <p className="text-xs text-[#C4CED4] tabular-nums">{config.eventTime}</p>
                </div>

                <div className="space-y-0.5">
                  <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#94A3B8] flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#C4CED4]" />
                    Venue
                  </span>
                  <p className="text-sm font-bold text-white">{config.venue}</p>
                  <p className="text-xs text-[#C4CED4]">VIP Club Entrance · Gate Verification</p>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT PERFORATED TICKET STUB (3 cols) */}
          <div
            className="lg:col-span-3 p-5 flex flex-col items-center justify-between text-center gap-4"
            style={{
              background:
                "linear-gradient(180deg, rgba(2, 9, 24, 0.96) 0%, rgba(1, 6, 16, 0.99) 100%)",
            }}
          >
            {/* Engraved Metallic ADMIT ONE Plate */}
            <div className="w-full space-y-1.5">
              <div
                className="w-full py-2 px-3 rounded-lg font-display text-lg font-extrabold uppercase tracking-[0.18em] text-[#041E42] shadow-md"
                style={{
                  background: "linear-gradient(90deg, #CBD5E1 0%, #FFFFFF 50%, #94A3B8 100%)",
                }}
              >
                {config.admitLabel}
              </div>
              <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#C4CED4] tabular-nums">
                Ticket {pass.passNumber} of {pass.totalPasses} · {config.admission}
              </p>
            </div>

            {/* Scannable QR Code Verification Box */}
            <div className="p-2.5 rounded-xl bg-white border-2 border-[#C4CED4] shadow-[0_12px_30px_rgba(0,0,0,0.55)]">
              <QRCodeSVG
                value={verifyUrl}
                size={120}
                level="H"
                fgColor="#041E42"
                bgColor="#FFFFFF"
              />
              <div className="mt-1.5 pt-1.5 border-t border-[#041E42]/15">
                <span className="block text-[9px] font-extrabold uppercase tracking-[0.16em] text-[#041E42]">
                  Scan to Verify
                </span>
              </div>
            </div>

            {/* Barcode Strip + Ticket ID */}
            <div className="w-full space-y-1.5">
              <div className="h-7 px-2 flex items-center justify-between gap-[2px] opacity-85" aria-hidden="true">
                {Array.from({ length: 28 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-full bg-white"
                    style={{
                      width: i % 4 === 0 ? "3px" : i % 2 === 0 ? "1.5px" : "2px",
                      opacity: i % 3 === 0 ? 0.9 : 0.55,
                    }}
                  />
                ))}
              </div>
              <p className="font-mono text-xs font-bold tracking-wider text-white select-all tabular-nums">
                {pass.ticketId}
              </p>
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#94A3B8]">
                AT&amp;T Stadium · VIP Gate
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

interface AlbertoBenavidezVipTicketModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialView?: "both" | "ticket_1" | "ticket_2" | "email";
  allowAdminControls?: boolean;
}

export const AlbertoBenavidezVipTicketModal: React.FC<AlbertoBenavidezVipTicketModalProps> = ({
  isOpen,
  onClose,
  initialView = "both",
  allowAdminControls = false,
}) => {
  const safeInitialView =
    !allowAdminControls && initialView === "email" ? "both" : initialView;
  const [activeView, setActiveView] = useState<"both" | "ticket_1" | "ticket_2" | "email">(
    safeInitialView
  );
  const [config, setConfig] = useState<CeeDeeVipEventConfig>(ALBERTO_CEEDEE_EVENT_DEFAULTS);
  const [recipientEmail, setRecipientEmail] = useState("");
  const [showCustomizeFields, setShowCustomizeFields] = useState(false);

  const [isExportingPng, setIsExportingPng] = useState<string | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [isSavingRecord, setIsSavingRecord] = useState(false);
  const [emailStatus, setEmailStatus] = useState<{
    type: "success" | "fallback" | "error";
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setActiveView(!allowAdminControls && initialView === "email" ? "both" : initialView);

    let cancelled = false;
    (async () => {
      try {
        const snap = await getDoc(doc(db, "ticket_orders", ALBERTO_CEEDEE_PASSES[0].ticketId));
        if (!cancelled && snap.exists()) {
          const data = snap.data() as any;
          setConfig((prev) => {
            const loadedName =
              data.buyerName &&
              !String(data.buyerName).toLowerCase().includes("alberto benavidez")
                ? data.buyerName
                : prev.customerName;
            return {
              ...prev,
              customerName: loadedName,
              eventDate: data.date || prev.eventDate,
              eventTime: data.time || data.timeSlot || prev.eventTime,
              venue: data.venue || prev.venue,
            };
          });
          if (data.buyerEmail && !recipientEmail) {
            setRecipientEmail(String(data.buyerEmail));
          }
        }
      } catch {
        // Offline / fallback to defaults
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isOpen, initialView, allowAdminControls]);

  if (!isOpen) return null;

  const origin =
    typeof window !== "undefined" && window.location.origin
      ? window.location.origin
      : "https://www.nflgridiron.company";

  const effectiveConfig: CeeDeeVipEventConfig = {
    ...config,
    customerEmail: recipientEmail.trim(),
  };

  const emailBundle = buildAlbertoEmailContent(effectiveConfig, origin);

  const handleCopy = async (value: string, key: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2400);
    } catch {
      // Fallback
    }
  };

  const handleDownloadPng = async (mode: "both" | "ticket_1" | "ticket_2") => {
    try {
      setIsExportingPng(mode);
      await renderCeeDeeVipTicketPng(mode, effectiveConfig);
    } catch (err) {
      console.error("PNG generation failed:", err);
    } finally {
      setIsExportingPng(null);
    }
  };

  const handleDownloadPdf = async () => {
    try {
      setIsExportingPdf(true);
      await generateTicketPDF({
        id: ALBERTO_CEEDEE_PASSES[0].ticketId,
        orderId: ALBERTO_CEEDEE_PASSES[0].ticketId,
        ticketCode: ALBERTO_CEEDEE_PASSES[0].ticketId,
        qrCode: ALBERTO_CEEDEE_PASSES[0].ticketId,
        buyerName: effectiveConfig.customerName,
        buyerEmail: effectiveConfig.customerEmail || "",
        eventTitle: effectiveConfig.eventTitle,
        experienceTitle: effectiveConfig.eventName,
        date: effectiveConfig.eventDate,
        time: effectiveConfig.eventTime,
        stadium: "AT&T Stadium · Club Level",
        city: "Arlington, TX",
        tier: effectiveConfig.admission,
        quantity: 2,
        status: "approved",
        isApproved: true,
        isCeeDeeAlbertoVip: true,
        customEventConfig: effectiveConfig,
      });
    } catch (err) {
      console.error("PDF generation failed:", err);
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handlePrint = () => {
    document.body.classList.add("vip-invite-printing");
    setActiveView("both");
    setTimeout(() => {
      window.print();
      setTimeout(() => {
        document.body.classList.remove("vip-invite-printing");
      }, 300);
    }, 80);
  };

  const persistAlbertoPassesToFirestore = async (targetEmail: string, cfg: CeeDeeVipEventConfig) => {
    const cleanEmail = targetEmail.trim().toLowerCase();
    await Promise.all(
      ALBERTO_CEEDEE_PASSES.map((pass) =>
        setDoc(
          doc(db, "ticket_orders", pass.ticketId),
          {
            id: pass.ticketId,
            orderId: pass.ticketId,
            refCode: pass.ticketId,
            ticketCode: pass.ticketId,
            qrCode: pass.ticketId,
            passCode: pass.ticketId,
            passNumber: pass.passNumber,
            totalPasses: pass.totalPasses,
            buyerName: cfg.customerName,
            senderName: cfg.customerName,
            userEmail: cleanEmail,
            buyerEmail: cleanEmail,
            homeTeam: "Dallas Cowboys",
            awayTeam: "CeeDee Lamb #88",
            eventTitle: cfg.eventTitle,
            experienceTitle: `${cfg.eventName} · VIP Access (${pass.seatLabel})`,
            gameName: cfg.eventName,
            date: cfg.eventDate,
            time: cfg.eventTime,
            timeSlot: cfg.eventTime,
            stadium: "AT&T Stadium · Club Level",
            city: "Arlington, TX",
            venue: cfg.venue,
            tier: cfg.admission,
            seatDetails: pass.seatLabel,
            quantity: 2,
            guestsCount: 2,
            status: "approved",
            isApproved: true,
            isCeeDeeAlbertoVip: true,
            updatedAt: Date.now(),
          },
          { merge: true }
        )
      )
    );
  };

  const handleSaveLookupEmail = async () => {
    const cleanEmail = recipientEmail.trim();
    if (!cleanEmail || !cleanEmail.includes("@")) {
      setEmailStatus({
        type: "error",
        message: "Enter Liliana's email address first so she can look up her 2 tickets with her email.",
      });
      return;
    }
    setIsSavingRecord(true);
    setEmailStatus(null);
    try {
      await persistAlbertoPassesToFirestore(cleanEmail, effectiveConfig);
      setEmailStatus({
        type: "success",
        message: `Saved! ${cleanEmail} and ticket IDs DAL-CD88-VIP-2026-AB01 / AB02 are now linked in Ticket Lookup.`,
      });
    } catch (err: any) {
      setEmailStatus({
        type: "error",
        message: err?.message || "Failed to save email to ticket lookup.",
      });
    } finally {
      setIsSavingRecord(false);
    }
  };

  const handleSendEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetEmail = recipientEmail.trim();
    if (!targetEmail || !targetEmail.includes("@")) {
      setEmailStatus({
        type: "error",
        message: "Please enter a valid customer email address for Liliana Reyna.",
      });
      return;
    }

    setIsSendingEmail(true);
    setEmailStatus(null);
    try {
      try {
        await persistAlbertoPassesToFirestore(targetEmail, effectiveConfig);
      } catch {
        // Non-fatal if offline; still attempt email send
      }

      const [png1, png2] = await Promise.all([
        renderCeeDeeVipTicketDataUrl("ticket_1", effectiveConfig, origin),
        renderCeeDeeVipTicketDataUrl("ticket_2", effectiveConfig, origin),
      ]);

      const res = await fetch("/api/admin/send-vip-ticket-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          toEmail: targetEmail,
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
          attachments: [
            {
              filename: png1.filename,
              dataUrl: png1.dataUrl,
            },
            {
              filename: png2.filename,
              dataUrl: png2.dataUrl,
            },
          ],
        }),
      });

      const data: any = await res.json().catch(() => ({}));
      if (res.ok && data?.ok) {
        setEmailStatus({
          type: "success",
          message:
            data.message ||
            `Both VIP tickets (PNG attachments) and full arrival instructions were sent to ${targetEmail}.`,
        });
      } else if (data?.code === "EMAIL_NOT_CONFIGURED") {
        setEmailStatus({
          type: "fallback",
          message:
            "Server email transport (RESEND_API_KEY / SMTP) is not configured yet. Use Copy Email Message, Copy Rich HTML, or Open Mail App below along with Download Both Tickets (PNG) to send right away.",
        });
      } else {
        setEmailStatus({
          type: "error",
          message:
            data?.error ||
            data?.message ||
            "Could not send via server mail gateway. Use Copy Email Message or Open Mail App below.",
        });
      }
    } catch (err: any) {
      setEmailStatus({
        type: "error",
        message: err?.message || "Network error while attempting email delivery.",
      });
    } finally {
      setIsSendingEmail(false);
    }
  };

  const visiblePasses =
    activeView === "ticket_1"
      ? [ALBERTO_CEEDEE_PASSES[0]]
      : activeView === "ticket_2"
      ? [ALBERTO_CEEDEE_PASSES[1]]
      : ALBERTO_CEEDEE_PASSES;

  return (
    <div className="vip-invite-print-portal fixed inset-0 z-[130] flex items-center justify-center p-2.5 sm:p-5 md:p-8 bg-black/88 backdrop-blur-xl overflow-y-auto">
      <div className="relative w-full max-w-5xl bg-[#030712] border border-[#C4CED4]/45 rounded-3xl overflow-hidden shadow-[0_32px_100px_rgba(4,30,66,0.75)] flex flex-col max-h-[95vh]">
        {/* Cowboys Navy -> Silver Top Trim */}
        <div
          className="h-1.5 w-full no-print"
          style={{
            background: "linear-gradient(90deg, #041E42 0%, #FFFFFF 50%, #041E42 100%)",
          }}
        />

        {/* Modal Top Header */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-white/10 bg-[#041E42]/65">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#041E42] border border-[#C4CED4]/60 flex items-center justify-center shadow-lg shrink-0">
              <CowboysStarCrestSvg className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#C4CED4]">
                Official VIP Digital Tickets · 2 Passes Issued
              </p>
              <h3 className="text-sm sm:text-base font-bold uppercase tracking-wide text-white truncate">
                {effectiveConfig.customerName} · {effectiveConfig.eventName}
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Desktop View Switcher */}
            <div className="hidden md:flex items-center p-1 bg-[#020B1A] border border-white/15 rounded-xl">
              {(
                [
                  { id: "both" as const, label: "Both Passes (2)" },
                  { id: "ticket_1" as const, label: "Pass 1 · AB01" },
                  { id: "ticket_2" as const, label: "Pass 2 · AB02" },
                  ...(allowAdminControls ? [{ id: "email" as const, label: "Email & Instructions" }] : []),
                ]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveView(tab.id)}
                  className={cn(
                    "px-3 py-1.5 text-xs font-bold uppercase tracking-wider rounded-lg transition-all cursor-pointer whitespace-nowrap",
                    activeView === tab.id
                      ? "bg-white text-[#041E42] shadow"
                      : "text-zinc-300 hover:text-white"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-10 h-10 rounded-xl bg-[#020B1A] hover:bg-zinc-900 border border-white/15 text-zinc-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
              aria-label="Close VIP Tickets Modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Content Canvas */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 md:p-8 space-y-6">
          {/* Mobile View Tabs */}
          <div
            className={cn(
              "no-print md:hidden grid gap-1 p-1 bg-[#020B1A] border border-white/15 rounded-xl",
              allowAdminControls ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3"
            )}
          >
            {(
              [
                { id: "both" as const, label: "Both (2)" },
                { id: "ticket_1" as const, label: "Pass 1" },
                { id: "ticket_2" as const, label: "Pass 2" },
                ...(allowAdminControls ? [{ id: "email" as const, label: "Send Email" }] : []),
              ]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveView(tab.id)}
                className={cn(
                  "py-2 text-[11px] font-bold uppercase tracking-wider rounded-lg transition-all cursor-pointer whitespace-nowrap",
                  activeView === tab.id
                    ? "bg-white text-[#041E42]"
                    : "text-zinc-300 hover:text-white"
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {allowAdminControls && activeView === "email" ? (
            /* EMAIL DISPATCH & INSTRUCTIONS COMPOSER */
            <div className="space-y-6">
              <div className="rounded-2xl bg-[#041E42]/45 border border-[#C4CED4]/35 p-5 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                  <div className="flex items-center gap-3">
                    <Mail className="w-5 h-5 text-[#C4CED4]" />
                    <div>
                      <h4 className="text-base font-bold uppercase tracking-wide text-white">
                        Send Both VIP Tickets &amp; Check-In Instructions
                      </h4>
                      <p className="text-xs text-[#94A3B8]">
                        Delivers Pass 1 ({ALBERTO_CEEDEE_PASSES[0].ticketId}) &amp; Pass 2 (
                        {ALBERTO_CEEDEE_PASSES[1].ticketId}) as high-resolution PNG attachments plus
                        full arrival instructions.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowCustomizeFields((prev) => !prev)}
                    className="px-3 py-2 rounded-xl bg-[#020B1A] hover:bg-zinc-900 border border-white/15 text-xs font-semibold text-[#C4CED4] hover:text-white flex items-center gap-1.5 cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>{showCustomizeFields ? "Hide Ticket Fields" : "Edit Date / Venue"}</span>
                  </button>
                </div>

                {showCustomizeFields && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-[#020B1A]/80 border border-white/10">
                    <label className="space-y-1 text-xs">
                      <span className="font-semibold uppercase tracking-wider text-[#94A3B8]">
                        Customer Name
                      </span>
                      <input
                        type="text"
                        value={config.customerName}
                        onChange={(e) => setConfig((p) => ({ ...p, customerName: e.target.value }))}
                        className="w-full px-3 py-2.5 rounded-xl bg-[#080F22] border border-white/15 text-white text-sm"
                      />
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="font-semibold uppercase tracking-wider text-[#94A3B8]">
                        Event Date
                      </span>
                      <input
                        type="text"
                        value={config.eventDate}
                        onChange={(e) => setConfig((p) => ({ ...p, eventDate: e.target.value }))}
                        className="w-full px-3 py-2.5 rounded-xl bg-[#080F22] border border-white/15 text-white text-sm"
                      />
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="font-semibold uppercase tracking-wider text-[#94A3B8]">
                        Event Time / Check-In
                      </span>
                      <input
                        type="text"
                        value={config.eventTime}
                        onChange={(e) => setConfig((p) => ({ ...p, eventTime: e.target.value }))}
                        className="w-full px-3 py-2.5 rounded-xl bg-[#080F22] border border-white/15 text-white text-sm"
                      />
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="font-semibold uppercase tracking-wider text-[#94A3B8]">
                        Venue
                      </span>
                      <input
                        type="text"
                        value={config.venue}
                        onChange={(e) => setConfig((p) => ({ ...p, venue: e.target.value }))}
                        className="w-full px-3 py-2.5 rounded-xl bg-[#080F22] border border-white/15 text-white text-sm"
                      />
                    </label>
                  </div>
                )}

                <form onSubmit={handleSendEmail} className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <label className="space-y-1.5 text-xs block">
                      <span className="font-bold uppercase tracking-wider text-[#C4CED4]">
                        Customer Email Address <span className="text-rose-400">*</span>
                      </span>
                      <input
                        type="email"
                        required
                        value={recipientEmail}
                        onChange={(e) => setRecipientEmail(e.target.value)}
                        placeholder="e.g. liliana.reyna@example.com"
                        className="w-full px-4 py-3 rounded-xl bg-[#020B1A] border border-[#C4CED4]/35 text-white placeholder:text-zinc-500 text-sm focus:outline-none focus:border-white"
                      />
                    </label>

                    <label className="space-y-1.5 text-xs block">
                      <span className="font-bold uppercase tracking-wider text-[#C4CED4]">
                        Optional Personal Note for Liliana
                      </span>
                      <input
                        type="text"
                        value={config.customNote || ""}
                        onChange={(e) => setConfig((p) => ({ ...p, customNote: e.target.value }))}
                        placeholder="e.g. Gate concierge will meet you at Club Level West"
                        className="w-full px-4 py-3 rounded-xl bg-[#020B1A] border border-white/15 text-white placeholder:text-zinc-500 text-sm focus:outline-none focus:border-white"
                      />
                    </label>
                  </div>

                  {emailStatus && (
                    <div
                      className={cn(
                        "p-4 rounded-xl border text-xs flex items-start gap-2.5 leading-relaxed",
                        emailStatus.type === "success"
                          ? "bg-emerald-950/60 border-emerald-500/40 text-emerald-200"
                          : emailStatus.type === "fallback"
                          ? "bg-amber-950/50 border-amber-400/40 text-amber-100"
                          : "bg-rose-950/60 border-rose-500/40 text-rose-200"
                      )}
                    >
                      {emailStatus.type === "success" ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                      )}
                      <span>{emailStatus.message}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="submit"
                      disabled={isSendingEmail}
                      className="min-h-[46px] px-6 py-3 rounded-xl bg-white hover:bg-[#E2E8F0] text-[#041E42] font-extrabold uppercase text-xs tracking-wider flex items-center gap-2 transition-all cursor-pointer shadow-lg disabled:opacity-60"
                    >
                      <Send className="w-4 h-4" />
                      <span>
                        {isSendingEmail
                          ? "Attaching PNGs & Sending..."
                          : "Send Both Tickets + Instructions Now"}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handleSaveLookupEmail}
                      disabled={isSavingRecord}
                      className="min-h-[46px] px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold uppercase text-xs tracking-wider flex items-center gap-2 transition-all cursor-pointer disabled:opacity-60"
                    >
                      <Check className="w-4 h-4" />
                      <span>
                        {isSavingRecord ? "Saving..." : "Save Email for Ticket Lookup"}
                      </span>
                    </button>

                    <a
                      href={emailBundle.mailtoUrl}
                      className="min-h-[46px] px-5 py-3 rounded-xl bg-[#041E42] hover:bg-[#072A5E] border border-[#C4CED4]/45 text-white font-bold uppercase text-xs tracking-wider inline-flex items-center gap-2 transition-all"
                    >
                      <ExternalLink className="w-4 h-4 text-[#C4CED4]" />
                      <span>Open in Mail App</span>
                    </a>

                    <button
                      type="button"
                      onClick={() => handleCopy(emailBundle.textBody, "emailText")}
                      className="min-h-[46px] px-4 py-3 rounded-xl bg-[#020B1A] hover:bg-zinc-900 border border-white/15 text-zinc-200 hover:text-white font-bold uppercase text-xs tracking-wider inline-flex items-center gap-2 transition-all cursor-pointer"
                    >
                      {copiedKey === "emailText" ? (
                        <Check className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <Copy className="w-4 h-4 text-[#C4CED4]" />
                      )}
                      <span>
                        {copiedKey === "emailText" ? "Email Text Copied" : "Copy Email Text"}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCopy(emailBundle.htmlBody, "emailHtml")}
                      className="min-h-[46px] px-4 py-3 rounded-xl bg-[#020B1A] hover:bg-zinc-900 border border-white/15 text-zinc-200 hover:text-white font-bold uppercase text-xs tracking-wider inline-flex items-center gap-2 transition-all cursor-pointer"
                    >
                      {copiedKey === "emailHtml" ? (
                        <Check className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <Copy className="w-4 h-4 text-[#C4CED4]" />
                      )}
                      <span>
                        {copiedKey === "emailHtml" ? "HTML Copied" : "Copy Rich HTML Email"}
                      </span>
                    </button>
                  </div>
                </form>
              </div>

              {/* Preview of Email Body & Instructions */}
              <div className="rounded-2xl bg-[#020B1A] border border-white/10 p-5 space-y-3">
                <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#C4CED4]">
                    Email Message &amp; Instructions Preview
                  </span>
                  <span className="text-[11px] font-mono text-zinc-400 truncate max-w-md">
                    Link: {emailBundle.directPassUrl}
                  </span>
                </div>
                <pre className="whitespace-pre-wrap font-sans text-xs text-zinc-300 leading-relaxed max-h-72 overflow-y-auto custom-scrollbar">
                  {emailBundle.textBody}
                </pre>
              </div>
            </div>
          ) : (
            /* TICKETS + ARRIVAL INSTRUCTIONS DISPLAY */
            <>
              <div className="space-y-6">
                {visiblePasses.map((pass) => (
                  <CeeDeeVipTicketCard
                    key={pass.ticketId}
                    pass={pass}
                    config={effectiveConfig}
                    origin={origin}
                  />
                ))}
              </div>

              {/* Arrival, Check-In & Event Instructions */}
              <div className="rounded-2xl bg-[#041E42]/35 border border-[#C4CED4]/30 p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                  <div className="flex items-center gap-2.5">
                    <ShieldCheck className="w-5 h-5 text-[#C4CED4]" />
                    <h4 className="text-sm sm:text-base font-bold uppercase tracking-wider text-white">
                      Event Check-In &amp; Arrival Instructions (2 Passes)
                    </h4>
                  </div>
                  <span className="text-xs font-mono text-[#C4CED4]">
                    {ALBERTO_CEEDEE_PASSES[0].ticketId} · {ALBERTO_CEEDEE_PASSES[1].ticketId}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {ALBERTO_VIP_INSTRUCTIONS.map((inst, idx) => (
                    <div
                      key={inst.title}
                      className="p-3.5 rounded-xl bg-[#020B1A]/80 border border-white/10 space-y-1"
                    >
                      <p className="text-xs font-bold uppercase tracking-wide text-white">
                        {idx + 1}. {inst.title}
                      </p>
                      <p className="text-xs text-[#CBD5E1] leading-relaxed">{inst.detail}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Action Toolbar */}
              <div
                className={cn(
                  "no-print grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1",
                  allowAdminControls ? "lg:grid-cols-5" : "lg:grid-cols-4"
                )}
              >
                <button
                  type="button"
                  onClick={() => handleDownloadPng("both")}
                  disabled={isExportingPng !== null}
                  className="min-h-[44px] py-3 px-4 rounded-xl bg-white hover:bg-[#E2E8F0] text-[#041E42] font-extrabold uppercase text-xs tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer shadow-lg disabled:opacity-60"
                >
                  <Download className="w-4 h-4" />
                  <span>
                    {isExportingPng === "both" ? "Rendering..." : "Download Both (PNG)"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleDownloadPng("ticket_1")}
                  disabled={isExportingPng !== null}
                  className="min-h-[44px] py-3 px-3 rounded-xl bg-[#041E42] hover:bg-[#072A5E] border border-[#C4CED4]/50 text-white font-bold uppercase text-xs tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-60"
                >
                  <Ticket className="w-4 h-4 text-[#C4CED4]" />
                  <span>{isExportingPng === "ticket_1" ? "..." : "Pass 1 (PNG)"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleDownloadPng("ticket_2")}
                  disabled={isExportingPng !== null}
                  className="min-h-[44px] py-3 px-3 rounded-xl bg-[#041E42] hover:bg-[#072A5E] border border-[#C4CED4]/50 text-white font-bold uppercase text-xs tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-60"
                >
                  <Ticket className="w-4 h-4 text-[#C4CED4]" />
                  <span>{isExportingPng === "ticket_2" ? "..." : "Pass 2 (PNG)"}</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  disabled={isExportingPdf}
                  className="min-h-[44px] py-3 px-3 rounded-xl bg-[#080F22] hover:bg-zinc-900 border border-[#C4CED4]/35 text-white font-bold uppercase text-xs tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-60"
                >
                  <Download className="w-4 h-4 text-[#C4CED4]" />
                  <span>{isExportingPdf ? "Building..." : "2-Ticket PDF"}</span>
                </button>

                {allowAdminControls && (
                  <button
                    type="button"
                    onClick={() => setActiveView("email")}
                    className="min-h-[44px] py-3 px-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold uppercase text-xs tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-lg"
                  >
                    <Mail className="w-4 h-4" />
                    <span>Email + Instructions</span>
                  </button>
                )}
              </div>

              <div className="no-print flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-zinc-400">
                {allowAdminControls ? (
                  <button
                    type="button"
                    onClick={() => handleCopy(emailBundle.directPassUrl, "directUrl")}
                    className="inline-flex items-center gap-1.5 text-[#C4CED4] hover:text-white font-semibold cursor-pointer"
                  >
                    {copiedKey === "directUrl" ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {copiedKey === "directUrl"
                        ? "Direct Pass Link Copied!"
                        : "Copy Direct Ticket Link (/?vipInvite=liliana_reyna)"}
                    </span>
                  </button>
                ) : (
                  <span className="text-[11px] text-[#94A3B8]">
                    Present your QR pass &amp; matching photo ID at AT&amp;T Stadium VIP Check-In.
                  </span>
                )}

                <button
                  type="button"
                  onClick={handlePrint}
                  className="inline-flex items-center gap-1.5 text-[#C4CED4] hover:text-white font-semibold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Tickets &amp; Instructions</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
