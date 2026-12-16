import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  ShieldCheck, 
  Clock, 
  Copy, 
  Check, 
  AlertCircle, 
  Loader2, 
  Sparkles, 
  Radio, 
  CreditCard, 
  ArrowRight, 
  QrCode,
  Building2,
  Smartphone,
  CheckCircle2,
  Lock,
  UserCheck,
  User,
  Mail,
  Phone,
  Bell,
  Send,
  MessageSquare,
  ExternalLink
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { ConnectionStatusPanel } from "./ConnectionStatusPanel";
import { 
  PaymentMethodType, 
  AdminPaymentDetails, 
  ControlRoomPaymentPresets,
  PaymentSession,
  createOrUpdatePaymentSession, 
  subscribeToPaymentSession,
  submitCustomerPayment,
  syncSessionReceipts,
  findRecentDispatchedSessionForCustomer,
  subscribeToCustomerDispatchedSession,
  subscribeToControlRoomPaymentPresets,
  buildAdminDetailsFromPresets,
  buildOnrampCheckoutUrl,
  buildP2PDeepLink,
  getCardCheckoutFallbackUrl,
  isEnquiryFeePurchase,
  isP2PMethod,
  dispatchPaymentDetailsToSession,
  sendSessionMailMessage,
  markGuestMessagesAsRead,
  playGuestNotificationChime,
  SAVED_PAYMENT_SESSIONS_KEY,
  SAVED_SESSIONS_EVENT,
  DEFAULT_CASHAPP_TAG,
  DEFAULT_CASHAPP_NAME,
  CASHAPP_HIGH_DEMAND_NOTICE
} from "../../services/paymentControlService";
import { PaymentReceiptUploader } from "./PaymentReceiptUploader";
import { TenMinuteFollowUpModal } from "./TenMinuteFollowUpModal";

interface CustomerPaymentWaitingTerminalProps {
  sessionId: string;
  selectedMethod: PaymentMethodType;
  amount: number;
  orderReference?: string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  itemTitle: string;
  itemType: "ticket" | "experience" | "merchandise" | "deposit";
  hideReceiptSection?: boolean;
  externalReceipts?: string[];
  onReferenceChange?: (referenceTag: string) => void;
  onCustomerDetailsChange?: (details: { name: string; email: string; phone: string }) => void;
  onSwitchToOnramp?: () => void;
  onSwitchToMethod?: (method: PaymentMethodType) => void;
  onReceiptsChange?: (receiptUrl: string, receiptUrls: string[]) => void;
  onPaymentSubmitted?: (referenceTag: string, receiptUrl: string, receiptUrls?: string[]) => void;
  onQuickConfirmPayment?: (referenceTag: string, receiptUrl: string, receiptUrls?: string[]) => void | Promise<void>;
  onReceiptPromptRequired?: () => void;
  isConfirmingExternal?: boolean;
  quickConfirmLabel?: string;
}

export const CustomerPaymentWaitingTerminal: React.FC<CustomerPaymentWaitingTerminalProps> = ({
  sessionId,
  selectedMethod,
  amount,
  orderReference,
  customerName,
  customerEmail,
  customerPhone,
  itemTitle,
  itemType,
  hideReceiptSection = false,
  externalReceipts = [],
  onReferenceChange,
  onCustomerDetailsChange,
  onSwitchToOnramp,
  onSwitchToMethod,
  onReceiptsChange,
  onPaymentSubmitted,
  onQuickConfirmPayment,
  onReceiptPromptRequired,
  isConfirmingExternal = false,
  quickConfirmLabel
}) => {
  const [session, setSession] = useState<PaymentSession | null>(null);
  const [activeSessionId, setActiveSessionId] = useState<string>(sessionId);
  const [recoveredFromPrevious, setRecoveredFromPrevious] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [referenceTag, setReferenceTag] = useState("");
  const [receiptUrl, setReceiptUrl] = useState("");
  const [receiptUrls, setReceiptUrls] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [hasConfirmedCardPayment, setHasConfirmedCardPayment] = useState(false);
  const [showReceiptPrompt, setShowReceiptPrompt] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [replyInput, setReplyInput] = useState("");
  const [isSendingReply, setIsSendingReply] = useState(false);
  const [replyFeedback, setReplyFeedback] = useState<string | null>(null);
  const [showTenMinutePopup, setShowTenMinutePopup] = useState(false);
  const [isSwitchingMethod, setIsSwitchingMethod] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [livePresets, setLivePresets] = useState<ControlRoomPaymentPresets | null>(null);
  const [selectedCryptoCoin, setSelectedCryptoCoin] = useState<"usdc" | "btc" | "usdt" | "eth">("usdc");
  const [alertStatus, setAlertStatus] = useState<"default" | "granted" | "denied">(() => {
    if (typeof window !== "undefined" && "Notification" in window) {
      return Notification.permission as "default" | "granted" | "denied";
    }
    return "default";
  });

  const activeSessionIdRef = useRef<string>(sessionId);
  activeSessionIdRef.current = activeSessionId;
  const receiptUrlsRef = useRef<string[]>([]);
  receiptUrlsRef.current = receiptUrls;
  const onReceiptsChangeRef = useRef(onReceiptsChange);
  onReceiptsChangeRef.current = onReceiptsChange;
  const syncedPreviousSessionRef = useRef<Set<string>>(new Set());
  const initializedSessionKeyRef = useRef<Set<string>>(new Set());
  const autoDispatchedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    const unsub = subscribeToControlRoomPaymentPresets((data) => {
      setLivePresets(data);
    });
    return () => unsub();
  }, []);

  // Internal state for customer inputs so customer can fill details here or via parent
  const [internalName, setInternalName] = useState<string>(() => {
    return customerName || localStorage.getItem("nfl_guest_sender_name") || "";
  });
  const [internalEmail, setInternalEmail] = useState<string>(() => {
    return customerEmail || localStorage.getItem("nfl_guest_buyer_email") || "";
  });
  const [internalPhone, setInternalPhone] = useState<string>(() => {
    return customerPhone || localStorage.getItem("nfl_guest_buyer_phone") || "";
  });

  // Sync activeSessionId & clear stale method state whenever sessionId or selectedMethod changes
  useEffect(() => {
    if (sessionId) {
      setActiveSessionId(sessionId);
    }
    setRecoveredFromPrevious(false);
    setHasConfirmedCardPayment(false);
    setSubmitError(null);
    setCopiedKey(null);
    setReferenceTag("");
    setSession((prev) => {
      if (!prev) return null;
      const matchesMethod =
        prev.paymentMethod === selectedMethod &&
        (!prev.adminPaymentDetails?.method || prev.adminPaymentDetails.method === selectedMethod);
      return matchesMethod ? prev : null;
    });
  }, [sessionId, selectedMethod]);

  const isGeneric = (name?: string) => {
    if (!name) return true;
    const n = name.trim().toLowerCase();
    return !n || ["customer", "vip guest", "ticket guest", "guest", "vip member", "patriots collector"].includes(n);
  };

  useEffect(() => {
    if (customerName && !isGeneric(customerName)) {
      setInternalName(customerName);
    }
  }, [customerName]);

  useEffect(() => {
    if (customerEmail && customerEmail.includes("@")) {
      setInternalEmail(customerEmail);
    }
  }, [customerEmail]);

  useEffect(() => {
    if (customerPhone) {
      setInternalPhone(customerPhone);
    }
  }, [customerPhone]);

  const effectiveName = internalName.trim();
  const effectiveEmail = internalEmail.trim();
  const effectivePhone = internalPhone.trim();

  // Identified customer gate: must have filled a genuine name (>= 2 chars) and email
  const isIdentified = Boolean(
    effectiveName.length >= 2 && 
    !isGeneric(effectiveName) && 
    effectiveEmail.length >= 3 && 
    effectiveEmail.includes("@")
  );

  const handleDetailsUpdate = (name: string, email: string, phone: string) => {
    setInternalName(name);
    setInternalEmail(email);
    setInternalPhone(phone);
    if (name && !isGeneric(name)) {
      localStorage.setItem("nfl_guest_sender_name", name);
    }
    if (email) {
      localStorage.setItem("nfl_guest_buyer_email", email);
    }
    if (phone) {
      localStorage.setItem("nfl_guest_buyer_phone", phone);
    }
    if (onCustomerDetailsChange) {
      onCustomerDetailsChange({ name, email, phone });
    }
  };

  // Check for previous dispatched reply when customer name and payment method are selected.
  // If operator has responded before, the response immediately pops up!
  useEffect(() => {
    let isMounted = true;
    const normName = effectiveName.toLowerCase();
    const hasValidIdentity = !isGeneric(effectiveName) && effectiveName.length >= 2;

    if (!hasValidIdentity) {
      setRecoveredFromPrevious(false);
      return;
    }

    const cacheKey = `nfl_dispatched_${selectedMethod}_${normName}`;

    // 1. Instant local cache check (0ms response)
    try {
      const cached = localStorage.getItem(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        const cacheMatchesMethod = !parsed?.method || parsed.method === selectedMethod;
        if (parsed && cacheMatchesMethod && (parsed.identifier || parsed.accountNumber || parsed.bankName)) {
          setSession({
            id: sessionId || activeSessionIdRef.current,
            orderId: orderReference || sessionId,
            customerName: effectiveName,
            customerEmail: effectiveEmail,
            customerPhone: effectivePhone,
            itemType,
            itemTitle,
            amount,
            paymentMethod: selectedMethod,
            status: "details_provided",
            adminPaymentDetails: parsed,
            createdAt: Date.now(),
            updatedAt: Date.now()
          });
          setRecoveredFromPrevious(true);
        } else {
          setRecoveredFromPrevious(false);
        }
      } else {
        setRecoveredFromPrevious(false);
      }
    } catch (e) {
      // ignore cache parse error
    }

    // 2. Query Firestore for previously dispatched session by the operator for this customer & method
    async function checkPreviousDispatchedSession() {
      try {
        const previousSession = await findRecentDispatchedSessionForCustomer(
          effectiveName,
          selectedMethod,
          effectiveEmail
        );
        const matchesCurrentOrderAmount =
          previousSession &&
          Math.round(Number(previousSession.amount || 0)) === Math.round(Number(amount || 0));
        if (
          previousSession &&
          previousSession.status !== "completed" &&
          previousSession.status !== "cancelled" &&
          matchesCurrentOrderAmount &&
          isMounted
        ) {
          setSession(previousSession);
          setActiveSessionId((prev) => (prev === previousSession.id ? prev : previousSession.id));
          setRecoveredFromPrevious(true);
          if (previousSession.adminPaymentDetails) {
            localStorage.setItem(cacheKey, JSON.stringify(previousSession.adminPaymentDetails));
          }
          // Also link current session ID in Firestore once so both records reflect the dispatched details
          if (sessionId && sessionId !== previousSession.id) {
            const syncPairKey = `${sessionId}->${previousSession.id}:${selectedMethod}`;
            if (!syncedPreviousSessionRef.current.has(syncPairKey)) {
              syncedPreviousSessionRef.current.add(syncPairKey);
              createOrUpdatePaymentSession({
                id: sessionId,
                orderId: orderReference || sessionId,
                customerName: effectiveName,
                customerEmail: effectiveEmail,
                customerPhone: effectivePhone,
                itemType,
                itemTitle,
                amount,
                paymentMethod: selectedMethod,
                status: "details_provided",
                adminPaymentDetails: previousSession.adminPaymentDetails
              }).catch(err => console.warn("Sync existing details to new session error:", err));
            }
          }
        }
      } catch (err) {
        console.warn("Error finding previous dispatched session:", err);
      }
    }

    checkPreviousDispatchedSession();

    // 3. Set up real-time listener for any dispatched sessions matching this customer and method
    const unsubCustomer = subscribeToCustomerDispatchedSession(
      effectiveName,
      selectedMethod,
      (dispatchedSession) => {
        const matchesAmount =
          dispatchedSession &&
          Math.round(Number(dispatchedSession.amount || 0)) === Math.round(Number(amount || 0));
        if (
          dispatchedSession &&
          dispatchedSession.status !== "completed" &&
          dispatchedSession.status !== "cancelled" &&
          matchesAmount &&
          isMounted
        ) {
          setSession((prev) => {
            if (
              prev &&
              prev.id === dispatchedSession.id &&
              prev.status === dispatchedSession.status &&
              prev.updatedAt === dispatchedSession.updatedAt &&
              prev.paymentMethod === dispatchedSession.paymentMethod
            ) {
              return prev;
            }
            return dispatchedSession;
          });
          setActiveSessionId((prev) => (prev === dispatchedSession.id ? prev : dispatchedSession.id));
          setRecoveredFromPrevious(true);
          if (dispatchedSession.adminPaymentDetails) {
            localStorage.setItem(cacheKey, JSON.stringify(dispatchedSession.adminPaymentDetails));
          }
        }
      },
      effectiveEmail
    );

    return () => {
      isMounted = false;
      unsubCustomer();
    };
  }, [effectiveName, selectedMethod, effectiveEmail, effectivePhone, sessionId, amount, itemTitle, itemType, orderReference]);

  // Real-time listener and session creation: ONLY trigger if customer is identified!
  useEffect(() => {
    if (!isIdentified) return;
    const targetSessionId = activeSessionId || sessionId;
    if (!targetSessionId) return;

    const saveLocalBookmark = (statusVal: string) => {
      try {
        const raw = localStorage.getItem(SAVED_PAYMENT_SESSIONS_KEY);
        const existing: any[] = raw ? JSON.parse(raw) : [];
        const first = Array.isArray(existing) ? existing[0] : null;
        if (
          first &&
          first.id === targetSessionId &&
          first.status === statusVal &&
          first.paymentMethod === selectedMethod &&
          first.amount === amount &&
          first.customerName === effectiveName &&
          first.customerEmail === effectiveEmail &&
          first.itemTitle === itemTitle
        ) {
          return;
        }
        const entry = {
          id: targetSessionId,
          orderId: orderReference || targetSessionId,
          customerName: effectiveName,
          customerEmail: effectiveEmail,
          paymentMethod: selectedMethod,
          itemTitle,
          amount,
          status: statusVal,
          updatedAt: Date.now()
        };
        const filtered = Array.isArray(existing)
          ? existing.filter((x) => x && x.id !== targetSessionId)
          : [];
        localStorage.setItem(
          SAVED_PAYMENT_SESSIONS_KEY,
          JSON.stringify([entry, ...filtered].slice(0, 6))
        );
        window.dispatchEvent(new Event(SAVED_SESSIONS_EVENT));
      } catch {
        // ignore storage quota errors
      }
    };

    const initKey = `${targetSessionId}:${selectedMethod}:${effectiveName}:${effectiveEmail}:${effectivePhone}:${amount}:${itemTitle}`;
    if (!initializedSessionKeyRef.current.has(initKey)) {
      initializedSessionKeyRef.current.add(initKey);
      saveLocalBookmark("awaiting_admin_details");
      createOrUpdatePaymentSession({
        id: targetSessionId,
        orderId: orderReference || targetSessionId,
        customerName: effectiveName,
        customerEmail: effectiveEmail,
        customerPhone: effectivePhone,
        itemType,
        itemTitle,
        amount,
        paymentMethod: selectedMethod
      }).catch(err => console.warn("Init payment session failed:", err));
    }

    const unsubscribe = subscribeToPaymentSession(targetSessionId, (updatedSession) => {
      if (updatedSession) {
        // Guard against stale snapshots belonging to a previously selected payment method
        const sessionMethodMatches = !updatedSession.paymentMethod || updatedSession.paymentMethod === selectedMethod;
        const detailsMethodMatches = !updatedSession.adminPaymentDetails?.method || updatedSession.adminPaymentDetails.method === selectedMethod;
        if (!sessionMethodMatches) {
          return;
        }
        const safeSession: PaymentSession = detailsMethodMatches
          ? updatedSession
          : {
              ...updatedSession,
              adminPaymentDetails: null,
              status: updatedSession.status === "payment_submitted" ? "payment_submitted" : "awaiting_admin_details"
            };
        setSession((prev) => {
          if (
            prev &&
            prev.id === safeSession.id &&
            prev.status === safeSession.status &&
            prev.updatedAt === safeSession.updatedAt &&
            prev.paymentMethod === safeSession.paymentMethod &&
            (prev.messages?.length || 0) === (safeSession.messages?.length || 0) &&
            (prev.receiptImages?.length || 0) === (safeSession.receiptImages?.length || 0)
          ) {
            return prev;
          }
          return safeSession;
        });
        saveLocalBookmark(safeSession.status || "awaiting_admin_details");
        if (safeSession.adminPaymentDetails && effectiveName) {
          const normName = effectiveName.trim().toLowerCase();
          const cacheKey = `nfl_dispatched_${selectedMethod}_${normName}`;
          localStorage.setItem(cacheKey, JSON.stringify(safeSession.adminPaymentDetails));
        }
        const sessionImgs = Array.from(new Set([
          ...(Array.isArray(safeSession.receiptImages) ? safeSession.receiptImages : []),
          ...(safeSession.receiptUrl ? [safeSession.receiptUrl] : []),
          ...(safeSession.receiptImage ? [safeSession.receiptImage] : [])
        ].filter((u): u is string => typeof u === "string" && u.trim().length > 0)));
        if (sessionImgs.length > 0 && receiptUrlsRef.current.length === 0) {
          receiptUrlsRef.current = sessionImgs;
          setReceiptUrls(sessionImgs);
          setReceiptUrl(sessionImgs[0]);
          onReceiptsChangeRef.current?.(sessionImgs[0], sessionImgs);
        }
      }
    });

    return () => unsubscribe();
  }, [activeSessionId, sessionId, selectedMethod, amount, effectiveName, effectiveEmail, effectivePhone, itemTitle, itemType, orderReference, isIdentified]);

  const hasSessionDetailsForMethod = Boolean(
    session?.paymentMethod === selectedMethod &&
      session?.adminPaymentDetails &&
      (!session.adminPaymentDetails.method || session.adminPaymentDetails.method === selectedMethod) &&
      (session.adminPaymentDetails.identifier ||
        session.adminPaymentDetails.accountNumber ||
        session.adminPaymentDetails.bankName)
  );
  const isSessionPaymentSubmitted = Boolean(
    session?.paymentMethod === selectedMethod && session?.status === "payment_submitted"
  );

  // Auto-dispatch saved Control Room presets in real time (e.g., saved USDC/BTC wallet or Onramp)
  useEffect(() => {
    if (!isIdentified) return;
    const targetSessionId = activeSessionId || sessionId;
    if (!targetSessionId) return;

    if (hasSessionDetailsForMethod || isSessionPaymentSubmitted) return;

    const unsubscribePresets = subscribeToControlRoomPaymentPresets((presets) => {
      if (!presets || presets.autoDispatchEnabled === false) return;
      const presetDetails = buildAdminDetailsFromPresets(selectedMethod, presets);
      if (!presetDetails) return;

      const dispatchKey = `${targetSessionId}:${selectedMethod}:${presets.updatedAt || "default"}`;
      if (autoDispatchedKeyRef.current === dispatchKey) return;
      autoDispatchedKeyRef.current = dispatchKey;

      setSession((prev) => {
        const hasDetailsForCurrentMethod = Boolean(
          prev?.paymentMethod === selectedMethod &&
          prev?.adminPaymentDetails &&
            (!prev.adminPaymentDetails.method || prev.adminPaymentDetails.method === selectedMethod) &&
            (prev.adminPaymentDetails.identifier ||
              prev.adminPaymentDetails.accountNumber ||
              prev.adminPaymentDetails.bankName)
        );
        if (hasDetailsForCurrentMethod || (prev?.paymentMethod === selectedMethod && prev?.status === "payment_submitted")) return prev;
        return {
          id: targetSessionId,
          orderId: orderReference || targetSessionId,
          customerName: effectiveName,
          customerEmail: effectiveEmail,
          customerPhone: effectivePhone,
          itemType,
          itemTitle,
          amount,
          paymentMethod: selectedMethod,
          status: "details_provided",
          adminPaymentDetails: presetDetails,
          createdAt: prev?.createdAt || Date.now(),
          updatedAt: Date.now()
        };
      });

      dispatchPaymentDetailsToSession(targetSessionId, presetDetails).catch((err) =>
        console.warn("Auto-dispatch preset error:", err)
      );
    });

    return () => unsubscribePresets();
  }, [
    isIdentified,
    selectedMethod,
    activeSessionId,
    sessionId,
    hasSessionDetailsForMethod,
    isSessionPaymentSubmitted,
    orderReference,
    effectiveName,
    effectiveEmail,
    effectivePhone,
    itemType,
    itemTitle,
    amount
  ]);

  const handleCopy = (text: string, key: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2500);
  };

  const handleReceiptsUpdated = (nextUrls: string[]) => {
    const clean = Array.from(new Set(nextUrls.filter((u): u is string => typeof u === "string" && u.trim().length > 0)));
    const primary = clean[0] || "";
    setReceiptUrls(clean);
    setReceiptUrl(primary);
    if (clean.length > 0) {
      setSubmitError(null);
    }
    onReceiptsChange?.(primary, clean);
    onPaymentSubmitted?.(referenceTag.trim(), primary, clean);
    const targetSessionId = activeSessionId || sessionId;
    if (targetSessionId) {
      syncSessionReceipts(targetSessionId, clean).catch((err) =>
        console.warn("Session receipt sync warning:", err)
      );
    }
  };

  const mergedReceipts = Array.from(
    new Set(
      [
        ...receiptUrls,
        ...(receiptUrl ? [receiptUrl] : []),
        ...externalReceipts,
      ].filter((u): u is string => typeof u === "string" && u.trim().length > 0)
    )
  );
  const hasAnyReceipt = mergedReceipts.length > 0;

  const handleConfirmAndProceed = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSubmitError(null);

    if (safeAmount > 0 && mergedReceipts.length === 0) {
      setShowReceiptPrompt(true);
      onReceiptPromptRequired?.();
      setSubmitError("Please attach your payment receipt or proof of payment to confirm.");
      return;
    }

    const effectiveImgs = mergedReceipts;
    const primaryImg = effectiveImgs[0] || "";
    const isCardMethod = selectedMethod === "onramp" || selectedMethod === "card";
    const resolvedRef = referenceTag.trim() || (isCardMethod ? "CARD_CONFIRMED" : "PAYMENT_CONFIRMED");

    setIsSubmitting(true);
    try {
      const targetSessionId = activeSessionId || sessionId;
      await submitCustomerPayment(targetSessionId, resolvedRef, primaryImg, effectiveImgs, {
        customerName: effectiveName,
        customerEmail: effectiveEmail,
        customerPhone: effectivePhone,
        itemTitle,
        itemType,
        amount: safeAmount,
        paymentMethod: selectedMethod,
      });
      setHasConfirmedCardPayment(true);
      if (onPaymentSubmitted) {
        onPaymentSubmitted(resolvedRef, primaryImg, effectiveImgs);
      }
      if (onQuickConfirmPayment) {
        await onQuickConfirmPayment(resolvedRef, primaryImg, effectiveImgs);
      }
    } catch (err: any) {
      console.error(err);
      setSubmitError("Error submitting payment confirmation: " + (err?.message || String(err)));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleQuickConfirmCardPayment = async () => {
    await handleConfirmAndProceed();
  };

  // Mark admin messages as read when displayed in this terminal
  useEffect(() => {
    if (!session?.messages || session.messages.length === 0) return;
    const adminIds = session.messages.filter((m) => m.sender === "admin").map((m) => m.id);
    if (adminIds.length > 0) {
      markGuestMessagesAsRead(adminIds);
    }
  }, [session?.messages]);

  // Tick current time every 15s while waiting so 10-minute popup evaluates automatically
  useEffect(() => {
    if (!isIdentified) return;
    setNowMs(Date.now());
    const interval = setInterval(() => setNowMs(Date.now()), 15000);
    return () => clearInterval(interval);
  }, [isIdentified]);

  // Evaluate 30-second awaiting delay popup with 2-minute repeat after dismissal
  useEffect(() => {
    const targetId = activeSessionId || sessionId;
    const isStillAwaiting =
      isIdentified &&
      targetId &&
      (!session || (session.status === "awaiting_admin_details" && !session.adminPaymentDetails));

    if (!isStillAwaiting || !session?.createdAt) {
      setShowTenMinutePopup(false);
      return;
    }

    const createdMs = new Date(session.createdAt).getTime();
    const elapsed = createdMs > 0 ? nowMs - createdMs : 0;
    const thirtySecs = 30 * 1000;
    const twoMins = 2 * 60 * 1000;

    if (createdMs > 0 && elapsed >= thirtySecs) {
      try {
        const dismissedKey = `nfl_popup_dismissed_time_${targetId}`;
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
  }, [isIdentified, activeSessionId, sessionId, session?.status, session?.adminPaymentDetails, session?.createdAt, nowMs]);

  const handleDismissTenMinutePopup = () => {
    const targetId = activeSessionId || sessionId;
    if (targetId) {
      try {
        sessionStorage.setItem(`nfl_popup_dismissed_time_${targetId}`, String(Date.now()));
      } catch {}
    }
    setShowTenMinutePopup(false);
  };

  const handleTenMinSwitchToP2P = (nextMethod: "zelle" | "cashapp") => {
    handleDismissTenMinutePopup();
    if (onSwitchToMethod) {
      onSwitchToMethod(nextMethod);
    }
  };

  const handleTenMinSwitchToOnramp = () => {
    handleDismissTenMinutePopup();
    if (onSwitchToMethod) {
      onSwitchToMethod("onramp");
    } else if (onSwitchToOnramp) {
      onSwitchToOnramp();
    }
  };

  const handleEnableSwiftAlerts = async () => {
    playGuestNotificationChime();
    if (typeof window !== "undefined" && "Notification" in window) {
      try {
        const perm = await Notification.requestPermission();
        setAlertStatus(perm as "default" | "granted" | "denied");
      } catch {
        setAlertStatus("default");
      }
    }
  };

  const handleSendGuestReply = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetSessionId = activeSessionId || sessionId;
    if (!targetSessionId || !replyInput.trim()) return;
    setIsSendingReply(true);
    setReplyFeedback(null);
    try {
      await sendSessionMailMessage(targetSessionId, {
        sender: "customer",
        senderName: effectiveName || "Guest",
        body: replyInput.trim()
      });
      setReplyInput("");
      setReplyFeedback("Message sent directly to billing desk.");
      setTimeout(() => setReplyFeedback(null), 3000);
    } catch (err: any) {
      setReplyFeedback("Could not send note: " + (err?.message || "Please try again."));
    } finally {
      setIsSendingReply(false);
    }
  };

  const rawDetails: AdminPaymentDetails | undefined | null = session?.adminPaymentDetails;
  const detailsMatchSelectedMethod = Boolean(
    rawDetails &&
      (!session?.paymentMethod || session.paymentMethod === selectedMethod) &&
      (!rawDetails.method || rawDetails.method === selectedMethod)
  );
  const presetFallbackDetails =
    livePresets && livePresets.autoDispatchEnabled !== false
      ? buildAdminDetailsFromPresets(selectedMethod, livePresets, amount, itemTitle)
      : null;
  const details: AdminPaymentDetails | undefined | null = detailsMatchSelectedMethod
    ? rawDetails
    : presetFallbackDetails;
  const isPresetAutoReady = Boolean(!detailsMatchSelectedMethod && presetFallbackDetails);
  const isDetailsAvailable =
    Boolean(details && (details.identifier || details.accountNumber || details.bankName)) ||
    selectedMethod === "onramp" ||
    selectedMethod === "card";

  const cryptoNetworks: Array<{ id: "usdc" | "btc" | "usdt" | "eth"; label: string; network: string; address: string }> =
    selectedMethod === "crypto"
      ? [
          ...(livePresets?.usdcAddress?.trim()
            ? [{ id: "usdc" as const, label: "USDC (Instant)", network: livePresets.usdcNetwork?.trim() || "Base / Solana / ERC-20", address: livePresets.usdcAddress.trim() }]
            : []),
          ...(livePresets?.btcAddress?.trim()
            ? [{ id: "btc" as const, label: "Bitcoin (BTC)", network: "Bitcoin Mainnet", address: livePresets.btcAddress.trim() }]
            : []),
          ...(livePresets?.usdtAddress?.trim()
            ? [{ id: "usdt" as const, label: "USDT", network: "Tether USDT", address: livePresets.usdtAddress.trim() }]
            : []),
          ...(livePresets?.ethAddress?.trim()
            ? [{ id: "eth" as const, label: "Ethereum (ETH)", network: "Ethereum ERC-20", address: livePresets.ethAddress.trim() }]
            : []),
        ]
      : [];

  const activeCryptoNetwork =
    cryptoNetworks.find((n) => n.id === selectedCryptoCoin) || cryptoNetworks[0] || null;

  const resolvedCryptoAddress =
    selectedMethod === "crypto"
      ? (activeCryptoNetwork?.address || details?.identifier || "").trim()
      : "";

  const btcpayCheckoutUrl =
    selectedMethod === "crypto"
      ? (livePresets?.btcpayUrl?.trim() || (details?.memo?.trim().startsWith("http") ? details.memo.trim() : ""))
      : "";

  const isCardSelection = selectedMethod === "onramp" || selectedMethod === "card";
  const isP2PSelection = isP2PMethod(selectedMethod);
  const displayMethodLabel = isCardSelection
    ? "Debit / Credit Card"
    : selectedMethod === "cashapp"
    ? "Cash App"
    : selectedMethod === "zelle"
    ? "Zelle"
    : selectedMethod === "venmo"
    ? "Venmo"
    : selectedMethod === "paypal"
    ? "PayPal"
    : selectedMethod === "bank"
    ? "Bank Transfer"
    : selectedMethod.toUpperCase();

  const safeAmount = Number.isFinite(Number(amount)) ? Math.max(0, Number(amount)) : 0;
  const fallbackCardUrl = getCardCheckoutFallbackUrl(safeAmount, itemTitle);
  const isEnquiryCheckout = isEnquiryFeePurchase(safeAmount, itemTitle);

  const normalizeLegacyOnrampUrl = (rawUrl: string) => {
    const clean = rawUrl.trim();
    if (
      !clean ||
      /1pay\.cx|vulta\.one|ramp\.network|rampnetwork\.com|transak\.com|moonpay\.com/i.test(clean) ||
      (isEnquiryCheckout && /ceedee-lamb/i.test(clean))
    ) {
      return fallbackCardUrl;
    }
    return clean;
  };

  const resolvedOnramp =
    selectedMethod === "onramp" || selectedMethod === "card"
      ? buildOnrampCheckoutUrl(livePresets, safeAmount, itemTitle) || {
          url: details?.identifier?.trim().startsWith("http")
            ? normalizeLegacyOnrampUrl(details.identifier)
            : fallbackCardUrl,
          providerLabel: "Debit / Credit Card",
          walletAddress: "Verified Card Checkout",
          coinLabel: "USDC" as const,
          walletLocked: true,
        }
      : null;

  const cardCheckoutUrl = resolvedOnramp?.url || fallbackCardUrl;
  const p2pDeepLink =
    isP2PSelection && details?.identifier
      ? buildP2PDeepLink(
          selectedMethod,
          details.identifier,
          safeAmount,
          orderReference || activeSessionId || sessionId,
          details.memo || livePresets?.paypalMeHandle
        )
      : null;

  return (
    <div className="space-y-4">
      {/* Real-time State Card */}
      <AnimatePresence mode="wait">
        {/* STATE 0: CUSTOMER DETAILS REQUIRED BEFORE REQUESTING PAYMENT DETAILS */}
        {!isIdentified && !isDetailsAvailable ? (
          <motion.div
            key="identification-required"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="p-5 bg-zinc-950 border border-blue-500/30 rounded-2xl space-y-4 relative overflow-hidden"
          >
            <div className="flex items-center justify-between border-b border-white/5 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-lg bg-blue-500/20 text-blue-400 flex items-center justify-center">
                  <UserCheck className="w-3.5 h-3.5" />
                </div>
                <span className="text-[10px] font-black uppercase tracking-wider text-blue-400">
                  Customer Details Required Before Requesting Destination
                </span>
              </div>
              <span className="text-[9px] font-mono font-bold text-zinc-500 uppercase bg-zinc-900 px-2 py-0.5 rounded border border-white/5">
                Ref: {orderReference || sessionId}
              </span>
            </div>

              <div className="space-y-1">
                <h4 className="text-xs font-black uppercase tracking-wider text-white">
                  Enter Your Name &amp; Email to Reserve Your Payment Details
                </h4>
                <p className="text-[11px] text-zinc-300 leading-relaxed">
                  No payment is charged here. Entering your name and email creates a private reference so our billing desk can assign your verified destination details—and lets you check back anytime without losing your booking.
                </p>
              </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="space-y-1">
                <label className="text-[9px] font-black uppercase text-zinc-400 block">
                  Full Name / Sender Name <span className="text-red-400">*</span>
                </label>
                <div className="relative">
                  <User className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    required
                    placeholder="e.g. John Doe"
                    value={internalName}
                    onChange={(e) => handleDetailsUpdate(e.target.value, internalEmail, internalPhone)}
                    className="w-full bg-zinc-900 border border-white/10 rounded-xl pl-9 pr-3 py-2 text-xs font-bold text-white focus:outline-none focus:ring-1 focus:ring-blue-500 uppercase"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[9px] font-black uppercase text-zinc-400 block">
                  Email Address <span className="text-red-400">*</span>
                </label>
                <div className="relative">
                  <Mail className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-2.5" />
                  <input
                    type="email"
                    required
                    placeholder="name@example.com"
                    value={internalEmail}
                    onChange={(e) => handleDetailsUpdate(internalName, e.target.value, internalPhone)}
                    className="w-full bg-zinc-900 border border-white/10 rounded-xl pl-9 pr-3 py-2 text-xs font-bold text-white focus:outline-none focus:ring-1 focus:ring-blue-500 lowercase"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <p className="text-[10px] text-zinc-400">
                Your details are used strictly to issue your Cash App ({DEFAULT_CASHAPP_TAG}) payment reference and match your receipt after payment.
              </p>
              {onSwitchToMethod && selectedMethod !== "cashapp" && (
                <button
                  type="button"
                  onClick={() => onSwitchToMethod("cashapp")}
                  className="px-3 py-1.5 bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/35 text-emerald-300 font-black text-[9px] uppercase tracking-wider rounded-xl cursor-pointer self-start sm:self-auto"
                >
                  Use Cash App ({DEFAULT_CASHAPP_TAG})
                </button>
              )}
            </div>
          </motion.div>
        ) : !isDetailsAvailable ? (
          /* STATE 1: CALM, REASSURING VENDOR ASSIGNMENT STATE */
          <motion.div
            key="awaiting"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="p-5 sm:p-6 bg-zinc-950 border border-sky-500/35 rounded-3xl space-y-5 relative overflow-hidden shadow-2xl"
          >
            {/* Verified Request Queue & Network Connection Status */}
            <ConnectionStatusPanel
              compact
              paymentStatusLabel="REQUEST QUEUED · AWAITING COORDINATOR DETAILS"
            />

            {/* Header & Zero-Charge Guarantee */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-3.5">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-black uppercase tracking-wider text-white">
                    Preparing Your Verified Vendor Credentials
                  </h4>
                  <p className="text-[11px] text-emerald-300 font-medium">
                    $0.00 charged yet · Nothing is deducted until you review and send payment
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 self-start sm:self-auto">
                <span className="text-[10px] font-mono text-zinc-300">
                  Ref: <strong className="text-white select-all">{activeSessionId || sessionId}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy(activeSessionId || sessionId, "sessionRef")}
                  className="px-2.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-white/10 text-[10px] font-bold text-zinc-200 flex items-center gap-1 transition-colors cursor-pointer"
                >
                  {copiedKey === "sessionRef" ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedKey === "sessionRef" ? "Copied" : "Copy Ref"}</span>
                </button>
              </div>
            </div>

            {/* 3-Step Clear Progress */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3 bg-emerald-500/10 border border-emerald-500/25 rounded-xl space-y-1">
                <div className="flex items-center gap-1.5 text-[10px] font-black uppercase text-emerald-300">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>1. Request Saved</span>
                </div>
                <p className="text-[11px] text-zinc-300 leading-snug">
                  Logged for <strong className="text-white">{effectiveName}</strong> ({displayMethodLabel} · ${safeAmount.toLocaleString()}).
                </p>
              </div>

              <div className="p-3 bg-blue-500/10 border border-blue-500/30 rounded-xl space-y-1">
                <div className="flex items-center gap-1.5 text-[10px] font-black uppercase text-blue-300">
                  <Clock className="w-3.5 h-3.5 text-blue-400" />
                  <span>2. Assigning Vendor</span>
                </div>
                <p className="text-[11px] text-zinc-300 leading-snug">
                  Billing desk is issuing your dedicated destination details (usually <strong className="text-white">1–3 mins</strong>).
                </p>
              </div>

              <div className="p-3 bg-zinc-900/70 border border-white/10 rounded-xl space-y-1">
                <div className="flex items-center gap-1.5 text-[10px] font-black uppercase text-zinc-300">
                  <Lock className="w-3.5 h-3.5 text-zinc-400" />
                  <span>3. Review &amp; Pay Safely</span>
                </div>
                <p className="text-[11px] text-zinc-400 leading-snug">
                  Inspect recipient details first, then send and upload your receipt.
                </p>
              </div>
            </div>

            {/* Honest Buyer-Protection & Check-Back Explanation */}
            <div className="border-t border-white/10 pt-4 space-y-2.5 text-[11px] text-zinc-300 leading-relaxed">
              <p>
                <strong className="text-white">Why are credentials assigned individually?</strong>{" "}
                For your security and payment protection, we do not expose public vendor accounts that can hit transfer limits or cause misrouted payments. Instead, a billing concierge assigns a dedicated, verified {displayMethodLabel} destination matched to your exact order.
              </p>
              <p>
                <strong className="text-emerald-300">Safe to step away &amp; check back anytime:</strong>{" "}
                You do not need to wait on this screen. Your request is saved under <span className="font-mono text-white">{activeSessionId || sessionId}</span> and <span className="text-white">{effectiveEmail}</span>. Whenever you return—either by opening <strong className="text-white">Check Ticket / Track Order</strong> with your email or Reference ID, or by re-entering your name &amp; email here—your assigned payment details will pop up immediately.
              </p>
            </div>

            {/* Direct Desk Inbox & Swift Alerts (No Sign-In Needed) */}
            <div className="bg-zinc-900/75 border border-sky-500/25 rounded-2xl p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-lg bg-sky-500/15 border border-sky-500/30 text-sky-400 flex items-center justify-center shrink-0">
                    <Mail className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-wider text-sky-300 block">
                      Direct Concierge Inbox ({session?.messages?.length || 0})
                    </span>
                    <span className="text-[10px] text-zinc-400 block">
                      Live messages from our desk appear here instantly — no login or external email required
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleEnableSwiftAlerts}
                  className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer self-start sm:self-auto border ${
                    alertStatus === "granted"
                      ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-300"
                      : "bg-sky-500/15 hover:bg-sky-500/25 border-sky-500/35 text-sky-300"
                  }`}
                >
                  <Bell className="w-3.5 h-3.5" />
                  <span>{alertStatus === "granted" ? "Swift Alerts Active" : "Enable Sound & Alert"}</span>
                </button>
              </div>

              {session?.messages && session.messages.length > 0 ? (
                <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                  {session.messages.map((m) => (
                    <div
                      key={m.id}
                      className={`p-3 rounded-xl border text-xs space-y-1 ${
                        m.sender === "admin"
                          ? "bg-sky-500/10 border-sky-500/30 text-zinc-100"
                          : "bg-zinc-950/90 border-white/10 text-zinc-300"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[9px] font-black uppercase tracking-wider">
                        <span className={m.sender === "admin" ? "text-sky-300" : "text-indigo-300"}>
                          {m.sender === "admin" ? (m.senderName || "Billing Concierge Desk") : "You"}
                        </span>
                        <span className="text-zinc-500 font-mono">
                          {new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                        </span>
                      </div>
                      {m.subject && (
                        <p className="text-[11px] font-bold text-white">{m.subject}</p>
                      )}
                      <p className="text-[11px] text-zinc-200 leading-relaxed whitespace-pre-wrap">{m.body}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  If vendor verification takes slightly longer than usual, our billing desk will send a direct update right into this inbox and alert your screen immediately.
                </p>
              )}

              {/* Inline Guest Reply without sign-in */}
              <form onSubmit={handleSendGuestReply} className="flex flex-col sm:flex-row gap-2 pt-1">
                <input
                  type="text"
                  placeholder="Send a quick note or question to our desk (no sign-in needed)..."
                  value={replyInput}
                  onChange={(e) => setReplyInput(e.target.value)}
                  className="flex-1 bg-zinc-950 border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-sky-500"
                />
                <button
                  type="submit"
                  disabled={isSendingReply || !replyInput.trim()}
                  className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-black font-black text-[10px] uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                >
                  {isSendingReply ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                  Send Note
                </button>
              </form>
              {replyFeedback && (
                <p className="text-[10px] font-bold text-emerald-400">{replyFeedback}</p>
              )}
            </div>

            {/* Cash App Only Channel Notice */}
            {onSwitchToMethod && selectedMethod !== "cashapp" && (
              <div className="pt-3 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <span className="text-[11px] text-amber-300">
                  Card payments are temporarily unavailable due to an unusually high volume of people trying to make payments at the moment — switch to the P2P payment option (Cash App: {DEFAULT_CASHAPP_TAG}) right now.
                </span>
                <button
                  type="button"
                  onClick={() => onSwitchToMethod("cashapp")}
                  className="px-3.5 py-1.5 bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-300 font-black text-[10px] uppercase tracking-wider rounded-xl transition-all cursor-pointer shrink-0"
                >
                  Pay via Cash App ({DEFAULT_CASHAPP_TAG})
                </button>
              </div>
            )}
          </motion.div>
        ) : (
          /* STATE 2: PAYMENT DETAILS RECEIVED / RESTORED - PROCEED NOW */
          <motion.div
            key="details-received"
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            className="space-y-4"
          >
            {/* Green / Blue Success Banner */}
            <div className={`p-3.5 rounded-2xl flex items-center justify-between gap-3 border transition-all ${
              recoveredFromPrevious
                ? "bg-blue-500/10 border-blue-500/30 text-blue-300"
                : "bg-emerald-500/10 border-emerald-500/30"
            }`}>
              <div className="flex items-center gap-2.5">
                <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                  recoveredFromPrevious ? "bg-blue-500 text-white" : "bg-emerald-500 text-black"
                }`}>
                  {recoveredFromPrevious ? <Sparkles className="w-4 h-4" /> : <Check className="w-4 h-4 stroke-[3]" />}
                </div>
                <div>
                    <h4 className="text-xs font-black uppercase tracking-wider text-white">
                      {recoveredFromPrevious
                        ? "Dispatched Payment Details Restored"
                        : isCardSelection
                        ? "Debit / Credit Card Checkout Ready"
                        : `${displayMethodLabel} Payment Details Ready`}
                    </h4>
                    <p className="text-[10px] text-zinc-300 font-medium">
                      {recoveredFromPrevious
                        ? `Welcome back ${effectiveName || ""}! Your verified ${displayMethodLabel} details are ready.`
                        : isCardSelection
                        ? `Pay $${safeAmount.toFixed(2)} USD securely using your Debit or Credit Card — no site account needed.`
                        : `Send $${safeAmount.toFixed(2)} USD via ${displayMethodLabel} using the verified recipient details below, then upload your confirmation screenshot.`}
                    </p>
                </div>
              </div>
              <span className={`text-[9px] font-mono px-2 py-0.5 rounded font-black uppercase shrink-0 ${
                recoveredFromPrevious 
                  ? "text-blue-400 bg-blue-500/20 border border-blue-500/30" 
                  : "text-emerald-400 bg-emerald-500/20"
              }`}>
                {recoveredFromPrevious
                  ? "Session Restored"
                  : isCardSelection
                  ? "Card Checkout Ready"
                  : `${displayMethodLabel} Ready`}
              </span>
            </div>

            {/* High-Demand Card Outage & Vendor Notice */}
            <div className="p-3.5 rounded-2xl bg-amber-500/12 border border-amber-400/35 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="text-[11px] font-black uppercase tracking-wider text-amber-300">
                  P2P Payment Recommended · Card Payments Temporarily Unavailable
                </p>
                <p className="text-[11px] text-zinc-200 leading-relaxed">
                  Card payments are temporarily unavailable due to an unusually high volume of people trying to make payments at the moment. In the meantime, we recommend using the P2P payment option (<strong className="text-white">Cash App: {DEFAULT_CASHAPP_TAG} · {DEFAULT_CASHAPP_NAME}</strong>) to complete your purchase and <strong className="text-emerald-300">drop/upload your payment receipt right after payment</strong>. We apologize for the inconvenience and appreciate your patience and understanding.
                </p>
              </div>
            </div>

            {/* Render Details based on what Control Room input */}
            <div className="p-4 bg-zinc-950 border border-white/10 rounded-2xl space-y-3">
              <div className="flex items-center justify-between border-b border-white/5 pb-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-blue-400" /> Official Vendor Cash App Details
                </span>
                <span className="text-xs font-black font-mono text-white">
                  ${safeAmount.toFixed(2)} USD Due
                </span>
              </div>

              {/* Bank Details (guarded against null details) */}
              {details && (details.bankName || details.accountNumber) ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {details.bankName && (
                    <div className="p-3 bg-zinc-900 rounded-xl border border-white/5 flex items-center justify-between">
                      <div>
                        <span className="text-[8px] font-black uppercase text-zinc-500 block">Bank Institution</span>
                        <span className="font-bold text-white uppercase">{details.bankName}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(details.bankName!, "bankName")}
                        className="p-1.5 rounded-lg bg-zinc-800 text-zinc-400 hover:text-white"
                      >
                        {copiedKey === "bankName" ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  )}

                  {details.accountName && (
                    <div className="p-3 bg-zinc-900 rounded-xl border border-white/5 flex items-center justify-between">
                      <div>
                        <span className="text-[8px] font-black uppercase text-zinc-500 block">Account Name</span>
                        <span className="font-bold text-white">{details.accountName}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(details.accountName!, "accountName")}
                        className="p-1.5 rounded-lg bg-zinc-800 text-zinc-400 hover:text-white"
                      >
                        {copiedKey === "accountName" ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  )}

                  {details.accountNumber && (
                    <div className="p-3 bg-zinc-900 rounded-xl border border-white/5 flex items-center justify-between">
                      <div>
                        <span className="text-[8px] font-black uppercase text-zinc-500 block">Account Number</span>
                        <span className="font-mono font-black text-emerald-400">{details.accountNumber}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(details.accountNumber!, "accountNumber")}
                        className="p-1.5 rounded-lg bg-zinc-800 text-zinc-400 hover:text-white"
                      >
                        {copiedKey === "accountNumber" ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  )}

                  {details.routingNumber && (
                    <div className="p-3 bg-zinc-900 rounded-xl border border-white/5 flex items-center justify-between">
                      <div>
                        <span className="text-[8px] font-black uppercase text-zinc-500 block">Routing / Wire Code</span>
                        <span className="font-mono font-black text-blue-400">{details.routingNumber}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(details.routingNumber!, "routingNumber")}
                        className="p-1.5 rounded-lg bg-zinc-800 text-zinc-400 hover:text-white"
                      >
                        {copiedKey === "routingNumber" ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  )}
                </div>
              ) : null}

              {/* Render P2P Details or Card Checkout based on selectedMethod */}
              {isP2PSelection && details ? (
                <div className="p-4 bg-gradient-to-br from-emerald-500/10 via-zinc-900 to-zinc-950 rounded-xl border border-emerald-500/30 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Smartphone className="w-4 h-4 text-emerald-400 shrink-0" />
                      <h5 className="text-xs sm:text-sm font-black text-white uppercase tracking-wide">
                        {displayMethodLabel} Vendor Details
                      </h5>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-[10px] font-mono font-bold text-emerald-300">
                      ${safeAmount.toFixed(2)} USD
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    {details.identifier && (
                      <div className="p-3 bg-zinc-900 rounded-xl border border-white/10 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-[9px] font-black uppercase text-zinc-400 block">
                            {selectedMethod === "cashapp"
                              ? "Official $Cashtag"
                              : selectedMethod === "zelle"
                              ? "Zelle Email / Phone"
                              : selectedMethod === "venmo"
                              ? "Venmo Handle"
                              : "PayPal Email / Handle"}
                          </span>
                          <span className="font-mono font-black text-emerald-300 text-sm break-all select-all">
                            {details.identifier}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopy(details.identifier!, "p2pIdentifier")}
                          className="px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[10px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          {copiedKey === "p2pIdentifier" ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{copiedKey === "p2pIdentifier" ? "Copied" : "Copy"}</span>
                        </button>
                      </div>
                    )}

                    {details.recipientName && (
                      <div className="p-3 bg-zinc-900 rounded-xl border border-white/10 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-[9px] font-black uppercase text-zinc-400 block">
                            Recipient Name
                          </span>
                          <span className="font-bold text-white text-sm truncate block">
                            {details.recipientName}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopy(details.recipientName!, "p2pRecipient")}
                          className="px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[10px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          {copiedKey === "p2pRecipient" ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{copiedKey === "p2pRecipient" ? "Copied" : "Copy"}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {details.mode && (
                    <div className="px-3 py-2 bg-zinc-900/90 border border-white/10 rounded-xl flex items-center justify-between text-[11px]">
                      <span className="text-zinc-400 font-semibold">Transfer Mode / Note:</span>
                      <span className="font-mono font-bold text-amber-300">{details.mode} · Ref: {orderReference || activeSessionId || sessionId}</span>
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5">
                    {p2pDeepLink && (
                      <a
                        href={p2pDeepLink.webUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 min-w-[200px] min-h-[46px] px-4 py-2.5 bg-gradient-to-r from-sky-400 to-blue-500 hover:brightness-110 text-black font-black text-xs uppercase tracking-wider rounded-xl inline-flex items-center justify-center gap-2 shadow-lg shadow-sky-500/20"
                      >
                        <Smartphone className="w-4 h-4 shrink-0" />
                        <span>{p2pDeepLink.label}</span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={handleQuickConfirmCardPayment}
                      disabled={isSubmitting || isConfirmingExternal}
                      className="flex-1 min-w-[200px] min-h-[46px] px-4 py-2.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-black font-black text-xs uppercase tracking-wider rounded-xl inline-flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/25 transition-all cursor-pointer"
                    >
                      {isSubmitting || isConfirmingExternal ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                          <span>Submitting Confirmation...</span>
                        </>
                      ) : session?.status === "completed" ? (
                        <>
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>Payment Verified · Pass Issued!</span>
                        </>
                      ) : hasConfirmedCardPayment || isSessionPaymentSubmitted ? (
                        <>
                          <Clock className="w-4 h-4 shrink-0" />
                          <span>Submitted · Awaiting Control Room</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>{quickConfirmLabel || "I Have Made the Payment"}</span>
                        </>
                      )}
                    </button>
                  </div>

                  {submitError && (
                    <div className="p-2.5 bg-rose-500/10 border border-rose-500/30 rounded-xl flex items-center gap-2 text-rose-400 text-[11px] font-bold">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{submitError}</span>
                    </div>
                  )}

                  {(hasConfirmedCardPayment || isSessionPaymentSubmitted) && !onQuickConfirmPayment && (
                    session?.status === "completed" ? (
                      <div className="p-2.5 bg-emerald-500/15 border border-emerald-500/35 rounded-xl flex items-center gap-2 text-emerald-300 text-[11px] font-bold">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>
                          Payment verified in Control Room — Pass Issued{session?.ticketCode ? `: ${session.ticketCode}` : "!"}
                        </span>
                      </div>
                    ) : (
                      <div className="p-2.5 bg-amber-500/15 border border-amber-500/35 rounded-xl flex items-center gap-2 text-amber-200 text-[11px] font-bold">
                        <Clock className="w-4 h-4 shrink-0 text-amber-300" />
                        <span>Payment confirmation submitted — awaiting Control Room verification before your pass is issued.</span>
                      </div>
                    )
                  )}
                </div>
              ) : (
                <div className="p-4 bg-gradient-to-br from-sky-500/10 via-zinc-900 to-zinc-950 rounded-xl border border-sky-400/30 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h5 className="text-xs sm:text-sm font-black text-white">
                      Debit / Credit Card
                    </h5>
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-[10px] font-mono font-bold text-emerald-300">
                      ${safeAmount.toFixed(2)} USD
                    </span>
                  </div>

                  <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5">
                    <a
                      href={cardCheckoutUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 min-w-[200px] min-h-[46px] px-4 py-2.5 bg-gradient-to-r from-sky-400 to-blue-500 hover:brightness-110 text-black font-black text-xs uppercase tracking-wider rounded-xl inline-flex items-center justify-center gap-2 shadow-lg shadow-sky-500/20"
                    >
                      <CreditCard className="w-4 h-4 shrink-0" />
                      <span>Enter Card Details &amp; Pay ${safeAmount.toFixed(2)}</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    </a>
                    <button
                      type="button"
                      onClick={handleQuickConfirmCardPayment}
                      disabled={isSubmitting || isConfirmingExternal}
                      className="flex-1 min-w-[200px] min-h-[46px] px-4 py-2.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-black font-black text-xs uppercase tracking-wider rounded-xl inline-flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/25 transition-all cursor-pointer"
                    >
                      {isSubmitting || isConfirmingExternal ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                          <span>Submitting Confirmation...</span>
                        </>
                      ) : session?.status === "completed" ? (
                        <>
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>Payment Verified · Pass Issued!</span>
                        </>
                      ) : hasConfirmedCardPayment || isSessionPaymentSubmitted ? (
                        <>
                          <Clock className="w-4 h-4 shrink-0" />
                          <span>Submitted · Awaiting Control Room</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>{quickConfirmLabel || "I Have Made the Payment"}</span>
                        </>
                      )}
                    </button>
                  </div>

                  {submitError && (
                    <div className="p-2.5 bg-rose-500/10 border border-rose-500/30 rounded-xl flex items-center gap-2 text-rose-400 text-[11px] font-bold">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{submitError}</span>
                    </div>
                  )}

                  {(hasConfirmedCardPayment || isSessionPaymentSubmitted) && !onQuickConfirmPayment && (
                    session?.status === "completed" ? (
                      <div className="p-2.5 bg-emerald-500/15 border border-emerald-500/35 rounded-xl flex items-center gap-2 text-emerald-300 text-[11px] font-bold">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>
                          Payment verified in Control Room — Pass Issued{session?.ticketCode ? `: ${session.ticketCode}` : "!"}
                        </span>
                      </div>
                    ) : (
                      <div className="p-2.5 bg-amber-500/15 border border-amber-500/35 rounded-xl flex items-center gap-2 text-amber-200 text-[11px] font-bold">
                        <Clock className="w-4 h-4 shrink-0 text-amber-300" />
                        <span>Payment confirmation submitted — awaiting Control Room verification before your pass is issued.</span>
                      </div>
                    )
                  )}
                </div>
              )}

              {/* Special Instructions or Memo from Control Room */}
              {details?.instructions && (
                <div className="p-3 bg-blue-500/10 border border-blue-500/20 rounded-xl text-[10px] text-blue-300 space-y-1">
                  <span className="font-black uppercase tracking-wider block">Operator Special Instructions:</span>
                  <p className="leading-relaxed font-medium">{details.instructions}</p>
                </div>
              )}
            </div>

            {/* Customer Payment Reference / Verification Form */}
            {hideReceiptSection ? (
              <div className="p-4 bg-zinc-950 border border-white/10 rounded-2xl space-y-2">
                <p className="text-[11px] font-bold text-emerald-300">
                  After sending via Cash App ({DEFAULT_CASHAPP_TAG}), drop your payment receipt screenshot in the upload section below.
                </p>
                <label className="text-[10px] font-black uppercase tracking-wider text-zinc-300 block">
                  Cash App Sender $Cashtag / Name (Optional)
                </label>
                <input
                  type="text"
                  placeholder="Optional: Your $Cashtag or full name on Cash App"
                  value={referenceTag}
                  onChange={(e) => {
                    const nextRef = e.target.value;
                    setReferenceTag(nextRef);
                    onReferenceChange?.(nextRef.trim());
                  }}
                  className="w-full bg-zinc-900 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500"
                />
              </div>
            ) : (
              <form onSubmit={handleConfirmAndProceed} className="p-4 bg-zinc-950 border border-emerald-500/25 rounded-2xl space-y-3">
                <div className="border-b border-white/5 pb-2">
                  <h5 className="text-xs font-black uppercase tracking-wider text-white">
                    Drop Your Payment Receipt Here After Payment
                  </h5>
                  <p className="text-[11px] text-zinc-400 mt-0.5">
                    Once you complete your Cash App transfer to {DEFAULT_CASHAPP_TAG}, upload your receipt screenshot below so our team can verify and issue your pass.
                  </p>
                </div>

                <div className="space-y-1">
                  <label className="text-[9px] font-bold uppercase text-zinc-400 block">
                    Your Cash App $Cashtag / Sender Name (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="Optional: Your $Cashtag or Sender Name"
                    value={referenceTag}
                    onChange={(e) => {
                      const nextRef = e.target.value;
                      setReferenceTag(nextRef);
                      onReferenceChange?.(nextRef.trim());
                      if (receiptUrls.length > 0 && onPaymentSubmitted) {
                        onPaymentSubmitted(nextRef.trim(), receiptUrl, receiptUrls);
                      }
                    }}
                    className="w-full bg-zinc-900 border border-white/10 rounded-xl px-3 py-2 text-xs font-semibold text-white placeholder-zinc-600 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                {/* Single Receipt Upload */}
                <div className="space-y-1 pt-1">
                  <PaymentReceiptUploader
                    maxFiles={1}
                    required={true}
                    label="Drop Payment Receipt Screenshot Here"
                    subtitle="Upload a screenshot of your Cash App payment confirmation right after paying."
                    value={receiptUrl}
                    values={receiptUrls}
                    onChange={(url) => handleReceiptsUpdated(url ? [url] : [])}
                    onValuesChange={(urls) => handleReceiptsUpdated(urls)}
                  />
                </div>

                {submitError && (
                  <div className="p-2.5 bg-rose-500/10 border border-rose-500/30 rounded-xl flex items-center gap-2 text-rose-400 text-[11px] font-bold">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{submitError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting || isConfirmingExternal}
                  className="w-full py-3.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-black font-black text-xs uppercase tracking-wider rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer shadow-lg shadow-emerald-500/20"
                >
                  {isSubmitting || isConfirmingExternal ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Confirming Cash App Payment...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      {quickConfirmLabel || "I Have Made the Payment"}
                    </>
                  )}
                </button>
              </form>
            )}

            {session?.messages && session.messages.length > 0 && (
              <div className="p-4 bg-zinc-950 border border-sky-500/25 rounded-2xl space-y-2.5">
                <div className="flex items-center justify-between border-b border-white/5 pb-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5" /> Direct Concierge Messages ({session.messages.length})
                  </span>
                </div>
                <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                  {session.messages.map((m) => (
                    <div
                      key={m.id}
                      className={`p-2.5 rounded-xl border text-xs space-y-0.5 ${
                        m.sender === "admin"
                          ? "bg-sky-500/10 border-sky-500/25 text-zinc-100"
                          : "bg-zinc-900/90 border-white/10 text-zinc-300"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[9px] font-black uppercase">
                        <span className={m.sender === "admin" ? "text-sky-300" : "text-indigo-300"}>
                          {m.sender === "admin" ? (m.senderName || "Billing Concierge Desk") : "You"}
                        </span>
                        <span className="text-zinc-500 font-mono">
                          {new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                        </span>
                      </div>
                      {m.subject && <p className="text-[11px] font-bold text-white">{m.subject}</p>}
                      <p className="text-[11px] text-zinc-200 leading-relaxed whitespace-pre-wrap">{m.body}</p>
                    </div>
                  ))}
                </div>
                <form onSubmit={handleSendGuestReply} className="flex gap-2 pt-1">
                  <input
                    type="text"
                    placeholder="Reply to desk (no sign-in needed)..."
                    value={replyInput}
                    onChange={(e) => setReplyInput(e.target.value)}
                    className="flex-1 bg-zinc-900 border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-sky-500"
                  />
                  <button
                    type="submit"
                    disabled={isSendingReply || !replyInput.trim()}
                    className="px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-black font-black text-[10px] uppercase tracking-wider flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" /> Send
                  </button>
                </form>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* 3-Minute Delay Reconstructed Pop-up Notice */}
      <TenMinuteFollowUpModal
        isOpen={showTenMinutePopup}
        onClose={handleDismissTenMinutePopup}
        sessionId={activeSessionId || sessionId}
        customerName={effectiveName || session?.customerName}
        customerEmail={effectiveEmail || session?.customerEmail}
        itemTitle={itemTitle || session?.itemTitle}
        amount={safeAmount}
        currentMethod={selectedMethod}
        elapsedMinutes={
          session?.createdAt
            ? Math.max(3, Math.floor((nowMs - new Date(session.createdAt).getTime()) / 60000))
            : 3
        }
        isSwitching={isSwitchingMethod}
        onSwitchToP2P={onSwitchToMethod ? handleTenMinSwitchToP2P : undefined}
        onSwitchToOnramp={
          onSwitchToMethod || onSwitchToOnramp
            ? handleTenMinSwitchToOnramp
            : undefined
        }
      />
    </div>
  );
};
