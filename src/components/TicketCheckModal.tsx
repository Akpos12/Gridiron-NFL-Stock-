import React, { useState, useEffect } from "react";
import {
  X,
  Search,
  Download,
  Ticket,
  CheckCircle2,
  Clock,
  AlertCircle,
  ShieldCheck,
  Calendar,
  MapPin,
  User,
  QrCode,
  Printer,
  Sparkles,
  RefreshCw,
  Eye,
  ExternalLink,
  MessageSquare,
  Copy,
  Check,
  Smartphone,
  CreditCard,
  Mail,
  Send,
  Bell,
  Loader2
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { collection, query, where, getDocs, onSnapshot, doc, getDoc } from "firebase/firestore";
import { auth, db } from "../lib/firebase";
import { generateTicketPDF, TicketPassInfo } from "../utils/ticketPdfGenerator";
import { renderJayneWelagePng } from "../utils/jayneVipExport";
import { cn } from "../lib/utils";
import { VipCommemorativeTicketModal } from "./VipCommemorativeTicketModal";
import {
  JayneWelageVipTicketModal,
  JAYNE_WELAGE_PASS_DATA
} from "./JayneWelageVipTicketModal";
import {
  AlbertoBenavidezVipTicketModal,
  ALBERTO_BENAVIDEZ_TICKET_RECORDS,
  CeeDeeVipTicketCard
} from "./AlbertoBenavidezVipTicketModal";
import {
  CEEDEE_PLAYER_PHOTO_URL,
  renderCeeDeeVipTicketPng,
  buildCeeDeeVipConfigAndPassesFromOrder,
  buildCeeDeeVipInstructions
} from "../utils/ceedeeVipTicketExport";
import { PaymentReceiptUploader } from "./common/PaymentReceiptUploader";
import { TenMinuteFollowUpModal } from "./common/TenMinuteFollowUpModal";
import { ConnectionStatusPanel } from "./common/ConnectionStatusPanel";
import { syncResubmitReceipt } from "../utils/orderSync";
import {
  subscribeToPaymentSession,
  submitCustomerPayment,
  sendSessionMailMessage,
  markGuestMessagesAsRead,
  upsertSavedGuestSession,
  playGuestNotificationChime,
  createOrUpdatePaymentSession,
  dispatchPaymentDetailsToSession,
  buildAdminDetailsFromPresets,
  getControlRoomPaymentPresets,
  getCardCheckoutFallbackUrl,
  getSavedGuestSessions,
  isEnquiryFeePurchase,
  isP2PMethod,
  buildP2PDeepLink,
  PaymentMethodType
} from "../services/paymentControlService";
import {
  buildInvalidatedDeletedOrderMatch,
  CEEDEE_INVALIDATED_REASON,
  isCeeDeeMeetGreetRecord,
  isOrderInvalidated,
  sanitizeOrderRecordForInvalidation,
} from "../utils/ceedeeOrderInvalidation";
import { usePaymentAvailability } from "../hooks/usePaymentAvailability";
import winknocaFanCardImg from "../assets/images/winknoca_brooks_fan_1796819591185.jpg";

interface TicketCheckModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialSearchQuery?: string;
  onOpenLiveChat?: (contextId?: string) => void;
  onRequestSignedJerseyP2P?: (order: Record<string, any>) => void;
}

export const TicketCheckModal: React.FC<TicketCheckModalProps> = ({
  isOpen,
  onClose,
  initialSearchQuery = "",
  onOpenLiveChat,
  onRequestSignedJerseyP2P,
}) => {
  const paymentAvail = usePaymentAvailability();
  const [searchQuery, setSearchQuery] = useState(initialSearchQuery);
  const [isLoading, setIsLoading] = useState(false);
  const [tickets, setTickets] = useState<any[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<any | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showCommemorativeModal, setShowCommemorativeModal] = useState(false);
  const [showJayneVipModal, setShowJayneVipModal] = useState(false);
  const [showAlbertoVipModal, setShowAlbertoVipModal] = useState(false);
  const [albertoModalView, setAlbertoModalView] = useState<"both" | "ticket_1" | "ticket_2" | "email">("both");
  const isAdminViewer = auth.currentUser?.email === "alexwtchmn@gmail.com";

  // Corrected receipt re-upload state when rejected
  const [correctedReceipts, setCorrectedReceipts] = useState<string[]>([]);
  const [correctedPaymentRef, setCorrectedPaymentRef] = useState("");
  const [isResubmittingReceipt, setIsResubmittingReceipt] = useState(false);
  const [resubmitFeedback, setResubmitFeedback] = useState<{ text: string; type: "success" | "error" } | null>(null);

  // Payment session inline completion state & saved browser shortcuts
  const [savedPaymentSessions, setSavedPaymentSessions] = useState<any[]>([]);
  const [sessionRefInput, setSessionRefInput] = useState("");
  const [sessionReceipts, setSessionReceipts] = useState<string[]>([]);
  const [isSubmittingSessionPayment, setIsSubmittingSessionPayment] = useState(false);
  const [sessionPaymentFeedback, setSessionPaymentFeedback] = useState<{ text: string; type: "success" | "error" } | null>(null);
  const [guestReplyInput, setGuestReplyInput] = useState("");
  const [isSendingGuestReply, setIsSendingGuestReply] = useState(false);
  const [guestReplyFeedback, setGuestReplyFeedback] = useState<string | null>(null);
  const [showTenMinutePopup, setShowTenMinutePopup] = useState(false);
  const [isSwitchingSessionMethod, setIsSwitchingSessionMethod] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2500);
  };

  useEffect(() => {
    setCorrectedReceipts([]);
    setCorrectedPaymentRef("");
    setResubmitFeedback(null);
    setSessionRefInput("");
    setSessionReceipts([]);
    setSessionPaymentFeedback(null);
  }, [selectedTicket?.id]);

  // Load saved payment requests from this browser for quick 1-click check-back
  useEffect(() => {
    if (!isOpen) return;
    setSavedPaymentSessions(getSavedGuestSessions());
  }, [isOpen]);

  // Real-time sync when viewing a payment_session inside TicketCheckModal
  useEffect(() => {
    if (!isOpen || !selectedTicket?.isPaymentSession || !selectedTicket?.id) return;
    const unsub = subscribeToPaymentSession(selectedTicket.id, (liveSession) => {
      if (!liveSession) return;
      const mapped = sanitizeOrderRecordForInvalidation({
        ...selectedTicket,
        ...liveSession,
        id: liveSession.id,
        orderId: liveSession.orderId || liveSession.id,
        isPaymentSession: true,
        experienceTitle: liveSession.itemTitle || selectedTicket.experienceTitle,
        buyerName: liveSession.customerName || selectedTicket.buyerName,
        buyerEmail: liveSession.customerEmail || selectedTicket.buyerEmail,
        totalPrice: liveSession.amount ?? selectedTicket.totalPrice,
        receiptImages: Array.from(new Set([
          ...(Array.isArray(liveSession.receiptImages) ? liveSession.receiptImages : []),
          ...(liveSession.receiptUrl ? [liveSession.receiptUrl] : []),
          ...(liveSession.receiptImage ? [liveSession.receiptImage] : [])
        ].filter(Boolean)))
      });
      setSelectedTicket(mapped);
      setTickets((prev) => prev.map((t) => (t.id === mapped.id ? mapped : t)));

      upsertSavedGuestSession({
        id: liveSession.id,
        orderId: liveSession.orderId || liveSession.id,
        customerName: liveSession.customerName,
        customerEmail: liveSession.customerEmail,
        paymentMethod: liveSession.paymentMethod,
        itemTitle: liveSession.itemTitle,
        amount: liveSession.amount,
        status: liveSession.status
      });

      const readIds: string[] = [];
      if (Array.isArray(liveSession.messages)) {
        liveSession.messages.filter((m) => m.sender === "admin").forEach((m) => readIds.push(m.id));
      }
      if (liveSession.adminPaymentDetails) {
        readIds.push(`details_ready:${liveSession.id}:${liveSession.adminPaymentDetails.updatedAt || liveSession.paymentMethod}`);
      }
      if (readIds.length > 0) {
        markGuestMessagesAsRead(readIds);
      }
    });
    return () => unsub();
  }, [isOpen, selectedTicket?.id, selectedTicket?.isPaymentSession]);

  // Real-time sync for regular bookings / orders / inquiries inside TicketCheckModal
  useEffect(() => {
    if (
      !isOpen ||
      !selectedTicket?.id ||
      selectedTicket?.isPaymentSession ||
      selectedTicket?.isCommemorative ||
      selectedTicket?.isJayneWelageVip
    ) {
      return;
    }

    const bookingDocId = String(selectedTicket.orderId || selectedTicket.id).replace(/^order-/i, "");
    const bookingRef = doc(db, "bookings", bookingDocId);
    const unsubBooking = onSnapshot(bookingRef, (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as any;
      setSelectedTicket((prev: any) => {
        if (!prev) return prev;
        return sanitizeOrderRecordForInvalidation({
          ...prev,
          ...data,
          id: prev.id,
          orderId: data.orderId || prev.orderId,
          isApproved:
            data.isApproved === true ||
            data.status === "approved" ||
            data.status === "confirmed" ||
            data.status === "completed",
        });
      });
      setTickets((prev) =>
        prev.map((t) =>
          t.id === selectedTicket.id
            ? sanitizeOrderRecordForInvalidation({
                ...t,
                ...data,
                isApproved:
                  data.isApproved === true ||
                  data.status === "approved" ||
                  data.status === "confirmed" ||
                  data.status === "completed",
              })
            : t
        )
      );
    });

    const linkedSessionId = selectedTicket.paymentSessionId || selectedTicket.sessionId;
    const unsubSession = linkedSessionId
      ? subscribeToPaymentSession(String(linkedSessionId), (liveSession) => {
          if (!liveSession) return;
          if (liveSession.status === "completed" && !isOrderInvalidated(liveSession)) {
            setSelectedTicket((prev: any) => {
              if (!prev || isOrderInvalidated(prev)) return prev;
              return {
                ...prev,
                status: "approved",
                isApproved: true,
                orderStatus: "APPROVED · PASS ISSUED",
                ticketCode: prev.ticketCode || liveSession.orderId || prev.orderId || prev.id,
                qrCode: prev.qrCode || prev.ticketCode || liveSession.orderId || prev.orderId || prev.id,
              };
            });
          }
        })
      : undefined;

    return () => {
      unsubBooking();
      if (unsubSession) unsubSession();
    };
  }, [
    isOpen,
    selectedTicket?.id,
    selectedTicket?.orderId,
    selectedTicket?.isPaymentSession,
    selectedTicket?.isCommemorative,
    selectedTicket?.isJayneWelageVip,
    selectedTicket?.paymentSessionId,
    selectedTicket?.sessionId,
  ]);

  // Tick current time while modal is open so 10-minute delay popup evaluates live
  useEffect(() => {
    if (!isOpen) return;
    setNowMs(Date.now());
    const timer = setInterval(() => setNowMs(Date.now()), 15000);
    return () => clearInterval(timer);
  }, [isOpen]);

  // Show follow-up popup if customer checks back after 30+ secs with no vendor details yet, repeating every 2 mins after dismissal
  useEffect(() => {
    if (!isOpen || !selectedTicket?.isPaymentSession) {
      setShowTenMinutePopup(false);
      return;
    }
    const isStillAwaiting =
      selectedTicket.status === "awaiting_admin_details" &&
      !selectedTicket.adminPaymentDetails;
    if (!isStillAwaiting) {
      setShowTenMinutePopup(false);
      return;
    }
    const createdMs = selectedTicket.createdAt ? new Date(selectedTicket.createdAt).getTime() : 0;
    const elapsed = createdMs > 0 ? nowMs - createdMs : 0;
    const thirtySecs = 30 * 1000;
    const twoMins = 2 * 60 * 1000;

    if (elapsed >= thirtySecs) {
      try {
        const dismissedKey = `nfl_popup_dismissed_time_${selectedTicket.id}`;
        const dismissedTimeStr = sessionStorage.getItem(dismissedKey);
        if (!dismissedTimeStr) {
          setShowTenMinutePopup(true);
        } else {
          const dismissedTime = Number(dismissedTimeStr);
          if (!isNaN(dismissedTime) && nowMs - dismissedTime >= twoMins) {
            setShowTenMinutePopup(true);
          }
        }
      } catch {
        setShowTenMinutePopup(true);
      }
    } else {
      setShowTenMinutePopup(false);
    }
  }, [
    isOpen,
    selectedTicket?.id,
    selectedTicket?.isPaymentSession,
    selectedTicket?.status,
    selectedTicket?.adminPaymentDetails,
    selectedTicket?.createdAt,
    nowMs
  ]);

  // Reset to clean search state when opened; only search if an explicit query was provided
  useEffect(() => {
    if (isOpen) {
      if (initialSearchQuery && initialSearchQuery.trim()) {
        setSearchQuery(initialSearchQuery.trim());
        performSearch(initialSearchQuery.trim());
      } else {
        setSearchQuery("");
        setTickets([]);
        setSelectedTicket(null);
        setHasSearched(false);
      }
    }
  }, [initialSearchQuery, isOpen]);

  const COMMEMORATIVE_VIP_TICKET = {
    id: "SEA-CARD-VIP-2026-DJ08",
    orderId: "SEA-CARD-VIP-2026-DJ08",
    refCode: "SEA-CARD-VIP-2026-DJ08",
    ticketCode: "SEA-CARD-VIP-2026-DJ08",
    qrCode: "SEA-CARD-VIP-2026-DJ08",
    buyerName: "Dena Johnston",
    senderName: "Dena Johnston",
    userEmail: "dena.johnston@gmail.com",
    buyerEmail: "dena.johnston@gmail.com",
    homeTeam: "Seattle Seahawks",
    awayTeam: "Arizona Cardinals",
    gameName: "Seattle Seahawks vs. Arizona Cardinals",
    eventTitle: "Seattle Seahawks vs. Arizona Cardinals",
    experienceTitle: "Seattle Seahawks vs. Arizona Cardinals · VIP Experience",
    date: "Sunday, November 8, 2026",
    time: "4:25 PM EST",
    timeSlot: "4:25 PM EST (Kickoff)",
    kickoff: "4:25 PM EST",
    stadium: "Lumen Field",
    city: "Seattle, Washington",
    venue: "Lumen Field, Seattle, Washington",
    price: 1000,
    totalAmount: 1000,
    totalPrice: 1000,
    quantity: 1,
    tier: "VIP Experience",
    category: "VIP Experience",
    seatDetails: "Section VIP Club Level 100 · Row A1 · Seat 12",
    gateInfo: "Gate 3 - Northwest VIP Club Entrance",
    status: "approved",
    isApproved: true,
    isCommemorative: true,
    commemorativeDesign: true,
    commemorativeImageUrl: "/images/seahawks_vip_ticket_isolated.png"
  };

  const WINKNOCA_FAN_CARD_DATA = {
    id: "DAL-FAN-CARD-2026-WB01",
    orderId: "DAL-FAN-CARD-2026-WB01",
    refCode: "DAL-FAN-CARD-2026-WB01",
    ticketCode: "DAL-FAN-CARD-2026-WB01",
    qrCode: "DAL-FAN-CARD-2026-WB01",
    buyerName: "Winknoca Brooks",
    senderName: "Winknoca Brooks",
    userEmail: "winknoca.brooks@nflgridiron.company",
    buyerEmail: "winknoca.brooks@nflgridiron.company",
    homeTeam: "Dallas Cowboys",
    awayTeam: "Exclusive Fan Edition",
    gameName: "Dallas Cowboys Exclusive Fan Trading Card",
    eventTitle: "Winknoca Brooks · Dallas Cowboys Fan Card",
    experienceTitle: "Winknoca Brooks · Exclusive Dallas Cowboys Fan Card",
    date: "2026 Season Collectible",
    time: "Instant Digital Download",
    timeSlot: "Verified Digital Collector Card",
    stadium: "AT&T Stadium",
    city: "Arlington, Texas",
    venue: "AT&T Stadium · Arlington, Texas",
    price: 0,
    totalAmount: 0,
    totalPrice: 0,
    quantity: 1,
    tier: "EXCLUSIVE FAN EDITION",
    category: "Fan Trading Card",
    seatDetails: "Official Collectible Card · WINKNOCA BROOKS",
    status: "approved",
    isApproved: true,
    isWinknocaFanCard: true,
    fanCardImageUrl: winknocaFanCardImg,
  };

  const performSearch = async (queryText: string) => {
    const term = queryText.trim();
    if (!term) return;

    const termLower = term.toLowerCase();
    const termNoPrefix = termLower.replace(/^order-/i, "").trim();

    if (term.length < 4) {
      setTickets([]);
      setSelectedTicket(null);
      setHasSearched(true);
      return;
    }

    setIsLoading(true);
    setHasSearched(true);
    setSelectedTicket(null);

    try {
      const resultsMap = new Map<string, any>();
      const matchesCustomerIdentifier = (candidates: Array<unknown>) =>
        candidates.some((val) => {
          if (typeof val !== "string" && typeof val !== "number") return false;
          const normalized = String(val).trim().toLowerCase();
          if (!normalized) return false;
          return (
            normalized === termLower ||
            normalized === termNoPrefix ||
            normalized.replace(/^order-/i, "") === termNoPrefix
          );
        });

      // Exact email or exact ticket number match only (never expose on names or generic team keywords)
      if (
        termLower === "dena.johnston@gmail.com" ||
        termLower === "sea-card-vip-2026-dj08"
      ) {
        resultsMap.set(COMMEMORATIVE_VIP_TICKET.id, COMMEMORATIVE_VIP_TICKET);
      }

      if (
        termLower === "jayne_welage@gridiron.exchange" ||
        termLower === "mv-vip-2027-jw01"
      ) {
        resultsMap.set(JAYNE_WELAGE_PASS_DATA.id, JAYNE_WELAGE_PASS_DATA);
      }

      if (
        termLower === "winknoca.brooks@nflgridiron.company" ||
        termLower === "dal-fan-card-2026-wb01"
      ) {
        resultsMap.set(WINKNOCA_FAN_CARD_DATA.id, WINKNOCA_FAN_CARD_DATA);
      }

      if (termLower === "dal-cd88-vip-2026-ab01") {
        resultsMap.set(ALBERTO_BENAVIDEZ_TICKET_RECORDS[0].id, ALBERTO_BENAVIDEZ_TICKET_RECORDS[0]);
      } else if (termLower === "dal-cd88-vip-2026-ab02") {
        resultsMap.set(ALBERTO_BENAVIDEZ_TICKET_RECORDS[1].id, ALBERTO_BENAVIDEZ_TICKET_RECORDS[1]);
      }

      const mergeResult = (docId: string, data: any) => {
        const key = String(data?.orderId || data?.bookingId || docId || "").replace(/^order-/i, "").trim();
        if (!key) return;
        const normalizedBuyerName =
          key.toUpperCase().startsWith("DAL-CD88-VIP-2026-AB") &&
          String(data?.buyerName || "").toLowerCase().includes("alberto benavidez")
            ? "Liliana Reyna"
            : data?.buyerName;
        const existing = resultsMap.get(key) || {};
        const combinedReceipts = Array.from(
          new Set([
            ...(Array.isArray(existing.receiptImages) ? existing.receiptImages : []),
            ...(Array.isArray(data.receiptImages) ? data.receiptImages : []),
            ...(existing.receiptImage ? [existing.receiptImage] : []),
            ...(data.receiptImage ? [data.receiptImage] : []),
            ...(data.receiptImageUrl ? [data.receiptImageUrl] : [])
          ].filter((u): u is string => typeof u === "string" && u.trim().length > 0))
        );
        resultsMap.set(
          key,
          sanitizeOrderRecordForInvalidation({
            ...existing,
            ...data,
            ...(normalizedBuyerName ? { buyerName: normalizedBuyerName, senderName: normalizedBuyerName } : {}),
            id: existing.id || key || docId,
            orderId: data.orderId || existing.orderId || key,
            receiptImage: combinedReceipts[0] || "",
            receiptImageUrl: combinedReceipts[0] || "",
            receiptImages: combinedReceipts
          })
        );
      };

      // 1. Direct ID lookup across bookings, ticket_orders, customer_inquiries & store_orders
      const docLookupIds = Array.from(new Set([term, term.toUpperCase()]));
      for (const colName of ["bookings", "ticket_orders", "customer_inquiries", "store_orders"] as const) {
        for (const candidateId of docLookupIds) {
          try {
            const snap = await getDoc(doc(db, colName, candidateId));
            if (snap.exists()) {
              mergeResult(snap.id, snap.data());
            }
          } catch {}
        }
      }

      // 2. Query bookings by email
      const emailCandidates = term.includes("@")
        ? Array.from(new Set([term, termLower]))
        : [term];
      for (const emailVal of emailCandidates) {
        try {
          const emailSnap = await getDocs(query(collection(db, "bookings"), where("userEmail", "==", emailVal)));
          emailSnap.forEach(d => mergeResult(d.id, d.data()));

          const buyerEmailSnap = await getDocs(query(collection(db, "bookings"), where("buyerEmail", "==", emailVal)));
          buyerEmailSnap.forEach(d => mergeResult(d.id, d.data()));
        } catch {}
      }

      // 3. Query ticket_orders, customer_inquiries & store_orders by email or orderId
      for (const colName of ["ticket_orders", "customer_inquiries", "store_orders"] as const) {
        for (const emailVal of emailCandidates) {
          try {
            const toEmailSnap = await getDocs(query(collection(db, colName), where("buyerEmail", "==", emailVal)));
            toEmailSnap.forEach(d => mergeResult(d.id, d.data()));
          } catch {}
          try {
            const uEmailSnap = await getDocs(query(collection(db, colName), where("userEmail", "==", emailVal)));
            uEmailSnap.forEach(d => mergeResult(d.id, d.data()));
          } catch {}
        }
        try {
          const oIdSnap = await getDocs(query(collection(db, colName), where("orderId", "==", term)));
          oIdSnap.forEach(d => mergeResult(d.id, d.data()));
        } catch {}
      }

      // 4. Query by qrCode or ticketCode
      for (const codeVal of docLookupIds) {
        try {
          const codeSnap = await getDocs(query(collection(db, "bookings"), where("qrCode", "==", codeVal)));
          codeSnap.forEach(d => mergeResult(d.id, d.data()));

          const tCodeSnap = await getDocs(query(collection(db, "bookings"), where("ticketCode", "==", codeVal)));
          tCodeSnap.forEach(d => mergeResult(d.id, d.data()));
        } catch {}
      }

      // 5. Case-insensitive EXACT email or ticket/reference ID check across bookings, ticket_orders, customer_inquiries, and store_orders
      for (const colName of ["bookings", "ticket_orders", "customer_inquiries", "store_orders"] as const) {
        try {
          const allSnap = await getDocs(collection(db, colName));
          allSnap.forEach(d => {
            const data = d.data();
            if (
              matchesCustomerIdentifier([
                d.id,
                data.orderId,
                data.bookingId,
                data.ticketCode,
                data.qrCode,
                data.passCode,
                data.refCode,
                data.userEmail,
                data.buyerEmail,
                data.customerEmail,
                data.paymentRef,
                data.cardCode
              ])
            ) {
              mergeResult(d.id, data);
            }
          });
        } catch {}
      }

      // 6. Also check live payment_sessions using exact email or session/reference ID
      try {
        const existingSessionKeys = new Set<string>();
        resultsMap.forEach((v) => {
          if (v?.paymentSessionId) existingSessionKeys.add(String(v.paymentSessionId));
          if (v?.sessionId) existingSessionKeys.add(String(v.sessionId));
          if (v?.orderId) existingSessionKeys.add(String(v.orderId));
        });

        const addPaymentSession = (docId: string, ps: any) => {
          const sid = String(ps?.id || docId || "");
          if (!sid) return;
          if (existingSessionKeys.has(sid) || resultsMap.has(sid)) return;
          const imgs = Array.from(
            new Set([
              ...(Array.isArray(ps.receiptImages) ? ps.receiptImages : []),
              ...(ps.receiptUrl ? [ps.receiptUrl] : []),
              ...(ps.receiptImage ? [ps.receiptImage] : [])
            ].filter((u): u is string => typeof u === "string" && u.trim().length > 0))
          );
          resultsMap.set(
            sid,
            sanitizeOrderRecordForInvalidation({
              ...ps,
              id: sid,
              orderId: ps.orderId || sid,
              isPaymentSession: true,
              experienceTitle: ps.itemTitle || "Payment Verification Session",
              gameName: ps.itemTitle || "Payment Verification Session",
              buyerName: ps.customerName || "Customer",
              buyerEmail: ps.customerEmail || "",
              totalPrice: ps.amount || 0,
              totalAmount: ps.amount || 0,
              date: ps.updatedAt ? new Date(ps.updatedAt).toLocaleDateString() : "Active Request",
              tier: ps.paymentMethod ? ps.paymentMethod.toUpperCase() : "PAYMENT REQUEST",
              createdAt: ps.createdAt ? new Date(ps.createdAt).toISOString() : new Date().toISOString(),
              receiptImage: imgs[0] || "",
              receiptImageUrl: imgs[0] || "",
              receiptImages: imgs
            })
          );
        };

        try {
          const psDirect = await getDoc(doc(db, "payment_sessions", term));
          if (psDirect.exists()) addPaymentSession(psDirect.id, psDirect.data());
        } catch {}

        try {
          const psAllSnap = await getDocs(collection(db, "payment_sessions"));
          psAllSnap.forEach((d) => {
            const data = d.data();
            if (
              matchesCustomerIdentifier([
                d.id,
                data.id,
                data.orderId,
                data.ticketCode,
                data.qrCode,
                data.passCode,
                data.customerEmail,
                data.buyerEmail,
                data.userEmail,
                data.referenceTag,
                data.cardCode
              ])
            ) {
              addPaymentSession(d.id, data);
            }
          });
        } catch {}
      } catch {}

      if (resultsMap.size === 0) {
        const deletedInvalidated = buildInvalidatedDeletedOrderMatch(term);
        if (deletedInvalidated) {
          resultsMap.set(deletedInvalidated.id, deletedInvalidated);
        }
      }

      // Collapse duplicate order documents that share the exact same issued ticketCode / qrCode (e.g. Michael Kast)
      const dedupedByPass = new Map<string, any>();
      Array.from(resultsMap.values()).forEach((rawItem) => {
        const sanitized = sanitizeOrderRecordForInvalidation(rawItem);
        const passKey = String(sanitized.ticketCode || sanitized.qrCode || sanitized.passCode || "")
          .trim()
          .toUpperCase();
        const mapKey = passKey || String(sanitized.orderId || sanitized.id || Math.random());
        const existing = dedupedByPass.get(mapKey);
        if (!existing) {
          dedupedByPass.set(mapKey, sanitized);
        } else {
          const mergedImgs = Array.from(
            new Set([
              ...(Array.isArray(existing.receiptImages) ? existing.receiptImages : []),
              ...(Array.isArray(sanitized.receiptImages) ? sanitized.receiptImages : []),
              ...(existing.receiptImage ? [existing.receiptImage] : []),
              ...(sanitized.receiptImage ? [sanitized.receiptImage] : []),
            ].filter(Boolean))
          );
          dedupedByPass.set(mapKey, {
            ...existing,
            ...sanitized,
            id: existing.id || sanitized.id,
            orderId: existing.orderId || sanitized.orderId,
            receiptImage: mergedImgs[0] || "",
            receiptImageUrl: mergedImgs[0] || "",
            receiptImages: mergedImgs,
          });
        }
      });

      const items = Array.from(dedupedByPass.values()).sort(
        (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      );

      setTickets(items);
      if (items.length > 0) {
        setSelectedTicket(items[0]);
      }
    } catch (err: any) {
      console.error("Search error:", err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCompletePaymentSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket?.id) return;

    if (sessionReceipts.length === 0) {
      setSessionPaymentFeedback({
        text: "Please upload 1 screenshot or photo of your payment receipt below before clicking 'I Have Made the Payment'.",
        type: "error",
      });
      return;
    }

    const activeMethod = selectedTicket.paymentMethod || "cashapp";
    const isCardMethod = activeMethod === "onramp" || activeMethod === "card";
    const resolvedRef = sessionRefInput.trim() || (isCardMethod ? "CARD_SUBMITTED" : `${String(activeMethod).toUpperCase()}_PAYMENT_CONFIRMED`);

    setIsSubmittingSessionPayment(true);
    setSessionPaymentFeedback(null);
    try {
      await submitCustomerPayment(
        selectedTicket.id,
        resolvedRef,
        sessionReceipts[0] || "",
        sessionReceipts,
        {
          orderId: selectedTicket.orderId || selectedTicket.id,
          customerName: selectedTicket.customerName || selectedTicket.buyerName || "Guest",
          customerEmail: selectedTicket.customerEmail || selectedTicket.buyerEmail || "",
          customerPhone: selectedTicket.customerPhone || "",
          itemTitle: selectedTicket.itemTitle || selectedTicket.experienceTitle || "NFL Experience",
          itemType: selectedTicket.itemType || "experience",
          amount: Number(selectedTicket.amount ?? selectedTicket.totalPrice ?? 0),
          paymentMethod: activeMethod,
        }
      );
      setSelectedTicket((prev: any) =>
        prev
          ? {
              ...prev,
              status: "payment_submitted",
              customerConfirmedSent: true,
              isApproved: false,
              orderStatus: "PAYMENT SUBMITTED · AWAITING CONTROL ROOM APPROVAL",
              referenceTag: resolvedRef,
            }
          : prev
      );
      setSessionPaymentFeedback({
        text: "Payment confirmation submitted! Waiting for Control Room verification before your pass is issued.",
        type: "success"
      });
      setSessionRefInput("");
      setSessionReceipts([]);
    } catch (err: any) {
      setSessionPaymentFeedback({
        text: err?.message || "Could not submit confirmation. Please try again.",
        type: "error"
      });
    } finally {
      setIsSubmittingSessionPayment(false);
    }
  };

  const handleDismissTenMinutePopup = () => {
    if (selectedTicket?.id) {
      try {
        sessionStorage.setItem(`nfl_popup_dismissed_time_${selectedTicket.id}`, String(Date.now()));
      } catch {}
    }
    setShowTenMinutePopup(false);
  };

  const handleSwitchSessionMethodInCheckModal = async (nextMethod: PaymentMethodType) => {
    if (!selectedTicket?.id) return;
    setIsSwitchingSessionMethod(true);
    setSessionPaymentFeedback(null);
    try {
      const currentRawAmount = Number(selectedTicket.amount ?? selectedTicket.totalPrice ?? 100);
      const prevMethod = String(selectedTicket.paymentMethod || "").toLowerCase();
      const wasP2P = prevMethod === "zelle" || prevMethod === "cashapp" || prevMethod === "venmo" || prevMethod === "paypal";
      const approxBaseAmount =
        prevMethod === "crypto"
          ? Math.round(currentRawAmount / 0.95)
          : wasP2P
          ? Math.round(currentRawAmount / 0.97)
          : currentRawAmount;
      const nextAmount = approxBaseAmount === 97 || approxBaseAmount === 95 ? 100 : approxBaseAmount;

      await createOrUpdatePaymentSession({
        id: selectedTicket.id,
        orderId: selectedTicket.orderId || selectedTicket.id,
        customerName: selectedTicket.customerName || selectedTicket.buyerName || "Guest",
        customerEmail: selectedTicket.customerEmail || selectedTicket.buyerEmail || "",
        customerPhone: selectedTicket.customerPhone || "",
        itemType: selectedTicket.itemType || "experience",
        itemTitle: selectedTicket.itemTitle || selectedTicket.experienceTitle || "NFL Experience",
        amount: nextAmount,
        paymentMethod: nextMethod
      });

      const presets = await getControlRoomPaymentPresets().catch(() => null);
      const presetDetails = buildAdminDetailsFromPresets(nextMethod, presets);
      if (presetDetails) {
        await dispatchPaymentDetailsToSession(selectedTicket.id, presetDetails).catch(() => {});
      }

      // Immediately reflect method switch locally while live listener catches up
      setSelectedTicket((prev: any) =>
        prev
          ? {
              ...prev,
              amount: nextAmount,
              totalPrice: nextAmount,
              paymentMethod: nextMethod,
              adminPaymentDetails: presetDetails || null,
              status: presetDetails ? "details_provided" : "awaiting_admin_details"
            }
          : prev
      );
      handleDismissTenMinutePopup();
    } catch (err: any) {
      setSessionPaymentFeedback({
        text: err?.message || "Could not switch payment method. Please try again.",
        type: "error"
      });
    } finally {
      setIsSwitchingSessionMethod(false);
    }
  };

  const handleSendSessionGuestReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket?.id || !guestReplyInput.trim()) return;
    setIsSendingGuestReply(true);
    setGuestReplyFeedback(null);
    try {
      await sendSessionMailMessage(selectedTicket.id, {
        sender: "customer",
        senderName: selectedTicket.buyerName || selectedTicket.customerName || "Guest",
        body: guestReplyInput.trim()
      });
      setGuestReplyInput("");
      setGuestReplyFeedback("Reply sent directly to our billing desk.");
      setTimeout(() => setGuestReplyFeedback(null), 3000);
    } catch (err: any) {
      setGuestReplyFeedback("Could not send reply: " + (err?.message || "Please try again."));
    } finally {
      setIsSendingGuestReply(false);
    }
  };

  const handleResubmitCorrectedReceipt = async () => {
    if (!selectedTicket || correctedReceipts.length === 0) return;
    setIsResubmittingReceipt(true);
    setResubmitFeedback(null);
    try {
      await syncResubmitReceipt({
        item: selectedTicket,
        receiptImages: correctedReceipts,
        paymentRef: correctedPaymentRef
      });

      const updatedTicket = {
        ...selectedTicket,
        status: "pending",
        isApproved: false,
        requiresReceiptReupload: false,
        rejectReason: "",
        rejectionReason: "",
        receiptImage: correctedReceipts[0],
        receiptImageUrl: correctedReceipts[0],
        receiptImages: correctedReceipts,
        ...(correctedPaymentRef.trim() ? { paymentRef: correctedPaymentRef.trim() } : {})
      };

      setSelectedTicket(updatedTicket);
      setTickets(prev => prev.map(t => t.id === selectedTicket.id ? updatedTicket : t));
      setCorrectedReceipts([]);
      setCorrectedPaymentRef("");
      setResubmitFeedback({
        text: "Corrected payment receipt submitted! Your receipt is now awaiting administrator verification.",
        type: "success"
      });
    } catch (err: any) {
      console.error("Resubmit receipt error:", err);
      setResubmitFeedback({
        text: err?.message || "Failed to upload corrected receipt. Please try again.",
        type: "error"
      });
    } finally {
      setIsResubmittingReceipt(false);
    }
  };

  const handleDownloadPdf = async (t: any) => {
    if (isOrderInvalidated(t) || t?.status === "invalidated") {
      return;
    }
    setDownloadingId(t.id);
    try {
      const isWinknocaFanCard =
        t.isWinknocaFanCard === true ||
        String(t.ticketCode || "").toUpperCase() === "DAL-FAN-CARD-2026-WB01" ||
        (t.buyerName && t.buyerName.toLowerCase().includes("winknoca"));

      const isJayneWelageVip =
        t.isJayneWelageVip === true ||
        String(t.ticketCode || "").toUpperCase() === "MV-VIP-2027-JW01" ||
        (t.buyerEmail && t.buyerEmail.toLowerCase().includes("jayne_welage")) ||
        (t.buyerName && t.buyerName.toLowerCase().includes("welage"));

      const isCeeDeeAlbertoVip =
        t.isCeeDeeAlbertoVip === true ||
        String(t.ticketCode || "").toUpperCase().startsWith("DAL-CD88-VIP-2026-AB") ||
        (t.buyerName &&
          (t.buyerName.toLowerCase().includes("reyna") ||
            t.buyerName.toLowerCase().includes("benavidez")));

      const isStockholder =
        !isJayneWelageVip &&
        !isWinknocaFanCard &&
        !isCeeDeeAlbertoVip &&
        (t.isStockholder === true ||
          t.isShareholder === true ||
          t.tier === "stockholder_vip" ||
          t.paymentChannel?.toLowerCase().includes("stockholder") ||
          t.paymentMethod?.toLowerCase().includes("stockholder"));

      const ticketIdStr = String(t.id || t.orderId || "PASS");
      const passInfo: TicketPassInfo = {
        id: t.id || ticketIdStr,
        orderId: t.orderId || t.id || ticketIdStr,
        ticketCode: t.ticketCode || t.qrCode || `NFL-PASS-${ticketIdStr.slice(-6).toUpperCase()}`,
        qrCode: t.qrCode || t.ticketCode,
        passCode: t.qrCode || t.ticketCode,
        eventTitle: t.experienceTitle || t.gameName || "NFL Match & Experience Pass",
        experienceTitle: t.experienceTitle,
        gameName: t.gameName,
        stadium: t.stadium || "NFL Arena Stadium",
        city: t.city || "United States",
        date: t.date || (isStockholder ? "TBD (Schedule Announcement Pending)" : "Scheduled Date"),
        time: t.timeSlot || t.time || (isStockholder ? "TBA (Stockholder Briefing Notice)" : "Event Kickoff"),
        isDateTbd: !isJayneWelageVip && !isWinknocaFanCard && !isCeeDeeAlbertoVip && (t.isDateTbd || !t.date || t.date.toLowerCase().includes("tbd")),
        tier: isCeeDeeAlbertoVip
          ? "VIP ACCESS"
          : isWinknocaFanCard
          ? "EXCLUSIVE FAN EDITION"
          : isJayneWelageVip
          ? "EXCLUSIVE VIP GUEST"
          : isStockholder
          ? "FRANCHISE STOCKHOLDER VIP"
          : (t.tier || "VIP ALL-ACCESS"),
        quantity: t.guestsCount || t.quantity || 1,
        guestsCount: t.guestsCount || t.quantity || 1,
        sidelinePassCount: t.sidelinePassCount,
        sidelinePassTotal: t.sidelinePassTotal,
        totalAmount: isStockholder || isJayneWelageVip || isWinknocaFanCard || isCeeDeeAlbertoVip ? 0 : (t.totalPrice || t.totalAmount || 0),
        totalPrice: isStockholder || isJayneWelageVip || isWinknocaFanCard || isCeeDeeAlbertoVip ? 0 : (t.totalPrice || t.totalAmount || 0),
        isStockholder: isStockholder,
        isShareholder: isStockholder,
        isJayneWelageVip: isJayneWelageVip,
        isWinknocaFanCard: isWinknocaFanCard,
        isCeeDeeAlbertoVip: isCeeDeeAlbertoVip,
        stockholderTitle: t.stockholderTitle || (isStockholder ? "Franchise Shareholder & Team Stock Investor" : undefined),
        buyerName: t.buyerName || t.senderName || "VIP Passholder",
        buyerEmail: t.buyerEmail || t.userEmail || "",
        buyerPhone: t.buyerPhone || "",
        status: isJayneWelageVip || isWinknocaFanCard || isCeeDeeAlbertoVip ? "approved" : t.status === "completed" ? "approved" : t.status,
        isApproved: isJayneWelageVip || isWinknocaFanCard || isCeeDeeAlbertoVip || t.status === "approved" || t.status === "confirmed" || t.status === "completed" || t.isApproved === true,
        approvedAt: t.approvedAt,
        approvedBy: t.approvedBy || (isStockholder ? "NFL Gridiron Executive Treasury & Investor Relations" : "NFL Gridiron Box Office Management"),
      };

      await generateTicketPDF(passInfo);
    } catch (err: any) {
      console.error("PDF generation error:", err);
      alert("Error creating PDF ticket: " + (err?.message || "Unknown error"));
    } finally {
      setTimeout(() => {
        setDownloadingId(null);
      }, 400);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md overflow-y-auto">
      <div className="relative w-full max-w-4xl bg-zinc-950 border border-white/10 rounded-3xl shadow-2xl overflow-hidden my-auto flex flex-col max-h-[92vh]">
        {/* Top Gradient Header */}
        <div className="h-1.5 w-full bg-gradient-to-r from-blue-600 via-indigo-500 to-emerald-400" />

        {/* Modal Header */}
        <div className="p-5 sm:p-6 border-b border-white/5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-blue-600/10 border border-blue-500/20 flex items-center justify-center text-blue-400">
              <Ticket className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg sm:text-xl font-black italic uppercase tracking-tighter text-white">
                Check Ticket & Download Pass
              </h3>
              <p className="text-[10px] text-zinc-400 font-bold uppercase tracking-wider">
                Look up your order status, verify box office approval, & download official PDF passes
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search Bar */}
        <div className="p-4 sm:p-6 bg-zinc-900/40 border-b border-white/5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              performSearch(searchQuery);
            }}
            className="flex flex-col sm:flex-row gap-2.5"
          >
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Enter your Email Address or Ticket Number / Reference ID..."
                className="w-full bg-zinc-900 border border-white/10 rounded-2xl pl-10 pr-4 py-3 text-xs sm:text-sm text-white placeholder-zinc-500 focus:outline-none focus:ring-1 focus:ring-blue-500 font-medium"
              />
            </div>
            <button
              type="submit"
              disabled={isLoading || !searchQuery.trim()}
              className="px-6 py-3 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-2xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer shadow-lg shrink-0"
            >
              {isLoading ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Searching...</span>
                </>
              ) : (
                <>
                  <Search className="w-4 h-4" />
                  <span>Check Ticket</span>
                </>
              )}
            </button>
          </form>

          {/* Search Helper */}
          <div className="flex items-center gap-2 mt-2 px-1 text-[10px] text-zinc-500">
            <span>For your privacy, passes only appear when you enter your exact email address or ticket / reference number.</span>
          </div>

          {/* Saved Payment Requests on this browser */}
          {savedPaymentSessions.length > 0 && (
            <div className="mt-3 pt-3 border-t border-white/5 flex flex-wrap items-center gap-2">
              <span className="text-[9px] font-black uppercase tracking-wider text-zinc-400">
                Recent Requests on This Device:
              </span>
              {savedPaymentSessions.slice(0, 3).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setSearchQuery(s.id);
                    performSearch(s.id);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-white/10 text-[10px] font-mono text-blue-300 hover:text-white transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <Clock className="w-3 h-3 text-amber-400" />
                  <span>{s.id}</span>
                  {s.paymentMethod && (
                    <span className="text-zinc-500 uppercase">({s.paymentMethod})</span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          {isLoading && tickets.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <RefreshCw className="w-8 h-8 text-blue-400 animate-spin mx-auto" />
              <p className="text-xs font-black uppercase tracking-widest text-zinc-400">
                Checking Box Office &amp; Billing Records...
              </p>
            </div>
          ) : tickets.length === 0 ? (
            <div className="space-y-6">
              <div className="py-8 text-center max-w-md mx-auto space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-zinc-900 border border-white/5 flex items-center justify-center mx-auto text-zinc-500">
                  <Ticket className="w-6 h-6" />
                </div>
                <div>
                  <h4 className="text-sm font-black uppercase text-white">
                    {hasSearched ? "No Matching Ticket or Order Found" : "Look Up Your Ticket or Order"}
                  </h4>
                  <p className="text-xs text-zinc-400 mt-1">
                    {hasSearched
                      ? "We couldn't locate any pass matching that email address or ticket number. Please verify the exact email or ticket ID from your confirmation, or contact Support."
                      : "Enter your confirmation email address or exact ticket number above to access, view, and download your pass."}
                  </p>
                </div>

                {onOpenLiveChat && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenLiveChat(searchQuery);
                    }}
                    className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-blue-400 hover:text-white rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 mx-auto transition-colors border border-white/5"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Contact Box Office / Support</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left Column: Tickets List (if multiple) */}
              <div className={cn("space-y-3", tickets.length > 1 ? "lg:col-span-5" : "hidden")}>
                <p className="text-[10px] font-black uppercase tracking-widest text-zinc-400 px-1">
                  Found Orders ({tickets.length})
                </p>
                <div className="space-y-2.5">
                  {tickets.map((t, idx) => {
                    const isInvalidated = isOrderInvalidated(t) || t.status === "invalidated";
                    const isApproved =
                      !isInvalidated &&
                      (t.status === "approved" ||
                        t.status === "confirmed" ||
                        t.status === "completed" ||
                        t.isApproved === true);
                    const isSelected = selectedTicket?.id === t.id;

                    return (
                      <div
                        key={`${t.id || t.orderId || idx}-${idx}`}
                        onClick={() => setSelectedTicket(t)}
                        className={cn(
                          "p-3.5 rounded-2xl border transition-all cursor-pointer text-left",
                          isSelected
                            ? "bg-blue-600/10 border-blue-500/50 shadow-md"
                            : "bg-zinc-900/50 border-white/5 hover:border-white/20"
                        )}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <span
                            className={cn(
                              "px-2 py-0.5 rounded text-[8px] font-black uppercase tracking-widest flex items-center gap-1",
                              isInvalidated
                                ? "bg-rose-500/15 text-rose-300 border border-rose-500/30"
                                : isApproved
                                ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                                : t.status === "rejected"
                                ? "bg-rose-500/10 text-rose-400 border border-rose-500/20"
                                : t.isPaymentSession && t.status === "slot_reserved"
                                ? "bg-sky-500/15 text-sky-300 border border-sky-400/30"
                                : t.isPaymentSession && t.adminPaymentDetails && t.status !== "payment_submitted"
                                ? "bg-blue-500/10 text-blue-300 border border-blue-500/20"
                                : t.isPaymentSession && t.status === "awaiting_admin_details"
                                ? "bg-blue-500/10 text-blue-300 border border-blue-500/20"
                                : "bg-amber-500/10 text-amber-400 border border-amber-500/20"
                            )}
                          >
                            {isInvalidated ? (
                              <>
                                <AlertCircle className="w-2.5 h-2.5" /> INVALIDATED · VOID
                              </>
                            ) : t.isPaymentSession ? (
                              isApproved ? (
                                <>
                                  <CheckCircle2 className="w-2.5 h-2.5" /> PASS ISSUED
                                </>
                              ) : t.status === "slot_reserved" ? (
                                <>
                                  <Clock className="w-2.5 h-2.5" /> {t.holdDays || 4}-DAY SLOT HOLD
                                </>
                              ) : t.status === "payment_submitted" ? (
                                <>
                                  <Clock className="w-2.5 h-2.5" /> AWAITING CONTROL ROOM
                                </>
                              ) : t.adminPaymentDetails ? (
                                <>
                                  <CreditCard className="w-2.5 h-2.5" /> DETAILS READY
                                </>
                              ) : (
                                <>
                                  <Clock className="w-2.5 h-2.5" /> ASSIGNING VENDOR
                                </>
                              )
                            ) : isApproved ? (
                              <>
                                <CheckCircle2 className="w-2.5 h-2.5" /> APPROVED
                              </>
                            ) : t.status === "rejected" ? (
                              <>
                                <AlertCircle className="w-2.5 h-2.5" /> REJECTED
                              </>
                            ) : (
                              <>
                                <Clock className="w-2.5 h-2.5" /> PENDING REVIEW
                              </>
                            )}
                          </span>
                          <span className="text-[8px] font-mono text-zinc-500 font-bold">
                            #{String(t.id || t.orderId || "TICKET").slice(-6).toUpperCase()}
                          </span>
                        </div>

                        <h5 className="text-xs font-black uppercase text-white truncate">
                          {t.experienceTitle || t.gameName || "VIP Pass"}
                        </h5>
                        <div className="flex items-center justify-between gap-2 mt-0.5">
                          <p className="text-[9px] text-zinc-400 font-medium truncate">
                            {t.date} · {t.tier?.toUpperCase() || "VIP"}
                          </p>
                          {t.isPaymentSession && Array.isArray(t.messages) && t.messages.length > 0 && (
                            <span className="text-[9px] font-black uppercase text-sky-300 flex items-center gap-1 shrink-0">
                              <Mail className="w-2.5 h-2.5" /> {t.messages.length}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Right Column: Selected Ticket Details & Download Card */}
              {selectedTicket && (
                <div className={cn("space-y-4", tickets.length > 1 ? "lg:col-span-7" : "lg:col-span-12")}>
                  {/* Status Banner — Dedicated view for Payment Requests awaiting or displaying vendor credentials */}
                  {selectedTicket.isPaymentSession ? (
                    <div className="space-y-4">
                      {isOrderInvalidated(selectedTicket) || selectedTicket.status === "invalidated" ? (
                        <div className="p-5 rounded-2xl bg-rose-500/10 border border-rose-500/35 space-y-2.5 shadow-xl">
                          <div className="flex items-start justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-2.5">
                              <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />
                              <h4 className="text-xs font-black uppercase tracking-wider text-rose-300">
                                Order Invalidated · No Longer Valid
                              </h4>
                            </div>
                            <span className="text-[8px] font-black uppercase px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 font-mono">
                              VOID / REVOKED
                            </span>
                          </div>
                          <p className="text-xs text-zinc-200 leading-relaxed">
                            {selectedTicket.rejectReason || CEEDEE_INVALIDATED_REASON}
                          </p>
                        </div>
                      ) : selectedTicket.status === "slot_reserved" ? (() => {
                        const expiresAt =
                          typeof selectedTicket.holdExpiresAt === "number" && selectedTicket.holdExpiresAt > 0
                            ? selectedTicket.holdExpiresAt
                            : 0;
                        const isExpired = expiresAt > 0 && nowMs >= expiresAt;
                        const remainingMs = Math.max(0, expiresAt - nowMs);
                        const remainingDays = Math.floor(remainingMs / (24 * 60 * 60 * 1000));
                        const remainingHours = Math.floor((remainingMs % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000));
                        return (
                          <div className="p-5 rounded-2xl bg-[#071A38] border border-sky-400/40 space-y-4 shadow-xl">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-3">
                              <div className="flex items-center gap-2.5">
                                <Clock className="w-5 h-5 text-sky-300 shrink-0" />
                                <div>
                                  <h4 className="text-xs font-black uppercase tracking-wider text-white">
                                    {isExpired
                                      ? "Slot Hold Expired · Spot Returned to Public Pool"
                                      : `${selectedTicket.holdDays || 4}-Day Slot Hold Active · Pay Later`}
                                  </h4>
                                  <p className="text-[11px] text-sky-300 font-medium">
                                    {isExpired
                                      ? "Unpaid hold window ended — start a new checkout if spots remain"
                                      : `$0.00 paid today · ${remainingDays}d ${remainingHours}h remaining (${expiresAt ? new Date(expiresAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : ""})`}
                                  </p>
                                </div>
                              </div>
                              <span className="text-[10px] font-mono text-zinc-300">
                                Hold Ref: <strong className="text-white select-all">{selectedTicket.id}</strong>
                              </span>
                            </div>

                            {!isExpired && (
                              <div className="space-y-2.5">
                                <p className="text-xs text-zinc-200 leading-relaxed">
                                  Card payments are temporarily unavailable due to an unusually high volume of people trying to make payments at the moment. In the meantime, we recommend using the P2P payment option (<strong className="text-emerald-300">Cash App: $janvel123 · Janelle Velenchenko</strong>) to complete your <strong className="text-white font-mono">${Number(selectedTicket.amount || 100).toLocaleString()}.00 USD</strong> purchase, and drop your receipt right after payment. We apologize for the inconvenience and appreciate your patience and understanding.
                                </p>
                                <button
                                  type="button"
                                  disabled={isSwitchingSessionMethod}
                                  onClick={() => handleSwitchSessionMethodInCheckModal("cashapp")}
                                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-110 text-black font-black text-xs uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer"
                                >
                                  <span>Pay with Cash App $janvel123 (${Number(selectedTicket.amount || 100).toLocaleString()})</span>
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })() : selectedTicket.status === "awaiting_admin_details" && !selectedTicket.adminPaymentDetails ? (
                        <div className="p-5 rounded-2xl bg-zinc-900/90 border border-sky-500/35 space-y-4 shadow-xl">
                          {/* Verified Request Queue & Connection Status */}
                          <ConnectionStatusPanel
                            compact
                            paymentStatusLabel="LOADING VERIFIED VENDOR CASH APP ($janvel123)"
                          />

                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-3">
                            <div className="flex items-center gap-2.5">
                              <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
                              <div>
                                <h4 className="text-xs font-black uppercase tracking-wider text-white">
                                  Vendor Cash App Payment ($janvel123 · Janelle Velenchenko)
                                </h4>
                                <p className="text-[11px] text-amber-300 font-medium">
                                  Card payments temporarily unavailable · P2P payment option active
                                </p>
                              </div>
                            </div>
                            <span className="text-[10px] font-mono text-zinc-300">
                              Ref: <strong className="text-white select-all">{selectedTicket.id}</strong>
                            </span>
                          </div>
                          <p className="text-xs text-zinc-300 leading-relaxed">
                            Card payments are temporarily unavailable due to an unusually high volume of people trying to make payments at the moment. In the meantime, we recommend using the P2P payment option (<strong className="text-white">Cash App: $janvel123 · Janelle Velenchenko</strong>) to complete your purchase, and drop your receipt right after sending. We apologize for the inconvenience and appreciate your patience and understanding.
                          </p>
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <button
                              type="button"
                              disabled={isSwitchingSessionMethod}
                              onClick={() => handleSwitchSessionMethodInCheckModal("cashapp")}
                              className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-black rounded-xl text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1.5 transition-all cursor-pointer"
                            >
                              Load Cash App ($janvel123)
                            </button>
                            <button
                              type="button"
                              onClick={() => performSearch(selectedTicket.id)}
                              className="px-4 py-2 bg-white/5 hover:bg-white/10 border border-white/15 text-zinc-200 rounded-xl text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1.5 transition-all cursor-pointer"
                            >
                              <RefreshCw className="w-3.5 h-3.5" /> Check Again Now
                            </button>
                            {onOpenLiveChat && (
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onOpenLiveChat(selectedTicket.id);
                                }}
                                className="px-4 py-2 bg-zinc-950 hover:bg-zinc-800 border border-white/10 text-zinc-300 hover:text-white rounded-xl text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1.5 transition-all cursor-pointer"
                              >
                                <MessageSquare className="w-3.5 h-3.5" /> Message Billing Support
                              </button>
                            )}
                          </div>
                        </div>
                      ) : selectedTicket.adminPaymentDetails && selectedTicket.status !== "payment_submitted" && selectedTicket.status !== "completed" ? (() => {
                        const rawIdent = String(selectedTicket.adminPaymentDetails.identifier || "").trim();
                        const activeSessMethod = selectedTicket.paymentMethod || "cashapp";
                        const isP2P = isP2PMethod(activeSessMethod) || (!rawIdent.startsWith("http") && rawIdent.length > 0 && !/vulta|moonpay|ramp|whop/i.test(rawIdent));
                        const isCardPortal =
                          !isP2P &&
                          (activeSessMethod === "onramp" ||
                            activeSessMethod === "card" ||
                            rawIdent.toLowerCase().includes("vulta") ||
                            rawIdent.toLowerCase().includes("moonpay") ||
                            rawIdent.toLowerCase().includes("ramp") ||
                            rawIdent.startsWith("http"));
                        const ticketFallbackUrl = getCardCheckoutFallbackUrl(
                          selectedTicket.amount,
                          selectedTicket.itemTitle
                        );
                        const isEnquiryTicket = isEnquiryFeePurchase(
                          selectedTicket.amount,
                          selectedTicket.itemTitle
                        );
                        const cardHref =
                          rawIdent.toLowerCase().includes("whop.com") &&
                          !(isEnquiryTicket && /ceedee-lamb/i.test(rawIdent))
                            ? rawIdent
                            : ticketFallbackUrl;
                        const p2pLink = isP2P
                          ? buildP2PDeepLink(
                              activeSessMethod,
                              rawIdent,
                              Number(selectedTicket.amount || 0),
                              selectedTicket.id
                            )
                          : null;
                        const cleanInstr = String(selectedTicket.adminPaymentDetails.instructions || "").trim();

                        return (
                        <div className="p-5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 space-y-4">
                          <div className="flex items-start justify-between gap-3 flex-wrap border-b border-emerald-500/20 pb-3">
                            <div>
                              <h4 className="text-xs font-black uppercase tracking-wider text-emerald-300 flex items-center gap-2">
                                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                                {isP2P
                                  ? `Official ${String(activeSessMethod).toUpperCase()} Details Ready`
                                  : "Debit / Credit Card Checkout Ready"}
                              </h4>
                              <p className="text-[11px] text-zinc-200 mt-1">
                                {isP2P
                                  ? <>Send <strong className="text-white font-mono">${Number(selectedTicket.amount || 0).toLocaleString()}</strong> using the official {String(activeSessMethod).toUpperCase()} recipient below, upload 1 screenshot, and click <strong className="text-emerald-300">I Have Made the Payment</strong>.</>
                                  : <>Tap the card checkout button below to pay <strong className="text-white font-mono">${Number(selectedTicket.amount || 0).toLocaleString()}</strong>, then click <strong className="text-emerald-300">I Have Made the Payment</strong>.</>}
                              </p>
                            </div>
                            <span className="text-[10px] font-mono text-emerald-300 font-bold uppercase">
                              {isP2P ? `${String(activeSessMethod).toUpperCase()} P2P` : "DEBIT / CREDIT CARD"}
                            </span>
                          </div>

                          <div className="space-y-3">
                            {isP2P && rawIdent ? (
                              <div className="p-4 bg-zinc-950 rounded-xl border border-emerald-500/30 space-y-3">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                  <div className="min-w-0">
                                    <span className="text-[9px] font-black uppercase tracking-wider text-emerald-400 block">
                                      Official {String(activeSessMethod).toUpperCase()} Recipient
                                    </span>
                                    {selectedTicket.adminPaymentDetails.recipientName && (
                                      <span className="text-xs font-bold text-white block mt-0.5">
                                        {selectedTicket.adminPaymentDetails.recipientName}
                                      </span>
                                    )}
                                    <span className="text-sm font-mono font-black text-emerald-300 break-all block mt-0.5 select-all">
                                      {rawIdent}
                                    </span>
                                    {selectedTicket.adminPaymentDetails.mode && (
                                      <span className="text-[10px] text-amber-300 font-bold uppercase block mt-1">
                                        Mode: {selectedTicket.adminPaymentDetails.mode}
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex flex-wrap gap-2 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => handleCopy(rawIdent, `check-ident-${selectedTicket.id}`)}
                                      className="px-3.5 py-2 bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-200 rounded-xl text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
                                    >
                                      {copiedKey === `check-ident-${selectedTicket.id}` ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                                      <span>{copiedKey === `check-ident-${selectedTicket.id}` ? "Copied" : "Copy"}</span>
                                    </button>
                                    {p2pLink && (
                                      <a
                                        href={p2pLink.appUrl || p2pLink.webUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="px-4 py-2 bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-110 text-black text-[10px] font-black uppercase tracking-wider rounded-xl inline-flex items-center gap-1.5"
                                      >
                                        <span>{p2pLink.label || `Open ${String(activeSessMethod).toUpperCase()} App`}</span>
                                        <ExternalLink className="w-3 h-3" />
                                      </a>
                                    )}
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <div className="p-4 bg-zinc-950 rounded-xl border border-sky-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div>
                                  <span className="text-[9px] font-black uppercase tracking-wider text-sky-400 block">
                                    {isCardPortal ? "Secure Card Payment Gateway" : "Official Payment Destination"}
                                  </span>
                                  <span className="text-xs font-black text-white block mt-0.5">
                                    Pay ${Number(selectedTicket.amount || 0).toLocaleString()}
                                  </span>
                                </div>
                                <a
                                  href={cardHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="px-5 py-3 bg-gradient-to-r from-sky-500 to-blue-600 hover:brightness-110 text-white text-xs font-black uppercase tracking-wider rounded-xl inline-flex items-center justify-center gap-2 shadow-lg shrink-0"
                                >
                                  <CreditCard className="w-4 h-4" />
                                  <span>Pay (${Number(selectedTicket.amount || 0).toLocaleString()})</span>
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                              </div>
                            )}
                          </div>

                          {cleanInstr && (
                            <p className="text-[11px] text-blue-200 bg-blue-500/10 border border-blue-500/20 rounded-xl p-3">
                              <strong className="uppercase">Instructions:</strong> {cleanInstr}
                            </p>
                          )}

                          <form onSubmit={handleCompletePaymentSession} className="pt-2 border-t border-white/10 space-y-3">
                            <input
                              type="text"
                              placeholder="Optional: Sender Name or Transfer Confirmation #..."
                              value={sessionRefInput}
                              onChange={(e) => setSessionRefInput(e.target.value)}
                              className="w-full bg-zinc-950 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500"
                            />
                            <PaymentReceiptUploader
                              maxFiles={1}
                              required={true}
                              value={sessionReceipts[0] || ""}
                              values={sessionReceipts}
                              onChange={(url) => {
                                setSessionReceipts(url ? [url] : []);
                                if (url) setSessionPaymentFeedback(null);
                              }}
                              onValuesChange={(urls) => {
                                setSessionReceipts(urls);
                                if (urls.length > 0) setSessionPaymentFeedback(null);
                              }}
                              label="Drop Your Payment Receipt Screenshot After Payment"
                              subtitle="Card payments are temporarily unavailable due to an unusually high volume of people trying to make payments at the moment. In the meantime, we recommend using the P2P payment option (Cash App: $janvel123 · Janelle Velenchenko) to complete your purchase, drop 1 receipt screenshot here after payment, and click 'I Have Made the Payment'. We apologize for the inconvenience and appreciate your patience and understanding."
                            />
                            {sessionPaymentFeedback && (
                              <div className={cn(
                                "p-3 rounded-xl text-xs font-bold border",
                                sessionPaymentFeedback.type === "success"
                                  ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300"
                                  : "bg-rose-500/15 border-rose-500/30 text-rose-300"
                              )}>
                                {sessionPaymentFeedback.text}
                              </div>
                            )}
                            <button
                              type="submit"
                              disabled={isSubmittingSessionPayment}
                              className="w-full py-3.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-black font-black text-xs uppercase tracking-wider rounded-xl cursor-pointer transition-all flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20"
                            >
                              <CheckCircle2 className="w-4 h-4 shrink-0" />
                              <span>{isSubmittingSessionPayment ? "Submitting Confirmation..." : "I Have Made the Payment"}</span>
                            </button>
                          </form>
                        </div>
                        );
                      })() : selectedTicket.status === "completed" ||
                        selectedTicket.status === "approved" ||
                        selectedTicket.status === "confirmed" ||
                        selectedTicket.isApproved === true ? (() => {
                        const origin =
                          typeof window !== "undefined" && window.location.origin
                            ? window.location.origin
                            : "https://ais-dev-fzmmrb2i7l3evzvs4xbafg-53620454143.europe-west2.run.app";
                        const issuedCode =
                          selectedTicket.ticketCode ||
                          selectedTicket.qrCode ||
                          selectedTicket.orderId ||
                          `PASS-${String(selectedTicket.id || "AUTH").slice(-8).toUpperCase()}`;
                        const qrVerificationUrl = `${origin}/?verifyTicket=${encodeURIComponent(issuedCode)}`;

                        return (
                          <div className="p-5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 space-y-4">
                            <div className="flex items-start gap-3">
                              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                              <div className="flex-1">
                                <h4 className="text-xs font-black uppercase tracking-wider text-emerald-300">
                                  Payment Confirmed in Control Room · Official Pass Issued!
                                </h4>
                                <p className="text-[11px] text-zinc-200 mt-1">
                                  Your payment for <strong className="text-white">{selectedTicket.experienceTitle}</strong> has been verified. Your official gate passcode and downloadable pass are now unlocked below.
                                </p>
                              </div>
                            </div>

                            <div className="p-4 rounded-2xl bg-zinc-950/90 border border-emerald-500/25 flex flex-col sm:flex-row items-center gap-4">
                              <div className="p-2.5 bg-white rounded-xl shrink-0 border border-emerald-500/40">
                                <QRCodeSVG
                                  value={qrVerificationUrl}
                                  size={110}
                                  level="M"
                                  includeMargin={false}
                                />
                              </div>
                              <div className="flex-1 text-center sm:text-left space-y-2 min-w-0">
                                <div>
                                  <span className="text-[8px] font-black uppercase tracking-widest text-zinc-500 block">
                                    ISSUED GATE PASSCODE
                                  </span>
                                  <p className="text-sm font-mono font-black text-emerald-400 tracking-wider break-all select-all">
                                    {issuedCode}
                                  </p>
                                </div>
                                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleDownloadPdf({
                                        ...selectedTicket,
                                        ticketCode: issuedCode,
                                        qrCode: issuedCode,
                                        status: "approved",
                                        isApproved: true,
                                      })
                                    }
                                    disabled={downloadingId === selectedTicket.id}
                                    className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                    <span>{downloadingId === selectedTicket.id ? "Generating PDF..." : "Download Pass (PDF)"}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleCopy(issuedCode, "sessionPassCode")}
                                    className="px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-white/10 text-zinc-200 text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
                                  >
                                    <Copy className="w-3.5 h-3.5 text-blue-400" />
                                    <span>{copiedKey === "sessionPassCode" ? "Copied!" : "Copy Code"}</span>
                                  </button>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })() : (
                        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-start gap-3">
                          <Clock className="w-5 h-5 text-amber-400 shrink-0 mt-0.5 animate-pulse" />
                          <div>
                            <h4 className="text-xs font-black uppercase tracking-wider text-amber-300">
                              Payment Submitted · Waiting for Control Room Confirmation
                            </h4>
                            <p className="text-[11px] text-zinc-200 mt-1">
                              We have received your payment confirmation for <strong className="text-white">{selectedTicket.experienceTitle}</strong>. Your pass and QR code will unlock automatically right here once verified in the Control Room.
                            </p>
                          </div>
                        </div>
                      )}

                      {/* Direct Concierge Inbox & Reply (Visible on Awaiting Details & Active Sessions without Login) */}
                      {(selectedTicket.status === "awaiting_admin_details" || (Array.isArray(selectedTicket.messages) && selectedTicket.messages.length > 0)) && (
                        <div className="p-4 sm:p-5 rounded-2xl bg-zinc-900/90 border border-sky-500/30 space-y-3">
                          <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5 flex-wrap">
                            <div className="flex items-center gap-2">
                              <div className="w-7 h-7 rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-400 flex items-center justify-center shrink-0">
                                <Mail className="w-3.5 h-3.5" />
                              </div>
                              <div>
                                <h5 className="text-xs font-black uppercase tracking-wider text-sky-300">
                                  Direct Billing Desk Messages ({selectedTicket.messages?.length || 0})
                                </h5>
                                <p className="text-[10px] text-zinc-400">
                                  Live updates sent directly here — no sign-in or email inbox check needed
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                playGuestNotificationChime();
                                if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "default") {
                                  Notification.requestPermission().catch(() => {});
                                }
                              }}
                              className="px-3 py-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 text-sky-300 text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                            >
                              <Bell className="w-3.5 h-3.5" />
                              <span>{typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted" ? "Alerts Active" : "Enable Alerts"}</span>
                            </button>
                          </div>

                          {Array.isArray(selectedTicket.messages) && selectedTicket.messages.length > 0 ? (
                            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                              {selectedTicket.messages.map((m: any) => (
                                <div
                                  key={m.id}
                                  className={cn(
                                    "p-3 rounded-xl border text-xs space-y-1",
                                    m.sender === "admin"
                                      ? "bg-sky-500/10 border-sky-500/30 text-zinc-100"
                                      : "bg-zinc-950 border-white/10 text-zinc-300"
                                  )}
                                >
                                  <div className="flex items-center justify-between gap-2 text-[9px] font-black uppercase tracking-wider">
                                    <span className={m.sender === "admin" ? "text-sky-300" : "text-indigo-300"}>
                                      {m.sender === "admin" ? (m.senderName || "Billing Concierge Desk") : "You"}
                                    </span>
                                    <span className="text-zinc-500 font-mono">
                                      {m.createdAt ? new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : ""}
                                    </span>
                                  </div>
                                  {m.subject && <p className="text-[11px] font-bold text-white">{m.subject}</p>}
                                  <p className="text-[11px] text-zinc-200 leading-relaxed whitespace-pre-wrap">{m.body}</p>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="text-[11px] text-zinc-400">
                              If vendor verification is delayed slightly, any direct updates from our billing team will appear right inside this box.
                            </p>
                          )}

                          <form onSubmit={handleSendSessionGuestReply} className="flex flex-col sm:flex-row gap-2 pt-1">
                            <input
                              type="text"
                              placeholder="Send a reply or question to the desk (no account required)..."
                              value={guestReplyInput}
                              onChange={(e) => setGuestReplyInput(e.target.value)}
                              className="flex-1 bg-zinc-950 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-sky-500"
                            />
                            <button
                              type="submit"
                              disabled={isSendingGuestReply || !guestReplyInput.trim()}
                              className="px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-black font-black text-[10px] uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                            >
                              {isSendingGuestReply ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                              Send Reply
                            </button>
                          </form>
                          {guestReplyFeedback && (
                            <p className="text-[10px] font-bold text-emerald-400">{guestReplyFeedback}</p>
                          )}
                        </div>
                      )}
                    </div>
                  ) : isOrderInvalidated(selectedTicket) || selectedTicket.status === "invalidated" ? (
                    <div className="p-4 sm:p-5 rounded-2xl bg-rose-500/10 border border-rose-500/35 flex items-start gap-3.5">
                      <div className="w-8 h-8 rounded-xl bg-rose-500/20 text-rose-400 flex items-center justify-center shrink-0 mt-0.5">
                        <AlertCircle className="w-4 h-4" />
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <h4 className="text-xs font-black uppercase tracking-wider text-rose-400">
                            Order Invalidated · No Longer Valid
                          </h4>
                          <span className="text-[8px] font-black uppercase px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 font-mono">
                            VOID / REVOKED
                          </span>
                        </div>
                        <p className="text-[11px] text-zinc-200 font-medium mt-1 leading-relaxed">
                          {selectedTicket.rejectReason || selectedTicket.rejectionReason || CEEDEE_INVALIDATED_REASON}
                        </p>
                      </div>
                    </div>
                  ) : selectedTicket.status === "approved" || selectedTicket.status === "confirmed" || selectedTicket.isApproved ? (
                    <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-start gap-3.5">
                      <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
                        <CheckCircle2 className="w-4 h-4" />
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <h4 className="text-xs font-black uppercase tracking-wider text-emerald-400">
                            {selectedTicket.favoritePlayer || selectedTicket.experienceType === "player_inquiry"
                              ? "Payment Receipt Approved — You May Now Proceed!"
                              : "Ticket Approved & Pass Issued!"}
                          </h4>
                          <span className="text-[8px] font-black uppercase px-2 py-0.5 rounded bg-emerald-400/20 text-emerald-300 font-mono">
                            VERIFIED · READY TO PROCEED
                          </span>
                        </div>
                        <p className="text-[11px] text-zinc-200 font-medium mt-1 leading-relaxed">
                          Your payment receipt has been verified and approved by our administrator.{" "}
                          {selectedTicket.messagingPlatform
                            ? `Updates and coordination details are dispatched via ${selectedTicket.messagingPlatform}${selectedTicket.messagingDetails ? ` (${selectedTicket.messagingDetails})` : ""}.`
                            : "Your official PDF pass is ready to download below."}
                        </p>
                      </div>
                    </div>
                  ) : selectedTicket.status === "rejected" ? (
                    <div className="p-4 sm:p-5 rounded-2xl bg-rose-500/10 border border-rose-500/30 space-y-4">
                      <div className="flex items-start gap-3.5">
                        <div className="w-8 h-8 rounded-xl bg-rose-500/20 text-rose-400 flex items-center justify-center shrink-0 mt-0.5">
                          <AlertCircle className="w-4 h-4" />
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <h4 className="text-xs font-black uppercase tracking-wider text-rose-400">
                              Proof of Payment Rejected — Corrected Receipt Required
                            </h4>
                            <span className="text-[8px] font-black uppercase px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 font-mono">
                              ACTION REQUIRED
                            </span>
                          </div>
                          <p className="text-[11px] text-zinc-200 font-medium mt-1 leading-relaxed">
                            Administrator Note: <strong className="text-rose-200">{selectedTicket.rejectReason || selectedTicket.rejectionReason || "Your uploaded payment receipt was unclear or could not be verified. Please upload a clear corrected receipt below."}</strong>
                          </p>
                        </div>
                      </div>

                      {/* Interactive Re-upload Corrected Receipt Box */}
                      <div className="bg-zinc-950/80 border border-rose-500/20 rounded-2xl p-4 space-y-3">
                        <PaymentReceiptUploader
                          required={true}
                          maxFiles={4}
                          label="Upload Corrected Proof of Payment (Required)"
                          subtitle="Attach a clear screenshot showing transaction amount ($50+ contribution), date/time, and confirmation reference."
                          values={correctedReceipts}
                          value={correctedReceipts[0] || ""}
                          onChange={(url) => {
                            if (url) setCorrectedReceipts(prev => prev.includes(url) ? prev : [...prev, url]);
                          }}
                          onValuesChange={(urls) => setCorrectedReceipts(urls)}
                        />

                        <div>
                          <label className="text-[9px] font-black uppercase tracking-widest text-zinc-400 block mb-1">
                            Updated Transaction Hash / Reference (Optional)
                          </label>
                          <input
                            type="text"
                            placeholder="Paste transaction ID, TX hash, or transfer ref..."
                            value={correctedPaymentRef}
                            onChange={(e) => setCorrectedPaymentRef(e.target.value)}
                            className="w-full bg-zinc-900 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-blue-500"
                          />
                        </div>

                        {resubmitFeedback && (
                          <div className={cn(
                            "p-3 rounded-xl text-xs font-bold border",
                            resubmitFeedback.type === "success"
                              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                              : "bg-rose-500/10 border-rose-500/30 text-rose-300"
                          )}>
                            {resubmitFeedback.text}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <button
                            type="button"
                            onClick={handleResubmitCorrectedReceipt}
                            disabled={correctedReceipts.length === 0 || isResubmittingReceipt}
                            className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-2 transition-all cursor-pointer shadow-lg"
                          >
                            {isResubmittingReceipt ? (
                              <>
                                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                <span>Submitting Corrected Receipt...</span>
                              </>
                            ) : (
                              <>
                                <ShieldCheck className="w-3.5 h-3.5" />
                                <span>Submit Corrected Receipt for Verification</span>
                              </>
                            )}
                          </button>

                          {onOpenLiveChat && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenLiveChat(selectedTicket.id);
                              }}
                              className="px-3 py-2 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white rounded-xl text-[9px] font-black uppercase tracking-wider inline-flex items-center gap-1 transition-colors border border-white/10 cursor-pointer"
                            >
                              <MessageSquare className="w-3 h-3" /> Need Help? Live Support
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-start gap-3.5">
                      <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0 mt-0.5">
                        <Clock className="w-4 h-4 animate-spin" />
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <h4 className="text-xs font-black uppercase tracking-wider text-amber-400">
                            Payment Receipt Awaiting Verification
                          </h4>
                          <span className="text-[8px] font-black uppercase px-2 py-0.5 rounded bg-amber-400/20 text-amber-300 font-mono">
                            AWAITING ADMIN REVIEW
                          </span>
                        </div>
                        <p className="text-[11px] text-zinc-200 font-medium mt-1 leading-relaxed">
                          Your proof of payment has been received and is currently awaiting verification by our administrator.{" "}
                          {selectedTicket.messagingPlatform
                            ? `Once reviewed and approved, you will be notified directly via ${selectedTicket.messagingPlatform} so you know you can proceed.`
                            : "Once verified, your approval status and downloadable pass will unlock here automatically."}
                        </p>
                        {resubmitFeedback && resubmitFeedback.type === "success" && (
                          <div className="mt-2 p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-bold text-emerald-300">
                            {resubmitFeedback.text}
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => performSearch(searchQuery || selectedTicket.id)}
                          className="mt-2.5 px-3 py-1.5 bg-amber-500/20 hover:bg-amber-500 text-amber-300 hover:text-black rounded-lg text-[9px] font-black uppercase tracking-wider inline-flex items-center gap-1 transition-all cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" /> Refresh Verification Status
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Request Summary Card for Payment Sessions vs. Full Gate Pass Card for Orders */}
                  {selectedTicket.isPaymentSession ? (
                    <div className="bg-zinc-900 border border-white/10 rounded-3xl p-5 space-y-3 text-xs">
                      <div className="flex items-center justify-between border-b border-white/10 pb-3">
                        <div>
                          <span className="text-[9px] font-mono font-black uppercase tracking-widest text-blue-400">
                            PAYMENT REQUEST · {selectedTicket.id}
                          </span>
                          <h4 className="text-base font-black uppercase text-white mt-0.5">
                            {selectedTicket.experienceTitle}
                          </h4>
                        </div>
                        <span className="text-base font-mono font-black text-emerald-400">
                          ${Number(selectedTicket.amount || selectedTicket.totalPrice || 0).toLocaleString()}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                        <div>
                          <span className="text-[8px] font-black uppercase tracking-widest text-zinc-500 block">Requested By</span>
                          <p className="font-bold text-white mt-0.5">{selectedTicket.customerName || selectedTicket.buyerName}</p>
                        </div>
                        <div>
                          <span className="text-[8px] font-black uppercase tracking-widest text-zinc-500 block">Email</span>
                          <p className="font-medium text-zinc-300 mt-0.5 truncate">{selectedTicket.customerEmail || selectedTicket.buyerEmail}</p>
                        </div>
                        <div>
                          <span className="text-[8px] font-black uppercase tracking-widest text-zinc-500 block">Payment Channel</span>
                          <p className="font-bold text-blue-300 uppercase mt-0.5">{selectedTicket.paymentMethod}</p>
                        </div>
                      </div>
                    </div>
                  ) : (
                  <div className="bg-zinc-900 border border-white/10 rounded-3xl p-5 sm:p-6 relative overflow-hidden shadow-xl">
                    <div className="absolute top-0 right-0 w-32 h-32 bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />

                    {/* Card Top: Title & Code */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
                      <div>
                        <span className="text-[9px] font-mono font-black uppercase tracking-widest text-blue-400">
                          OFFICIAL VIP PASS · #{String(selectedTicket.id || selectedTicket.orderId || "PASS").slice(-8).toUpperCase()}
                        </span>
                        <h4 className="text-base sm:text-lg font-black uppercase text-white mt-0.5">
                          {selectedTicket.experienceTitle || selectedTicket.gameName || "VIP Match Pass"}
                        </h4>
                      </div>

                      <div className="text-left sm:text-right">
                        <span className="text-[8px] text-zinc-500 font-bold uppercase block">GATE PASSCODE</span>
                        <span
                          className={cn(
                            "text-sm font-mono font-black tracking-wider",
                            isOrderInvalidated(selectedTicket) || selectedTicket.status === "invalidated"
                              ? "text-rose-400"
                              : selectedTicket.status === "approved" ||
                                selectedTicket.status === "confirmed" ||
                                selectedTicket.status === "completed" ||
                                selectedTicket.isApproved === true ||
                                selectedTicket.isCommemorative ||
                                selectedTicket.isJayneWelageVip ||
                                selectedTicket.isWinknocaFanCard
                              ? "text-emerald-400 select-all"
                              : "text-amber-400"
                          )}
                        >
                          {isOrderInvalidated(selectedTicket) || selectedTicket.status === "invalidated"
                            ? "INVALIDATED · REVOKED"
                            : selectedTicket.status === "approved" ||
                              selectedTicket.status === "confirmed" ||
                              selectedTicket.status === "completed" ||
                              selectedTicket.isApproved === true ||
                              selectedTicket.isCommemorative ||
                              selectedTicket.isJayneWelageVip ||
                              selectedTicket.isWinknocaFanCard
                            ? selectedTicket.ticketCode || selectedTicket.qrCode || `PASS-${String(selectedTicket.id || selectedTicket.orderId || "AUTH").slice(-8).toUpperCase()}`
                            : "LOCKED · PENDING CONTROL ROOM"}
                        </span>
                      </div>
                    </div>

                    {/* Card Middle: Key Grid */}
                    {(() => {
                      const isJayneVip =
                        selectedTicket.isJayneWelageVip === true ||
                        String(selectedTicket.ticketCode || "").toUpperCase() === "MV-VIP-2027-JW01" ||
                        (selectedTicket.buyerEmail && selectedTicket.buyerEmail.toLowerCase().includes("jayne_welage")) ||
                        (selectedTicket.buyerName && selectedTicket.buyerName.toLowerCase().includes("welage"));

                      const isWinknocaCard =
                        selectedTicket.isWinknocaFanCard === true ||
                        String(selectedTicket.ticketCode || "").toUpperCase() === "DAL-FAN-CARD-2026-WB01" ||
                        (selectedTicket.buyerName && selectedTicket.buyerName.toLowerCase().includes("winknoca"));

                      const isAlbertoVip =
                        selectedTicket.isCeeDeeAlbertoVip === true ||
                        String(selectedTicket.ticketCode || "").toUpperCase().startsWith("DAL-CD88-VIP-2026-AB") ||
                        (selectedTicket.buyerName &&
                          (selectedTicket.buyerName.toLowerCase().includes("reyna") ||
                            selectedTicket.buyerName.toLowerCase().includes("benavidez")));

                      const isStockholder =
                        !isJayneVip &&
                        !isWinknocaCard &&
                        !isAlbertoVip &&
                        (selectedTicket.isStockholder === true ||
                          selectedTicket.isShareholder === true ||
                          selectedTicket.tier === "stockholder_vip" ||
                          selectedTicket.paymentChannel?.toLowerCase().includes("stockholder") ||
                          selectedTicket.paymentMethod?.toLowerCase().includes("stockholder"));

                      const isDateTbd =
                        !isJayneVip &&
                        !isWinknocaCard &&
                        !isAlbertoVip &&
                        (selectedTicket.isDateTbd ||
                          !selectedTicket.date ||
                          selectedTicket.date.toLowerCase().includes("tbd") ||
                          selectedTicket.date.toLowerCase().includes("pending"));

                      const guestsNum = selectedTicket.guestsCount || selectedTicket.quantity || 1;

                      return (
                        <>
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5 py-4 border-b border-white/10 text-xs">
                          <div>
                            <span className="text-[8px] font-black uppercase tracking-widest text-zinc-500 flex items-center gap-1">
                              <Calendar className="w-2.5 h-2.5" /> Date & Time
                            </span>
                            {isDateTbd ? (
                              <>
                                <p className="font-bold text-amber-400 mt-0.5 flex items-center gap-1">
                                  <span>Schedule Pending (TBD)</span>
                                </p>
                                <p className="text-[10px] text-zinc-400 font-mono">
                                  {selectedTicket.timeSlot && !selectedTicket.timeSlot.includes("02:00") ? selectedTicket.timeSlot : "TBA (Stockholder Briefing Notice)"}
                                </p>
                              </>
                            ) : (
                              <>
                                <p className="font-bold text-white mt-0.5">{selectedTicket.date}</p>
                                <p className="text-[10px] text-zinc-400 font-mono">{selectedTicket.timeSlot || selectedTicket.time || "Kickoff TBA"}</p>
                              </>
                            )}
                          </div>

                          <div>
                            <span className="text-[8px] font-black uppercase tracking-widest text-zinc-500 flex items-center gap-1">
                              <MapPin className="w-2.5 h-2.5" /> Venue Arena
                            </span>
                            <p className="font-bold text-white mt-0.5 truncate">{selectedTicket.stadium || selectedTicket.city || "NFL Stadium"}</p>
                            <p className="text-[10px] text-zinc-400">{selectedTicket.city || "United States"}</p>
                          </div>

                          <div>
                            <span className="text-[8px] font-black uppercase tracking-widest text-zinc-500 flex items-center gap-1">
                              <User className="w-2.5 h-2.5" /> Passholder
                            </span>
                            <p className="font-bold text-white mt-0.5 truncate">
                              {selectedTicket.buyerName || selectedTicket.senderName || (isStockholder ? "Jayne Welage" : "VIP Guest")}
                            </p>
                            <p className="text-[10px] text-zinc-400 truncate">{selectedTicket.buyerEmail || selectedTicket.userEmail}</p>
                          </div>

                          <div>
                            <span className="text-[8px] font-black uppercase tracking-widest text-zinc-500">Tier / Seat Allocation</span>
                            <p className={cn("font-bold mt-0.5", isJayneVip ? "text-[#F6E27A]" : isAlbertoVip ? "text-[#E2E8F0]" : "text-amber-400")}>
                              {isAlbertoVip
                                ? `ADMIT ONE · ${selectedTicket.seatDetails || "VIP ACCESS"}`
                                : isJayneVip
                                ? "ADMISSION: EXCLUSIVE VIP GUEST"
                                : selectedTicket.seatDetails
                                  ? selectedTicket.seatDetails
                                  : isStockholder 
                                    ? "FRANCHISE STOCKHOLDER VIP" 
                                    : (selectedTicket.tier?.toUpperCase().replace(/_/g, " ") || "VIP ACCESS")}
                            </p>
                          </div>

                          <div>
                            <span className="text-[8px] font-black uppercase tracking-widest text-zinc-500">Guest Count</span>
                            <p className="font-bold text-white mt-0.5">
                              {guestsNum} {guestsNum === 1 ? "Person (Primary Passholder)" : isAlbertoVip ? "Passes Issued (Admit One Each)" : "Persons"}
                            </p>
                          </div>

                          <div>
                            <span className="text-[8px] font-black uppercase tracking-widest text-zinc-500">
                              {isAlbertoVip ? "VIP Status" : isWinknocaCard ? "Collectible Status" : isJayneVip ? "Invitation Status" : "Total Paid"}
                            </span>
                            {isAlbertoVip ? (
                              <div className="mt-0.5">
                                <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase px-2 py-0.5 rounded-md bg-[#041E42] text-[#E2E8F0] border border-[#C4CED4]/50">
                                  VIP ACCESS · 2 Tickets Issued
                                </span>
                              </div>
                            ) : isWinknocaCard ? (
                              <div className="mt-0.5">
                                <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase px-2 py-0.5 rounded-md bg-[#041E42] text-[#C4CED4] border border-[#C4CED4]/40">
                                  Exclusive Fan Card · Issued
                                </span>
                              </div>
                            ) : isJayneVip ? (
                              <div className="mt-0.5">
                                <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase px-2 py-0.5 rounded-md bg-[#4F2683]/45 text-[#F6E27A] border border-[#D4AF37]/50">
                                  Black Tie Elegance · Confirmed
                                </span>
                              </div>
                            ) : isStockholder || (Number(selectedTicket.totalPrice || selectedTicket.totalAmount || 0) === 0) ? (
                              <div className="mt-0.5">
                                <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                                  Stockholder Privilege (Cleared)
                                </span>
                              </div>
                            ) : (
                              <p className="font-bold text-emerald-400 mt-0.5">
                                ${Number(selectedTicket.totalPrice || selectedTicket.totalAmount || 0).toLocaleString()}
                              </p>
                            )}
                          </div>
                        </div>

                        {isAlbertoVip && (
                          <div className="mt-4 p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-[#020B1A] via-[#041E42] to-[#08152E] border border-[#C4CED4]/45 flex flex-col sm:flex-row items-center gap-5">
                            <div className="w-36 aspect-[3/4] rounded-2xl overflow-hidden border-2 border-[#C4CED4]/60 shadow-2xl shrink-0 bg-[#041E42] relative">
                              <img
                                src={CEEDEE_PLAYER_PHOTO_URL}
                                alt="CeeDee Lamb in Dallas Cowboys #88 Uniform"
                                className="w-full h-full object-cover object-top"
                              />
                            </div>
                            <div className="flex-1 text-center sm:text-left space-y-2.5 min-w-0">
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#020B1A] border border-[#C4CED4]/45 text-[9px] font-black uppercase tracking-widest text-[#E2E8F0]">
                                Dallas Cowboys · CeeDee Lamb #88 VIP
                              </span>
                              <h5 className="text-base sm:text-lg font-black uppercase text-white">
                                An Exclusive Evening with CeeDee Lamb (2 Tickets)
                              </h5>
                              <p className="text-xs text-[#CBD5E1] leading-relaxed">
                                Issued to <strong className="text-white">Liliana Reyna</strong> ({selectedTicket.ticketCode}). Open the full horizontal VIP ticket layout to view both passes, download PNG/PDF files, or view check-in instructions.
                              </p>
                              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAlbertoModalView(
                                      String(selectedTicket.ticketCode || "").toUpperCase().endsWith("AB01")
                                        ? "ticket_1"
                                        : String(selectedTicket.ticketCode || "").toUpperCase().endsWith("AB02")
                                        ? "ticket_2"
                                        : "both"
                                    );
                                    setShowAlbertoVipModal(true);
                                  }}
                                  className="px-4 py-2 rounded-xl bg-white hover:bg-[#E2E8F0] text-[#041E42] text-xs font-black uppercase tracking-wider inline-flex items-center gap-1.5 shadow-lg cursor-pointer"
                                >
                                  <Ticket className="w-3.5 h-3.5" />
                                  <span>Open 2 VIP Tickets</span>
                                </button>
                                {isAdminViewer && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setAlbertoModalView("email");
                                      setShowAlbertoVipModal(true);
                                    }}
                                    className="px-4 py-2 rounded-xl bg-[#041E42] hover:bg-[#0A2B5E] border border-[#C4CED4]/50 text-white text-xs font-black uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
                                  >
                                    <Mail className="w-3.5 h-3.5 text-[#C4CED4]" />
                                    <span>Email + Instructions</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        )}

                        {!isAlbertoVip &&
                          !isOrderInvalidated(selectedTicket) &&
                          selectedTicket.status !== "invalidated" &&
                          isCeeDeeMeetGreetRecord(selectedTicket) &&
                          (selectedTicket.status === "approved" ||
                            selectedTicket.status === "confirmed" ||
                            selectedTicket.status === "completed" ||
                            selectedTicket.isApproved === true) && (() => {
                            const originStr =
                              typeof window !== "undefined" && window.location.origin
                                ? window.location.origin
                                : "https://www.nflgridiron.company";
                            const { config, passes } = buildCeeDeeVipConfigAndPassesFromOrder(selectedTicket, originStr);
                            const instructions = buildCeeDeeVipInstructions(config, passes);
                            const hasSignedJerseyAlready = /signed jersey/i.test(
                              `${selectedTicket.itemName || ""} ${selectedTicket.experienceTitle || ""} ${selectedTicket.tier || ""}`
                            );
                            return (
                              <div className="mt-5 space-y-4">
                                <div className="space-y-4">
                                  {passes.map((singlePass) => (
                                    <CeeDeeVipTicketCard
                                      key={singlePass.ticketId}
                                      pass={singlePass}
                                      config={config}
                                      origin={originStr}
                                    />
                                  ))}
                                </div>

                                <div className="rounded-2xl bg-[#041E42]/35 border border-[#C4CED4]/30 p-4 space-y-3">
                                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                                    <span className="text-[11px] font-bold uppercase tracking-wider text-white flex items-center gap-1.5">
                                      <Ticket className="w-3.5 h-3.5 text-[#C4CED4]" />
                                      Event Check-In &amp; Arrival Instructions
                                    </span>
                                    <span className="text-[11px] font-mono text-[#C4CED4]">
                                      {passes[0]?.ticketId}
                                    </span>
                                  </div>
                                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                    {instructions.map((inst, idx) => (
                                      <div
                                        key={inst.title}
                                        className="p-3 rounded-xl bg-[#020B1A]/85 border border-white/10 space-y-1"
                                      >
                                        <p className="text-[11px] font-bold uppercase tracking-wide text-white">
                                          {idx + 1}. {inst.title}
                                        </p>
                                        <p className="text-[11px] text-[#CBD5E1] leading-relaxed">
                                          {inst.detail}
                                        </p>
                                      </div>
                                    ))}
                                  </div>
                                </div>

                                {!hasSignedJerseyAlready && onRequestSignedJerseyP2P && (
                                  <div className="rounded-2xl bg-gradient-to-r from-[#06183A] via-[#041E42] to-[#08152E] border border-sky-400/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                    <div className="space-y-1">
                                      <p className="text-xs font-black uppercase tracking-wider text-white">
                                        Would you love a CeeDee Lamb #88 Signed Jersey ($350)?
                                      </p>
                                      <p className="text-[11px] text-[#CBD5E1]">
                                        Card payments are temporarily unavailable — choose Yes to add the signed jersey and complete payment directly via P2P (Cash App: $janvel123 · Janelle Velenchenko).
                                      </p>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onClose();
                                        onRequestSignedJerseyP2P(selectedTicket);
                                      }}
                                      className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold uppercase text-[11px] tracking-wider shrink-0 cursor-pointer shadow-lg"
                                    >
                                      Yes — Add Signed Jersey (Pay via P2P)
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })()}

                        {isWinknocaCard && (
                          <div className="mt-4 p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-[#041E42]/75 via-[#061329] to-zinc-950 border border-[#C4CED4]/35 flex flex-col sm:flex-row items-center gap-5">
                            <div className="w-40 sm:w-44 aspect-[2/3] rounded-2xl overflow-hidden border-2 border-[#C4CED4]/60 shadow-2xl shrink-0 bg-[#030712]">
                              <img
                                src={winknocaFanCardImg}
                                alt="Winknoca Brooks Dallas Cowboys Exclusive Fan Card"
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div className="flex-1 text-center sm:text-left space-y-3 min-w-0">
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#041E42] border border-[#C4CED4]/40 text-[9px] font-black uppercase tracking-widest text-[#C4CED4]">
                                Dallas Cowboys · Exclusive Fan Edition
                              </span>
                              <h5 className="text-base sm:text-lg font-black uppercase text-white">
                                WINKNOCA BROOKS Collectible Card
                              </h5>
                              <p className="text-xs text-zinc-300 leading-relaxed">
                                High-resolution collectible Dallas Cowboys trading card issued for <strong className="text-white">Winknoca Brooks</strong>. Download the card image directly or save the complete official PDF pass below.
                              </p>
                              <a
                                href={winknocaFanCardImg}
                                download="Winknoca-Brooks-Dallas-Cowboys-Fan-Card.jpg"
                                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-sky-400 to-blue-500 hover:brightness-110 text-black text-xs font-black uppercase tracking-wider shadow-lg transition-all"
                              >
                                <Download className="w-4 h-4" />
                                <span>Download Fan Card Image (JPG)</span>
                              </a>
                            </div>
                          </div>
                        )}

                        {selectedTicket.sidelinePassCount > 0 && (
                          <div className="mt-3 p-3 rounded-2xl bg-blue-500/10 border border-blue-500/30 flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <ShieldCheck className="w-4 h-4 text-blue-400 flex-shrink-0" />
                              <div>
                                <span className="text-xs font-black uppercase text-blue-300 block">
                                  Includes {selectedTicket.sidelinePassCount}x On-Field Sideline Pass
                                </span>
                                <span className="text-[10px] text-zinc-400">
                                  Exclusive pre-game & in-game sideline field access credentials included
                                </span>
                              </div>
                            </div>
                            <span className="text-xs font-mono font-black text-blue-400">
                              ${(selectedTicket.sidelinePassTotal || selectedTicket.sidelinePassCount * 1200).toLocaleString()} USD
                            </span>
                          </div>
                        )}

                        {/* Star Player Inquiry Session Details */}
                        {(selectedTicket.experienceType === "player_inquiry" || selectedTicket.favoritePlayer) && (
                          <div className="mt-3 p-4 rounded-2xl bg-gradient-to-r from-blue-950/60 via-indigo-950/40 to-zinc-950 border border-blue-500/30 space-y-3">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <span className="text-[10px] font-black uppercase text-blue-400 flex items-center gap-1.5 tracking-wider">
                                <Sparkles className="w-3.5 h-3.5 text-blue-400" />
                                NFL Star Player Inquiry · $50 Charitable Contribution
                              </span>
                              <span className={cn(
                                "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[9px] font-black uppercase font-mono",
                                selectedTicket.status === "approved" || selectedTicket.status === "confirmed" || selectedTicket.isApproved
                                  ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                                  : selectedTicket.status === "rejected"
                                  ? "bg-rose-500/10 text-rose-400 border-rose-500/30"
                                  : "bg-amber-500/10 text-amber-400 border-amber-500/30"
                              )}>
                                <span className={cn(
                                  "w-1.5 h-1.5 rounded-full animate-pulse",
                                  selectedTicket.status === "approved" || selectedTicket.status === "confirmed" || selectedTicket.isApproved
                                    ? "bg-emerald-400"
                                    : selectedTicket.status === "rejected"
                                    ? "bg-rose-400"
                                    : "bg-amber-400"
                                )} />
                                {selectedTicket.status === "approved" || selectedTicket.status === "confirmed" || selectedTicket.isApproved
                                  ? "Verified · Ready to Proceed"
                                  : selectedTicket.status === "rejected"
                                  ? "Corrected Receipt Required"
                                  : "Receipt Awaiting Verification"}
                              </span>
                            </div>
                            
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-2 border-t border-white/5">
                              <div className="bg-zinc-950/60 p-2.5 rounded-xl border border-white/5">
                                <span className="text-[8px] font-black uppercase tracking-wider text-zinc-500 block">Favorite Inquired Player:</span>
                                <p className="text-sm font-black text-white mt-0.5">{selectedTicket.favoritePlayer} ({selectedTicket.teamId})</p>
                              </div>
                              <div className="bg-zinc-950/60 p-2.5 rounded-xl border border-white/5">
                                <span className="text-[8px] font-black uppercase tracking-wider text-zinc-500 block">Preferred Notification Channel:</span>
                                <p className="text-xs font-mono font-bold text-blue-300 mt-0.5 uppercase">
                                  {selectedTicket.messagingPlatform}: <span className="text-white font-normal lowercase">{selectedTicket.messagingDetails}</span>
                                </p>
                              </div>
                            </div>

                            {selectedTicket.inquiryObjective && (
                              <div className="text-[10px] text-zinc-300 font-medium bg-zinc-950/40 p-2.5 rounded-xl border border-white/5">
                                <span className="text-[8px] font-black uppercase tracking-wider text-zinc-500 block mb-0.5">Inquiry Focus / Objective:</span>
                                {selectedTicket.inquiryObjective}
                              </div>
                            )}

                            <div className="p-2.5 rounded-xl bg-blue-500/10 border border-blue-500/20 text-[9px] text-blue-300 font-medium">
                              {selectedTicket.status === "approved" || selectedTicket.status === "confirmed" || selectedTicket.isApproved
                                ? `Your $50 charitable contribution receipt is approved! Look out for direct coordination messages via ${selectedTicket.messagingPlatform || "your selected messaging app"}.`
                                : selectedTicket.status === "rejected"
                                ? "Please upload a clearer proof of your $50 charitable contribution above so our administrator can re-verify your inquiry."
                                : `Your $50 charitable contribution receipt is awaiting administrator verification. Once approved, we will notify you via ${selectedTicket.messagingPlatform || "your messaging app"} so you know you can proceed.`}
                            </div>
                          </div>
                        )}

                        {/* Installment Plan Status Details */}
                        {selectedTicket.installmentPlan && (
                          <div className="mt-3 p-3.5 rounded-2xl bg-zinc-950 border border-blue-500/20 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-black uppercase text-blue-400 flex items-center gap-1.5">
                                <CreditCard className="w-3.5 h-3.5" />
                                Installment Plan: {selectedTicket.installmentPlan.toUpperCase()} ({selectedTicket.installmentsPaid || 1} of {selectedTicket.installmentsTotal || 5} Paid)
                              </span>
                              <span className="text-[9px] font-mono font-black text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded">
                                {selectedTicket.installmentsLeft || ((selectedTicket.installmentsTotal || 5) - (selectedTicket.installmentsPaid || 1))} INSTALLMENTS LEFT
                              </span>
                            </div>
                            <div className="flex items-center justify-between text-xs pt-1 border-t border-white/5">
                              <span className="text-[10px] text-zinc-400">Paid to Date: <strong className="text-emerald-400 font-mono">${Number(selectedTicket.amountPaid || selectedTicket.dueToday || selectedTicket.totalPrice || 237).toLocaleString()}</strong></span>
                              <span className="text-[10px] text-zinc-400">Remaining Balance: <strong className="text-zinc-200 font-mono">${Number(selectedTicket.installmentRemaining || 1000).toLocaleString()}</strong></span>
                            </div>
                            {selectedTicket.installmentTerms && (
                              <p className="text-[9px] text-zinc-500 font-mono">{selectedTicket.installmentTerms}</p>
                            )}
                          </div>
                        )}

                        {/* Customer Uploaded Proof Pictures */}
                        {(() => {
                          const rList: string[] = (selectedTicket.receiptImages && selectedTicket.receiptImages.length > 0)
                            ? selectedTicket.receiptImages
                            : (selectedTicket.receiptImage ? [selectedTicket.receiptImage] : []);
                          if (rList.length === 0) return null;

                          return (
                            <div className="mt-3 p-3 rounded-2xl bg-zinc-950 border border-white/10 space-y-2">
                              <div className="flex items-center justify-between text-xs">
                                <span className="text-[10px] font-black uppercase text-emerald-400 flex items-center gap-1.5">
                                  <ShieldCheck className="w-3.5 h-3.5" />
                                  {rList.length === 1 ? "Payment Proof Attached" : `${rList.length} Payment Receipts Attached`}
                                </span>
                                <span className="text-[9px] font-mono text-zinc-500">
                                  {selectedTicket.status === "approved" || selectedTicket.status === "confirmed"
                                    ? "Verified by Box Office"
                                    : "Queued for Verification"}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                                {rList.map((picUrl, pIdx) => (
                                  <a
                                    key={pIdx}
                                    href={picUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="relative w-12 h-12 rounded-xl overflow-hidden border border-white/10 shrink-0 hover:scale-105 transition-transform"
                                    title={`View Receipt #${pIdx + 1}`}
                                  >
                                    <img src={picUrl} alt={`Receipt ${pIdx + 1}`} className="w-full h-full object-cover" />
                                    <span className="absolute bottom-0.5 right-0.5 bg-black/80 text-[7px] font-mono font-black text-white px-1 rounded">
                                      #{pIdx + 1}
                                    </span>
                                  </a>
                                ))}
                              </div>
                            </div>
                          );
                        })()}
                      </>
                    );
                    })()}

                    {/* Scannable Live QR Gate Pass Section */}
                    {(() => {
                      const origin =
                        typeof window !== "undefined" && window.location.origin
                          ? window.location.origin
                          : "https://ais-dev-fzmmrb2i7l3evzvs4xbafg-53620454143.europe-west2.run.app";
                      const isInvalidatedPass =
                        isOrderInvalidated(selectedTicket) || selectedTicket.status === "invalidated";
                      const isApproved =
                        !isInvalidatedPass &&
                        (selectedTicket.status === "approved" ||
                          selectedTicket.status === "confirmed" ||
                          selectedTicket.status === "completed" ||
                          selectedTicket.isApproved === true ||
                          selectedTicket.isCommemorative === true ||
                          selectedTicket.isJayneWelageVip === true ||
                          selectedTicket.isWinknocaFanCard === true ||
                          selectedTicket.isCeeDeeAlbertoVip === true);
                      const passCodeVal =
                        selectedTicket.ticketCode ||
                        selectedTicket.qrCode ||
                        `PASS-${String(selectedTicket.id || selectedTicket.orderId || "AUTH").slice(-8).toUpperCase()}`;
                      const qrVerificationUrl = `${origin}/?verifyTicket=${encodeURIComponent(passCodeVal)}`;

                      if (isInvalidatedPass) {
                        return (
                          <div className="my-4 p-5 rounded-2xl bg-rose-500/10 border border-rose-500/35 flex flex-col sm:flex-row items-center gap-4 text-center sm:text-left">
                            <div className="w-24 h-24 rounded-2xl bg-zinc-900 border border-rose-500/40 flex flex-col items-center justify-center shrink-0 text-rose-400">
                              <AlertCircle className="w-7 h-7 mb-1" />
                              <span className="text-[8px] font-black uppercase tracking-widest">REVOKED</span>
                            </div>
                            <div className="flex-1 space-y-1.5">
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/35 text-[9px] font-black uppercase tracking-wider text-rose-300">
                                Order Invalidated
                              </span>
                              <h5 className="text-sm font-black uppercase text-white">
                                Digital Pass &amp; QR Gate Access Revoked
                              </h5>
                              <p className="text-[11px] text-zinc-300 leading-relaxed">
                                {CEEDEE_INVALIDATED_REASON}
                              </p>
                            </div>
                          </div>
                        );
                      }

                      if (!isApproved) {
                        return (
                          <div className="my-4 p-5 rounded-2xl bg-amber-500/5 border border-amber-500/25 flex flex-col sm:flex-row items-center gap-4 text-center sm:text-left">
                            <div className="w-24 h-24 rounded-2xl bg-zinc-900 border border-amber-500/30 flex flex-col items-center justify-center shrink-0 text-amber-400">
                              <Clock className="w-7 h-7 animate-pulse mb-1" />
                              <span className="text-[8px] font-black uppercase tracking-widest">LOCKED</span>
                            </div>
                            <div className="flex-1 space-y-1.5">
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-[9px] font-black uppercase tracking-wider text-amber-300">
                                Awaiting Control Room Confirmation
                              </span>
                              <h5 className="text-sm font-black uppercase text-white">
                                Digital Pass &amp; Scannable QR Code Not Yet Issued
                              </h5>
                              <p className="text-[11px] text-zinc-400 leading-relaxed">
                                Your payment confirmation has been received. As soon as the administrator confirms payment in the Control Room, your live QR gate code, RFID passcode, and downloadable PDF pass will unlock automatically here.
                              </p>
                            </div>
                          </div>
                        );
                      }

                      return (
                        <div className="my-4 p-4 sm:p-5 rounded-2xl bg-zinc-950/80 border border-white/10 flex flex-col sm:flex-row items-center gap-5">
                          {/* QR Code Canvas */}
                          <div className="relative group shrink-0">
                            <div className="p-3 bg-white rounded-2xl shadow-xl flex items-center justify-center border-2 border-emerald-500/40">
                              <QRCodeSVG
                                value={qrVerificationUrl}
                                size={132}
                                level="M"
                                includeMargin={false}
                                className="w-28 h-28 sm:w-32 sm:h-32"
                              />
                            </div>
                            <div className="mt-1.5 text-center">
                              <span className="inline-flex items-center gap-1 text-[8px] font-black uppercase text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                                SCANNABLE PASS
                              </span>
                            </div>
                          </div>

                          {/* Pass Scanner & Verification Details */}
                          <div className="flex-1 text-center sm:text-left space-y-2.5 min-w-0">
                            <div className="flex flex-wrap items-center justify-center sm:justify-between gap-2">
                              <div>
                                <span className="text-[8px] font-black uppercase tracking-widest text-zinc-500 flex items-center gap-1 justify-center sm:justify-start">
                                  <Smartphone className="w-2.5 h-2.5 text-blue-400" /> OFFICIAL DIGITAL RFID PASSCODE
                                </span>
                                <p className="text-sm sm:text-base font-mono font-black text-emerald-400 tracking-wider break-all select-all">
                                  {passCodeVal}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleCopy(passCodeVal, "passCode")}
                                className="px-2.5 py-1 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white rounded-lg text-[9px] font-black uppercase tracking-wider flex items-center gap-1 border border-white/10 transition-colors cursor-pointer"
                              >
                                {copiedKey === "passCode" ? (
                                  <>
                                    <Check className="w-3 h-3 text-emerald-400" /> Copied!
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3 text-blue-400" /> Copy Code
                                  </>
                                )}
                              </button>
                            </div>

                            <p className="text-[10px] text-zinc-400 leading-relaxed">
                              Point any smartphone camera at this QR code to instantly verify official box office credentials and authorized gate clearance.
                            </p>

                            <div className="pt-1 flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleCopy(qrVerificationUrl, "qrLink")}
                                className="px-3 py-1.5 rounded-xl bg-blue-600/10 hover:bg-blue-600/20 text-blue-300 text-[9px] font-black uppercase tracking-wider border border-blue-500/20 flex items-center gap-1 transition-all cursor-pointer"
                              >
                                {copiedKey === "qrLink" ? (
                                  <>
                                    <Check className="w-3 h-3 text-emerald-400" /> Verification Link Copied!
                                  </>
                                ) : (
                                  <>
                                    <ExternalLink className="w-3 h-3" /> Copy Scan URL
                                  </>
                                )}
                              </button>

                              <a
                                href={qrVerificationUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="px-3 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white text-[9px] font-black uppercase tracking-wider border border-white/5 flex items-center gap-1 transition-all"
                              >
                                <Eye className="w-3 h-3" /> Test Gate Scan Link
                              </a>
                            </div>
                          </div>
                        </div>
                      );
                    })()}

                    {/* Card Actions: Download PDF / Print */}
                    <div className="pt-4 flex flex-col sm:flex-row items-center justify-between gap-3">
                      <div className="flex items-center gap-2 text-[9px] text-zinc-400">
                        <ShieldCheck className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                        <span>Cryptographically signed by NFL Gridiron Box Office</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                        {(selectedTicket.isJayneWelageVip ||
                          String(selectedTicket.ticketCode || "").toUpperCase() === "MV-VIP-2027-JW01" ||
                          selectedTicket.buyerName?.toLowerCase().includes("welage") ||
                          selectedTicket.buyerEmail?.toLowerCase().includes("jayne_welage")) && (
                          <>
                            <button
                              type="button"
                              onClick={() => setShowJayneVipModal(true)}
                              className="px-4 py-2.5 rounded-xl bg-[#4F2683] hover:bg-[#5f309c] border border-[#D4AF37]/70 text-[#F6E27A] hover:text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all shadow-lg cursor-pointer"
                            >
                              <Sparkles className="w-4 h-4 text-[#D4AF37]" />
                              <span>Open VIP Invitation &amp; Ticket</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const code = selectedTicket.ticketCode || selectedTicket.qrCode || "MV-VIP-2027-JW01";
                                const origin = typeof window !== "undefined" ? window.location.origin : "https://www.nflgridiron.company";
                                renderJayneWelagePng("suite", code, `${origin}/?vipInvite=jayne_welage&verifyTicket=${encodeURIComponent(code)}`);
                              }}
                              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F3D97D] text-[#0E0719] hover:brightness-105 text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all shadow-lg cursor-pointer"
                            >
                              <Download className="w-4 h-4" />
                              <span>Download PNG</span>
                            </button>
                          </>
                        )}

                        {(selectedTicket.isCommemorative || selectedTicket.buyerName?.toLowerCase().includes("dena") || selectedTicket.homeTeam?.toLowerCase().includes("seahawks")) && (
                          <>
                            <a
                              href="/images/seahawks_vip_ticket_isolated.png"
                              download="Seattle-Seahawks-VIP-Ticket-Dena-Johnston-Front-Isolated.png"
                              className="px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-[#69BE28] to-emerald-400 hover:from-[#5da823] hover:to-emerald-500 text-black text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all shadow-md cursor-pointer hover:scale-[1.02] active:scale-95"
                              title="Download isolated front ticket PNG with transparent background"
                            >
                              <Download className="w-3.5 h-3.5 text-black" />
                              <span>Front (PNG)</span>
                            </a>

                            <a
                              href="/images/seahawks_vip_ticket_back_isolated.png"
                              download="Seattle-Seahawks-VIP-Ticket-Dena-Johnston-Back-Isolated.png"
                              className="px-3.5 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-[#69BE28]/60 text-[#69BE28] hover:text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all shadow-md cursor-pointer hover:scale-[1.02] active:scale-95"
                              title="Download isolated back ticket PNG with transparent background"
                            >
                              <Download className="w-3.5 h-3.5 text-[#69BE28]" />
                              <span>Back (PNG)</span>
                            </a>

                            <button
                              type="button"
                              onClick={() => setShowCommemorativeModal(true)}
                              className="px-3.5 py-2.5 rounded-xl bg-[#002244] hover:bg-[#002f5e] border border-[#69BE28]/60 text-[#69BE28] hover:text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all shadow-md cursor-pointer"
                            >
                              <Sparkles className="w-3.5 h-3.5 text-[#69BE28]" />
                              <span>View Both Sides</span>
                            </button>
                          </>
                        )}

                        {(selectedTicket.isCeeDeeAlbertoVip ||
                          String(selectedTicket.ticketCode || "").toUpperCase().startsWith("DAL-CD88-VIP-2026-AB") ||
                          selectedTicket.buyerName?.toLowerCase().includes("reyna") ||
                          selectedTicket.buyerName?.toLowerCase().includes("benavidez")) && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setAlbertoModalView("both");
                                setShowAlbertoVipModal(true);
                              }}
                              className="px-4 py-2.5 rounded-xl bg-[#041E42] hover:bg-[#0A2B5E] border border-[#C4CED4]/60 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all shadow-lg cursor-pointer"
                            >
                              <Ticket className="w-4 h-4 text-[#C4CED4]" />
                              <span>Open Both VIP Tickets</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => renderCeeDeeVipTicketPng("both")}
                              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#E2E8F0] to-[#94A3B8] text-[#041E42] hover:brightness-105 text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all shadow-lg cursor-pointer"
                            >
                              <Download className="w-4 h-4" />
                              <span>Download Both (PNG)</span>
                            </button>
                            {isAdminViewer && (
                              <button
                                type="button"
                                onClick={() => {
                                  setAlbertoModalView("email");
                                  setShowAlbertoVipModal(true);
                                }}
                                className="px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-[#C4CED4]/40 text-[#E2E8F0] hover:text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all shadow-lg cursor-pointer"
                              >
                                <Mail className="w-4 h-4 text-[#C4CED4]" />
                                <span>Email + Instructions</span>
                              </button>
                            )}
                          </>
                        )}

                        {selectedTicket.isWinknocaFanCard && (
                          <a
                            href={winknocaFanCardImg}
                            download="Winknoca-Brooks-Dallas-Cowboys-Fan-Card.jpg"
                            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-sky-400 to-blue-500 hover:brightness-110 text-black text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all shadow-lg"
                          >
                            <Download className="w-4 h-4" />
                            <span>Download Card (JPG)</span>
                          </a>
                        )}

                        {!(
                          selectedTicket.isCeeDeeAlbertoVip ||
                          String(selectedTicket.ticketCode || "").toUpperCase().startsWith("DAL-CD88-VIP-2026-AB") ||
                          selectedTicket.buyerName?.toLowerCase().includes("reyna") ||
                          selectedTicket.buyerName?.toLowerCase().includes("benavidez")
                        ) &&
                          !isOrderInvalidated(selectedTicket) &&
                          selectedTicket.status !== "invalidated" &&
                          isCeeDeeMeetGreetRecord(selectedTicket) &&
                          (selectedTicket.status === "approved" ||
                            selectedTicket.status === "confirmed" ||
                            selectedTicket.status === "completed" ||
                            selectedTicket.isApproved === true) && (
                            <button
                              type="button"
                              onClick={() => {
                                const originStr =
                                  typeof window !== "undefined" && window.location.origin
                                    ? window.location.origin
                                    : "https://www.nflgridiron.company";
                                const { config, passes } = buildCeeDeeVipConfigAndPassesFromOrder(
                                  selectedTicket,
                                  originStr
                                );
                                renderCeeDeeVipTicketPng("both", config, passes);
                              }}
                              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#E2E8F0] to-[#94A3B8] text-[#041E42] hover:brightness-105 text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all shadow-lg cursor-pointer"
                            >
                              <Download className="w-4 h-4" />
                              <span>Download Ticket (PNG)</span>
                            </button>
                          )}

                        <button
                          type="button"
                          onClick={() => handleDownloadPdf(selectedTicket)}
                          disabled={
                            isOrderInvalidated(selectedTicket) ||
                            selectedTicket.status === "invalidated" ||
                            !(
                              selectedTicket.status === "approved" ||
                              selectedTicket.status === "confirmed" ||
                              selectedTicket.status === "completed" ||
                              selectedTicket.isApproved === true ||
                              selectedTicket.isCommemorative ||
                              selectedTicket.isJayneWelageVip ||
                              selectedTicket.isWinknocaFanCard ||
                              selectedTicket.isCeeDeeAlbertoVip
                            ) ||
                            downloadingId === selectedTicket.id
                          }
                          className={cn(
                            "flex-1 sm:flex-initial px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all shadow-lg cursor-pointer",
                            !(isOrderInvalidated(selectedTicket) || selectedTicket.status === "invalidated") &&
                              (selectedTicket.status === "approved" ||
                                selectedTicket.status === "confirmed" ||
                                selectedTicket.status === "completed" ||
                                selectedTicket.isApproved === true ||
                                selectedTicket.isCommemorative ||
                                selectedTicket.isJayneWelageVip ||
                                selectedTicket.isWinknocaFanCard ||
                                selectedTicket.isCeeDeeAlbertoVip)
                              ? "bg-emerald-600 hover:bg-emerald-500 text-white active:scale-95"
                              : "bg-zinc-800 text-zinc-500 cursor-not-allowed border border-white/5"
                          )}
                          title={
                            isOrderInvalidated(selectedTicket) || selectedTicket.status === "invalidated"
                              ? "This pre-reset CeeDee Lamb Meet & Greet order has been invalidated"
                              : selectedTicket.status === "approved" ||
                                selectedTicket.status === "confirmed" ||
                                selectedTicket.status === "completed" ||
                                selectedTicket.isApproved === true ||
                                selectedTicket.isCommemorative ||
                                selectedTicket.isJayneWelageVip ||
                                selectedTicket.isWinknocaFanCard ||
                                selectedTicket.isCeeDeeAlbertoVip
                              ? "Download official vector PDF pass"
                              : "PDF download will unlock once Control Room confirms payment"
                          }
                        >
                          <Download className="w-4 h-4" />
                          <span>
                            {downloadingId === selectedTicket.id
                              ? "Generating PDF..."
                              : isOrderInvalidated(selectedTicket) || selectedTicket.status === "invalidated"
                              ? "Pass Invalidated (Void)"
                              : selectedTicket.status === "approved" ||
                                selectedTicket.status === "confirmed" ||
                                selectedTicket.status === "completed" ||
                                selectedTicket.isApproved === true ||
                                selectedTicket.isCommemorative ||
                                selectedTicket.isJayneWelageVip ||
                                selectedTicket.isWinknocaFanCard ||
                                selectedTicket.isCeeDeeAlbertoVip
                              ? selectedTicket.isCeeDeeAlbertoVip
                                ? "Download 2-Ticket PDF"
                                : "Download Ticket (PDF)"
                              : "PDF Locked (Pending Control Room)"}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 sm:p-5 bg-zinc-950 border-t border-white/5 flex flex-wrap items-center justify-between gap-3 text-[10px] text-zinc-400">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>Live Box Office Gateway Synchronization Active</span>
          </div>

          <div className="flex items-center gap-3">
            {onOpenLiveChat && (
              <button
                onClick={() => {
                  onClose();
                  onOpenLiveChat(selectedTicket?.id || searchQuery);
                }}
                className="text-blue-400 hover:text-blue-300 font-bold uppercase transition-colors flex items-center gap-1 cursor-pointer"
              >
                <MessageSquare className="w-3 h-3" /> Live Support Concierge
              </button>
            )}
            <button
              onClick={onClose}
              className="px-4 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white font-bold uppercase transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>

        {/* Commemorative Artwork Fullscreen Modal */}
        <VipCommemorativeTicketModal
          isOpen={showCommemorativeModal}
          onClose={() => setShowCommemorativeModal(false)}
          ticketData={selectedTicket}
        />

        {/* Jayne Welage Minnesota Vikings VIP Invitation & Ticket Modal */}
        <JayneWelageVipTicketModal
          isOpen={showJayneVipModal}
          onClose={() => setShowJayneVipModal(false)}
          ticketData={selectedTicket}
        />

        {/* Alberto Benavidez CeeDee Lamb VIP Meet & Greet Modal (2 Passes + Email) */}
        <AlbertoBenavidezVipTicketModal
          isOpen={showAlbertoVipModal}
          onClose={() => setShowAlbertoVipModal(false)}
          initialView={albertoModalView}
          allowAdminControls={isAdminViewer}
        />

        {/* 10-Minute Delay Reconstructed Pop-up Notice */}
        {selectedTicket?.isPaymentSession && (
          <TenMinuteFollowUpModal
            isOpen={showTenMinutePopup}
            onClose={handleDismissTenMinutePopup}
            sessionId={selectedTicket.id}
            customerName={selectedTicket.buyerName || selectedTicket.customerName}
            customerEmail={selectedTicket.buyerEmail || selectedTicket.customerEmail}
            itemTitle={selectedTicket.experienceTitle || selectedTicket.itemTitle}
            amount={Number(selectedTicket.totalPrice ?? selectedTicket.amount ?? 100)}
            currentMethod="cashapp"
            elapsedMinutes={
              selectedTicket.createdAt
                ? Math.max(3, Math.floor((nowMs - new Date(selectedTicket.createdAt).getTime()) / 60000))
                : 3
            }
            isSwitching={isSwitchingSessionMethod}
            onSwitchToP2P={(method) => handleSwitchSessionMethodInCheckModal(method)}
          />
        )}
      </div>
    </div>
  );
};
