import React, { useState, useEffect } from "react";
import { 
  ShieldCheck, 
  Send, 
  Clock, 
  Check, 
  Copy, 
  Save, 
  Edit3, 
  User, 
  CreditCard, 
  Smartphone, 
  Building2, 
  QrCode, 
  Sparkles, 
  AlertCircle, 
  CheckCircle2, 
  X, 
  Loader2,
  Settings,
  Eye,
  Trash2,
  RefreshCw,
  ExternalLink,
  Mail,
  MessageSquare,
  Bell,
  Ticket
} from "lucide-react";
import { CeeDeeTicketCreatorModal, CeeDeeTicketCreatorPrefill } from "./CeeDeeTicketCreatorModal";
import { isCeeDeeMeetGreetRecord } from "../../utils/ceedeeOrderInvalidation";
import { 
  PaymentSession, 
  ControlRoomPaymentPresets,
  AdminPaymentDetails,
  subscribeToAwaitingPaymentSessions,
  subscribeToControlRoomPaymentPresets,
  dispatchPaymentDetailsToSession,
  saveControlRoomPaymentPresets,
  deletePaymentSession,
  deletePaymentSessions,
  buildAdminDetailsFromPresets,
  sendSessionMailMessage,
  fetchAdminEmailStatus,
  notifyAdminEmailAlert,
  releaseSlotHold,
  fetchPaymentGatewayStatus,
  getConfiguredZeroKycMethods,
  DEFAULT_VULTA_CARD_URL,
  DEFAULT_CASHAPP_TAG,
  DEFAULT_CASHAPP_NAME,
  CASHAPP_HIGH_DEMAND_NOTICE,
  CHECKOUT_PAUSED
} from "../../services/paymentControlService";
import {
  approveControlRoomSession,
  ensureMayraRamirezOrderSynced,
  ensureLisaKartyOrderSynced,
} from "../../utils/orderSync";

export const ControlRoomPaymentDispatcher: React.FC = () => {
  const [sessions, setSessions] = useState<PaymentSession[]>([]);
  const [presets, setPresets] = useState<ControlRoomPaymentPresets | null>(null);
  const [selectedSession, setSelectedSession] = useState<PaymentSession | null>(null);
  const [sessionToDelete, setSessionToDelete] = useState<PaymentSession | null>(null);
  const [dispatchModalOpen, setDispatchModalOpen] = useState(false);
  const [presetsModalOpen, setPresetsModalOpen] = useState(false);
  const [bulkDeleteModalOpen, setBulkDeleteModalOpen] = useState(false);
  const [isDispatching, setIsDispatching] = useState(false);
  const [approvingSessionId, setApprovingSessionId] = useState<string | null>(null);
  const [releasingSessionId, setReleasingSessionId] = useState<string | null>(null);
  const [isSavingPresets, setIsSavingPresets] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [successToast, setSuccessToast] = useState<string | null>(null);
  const [activeFilter, setActiveFilter] = useState<"all" | "confirmed_sent" | "slot_holds" | "awaiting" | "unresponsive" | "submitted">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [emailStatus, setEmailStatus] = useState<{
    emailConfigured: boolean;
    provider: string;
    recipient: string;
  }>({ emailConfigured: false, provider: "none", recipient: "support@nflgridiron.company" });
  const [stripeConfigured, setStripeConfigured] = useState(false);
  const [isTestingEmail, setIsTestingEmail] = useState(false);
  const [emailTestResult, setEmailTestResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | "unsupported">(() => {
    if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
    return Notification.permission;
  });

  // Direct Website Mail Composer State (no external email needed)
  const [messageModalSession, setMessageModalSession] = useState<PaymentSession | null>(null);
  const [msgSubject, setMsgSubject] = useState("");
  const [msgBody, setMsgBody] = useState("");
  const [isSendingMsg, setIsSendingMsg] = useState(false);

  // CeeDee Lamb Unlimited VIP Ticket Creator State
  const [ticketCreatorOpen, setTicketCreatorOpen] = useState(false);
  const [ticketCreatorPrefill, setTicketCreatorPrefill] = useState<CeeDeeTicketCreatorPrefill | null>(null);

  // Dispatch Form State
  const [method, setMethod] = useState<string>("cashapp");
  const [identifier, setIdentifier] = useState(DEFAULT_CASHAPP_TAG);
  const [recipientName, setRecipientName] = useState(DEFAULT_CASHAPP_NAME);
  const [bankName, setBankName] = useState("");
  const [accountName, setAccountName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [routingNumber, setRoutingNumber] = useState("");
  const [mode, setMode] = useState("Cash App Instant Transfer");
  const [instructions, setInstructions] = useState(CASHAPP_HIGH_DEMAND_NOTICE);

  // Presets Form State
  const [presetForm, setPresetForm] = useState<Partial<ControlRoomPaymentPresets>>({
    cashappTag: DEFAULT_CASHAPP_TAG,
    cashappName: DEFAULT_CASHAPP_NAME,
    zelleName: "",
    zelleEmail: "",
    bankName: "",
    bankAccountName: "",
    bankAccountNumber: "",
    bankRoutingNumber: "",
    paypalEmail: "",
    paypalName: "",
    paypalMode: "FRIENDS AND FAMILY",
    paypalMeHandle: "",
    venmoHandle: "",
    venmoName: "",
    usdcAddress: "",
    usdcNetwork: "Base / Solana / ERC-20",
    btcAddress: "",
    ethAddress: "",
    usdtAddress: "",
    btcpayUrl: "",
    onrampProvider: "custom",
    rampHostApiKey: "",
    onrampCustomUrl: DEFAULT_VULTA_CARD_URL,
    cardOnrampEnabled: false,
    cardPaymentLink: "",
    cardLabel: "Debit / Credit Card",
    defaultInstructions: CASHAPP_HIGH_DEMAND_NOTICE,
    autoDispatchEnabled: true,
    ceedeeTotalSlots: 100,
    ceedeePriorClaimedSlots: 35,
    cardOnlyV3Applied: false
  });

  // Listen to active sessions (and ensure preset paid orders are synced once)
  useEffect(() => {
    void ensureMayraRamirezOrderSynced();
    void ensureLisaKartyOrderSynced();
    const unsub = subscribeToAwaitingPaymentSessions((list) => {
      setSessions(list);
    });
    return () => unsub();
  }, []);

  // Listen to saved presets
  useEffect(() => {
    const unsub = subscribeToControlRoomPaymentPresets((data) => {
      if (data) {
        const normalized: ControlRoomPaymentPresets = {
          ...data,
          cashappTag: (data.cashappTag || DEFAULT_CASHAPP_TAG).trim(),
          cashappName: (data.cashappName || DEFAULT_CASHAPP_NAME).trim(),
          defaultInstructions: (data.defaultInstructions || CASHAPP_HIGH_DEMAND_NOTICE).trim(),
          cardOnrampEnabled: false,
          onrampProvider: data.onrampProvider || "custom",
          onrampCustomUrl:
            data.onrampCustomUrl?.trim() && !/selar\.com|1pay\.cx/i.test(data.onrampCustomUrl)
              ? data.onrampCustomUrl.trim()
              : DEFAULT_VULTA_CARD_URL,
          cardOnlyV3Applied: false,
        };
        setPresets(normalized);
        setPresetForm(normalized);
      }
    });
    return () => unsub();
  }, []);

  // Fetch live mail transport & Stripe gateway configuration
  useEffect(() => {
    fetchAdminEmailStatus().then(setEmailStatus).catch(() => {});
    fetchPaymentGatewayStatus().then((res) => setStripeConfigured(res.stripeConfigured)).catch(() => {});
  }, []);

  const showNotification = (msg: string) => {
    setSuccessToast(msg);
    setTimeout(() => setSuccessToast(null), 4500);
  };

  const handleRequestBrowserNotifications = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    try {
      const perm = await Notification.requestPermission();
      setNotifPermission(perm);
      if (perm === "granted") {
        showNotification("Browser desktop alerts enabled for incoming payment requests & sent confirmations!");
      }
    } catch {
      // ignore permission prompt error
    }
  };

  const handleSendTestAlertEmail = async () => {
    if (isTestingEmail) return;
    setIsTestingEmail(true);
    try {
      const res = await notifyAdminEmailAlert({
        eventType: "test_alert",
        sessionId: `TEST-${Date.now()}`,
        customerName: "Admin Verification Test",
        customerEmail: "alexwtchmn@gmail.com",
        itemTitle: "CeeDee Lamb Public Meet & Greet Alert Test",
        amount: 95,
        paymentMethod: "USDC / Crypto",
        force: true,
      });
      if (res.ok) {
        const msg =
          res.message || `Test email alert delivered to ${res.recipient || emailStatus.recipient}!`;
        setEmailTestResult({ ok: true, text: msg });
        showNotification(msg);
      } else {
        const errMsg =
          res.message ||
            res.error ||
            `Mail transport not configured yet — add RESEND_API_KEY or SMTP_* in Secrets.`;
        setEmailTestResult({ ok: false, text: errMsg });
        showNotification(errMsg);
      }
    } finally {
      setIsTestingEmail(false);
    }
  };

  const handleApproveSession = async (s: PaymentSession) => {
    if (!s?.id || approvingSessionId) return;
    setApprovingSessionId(s.id);
    try {
      const res = await approveControlRoomSession({
        session: s,
        reviewedBy: "Control Room Admin",
      });
      showNotification(
        `Payment Received Confirmed for ${s.customerName || "Guest"}! Ticket ID ${res.finalCode} is live in Download Pass.`
      );
      if (isCeeDeeMeetGreetRecord(s)) {
        setTicketCreatorPrefill({
          buyerName: s.customerName || "Verified VIP Guest",
          buyerEmail: s.customerEmail || "",
          tier: Number(s.amount || 0) >= 350 || /jersey/i.test(s.itemTitle || "") ? "jersey" : "standard",
          quantity: Math.max(1, Math.min(4, Number((s as any).quantity || 1) || 1)),
          amountUsd: Number(s.amount || 100),
          linkedSessionId: s.id,
          ticketCode: res.finalCode,
          alreadyIssued: true,
        });
        setTicketCreatorOpen(true);
      }
    } catch (err: any) {
      console.error("Control Room approve session error:", err);
      showNotification("Failed to confirm payment: " + (err?.message || "Unknown error"));
    } finally {
      setApprovingSessionId(null);
    }
  };

  const handleReleaseSlotHold = async (s: PaymentSession) => {
    if (!s?.id || releasingSessionId) return;
    setReleasingSessionId(s.id);
    try {
      await releaseSlotHold(s.id);
      showNotification(`Released hold for ${s.customerName || "Guest"} — 1 slot returned to public pool.`);
    } catch (err: any) {
      console.error("Control Room release hold error:", err);
      showNotification("Failed to release hold: " + (err?.message || "Unknown error"));
    } finally {
      setReleasingSessionId(null);
    }
  };

  const handleOpenMessageModal = (s: PaymentSession) => {
    setMessageModalSession(s);
    setMsgSubject("Brief Vendor Verification Update");
    setMsgBody("");
  };

  const handleSendDirectMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageModalSession || !msgBody.trim()) return;
    setIsSendingMsg(true);
    try {
      await sendSessionMailMessage(messageModalSession.id, {
        sender: "admin",
        senderName: "Billing Concierge Desk",
        subject: msgSubject.trim() || "Order Status Update",
        body: msgBody.trim()
      });
      showNotification(`Live message delivered directly to ${messageModalSession.customerName || "guest"}'s screen!`);
      setMsgBody("");
    } catch (err: any) {
      console.error("Send message failed:", err);
      showNotification("Failed to send message: " + (err?.message || "Unknown error"));
    } finally {
      setIsSendingMsg(false);
    }
  };

  // Open dispatch modal for a specific customer session
  const handleOpenDispatch = (s: PaymentSession) => {
    setSelectedSession(s);
    setMethod(s.paymentMethod || "cashapp");

    // Pre-fill from existing details or presets
    if (s.adminPaymentDetails) {
      const d = s.adminPaymentDetails;
      setIdentifier(d.identifier || "");
      setRecipientName(d.recipientName || "");
      setBankName(d.bankName || "");
      setAccountName(d.accountName || "");
      setAccountNumber(d.accountNumber || "");
      setRoutingNumber(d.routingNumber || "");
      setMode(d.mode || "");
      setInstructions(d.instructions || "");
    } else if (presets) {
      applyPresetsForMethod(s.paymentMethod, presets);
    } else {
      setIdentifier("");
      setRecipientName("");
      setBankName("");
      setAccountName("");
      setAccountNumber("");
      setRoutingNumber("");
      setMode("");
      setInstructions("");
    }

    setDispatchModalOpen(true);
  };

  const applyPresetsForMethod = (m: string, p: ControlRoomPaymentPresets) => {
    if (m === "cashapp") {
      setIdentifier(p.cashappTag || DEFAULT_CASHAPP_TAG);
      setRecipientName(p.cashappName || DEFAULT_CASHAPP_NAME);
      setInstructions(p.defaultInstructions || CASHAPP_HIGH_DEMAND_NOTICE);
    } else if (m === "zelle") {
      setIdentifier(p.zelleEmail || "");
      setRecipientName(p.zelleName || "");
      setInstructions(p.defaultInstructions || "Send via Zelle banking app. Zero fees.");
    } else if (m === "bank") {
      setBankName(p.bankName || "");
      setAccountName(p.bankAccountName || "");
      setAccountNumber(p.bankAccountNumber || "");
      setRoutingNumber(p.bankRoutingNumber || "");
      setInstructions(p.defaultInstructions || "Domestic ACH or Wire Transfer.");
    } else if (m === "paypal") {
      setIdentifier(p.paypalEmail || p.paypalMeHandle || "");
      setRecipientName(p.paypalName || "");
      setMode(p.paypalMode || "FRIENDS AND FAMILY");
      setInstructions(p.defaultInstructions || "Send via PayPal Friends & Family for instant clearance.");
    } else if (m === "venmo") {
      setIdentifier(p.venmoHandle || "");
      setRecipientName(p.venmoName || "");
      setInstructions(p.defaultInstructions || "Send via Venmo app.");
    } else if (m === "crypto") {
      setIdentifier(p.usdcAddress || p.btcAddress || p.usdtAddress || p.ethAddress || p.btcpayUrl || "");
      setMode(p.usdcAddress ? `USDC (${p.usdcNetwork || "Base / Solana / ERC-20"})` : p.btcAddress ? "Bitcoin (BTC)" : "Crypto / Stablecoin");
      setInstructions(p.defaultInstructions || "Send exact equivalent to the verified deposit address.");
    } else if (m === "onramp") {
      const built = buildAdminDetailsFromPresets("onramp", p);
      setIdentifier(built?.identifier || "");
      setRecipientName(built?.recipientName || "Debit / Credit Card & Apple Pay");
      setMode(built?.mode || "Instant Card & Apple Pay Checkout");
      setInstructions(
        built?.instructions ||
          p.defaultInstructions ||
          "Pay securely using your Debit Card, Credit Card, or Apple Pay via our verified card checkout portal and upload your confirmation receipt."
      );
    } else if (m === "card") {
      setIdentifier(p.cardPaymentLink || "");
      setMode(p.cardLabel || "Secure Credit / Debit Card Portal");
      setInstructions(p.defaultInstructions || "Complete your card payment via the verified portal link below and upload your confirmation receipt.");
    }
  };

  // Submit dispatch to Firestore
  const handleConfirmDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSession) return;

    setIsDispatching(true);
    try {
      const details: AdminPaymentDetails = {
        method,
        identifier: identifier.trim(),
        recipientName: recipientName.trim(),
        bankName: bankName.trim(),
        accountName: accountName.trim(),
        accountNumber: accountNumber.trim(),
        routingNumber: routingNumber.trim(),
        mode: mode.trim(),
        instructions: instructions.trim()
      };

      await dispatchPaymentDetailsToSession(selectedSession.id, details);
      showNotification(`Payment details dispatched to ${selectedSession.customerName || "Customer"}!`);
      setDispatchModalOpen(false);
    } catch (err: any) {
      console.error(err);
      showNotification("Error dispatching payment details: " + (err?.message || String(err)));
    } finally {
      setIsDispatching(false);
    }
  };

  // Save Operator Presets & auto-dispatch to any currently waiting matching sessions
  const handleSavePresets = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingPresets(true);
    try {
      const normalizedPresets: Partial<ControlRoomPaymentPresets> = {
        ...presetForm,
        cashappTag: (presetForm.cashappTag || DEFAULT_CASHAPP_TAG).trim(),
        cashappName: (presetForm.cashappName || DEFAULT_CASHAPP_NAME).trim(),
        cardOnrampEnabled: false,
        cashappOnlyJanvelV1Applied: true,
        onrampProvider: presetForm.onrampProvider || "custom",
        onrampCustomUrl:
          presetForm.onrampCustomUrl?.trim() && !/vulta\.one|1pay\.cx/i.test(presetForm.onrampCustomUrl)
            ? presetForm.onrampCustomUrl.trim()
            : DEFAULT_VULTA_CARD_URL,
        cardOnlyV3Applied: false,
        autoDispatchEnabled: presetForm.autoDispatchEnabled !== false,
        ceedeeTotalSlots: Math.max(10, Math.min(5000, Math.round(Number(presetForm.ceedeeTotalSlots) || 100))),
        ceedeePriorClaimedSlots: Math.max(0, Math.min(5000, Math.round(Number(presetForm.ceedeePriorClaimedSlots ?? 35))))
      };
      await saveControlRoomPaymentPresets(normalizedPresets);

      let autoDispatchedCount = 0;
      if (normalizedPresets.autoDispatchEnabled !== false) {
        const waitingSessions = sessions.filter((s) => s.status === "awaiting_admin_details");
        const dispatchJobs = waitingSessions
          .map((s) => {
            const details = buildAdminDetailsFromPresets(
              s.paymentMethod,
              normalizedPresets as ControlRoomPaymentPresets
            );
            if (!details) return null;
            autoDispatchedCount += 1;
            return dispatchPaymentDetailsToSession(s.id, details);
          })
          .filter(Boolean) as Promise<void>[];

        if (dispatchJobs.length > 0) {
          await Promise.all(dispatchJobs);
        }
      }

      showNotification(
        autoDispatchedCount > 0
          ? `Presets saved & auto-dispatched to ${autoDispatchedCount} waiting session(s)!`
          : "Control room payment presets saved & auto-dispatch active!"
      );
      setPresetsModalOpen(false);
    } catch (err: any) {
      console.error(err);
      showNotification("Error saving presets: " + (err?.message || String(err)));
    } finally {
      setIsSavingPresets(false);
    }
  };

  // Delete a single customer order/session
  const handleConfirmDeleteSession = async () => {
    if (!sessionToDelete) return;
    setIsDeleting(true);
    try {
      await deletePaymentSession(sessionToDelete.id);
      showNotification(`Deleted order for ${sessionToDelete.customerName || "Customer"} (${sessionToDelete.id})`);
      setSessionToDelete(null);
    } catch (err: any) {
      console.error("Delete session error:", err);
      showNotification("Error deleting customer order: " + (err?.message || String(err)));
    } finally {
      setIsDeleting(false);
    }
  };

  // Bulk delete all orders where customer has not responded
  const handleConfirmBulkDeleteUnresponsive = async () => {
    if (unresponsiveSessions.length === 0) return;
    setIsDeleting(true);
    try {
      const ids = unresponsiveSessions.map(s => s.id);
      await deletePaymentSessions(ids);
      showNotification(`Deleted ${ids.length} unresponsive customer orders.`);
      setBulkDeleteModalOpen(false);
    } catch (err: any) {
      console.error("Bulk delete error:", err);
      showNotification("Error deleting unresponsive orders: " + (err?.message || String(err)));
    } finally {
      setIsDeleting(false);
    }
  };

  const getTimeAgo = (ts?: number) => {
    if (!ts) return "Recently";
    const diffMinutes = Math.floor((Date.now() - ts) / 60000);
    if (diffMinutes < 1) return "Just now";
    if (diffMinutes === 1) return "1 min ago";
    if (diffMinutes < 60) return `${diffMinutes} mins ago`;
    const diffHours = Math.floor(diffMinutes / 60);
    if (diffHours === 1) return "1 hr ago";
    if (diffHours < 24) return `${diffHours} hrs ago`;
    return `${Math.floor(diffHours / 24)}d ago`;
  };

  // Helper groupings
  const confirmedSentCount = sessions.filter(
    s => Boolean(s.customerConfirmedSent) || s.status === "payment_submitted"
  ).length;
  const pendingConfirmedSentCount = sessions.filter(
    s => (Boolean(s.customerConfirmedSent) || s.status === "payment_submitted") && s.status !== "completed"
  ).length;
  const slotHoldCount = sessions.filter(s => s.status === "slot_reserved").length;
  const awaitingCount = sessions.filter(s => s.status === "awaiting_admin_details").length;
  const unresponsiveSessions = sessions.filter(
    s => s.status === "details_provided" && !s.referenceTag && !s.receiptUrl
  );
  const unresponsiveCount = unresponsiveSessions.length;
  const submittedCount = sessions.filter(
    s => s.status === "payment_submitted" || Boolean(s.receiptUrl)
  ).length;

  // Filtered session list (prioritize confirmed sent & awaiting at top when viewing All)
  const filteredSessions = sessions.filter((s) => {
    const isConfirmedSent = Boolean(s.customerConfirmedSent) || s.status === "payment_submitted";
    // Tab filter
    if (activeFilter === "confirmed_sent" && !isConfirmedSent) return false;
    if (activeFilter === "slot_holds" && s.status !== "slot_reserved") return false;
    if (activeFilter === "awaiting" && s.status !== "awaiting_admin_details") return false;
    if (activeFilter === "unresponsive") {
      const isUnresponsive = s.status === "details_provided" && !s.referenceTag && !s.receiptUrl;
      if (!isUnresponsive) return false;
    }
    if (activeFilter === "submitted") {
      const isSubmitted = s.status === "payment_submitted" || Boolean(s.receiptUrl);
      if (!isSubmitted) return false;
    }

    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const matchName = s.customerName?.toLowerCase().includes(q);
      const matchEmail = s.customerEmail?.toLowerCase().includes(q);
      const matchId = s.id?.toLowerCase().includes(q);
      const matchItem = s.itemTitle?.toLowerCase().includes(q);
      const matchMethod = s.paymentMethod?.toLowerCase().includes(q);
      const matchRef = s.referenceTag?.toLowerCase().includes(q);
      const matchPartner = s.partnerClicked?.toLowerCase().includes(q);
      if (!matchName && !matchEmail && !matchId && !matchItem && !matchMethod && !matchRef && !matchPartner) {
        return false;
      }
    }

    return true;
  }).sort((a, b) => {
    const rank = (s: PaymentSession) => {
      const isComp = s.status === "completed";
      const isSub = !isComp && (Boolean(s.customerConfirmedSent) || s.status === "payment_submitted");
      if (isSub) return 0;
      if (!isComp && s.status === "awaiting_admin_details") return 1;
      if (!isComp && s.status !== "cancelled") return 2;
      if (isComp) return 3;
      return 4;
    };
    const rDiff = rank(a) - rank(b);
    if (rDiff !== 0) return rDiff;
    return (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0);
  });

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {successToast && (
        <div className="fixed top-5 right-5 z-[1000] p-4 bg-emerald-500 text-black font-black text-xs uppercase tracking-wider rounded-2xl shadow-2xl flex items-center gap-2 border border-black/10">
          <CheckCircle2 className="w-5 h-5 stroke-[2.5]" />
          <span>{successToast}</span>
        </div>
      )}

      {/* Header with Preset Settings and Actions */}
      <div className="p-6 bg-zinc-950 border border-white/10 rounded-3xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="w-8 h-8 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-400 flex items-center justify-center">
              <CreditCard className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-black uppercase text-white tracking-wider">
              Control Room Live Payment Dispatcher
            </h3>
            {pendingConfirmedSentCount > 0 && (
              <span className="animate-pulse px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 font-mono text-[10px] font-black uppercase">
                {pendingConfirmedSentCount} Confirmed Sent
              </span>
            )}
            {awaitingCount > 0 && (
              <span className="animate-pulse px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 font-mono text-[10px] font-black uppercase">
                {awaitingCount} Awaiting Details
              </span>
            )}
            {unresponsiveCount > 0 && (
              <span className="px-2.5 py-0.5 rounded-full bg-zinc-800 border border-white/10 text-zinc-300 font-mono text-[10px] font-black uppercase">
                {unresponsiveCount} No Response
              </span>
            )}
          </div>
          <p className="text-xs text-zinc-400 mt-1">
            Input verified payment destination details directly to customers in real-time and approve customers who confirm payment sent.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {notifPermission !== "unsupported" && notifPermission !== "granted" && (
            <button
              type="button"
              onClick={handleRequestBrowserNotifications}
              className="px-3.5 py-2.5 bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-sky-300 font-black text-xs uppercase tracking-wider rounded-2xl flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5" />
              Enable Alerts
            </button>
          )}

          {unresponsiveCount > 0 && (
            <button
              type="button"
              onClick={() => setBulkDeleteModalOpen(true)}
              className="px-3.5 py-2.5 bg-red-950/40 hover:bg-red-900/60 border border-red-500/30 text-red-300 font-black text-xs uppercase tracking-wider rounded-2xl flex items-center gap-2 transition-all cursor-pointer shadow-md"
            >
              <Trash2 className="w-4 h-4 text-red-400" />
              Clear Non-Responding ({unresponsiveCount})
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setTicketCreatorPrefill(null);
              setTicketCreatorOpen(true);
            }}
            className="px-4 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-black font-black text-xs uppercase tracking-wider rounded-2xl flex items-center gap-2 transition-all cursor-pointer shadow-lg shadow-emerald-500/20"
          >
            <Ticket className="w-4 h-4" />
            Create &amp; Issue CeeDee VIP Ticket
          </button>

          <button
            type="button"
            onClick={() => setPresetsModalOpen(true)}
            className="px-4 py-2.5 bg-zinc-900 hover:bg-zinc-800 border border-white/10 text-white font-black text-xs uppercase tracking-wider rounded-2xl flex items-center gap-2 transition-all cursor-pointer self-start md:self-auto"
          >
            <Settings className="w-4 h-4 text-zinc-400" />
            Configure Saved Presets
          </button>
        </div>
      </div>

      {/* Checkout Status Banner */}
      <div className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
        CHECKOUT_PAUSED
          ? "bg-amber-500/10 border-amber-500/35"
          : "bg-emerald-500/10 border-emerald-500/30"
      }`}>
        <div className="flex items-start gap-2.5">
          <ShieldCheck className={`w-4 h-4 shrink-0 mt-0.5 ${CHECKOUT_PAUSED ? "text-amber-400" : "text-emerald-400"}`} />
          <div className="space-y-0.5">
            <p className="font-black uppercase tracking-wider text-white">
              {CHECKOUT_PAUSED
                ? "All Payments Paused · No Public CeeDee Tickets Available"
                : "$100 & $350 (Signed Jersey) Card Checkouts Active · Issue CeeDee VIP Tickets"}
            </p>
            <p className="text-[11px] text-zinc-300 leading-snug">
              {CHECKOUT_PAUSED
                ? "All payments are currently paused sitewide and public visitors see that no CeeDee Lamb tickets are currently available. Existing buyers can still download their passes, and you can still create or approve VIP tickets below."
                : <>When you receive a $100 ticket or $350 Signed Jersey payment, click <strong className="text-emerald-300">Yes, Payment Has Been Received</strong> on a live request below (or <strong className="text-emerald-300">Create &amp; Issue CeeDee VIP Ticket</strong> for any direct buyer) to generate their ticket and show them instructions to click <strong className="text-white">Download Pass</strong>.</>}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setTicketCreatorPrefill(null);
            setTicketCreatorOpen(true);
          }}
          className="min-h-[38px] px-3.5 py-2 rounded-xl bg-white hover:bg-zinc-200 text-[#041E42] font-black text-[11px] uppercase tracking-wider shrink-0 cursor-pointer inline-flex items-center gap-1.5"
        >
          <Ticket className="w-3.5 h-3.5" />
          New CeeDee VIP Ticket
        </button>
      </div>

      {/* Email Alert Gateway Status Banner -> support@nflgridiron.company */}
      <div className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
        emailStatus.emailConfigured
          ? "bg-emerald-500/10 border-emerald-500/35"
          : "bg-amber-500/10 border-amber-500/35"
      }`}>
        <div className="flex items-start gap-2.5">
          <Mail className={`w-4 h-4 shrink-0 mt-0.5 ${emailStatus.emailConfigured ? "text-emerald-400" : "text-amber-400"}`} />
          <div className="space-y-0.5">
            <p className="font-black uppercase tracking-wider text-white">
              {emailStatus.emailConfigured
                ? `Mail Alerts Active (${emailStatus.provider.toUpperCase()}) -> ${emailStatus.recipient}`
                : `Mail Alerts Target: ${emailStatus.recipient} (SMTP / Resend Secret Needed)`}
            </p>
            <p className="text-[11px] text-zinc-300 leading-snug">
              {emailStatus.emailConfigured
                ? `Immediate email alerts are dispatched to ${emailStatus.recipient} whenever a customer requests payment details or confirms payment sent.`
                : `In-app & browser notifications are active right now. To also forward emails into ${emailStatus.recipient}, add RESEND_API_KEY (or SMTP_HOST, SMTP_USER, SMTP_PASS) in AI Studio Secrets.`}
            </p>
            {emailTestResult && (
              <p className={`text-[11px] font-bold pt-1 ${emailTestResult.ok ? "text-emerald-300" : "text-rose-300"}`}>
                {emailTestResult.text}
              </p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={handleSendTestAlertEmail}
          disabled={isTestingEmail}
          className="min-h-[38px] px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-white/15 text-white font-bold text-[11px] uppercase tracking-wider inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
        >
          {isTestingEmail ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5 text-sky-400" />}
          <span>{isTestingEmail ? "Testing..." : "Test Mail Alert"}</span>
        </button>
      </div>

      {/* Filter Tabs & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-zinc-950/60 p-3 rounded-2xl border border-white/5">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          <button
            type="button"
            onClick={() => setActiveFilter("all")}
            className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${
              activeFilter === "all"
                ? "bg-white text-black shadow"
                : "bg-zinc-900 text-zinc-400 hover:text-white border border-white/5"
            }`}
          >
            All Orders ({sessions.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveFilter("confirmed_sent")}
            className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${
              activeFilter === "confirmed_sent"
                ? "bg-emerald-500 text-black shadow"
                : pendingConfirmedSentCount > 0
                ? "bg-emerald-500/20 text-emerald-300 hover:text-white border border-emerald-400/50 animate-pulse"
                : "bg-zinc-900 text-zinc-400 hover:text-white border border-white/5"
            }`}
          >
            Confirmed Sent ({confirmedSentCount})
          </button>

          <button
            type="button"
            onClick={() => setActiveFilter("slot_holds")}
            className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${
              activeFilter === "slot_holds"
                ? "bg-sky-500 text-black shadow"
                : slotHoldCount > 0
                ? "bg-sky-500/15 text-sky-300 hover:text-white border border-sky-500/40"
                : "bg-zinc-900 text-zinc-400 hover:text-white border border-white/5"
            }`}
          >
            Slot Holds ({slotHoldCount})
          </button>

          <button
            type="button"
            onClick={() => setActiveFilter("awaiting")}
            className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${
              activeFilter === "awaiting"
                ? "bg-amber-500 text-black shadow"
                : awaitingCount > 0
                ? "bg-amber-500/15 text-amber-300 hover:text-white border border-amber-500/40"
                : "bg-zinc-900 text-zinc-400 hover:text-white border border-white/5"
            }`}
          >
            Awaiting Details ({awaitingCount})
          </button>

          <button
            type="button"
            onClick={() => setActiveFilter("unresponsive")}
            className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${
              activeFilter === "unresponsive"
                ? "bg-red-500 text-white shadow"
                : "bg-zinc-900 text-zinc-400 hover:text-white border border-white/5"
            }`}
          >
            Haven't Responded ({unresponsiveCount})
          </button>

          <button
            type="button"
            onClick={() => setActiveFilter("submitted")}
            className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${
              activeFilter === "submitted"
                ? "bg-emerald-500 text-black shadow"
                : "bg-zinc-900 text-zinc-400 hover:text-white border border-white/5"
            }`}
          >
            Payment Submitted ({submittedCount})
          </button>
        </div>

        <div className="relative min-w-[200px] max-w-xs w-full">
          <input
            type="text"
            placeholder="Search by customer, order #..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-zinc-900 border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-blue-500"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white text-xs"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Real-time Customer Queue */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-black uppercase tracking-wider text-zinc-400">
            {activeFilter === "unresponsive" ? "Customer Orders That Haven't Responded" : "Active Customer Checkout Sessions"} ({filteredSessions.length})
          </h4>
          <span className="text-[10px] text-zinc-500 font-mono">Real-time Firestore sync</span>
        </div>

        {filteredSessions.length === 0 ? (
          <div className="p-10 bg-zinc-950 border border-white/5 rounded-2xl text-center space-y-2">
            <Clock className="w-8 h-8 text-zinc-600 mx-auto" />
            <p className="text-xs font-bold text-zinc-400 uppercase tracking-wide">
              {sessions.length === 0
                ? "No Customers Currently in Payment Queue"
                : activeFilter === "unresponsive"
                ? "No Unresponsive Orders Found"
                : "No Matching Orders for This Filter"}
            </p>
            <p className="text-[10px] text-zinc-600 max-w-md mx-auto">
              {activeFilter === "unresponsive"
                ? "Customers who were given payment details but have not yet submitted payment or responded will appear here."
                : "When a customer selects a payment method during checkout, their session appears here instantly for you to input destination details."}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3">
            {filteredSessions.map((s) => {
              const isCompleted = s.status === "completed";
              const isCancelled = s.status === "cancelled";
              const isSlotHold = s.status === "slot_reserved";
              const isHoldExpired = Boolean(
                isSlotHold && s.holdExpiresAt && Date.now() >= s.holdExpiresAt
              );
              const isConfirmedSent = Boolean(s.customerConfirmedSent);
              const isAwaiting = s.status === "awaiting_admin_details";
              const isSubmitted = s.status === "payment_submitted" || isConfirmedSent;
              const isProvided = s.status === "details_provided";
              const isUnresponsive = isProvided && !s.referenceTag && !s.receiptUrl;

              return (
                <div
                  key={s.id}
                  className={`p-4 rounded-2xl border transition-all flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                    isCompleted
                      ? "bg-emerald-500/5 border-emerald-500/35"
                      : isSubmitted
                      ? "bg-emerald-500/10 border-emerald-400/45 shadow-lg shadow-emerald-500/10"
                      : isSlotHold
                      ? isHoldExpired
                        ? "bg-zinc-950 border-zinc-700/60"
                        : "bg-sky-500/5 border-sky-400/35 shadow-lg shadow-sky-500/5"
                      : isCancelled
                      ? "bg-zinc-950/70 border-white/5 opacity-75"
                      : isAwaiting
                      ? "bg-amber-500/5 border-amber-500/30 shadow-lg shadow-amber-500/5"
                      : isUnresponsive
                      ? "bg-zinc-950 border-amber-500/20"
                      : "bg-zinc-950 border-white/5"
                  }`}
                >
                  {/* Left Column: Customer & Item Info */}
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-[9px] font-bold text-zinc-500 bg-zinc-900 px-2 py-0.5 rounded border border-white/5">
                        {s.id}
                      </span>
                      <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full ${
                        isCompleted
                          ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                          : isSubmitted
                          ? "bg-emerald-500/25 text-emerald-300 border border-emerald-400/50"
                          : isSlotHold
                          ? isHoldExpired
                            ? "bg-zinc-800 text-zinc-300 border border-zinc-600"
                            : "bg-sky-500/20 text-sky-300 border border-sky-400/40"
                          : isCancelled
                          ? "bg-zinc-800 text-zinc-400 border border-zinc-700"
                          : isAwaiting
                          ? "bg-amber-500/20 text-amber-300 border border-amber-500/30 animate-pulse"
                          : isUnresponsive
                          ? "bg-red-500/20 text-red-300 border border-red-500/30"
                          : "bg-blue-500/20 text-blue-300 border border-blue-500/30"
                      }`}>
                        {isCompleted
                          ? `APPROVED · PASS ${s.ticketCode || "ISSUED"}`
                          : s.customerConfirmedSent
                          ? "PAYMENT CONFIRMED BY CUSTOMER · AWAITING YOUR APPROVAL"
                          : isSlotHold
                          ? isHoldExpired
                            ? "HOLD EXPIRED — SLOT RELEASED"
                            : `${s.holdDays || 4}-DAY HOLD · $0 PAID YET`
                          : isCancelled
                          ? "RELEASED / CANCELLED"
                          : isAwaiting 
                          ? "Awaiting Payment Details" 
                          : isSubmitted 
                          ? "Customer Submitted Payment" 
                          : isUnresponsive 
                          ? "No Customer Response Yet" 
                          : "Details Dispatched"}
                      </span>
                      <span className="text-[9px] font-bold text-zinc-400 uppercase">
                        Method: <strong className="text-white">{s.paymentMethod}</strong>
                      </span>
                      {s.createdAt && (
                        <span className="text-[9px] text-zinc-500 font-mono">
                          Created {getTimeAgo(s.createdAt)}
                        </span>
                      )}
                    </div>

                    <div className="flex items-baseline gap-2 flex-wrap">
                      <h5 className="text-sm font-black uppercase text-white truncate">
                        {s.itemTitle}
                      </h5>
                      <span className="text-base font-black font-mono text-emerald-400">
                        ${s.amount.toLocaleString()}
                      </span>
                      {s.venue && (
                        <span className="text-[10px] font-bold text-sky-300">
                          · {s.venue}
                        </span>
                      )}
                    </div>

                    <div className="text-[11px] text-zinc-400 flex items-center gap-3 flex-wrap">
                      <span className="flex items-center gap-1 font-semibold text-white">
                        <User className="w-3.5 h-3.5 text-zinc-500" />
                        {s.customerName || "Customer"}
                      </span>
                      {s.customerEmail && (
                        <span className="text-sky-300 font-mono font-semibold">
                          {s.customerEmail}
                        </span>
                      )}
                      {s.customerPhone && (
                        <span className="text-zinc-500 font-mono">
                          {s.customerPhone}
                        </span>
                      )}
                    </div>

                    {/* 4-5 Day Slot Hold Deadline Callout */}
                    {isSlotHold && (
                      <div className={`text-[10px] p-2.5 rounded-xl border flex items-start gap-2 mt-1 ${
                        isHoldExpired
                          ? "text-zinc-300 bg-zinc-900 border-zinc-700"
                          : "text-sky-100 bg-sky-500/15 border-sky-400/40"
                      }`}>
                        <Clock className="w-3.5 h-3.5 shrink-0 text-sky-300 mt-0.5" />
                        <span>
                          {isHoldExpired ? (
                            <>
                              This {s.holdDays || 4}-day hold expired at{" "}
                              <strong className="font-mono text-white">
                                {s.holdExpiresAt ? new Date(s.holdExpiresAt).toLocaleString() : "deadline"}
                              </strong>{" "}
                              — slot has been returned automatically to the public pool.
                            </>
                          ) : (
                            <>
                              Reserving 1 public Meet &amp; Greet slot on a{" "}
                              <strong className="text-white">{s.holdDays || 4}-day hold ($0 paid yet)</strong>. Expires{" "}
                              <strong className="text-amber-300 font-mono">
                                {s.holdExpiresAt ? new Date(s.holdExpiresAt).toLocaleString() : ""}
                              </strong>
                              . If unpaid, the slot frees automatically (or click <strong className="text-white">Release Slot</strong>).
                            </>
                          )}
                        </span>
                      </div>
                    )}

                    {/* Customer Confirmed Sent Callout */}
                    {s.customerConfirmedSent && !isCompleted && (
                      <div className="text-[10px] p-2.5 rounded-xl border flex items-start gap-2 mt-1 text-emerald-100 bg-emerald-500/15 border-emerald-400/40">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-300 mt-0.5" />
                        <span>
                          Customer confirmed sending payment {getTimeAgo(s.sentConfirmedAt || s.updatedAt)}. Click <strong className="text-emerald-300">Yes, Payment Has Been Received</strong> once verified to unlock their Download Pass instructions.
                        </span>
                      </div>
                    )}

                    {/* If details already provided, display preview */}
                    {s.adminPaymentDetails && (
                      <div className="text-[10px] text-zinc-400 bg-zinc-900/80 p-2 rounded-xl border border-white/5 flex items-center gap-3 mt-2 flex-wrap">
                        <span className="text-zinc-500 font-bold uppercase">Dispatched Destination:</span>
                        <span className="font-mono font-bold text-emerald-400">
                          {s.adminPaymentDetails.identifier || s.adminPaymentDetails.accountNumber || s.adminPaymentDetails.bankName}
                        </span>
                        {s.adminPaymentDetails.recipientName && (
                          <span className="text-zinc-400 font-semibold">({s.adminPaymentDetails.recipientName})</span>
                        )}
                        {s.adminPaymentDetails.updatedAt && (
                          <span className="text-zinc-500 text-[9px] font-mono ml-auto">
                            Sent {getTimeAgo(s.adminPaymentDetails.updatedAt)}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Unresponsive Alert Callout */}
                    {isUnresponsive && (
                      <div className="text-[10px] text-amber-300 bg-amber-500/10 p-2 rounded-xl border border-amber-500/20 flex items-center gap-2 mt-1">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0 text-amber-400" />
                        <span>Payment details were dispatched {getTimeAgo(s.updatedAt || s.createdAt)}, but customer has not responded or submitted proof.</span>
                      </div>
                    )}

                    {/* If customer submitted payment receipt */}
                    {s.referenceTag && (
                      <div className="text-[10px] text-emerald-400 bg-emerald-500/10 p-2 rounded-xl border border-emerald-500/20 flex items-center gap-3 mt-1">
                        <span className="font-bold uppercase">Customer Ref / Tag:</span>
                        <span className="font-mono font-black">{s.referenceTag}</span>
                        {s.receiptUrl && (
                          <a
                            href={s.receiptUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-400 hover:underline flex items-center gap-1 ml-auto font-bold"
                          >
                            <ExternalLink className="w-3 h-3" /> View Receipt
                          </a>
                        )}
                      </div>
                    )}

                    {/* Direct In-Website Mail Preview */}
                    {Array.isArray(s.messages) && s.messages.length > 0 && (() => {
                      const lastMsg = s.messages[s.messages.length - 1];
                      const isGuestReply = lastMsg.sender === "customer";
                      return (
                        <div className={`text-[10px] p-2.5 rounded-xl border flex items-start justify-between gap-2 mt-1 ${
                          isGuestReply
                            ? "bg-indigo-500/15 border-indigo-400/35 text-indigo-100"
                            : "bg-zinc-900/90 border-white/10 text-zinc-300"
                        }`}>
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className={`text-[9px] font-black uppercase tracking-wider ${
                                isGuestReply ? "text-indigo-300" : "text-sky-400"
                              }`}>
                                {isGuestReply ? "Guest Replied" : "Latest Desk Note Sent"} · {s.messages.length} msg{s.messages.length > 1 ? "s" : ""}
                              </span>
                              {lastMsg.createdAt && (
                                <span className="text-[9px] text-zinc-500 font-mono">
                                  {getTimeAgo(lastMsg.createdAt)}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-zinc-200 line-clamp-1">
                              {lastMsg.subject ? <strong className="text-white">{lastMsg.subject}: </strong> : null}
                              {lastMsg.body}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleOpenMessageModal(s)}
                            className="text-[9px] font-black uppercase text-sky-400 hover:text-white shrink-0 underline cursor-pointer"
                          >
                            Open Thread
                          </button>
                        </div>
                      );
                    })()}
                  </div>

                  {/* Right Column: Actions (Approve & Issue Pass + Message Guest + Dispatch + Delete) */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {!isCompleted ? (
                      <button
                        type="button"
                        onClick={() => handleApproveSession(s)}
                        disabled={approvingSessionId === s.id}
                        className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-black font-black text-xs uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer shadow-md shadow-emerald-500/20"
                      >
                        {approvingSessionId === s.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        )}
                        <span>{approvingSessionId === s.id ? "Confirming & Issuing..." : "Yes, Payment Has Been Received"}</span>
                      </button>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-3.5 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 font-mono text-[11px] font-black flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                          <span>{s.ticketCode || "PAID · ISSUED"}</span>
                        </span>
                        {isCeeDeeMeetGreetRecord(s) && (
                          <button
                            type="button"
                            onClick={() => {
                              setTicketCreatorPrefill({
                                buyerName: s.customerName || "Verified VIP Guest",
                                buyerEmail: s.customerEmail || "",
                                tier:
                                  s.signedJerseyIncluded === true
                                    ? "jersey"
                                    : s.signedJerseyIncluded === false
                                    ? "standard"
                                    : /jersey/i.test(s.itemTitle || "") ||
                                      (Math.max(1, Number(s.quantity || 1) || 1) === 1 && Number(s.amount || 0) >= 350)
                                    ? "jersey"
                                    : "standard",
                                quantity: Math.max(1, Math.min(4, Number((s as any).quantity || 1) || 1)),
                                amountUsd: Number(s.amount || 100),
                                linkedSessionId: s.id,
                                ticketCode: s.ticketCode || "",
                                alreadyIssued: true,
                              });
                              setTicketCreatorOpen(true);
                            }}
                            className="px-3 py-2.5 rounded-xl bg-white hover:bg-zinc-200 text-[#041E42] font-black text-[11px] uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                          >
                            <Ticket className="w-3.5 h-3.5" />
                            <span>View VIP Ticket &amp; Instructions</span>
                          </button>
                        )}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => handleOpenMessageModal(s)}
                      className={`px-3.5 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer border ${
                        s.messages?.length && s.messages[s.messages.length - 1]?.sender === "customer"
                          ? "bg-indigo-600 hover:bg-indigo-500 text-white border-indigo-400/40 shadow-md shadow-indigo-600/20"
                          : "bg-zinc-900 hover:bg-zinc-800 text-sky-300 hover:text-white border-sky-500/30"
                      }`}
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>Message Guest</span>
                      {Array.isArray(s.messages) && s.messages.length > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-black/35 text-[10px] font-mono">
                          {s.messages.length}
                        </span>
                      )}
                    </button>

                    {isSlotHold && !isHoldExpired && (
                      <button
                        type="button"
                        onClick={() => handleReleaseSlotHold(s)}
                        disabled={releasingSessionId === s.id}
                        className="px-3.5 py-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-200 font-black text-xs uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer"
                      >
                        {releasingSessionId === s.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="w-3.5 h-3.5" />
                        )}
                        <span>{releasingSessionId === s.id ? "Releasing..." : "Release Slot"}</span>
                      </button>
                    )}

                    {!isCompleted && !isSlotHold && !isCancelled && (
                      <button
                        type="button"
                        onClick={() => handleOpenDispatch(s)}
                        className={`px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer shadow-md ${
                          isAwaiting
                            ? "bg-amber-500 hover:bg-amber-400 text-black shadow-amber-500/20 animate-bounce"
                            : "bg-blue-600 hover:bg-blue-500 text-white shadow-blue-600/20"
                        }`}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        {isAwaiting ? "Input & Dispatch Details" : "Update Details"}
                      </button>
                    )}

                    {/* Delete Customer Order Button */}
                    <button
                      type="button"
                      onClick={() => setSessionToDelete(s)}
                      title="Delete customer order"
                      className="px-3 py-2.5 rounded-xl bg-red-950/40 hover:bg-red-600 text-red-400 hover:text-white border border-red-500/20 hover:border-red-600 font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer shadow-sm"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Delete</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* SINGLE SESSION DELETE CONFIRMATION MODAL */}
      {sessionToDelete && (
        <div className="fixed inset-0 z-[1100] flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
          <div className="bg-zinc-900 border border-red-500/30 rounded-3xl w-full max-w-md overflow-hidden shadow-2xl space-y-4 p-6">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-red-500/20 border border-red-500/30 text-red-400 flex items-center justify-center shrink-0">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-black uppercase text-white tracking-wide">
                  Delete Customer Order?
                </h3>
                <p className="text-xs text-zinc-400">
                  Permanently remove this order from the dispatch queue.
                </p>
              </div>
            </div>

            <div className="p-4 bg-zinc-950 rounded-2xl border border-white/5 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-zinc-500 font-bold uppercase text-[10px]">Customer:</span>
                <span className="font-bold text-white">{sessionToDelete.customerName || "Customer"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500 font-bold uppercase text-[10px]">Item / Experience:</span>
                <span className="font-bold text-white truncate max-w-[200px]">{sessionToDelete.itemTitle}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500 font-bold uppercase text-[10px]">Amount:</span>
                <span className="font-mono font-black text-emerald-400">${sessionToDelete.amount.toLocaleString()}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500 font-bold uppercase text-[10px]">Method:</span>
                <span className="font-bold text-blue-400 uppercase">{sessionToDelete.paymentMethod}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500 font-bold uppercase text-[10px]">Order / Session ID:</span>
                <span className="font-mono text-zinc-400">{sessionToDelete.id}</span>
              </div>
              {sessionToDelete.status === "details_provided" && !sessionToDelete.referenceTag && (
                <div className="pt-2 border-t border-white/5 text-[11px] text-amber-400">
                  ⚠️ This customer was given payment details but has not responded.
                </div>
              )}
            </div>

            <p className="text-[11px] text-zinc-400">
              Are you sure you want to delete this customer's order? This action cannot be undone.
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setSessionToDelete(null)}
                disabled={isDeleting}
                className="px-4 py-2.5 rounded-xl bg-zinc-800 text-zinc-300 hover:text-white text-xs font-bold uppercase transition-all"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteSession}
                disabled={isDeleting}
                className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-black uppercase tracking-wider flex items-center gap-2 transition-all cursor-pointer shadow-lg shadow-red-600/30"
              >
                {isDeleting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Deleting...
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" />
                    Permanently Delete Order
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BULK DELETE UNRESPONSIVE CONFIRMATION MODAL */}
      {bulkDeleteModalOpen && (
        <div className="fixed inset-0 z-[1100] flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
          <div className="bg-zinc-900 border border-red-500/30 rounded-3xl w-full max-w-md overflow-hidden shadow-2xl space-y-4 p-6">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-red-500/20 border border-red-500/30 text-red-400 flex items-center justify-center shrink-0">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-black uppercase text-white tracking-wide">
                  Delete All Non-Responding Orders?
                </h3>
                <p className="text-xs text-zinc-400">
                  Clear {unresponsiveCount} customer orders that have not responded.
                </p>
              </div>
            </div>

            <div className="max-h-48 overflow-y-auto space-y-2 p-3 bg-zinc-950 rounded-2xl border border-white/5">
              {unresponsiveSessions.map((s, idx) => (
                <div key={`${s.id || idx}-${idx}`} className="flex items-center justify-between text-xs py-1 border-b border-white/5 last:border-0">
                  <div className="truncate pr-2">
                    <span className="font-bold text-white block">{s.customerName || "Customer"}</span>
                    <span className="text-[10px] text-zinc-500 font-mono">{s.paymentMethod.toUpperCase()} · {s.id}</span>
                  </div>
                  <span className="font-mono font-bold text-emerald-400 shrink-0">${s.amount.toLocaleString()}</span>
                </div>
              ))}
            </div>

            <p className="text-[11px] text-zinc-400">
              This will remove all {unresponsiveCount} customer checkout orders where payment details were dispatched but no customer reply or proof was submitted.
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setBulkDeleteModalOpen(false)}
                disabled={isDeleting}
                className="px-4 py-2.5 rounded-xl bg-zinc-800 text-zinc-300 hover:text-white text-xs font-bold uppercase transition-all"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmBulkDeleteUnresponsive}
                disabled={isDeleting}
                className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-black uppercase tracking-wider flex items-center gap-2 transition-all cursor-pointer shadow-lg shadow-red-600/30"
              >
                {isDeleting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Deleting All...
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" />
                    Delete {unresponsiveCount} Orders
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DISPATCH INPUT MODAL */}
      {dispatchModalOpen && selectedSession && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="bg-zinc-900 border border-white/10 rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
            <div className="p-5 border-b border-white/5 flex items-center justify-between bg-zinc-950">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-600/20 border border-blue-500/30 text-blue-400 flex items-center justify-center">
                  <Send className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black uppercase text-white tracking-wide">
                    Input Payment Details for Customer
                  </h3>
                  <p className="text-[10px] text-zinc-400 font-bold truncate max-w-xs">
                    {selectedSession.customerName} · ${selectedSession.amount.toLocaleString()} ({selectedSession.paymentMethod.toUpperCase()})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDispatchModalOpen(false)}
                className="p-2 rounded-xl bg-zinc-800 text-zinc-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmDispatch} className="p-6 space-y-4 overflow-y-auto">
              {/* Preset 1-Click Fill button if available */}
              {presets && (
                <div className="p-3 bg-zinc-950 rounded-xl border border-white/5 flex items-center justify-between">
                  <span className="text-[10px] font-bold text-zinc-400 uppercase">
                    Have saved presets for {selectedSession.paymentMethod}?
                  </span>
                  <button
                    type="button"
                    onClick={() => applyPresetsForMethod(selectedSession.paymentMethod, presets)}
                    className="px-3 py-1.5 bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 text-blue-400 font-black text-[9px] uppercase tracking-wider rounded-lg transition-all"
                  >
                    1-Click Fill from Presets
                  </button>
                </div>
              )}

              {/* Dynamic Inputs depending on payment method */}
              {(method === "cashapp" || method === "zelle" || method === "paypal" || method === "venmo" || method === "crypto" || method === "onramp" || method === "card") && (
                <div className="space-y-1">
                  <label className="text-[9px] font-black uppercase text-zinc-400 block">
                    {method === "cashapp" && "Official Cashtag * (e.g. $YourCashtag)"}
                    {method === "zelle" && "Zelle Recipient Email or Phone Number *"}
                    {method === "paypal" && "PayPal Recipient Email or PayPal.me Handle *"}
                    {method === "venmo" && "Venmo Handle * (e.g. @YourHandle)"}
                    {method === "crypto" && "USDC / Crypto Deposit Address (or BTCPay Link) *"}
                    {method === "onramp" && "Card / Apple Pay Checkout URL (MoonPay / Ramp) *"}
                    {method === "card" && "Credit / Debit Card Checkout Link or Instructions *"}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={
                      method === "cashapp" ? "$MickoTag" :
                      method === "zelle" ? "pay@example.com / (555) 000-0000" :
                      method === "paypal" ? "paypal@domain.com" :
                      method === "venmo" ? "@Username" :
                      method === "onramp" ? "https://buy.moonpay.com/?..." :
                      method === "card" ? "https://checkout.domain.com/... or Invoice Portal ID" : "0x... / bc1..."
                    }
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    className="w-full bg-zinc-950 border border-white/10 rounded-xl px-3 py-2.5 text-xs font-mono font-bold text-emerald-400 focus:outline-none focus:border-blue-500"
                  />
                </div>
              )}

              {/* Recipient Full Name */}
              <div className="space-y-1">
                <label className="text-[9px] font-black uppercase text-zinc-400 block">
                  Recipient / Beneficiary Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Matthew Golom / Account Holder Name"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  className="w-full bg-zinc-950 border border-white/10 rounded-xl px-3 py-2 text-xs font-semibold text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              {/* Bank Details (if method is bank or wire) */}
              {(method === "bank" || bankName || accountNumber) && (
                <div className="space-y-3 p-3 bg-zinc-950 rounded-xl border border-white/5">
                  <span className="text-[9px] font-black uppercase text-blue-400 block">Bank Wire / ACH Specifications</span>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label className="text-[8px] font-bold uppercase text-zinc-500">Bank Name</label>
                      <input
                        type="text"
                        placeholder="e.g. BMO Bank / Chase"
                        value={bankName}
                        onChange={(e) => setBankName(e.target.value)}
                        className="w-full bg-zinc-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[8px] font-bold uppercase text-zinc-500">Account Name</label>
                      <input
                        type="text"
                        placeholder="e.g. Matthew Golom"
                        value={accountName}
                        onChange={(e) => setAccountName(e.target.value)}
                        className="w-full bg-zinc-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[8px] font-bold uppercase text-zinc-500">Account Number</label>
                      <input
                        type="text"
                        placeholder="e.g. 4859176529"
                        value={accountNumber}
                        onChange={(e) => setAccountNumber(e.target.value)}
                        className="w-full bg-zinc-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs font-mono text-emerald-400"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[8px] font-bold uppercase text-zinc-500">Routing Number</label>
                      <input
                        type="text"
                        placeholder="e.g. 021000021"
                        value={routingNumber}
                        onChange={(e) => setRoutingNumber(e.target.value)}
                        className="w-full bg-zinc-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs font-mono text-blue-400"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Mode / Type e.g. Friends & Family */}
              {method === "paypal" && (
                <div className="space-y-1">
                  <label className="text-[9px] font-black uppercase text-zinc-400 block">
                    PayPal Transfer Mode
                  </label>
                  <input
                    type="text"
                    value={mode}
                    onChange={(e) => setMode(e.target.value)}
                    placeholder="FRIENDS AND FAMILY"
                    className="w-full bg-zinc-950 border border-white/10 rounded-xl px-3 py-2 text-xs font-bold text-amber-400"
                  />
                </div>
              )}

              {/* Custom Operator Instructions */}
              <div className="space-y-1">
                <label className="text-[9px] font-black uppercase text-zinc-400 block">
                  Special Instructions for Customer
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Please put Order Ref # in memo. Do not write tickets or NFL in payment note."
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  className="w-full bg-zinc-950 border border-white/10 rounded-xl p-3 text-xs font-medium text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              {/* Submit & Dispatch Button */}
              <div className="pt-3 border-t border-white/5 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setDispatchModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-zinc-800 text-zinc-400 text-xs font-bold uppercase"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={isDispatching}
                  className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-black text-xs uppercase tracking-wider flex items-center gap-2 transition-all cursor-pointer shadow-lg shadow-blue-600/30"
                >
                  {isDispatching ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Dispatching...
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      Dispatch to Customer Screen
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SAVED PRESETS CONFIGURATION MODAL */}
      {presetsModalOpen && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="bg-zinc-900 border border-white/10 rounded-3xl w-full max-w-xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
            <div className="p-5 border-b border-white/5 flex items-center justify-between bg-zinc-950">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-zinc-800 text-white flex items-center justify-center">
                  <Settings className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black uppercase text-white tracking-wide">
                    Configure Control Room Presets
                  </h3>
                  <p className="text-[10px] text-zinc-400">
                    Save your standard payment accounts for rapid 1-click dispatch to customers.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPresetsModalOpen(false)}
                className="p-2 rounded-xl bg-zinc-800 text-zinc-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSavePresets} className="p-6 space-y-4 overflow-y-auto text-xs">
              {/* Cash App Preset */}
              <div className="p-3 bg-zinc-950 rounded-xl border border-white/5 space-y-2">
                <span className="text-[10px] font-black uppercase text-emerald-400 block">Cash App Preset</span>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="Cashtag (e.g. $YourTag)"
                    value={presetForm.cashappTag || ""}
                    onChange={(e) => setPresetForm({ ...presetForm, cashappTag: e.target.value })}
                    className="bg-zinc-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-white"
                  />
                  <input
                    type="text"
                    placeholder="Display Name"
                    value={presetForm.cashappName || ""}
                    onChange={(e) => setPresetForm({ ...presetForm, cashappName: e.target.value })}
                    className="bg-zinc-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-white"
                  />
                </div>
              </div>

              {/* Zelle Preset */}
              <div className="p-3 bg-zinc-950 rounded-xl border border-white/5 space-y-2">
                <span className="text-[10px] font-black uppercase text-purple-400 block">Zelle Preset</span>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="Zelle Email or Phone"
                    value={presetForm.zelleEmail || ""}
                    onChange={(e) => setPresetForm({ ...presetForm, zelleEmail: e.target.value })}
                    className="bg-zinc-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-white"
                  />
                  <input
                    type="text"
                    placeholder="Recipient Name"
                    value={presetForm.zelleName || ""}
                    onChange={(e) => setPresetForm({ ...presetForm, zelleName: e.target.value })}
                    className="bg-zinc-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-white"
                  />
                </div>
              </div>


              {/* PayPal Preset */}
              <div className="p-3 bg-zinc-950 rounded-xl border border-white/5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-black uppercase text-sky-400">PayPal Preset</span>
                  <span className="text-[9px] font-mono text-sky-300">PayPal.me enables 1-tap $ amount</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    placeholder="PayPal Email"
                    value={presetForm.paypalEmail || ""}
                    onChange={(e) => setPresetForm({ ...presetForm, paypalEmail: e.target.value })}
                    className="bg-zinc-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-white"
                  />
                  <input
                    type="text"
                    placeholder="PayPal.me Handle (optional)"
                    value={presetForm.paypalMeHandle || ""}
                    onChange={(e) => setPresetForm({ ...presetForm, paypalMeHandle: e.target.value })}
                    className="bg-zinc-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-white"
                  />
                  <input
                    type="text"
                    placeholder="Recipient Name"
                    value={presetForm.paypalName || ""}
                    onChange={(e) => setPresetForm({ ...presetForm, paypalName: e.target.value })}
                    className="bg-zinc-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-white"
                  />
                </div>
              </div>

              {/* Venmo Preset */}
              <div className="p-3 bg-zinc-950 rounded-xl border border-white/5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-black uppercase text-cyan-400">Venmo Preset</span>
                  <span className="text-[9px] font-mono text-cyan-300">1-Tap prefilled app button</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="Venmo @handle"
                    value={presetForm.venmoHandle || ""}
                    onChange={(e) => setPresetForm({ ...presetForm, venmoHandle: e.target.value })}
                    className="bg-zinc-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-white"
                  />
                  <input
                    type="text"
                    placeholder="Venmo Recipient Name"
                    value={presetForm.venmoName || ""}
                    onChange={(e) => setPresetForm({ ...presetForm, venmoName: e.target.value })}
                    className="bg-zinc-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-white"
                  />
                </div>
              </div>

              {/* Method 1: Automated Crypto / USDC + BTCPay */}
              <div className="p-3 bg-zinc-950 rounded-xl border border-amber-500/20 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-black uppercase text-amber-400">Method 1: USDC / Crypto + BTCPay (Zero-KYC · QR Enabled)</span>
                  <span className="text-[9px] font-mono text-emerald-400">Shows QR + 5% Off</span>
                </div>
                <div className="space-y-1.5">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                    <input
                      type="text"
                      placeholder="USDC Wallet Address (Recommended)"
                      value={presetForm.usdcAddress || ""}
                      onChange={(e) => setPresetForm({ ...presetForm, usdcAddress: e.target.value })}
                      className="sm:col-span-2 bg-zinc-900 border border-emerald-500/30 rounded-lg px-2.5 py-1.5 text-white font-mono text-[10px]"
                    />
                    <input
                      type="text"
                      placeholder="Network (Base / Solana)"
                      value={presetForm.usdcNetwork || ""}
                      onChange={(e) => setPresetForm({ ...presetForm, usdcNetwork: e.target.value })}
                      className="bg-zinc-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-white font-mono text-[10px]"
                    />
                  </div>
                  <input
                    type="text"
                    placeholder="Bitcoin (BTC) Address"
                    value={presetForm.btcAddress || ""}
                    onChange={(e) => setPresetForm({ ...presetForm, btcAddress: e.target.value })}
                    className="w-full bg-zinc-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-white font-mono text-[10px]"
                  />
                  <input
                    type="text"
                    placeholder="USDT Address (TRC-20 or ERC-20)"
                    value={presetForm.usdtAddress || ""}
                    onChange={(e) => setPresetForm({ ...presetForm, usdtAddress: e.target.value })}
                    className="w-full bg-zinc-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-white font-mono text-[10px]"
                  />
                  <input
                    type="text"
                    placeholder="Ethereum (ETH) Address"
                    value={presetForm.ethAddress || ""}
                    onChange={(e) => setPresetForm({ ...presetForm, ethAddress: e.target.value })}
                    className="w-full bg-zinc-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-white font-mono text-[10px]"
                  />
                  <input
                    type="url"
                    placeholder="Optional BTCPay Server Store / POS Link (https://...)"
                    value={presetForm.btcpayUrl || ""}
                    onChange={(e) => setPresetForm({ ...presetForm, btcpayUrl: e.target.value })}
                    className="w-full bg-zinc-900 border border-sky-500/25 rounded-lg px-2.5 py-1.5 text-white font-mono text-[10px]"
                  />
                </div>
              </div>

              {/* Disguised Vulta Card Checkout Link */}
              <div className="p-3 bg-zinc-950 rounded-xl border border-sky-500/25 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-black uppercase text-sky-400">Primary Card Payment Link (Optional · Currently Paused)</span>
                    <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-[9px] font-black uppercase text-amber-300">
                      Payments Paused
                    </span>
                  </div>
                  <label className="flex items-center gap-1.5 text-[10px] font-bold text-emerald-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={presetForm.cardOnrampEnabled === true}
                      onChange={(e) => setPresetForm({ ...presetForm, cardOnrampEnabled: e.target.checked })}
                      className="w-3.5 h-3.5 accent-sky-400"
                    />
                    <span>Card Checkout Active</span>
                  </label>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                  <select
                    value={presetForm.onrampProvider || "custom"}
                    onChange={(e) => setPresetForm({ ...presetForm, onrampProvider: e.target.value as "moonpay" | "ramp" | "transak" | "custom" })}
                    className="bg-zinc-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-white text-[11px] font-bold"
                  >
                    <option value="custom">Primary Card Link (White-Labeled)</option>
                    <option value="moonpay">MoonPay (Auto Wallet)</option>
                    <option value="ramp">Ramp Network (Auto Wallet)</option>
                    <option value="transak">Transak (Auto Wallet)</option>
                  </select>
                  <input
                    type="url"
                    placeholder={DEFAULT_VULTA_CARD_URL}
                    value={presetForm.onrampCustomUrl || ""}
                    onChange={(e) => setPresetForm({ ...presetForm, onrampCustomUrl: e.target.value })}
                    className="sm:col-span-2 bg-zinc-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-white font-mono text-[10px]"
                  />
                </div>
                <p className="text-[10px] text-zinc-400 leading-snug">
                  {CASHAPP_HIGH_DEMAND_NOTICE}
                </p>
              </div>

              {/* Optional External Card Link */}
              <div className="p-3 bg-zinc-950 rounded-xl border border-white/5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-black uppercase text-zinc-300">Optional External Card Checkout Link</span>
                  <span className="text-[9px] font-mono text-zinc-400">Zero-KYC Safe</span>
                </div>
                <input
                  type="url"
                  placeholder="https://... (Leave blank in Zero-KYC Mode to keep Card hidden)"
                  value={presetForm.cardPaymentLink || ""}
                  onChange={(e) => setPresetForm({ ...presetForm, cardPaymentLink: e.target.value })}
                  className="w-full bg-zinc-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-white font-mono text-[10px]"
                />
                <p className="text-[10px] text-zinc-500">
                  Leave empty unless you want a hosted external Card checkout button visible to fans.
                </p>
              </div>


              {/* CeeDee Lamb Public Meet & Greet Slot Capacity */}
              <div className="p-3 bg-zinc-950 rounded-xl border border-blue-500/20 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-black uppercase text-blue-400">
                    CeeDee Lamb Public Meet &amp; Greet Slots
                  </span>
                  <span className="text-[10px] font-mono text-zinc-400">
                    Synced across site
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[9px] font-bold uppercase text-zinc-400 block mb-1">
                      Total Event Slots
                    </label>
                    <input
                      type="number"
                      min={10}
                      max={5000}
                      placeholder="75"
                      value={presetForm.ceedeeTotalSlots === 100 ? 75 : (presetForm.ceedeeTotalSlots ?? 75)}
                      onChange={(e) =>
                        setPresetForm({
                          ...presetForm,
                          ceedeeTotalSlots: Math.max(10, parseInt(e.target.value || "75", 10) || 75),
                        })
                      }
                      className="w-full bg-zinc-900 border border-white/10 rounded-lg px-3 py-1.5 text-white font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[9px] font-bold uppercase text-zinc-400 block mb-1">
                      Prior / Box-Office Claimed
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={5000}
                      placeholder="35"
                      value={presetForm.ceedeePriorClaimedSlots ?? 35}
                      onChange={(e) =>
                        setPresetForm({
                          ...presetForm,
                          ceedeePriorClaimedSlots: Math.max(0, parseInt(e.target.value || "0", 10) || 0),
                        })
                      }
                      className="w-full bg-zinc-900 border border-white/10 rounded-lg px-3 py-1.5 text-white font-mono text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Default Special Instructions */}
              <div className="space-y-1">
                <label className="text-[9px] font-black uppercase text-zinc-400 block">
                  Default Special Instructions Template
                </label>
                <textarea
                  rows={2}
                  placeholder="Standard instructions sent to customers..."
                  value={presetForm.defaultInstructions || ""}
                  onChange={(e) => setPresetForm({ ...presetForm, defaultInstructions: e.target.value })}
                  className="w-full bg-zinc-950 border border-white/10 rounded-xl p-3 text-white focus:outline-none"
                />
              </div>

              {/* Auto-Dispatch Toggle */}
              <label className="flex items-start gap-3 p-3.5 bg-emerald-500/10 border border-emerald-500/25 rounded-xl cursor-pointer">
                <input
                  type="checkbox"
                  checked={presetForm.autoDispatchEnabled !== false}
                  onChange={(e) => setPresetForm({ ...presetForm, autoDispatchEnabled: e.target.checked })}
                  className="mt-0.5 w-4 h-4 accent-emerald-500 rounded cursor-pointer"
                />
                <div className="space-y-0.5">
                  <span className="text-[11px] font-black uppercase text-emerald-400 block">
                    Auto-Dispatch Saved Payment Details Immediately
                  </span>
                  <span className="text-[10px] text-zinc-300 block leading-relaxed">
                    When enabled, any payment channel with saved preset details (including Bitcoin) is dispatched automatically to customers on checkout without waiting for manual action.
                  </span>
                </div>
              </label>

              <div className="pt-3 border-t border-white/5 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setPresetsModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-zinc-800 text-zinc-400 text-xs font-bold uppercase"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingPresets}
                  className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-black text-xs uppercase tracking-wider flex items-center gap-2"
                >
                  {isSavingPresets ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  Save Presets to Control Room
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DIRECT IN-WEBSITE GUEST MESSAGE MODAL */}
      {messageModalSession && (() => {
        const liveSession = sessions.find((x) => x.id === messageModalSession.id) || messageModalSession;
        const thread = Array.isArray(liveSession.messages) ? liveSession.messages : [];
        const guestName = liveSession.customerName || "there";
        const methodUpper = (liveSession.paymentMethod || "selected").toUpperCase();

        const quickTemplates = [
          {
            label: "Vendor Delay (15–30m)",
            subject: "Brief Delay Finalizing Vendor Details",
            body: `Hi ${guestName}, we are currently finalizing a fresh verified ${methodUpper} vendor account for your order so your transfer stays 100% protected. This is taking slightly longer than usual (approx. 15–30 minutes). Your spot is locked and $0 has been charged—keep this tab open or check back anytime via Check Pass!`
          },
          {
            label: "Priority Queue (Almost Ready)",
            subject: "Your Request Is Next in Queue",
            body: `Hi ${guestName}, quick update from our billing desk: your ${methodUpper} vendor credentials are actively being confirmed right now and will appear directly on your screen shortly.`
          },
          {
            label: "Card Checkout Ready",
            subject: `Complete your ${liveSession.itemTitle || "NFL experience booking"} by Card`,
            body: `Hi ${guestName},\n\nYour reservation is ready for instant Debit or Credit Card checkout. Simply open your session screen on our website, click the Debit / Credit Card payment button, enter your card details securely, and upload 1 screenshot of your confirmation receipt.`
          },
          {
            label: "Receipt Reminder",
            subject: "Upload Card Confirmation Receipt",
            body: `Hi ${guestName}, once you finish completing your Debit or Credit Card payment, please upload 1 screenshot of your confirmation receipt on your order screen so our verification desk can approve your pass immediately.`
          }
        ];

        return (
          <div className="fixed inset-0 z-[1050] flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
            <div className="bg-zinc-900 border border-sky-500/30 rounded-3xl w-full max-w-xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
              <div className="p-5 border-b border-white/10 flex items-center justify-between bg-zinc-950">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-400 flex items-center justify-center shrink-0">
                    <Mail className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-black uppercase text-white tracking-wide truncate">
                      Direct Website Message · {liveSession.customerName || "Guest"}
                    </h3>
                    <p className="text-[10px] text-zinc-400 font-bold truncate">
                      Delivered directly inside their Awaiting Details &amp; Site Inbox · {liveSession.id}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMessageModalSession(null)}
                  className="p-2 rounded-xl bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4 overflow-y-auto flex-1">
                {/* 1-Click Vendor Delay Templates */}
                <div className="space-y-1.5">
                  <span className="text-[9px] font-black uppercase tracking-widest text-zinc-400 block">
                    1-Click Quick Delay &amp; Status Updates
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {quickTemplates.map((tpl) => (
                      <button
                        key={tpl.label}
                        type="button"
                        onClick={() => {
                          setMsgSubject(tpl.subject);
                          setMsgBody(tpl.body);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/30 text-[10px] font-black uppercase tracking-wider text-sky-300 transition-all cursor-pointer"
                      >
                        {tpl.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Live Conversation Thread */}
                <div className="bg-zinc-950 border border-white/10 rounded-2xl p-3.5 space-y-2.5 max-h-56 overflow-y-auto">
                  <div className="flex items-center justify-between text-[9px] font-black uppercase tracking-widest text-zinc-500 border-b border-white/5 pb-2">
                    <span className="flex items-center gap-1.5">
                      <MessageSquare className="w-3 h-3 text-sky-400" />
                      Live Session Thread ({thread.length})
                    </span>
                    <span className="font-mono text-zinc-400">No login required for guest</span>
                  </div>
                  {thread.length === 0 ? (
                    <p className="text-[11px] text-zinc-500 py-3 text-center">
                      No messages sent yet. Use a template above or type a message below to alert this guest instantly on the website.
                    </p>
                  ) : (
                    thread.map((m) => (
                      <div
                        key={m.id}
                        className={`p-3 rounded-xl border text-xs space-y-1 ${
                          m.sender === "admin"
                            ? "bg-sky-500/10 border-sky-500/25 text-zinc-100"
                            : "bg-indigo-500/15 border-indigo-400/30 text-white"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[9px] font-black uppercase tracking-wider">
                          <span className={m.sender === "admin" ? "text-sky-300" : "text-indigo-300"}>
                            {m.sender === "admin" ? "Billing Concierge Desk" : `${liveSession.customerName || "Guest"} Reply`}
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
                    ))
                  )}
                </div>

                {/* Compose Form */}
                <form onSubmit={handleSendDirectMessage} className="space-y-3">
                  <div className="space-y-1">
                    <label className="text-[9px] font-black uppercase text-zinc-400 block">
                      Subject / Headline
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Brief Vendor Verification Update"
                      value={msgSubject}
                      onChange={(e) => setMsgSubject(e.target.value)}
                      className="w-full bg-zinc-950 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[9px] font-black uppercase text-zinc-400 block">
                      Message to Guest * (Appears live on Awaiting Details &amp; Site Notification Toast)
                    </label>
                    <textarea
                      rows={4}
                      required
                      placeholder="Write your update so the guest sees it immediately without checking external email..."
                      value={msgBody}
                      onChange={(e) => setMsgBody(e.target.value)}
                      className="w-full bg-zinc-950 border border-white/10 rounded-xl p-3.5 text-xs text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => setMessageModalSession(null)}
                      className="px-4 py-2.5 rounded-xl bg-zinc-800 text-zinc-300 hover:text-white text-xs font-bold uppercase cursor-pointer"
                    >
                      Close
                    </button>
                    <button
                      type="submit"
                      disabled={isSendingMsg || !msgBody.trim()}
                      className="px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-black font-black text-xs uppercase tracking-wider flex items-center gap-2 cursor-pointer shadow-lg shadow-sky-500/20"
                    >
                      {isSendingMsg ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                      Send to Customer Screen
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        );
      })()}
      {/* CeeDee Lamb VIP Ticket Creator & Issue Modal */}
      <CeeDeeTicketCreatorModal
        isOpen={ticketCreatorOpen}
        onClose={() => setTicketCreatorOpen(false)}
        prefill={ticketCreatorPrefill}
        reviewedBy="Control Room Admin"
        onIssued={(res) => {
          showNotification(
            `VIP Ticket ${res.ticketCode} issued for ${res.buyerName}! Buyer can now click Download Pass.`
          );
        }}
      />
    </div>
  );
};
