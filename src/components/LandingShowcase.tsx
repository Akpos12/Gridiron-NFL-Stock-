import React, { useEffect, useState } from "react";
import { motion } from "motion/react";
import { AlertCircle, ArrowRight, Check, CheckCircle2, Clock, Download, Lock, Search, ShieldCheck } from "lucide-react";
import { NFL_TEAMS, getLogoUrl } from "../constants";
import { SupportTrustSection } from "./SupportTrustSection";
import { CHARITY_ALLOCATION, GridironBrandMark } from "./common/GridironBrandMark";
import { CeeDeeLiveAvailabilityBar } from "./common/CeeDeeLiveAvailabilityBar";
import {
  ConvergeItem,
  EDITORIAL_EASE,
  HeroPhotoStage,
  KineticHeadline,
  KineticSectionTitle,
} from "./common/KineticMotion";
import type { LegalTabId } from "./LegalPoliciesModal";
import { PaymentsUnavailableNotice } from "./common/PaymentsUnavailableNotice";
import {
  CHECKOUT_PAUSED,
  CEEDEE_CARD_CHECKOUT_URL,
  CEEDEE_JERSEY_CHECKOUT_URL,
  CEEDEE_NO_TICKETS_NOTICE,
  PAYMENTS_UNAVAILABLE_NOTICE,
  createOrUpdatePaymentSession,
  findCustomerInquirySessions,
  getSavedGuestSessions,
  PaymentMethodType,
  PaymentSession,
  SAVED_SESSIONS_EVENT,
  submitCustomerPayment,
  subscribeToPaymentSession,
} from "../services/paymentControlService";

export interface PlayerInquiryPrefill {
  playerName?: string;
  teamId?: string;
  objective?: string;
  fullName?: string;
  email?: string;
  messagingPlatform?: "whatsapp" | "zangi" | "telegram";
  messagingDetails?: string;
  skipToPayment?: boolean;
  resumeSessionId?: string;
  resumePaymentMethod?: PaymentMethodType;
  initialMode?: "new" | "check_existing";
}

const CUSTOM_INQUIRY_QUICK_STARS: Array<{ name: string; teamId: string }> = [
  { name: "CeeDee Lamb", teamId: "DAL" },
  { name: "Justin Jefferson", teamId: "MIN" },
  { name: "Patrick Mahomes", teamId: "KC" },
  { name: "Josh Allen", teamId: "BUF" },
  { name: "Lamar Jackson", teamId: "BAL" },
  { name: "Ja'Marr Chase", teamId: "CIN" },
];

const FOUR_DAY_WINDOW_MS = 4 * 24 * 60 * 60 * 1000;
const FOUR_DAY_PRICE_DROP_END_MS = Date.UTC(2026, 11, 20, 0, 55, 0);
const FOUR_DAY_OFFER_STORAGE_KEY = "nfl_ceedee_4day_offer_end_ms";

function resolveFourDayOfferTargetMs(): number {
  const now = Date.now();
  // Use the canonical UTC deadline when client clock is in the live launch window;
  // fallback to a persisted 4-day browser window if client clock is earlier.
  if (now >= Date.UTC(2026, 11, 16, 0, 0, 0)) {
    return FOUR_DAY_PRICE_DROP_END_MS;
  }
  try {
    const stored = Number(localStorage.getItem(FOUR_DAY_OFFER_STORAGE_KEY));
    if (Number.isFinite(stored) && stored > now && stored <= now + FOUR_DAY_WINDOW_MS + 60_000) {
      return stored;
    }
    const nextTarget = now + FOUR_DAY_WINDOW_MS;
    localStorage.setItem(FOUR_DAY_OFFER_STORAGE_KEY, String(nextTarget));
    return nextTarget;
  } catch {
    return now + FOUR_DAY_WINDOW_MS;
  }
}

function formatPriceRevertCountdown(targetMs: number, nowMs: number) {
  const remaining = Math.max(0, targetMs - nowMs);
  const totalSec = Math.floor(remaining / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  const pad2 = (n: number) => String(n).padStart(2, "0");
  return {
    expired: remaining <= 0,
    formatted: `${days}d ${pad2(hours)}h ${pad2(minutes)}m ${pad2(seconds)}s`,
  };
}

const CUSTOM_INQUIRY_OBJECTIVES = [
  "Public Meet & Greet — December 26th ($100 · reg. $200)",
  "1-on-1 Private Encounter & Photo Op",
  "Autograph & Certified Memorabilia",
  "VIP Game Day Sideline & Tunnel Pass",
  "Custom Video Shoutout / Cameo",
  "Live Podcast or Studio Guest Appearance",
];

interface RosterStripItem {
  id: string;
  name: string;
  teamId: string;
  teamName: string;
  description: string;
  imageUrl: string;
}

const OTHER_PLAYERS_ROSTER: RosterStripItem[] = [
  {
    id: "star-jefferson",
    name: "Justin Jefferson",
    teamId: "MIN",
    teamName: "Minnesota Vikings",
    description: "VIP meet & greet with signed football and club room Q&A.",
    imageUrl: "/postimages/1ef0abb32f5e7cb84b338bbb020c200cjetas.jpg",
  },
  {
    id: "star-mahomes",
    name: "Patrick Mahomes",
    teamId: "KC",
    teamName: "Kansas City Chiefs",
    description: "Private quarterback meet & greet with signed memorabilia.",
    imageUrl: "/postimages/f2318507a5fadb58268812cf8e9a3510.jpg",
  },
  {
    id: "star-jaylen-waddle",
    name: "Jaylen Waddle",
    teamId: "DEN",
    teamName: "Denver Broncos",
    description: "Season 2026 private meet & greet and hospitality access.",
    imageUrl: "/assets/aistudio/IMG_1602_16c645b7.webp",
  },
  {
    id: "star-purdy",
    name: "Brock Purdy",
    teamId: "SF",
    teamName: "San Francisco 49ers",
    description: "Private sideline photo session and signed jersey or ball.",
    imageUrl: "/postimages/download-(4).jpg",
  },
  {
    id: "star-nix",
    name: "Bo Nix",
    teamId: "DEN",
    teamName: "Denver Broncos",
    description: "Private encounter, autographed gear, and studio option.",
    imageUrl: "/postimages/IMG-0622.jpg",
  },
  {
    id: "star-pitre",
    name: "Jalen Pitre",
    teamId: "HOU",
    teamName: "Houston Texans",
    description: "One-on-one sideline credential and private photo session.",
    imageUrl: "/postimages/IMG-0781.webp",
  },
];

interface LandingShowcaseProps {
  shopItems: Array<{ id: string; name: string; price: number; seatDetail?: string; description: string; image: string }>;
  onExploreExperiences: () => void;
  onDiscoverGameDay: () => void;
  onOpenTrackInquiry: () => void;
  onSelectExperience: (targetId: string) => void;
  onOpenPlayerInquiry: (prefill?: PlayerInquiryPrefill) => void;
  onOpenCustomerCare: () => void;
  onOpenTicketCheck: () => void;
  onOpenSignIn: () => void;
  onOpenLegalModal: (tab: LegalTabId) => void;
  onNavigateToCharity?: () => void;
}

const PRIMARY_BTN_CLASS =
  "group/btn relative overflow-hidden min-h-[48px] w-full sm:w-auto px-6 py-3 rounded-[12px] bg-[#2563EB] hover:bg-[#1D4ED8] active:scale-[0.98] text-white font-semibold text-[15px] leading-none transition-all duration-150 inline-flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 focus-visible:ring-offset-[#040711]";

const TIER_BTN_CLASS =
  "group/btn relative overflow-hidden min-h-[48px] w-full px-5 py-3 rounded-[12px] bg-[#2563EB] hover:bg-[#1D4ED8] active:scale-[0.98] text-white font-semibold text-[15px] leading-none transition-all duration-150 inline-flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 focus-visible:ring-offset-[#080F22]";

export const LandingShowcase: React.FC<LandingShowcaseProps> = ({
  shopItems,
  onDiscoverGameDay,
  onOpenTrackInquiry,
  onOpenPlayerInquiry,
  onOpenCustomerCare,
  onOpenTicketCheck,
  onOpenLegalModal,
  onNavigateToCharity,
}) => {
  // $50 Meet & Greet Enquiry Form State (preserved)
  const [cardMode, setCardMode] = useState<"new" | "check_existing">("new");
  const [inquiryPlayer, setInquiryPlayer] = useState("");
  const [inquiryTeamId, setInquiryTeamId] = useState("DAL");
  const [inquiryObjective, setInquiryObjective] = useState(CUSTOM_INQUIRY_OBJECTIVES[0]);
  const [inquiryName, setInquiryName] = useState(() => localStorage.getItem("nfl_guest_sender_name") || "");
  const [inquiryEmail, setInquiryEmail] = useState(() => localStorage.getItem("nfl_guest_buyer_email") || "");
  const [inquiryPlatform, setInquiryPlatform] = useState<"whatsapp" | "telegram">("whatsapp");
  const [inquiryHandle, setInquiryHandle] = useState("");
  const [inquiryError, setInquiryError] = useState<string | null>(null);

  const [matchedSessions, setMatchedSessions] = useState<PaymentSession[]>([]);
  const [dismissedAutoResume, setDismissedAutoResume] = useState(false);
  const [lookupQuery, setLookupQuery] = useState(
    () => localStorage.getItem("nfl_guest_buyer_email") || localStorage.getItem("nfl_guest_sender_name") || ""
  );
  const [lookupResults, setLookupResults] = useState<PaymentSession[]>([]);
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [hasSearchedLookup, setHasSearchedLookup] = useState(false);
  const [savedSessions, setSavedSessions] = useState(() => getSavedGuestSessions());
  const [copiedSessionKey, setCopiedSessionKey] = useState<string | null>(null);
  const [offerTargetMs] = useState<number>(() => resolveFourDayOfferTargetMs());
  const [offerNowMs, setOfferNowMs] = useState<number>(() => Date.now());

  // Selar Checkout Pickup Companion & Live Payment-Received Tracker
  const [selarStartedTier, setSelarStartedTier] = useState<{
    tier: "standard" | "jersey";
    amount: number;
    label: string;
  } | null>(null);
  const [pickupName, setPickupName] = useState(() => localStorage.getItem("nfl_guest_sender_name") || "");
  const [pickupEmail, setPickupEmail] = useState(() => localStorage.getItem("nfl_guest_buyer_email") || "");
  const [liveSelarSessionId, setLiveSelarSessionId] = useState<string>(() => {
    try {
      return localStorage.getItem("nfl_ceedee_selar_session_id") || "";
    } catch {
      return "";
    }
  });
  const [liveSelarSession, setLiveSelarSession] = useState<PaymentSession | null>(null);
  const [isConfirmingSelarSent, setIsConfirmingSelarSent] = useState(false);
  const [pickupError, setPickupError] = useState<string | null>(null);

  useEffect(() => {
    if (!liveSelarSessionId) return;
    const unsub = subscribeToPaymentSession(liveSelarSessionId, (sess) => {
      if (!sess) return;
      setLiveSelarSession(sess);
    });
    return () => unsub();
  }, [liveSelarSessionId]);

  const handleTrackSelarStart = (tier: "standard" | "jersey", amount: number, label: string) => {
    if (inquiryName.trim()) {
      localStorage.setItem("nfl_guest_sender_name", inquiryName.trim());
      if (!pickupName) setPickupName(inquiryName.trim());
    }
    if (inquiryEmail.trim()) {
      localStorage.setItem("nfl_guest_buyer_email", inquiryEmail.trim());
      if (!pickupEmail) setPickupEmail(inquiryEmail.trim());
    }
    setSelarStartedTier({ tier, amount, label });
    setPickupError(null);
  };

  const handleSubmitSelarPickupConfirmation = async (e: React.FormEvent) => {
    e.preventDefault();
    setPickupError(null);
    const cleanName = pickupName.trim();
    const cleanEmail = pickupEmail.trim();
    if (!cleanName || !cleanEmail.includes("@")) {
      setPickupError("Please enter your full name and the email you used at checkout.");
      return;
    }

    try {
      localStorage.setItem("nfl_guest_sender_name", cleanName);
      localStorage.setItem("nfl_guest_buyer_email", cleanEmail);
    } catch {}

    setIsConfirmingSelarSent(true);
    try {
      const amount = selarStartedTier?.amount ?? 100;
      const isJersey = selarStartedTier?.tier === "jersey" || amount >= 350;
      const itemTitle = isJersey
        ? "CeeDee Lamb Public Meet & Greet + Signed #88 Jersey"
        : "CeeDee Lamb Public Meet & Greet · VIP Access";

      const targetSessionId =
        liveSelarSessionId ||
        `PAY-CD-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;

      const createdSessionId = await createOrUpdatePaymentSession({
        id: targetSessionId,
        orderId: targetSessionId,
        customerName: cleanName,
        customerEmail: cleanEmail,
        itemType: "ticket",
        itemTitle,
        amount,
        paymentMethod: "card",
        venue: "AT&T Stadium · Club Level, Arlington, TX",
      });

      try {
        localStorage.setItem("nfl_ceedee_selar_session_id", createdSessionId);
      } catch {}
      setLiveSelarSessionId(createdSessionId);

      await submitCustomerPayment(
        createdSessionId,
        `CARD-${isJersey ? "350" : "100"}-${cleanName.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8) || "GUEST"}`,
        undefined,
        undefined,
        {
          orderId: createdSessionId,
          customerName: cleanName,
          customerEmail: cleanEmail,
          itemTitle,
          itemType: "ticket",
          amount,
          paymentMethod: "card",
        }
      );
    } catch (err: any) {
      setPickupError(err?.message || "Could not link your confirmation right now. Please click Download Pass to check manually.");
    } finally {
      setIsConfirmingSelarSent(false);
    }
  };

  useEffect(() => {
    const interval = window.setInterval(() => {
      setOfferNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    const syncSaved = () => setSavedSessions(getSavedGuestSessions());
    window.addEventListener(SAVED_SESSIONS_EVENT, syncSaved);
    return () => window.removeEventListener(SAVED_SESSIONS_EVENT, syncSaved);
  }, []);

  useEffect(() => {
    const emailClean = inquiryEmail.trim();
    const nameClean = inquiryName.trim();
    if (!emailClean.includes("@") && nameClean.length < 2) {
      setMatchedSessions([]);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const found = await findCustomerInquirySessions({
          email: emailClean,
          name: nameClean,
        });
        if (!cancelled) {
          setMatchedSessions(found.filter((s) => s.status !== "completed"));
        }
      } catch {
        // silent fallback
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [inquiryEmail, inquiryName]);

  const handleRunLookup = async (overrideQuery?: string) => {
    const q = (overrideQuery ?? lookupQuery).trim();
    if (!q) return;
    setIsLookingUp(true);
    setHasSearchedLookup(true);
    try {
      const results = await findCustomerInquirySessions({
        email: q.includes("@") ? q : undefined,
        name: !q.includes("@") && !q.toUpperCase().startsWith("INQ-") && !q.toUpperCase().startsWith("PAY-") ? q : undefined,
        sessionId: q.toUpperCase().startsWith("INQ-") || q.toUpperCase().startsWith("PAY-") ? q.toUpperCase() : undefined,
      });
      setLookupResults(results);
    } finally {
      setIsLookingUp(false);
    }
  };

  const handleResumeSession = (s: {
    id: string;
    itemTitle?: string;
    customerName?: string;
    customerEmail?: string;
    customerPhone?: string;
    paymentMethod?: string;
  }) => {
    const cleanedPlayer = (s.itemTitle || "")
      .replace(/^Player Inquiry:\s*/i, "")
      .replace(/\s*\([A-Z]{2,3}\)\s*$/i, "")
      .trim();
    const resumeMethod: PaymentMethodType = "cashapp";
    onOpenPlayerInquiry({
      playerName: cleanedPlayer || inquiryPlayer.trim() || undefined,
      teamId: inquiryTeamId,
      fullName: s.customerName || inquiryName.trim() || undefined,
      email: s.customerEmail || inquiryEmail.trim() || undefined,
      messagingPlatform: inquiryPlatform,
      messagingDetails: s.customerPhone || inquiryHandle.trim() || undefined,
      skipToPayment: true,
      resumeSessionId: s.id,
      resumePaymentMethod: resumeMethod,
      initialMode: "new",
    });
  };

  const handleCopyValue = (val: string, key: string) => {
    navigator.clipboard.writeText(val);
    setCopiedSessionKey(key);
    setTimeout(() => setCopiedSessionKey(null), 1800);
  };

  const handleCustomInquirySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setInquiryError(null);

    if (CHECKOUT_PAUSED) {
      setInquiryError(PAYMENTS_UNAVAILABLE_NOTICE);
      return;
    }

    const trimmedPlayer = inquiryPlayer.trim();
    const trimmedName = inquiryName.trim();
    const trimmedEmail = inquiryEmail.trim();
    const trimmedHandle = inquiryHandle.trim();

    if (trimmedName) localStorage.setItem("nfl_guest_sender_name", trimmedName);
    if (trimmedEmail) localStorage.setItem("nfl_guest_buyer_email", trimmedEmail);

    if (!dismissedAutoResume && matchedSessions.length > 0) {
      const top = matchedSessions[0];
      if (top.status === "details_provided" || top.status === "awaiting_admin_details") {
        handleResumeSession(top);
        return;
      }
    }

    if (!trimmedPlayer) {
      setInquiryError("Please enter or tap your favorite NFL player name to continue.");
      return;
    }

    if (trimmedEmail && !trimmedEmail.includes("@")) {
      setInquiryError("Please enter a valid email address for booking confirmation.");
      return;
    }

    const hasCompleteContact =
      trimmedName.length > 0 &&
      trimmedEmail.includes("@") &&
      trimmedHandle.length > 0;

    onOpenPlayerInquiry({
      playerName: trimmedPlayer,
      teamId: inquiryTeamId,
      objective: inquiryObjective,
      fullName: trimmedName || undefined,
      email: trimmedEmail || undefined,
      messagingPlatform: inquiryPlatform,
      messagingDetails: trimmedHandle || undefined,
      skipToPayment: hasCompleteContact,
    });
  };

  const selectedInquiryTeam = NFL_TEAMS.find((t) => t.id === inquiryTeamId) || NFL_TEAMS[0];
  const isQuickPublicCeeDee =
    inquiryPlayer.trim().toLowerCase().includes("ceedee") &&
    inquiryObjective.toLowerCase().includes("public meet");
  const priceCountdown = formatPriceRevertCountdown(offerTargetMs, offerNowMs);

  const arenaShopStripItems = shopItems.slice(0, 3);

  return (
    <div className="relative flex-1 bg-[#040711] text-white font-normal overflow-x-hidden">
      {/* Subtle atmospheric stadium radial lighting (pure navy & cobalt depth) */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden z-0">
        <div className="stadium-ambient-glow absolute -top-40 right-[-10%] w-[640px] h-[640px] rounded-full bg-[radial-gradient(circle,rgba(37,99,235,0.12)_0%,transparent_65%)]" />
        <div className="stadium-ambient-glow absolute top-[35%] -left-48 w-[520px] h-[520px] rounded-full bg-[radial-gradient(circle,rgba(30,64,175,0.08)_0%,transparent_68%)]" />
      </div>

      <main className="relative z-10 max-w-[1140px] mx-auto px-6 py-12 md:py-20 space-y-16 md:space-y-24">
        {/* 1. HERO */}
        <section id="ceedee-public-spotlight" className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-7 space-y-6">
              <div className="space-y-4">
                <motion.p
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, delay: 0.04, ease: EDITORIAL_EASE }}
                  className="text-[14px] font-medium text-[#93C5FD] tracking-wide"
                >
                  Saturday, December 26, 2026 · 11:00am–3:00pm · AT&amp;T Stadium, Club Level
                </motion.p>

                <KineticHeadline
                  text="CEEDÉE LAMB PUBLIC MEET & GREET"
                  className="font-display font-semibold uppercase tracking-tight leading-[0.96] text-white"
                  style={{ fontSize: "clamp(2.35rem, 4.6vw, 3.85rem)", textWrap: "balance" }}
                  delay={0.08}
                />

                <motion.p
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.65, delay: 0.42, ease: EDITORIAL_EASE }}
                  className="text-[16px] sm:text-[17px] leading-[1.65] font-normal text-[#94A3B8] max-w-[58ch]"
                >
                  Get ready for an unforgettable fan experience on Saturday, December 26, 2026 from 11:00am–3:00pm at AT&amp;T Stadium, Club Level, Arlington, TX. Headlined by CeeDee Lamb with special guest Dallas Cowboys players and Dallas Cowboys Cheerleaders. Limited to 75 attendees.
                </motion.p>
              </div>

              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.65, delay: 0.54, ease: EDITORIAL_EASE }}
              >
                <CeeDeeLiveAvailabilityBar variant="compact" />
              </motion.div>
            </div>

            <div className="lg:col-span-5 space-y-3">
              <HeroPhotoStage
                primarySrc="/assets/aistudio/IMG_1832_f33e4b9e.jpeg"
                primaryAlt="CeeDee Lamb Dallas Cowboys #88 December 26"
                accentTopSrc="/postimages/1ef0abb32f5e7cb84b338bbb020c200cjetas.jpg"
                accentBottomSrc="/postimages/f2318507a5fadb58268812cf8e9a3510.jpg"
              />
              <p className="text-[13px] text-[#94A3B8] text-center">
                AT&amp;T Stadium · Arlington, TX · Limited to 75 attendees
              </p>
            </div>
          </div>
        </section>

        {/* 2. ADMISSION TIERS & CHECKOUT VERIFICATION */}
        <section aria-label="Admission tiers" className="space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-2 border-b border-white/[0.08]">
            <div className="space-y-1.5">
              <p className="text-[13px] font-medium text-[#93C5FD]">
                December 26 Admission Passes
              </p>
              <h2 className="text-[26px] sm:text-[32px] font-semibold tracking-tight text-white leading-[1.15]">
                Choose your pass tier
              </h2>
            </div>
            <p className="text-[14px] text-[#94A3B8]">
              {CHECKOUT_PAUSED
                ? "All payments paused · No CeeDee Lamb tickets available currently"
                : "Instant card checkout via Vulta · Digital pass available in Download Pass"}
            </p>
          </div>

          {/* Official AT&T Stadium & Vulta Partnership & KYC Notice */}
          <div className="p-5 sm:p-6 rounded-[14px] bg-[#080F22] border border-white/[0.12] grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            <div className="lg:col-span-5 space-y-1.5">
              <div className="inline-flex items-center gap-2 text-[13px] font-bold text-[#93C5FD]">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Official AT&amp;T Stadium &amp; Vulta Partnership Checkout</span>
              </div>
              <h3 className="text-[18px] sm:text-[20px] font-bold text-white leading-snug">
                Secure Card Payments via Vulta — Built for Verified Attendee Entry
              </h3>
            </div>
            <div className="lg:col-span-7 text-[14px] sm:text-[15px] text-[#CBD5E1] leading-[1.6] lg:border-l lg:border-white/[0.08] lg:pl-6">
              To ensure complete safety and seamless club-level entry at AT&amp;T Stadium, this experience is proudly presented in <strong className="text-white font-bold">official partnership with Vulta</strong>. Any quick identity verification (<strong className="text-white font-bold">KYC</strong>) requested during checkout is established so that <strong className="text-white font-bold">event management knows the exact, actual persons coming</strong> and can issue verified digital passes instantly.
            </div>
          </div>

          {CHECKOUT_PAUSED && (
            <PaymentsUnavailableNotice
              title="No Tickets Available Currently"
              message={CEEDEE_NO_TICKETS_NOTICE}
            />
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
            {/* Card 1: Public Meet & Greet ($200 -> $100 for 4 days) */}
            <ConvergeItem index={0} columns={2} immediate className="h-full">
              <div className="h-full p-7 rounded-[14px] bg-[#080F22] border border-[#2563EB]/80 shadow-[0_14px_36px_-14px_rgba(37,99,235,0.3)] flex flex-col justify-between space-y-7 transition-all duration-150 hover:-translate-y-[3px] hover:border-[#3B82F6]">
                <div className="space-y-5">
                  <div className="space-y-2.5">
                    <p className="text-[12px] font-semibold text-[#93C5FD]">
                      General Meet &amp; Greet Access
                    </p>
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="text-[22px] font-semibold text-white leading-snug">
                        Public Meet &amp; Greet
                      </h3>
                      <div className="flex items-baseline gap-2.5 shrink-0 tabular-nums">
                        <span className="text-[16px] font-medium text-[#94A3B8] line-through">
                          $200
                        </span>
                        <span className="text-[28px] font-bold text-white leading-none">
                          $100
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 text-[13px] font-mono text-[#93C5FD] tabular-nums pt-0.5">
                      <Clock className="w-3.5 h-3.5 text-[#60A5FA] shrink-0" />
                      <span>
                        {priceCountdown.expired
                          ? "Price reverts to $200"
                          : `Goes back to $200 in ${priceCountdown.formatted}`}
                      </span>
                    </div>
                  </div>

                  <div className="border-t border-white/[0.08] pt-5">
                    <ul className="space-y-2.5 text-[15px] leading-[1.55] font-normal text-[#CBD5E1]">
                      <li className="flex items-center gap-2.5">
                        <Check className="w-4 h-4 text-[#60A5FA] shrink-0" />
                        <span>Group line format</span>
                      </li>
                      <li className="flex items-center gap-2.5">
                        <Check className="w-4 h-4 text-[#60A5FA] shrink-0" />
                        <span>One photo with the player</span>
                      </li>
                      <li className="flex items-center gap-2.5">
                        <Check className="w-4 h-4 text-[#60A5FA] shrink-0" />
                        <span>Signed 8x10 included</span>
                      </li>
                    </ul>
                  </div>
                </div>

                {CHECKOUT_PAUSED ? (
                  <button
                    type="button"
                    disabled
                    className="min-h-[48px] w-full px-5 py-3 rounded-[12px] bg-zinc-800/80 border border-white/10 text-zinc-400 font-semibold text-[15px] leading-none inline-flex items-center justify-center gap-2 cursor-not-allowed"
                  >
                    <Lock className="w-4 h-4 shrink-0" />
                    <span>No Tickets Available Currently</span>
                  </button>
                ) : (
                  <a
                    href={CEEDEE_CARD_CHECKOUT_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => handleTrackSelarStart("standard", 100, "Public Meet & Greet ($100)")}
                    className={TIER_BTN_CLASS}
                  >
                    <span>Take a spot — $100</span>
                    <ArrowRight className="w-4 h-4 shrink-0 transition-transform duration-150 group-hover/btn:translate-x-0.5" />
                  </a>
                )}
              </div>
            </ConvergeItem>

            {/* Card 2: Signed Jersey Option ($450 -> $350 for 4 days) */}
            <ConvergeItem index={1} columns={2} immediate className="h-full">
              <div className="h-full p-7 rounded-[14px] bg-[#080F22] border border-white/[0.1] hover:border-[#2563EB]/60 shadow-[0_12px_32px_-12px_rgba(3,7,18,0.65)] flex flex-col justify-between space-y-7 transition-all duration-150 hover:-translate-y-[3px]">
                <div className="space-y-5">
                  <div className="space-y-2.5">
                    <p className="text-[12px] font-semibold text-emerald-300">
                      VIP Meet &amp; Greet + Autographed #88 Jersey
                    </p>
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="text-[22px] font-semibold text-white leading-snug">
                        Signed Jersey Option
                      </h3>
                      <div className="flex items-baseline gap-2.5 shrink-0 tabular-nums">
                        <span className="text-[16px] font-medium text-[#94A3B8] line-through">
                          $450
                        </span>
                        <span className="text-[28px] font-bold text-white leading-none">
                          $350
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 text-[13px] font-mono text-[#93C5FD] tabular-nums pt-0.5">
                      <Clock className="w-3.5 h-3.5 text-[#60A5FA] shrink-0" />
                      <span>
                        {priceCountdown.expired
                          ? "Price reverts to $450"
                          : `Goes back to $450 in ${priceCountdown.formatted}`}
                      </span>
                    </div>
                  </div>

                  <div className="border-t border-white/[0.08] pt-5">
                    <ul className="space-y-2.5 text-[15px] leading-[1.55] font-normal text-[#CBD5E1]">
                      <li className="flex items-center gap-2.5">
                        <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>Group line format</span>
                      </li>
                      <li className="flex items-center gap-2.5">
                        <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>One photo with the player</span>
                      </li>
                      <li className="flex items-center gap-2.5">
                        <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>Signed 8x10 included</span>
                      </li>
                      <li className="flex items-center gap-2.5">
                        <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>Signed jersey included</span>
                      </li>
                      <li className="flex items-center gap-2.5">
                        <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>Pro photo emailed after</span>
                      </li>
                    </ul>
                  </div>
                </div>

                {CHECKOUT_PAUSED ? (
                  <button
                    type="button"
                    disabled
                    className="min-h-[48px] w-full px-5 py-3 rounded-[12px] bg-zinc-800/80 border border-white/10 text-zinc-400 font-semibold text-[15px] leading-none inline-flex items-center justify-center gap-2 cursor-not-allowed"
                  >
                    <Lock className="w-4 h-4 shrink-0" />
                    <span>No Tickets Available Currently</span>
                  </button>
                ) : (
                  <a
                    href={CEEDEE_JERSEY_CHECKOUT_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => handleTrackSelarStart("jersey", 350, "Signed #88 Jersey Option ($350)")}
                    className={TIER_BTN_CLASS}
                  >
                    <span>Secure your slot — $350</span>
                    <ArrowRight className="w-4 h-4 shrink-0 transition-transform duration-150 group-hover/btn:translate-x-0.5" />
                  </a>
                )}
              </div>
            </ConvergeItem>
          </div>

          {/* Live Post-Checkout Companion & Download Pass Instructions */}
          {(selarStartedTier || liveSelarSession) && (
            <div
              className={`p-5 sm:p-6 rounded-[12px] border space-y-4 transition-all ${
                liveSelarSession?.status === "completed"
                  ? "bg-emerald-500/10 border-emerald-400/50"
                  : "bg-[#080F22] border-[#2563EB]/45"
              }`}
            >
              {liveSelarSession?.status === "completed" ? (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-300">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Payment Has Been Received!</span>
                    </div>
                    <h3 className="text-[18px] font-semibold text-white">
                      Your CeeDee Lamb VIP Ticket Is Ready to Download
                    </h3>
                    <p className="text-[14px] text-[#CBD5E1] leading-relaxed">
                      Ticket ID:{" "}
                      <strong className="font-mono text-white">
                        {liveSelarSession.ticketCode || liveSelarSession.orderId || liveSelarSession.id}
                      </strong>
                      . Click <strong className="text-emerald-300">Download Pass</strong> below (or at the top of the page) to save your VIP ticket in PNG or PDF format.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenTicketCheck}
                    className="min-h-[48px] px-6 py-3 rounded-[12px] bg-emerald-500 hover:bg-emerald-400 text-black font-semibold text-[15px] inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download Pass</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <p className="text-[12px] font-mono uppercase tracking-wider text-[#93C5FD]">
                        Ticket Pickup Instructions · {selarStartedTier?.label || liveSelarSession?.itemTitle}
                      </p>
                      <h3 className="text-[18px] font-semibold text-white mt-0.5">
                        How to Get Your Ticket After Paying
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={onOpenTicketCheck}
                      className="min-h-[40px] px-4 py-2 rounded-[12px] bg-white/10 hover:bg-white/15 border border-white/15 text-white text-[13px] font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-emerald-300" />
                      <span>Click Download Pass</span>
                    </button>
                  </div>

                  <ol className="grid grid-cols-1 md:grid-cols-3 gap-3 text-[14px] text-[#CBD5E1]">
                    <li className="p-3.5 rounded-[12px] bg-[#040711] border border-white/[0.08]">
                      <strong className="text-white block mb-1">1. Finish Card Payment</strong>
                      Complete your card checkout in the payment window we just opened.
                    </li>
                    <li className="p-3.5 rounded-[12px] bg-[#040711] border border-white/[0.08]">
                      <strong className="text-white block mb-1">2. Link Your Email Below</strong>
                      Enter your Name &amp; Email and click <strong className="text-white">I Completed Payment</strong> so we match your payment receipt immediately.
                    </li>
                    <li className="p-3.5 rounded-[12px] bg-[#040711] border border-white/[0.08]">
                      <strong className="text-white block mb-1">3. Click Download Pass</strong>
                      Once we confirm payment received, click <strong className="text-emerald-300">Download Pass</strong> at the top of this site to save your VIP ticket.
                    </li>
                  </ol>

                  {liveSelarSession?.customerConfirmedSent ? (
                    <div className="p-3.5 rounded-[12px] bg-emerald-500/10 border border-emerald-400/35 text-[14px] text-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
                      <span>
                        Payment notification received for{" "}
                        <strong className="text-white">{liveSelarSession.customerName}</strong> (
                        <span className="font-mono text-emerald-300">{liveSelarSession.customerEmail}</span>). Keep this tab open or click{" "}
                        <strong className="text-emerald-300">Download Pass</strong> at the top once confirmed.
                      </span>
                      <button
                        type="button"
                        onClick={onOpenTicketCheck}
                        className="px-4 py-2 rounded-[10px] bg-emerald-500 hover:bg-emerald-400 text-black font-semibold text-[13px] cursor-pointer"
                      >
                        Check Status
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={handleSubmitSelarPickupConfirmation} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-center">
                      <input
                        type="text"
                        required
                        value={pickupName}
                        onChange={(e) => setPickupName(e.target.value)}
                        placeholder="Full name used at checkout"
                        className="min-h-[46px] bg-[#040711] border border-white/[0.08] focus:border-white/30 rounded-[12px] px-3.5 py-2 text-[14px] text-white placeholder-[#94A3B8]/60 focus:outline-none"
                      />
                      <input
                        type="email"
                        required
                        value={pickupEmail}
                        onChange={(e) => setPickupEmail(e.target.value)}
                        placeholder="Email used at checkout"
                        className="min-h-[46px] bg-[#040711] border border-white/[0.08] focus:border-white/30 rounded-[12px] px-3.5 py-2 text-[14px] text-white placeholder-[#94A3B8]/60 focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={isConfirmingSelarSent}
                        className="min-h-[46px] px-4 py-2 rounded-[12px] bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-black font-semibold text-[14px] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>{isConfirmingSelarSent ? "Linking..." : "I Completed Payment"}</span>
                      </button>
                    </form>
                  )}

                  {pickupError && (
                    <p className="text-[13px] text-rose-300 font-medium">{pickupError}</p>
                  )}
                </div>
              )}
            </div>
          )}
        </section>

        {/* 3. TRUST STRIP */}
        <motion.section
          aria-label="Checkout and event guarantees"
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.4 }}
          transition={{ duration: 0.55, ease: EDITORIAL_EASE }}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 py-5 border-y border-white/[0.08] text-[14px] leading-[1.5] font-normal text-[#94A3B8] items-center">
            {CHECKOUT_PAUSED ? (
              <span className="text-amber-300 font-semibold inline-flex items-center gap-1.5 sm:col-span-2">
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>No CeeDee Lamb tickets available currently · All payments paused</span>
              </span>
            ) : (
              <>
                <a
                  href={CEEDEE_CARD_CHECKOUT_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => handleTrackSelarStart("standard", 100, "Public Meet & Greet ($100)")}
                  className="text-white hover:text-[#93C5FD] font-semibold inline-flex items-center gap-1.5 transition-colors"
                >
                  <span>Card Checkout · Meet &amp; Greet ($100)</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#60A5FA] shrink-0" />
                </a>
                <a
                  href={CEEDEE_JERSEY_CHECKOUT_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => handleTrackSelarStart("jersey", 350, "Signed #88 Jersey Option ($350)")}
                  className="text-white hover:text-emerald-300 font-semibold inline-flex items-center gap-1.5 transition-colors"
                >
                  <span>Card Checkout · Signed #88 Jersey ($350)</span>
                  <ArrowRight className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                </a>
              </>
            )}
            <button
              type="button"
              onClick={onOpenTicketCheck}
              className="text-emerald-300 hover:text-white font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 text-left"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>Already paid? Click Download Pass</span>
            </button>
            <span className="text-[#94A3B8]">
              Club level · Game ticket not included · Full refund if event does not happen
            </span>
          </div>
        </motion.section>

        {/* 4. $50 ENQUIRY (Preserved copy, order, and fields) */}
        <section id="custom-player-inquiry" className="space-y-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left Copy & Instant Player Picker */}
            <ConvergeItem index={0} columns={2} className="lg:col-span-6 space-y-6">
              <div className="space-y-3">
                <p className="text-[14px] font-normal text-[#94A3B8]">
                  NFL Gridiron Experience · VIP Hospitality Concierge
                </p>

                <KineticSectionTitle
                  text="Submit an enquiry for your favorite player's meet & greet for $50"
                  className="text-[26px] sm:text-[32px] font-semibold tracking-tight leading-[1.15] text-white"
                  style={{ textWrap: "balance" }}
                />

                <p className="text-[17px] leading-[1.6] font-semibold text-white max-w-[65ch]">
                  The $50 covers the enquiry only. Ticket price is separate.
                </p>

                <p className="text-[17px] leading-[1.6] font-normal text-[#94A3B8] max-w-[65ch]">
                  Your favorite player could be closer than you think! Submit an enquiry for an opportunity to attend an exclusive meet-and-greet experience with the player you admire. Choose your favorite player and let our team guide you through the enquiry process.
                </p>
              </div>

              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      const el = document.getElementById("hero-custom-player");
                      if (el) el.focus();
                      onOpenPlayerInquiry({
                        playerName: inquiryPlayer.trim() || undefined,
                        teamId: inquiryTeamId,
                        objective: inquiryObjective,
                        fullName: inquiryName.trim() || undefined,
                        email: inquiryEmail.trim() || undefined,
                        messagingPlatform: inquiryPlatform,
                        messagingDetails: inquiryHandle.trim() || undefined,
                      });
                    }}
                    className={PRIMARY_BTN_CLASS}
                  >
                    <span>Submit a ticket enquiry – $50</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </button>

                  <a
                    href="#charitable-initiative"
                    className="min-h-[48px] px-5 py-3 rounded-[12px] bg-[#080F22] hover:bg-[#0D1633] border border-white/[0.08] text-[15px] font-semibold text-white inline-flex items-center justify-center transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                  >
                    Includes $25 to Charity
                  </a>
                </div>

                <p className="text-[15px] font-normal text-[#94A3B8]">
                  We reply within 72 hours with available dates for your chosen player.
                </p>

                <div className="p-4 rounded-[12px] bg-[#080F22] border border-white/[0.08] text-[14px] text-[#94A3B8] leading-[1.6] space-y-1.5 max-w-[65ch]">
                  <p>
                    <strong className="text-white font-semibold">Enquiry availability notice:</strong> Enquiries are subject to player availability, confirmed events, and authorized arrangements. Once reviewed, a direct message will be sent to you with details for the next available opportunity.
                  </p>
                  <p>
                    Transparent $50 breakdown: <strong className="text-white font-semibold">${CHARITY_ALLOCATION.coordinationFeeUsd}</strong> hospitality coordination fee +{" "}
                    <strong className="text-white font-semibold">${CHARITY_ALLOCATION.charitableContributionUsd}</strong> earmarked contribution toward{" "}
                    <strong className="text-white font-semibold">{CHARITY_ALLOCATION.beneficiary}</strong>.
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-[14px] font-normal text-[#94A3B8]">
                  Popular player requests — tap to auto-fill:
                </p>
                <div className="flex flex-wrap gap-2">
                  {CUSTOM_INQUIRY_QUICK_STARS.map((star) => {
                    const isSelected = inquiryPlayer.trim().toLowerCase() === star.name.toLowerCase();
                    return (
                      <button
                        key={star.name}
                        type="button"
                        onClick={() => {
                          setInquiryPlayer(star.name);
                          setInquiryTeamId(star.teamId);
                          setInquiryError(null);
                        }}
                        className={`min-h-[44px] px-3.5 py-2 rounded-[12px] text-[14px] font-semibold border transition-colors duration-150 cursor-pointer inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                          isSelected
                            ? "bg-[#0D1633] border-[#2563EB] text-white"
                            : "bg-[#080F22] hover:bg-[#0D1633] border-white/[0.08] text-[#94A3B8] hover:text-white"
                        }`}
                      >
                        <span>{star.name}</span>
                        <span className="text-[13px] font-mono text-[#94A3B8]">({star.teamId})</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </ConvergeItem>

            {/* Right Interactive Meet & Greet Enquiry Request Card */}
            <ConvergeItem index={1} columns={2} className="lg:col-span-6">
              <div className="bg-[#080F22] border border-white/[0.08] rounded-[12px] p-6 shadow-[0_12px_32px_-12px_rgba(3,7,18,0.65)] space-y-5">
                {/* Form Header */}
                <div className="flex items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-6 h-6 shrink-0 flex items-center justify-center">
                      <img
                        src={getLogoUrl(selectedInquiryTeam.id)}
                        alt={selectedInquiryTeam.name}
                        className="w-6 h-6 object-contain"
                      />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-[18px] font-semibold text-white truncate">
                        Meet &amp; greet ticket enquiry
                      </h3>
                      <p className="text-[14px] text-[#94A3B8] truncate">
                        {selectedInquiryTeam.city} {selectedInquiryTeam.name} · Concierge managed
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <p className="font-mono text-xl font-semibold text-white leading-none">$50</p>
                    <p className="text-[12px] text-[#94A3B8] mt-1">$25 fee · $25 BGCA</p>
                  </div>
                </div>

                {/* Mode Tabs */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setCardMode("new")}
                    className={`min-h-[44px] px-3 py-2 rounded-[12px] text-[14px] font-semibold border transition-colors duration-150 cursor-pointer flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                      cardMode === "new"
                        ? "bg-[#0D1633] border-white/25 text-white"
                        : "bg-[#040711] border-white/[0.08] text-[#94A3B8] hover:text-white"
                    }`}
                  >
                    <span>New ticket enquiry</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCardMode("check_existing");
                      const preQ = (inquiryEmail || inquiryName || "").trim();
                      if (preQ && lookupResults.length === 0) {
                        setLookupQuery(preQ);
                        handleRunLookup(preQ);
                      }
                    }}
                    className={`min-h-[44px] px-3 py-2 rounded-[12px] text-[14px] font-semibold border transition-colors duration-150 cursor-pointer flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                      cardMode === "check_existing"
                        ? "bg-[#0D1633] border-white/25 text-white"
                        : "bg-[#040711] border-white/[0.08] text-[#94A3B8] hover:text-white"
                    }`}
                  >
                    <span>Check existing inquiry</span>
                  </button>
                </div>

                {cardMode === "check_existing" ? (
                  <div className="space-y-4">
                    <div className="p-3.5 rounded-[12px] bg-[#040711] border border-white/[0.08] text-[14px] text-[#94A3B8] leading-relaxed">
                      Already submitted an inquiry? Enter the <strong className="text-white font-semibold">email address</strong>,{" "}
                      <strong className="text-white font-semibold">full name</strong>, or <strong className="text-white font-semibold">Reference ID (INQ-...)</strong> you used to check your status.
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={lookupQuery}
                        onChange={(e) => setLookupQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleRunLookup();
                          }
                        }}
                        placeholder="Email, name, or INQ-XXXX..."
                        className="flex-1 min-h-[46px] bg-[#040711] border border-white/[0.08] focus:border-white/30 rounded-[12px] px-3.5 py-2.5 text-[15px] text-white placeholder-[#94A3B8]/60 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleRunLookup()}
                        disabled={isLookingUp}
                        className="min-h-[48px] px-5 py-2.5 rounded-[12px] bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[15px] font-semibold cursor-pointer disabled:opacity-50 w-full sm:w-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                      >
                        {isLookingUp ? "Checking..." : "Find"}
                      </button>
                    </div>

                    {savedSessions.length > 0 && lookupResults.length === 0 && !hasSearchedLookup && (
                      <div className="space-y-2">
                        <p className="text-[13px] text-[#94A3B8]">Saved on this device:</p>
                        {savedSessions.slice(0, 3).map((s) => (
                          <div
                            key={s.id}
                            className="p-3 rounded-[12px] bg-[#040711] border border-white/[0.08] flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <p className="text-[14px] font-semibold text-white truncate">{s.itemTitle}</p>
                              <p className="text-[12px] font-mono text-[#94A3B8] truncate">
                                {s.id} · {s.status.replace(/_/g, " ")}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleResumeSession(s)}
                              className="min-h-[44px] px-3.5 py-2 rounded-[12px] bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13px] font-semibold shrink-0 cursor-pointer"
                            >
                              Open
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {hasSearchedLookup && lookupResults.length === 0 && !isLookingUp && (
                      <div className="p-4 rounded-[12px] bg-[#040711] border border-white/[0.08] text-center space-y-2">
                        <p className="text-[14px] font-semibold text-white">No inquiry found for &ldquo;{lookupQuery}&rdquo;</p>
                        <p className="text-[13px] text-[#94A3B8]">
                          Double-check your email spelling or submit a new inquiry.
                        </p>
                      </div>
                    )}

                    {lookupResults.length > 0 && (
                      <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1 custom-scrollbar">
                        {lookupResults.map((sess) => {
                          const hasVendorDetails = Boolean(
                            sess.adminPaymentDetails?.instructions ||
                              sess.adminPaymentDetails?.identifier ||
                              sess.partnerUrl
                          );
                          return (
                            <div
                              key={sess.id}
                              className="p-4 rounded-[12px] border border-white/[0.08] bg-[#040711] space-y-3"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <span className="text-[12px] font-semibold text-white block">
                                    {sess.status === "completed"
                                      ? "Verified & completed"
                                      : hasVendorDetails
                                      ? "Vendor details ready"
                                      : "Awaiting vendor details"}
                                  </span>
                                  <p className="text-[15px] font-semibold text-white truncate mt-0.5">{sess.itemTitle}</p>
                                  <p className="text-[12px] font-mono text-[#94A3B8]">
                                    ID: {sess.id} · ${Number(sess.amount || 50).toLocaleString()}
                                  </p>
                                </div>
                              </div>

                              {sess.adminPaymentDetails?.instructions && (
                                <div className="p-2.5 rounded-[12px] bg-[#080F22] border border-white/[0.08] text-[13px] text-[#94A3B8] whitespace-pre-wrap">
                                  {sess.adminPaymentDetails.instructions}
                                </div>
                              )}

                              {sess.adminPaymentDetails?.identifier && (
                                <div className="flex items-center justify-between gap-2 p-2.5 rounded-[12px] bg-[#080F22] border border-white/[0.08]">
                                  <span className="font-mono text-[13px] text-white break-all">{sess.adminPaymentDetails.identifier}</span>
                                  <button
                                    type="button"
                                    onClick={() => handleCopyValue(sess.adminPaymentDetails!.identifier!, sess.id)}
                                    className="px-3 py-1.5 rounded-[12px] bg-[#040711] border border-white/[0.08] text-[12px] font-semibold text-white shrink-0 cursor-pointer"
                                  >
                                    {copiedSessionKey === sess.id ? "Copied" : "Copy"}
                                  </button>
                                </div>
                              )}

                              <button
                                type="button"
                                onClick={() => handleResumeSession(sess)}
                                className={TIER_BTN_CLASS}
                              >
                                <span>{hasVendorDetails ? "View details & complete" : "Open live status"}</span>
                                <ArrowRight className="w-4 h-4 shrink-0" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : (
                  <form onSubmit={handleCustomInquirySubmit} className="space-y-3.5">
                    {!dismissedAutoResume && matchedSessions.length > 0 && (() => {
                      const top = matchedSessions[0];
                      const hasVendorDetails = Boolean(
                        top.adminPaymentDetails?.instructions ||
                          top.adminPaymentDetails?.identifier ||
                          top.partnerUrl
                      );
                      return (
                        <div className="p-3.5 rounded-[12px] border border-white/[0.08] bg-[#040711] space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[13px] font-semibold text-white">
                              {hasVendorDetails
                                ? "Existing inquiry found · Vendor responded"
                                : "Existing inquiry found · Awaiting vendor details"}
                            </span>
                            <span className="text-[12px] font-mono text-[#94A3B8]">{top.id}</span>
                          </div>
                          <p className="text-[13px] text-[#94A3B8] leading-snug">
                            We found your existing inquiry for{" "}
                            <strong className="text-white font-semibold">{top.itemTitle || "Custom Player Inquiry"}</strong> ({top.customerEmail}).
                          </p>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleResumeSession(top)}
                              className="min-h-[44px] px-4 py-2 rounded-[12px] bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-[14px] inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <span>{hasVendorDetails ? "Open & view response" : "Resume inquiry"}</span>
                              <ArrowRight className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDismissedAutoResume(true)}
                              className="min-h-[44px] text-[13px] font-semibold text-[#94A3B8] hover:text-white underline cursor-pointer px-2"
                            >
                              Start separate new inquiry
                            </button>
                          </div>
                        </div>
                      );
                    })()}

                    {inquiryError && (
                      <div className="p-3 rounded-[12px] bg-[#040711] border border-white/[0.08] text-white text-[14px] flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 text-[#94A3B8] shrink-0" />
                        <span>{inquiryError}</span>
                      </div>
                    )}

                    {/* Player Input */}
                    <div className="space-y-1.5">
                      <label htmlFor="hero-custom-player" className="block text-[14px] font-semibold text-white">
                        Who do you want to meet? *
                      </label>
                      <div className="relative">
                        <Search className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="hero-custom-player"
                          type="text"
                          value={inquiryPlayer}
                          onChange={(e) => {
                            setInquiryPlayer(e.target.value);
                            if (inquiryError) setInquiryError(null);
                          }}
                          placeholder="Type any NFL player (e.g. CeeDee Lamb, Tyreek Hill)..."
                          className="w-full min-h-[48px] bg-[#040711] border border-white/[0.08] focus:border-white/30 rounded-[12px] pl-10 pr-4 py-3 text-[16px] sm:text-[15px] text-white placeholder-[#94A3B8]/60 focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* Team & Experience Type */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <label htmlFor="hero-custom-team" className="block text-[14px] font-semibold text-white">
                          NFL team
                        </label>
                        <select
                          id="hero-custom-team"
                          value={inquiryTeamId}
                          onChange={(e) => setInquiryTeamId(e.target.value)}
                          className="w-full min-h-[46px] bg-[#040711] border border-white/[0.08] focus:border-white/30 rounded-[12px] px-3.5 py-2.5 text-[16px] sm:text-[15px] text-white focus:outline-none cursor-pointer"
                        >
                          {NFL_TEAMS.map((team) => (
                            <option key={team.id} value={team.id} className="bg-[#080F22] text-white">
                              {team.city} {team.name} ({team.id})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1.5">
                        <label htmlFor="hero-custom-objective" className="block text-[14px] font-semibold text-white">
                          Experience type
                        </label>
                        <select
                          id="hero-custom-objective"
                          value={inquiryObjective}
                          onChange={(e) => setInquiryObjective(e.target.value)}
                          className="w-full min-h-[46px] bg-[#040711] border border-white/[0.08] focus:border-white/30 rounded-[12px] px-3.5 py-2.5 text-[16px] sm:text-[15px] text-white focus:outline-none cursor-pointer"
                        >
                          {CUSTOM_INQUIRY_OBJECTIVES.map((obj) => (
                            <option key={obj} value={obj} className="bg-[#080F22] text-white">
                              {obj}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Name & Email */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <label htmlFor="hero-custom-name" className="block text-[14px] font-semibold text-white">
                          Your name
                        </label>
                        <input
                          id="hero-custom-name"
                          type="text"
                          value={inquiryName}
                          onChange={(e) => setInquiryName(e.target.value)}
                          placeholder="Full Name"
                          className="w-full min-h-[46px] bg-[#040711] border border-white/[0.08] focus:border-white/30 rounded-[12px] px-3.5 py-2.5 text-[16px] sm:text-[15px] text-white placeholder-[#94A3B8]/60 focus:outline-none"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label htmlFor="hero-custom-email" className="block text-[14px] font-semibold text-white">
                          Email address
                        </label>
                        <input
                          id="hero-custom-email"
                          type="email"
                          value={inquiryEmail}
                          onChange={(e) => {
                            setInquiryEmail(e.target.value);
                            if (inquiryError) setInquiryError(null);
                          }}
                          placeholder="you@example.com"
                          className="w-full min-h-[46px] bg-[#040711] border border-white/[0.08] focus:border-white/30 rounded-[12px] px-3.5 py-2.5 text-[16px] sm:text-[15px] text-white placeholder-[#94A3B8]/60 focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* Messaging Platform Selector + Handle */}
                    <div className="space-y-2">
                      <label className="block text-[14px] font-semibold text-white">
                        Where should our concierge reach you?
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        {[
                          { id: "whatsapp", label: "WhatsApp" },
                          { id: "telegram", label: "Telegram" },
                        ].map((plat) => (
                          <button
                            key={plat.id}
                            type="button"
                            onClick={() => setInquiryPlatform(plat.id as "whatsapp" | "telegram")}
                            className={`min-h-[44px] px-3 py-2 rounded-[12px] text-[14px] font-semibold border transition-colors duration-150 cursor-pointer ${
                              inquiryPlatform === plat.id
                                ? "bg-[#0D1633] border-white/25 text-white"
                                : "bg-[#040711] border-white/[0.08] text-[#94A3B8] hover:text-white"
                            }`}
                          >
                            {plat.label}
                          </button>
                        ))}
                      </div>
                      <input
                        type="text"
                        value={inquiryHandle}
                        onChange={(e) => setInquiryHandle(e.target.value)}
                        placeholder={
                          inquiryPlatform === "whatsapp"
                            ? "WhatsApp Phone Number (e.g. +1 555-234-5678)"
                            : "Telegram @username or Phone Number"
                        }
                        className="w-full min-h-[46px] bg-[#040711] border border-white/[0.08] focus:border-white/30 rounded-[12px] px-3.5 py-2.5 text-[16px] sm:text-[15px] text-white placeholder-[#94A3B8]/60 focus:outline-none"
                      />
                    </div>

                    {/* Primary Meet & Greet CTA Button */}
                    {CHECKOUT_PAUSED ? (
                      <div className="space-y-3">
                        <PaymentsUnavailableNotice
                          compact
                          title={isQuickPublicCeeDee ? "No Tickets Available Currently" : "All Payments Paused"}
                          message={isQuickPublicCeeDee ? CEEDEE_NO_TICKETS_NOTICE : PAYMENTS_UNAVAILABLE_NOTICE}
                        />
                        <button
                          type="button"
                          disabled
                          className="min-h-[48px] w-full px-5 py-3 rounded-[12px] bg-zinc-800/80 border border-white/10 text-zinc-400 font-semibold text-[15px] leading-none inline-flex items-center justify-center gap-2 cursor-not-allowed"
                        >
                          <Lock className="w-4 h-4 shrink-0" />
                          <span>{isQuickPublicCeeDee ? "No Tickets Available Currently" : "All Payments Paused"}</span>
                        </button>
                      </div>
                    ) : isQuickPublicCeeDee ? (
                      <a
                        href={CEEDEE_CARD_CHECKOUT_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => handleTrackSelarStart("standard", 100, "Public Meet & Greet ($100)")}
                        className={TIER_BTN_CLASS}
                      >
                        <span>Take a spot – $100</span>
                        <ArrowRight className="w-4 h-4 shrink-0" />
                      </a>
                    ) : (
                      <button type="submit" className={TIER_BTN_CLASS}>
                        <span>Submit a ticket enquiry – $50</span>
                        <ArrowRight className="w-4 h-4 shrink-0" />
                      </button>
                    )}

                    {!isQuickPublicCeeDee && (
                      <p className="text-[13px] text-[#94A3B8] text-center">
                        We reply within 72 hours with available dates for your chosen player.
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[13px] text-[#94A3B8]">
                      <span className="inline-flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
                        <span>Secure checkout · Direct enquiry messaging</span>
                      </span>
                      <div className="flex items-center gap-4">
                        <button
                          type="button"
                          onClick={() => {
                            setCardMode("check_existing");
                            const preQ = (inquiryEmail || inquiryName || "").trim();
                            if (preQ) {
                              setLookupQuery(preQ);
                              handleRunLookup(preQ);
                            }
                          }}
                          className="text-white hover:underline underline-offset-4 font-semibold cursor-pointer min-h-[44px] inline-flex items-center"
                        >
                          Check existing inquiry
                        </button>
                        <button
                          type="button"
                          onClick={onOpenTrackInquiry}
                          className="text-[#94A3B8] hover:text-white font-semibold cursor-pointer min-h-[44px] inline-flex items-center"
                        >
                          Track request
                        </button>
                      </div>
                    </div>
                  </form>
                )}
              </div>
            </ConvergeItem>
          </div>
        </section>

        {/* 5. CHARITY STRIP */}
        <motion.section
          id="charitable-initiative"
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.4 }}
          transition={{ duration: 0.55, ease: EDITORIAL_EASE }}
        >
          <div className="py-7 border-y border-white/[0.08] flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-[17px] leading-[1.5] font-semibold text-white">
                $25 of every $50 enquiry goes to Boys &amp; Girls Clubs of America.
              </p>
              <p className="text-[15px] leading-[1.5] font-normal text-[#94A3B8]">
                Pooled and transferred monthly with full allocation transparency.
              </p>
            </div>
            <a
              href="/charity"
              onClick={(e) => {
                if (onNavigateToCharity) {
                  e.preventDefault();
                  onNavigateToCharity();
                }
              }}
              className="group/link inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-[12px] bg-[#080F22] border border-white/[0.08] hover:border-white/20 text-[14px] font-semibold text-white transition-colors duration-150 shrink-0 self-start md:self-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
            >
              <span>Read the full policy</span>
              <span aria-hidden="true" className="inline-block transition-transform duration-150 group-hover/link:translate-x-1">→</span>
            </a>
          </div>
        </motion.section>

        {/* 6. OTHER PLAYERS */}
        <section id="featured-experiences" className="space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-2 border-b border-white/[0.08]">
            <div className="space-y-2">
              <KineticSectionTitle
                text="Other players, by availability"
                className="text-[26px] sm:text-[32px] font-semibold tracking-tight text-white leading-[1.2]"
                style={{ textWrap: "balance" }}
              />
              <p className="text-[16px] leading-[1.6] font-normal text-[#94A3B8] max-w-[60ch]">
                Priced by player. Enquire and we&apos;ll quote.
              </p>
            </div>
            <a href="#custom-player-inquiry" className={`${PRIMARY_BTN_CLASS} shrink-0`}>
              <span>Request an experience</span>
              <span aria-hidden="true" className="inline-block transition-transform duration-150 group-hover/btn:translate-x-0.5">→</span>
            </a>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
            {OTHER_PLAYERS_ROSTER.map((player, idx) => (
              <ConvergeItem
                key={player.id}
                index={idx}
                columns={3}
                className="group space-y-3 transition-transform duration-150 hover:-translate-y-[2px]"
              >
                <div className="relative aspect-video w-full overflow-hidden rounded-[12px] bg-[#080F22] border border-white/[0.08]">
                  <img
                    src={player.imageUrl}
                    alt={`${player.name} — ${player.teamName}`}
                    className="w-full h-full object-cover object-top saturate-[0.92] transition-transform duration-500 ease-out group-hover:scale-[1.05]"
                    referrerPolicy="no-referrer"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-white/[0.12] to-transparent -skew-x-12 -translate-x-full group-hover:translate-x-full transition-transform duration-700 ease-out"
                  />
                </div>

                <div className="space-y-1">
                  <h3 className="text-[17px] font-semibold text-white leading-snug">
                    {player.name}
                  </h3>
                  <div className="flex items-center gap-2 text-[14px] font-normal text-[#94A3B8]">
                    <div className="w-5 h-5 shrink-0 flex items-center justify-center">
                      <img
                        src={getLogoUrl(player.teamId)}
                        alt={player.teamName}
                        className="w-5 h-5 object-contain"
                      />
                    </div>
                    <span>{player.teamName}</span>
                  </div>
                  <p className="text-[14px] leading-[1.55] font-normal text-[#94A3B8] truncate">
                    {player.description}
                  </p>
                </div>
              </ConvergeItem>
            ))}
          </div>
        </section>

        {/* 7. ARENA SHOP */}
        <section id="arena-shop" className="space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-2 border-b border-white/[0.08]">
            <div className="space-y-2">
              <KineticSectionTitle
                text="Arena Shop"
                className="text-[26px] sm:text-[32px] font-semibold tracking-tight text-white leading-[1.2]"
                style={{ textWrap: "balance" }}
              />
              <p className="text-[16px] leading-[1.6] font-normal text-[#94A3B8] max-w-[60ch]">
                Official memorabilia and apparel, separate from the December 26 event.
              </p>
            </div>
            <a
              href="/shop"
              onClick={(e) => {
                e.preventDefault();
                onDiscoverGameDay();
              }}
              className={`${PRIMARY_BTN_CLASS} shrink-0`}
            >
              <span>Browse the shop</span>
              <span aria-hidden="true" className="inline-block transition-transform duration-150 group-hover/btn:translate-x-0.5">→</span>
            </a>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-7">
            {arenaShopStripItems.map((item, idx) => (
              <ConvergeItem
                key={item.id}
                index={idx}
                columns={3}
                className="group space-y-3 transition-transform duration-150 hover:-translate-y-[2px]"
              >
                <div className="relative aspect-video w-full overflow-hidden rounded-[12px] bg-[#080F22] border border-white/[0.08]">
                  <img
                    src={item.image}
                    alt={item.name}
                    className="w-full h-full object-cover saturate-[0.92] transition-transform duration-500 ease-out group-hover:scale-[1.05]"
                    referrerPolicy="no-referrer"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-white/[0.12] to-transparent -skew-x-12 -translate-x-full group-hover:translate-x-full transition-transform duration-700 ease-out"
                  />
                </div>
                <div className="space-y-1">
                  <h3 className="text-[16px] font-semibold text-white leading-snug">
                    {item.name}
                  </h3>
                  <p className="font-mono text-[15px] font-normal text-[#94A3B8] tabular-nums">
                    ${Number(item.price).toLocaleString()}
                  </p>
                </div>
              </ConvergeItem>
            ))}
          </div>
        </section>

        {/* 8. SUPPORT + FAQ */}
        <motion.section
          id="support-faq"
          className="space-y-8"
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.12 }}
          transition={{ duration: 0.6, ease: EDITORIAL_EASE }}
        >
          <SupportTrustSection
            compact
            onOpenCustomerCare={onOpenCustomerCare}
            onOpenTrackInquiry={onOpenTrackInquiry}
            onOpenTicketCheck={onOpenTicketCheck}
            onOpenLegalModal={onOpenLegalModal}
          />
        </motion.section>
      </main>

      {/* 9. FOOTER (Three verification bullets folded in + required operating name line) */}
      <footer className="border-t border-white/[0.08] bg-[#040711]">
        <div className="max-w-[1120px] mx-auto px-6 py-12 space-y-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-8 border-b border-white/[0.08]">
            <div className="flex items-center gap-3">
              <GridironBrandMark size="md" />
              <div className="space-y-1">
                <p className="text-[15px] font-semibold text-white">
                  Gridiron Fan Hospitality · operating name of NFL Gridiron Experience.
                </p>
                <p className="text-[14px] text-[#94A3B8] flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span>{CHARITY_ALLOCATION.websiteDomain}</span>
                  <span aria-hidden="true">·</span>
                  <span>{CHARITY_ALLOCATION.supportEmail}</span>
                </p>
              </div>
            </div>

            <nav aria-label="Legal and policy links" className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[14px] font-normal text-[#94A3B8]">
              <button type="button" onClick={() => onOpenLegalModal("about")} className="min-h-[44px] hover:text-white transition-colors cursor-pointer">
                About us
              </button>
              <button type="button" onClick={() => onOpenLegalModal("contact")} className="min-h-[44px] hover:text-white transition-colors cursor-pointer">
                Contact
              </button>
              <a
                href="/charity"
                onClick={(e) => {
                  if (onNavigateToCharity) {
                    e.preventDefault();
                    onNavigateToCharity();
                  }
                }}
                className="min-h-[44px] inline-flex items-center hover:text-white transition-colors"
              >
                Charity policy
              </a>
              <button type="button" onClick={() => onOpenLegalModal("privacy")} className="min-h-[44px] hover:text-white transition-colors cursor-pointer">
                Privacy policy
              </button>
              <button type="button" onClick={() => onOpenLegalModal("terms")} className="min-h-[44px] hover:text-white transition-colors cursor-pointer">
                Terms &amp; conditions
              </button>
              <button type="button" onClick={() => onOpenLegalModal("refund")} className="min-h-[44px] hover:text-white transition-colors cursor-pointer">
                Refund policy
              </button>
            </nav>
          </div>

          {/* Three Verification Bullets (folded in from Business Identity & Policies) */}
          <ul className="space-y-2 text-[14px] leading-[1.6] font-normal text-[#94A3B8] max-w-[65ch]">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#94A3B8] shrink-0 mt-1" />
              <span>No inquiry requiring manual proof-of-payment is marked paid until verified by our administration desk.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#94A3B8] shrink-0 mt-1" />
              <span>Each $50 enquiry separates a $25 coordination fee from $25 earmarked for {CHARITY_ALLOCATION.beneficiary}.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#94A3B8] shrink-0 mt-1" />
              <span>Card payments are accepted for the CeeDee Lamb Public Meet &amp; Greet; other store and enquiry checkouts remain temporarily paused.</span>
            </li>
          </ul>

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 text-[13px] text-[#94A3B8] leading-[1.6]">
            <p className="max-w-[65ch]">
              Gridiron Fan Hospitality is an independent operator. Not affiliated with, endorsed by, or sponsored by the NFL or any of its member clubs.
            </p>
            <p className="shrink-0 font-mono text-[#94A3B8]">
              © {new Date().getFullYear()} {CHARITY_ALLOCATION.operatorLegalName}
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
};
