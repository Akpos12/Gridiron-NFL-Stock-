import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Mail,
  MessageCircle,
  Minus,
  Plus,
  Ticket,
} from "lucide-react";
import { cn } from "../../lib/utils";
import {
  WHATSAPP_TICKET_URL,
  buildWhatsAppTicketMessage,
  recordWhatsAppTicketRequest,
} from "../../services/paymentControlService";

export interface CeeDeeCardPaymentBoxProps {
  className?: string;
  compact?: boolean;
  amountUsd?: number;
  includeJersey?: boolean;
  referenceId?: string;
  label?: string;
  subtitle?: string;
  ticketTitle?: string;
  initialGmail?: string;
  initialQuantity?: number;
  onProceed?: () => void;
  onGmailChange?: (gmail: string) => void;
  onQuantityChange?: (qty: number) => void;
}

export const WhatsAppTicketRedirectBox: React.FC<CeeDeeCardPaymentBoxProps> = ({
  className,
  compact = false,
  amountUsd,
  includeJersey = false,
  referenceId,
  label,
  subtitle,
  ticketTitle,
  initialGmail,
  initialQuantity = 1,
  onProceed,
  onGmailChange,
  onQuantityChange,
}) => {
  const [gmail, setGmail] = useState<string>(() => {
    if (initialGmail) return initialGmail;
    try {
      return localStorage.getItem("nfl_guest_buyer_email") || "";
    } catch {
      return "";
    }
  });
  const [quantity, setQuantity] = useState<number>(() =>
    Math.max(1, Math.min(20, Math.round(Number(initialQuantity) || 1)))
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [redirectInfo, setRedirectInfo] = useState<{
    url: string;
    message: string;
    gmail: string;
    quantity: number;
  } | null>(null);
  const [copiedForm, setCopiedForm] = useState(false);
  const whatsappAnchorRef = useRef<HTMLAnchorElement | null>(null);

  useEffect(() => {
    if (initialGmail !== undefined && initialGmail !== gmail && initialGmail.trim()) {
      setGmail(initialGmail);
    }
  }, [initialGmail]);

  useEffect(() => {
    if (typeof initialQuantity === "number" && initialQuantity >= 1) {
      setQuantity(Math.max(1, Math.min(20, Math.round(initialQuantity))));
    }
  }, [initialQuantity]);

  const resolvedUnitPrice =
    typeof amountUsd === "number" && amountUsd > 0
      ? amountUsd
      : includeJersey
      ? 350
      : 100;

  const isJerseyOption = Boolean(
    includeJersey || Math.round(resolvedUnitPrice) === 350 || Math.round(resolvedUnitPrice) === 250
  );

  const resolvedTicketLabel =
    ticketTitle ||
    (isJerseyOption
      ? "CeeDee Lamb Public Meet & Greet + Signed #88 Jersey"
      : "CeeDee Lamb Public Meet & Greet (Dec 26 · AT&T Stadium)");

  const resolvedSubtitle =
    subtitle ||
    `${resolvedTicketLabel}${resolvedUnitPrice > 0 ? ` · $${resolvedUnitPrice.toLocaleString()} per ticket` : ""}`;

  const totalAmount = resolvedUnitPrice * quantity;

  const handleQuantityUpdate = (nextVal: number) => {
    const clamped = Math.max(1, Math.min(20, Math.round(nextVal) || 1));
    setQuantity(clamped);
    setErrorMsg(null);
    onQuantityChange?.(clamped);
  };

  const handleGmailUpdate = (val: string) => {
    setGmail(val);
    setErrorMsg(null);
    onGmailChange?.(val);
  };

  const validateAndPrepare = (): boolean => {
    const cleanGmail = gmail.trim();
    const isValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanGmail);
    if (!isValidEmail) {
      setErrorMsg("Please enter your Gmail address (e.g. yourname@gmail.com) before continuing.");
      return false;
    }

    if (!Number.isFinite(quantity) || quantity < 1) {
      setErrorMsg("Please enter the number of tickets you want to buy (at least 1).");
      return false;
    }

    const message = buildWhatsAppTicketMessage({
      gmail: cleanGmail,
      quantity,
      ticketLabel: resolvedTicketLabel,
      unitPrice: resolvedUnitPrice,
      referenceId,
    });

    try {
      navigator.clipboard?.writeText(message).catch(() => {});
    } catch {
      // ignore clipboard restrictions
    }

    void recordWhatsAppTicketRequest({
      gmail: cleanGmail,
      quantity,
      ticketLabel: resolvedTicketLabel,
      unitPrice: resolvedUnitPrice,
      referenceId,
    });

    onProceed?.();
    setRedirectInfo({
      url: WHATSAPP_TICKET_URL,
      message,
      gmail: cleanGmail,
      quantity,
    });
    return true;
  };

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!validateAndPrepare()) {
      e.preventDefault();
    }
  };

  const handleEnterTrigger = () => {
    whatsappAnchorRef.current?.click();
  };

  const handleCopyMessage = () => {
    if (!redirectInfo) return;
    try {
      navigator.clipboard?.writeText(redirectInfo.message);
      setCopiedForm(true);
      setTimeout(() => setCopiedForm(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div
      className={cn(
        "rounded-2xl bg-[#080F22] border border-white/[0.12] text-white shadow-xl",
        compact ? "p-4 space-y-3" : "p-5 sm:p-6 space-y-4",
        className
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 flex items-center justify-center shrink-0 mt-0.5">
            <MessageCircle className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-[12px] font-semibold uppercase tracking-wider text-emerald-300">
              NFL Gridiron Company · Official WhatsApp
            </p>
            <p className="text-xs sm:text-sm text-[#CBD5E1] mt-0.5 leading-snug">
              {resolvedSubtitle}
            </p>
          </div>
        </div>

        {referenceId && (
          <span className="text-[11px] font-mono text-[#94A3B8] shrink-0">
            Ref: <strong className="text-white select-all">{referenceId}</strong>
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
        {/* Gmail Input */}
        <div className="sm:col-span-7 space-y-1.5">
          <label
            htmlFor={`wa-gmail-${referenceId || "default"}`}
            className="text-xs font-semibold text-white flex items-center gap-1.5"
          >
            <Mail className="w-3.5 h-3.5 text-[#60A5FA]" />
            <span>Your Gmail Address *</span>
          </label>
          <input
            id={`wa-gmail-${referenceId || "default"}`}
            type="email"
            required
            autoComplete="email"
            placeholder="yourname@gmail.com"
            value={gmail}
            onChange={(e) => handleGmailUpdate(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleEnterTrigger();
              }
            }}
            className="w-full min-h-[46px] bg-[#040711] border border-white/[0.12] focus:border-[#2563EB] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-[#94A3B8]/60 focus:outline-none"
          />
        </div>

        {/* Number of Tickets Input */}
        <div className="sm:col-span-5 space-y-1.5">
          <label
            htmlFor={`wa-qty-${referenceId || "default"}`}
            className="text-xs font-semibold text-white flex items-center gap-1.5"
          >
            <Ticket className="w-3.5 h-3.5 text-[#60A5FA]" />
            <span>Number of Tickets *</span>
          </label>
          <div className="flex items-center min-h-[46px] bg-[#040711] border border-white/[0.12] rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => handleQuantityUpdate(quantity - 1)}
              aria-label="Decrease number of tickets"
              className="w-11 h-[46px] flex items-center justify-center text-white hover:bg-white/[0.08] transition-colors cursor-pointer shrink-0"
            >
              <Minus className="w-4 h-4" />
            </button>
            <input
              id={`wa-qty-${referenceId || "default"}`}
              type="number"
              min={1}
              max={20}
              value={quantity}
              onChange={(e) => handleQuantityUpdate(Number(e.target.value))}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleEnterTrigger();
                }
              }}
              className="w-full bg-transparent text-center font-mono font-bold text-sm text-white focus:outline-none tabular-nums"
            />
            <button
              type="button"
              onClick={() => handleQuantityUpdate(quantity + 1)}
              aria-label="Increase number of tickets"
              className="w-11 h-[46px] flex items-center justify-center text-white hover:bg-white/[0.08] transition-colors cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {resolvedUnitPrice > 0 && (
        <div className="flex items-center justify-between text-xs text-[#94A3B8] pt-0.5 px-1">
          <span>
            {quantity} {quantity === 1 ? "ticket" : "tickets"} × ${resolvedUnitPrice.toLocaleString()}
          </span>
          <span className="font-mono font-bold text-white text-sm tabular-nums">
            Total: ${totalAmount.toLocaleString()} USD
          </span>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center gap-2 text-xs font-semibold text-rose-200 bg-rose-500/15 border border-rose-500/35 rounded-xl px-3 py-2.5">
          <AlertCircle className="w-4 h-4 text-rose-300 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <a
        ref={whatsappAnchorRef}
        href={WHATSAPP_TICKET_URL}
        target="_blank"
        rel="noopener noreferrer"
        onClick={handleLinkClick}
        className={cn(
          "w-full rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] text-black font-bold inline-flex items-center justify-center gap-2 shadow-lg transition-all cursor-pointer",
          compact ? "min-h-[46px] px-4 py-2.5 text-sm" : "min-h-[50px] px-5 py-3 text-sm sm:text-[15px]"
        )}
      >
        <MessageCircle className="w-4 h-4 shrink-0" />
        <span>{label || "Continue to WhatsApp"}</span>
        <ArrowRight className="w-4 h-4 shrink-0" />
      </a>

      {redirectInfo && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-400/35 space-y-3 text-xs">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
            <div className="space-y-2 flex-1 min-w-0">
              <div className="flex items-center gap-2 text-emerald-300 font-semibold">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  Form copied &amp; redirecting to NFL Gridiron Company WhatsApp ({redirectInfo.quantity}{" "}
                  {redirectInfo.quantity === 1 ? "ticket" : "tickets"})
                </span>
              </div>
              <pre className="p-2.5 rounded-lg bg-[#040711] border border-white/10 text-[11px] font-mono text-[#CBD5E1] whitespace-pre-wrap break-words">
                {redirectInfo.message}
              </pre>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={WHATSAPP_TICKET_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[40px] px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black font-semibold text-xs inline-flex items-center gap-1.5"
                >
                  <span>Open WhatsApp Chat</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  onClick={handleCopyMessage}
                  className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[#040711] hover:bg-white/10 border border-white/15 text-white font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedForm ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedForm ? "Copied Form" : "Copy Form Details"}</span>
                </button>
              </div>
            </div>

            <div className="shrink-0 flex flex-col items-center gap-1 bg-white rounded-xl p-2 border border-white/20 self-start sm:self-center">
              <img
                src="/assets/aistudio/image_ab487a91.png"
                alt="NFL Gridiron Company WhatsApp Business QR Code"
                className="w-24 h-24 object-contain"
                referrerPolicy="no-referrer"
              />
              <span className="text-[10px] font-semibold text-zinc-800">
                Scan on phone
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const CeeDeeCardPaymentBox = WhatsAppTicketRedirectBox;
