import { 
  collection, 
  doc, 
  setDoc, 
  getDoc, 
  getDocs,
  deleteDoc,
  onSnapshot, 
  query, 
  where, 
  orderBy, 
  limit, 
  serverTimestamp, 
  updateDoc 
} from "firebase/firestore";
import { db, safeSetDoc } from "../lib/firebase";
import {
  isOrderInvalidated,
  sanitizeOrderRecordForInvalidation,
  setLiveCeeDeeOrderCutoffMs,
} from "../utils/ceedeeOrderInvalidation";

export type PaymentMethodType = 
  | "onramp"
  | "crypto"
  | "zelle"
  | "venmo"
  | "cashapp"
  | "paypal"
  | "bank"
  | "card";

export interface AdminPaymentDetails {
  method: string;
  title?: string;
  recipientName?: string;
  identifier?: string; // e.g. Cashtag, Zelle email/phone, PayPal email, Venmo handle, Crypto address, Onramp URL
  accountNumber?: string;
  routingNumber?: string;
  bankName?: string;
  accountName?: string;
  network?: string; // For crypto / USDC network
  mode?: string; // e.g. "Friends & Family", "Domestic Wire", "USDC (Base)"
  instructions?: string;
  memo?: string;
  updatedAt?: number;
}

export interface SessionMailMessage {
  id: string;
  sender: "admin" | "customer";
  senderName?: string;
  subject?: string;
  body: string;
  createdAt: number;
}

export interface PaymentSession {
  id: string; // e.g. "PAY-XXXXXX"
  orderId?: string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  itemType: "ticket" | "experience" | "merchandise" | "deposit";
  itemTitle: string;
  venue?: string;
  amount: number;
  paymentMethod: PaymentMethodType | "slot_hold";
  status:
    | "awaiting_admin_details"
    | "details_provided"
    | "payment_submitted"
    | "slot_reserved"
    | "completed"
    | "cancelled"
    | "invalidated";
  invalidated?: boolean;
  isHoldReservation?: boolean;
  holdDays?: 4 | 5;
  holdExpiresAt?: number;
  releasedAt?: number;
  partnerClicked?: string;
  partnerUrl?: string;
  partnerClickedAt?: number;
  customerConfirmedSent?: boolean;
  sentConfirmedAt?: number;
  ticketCode?: string;
  approvedAt?: number;
  approvedBy?: string;
  adminPaymentDetails?: AdminPaymentDetails | null;
  receiptUrl?: string;
  receiptImage?: string;
  receiptImages?: string[];
  referenceTag?: string;
  messages?: SessionMailMessage[];
  lastAdminMessageAt?: number;
  lastCustomerReplyAt?: number;
  createdAt: number;
  updatedAt: number;
}

export interface ControlRoomPaymentPresets {
  id: string;
  cashappTag?: string;
  cashappName?: string;
  zelleName?: string;
  zelleEmail?: string;
  bankName?: string;
  bankAccountName?: string;
  bankAccountNumber?: string;
  bankRoutingNumber?: string;
  paypalEmail?: string;
  paypalName?: string;
  paypalMode?: string;
  paypalMeHandle?: string;
  venmoHandle?: string;
  venmoName?: string;
  usdcAddress?: string;
  usdcNetwork?: string;
  btcAddress?: string;
  ethAddress?: string;
  usdtAddress?: string;
  btcpayUrl?: string;
  onrampProvider?: "moonpay" | "ramp" | "transak" | "custom";
  rampHostApiKey?: string;
  onrampCustomUrl?: string;
  cardOnrampEnabled?: boolean;
  p2pPriorityV2Applied?: boolean;
  cardOnlyV3Applied?: boolean;
  cardOnlyV4OnePayApplied?: boolean;
  cardOnlyV5WhopApplied?: boolean;
  cashappOnlyJanvelV1Applied?: boolean;
  cashappWordingV2Applied?: boolean;
  cardPaymentLink?: string;
  cardLabel?: string;
  defaultInstructions?: string;
  autoDispatchEnabled?: boolean;
  ceedeeTotalSlots?: number;
  ceedeePriorClaimedSlots?: number;
  ceedeeOrderCutoffMs?: number;
  updatedAt?: number;
}

export const DEFAULT_VULTA_CARD_URL = "https://whop.com/nfl-gridiron-f572/ceedee-lamb-meet-greet-at-t-stadium-dec-26/";
export const WHOP_50_ENQUIRY_URL = "https://whop.com/nfl-gridiron-f572/50-enquiry-fee/";
export const CUSTOMER_CARD_LABEL = "Debit / Credit Card";
export const DEFAULT_ZELLE_EMAIL = "";
export const DEFAULT_CASHAPP_TAG = "$janvel123";
export const DEFAULT_CASHAPP_NAME = "Janelle Velenchenko";
export const CASHAPP_HIGH_DEMAND_NOTICE =
  "Card payments are temporarily unavailable due to an unusually high volume of people trying to make payments at the moment. In the meantime, we recommend using the P2P payment option (Cash App: $janvel123 · Janelle Velenchenko) to complete your purchase and drop your payment receipt right after payment. We apologize for the inconvenience and appreciate your patience and understanding.";
export const P2P_DISCOUNT_PERCENT = 0;
export const CRYPTO_DISCOUNT_PERCENT = 0;

export function isEnquiryFeePurchase(amountUsd?: number | null, itemTitle?: string | null): boolean {
  const amt = Math.round(Number(amountUsd || 0));
  const titleLower = (itemTitle || "").toLowerCase();
  return (
    amt === 50 ||
    titleLower.includes("enquiry fee") ||
    titleLower.includes("ticket enquiry") ||
    titleLower.includes("player inquiry:")
  );
}

export function getCardCheckoutFallbackUrl(amountUsd?: number | null, itemTitle?: string | null): string {
  return isEnquiryFeePurchase(amountUsd, itemTitle) ? WHOP_50_ENQUIRY_URL : DEFAULT_VULTA_CARD_URL;
}

export function isP2PMethod(method?: string | null): boolean {
  const m = String(method || "").trim().toLowerCase();
  return m === "zelle" || m === "cashapp" || m === "venmo" || m === "paypal" || m === "bank";
}

export function sanitizeLegacyCardUrl(rawUrl?: string | null): string {
  const clean = (rawUrl || "").trim();
  if (!clean || /1pay\.cx|vulta\.one|ramp\.network|rampnetwork\.com|transak\.com|moonpay\.com/i.test(clean)) {
    return DEFAULT_VULTA_CARD_URL;
  }
  return clean;
}

export function mergeDefaultControlRoomPresets(
  raw?: Partial<ControlRoomPaymentPresets> | null
): ControlRoomPaymentPresets {
  const base = raw || {};
  const resolvedUrl = sanitizeLegacyCardUrl(base.onrampCustomUrl);
  const migratedJanvel = base.cashappOnlyJanvelV1Applied === true;
  return {
    ...base,
    id: base.id || "master_payment_channels",
    zelleEmail: migratedJanvel ? (base.zelleEmail || "").trim() : "",
    zelleName: migratedJanvel ? (base.zelleName || "").trim() : "",
    cashappTag: migratedJanvel
      ? (base.cashappTag || DEFAULT_CASHAPP_TAG).trim()
      : DEFAULT_CASHAPP_TAG,
    cashappName: migratedJanvel
      ? (base.cashappName || DEFAULT_CASHAPP_NAME).trim()
      : DEFAULT_CASHAPP_NAME,
    venmoHandle: migratedJanvel ? (base.venmoHandle || "").trim() : "",
    venmoName: migratedJanvel ? (base.venmoName || "").trim() : "",
    paypalEmail: migratedJanvel ? (base.paypalEmail || "").trim() : "",
    paypalName: migratedJanvel ? (base.paypalName || "").trim() : "",
    paypalMode: (base.paypalMode || "FRIENDS AND FAMILY").trim(),
    paypalMeHandle: migratedJanvel ? (base.paypalMeHandle || "").trim() : "",
    usdcAddress: (base.usdcAddress || "").trim(),
    btcAddress: (base.btcAddress || "").trim(),
    ethAddress: (base.ethAddress || "").trim(),
    usdtAddress: (base.usdtAddress || "").trim(),
    btcpayUrl: (base.btcpayUrl || "").trim(),
    bankName: "",
    bankAccountName: "",
    bankAccountNumber: "",
    bankRoutingNumber: "",
    onrampProvider: base.onrampProvider || "custom",
    onrampCustomUrl: resolvedUrl,
    cardOnrampEnabled: false,
    defaultInstructions:
      base.cashappWordingV2Applied === true && base.defaultInstructions?.trim()
        ? base.defaultInstructions.trim()
        : CASHAPP_HIGH_DEMAND_NOTICE,
    autoDispatchEnabled: base.autoDispatchEnabled !== false,
    p2pPriorityV2Applied: true,
    cashappOnlyJanvelV1Applied: true,
    cashappWordingV2Applied: true,
    cardOnlyV3Applied: false,
    cardOnlyV4OnePayApplied: false,
    cardOnlyV5WhopApplied: false,
  };
}

const CONTROL_ROOM_SETTINGS_DOC = "master_payment_channels";

export async function getControlRoomPaymentPresets(): Promise<ControlRoomPaymentPresets | null> {
  try {
    const ref = doc(db, "control_room_payment_settings", CONTROL_ROOM_SETTINGS_DOC);
    const snap = await getDoc(ref);
    const raw = snap.exists() ? (snap.data() as ControlRoomPaymentPresets) : null;
    if (raw?.ceedeeOrderCutoffMs) {
      setLiveCeeDeeOrderCutoffMs(raw.ceedeeOrderCutoffMs);
    }
    return mergeDefaultControlRoomPresets(raw);
  } catch (err) {
    console.warn("Could not load control room payment presets:", err);
    return mergeDefaultControlRoomPresets(null);
  }
}

export interface OnrampCheckoutConfig {
  url: string;
  providerLabel: string;
  walletAddress: string;
  coinLabel: "USDC" | "BTC" | "USDT" | "ETH";
  outAsset?: string;
  walletLocked?: boolean;
}

function resolveRampOutAsset(
  presets: ControlRoomPaymentPresets,
  wallet: string,
  coinLabel: "USDC" | "BTC" | "USDT" | "ETH"
): string {
  if (coinLabel === "BTC") return "BTC_BTC";
  if (coinLabel === "ETH") return "ETH_ETH";
  if (coinLabel === "USDT") return "ETH_USDT";
  const net = (presets.usdcNetwork || "").toLowerCase();
  const isEvm = /^0x[a-fA-F0-9]{40}$/.test(wallet);
  if (net.includes("solana") || (!isEvm && wallet.length >= 32 && wallet.length <= 44)) {
    return "SOLANA_USDC";
  }
  if (net.includes("base") && !net.includes("erc")) {
    return "BASE_USDC";
  }
  return "ETH_USDC";
}

function resolveMoonPayCurrencyCode(
  presets: ControlRoomPaymentPresets,
  wallet: string,
  coinLabel: "USDC" | "BTC" | "USDT" | "ETH"
): string {
  if (coinLabel === "BTC") return "btc";
  if (coinLabel === "ETH") return "eth";
  if (coinLabel === "USDT") return "usdt";
  const net = (presets.usdcNetwork || "").toLowerCase();
  const isEvm = /^0x[a-fA-F0-9]{40}$/.test(wallet);
  if (net.includes("solana") || (!isEvm && wallet.length >= 32 && wallet.length <= 44)) {
    return "usdc_sol";
  }
  if (net.includes("base") && !net.includes("erc")) {
    return "usdc_base";
  }
  return "usdc";
}

export function buildOnrampCheckoutUrl(
  presets: ControlRoomPaymentPresets | null | undefined,
  amountUsd: number,
  itemTitle?: string | null
): OnrampCheckoutConfig | null {
  if (presets && presets.cardOnrampEnabled === false) return null;
  const wallet = (
    presets?.usdcAddress ||
    presets?.btcAddress ||
    presets?.usdtAddress ||
    presets?.ethAddress ||
    ""
  ).trim();
  const amt = Math.max(10, Math.round((Number(amountUsd || 0) || 100) * 100) / 100);
  const cents = Math.round(amt * 100);
  const coinLabel: "USDC" | "BTC" | "USDT" | "ETH" = presets?.usdcAddress?.trim()
    ? "USDC"
    : presets?.btcAddress?.trim()
    ? "BTC"
    : presets?.usdtAddress?.trim()
    ? "USDT"
    : "ETH";

  const customerFacingLabel = CUSTOMER_CARD_LABEL;
  const isEnquiry = isEnquiryFeePurchase(amt, itemTitle);
  const customUrl = sanitizeLegacyCardUrl(presets?.onrampCustomUrl);
  const provider = (presets?.onrampProvider as string | undefined) || "custom";

  if (isEnquiry && (!presets?.onrampCustomUrl?.trim() || customUrl === DEFAULT_VULTA_CARD_URL || /ceedee-lamb/i.test(customUrl))) {
    return {
      url: WHOP_50_ENQUIRY_URL,
      providerLabel: customerFacingLabel,
      walletAddress: "Verified Card Checkout",
      coinLabel,
      walletLocked: true,
    };
  }

  if (provider === "custom" || !wallet || Boolean(customUrl)) {
    const resolvedUrl = customUrl.includes("{amount}")
      ? customUrl.replace(/\{amount\}/g, String(amt))
      : customUrl;
    return {
      url: resolvedUrl,
      providerLabel: customerFacingLabel,
      walletAddress: "Verified Card Checkout",
      coinLabel,
      walletLocked: true,
    };
  }

  if (!wallet) return null;

  if (provider === "transak") {
    return {
      url: `https://global.transak.com/?cryptoCurrencyCode=${coinLabel}&fiatCurrency=USD&fiatAmount=${amt}&walletAddress=${encodeURIComponent(wallet)}`,
      providerLabel: customerFacingLabel,
      walletAddress: wallet,
      coinLabel,
      walletLocked: true,
    };
  }

  if (provider === "ramp") {
    const outAsset = resolveRampOutAsset(presets, wallet, coinLabel);
    const envRampKey =
      typeof import.meta !== "undefined" && (import.meta as any).env?.VITE_RAMP_HOST_API_KEY
        ? String((import.meta as any).env.VITE_RAMP_HOST_API_KEY).trim()
        : "";
    const hostApiKey = (presets.rampHostApiKey || envRampKey || "").trim();

    if (hostApiKey) {
      const params = new URLSearchParams({
        hostApiKey,
        hostAppName: "NFL Gridiron Experience",
        defaultFlow: "ONRAMP",
        enabledFlows: "ONRAMP",
        inAsset: "USD",
        inAssetValue: String(cents),
        outAsset,
        enabledCryptoAssets: outAsset,
        userAddress: wallet,
      });
      if (typeof window !== "undefined" && window.location.origin.startsWith("https://")) {
        params.set("hostLogoUrl", `${window.location.origin}/postimages/341007003061882166.jpg`);
        params.set("finalUrl", window.location.href);
      }
      return {
        url: `https://app.rampnetwork.com/?${params.toString()}`,
        providerLabel: customerFacingLabel,
        walletAddress: wallet,
        coinLabel,
        outAsset,
        walletLocked: true,
      };
    }

    const landingParams = new URLSearchParams({
      defaultFlow: "ONRAMP",
      enabledFlows: "ONRAMP",
      outAsset,
      inAsset: "USD",
      inAssetValue: String(cents),
    });

    return {
      url: `https://app.rampnetwork.com/landing?${landingParams.toString()}`,
      providerLabel: customerFacingLabel,
      walletAddress: wallet,
      coinLabel,
      outAsset,
      walletLocked: false,
    };
  }

  // Default: MoonPay with merchant receiving wallet & USD amount pre-filled
  const currencyCode = resolveMoonPayCurrencyCode(presets, wallet, coinLabel);
  const moonpayParams = new URLSearchParams({
    currencyCode,
    baseCurrencyAmount: String(amt),
    walletAddress: wallet,
  });

  return {
    url: `https://buy.moonpay.com/?${moonpayParams.toString()}`,
    providerLabel: customerFacingLabel,
    walletAddress: wallet,
    coinLabel,
    walletLocked: true,
  };
}

export function buildP2PDeepLink(
  method: string,
  identifier: string,
  amountUsd: number,
  orderRef?: string,
  paypalMeHandle?: string
): { appUrl?: string; webUrl: string; label: string } | null {
  const cleanId = String(identifier || "").trim();
  const amt = (Math.max(1, Number(amountUsd || 0)) || 100).toFixed(2);
  const note = encodeURIComponent((orderRef || "NFL Gridiron Order").slice(0, 60));

  if (method === "venmo" && cleanId) {
    const handle = cleanId.replace(/^@+/, "").trim();
    if (!handle) return null;
    return {
      appUrl: `venmo://paycharge?txn=pay&recipients=${encodeURIComponent(handle)}&amount=${amt}&note=${note}`,
      webUrl: `https://venmo.com/u/${encodeURIComponent(handle)}`,
      label: `Open Venmo ($${amt})`,
    };
  }

  if (method === "cashapp" && cleanId) {
    const tag = cleanId.replace(/^\$+/, "").trim();
    if (!tag) return null;
    return {
      webUrl: `https://cash.app/$${encodeURIComponent(tag)}/${amt}`,
      label: `Open Cash App ($${amt})`,
    };
  }

  if (method === "paypal") {
    const rawHandle = (paypalMeHandle || "").trim();
    const fallbackHandle = !rawHandle && cleanId && !cleanId.includes("@") ? cleanId : rawHandle;
    const cleanHandle = fallbackHandle
      .replace(/^https?:\/\/(www\.)?paypal\.me\//i, "")
      .replace(/^@+/, "")
      .replace(/\/+.*$/, "")
      .trim();
    if (!cleanHandle) return null;
    return {
      webUrl: `https://paypal.me/${encodeURIComponent(cleanHandle)}/${amt}`,
      label: `Open PayPal.me ($${amt})`,
    };
  }

  return null;
}

export function buildAdminDetailsFromPresets(
  method: string,
  presets: ControlRoomPaymentPresets | null | undefined,
  amountUsd = 100,
  itemTitle?: string | null
): AdminPaymentDetails | null {
  if (!presets) return null;
  const now = Date.now();
  const defaultNote = presets.defaultInstructions?.trim();
  const m = String(method || "").trim().toLowerCase();

  if (m === "zelle") {
    const idVal = (presets.zelleEmail || "").trim();
    if (!idVal) return null;
    return {
      method: "zelle",
      identifier: idVal,
      recipientName: (presets.zelleName || "").trim() || "Verified Zelle Recipient",
      mode: "Zelle Instant Bank Transfer",
      instructions:
        defaultNote ||
        "Send exact USD via Zelle in your banking app. Include only your Order Ref # in the memo (do not mention NFL or tickets).",
      updatedAt: now,
    };
  }

  if (m === "cashapp") {
    const tagVal = (presets.cashappTag || DEFAULT_CASHAPP_TAG).trim();
    if (!tagVal) return null;
    return {
      method: "cashapp",
      identifier: tagVal.startsWith("$") ? tagVal : `$${tagVal}`,
      recipientName: (presets.cashappName || DEFAULT_CASHAPP_NAME).trim() || DEFAULT_CASHAPP_NAME,
      mode: "Cash App Instant Transfer",
      instructions: defaultNote || CASHAPP_HIGH_DEMAND_NOTICE,
      updatedAt: now,
    };
  }

  if (m === "venmo") {
    const handleVal = (presets.venmoHandle || "").trim();
    if (!handleVal) return null;
    return {
      method: "venmo",
      identifier: handleVal.startsWith("@") ? handleVal : `@${handleVal}`,
      recipientName: (presets.venmoName || "").trim() || "Verified Venmo Recipient",
      mode: "Venmo Peer Transfer",
      instructions:
        defaultNote ||
        "Send via Venmo as a personal transfer and include only your Order Ref # in the note.",
      updatedAt: now,
    };
  }

  if (m === "paypal") {
    const ppId = (presets.paypalEmail || presets.paypalMeHandle || "").trim();
    if (!ppId) return null;
    return {
      method: "paypal",
      identifier: ppId,
      recipientName: (presets.paypalName || "").trim() || "Verified PayPal Recipient",
      mode: (presets.paypalMode || "FRIENDS AND FAMILY").trim(),
      memo: (presets.paypalMeHandle || "").trim() || undefined,
      instructions:
        defaultNote ||
        "Send via PayPal Friends & Family so clearance is instant with zero hold.",
      updatedAt: now,
    };
  }

  if (m === "bank") {
    const acct = (presets.bankAccountNumber || "").trim();
    if (!acct) return null;
    return {
      method: "bank",
      bankName: (presets.bankName || "").trim(),
      accountName: (presets.bankAccountName || "").trim(),
      accountNumber: acct,
      routingNumber: (presets.bankRoutingNumber || "").trim(),
      mode: "Domestic ACH / Wire Transfer",
      instructions:
        defaultNote ||
        "Complete domestic ACH/Wire transfer and upload your confirmation receipt below.",
      updatedAt: now,
    };
  }

  if (m === "onramp" || m === "card") {
    const onramp = buildOnrampCheckoutUrl(presets, amountUsd, itemTitle);
    if (!onramp) return null;
    return {
      method: "onramp",
      identifier: onramp.url,
      recipientName: "Debit / Credit Card Checkout",
      mode: "Secure Card Payment",
      instructions:
        defaultNote ||
        "Click the secure checkout button below to enter your Debit or Credit Card details. Once completed, upload 1 confirmation receipt screenshot below.",
      updatedAt: now,
    };
  }

  return null;
}

/**
 * Creates or updates a customer payment session in Firestore
 */
export async function createOrUpdatePaymentSession(session: Partial<PaymentSession> & { id: string; amount: number; paymentMethod: PaymentMethodType }): Promise<string> {
  const sessionRef = doc(db, "payment_sessions", session.id);
  const now = Date.now();

  let existingAdminDetails: AdminPaymentDetails | null = null;
  let existingStatus: string | null = null;
  let existingPaymentMethod: string | null = null;
  let existingCreatedAt = now;
  let existingReceiptUrl = "";
  let existingReceiptImages: string[] = [];
  let existingReferenceTag = "";
  let existingMessages: SessionMailMessage[] = [];
  let existingLastAdminMessageAt: number | undefined = undefined;
  let existingLastCustomerReplyAt: number | undefined = undefined;
  let existingCustomerConfirmedSent = false;
  let existingSentConfirmedAt: number | undefined = undefined;

  try {
    const snap = await getDoc(sessionRef);
    if (snap.exists()) {
      const data = snap.data() as PaymentSession;
      existingPaymentMethod = data.paymentMethod || null;
      existingAdminDetails = data.adminPaymentDetails || null;
      existingStatus = data.status || null;
      if (data.createdAt) existingCreatedAt = data.createdAt;
      existingReceiptUrl = data.receiptUrl || data.receiptImage || "";
      if (Array.isArray(data.receiptImages)) {
        existingReceiptImages = data.receiptImages.filter((u): u is string => typeof u === "string" && u.trim().length > 0);
      }
      if (data.referenceTag) existingReferenceTag = data.referenceTag;
      if (Array.isArray(data.messages)) {
        existingMessages = data.messages;
      }
      if (data.lastAdminMessageAt) existingLastAdminMessageAt = data.lastAdminMessageAt;
      if (data.lastCustomerReplyAt) existingLastCustomerReplyAt = data.lastCustomerReplyAt;
      if (data.customerConfirmedSent) existingCustomerConfirmedSent = true;
      if (data.sentConfirmedAt) existingSentConfirmedAt = data.sentConfirmedAt;
    }
  } catch (err) {
    console.warn("Could not check existing payment session:", err);
  }

  // Only carry over existing adminPaymentDetails/status if they belong to the SAME payment method.
  // If the customer switched payment methods (e.g. Cash App -> PayPal), clear the previous channel's details.
  const isSamePaymentMethod =
    (!existingPaymentMethod || existingPaymentMethod === session.paymentMethod) &&
    (!existingAdminDetails?.method || existingAdminDetails.method === session.paymentMethod);

  if (!isSamePaymentMethod) {
    existingAdminDetails = null;
    if (existingStatus !== "payment_submitted") {
      existingStatus = null;
      existingReferenceTag = "";
    }
  }
  
  // Preserve admin payment details if already given by the operator for this method
  let resolvedAdminDetails = session.adminPaymentDetails || existingAdminDetails || null;

  // Auto-dispatch from Control Room saved presets if no details exist yet for this session/method
  const hasExistingDetails = Boolean(
    resolvedAdminDetails &&
      (!resolvedAdminDetails.method || resolvedAdminDetails.method === session.paymentMethod) &&
      (resolvedAdminDetails.identifier || resolvedAdminDetails.accountNumber || resolvedAdminDetails.bankName)
  );
  if (!hasExistingDetails && existingStatus !== "payment_submitted") {
    const presets = await getControlRoomPaymentPresets();
    if (presets && presets.autoDispatchEnabled !== false) {
      const presetDetails = buildAdminDetailsFromPresets(session.paymentMethod, presets);
      if (presetDetails) {
        resolvedAdminDetails = presetDetails;
      }
    }
  }

  const hasResolvedDetails = Boolean(
    resolvedAdminDetails &&
      (!resolvedAdminDetails.method || resolvedAdminDetails.method === session.paymentMethod) &&
      (resolvedAdminDetails.identifier || resolvedAdminDetails.accountNumber || resolvedAdminDetails.bankName)
  );

  // Resolve status: do not downgrade "details_provided" or "payment_submitted" back to awaiting if details already exist for this method
  let resolvedStatus = session.status;
  if (!resolvedStatus) {
    if (hasResolvedDetails) {
      resolvedStatus = (existingStatus === "payment_submitted") ? "payment_submitted" : "details_provided";
    } else {
      resolvedStatus = (existingStatus && existingStatus !== "awaiting_admin_details" && existingStatus !== "details_provided" && existingStatus !== "slot_reserved")
        ? existingStatus as any
        : "awaiting_admin_details";
    }
  } else if (resolvedStatus === "awaiting_admin_details" && hasResolvedDetails) {
    resolvedStatus = (existingStatus === "payment_submitted") ? "payment_submitted" : "details_provided";
  }

  const mergedImages = Array.from(new Set([
    ...(Array.isArray(session.receiptImages) ? session.receiptImages : []),
    ...(session.receiptUrl ? [session.receiptUrl] : []),
    ...(session.receiptImage ? [session.receiptImage] : []),
    ...existingReceiptImages,
    ...(existingReceiptUrl ? [existingReceiptUrl] : [])
  ].filter((u): u is string => typeof u === "string" && u.trim().length > 0)));

  const primaryReceipt = session.receiptUrl || session.receiptImage || mergedImages[0] || "";

  const payload: PaymentSession = {
    id: session.id,
    orderId: session.orderId || session.id,
    customerName: session.customerName || "Customer",
    customerEmail: session.customerEmail || "",
    customerPhone: session.customerPhone || "",
    itemType: session.itemType || "ticket",
    itemTitle: session.itemTitle || "NFL Experience / Tickets",
    ...(session.venue ? { venue: session.venue } : {}),
    amount: session.amount,
    paymentMethod: session.paymentMethod,
    status: resolvedStatus,
    adminPaymentDetails: resolvedAdminDetails,
    receiptUrl: primaryReceipt,
    receiptImage: primaryReceipt,
    receiptImages: mergedImages,
    referenceTag: session.referenceTag || existingReferenceTag || "",
    ...(session.partnerClicked ? { partnerClicked: session.partnerClicked } : {}),
    ...(session.partnerUrl ? { partnerUrl: session.partnerUrl } : {}),
    ...(session.partnerClickedAt ? { partnerClickedAt: session.partnerClickedAt } : {}),
    ...(session.customerConfirmedSent !== undefined
      ? { customerConfirmedSent: session.customerConfirmedSent }
      : existingCustomerConfirmedSent
      ? { customerConfirmedSent: true }
      : {}),
    ...(session.sentConfirmedAt
      ? { sentConfirmedAt: session.sentConfirmedAt }
      : existingSentConfirmedAt
      ? { sentConfirmedAt: existingSentConfirmedAt }
      : {}),
    ...(session.ticketCode ? { ticketCode: session.ticketCode } : {}),
    ...(session.approvedAt ? { approvedAt: session.approvedAt } : {}),
    ...(session.approvedBy ? { approvedBy: session.approvedBy } : {}),
    messages: Array.isArray(session.messages) && session.messages.length > 0 ? session.messages : existingMessages,
    ...(existingLastAdminMessageAt ? { lastAdminMessageAt: existingLastAdminMessageAt } : {}),
    ...(existingLastCustomerReplyAt ? { lastCustomerReplyAt: existingLastCustomerReplyAt } : {}),
    createdAt: session.createdAt || existingCreatedAt,
    updatedAt: now
  };

  await safeSetDoc(sessionRef, payload, { merge: true });

  // Immediately alert support@nflgridiron.company when customer requests payment details (or starts awaiting session)
  if (resolvedStatus === "awaiting_admin_details" && (existingStatus !== "awaiting_admin_details" || !isSamePaymentMethod)) {
    void notifyAdminEmailAlert({
      eventType: "payment_details_requested",
      sessionId: session.id,
      orderId: payload.orderId || session.id,
      customerName: payload.customerName,
      customerEmail: payload.customerEmail,
      customerPhone: payload.customerPhone,
      itemTitle: payload.itemTitle,
      amount: payload.amount,
      paymentMethod: payload.paymentMethod,
      venue: payload.venue,
    });
  }

  return session.id;
}

export const DAY_MS = 24 * 60 * 60 * 1000;

export function isSlotHoldExpired(
  session: { status?: string; holdExpiresAt?: number; createdAt?: number; holdDays?: number } | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!session || session.status !== "slot_reserved") return false;
  const expiresAt =
    typeof session.holdExpiresAt === "number" && session.holdExpiresAt > 0
      ? session.holdExpiresAt
      : typeof session.createdAt === "number" && session.createdAt > 0
      ? session.createdAt + (Number(session.holdDays) === 5 ? 5 : 4) * DAY_MS
      : 0;
  return expiresAt > 0 && nowMs >= expiresAt;
}

/**
 * Reserves 1 real CeeDee Lamb Public Meet & Greet slot on a 4-day or 5-day pay-later hold ($0 paid today).
 * If payment is not completed before holdExpiresAt, subscribeToCeeDeePublicSlotStats automatically
 * stops counting it toward claimedCount so the spot goes back to other fans.
 */
export async function recordCeeDeeSlotHold(params: {
  sessionId?: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  itemTitle?: string;
  itemType?: "ticket" | "experience";
  amount: number;
  holdDays: 4 | 5;
  venue?: string;
}): Promise<{
  sessionId: string;
  orderId: string;
  holdDays: 4 | 5;
  holdExpiresAt: number;
  amount: number;
}> {
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const holdDays: 4 | 5 = params.holdDays === 5 ? 5 : 4;
  const holdExpiresAt = now + holdDays * DAY_MS;

  const cleanName = (params.customerName || "Guest").trim();
  const cleanEmail = (params.customerEmail || "").trim();
  const cleanPhone = (params.customerPhone || cleanEmail).trim();
  const cleanVenue = (params.venue || "AT&T Stadium · Arlington, Texas").trim();
  const cleanTitle = (params.itemTitle || "CeeDee Lamb Public Meet & Greet · December 26th").trim();
  const numericAmount = Number(params.amount || 100) || 100;

  const rawSession = params.sessionId?.trim() || "";
  const cleanSessionId =
    rawSession && rawSession.startsWith("HOLD-")
      ? rawSession
      : `HOLD-${now.toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const orderId = `ORD-${cleanSessionId}`;
  const referenceTag = `${holdDays}-DAY SLOT HOLD · $0 DUE TODAY · EXPIRES ${new Date(holdExpiresAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }).toUpperCase()}`;

  try {
    if (cleanName) localStorage.setItem("nfl_guest_sender_name", cleanName);
    if (cleanEmail) localStorage.setItem("nfl_guest_buyer_email", cleanEmail);
    if (cleanPhone) localStorage.setItem("nfl_guest_buyer_phone", cleanPhone);
  } catch {
    // ignore storage errors
  }

  upsertSavedGuestSession({
    id: cleanSessionId,
    orderId,
    customerName: cleanName,
    customerEmail: cleanEmail,
    paymentMethod: "slot_hold",
    itemTitle: cleanTitle,
    amount: numericAmount,
    status: "slot_reserved",
    holdDays,
    holdExpiresAt,
    updatedAt: now,
  });

  void notifyAdminEmailAlert({
    eventType: "slot_hold_reserved",
    sessionId: cleanSessionId,
    orderId,
    customerName: cleanName,
    customerEmail: cleanEmail,
    customerPhone: cleanPhone,
    itemTitle: cleanTitle,
    amount: numericAmount,
    paymentMethod: `${holdDays}-Day Reserve Now · Pay Later`,
    venue: cleanVenue,
    holdDays,
    holdExpiresAt,
    referenceTag,
  });

  await Promise.allSettled([
    safeSetDoc(
      doc(db, "payment_sessions", cleanSessionId),
      {
        id: cleanSessionId,
        orderId,
        customerName: cleanName,
        customerEmail: cleanEmail,
        customerPhone: cleanPhone,
        itemType: params.itemType || "experience",
        itemTitle: cleanTitle,
        venue: cleanVenue,
        amount: numericAmount,
        paymentMethod: "slot_hold",
        status: "slot_reserved",
        isHoldReservation: true,
        holdDays,
        holdExpiresAt,
        referenceTag,
        createdAt: now,
        updatedAt: now,
      },
      { merge: true }
    ),
    safeSetDoc(
      doc(db, "store_orders", `order-${orderId}`),
      {
        id: `order-${orderId}`,
        orderId,
        sessionId: cleanSessionId,
        paymentSessionId: cleanSessionId,
        userId: `guest_${cleanSessionId}`,
        userEmail: cleanEmail,
        buyerName: cleanName,
        buyerPhone: cleanPhone,
        itemType: params.itemType === "ticket" ? "ticket" : "experience",
        itemName: cleanTitle,
        venue: cleanVenue,
        price: numericAmount,
        totalPrice: numericAmount,
        paymentMethod: "slot_hold",
        paymentRef: referenceTag,
        isHoldReservation: true,
        holdDays,
        holdExpiresAt,
        status: "slot_reserved",
        orderStatus: `${holdDays}-DAY HOLD RESERVED ($0 DUE TODAY)`,
        isApproved: false,
        timestamp: nowIso,
        updatedAt: nowIso,
      },
      { merge: true }
    ),
    safeSetDoc(
      doc(db, "customer_inquiries", orderId),
      {
        id: orderId,
        orderId,
        sessionId: cleanSessionId,
        type: "ceedee_slot_hold",
        customerName: cleanName,
        customerEmail: cleanEmail,
        customerPhone: cleanPhone,
        messagingPlatform: "Gmail",
        messagingDetails: cleanEmail,
        favoritePlayer: "CeeDee Lamb",
        venue: cleanVenue,
        feePaid: numericAmount,
        paymentMethod: "slot_hold",
        paymentRef: referenceTag,
        isHoldReservation: true,
        holdDays,
        holdExpiresAt,
        status: "slot_reserved",
        orderStatus: `${holdDays}-DAY HOLD RESERVED ($0 DUE TODAY)`,
        isApproved: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      { merge: true }
    ),
  ]);

  return {
    sessionId: cleanSessionId,
    orderId,
    holdDays,
    holdExpiresAt,
    amount: numericAmount,
  };
}

/**
 * Releases an unpaid slot hold immediately (admin action or fan cancellation),
 * freeing the slot back to the public CeeDee Lamb ticket pool.
 */
export async function releaseSlotHold(sessionId: string): Promise<void> {
  if (!sessionId) return;
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const sessionRef = doc(db, "payment_sessions", sessionId);

  let derivedOrderId = sessionId.startsWith("ORD-") ? sessionId : `ORD-${sessionId}`;
  try {
    const snap = await getDoc(sessionRef);
    if (snap.exists()) {
      const data = snap.data() as PaymentSession;
      if (data.orderId) derivedOrderId = data.orderId;
    }
  } catch {
    // ignore read miss
  }

  const jobs: Promise<any>[] = [
    safeSetDoc(
      sessionRef,
      {
        status: "cancelled",
        releasedAt: now,
        updatedAt: now,
      },
      { merge: true }
    ),
  ];

  const orderDocRef = doc(db, "store_orders", `order-${derivedOrderId}`);
  const inqDocRef = doc(db, "customer_inquiries", derivedOrderId);
  try {
    const [oSnap, iSnap] = await Promise.all([getDoc(orderDocRef), getDoc(inqDocRef)]);
    if (oSnap.exists()) {
      jobs.push(
        safeSetDoc(
          orderDocRef,
          {
            status: "cancelled",
            orderStatus: "HOLD RELEASED — SLOT RETURNED TO PUBLIC POOL",
            releasedAt: nowIso,
            updatedAt: nowIso,
          },
          { merge: true }
        )
      );
    }
    if (iSnap.exists()) {
      jobs.push(
        safeSetDoc(
          inqDocRef,
          {
            status: "cancelled",
            orderStatus: "HOLD RELEASED — SLOT RETURNED TO PUBLIC POOL",
            releasedAt: nowIso,
            updatedAt: nowIso,
          },
          { merge: true }
        )
      );
    }
  } catch {
    // ignore secondary read failure
  }

  await Promise.allSettled(jobs);
}

/**
 * Real-time listener for a single customer's payment session
 */
export function subscribeToPaymentSession(
  sessionId: string, 
  onUpdate: (session: PaymentSession | null) => void
): () => void {
  if (!sessionId) {
    onUpdate(null);
    return () => {};
  }
  const sessionRef = doc(db, "payment_sessions", sessionId);
  return onSnapshot(
    sessionRef, 
    (snap) => {
      if (snap.exists()) {
        onUpdate(sanitizeOrderRecordForInvalidation(snap.data() as PaymentSession));
      } else {
        onUpdate(null);
      }
    },
    (err) => {
      console.warn("Payment session listener error:", err);
    }
  );
}

/**
 * Control Room: Dispatch custom payment details directly to a waiting customer session
 */
export async function dispatchPaymentDetailsToSession(
  sessionId: string,
  details: AdminPaymentDetails
): Promise<void> {
  const sessionRef = doc(db, "payment_sessions", sessionId);
  await safeSetDoc(sessionRef, {
    adminPaymentDetails: {
      ...details,
      updatedAt: Date.now()
    },
    status: "details_provided",
    updatedAt: Date.now()
  }, { merge: true });
}

/**
 * Customer submits payment confirmation (with optional reference / receipt).
 * Always places the session into "payment_submitted" so the Control Room operator
 * verifies payment before issuing a pass.
 */
export async function submitCustomerPayment(
  sessionId: string,
  referenceTag: string,
  receiptUrl?: string,
  receiptUrls?: string[],
  options?: {
    autoConfirmCard?: boolean;
    approvedBy?: string;
    orderId?: string;
    customerName?: string;
    customerEmail?: string;
    customerPhone?: string;
    itemTitle?: string;
    itemType?: "ticket" | "experience" | "merchandise" | "deposit";
    amount?: number;
    paymentMethod?: PaymentMethodType;
  }
): Promise<void> {
  if (!sessionId) return;
  const sessionRef = doc(db, "payment_sessions", sessionId);
  const allImages = Array.from(new Set([
    ...(Array.isArray(receiptUrls) ? receiptUrls : []),
    ...(receiptUrl ? [receiptUrl] : [])
  ].filter((u): u is string => typeof u === "string" && u.trim().length > 0)));
  const primary = allImages[0] || receiptUrl || "";
  const now = Date.now();
  const nowIso = new Date(now).toISOString();

  let sessionMeta: Partial<PaymentSession> | null = null;
  try {
    const snap = await getDoc(sessionRef);
    if (snap.exists()) {
      sessionMeta = snap.data() as PaymentSession;
    }
  } catch {
    // ignore metadata miss
  }

  const method = sessionMeta?.paymentMethod || options?.paymentMethod || "cashapp";
  const isCardMethod = method === "onramp" || method === "card";
  const resolvedRef = (referenceTag || "").trim() || (isCardMethod ? "CARD_PAYMENT_SUBMITTED" : "PAYMENT_CONFIRMED");
  const resolvedOrderId = options?.orderId || sessionMeta?.orderId || sessionId;
  const isAlreadyCompleted = sessionMeta?.status === "completed";

  await safeSetDoc(sessionRef, {
    id: sessionId,
    orderId: resolvedOrderId,
    ...(!sessionMeta ? {
      customerName: options?.customerName || "Customer",
      customerEmail: options?.customerEmail || "",
      customerPhone: options?.customerPhone || "",
      itemType: options?.itemType || "experience",
      itemTitle: options?.itemTitle || "NFL Gridiron Order",
      amount: Number(options?.amount || 0),
      paymentMethod: method,
      createdAt: now,
    } : {}),
    referenceTag: resolvedRef,
    receiptUrl: primary,
    receiptImage: primary,
    receiptImages: allImages,
    customerConfirmedSent: true,
    sentConfirmedAt: sessionMeta?.sentConfirmedAt || now,
    status: isAlreadyCompleted ? "completed" : "payment_submitted",
    updatedAt: now
  }, { merge: true });

  upsertSavedGuestSession({
    id: sessionId,
    orderId: resolvedOrderId,
    customerName: sessionMeta?.customerName || options?.customerName || "Guest",
    customerEmail: sessionMeta?.customerEmail || options?.customerEmail || "",
    paymentMethod: method,
    itemTitle: sessionMeta?.itemTitle || options?.itemTitle || "NFL Gridiron Order",
    amount: Number(sessionMeta?.amount ?? options?.amount ?? 0),
    status: isAlreadyCompleted ? "completed" : "payment_submitted",
    updatedAt: now,
  });

  // Sync customerConfirmedSent & paymentReference onto any existing linked docs without auto-approving
  const candidateIds = Array.from(
    new Set([sessionId, resolvedOrderId].filter((v): v is string => Boolean(v && v.trim())))
  );
  const syncPendingPromises: Promise<unknown>[] = [];
  for (const docId of candidateIds) {
    for (const colName of ["bookings", "ticket_orders", "customer_inquiries", "store_orders"]) {
      const ref = doc(db, colName, docId);
      syncPendingPromises.push(
        getDoc(ref).then((snap) => {
          if (!snap.exists()) return;
          const existing = snap.data() as any;
          if (existing?.status === "approved" || existing?.status === "confirmed" || existing?.isApproved === true) {
            return;
          }
          return safeSetDoc(
            ref,
            {
              customerConfirmedSent: true,
              paymentSessionId: sessionId,
              sessionId,
              paymentRef: resolvedRef,
              orderStatus: "PAYMENT SUBMITTED · AWAITING CONTROL ROOM APPROVAL",
              approvalStatus: "PENDING CONTROL ROOM CONFIRMATION",
              isApproved: false,
              updatedAt: nowIso,
            },
            { merge: true }
          );
        }).catch(() => {})
      );
    }
  }
  await Promise.allSettled(syncPendingPromises);

  void notifyAdminEmailAlert({
    eventType: "payment_sent_confirmed",
    sessionId,
    orderId: resolvedOrderId,
    customerName: sessionMeta?.customerName || options?.customerName || "Customer",
    customerEmail: sessionMeta?.customerEmail || options?.customerEmail || "",
    customerPhone: sessionMeta?.customerPhone || options?.customerPhone || "",
    itemTitle: sessionMeta?.itemTitle || options?.itemTitle || "NFL Gridiron Order",
    amount: sessionMeta?.amount ?? options?.amount ?? 0,
    paymentMethod: method,
    venue: sessionMeta?.venue || "",
    referenceTag: resolvedRef,
  });
}

/**
 * Sync attached receipt images immediately to payment_sessions even before final submit
 */
export async function syncSessionReceipts(
  sessionId: string,
  receiptUrls: string[]
): Promise<void> {
  if (!sessionId) return;
  const sessionRef = doc(db, "payment_sessions", sessionId);
  const cleanUrls = receiptUrls.filter((u): u is string => typeof u === "string" && u.trim().length > 0);
  const primary = cleanUrls[0] || "";
  await safeSetDoc(sessionRef, {
    receiptUrl: primary,
    receiptImage: primary,
    receiptImages: cleanUrls,
    updatedAt: Date.now()
  }, { merge: true });
}

/**
 * Control Room: Real-time listener for active sessions awaiting admin payment details
 */
export function subscribeToAwaitingPaymentSessions(
  onUpdate: (sessions: PaymentSession[]) => void
): () => void {
  const q = collection(db, "payment_sessions");
  return onSnapshot(
    q,
    (snap) => {
      const list: PaymentSession[] = [];
      snap.forEach((d) => {
        const item = d.data() as PaymentSession;
        list.push(item);
      });
      // Sort newest first
      list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      onUpdate(list);
    },
    (err) => {
      console.warn("Awaiting sessions listener error:", err);
    }
  );
}

/**
 * Control Room: Subscribe to saved payment channel presets
 */
export function subscribeToControlRoomPaymentPresets(
  onUpdate: (presets: ControlRoomPaymentPresets | null) => void
): () => void {
  const ref = doc(db, "control_room_payment_settings", CONTROL_ROOM_SETTINGS_DOC);
  return onSnapshot(
    ref,
    (snap) => {
      const raw = snap.exists() ? (snap.data() as ControlRoomPaymentPresets) : null;
      if (raw?.ceedeeOrderCutoffMs) {
        setLiveCeeDeeOrderCutoffMs(raw.ceedeeOrderCutoffMs);
      }
      onUpdate(mergeDefaultControlRoomPresets(raw));
    },
    (err) => {
      console.warn("Presets listener error:", err);
      onUpdate(mergeDefaultControlRoomPresets(null));
    }
  );
}

/**
 * Control Room: Save or update operator presets
 */
export async function saveControlRoomPaymentPresets(
  presets: Partial<ControlRoomPaymentPresets>
): Promise<void> {
  const ref = doc(db, "control_room_payment_settings", CONTROL_ROOM_SETTINGS_DOC);
  await safeSetDoc(ref, {
    ...presets,
    id: CONTROL_ROOM_SETTINGS_DOC,
    updatedAt: Date.now()
  }, { merge: true });
}

/**
 * Control Room: Permanently delete a customer payment session/order
 */
export async function deletePaymentSession(sessionId: string): Promise<void> {
  if (!sessionId) return;
  const sessionRef = doc(db, "payment_sessions", sessionId);
  await deleteDoc(sessionRef);
}

/**
 * Control Room: Permanently delete multiple customer payment sessions/orders (bulk delete)
 */
export async function deletePaymentSessions(sessionIds: string[]): Promise<void> {
  const validIds = sessionIds.filter(Boolean);
  if (validIds.length === 0) return;
  const promises = validIds.map(id => deleteDoc(doc(db, "payment_sessions", id)));
  await Promise.all(promises);
}

/**
 * Customer / Terminal: Look up previous reply details given by admin for this customer
 * when they enter their name and choose the same payment method again.
 */
export async function findRecentDispatchedSessionForCustomer(
  customerName: string,
  paymentMethod: string,
  customerEmail?: string
): Promise<PaymentSession | null> {
  const normName = customerName?.trim().toLowerCase() || "";
  const normEmail = customerEmail?.trim().toLowerCase() || "";

  // Need at least a recognizable name or email (skip empty/generic placeholders)
  const isGeneric = !normName || normName === "customer" || normName === "vip guest" || normName === "ticket guest" || normName === "guest";
  const hasSpecificName = !isGeneric && normName.length >= 2;
  const hasEmail = normEmail.includes("@");

  if (!hasSpecificName && !hasEmail) {
    return null;
  }

  try {
    const q = query(
      collection(db, "payment_sessions"),
      where("paymentMethod", "==", paymentMethod)
    );
    const snap = await getDocs(q);
    const matches: PaymentSession[] = [];

    snap.forEach((d) => {
      const s = d.data() as PaymentSession;
      if (!s || s.status === "completed" || s.status === "cancelled" || isOrderInvalidated(s)) {
        return;
      }
      const sName = s.customerName?.trim().toLowerCase() || "";
      const sEmail = s.customerEmail?.trim().toLowerCase() || "";

      const nameMatches = Boolean(
        hasSpecificName && sName && (sName === normName || sName.includes(normName) || normName.includes(sName))
      );
      const emailMatches = Boolean(hasEmail && sEmail && sEmail === normEmail);

      if (nameMatches || emailMatches) {
        // Must have verified admin payment details dispatched FOR THIS SAME METHOD
        if (
          s.adminPaymentDetails &&
          (!s.adminPaymentDetails.method || s.adminPaymentDetails.method === paymentMethod) &&
          (s.adminPaymentDetails.identifier || s.adminPaymentDetails.accountNumber || s.adminPaymentDetails.bankName)
        ) {
          matches.push(s);
        }
      }
    });

    if (matches.length === 0) return null;

    // Return the newest dispatched session
    matches.sort((a, b) => {
      const bTime = b.adminPaymentDetails?.updatedAt || b.updatedAt || b.createdAt || 0;
      const aTime = a.adminPaymentDetails?.updatedAt || a.updatedAt || a.createdAt || 0;
      return bTime - aTime;
    });

    return matches[0];
  } catch (err) {
    console.warn("Failed to find recent dispatched session for customer:", err);
    return null;
  }
}

/**
 * Customer / Terminal: Real-time listener for any matching session for this customer and payment method
 * that receives dispatched payment details from the operator.
 */
export function subscribeToCustomerDispatchedSession(
  customerName: string,
  paymentMethod: string,
  onUpdate: (session: PaymentSession | null) => void,
  customerEmail?: string
): () => void {
  const normName = customerName?.trim().toLowerCase() || "";
  const normEmail = customerEmail?.trim().toLowerCase() || "";
  const isGeneric = !normName || normName === "customer" || normName === "vip guest" || normName === "ticket guest" || normName === "guest";
  const hasSpecificName = !isGeneric && normName.length >= 2;
  const hasEmail = normEmail.includes("@");

  if (!hasSpecificName && !hasEmail) {
    return () => {};
  }

  const q = query(
    collection(db, "payment_sessions"),
    where("paymentMethod", "==", paymentMethod)
  );

  return onSnapshot(
    q,
    (snap) => {
      const matches: PaymentSession[] = [];
      snap.forEach((d) => {
        const s = d.data() as PaymentSession;
        if (!s || s.status === "completed" || s.status === "cancelled" || isOrderInvalidated(s)) {
          return;
        }
        const sName = s.customerName?.trim().toLowerCase() || "";
        const sEmail = s.customerEmail?.trim().toLowerCase() || "";

        const nameMatches = Boolean(
          hasSpecificName && sName && (sName === normName || sName.includes(normName) || normName.includes(sName))
        );
        const emailMatches = Boolean(hasEmail && sEmail && sEmail === normEmail);

        if (nameMatches || emailMatches) {
          if (
            s.adminPaymentDetails &&
            (!s.adminPaymentDetails.method || s.adminPaymentDetails.method === paymentMethod) &&
            (s.adminPaymentDetails.identifier || s.adminPaymentDetails.accountNumber || s.adminPaymentDetails.bankName)
          ) {
            matches.push(s);
          }
        }
      });

      if (matches.length > 0) {
        matches.sort((a, b) => {
          const bTime = b.adminPaymentDetails?.updatedAt || b.updatedAt || b.createdAt || 0;
          const aTime = a.adminPaymentDetails?.updatedAt || a.updatedAt || a.createdAt || 0;
          return bTime - aTime;
        });
        onUpdate(matches[0]);
      }
    },
    (err) => {
      console.warn("Customer dispatched session subscription error:", err);
    }
  );
}

/**
 * Customer / Inquiry Recovery: Look up ALL active/responded sessions for a customer
 * across ALL payment methods (whether vendor already responded, is still assigning, or customer submitted receipt).
 */
export async function findCustomerInquirySessions(params: {
  email?: string;
  name?: string;
  sessionId?: string;
}): Promise<PaymentSession[]> {
  const normEmail = params.email?.trim().toLowerCase() || "";
  const normName = params.name?.trim().toLowerCase() || "";
  const rawId = params.sessionId?.trim() || "";
  const normId = rawId.toLowerCase();

  const isGeneric = (val: string) =>
    !val || ["customer", "vip guest", "ticket guest", "guest", "vip member", "patriots collector"].includes(val);
  const hasSpecificName = !isGeneric(normName) && normName.length >= 2;
  const hasEmail = normEmail.includes("@");
  const hasId = rawId.length >= 3;

  if (!hasSpecificName && !hasEmail && !hasId) {
    return [];
  }

  const resultsMap = new Map<string, PaymentSession>();

  try {
    if (hasId) {
      try {
        const directSnap = await getDoc(doc(db, "payment_sessions", rawId));
        if (directSnap.exists()) {
          const data = directSnap.data() as PaymentSession;
          if (data.status !== "cancelled") {
            resultsMap.set(directSnap.id, data);
          }
        }
      } catch {
        // ignore missing direct doc
      }
    }

    const allSnap = await getDocs(collection(db, "payment_sessions"));
    allSnap.forEach((d) => {
      const s = d.data() as PaymentSession;
      if (!s || s.status === "cancelled") return;
      if (isSlotHoldExpired(s)) return;

      const sId = (s.id || d.id || "").toLowerCase();
      const sOrderId = (s.orderId || "").toLowerCase();
      const sName = (s.customerName || "").trim().toLowerCase();
      const sEmail = (s.customerEmail || "").trim().toLowerCase();

      const emailMatch = Boolean(hasEmail && sEmail && sEmail === normEmail);
      const nameMatch = Boolean(
        hasSpecificName && sName && (sName === normName || sName.includes(normName) || normName.includes(sName))
      );
      const idMatch = Boolean(hasId && (sId === normId || sOrderId === normId || sId.includes(normId)));

      if (emailMatch || nameMatch || idMatch) {
        resultsMap.set(s.id || d.id, s);
      }
    });

    const priorityRank = (s: PaymentSession): number => {
      const hasDetails = Boolean(
        s.adminPaymentDetails &&
          (s.adminPaymentDetails.identifier || s.adminPaymentDetails.accountNumber || s.adminPaymentDetails.bankName)
      );
      if (hasDetails && s.status !== "payment_submitted" && s.status !== "completed") return 1;
      if (s.status === "slot_reserved") return 2;
      if (s.status === "awaiting_admin_details") return 3;
      if (s.status === "payment_submitted") return 4;
      return 5;
    };

    return Array.from(resultsMap.values()).sort((a, b) => {
      const rankDiff = priorityRank(a) - priorityRank(b);
      if (rankDiff !== 0) return rankDiff;
      return (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0);
    });
  } catch (err) {
    console.warn("Failed to find customer inquiry sessions:", err);
    return Array.from(resultsMap.values());
  }
}

/**
 * Direct In-Website Messaging (No Login or External Email Needed):
 * Sends an admin update or customer reply directly onto the payment session document.
 */
export async function sendSessionMailMessage(
  sessionId: string,
  message: {
    sender: "admin" | "customer";
    senderName?: string;
    subject?: string;
    body: string;
  }
): Promise<SessionMailMessage> {
  if (!sessionId || !message.body.trim()) {
    throw new Error("Session ID and message body are required.");
  }

  const sessionRef = doc(db, "payment_sessions", sessionId);
  let existingMessages: SessionMailMessage[] = [];
  try {
    const snap = await getDoc(sessionRef);
    if (snap.exists()) {
      const data = snap.data() as PaymentSession;
      if (Array.isArray(data.messages)) {
        existingMessages = data.messages;
      }
    }
  } catch (err) {
    console.warn("Could not fetch existing session messages:", err);
  }

  const now = Date.now();
  const newMsg: SessionMailMessage = {
    id: `MSG-${now}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    sender: message.sender,
    senderName: message.senderName?.trim() || (message.sender === "admin" ? "Billing Concierge" : "Guest"),
    ...(message.subject?.trim() ? { subject: message.subject.trim() } : {}),
    body: message.body.trim(),
    createdAt: now
  };

  const nextMessages = [...existingMessages, newMsg].slice(-40);

  await safeSetDoc(
    sessionRef,
    {
      messages: nextMessages,
      ...(message.sender === "admin" ? { lastAdminMessageAt: now } : { lastCustomerReplyAt: now }),
      updatedAt: now
    },
    { merge: true }
  );

  return newMsg;
}

export const SAVED_PAYMENT_SESSIONS_KEY = "nfl_saved_payment_sessions";
export const GUEST_MAIL_READ_KEY = "nfl_read_guest_mail_ids";
export const SAVED_SESSIONS_EVENT = "nfl_saved_sessions_updated";
export const READ_MAIL_EVENT = "nfl_guest_mail_read_updated";

export interface SavedGuestSessionBookmark {
  id: string;
  orderId?: string;
  customerName?: string;
  customerEmail?: string;
  paymentMethod?: string;
  itemTitle?: string;
  amount?: number;
  status?: string;
  holdDays?: 4 | 5;
  holdExpiresAt?: number;
  updatedAt?: number;
}

export function getSavedGuestSessions(): SavedGuestSessionBookmark[] {
  try {
    const raw = localStorage.getItem(SAVED_PAYMENT_SESSIONS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    const valid = parsed.filter((x) => x && x.id);
    const nonInvalidated = valid.filter((x) => !isOrderInvalidated(x));
    if (nonInvalidated.length !== valid.length) {
      try {
        localStorage.setItem(SAVED_PAYMENT_SESSIONS_KEY, JSON.stringify(nonInvalidated));
      } catch {
        // ignore storage quota errors
      }
    }
    return nonInvalidated;
  } catch {
    return [];
  }
}

export function upsertSavedGuestSession(entry: SavedGuestSessionBookmark): void {
  if (!entry?.id) return;
  try {
    const existing = getSavedGuestSessions();
    const first = existing[0];
    if (
      first &&
      first.id === entry.id &&
      first.status === entry.status &&
      first.paymentMethod === entry.paymentMethod &&
      first.amount === entry.amount &&
      first.customerName === entry.customerName &&
      first.customerEmail === entry.customerEmail &&
      first.itemTitle === entry.itemTitle
    ) {
      return;
    }
    const filtered = existing.filter((x) => x.id !== entry.id);
    const next = [{ ...entry, updatedAt: entry.updatedAt || Date.now() }, ...filtered].slice(0, 6);
    localStorage.setItem(SAVED_PAYMENT_SESSIONS_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(SAVED_SESSIONS_EVENT));
  } catch {
    // ignore storage quota errors
  }
}

export function getReadGuestMailIds(): string[] {
  try {
    const raw = localStorage.getItem(GUEST_MAIL_READ_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function markGuestMessagesAsRead(ids: string[]): void {
  const valid = ids.filter((id) => typeof id === "string" && id.length > 0);
  if (valid.length === 0) return;
  try {
    const existing = getReadGuestMailIds();
    const existingSet = new Set(existing);
    if (valid.every((id) => existingSet.has(id))) {
      return;
    }
    const merged = Array.from(new Set([...valid, ...existing])).slice(0, 250);
    localStorage.setItem(GUEST_MAIL_READ_KEY, JSON.stringify(merged));
    window.dispatchEvent(new Event(READ_MAIL_EVENT));
  } catch {
    // ignore storage errors
  }
}

export function playGuestNotificationChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = "sine";
    osc1.frequency.setValueAtTime(659.25, now); // E5
    osc1.frequency.setValueAtTime(880, now + 0.11); // A5
    gain1.gain.setValueAtTime(0.001, now);
    gain1.gain.exponentialRampToValueAtTime(0.09, now + 0.03);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.36);
  } catch {
    // Ignore autoplay restriction errors
  }
}


export interface AdminEmailNotificationPayload {
  eventType:
    | "payment_details_requested"
    | "payment_sent_confirmed"
    | "receipt_submitted"
    | "slot_hold_reserved"
    | "test_alert";
  sessionId?: string;
  orderId?: string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  itemTitle?: string;
  amount?: number;
  paymentMethod?: string;
  venue?: string;
  referenceTag?: string;
  cardCode?: string;
  partnerName?: string;
  holdDays?: number;
  holdExpiresAt?: number;
  force?: boolean;
}

export interface AdminEmailAlertResult {
  ok: boolean;
  emailConfigured?: boolean;
  provider?: string;
  recipient?: string;
  code?: string;
  message?: string;
  error?: string;
  deduped?: boolean;
}

const clientSentEmailKeys = new Map<string, number>();

export async function notifyAdminEmailAlert(
  payload: AdminEmailNotificationPayload
): Promise<AdminEmailAlertResult> {
  try {
    const key = `${payload.eventType}::${payload.sessionId || payload.orderId || payload.customerEmail || ""}`;
    if (!payload.force && key) {
      const last = clientSentEmailKeys.get(key) || 0;
      if (Date.now() - last < 15_000) {
        return { ok: true, deduped: true };
      }
      clientSentEmailKeys.set(key, Date.now());
    }

    const bodyJson = JSON.stringify(payload);
    const res = await fetch("/api/admin/notify-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: bodyJson,
      keepalive: true,
    });
    const data = await res.json().catch(() => ({ ok: false }));
    return data as AdminEmailAlertResult;
  } catch (err: any) {
    try {
      if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
        const blob = new Blob([JSON.stringify(payload)], { type: "application/json" });
        navigator.sendBeacon("/api/admin/notify-email", blob);
      }
    } catch {
      // ignore beacon error
    }
    return {
      ok: false,
      error: err?.message || "Unable to reach admin email endpoint.",
    };
  }
}

export async function fetchAdminEmailStatus(): Promise<{
  emailConfigured: boolean;
  provider: string;
  recipient: string;
}> {
  try {
    const res = await fetch("/api/admin/email-status");
    const data = await res.json();
    return {
      emailConfigured: Boolean(data?.emailConfigured),
      provider: String(data?.provider || "none"),
      recipient: String(data?.recipient || "support@nflgridiron.company"),
    };
  } catch {
    return {
      emailConfigured: false,
      provider: "none",
      recipient: "support@nflgridiron.company",
    };
  }
}

export const CEEDEE_DEFAULT_TOTAL_SLOTS = 75;
export const CEEDEE_DEFAULT_PRIOR_CLAIMED = 35;

export interface CeeDeeRecentReservation {
  key: string;
  displayName: string;
  itemLabel: string;
  statusLabel: string;
  isConfirmed: boolean;
  timestampMs: number;
}

export interface CeeDeePublicSlotStats {
  totalSlots: number;
  claimedCount: number;
  confirmedCount: number;
  remainingSlots: number;
  percentFilled: number;
  recentActivity: CeeDeeRecentReservation[];
  loaded: boolean;
}

function anonymizeFanDisplayName(rawName: unknown): string {
  const clean = String(rawName || "").trim().replace(/\s+/g, " ");
  if (
    !clean ||
    clean.toLowerCase() === "guest" ||
    clean.toLowerCase() === "customer" ||
    clean.toLowerCase().includes("@")
  ) {
    return "Verified Fan";
  }
  const parts = clean.split(" ").filter(Boolean);
  const titleCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
  const first = titleCase(parts[0]);
  if (parts.length === 1) return first;
  const lastInitial = parts[parts.length - 1].charAt(0).toUpperCase();
  return `${first} ${lastInitial}.`;
}

function parseTimestampMs(raw: unknown): number {
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) return raw;
  if (typeof raw === "string" && raw.trim()) {
    const parsed = Date.parse(raw);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  if (raw && typeof (raw as any).toMillis === "function") {
    return (raw as any).toMillis();
  }
  return 0;
}

function isCeeDeePublicMeetGreetItem(titleRaw: unknown, idRaw?: unknown): boolean {
  const t = String(titleRaw || "").toLowerCase();
  const id = String(idRaw || "").toLowerCase();
  if (t.includes("1,000") || t.includes("two installments") || t.includes("fan experience (")) {
    return false;
  }
  return (
    t.includes("ceedee") ||
    t.includes("public meet & greet") ||
    id.includes("ceedee-public")
  );
}

export async function saveCeeDeeTotalSlots(totalSlots: number): Promise<void> {
  const sanitized = Math.max(5, Math.min(5000, Math.round(Number(totalSlots) || CEEDEE_DEFAULT_TOTAL_SLOTS)));
  const ref = doc(db, "control_room_payment_settings", CONTROL_ROOM_SETTINGS_DOC);
  await safeSetDoc(
    ref,
    {
      id: CONTROL_ROOM_SETTINGS_DOC,
      ceedeeTotalSlots: sanitized,
      updatedAt: Date.now(),
    },
    { merge: true }
  );
}

export function subscribeToCeeDeePublicSlotStats(
  onUpdate: (stats: CeeDeePublicSlotStats) => void
): () => void {
  let sessionsDocs: Record<string, any>[] = [];
  let ordersDocs: Record<string, any>[] = [];
  let configuredTotal = CEEDEE_DEFAULT_TOTAL_SLOTS;
  let configuredPrior = CEEDEE_DEFAULT_PRIOR_CLAIMED;
  let sessionsReady = false;
  let ordersReady = false;

  const emitStats = () => {
    if (!sessionsReady || !ordersReady) return;
    const nowMs = Date.now();
    const mergedByKey = new Map<
      string,
      {
        name: string;
        itemTitle: string;
        timestampMs: number;
        rejected: boolean;
        confirmed: boolean;
        isHold: boolean;
        holdDays: number;
      }
    >();

    for (const s of sessionsDocs) {
      if (!isCeeDeePublicMeetGreetItem(s.itemTitle, s.id)) continue;
      const key = String(s.id || s.orderId || "").trim();
      if (!key) continue;
      const status = String(s.status || "").toLowerCase();
      const holdDaysVal = Number(s.holdDays) === 5 ? 5 : 4;
      const holdExpiresAt =
        typeof s.holdExpiresAt === "number" && s.holdExpiresAt > 0
          ? s.holdExpiresAt
          : status === "slot_reserved" && parseTimestampMs(s.createdAt) > 0
          ? parseTimestampMs(s.createdAt) + holdDaysVal * DAY_MS
          : 0;
      const expiredHold = status === "slot_reserved" && holdExpiresAt > 0 && nowMs >= holdExpiresAt;
      const rejected =
        status === "cancelled" ||
        status === "rejected" ||
        status === "invalidated" ||
        expiredHold ||
        isOrderInvalidated(s);
      const isHold = status === "slot_reserved" && !rejected;
      const confirmed =
        !rejected &&
        (status === "completed" ||
          status === "payment_submitted" ||
          Boolean(s.customerConfirmedSent));
      const ts =
        parseTimestampMs(s.sentConfirmedAt) ||
        parseTimestampMs(s.partnerClickedAt) ||
        parseTimestampMs(s.createdAt) ||
        parseTimestampMs(s.updatedAt);

      mergedByKey.set(key, {
        name: String(s.customerName || "Verified Fan"),
        itemTitle: String(s.itemTitle || "CeeDee Lamb Public Meet & Greet"),
        timestampMs: ts,
        rejected,
        confirmed,
        isHold,
        holdDays: holdDaysVal,
      });
    }

    for (const o of ordersDocs) {
      const title = o.itemName || o.itemTitle || "";
      if (!isCeeDeePublicMeetGreetItem(title, o.id)) continue;
      const key = String(o.sessionId || o.paymentSessionId || o.orderId || o.id || "").trim();
      if (!key) continue;
      const status = String(o.status || "").toLowerCase();
      const orderStatus = String(o.orderStatus || "").toLowerCase();
      const holdDaysVal = Number(o.holdDays) === 5 ? 5 : 4;
      const holdExpiresAt =
        typeof o.holdExpiresAt === "number" && o.holdExpiresAt > 0
          ? o.holdExpiresAt
          : status === "slot_reserved" && parseTimestampMs(o.timestamp || o.createdAt) > 0
          ? parseTimestampMs(o.timestamp || o.createdAt) + holdDaysVal * DAY_MS
          : 0;
      const expiredHold = status === "slot_reserved" && holdExpiresAt > 0 && nowMs >= holdExpiresAt;
      const rejected =
        status === "rejected" ||
        status === "cancelled" ||
        status === "invalidated" ||
        orderStatus.includes("rejected") ||
        orderStatus.includes("invalidated") ||
        expiredHold ||
        isOrderInvalidated(o);
      const isHold = status === "slot_reserved" && !rejected;
      const confirmed =
        status === "approved" ||
        status === "completed" ||
        Boolean(o.isApproved) ||
        Boolean(o.customerConfirmedSent) ||
        orderStatus.includes("confirmed");
      const ts =
        parseTimestampMs(o.timestamp) ||
        parseTimestampMs(o.createdAt) ||
        parseTimestampMs(o.updatedAt);

      const prev = mergedByKey.get(key);
      if (prev) {
        mergedByKey.set(key, {
          name: prev.name || String(o.buyerName || o.customerName || "Verified Fan"),
          itemTitle: prev.itemTitle || String(title),
          timestampMs: Math.max(prev.timestampMs, ts),
          rejected: prev.rejected || rejected,
          confirmed: !rejected && (prev.confirmed || confirmed),
          isHold: !rejected && !prev.confirmed && !confirmed && prev.isHold,
          holdDays: prev.holdDays || holdDaysVal,
        });
      } else {
        mergedByKey.set(key, {
          name: String(o.buyerName || o.customerName || "Verified Fan"),
          itemTitle: String(title),
          timestampMs: ts,
          rejected,
          confirmed,
          isHold,
          holdDays: holdDaysVal,
        });
      }
    }

    const activeEntries = Array.from(mergedByKey.entries())
      .filter(([, v]) => !v.rejected)
      .sort((a, b) => b[1].timestampMs - a[1].timestampMs);

    const onlineEntriesCount = activeEntries.length;
    const claimedCount = configuredPrior + onlineEntriesCount;
    const confirmedCount = activeEntries.filter(([, v]) => v.confirmed).length;
    const totalSlots = Math.max(claimedCount, configuredTotal);
    const remainingSlots = Math.max(0, totalSlots - claimedCount);
    const percentFilled = totalSlots > 0 ? Math.min(100, Math.round((claimedCount / totalSlots) * 100)) : 0;

    const recentActivity: CeeDeeRecentReservation[] = activeEntries.slice(0, 6).map(([_, entry], idx) => {
      const hasJersey = entry.itemTitle.toLowerCase().includes("jersey");
      return {
        key: `fan-${idx}-${entry.timestampMs}`,
        displayName: anonymizeFanDisplayName(entry.name),
        itemLabel: hasJersey ? "Meet & Greet + Signed #88 Jersey" : "Meet & Greet Ticket",
        statusLabel: entry.confirmed
          ? "Confirmed"
          : entry.isHold
          ? `${entry.holdDays}-Day Hold`
          : "Slot Reserved",
        isConfirmed: entry.confirmed,
        timestampMs: entry.timestampMs,
      };
    });

    onUpdate({
      totalSlots,
      claimedCount,
      confirmedCount,
      remainingSlots,
      percentFilled,
      recentActivity,
      loaded: sessionsReady || ordersReady,
    });
  };

  const unsubSessions = onSnapshot(
    collection(db, "payment_sessions"),
    (snap) => {
      sessionsDocs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      sessionsReady = true;
      emitStats();
    },
    (err) => {
      console.warn("CeeDee slot stats (sessions) listener warning:", err?.message || err);
      sessionsReady = true;
      emitStats();
    }
  );

  const unsubOrders = onSnapshot(
    collection(db, "store_orders"),
    (snap) => {
      ordersDocs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      ordersReady = true;
      emitStats();
    },
    (err) => {
      console.warn("CeeDee slot stats (orders) listener warning:", err?.message || err);
      ordersReady = true;
      emitStats();
    }
  );

  const unsubSettings = onSnapshot(
    doc(db, "control_room_payment_settings", CONTROL_ROOM_SETTINGS_DOC),
    (snap) => {
      const data = snap.exists() ? (snap.data() as ControlRoomPaymentPresets) : null;
      if (data?.ceedeeOrderCutoffMs) {
        setLiveCeeDeeOrderCutoffMs(data.ceedeeOrderCutoffMs);
      }
      if (
        data &&
        typeof data.ceedeeTotalSlots === "number" &&
        data.ceedeeTotalSlots >= 10 &&
        data.ceedeeTotalSlots !== 100
      ) {
        configuredTotal = Math.round(data.ceedeeTotalSlots);
      } else {
        configuredTotal = CEEDEE_DEFAULT_TOTAL_SLOTS;
      }
      if (data && typeof data.ceedeePriorClaimedSlots === "number" && data.ceedeePriorClaimedSlots >= 0) {
        configuredPrior = Math.round(data.ceedeePriorClaimedSlots);
      } else {
        configuredPrior = CEEDEE_DEFAULT_PRIOR_CLAIMED;
      }
      emitStats();
    },
    () => {
      configuredTotal = CEEDEE_DEFAULT_TOTAL_SLOTS;
      configuredPrior = CEEDEE_DEFAULT_PRIOR_CLAIMED;
    }
  );

  const expiryRefreshTimer = setInterval(emitStats, 60_000);

  return () => {
    clearInterval(expiryRefreshTimer);
    unsubSessions();
    unsubOrders();
    unsubSettings();
  };
}

export interface PaymentGatewayStatus {
  stripeConfigured: boolean;
  applePaySupported: boolean;
}

let cachedGatewayStatus: PaymentGatewayStatus | null = null;
let gatewayStatusPromise: Promise<PaymentGatewayStatus> | null = null;

export async function fetchPaymentGatewayStatus(forceRefresh = false): Promise<PaymentGatewayStatus> {
  if (!forceRefresh && cachedGatewayStatus) {
    return cachedGatewayStatus;
  }
  if (!forceRefresh && gatewayStatusPromise) {
    return gatewayStatusPromise;
  }
  gatewayStatusPromise = fetch("/api/payments/config")
    .then(async (res) => {
      if (!res.ok) return { stripeConfigured: false, applePaySupported: false };
      const data = await res.json().catch(() => ({}));
      return {
        stripeConfigured: Boolean(data?.stripeConfigured),
        applePaySupported: Boolean(data?.applePaySupported),
      };
    })
    .catch(() => ({ stripeConfigured: false, applePaySupported: false }))
    .then((status) => {
      cachedGatewayStatus = status;
      gatewayStatusPromise = null;
      return status;
    });
  return gatewayStatusPromise;
}

export function getConfiguredZeroKycMethods(
  _presets: ControlRoomPaymentPresets | null | undefined,
  _options?: { hideCashApp?: boolean }
): PaymentMethodType[] {
  return ["cashapp"];
}

export interface VisitorInquiryNoticeRecord {
  id: string;
  orderId: string;
  customerName: string;
  customerEmail: string;
  itemTitle: string;
  amount: number;
  discountedAmount: number;
  paymentMethod: string;
  status: string;
  updatedAt: number;
}

export async function findVisitorInquiriesForP2PPopup(authEmail?: string | null): Promise<VisitorInquiryNoticeRecord[]> {
  const results = new Map<string, VisitorInquiryNoticeRecord>();
  const saved = getSavedGuestSessions();
  const storedEmail = (() => {
    try {
      return (localStorage.getItem("nfl_guest_buyer_email") || authEmail || "").trim().toLowerCase();
    } catch {
      return (authEmail || "").trim().toLowerCase();
    }
  })();
  const storedName = (() => {
    try {
      return (localStorage.getItem("nfl_guest_sender_name") || "").trim().toLowerCase();
    } catch {
      return "";
    }
  })();
  const urlInquiryId = (() => {
    try {
      const p = new URLSearchParams(window.location.search);
      return (
        p.get("sessionId") ||
        p.get("orderId") ||
        p.get("inquiry") ||
        p.get("checkTicket") ||
        p.get("ticketCode") ||
        ""
      ).trim();
    } catch {
      return "";
    }
  })();

  const hasSavedMarker = (() => {
    try {
      return Boolean(
        saved.length > 0 ||
          (storedEmail && storedEmail.includes("@")) ||
          urlInquiryId ||
          sessionStorage.getItem("nfl_ceedee_public_promo_choice_v1")
      );
    } catch {
      return saved.length > 0 || Boolean(urlInquiryId);
    }
  })();

  const isClosed = (status?: string) => {
    const s = String(status || "").toLowerCase();
    return (
      s === "completed" ||
      s === "cancelled" ||
      s === "approved" ||
      s === "rejected" ||
      s === "invalidated"
    );
  };

  const normalizeCardAmount = (rawAmt: number) => {
    const clean = Math.max(0, Number(rawAmt) || 100);
    if (clean === 97 || clean === 95) return 100;
    return clean;
  };

  for (const s of saved) {
    if (!s || isClosed(s.status) || isSlotHoldExpired(s) || isOrderInvalidated(s)) continue;
    const amt = normalizeCardAmount(Number(s.amount || 100));
    const resolvedMethod = "cashapp";
    results.set(s.id, {
      id: s.id,
      orderId: s.orderId || s.id,
      customerName: s.customerName || "Valued Guest",
      customerEmail: s.customerEmail || storedEmail || "",
      itemTitle: s.itemTitle || "VIP Experience / Inquiry",
      amount: amt,
      discountedAmount: amt,
      paymentMethod: resolvedMethod,
      status: s.status || "awaiting_admin_details",
      updatedAt: Number(s.updatedAt || Date.now()),
    });
  }

  if (!hasSavedMarker) {
    return Array.from(results.values());
  }

  try {
    const [sessionsSnap, inquiriesSnap] = await Promise.all([
      getDocs(collection(db, "payment_sessions")),
      getDocs(collection(db, "customer_inquiries")),
    ]);

    const savedIds = new Set(saved.map((x) => x.id));
    const genericNames = new Set(["customer", "vip guest", "ticket guest", "guest", "vip member"]);
    const validName = storedName.length >= 2 && !genericNames.has(storedName);

    const completedEmails = new Set<string>();
    const completedOrderIds = new Set<string>();
    sessionsSnap.forEach((d) => {
      const s = d.data() as PaymentSession;
      if (!s || isOrderInvalidated(s)) return;
      const st = String(s.status || "").toLowerCase();
      if (st === "completed" || st === "approved" || st === "confirmed") {
        const em = String(s.customerEmail || "").trim().toLowerCase();
        if (em) completedEmails.add(em);
        if (s.orderId) completedOrderIds.add(String(s.orderId).trim().toLowerCase());
        if (s.id) completedOrderIds.add(String(s.id).trim().toLowerCase());
      }
    });

    sessionsSnap.forEach((d) => {
      const s = d.data() as PaymentSession;
      if (!s || isClosed(s.status) || isSlotHoldExpired(s) || isOrderInvalidated(s)) return;
      const sId = String(s.id || d.id || "").trim();
      const sEmail = String(s.customerEmail || "").trim().toLowerCase();
      const sOrder = String(s.orderId || "").trim().toLowerCase();
      const sName = String(s.customerName || "").trim().toLowerCase();

      if ((sEmail && completedEmails.has(sEmail)) || (sOrder && completedOrderIds.has(sOrder))) {
        results.delete(sId);
        return;
      }

      const matches =
        savedIds.has(sId) ||
        (urlInquiryId && (sId === urlInquiryId || s.orderId === urlInquiryId)) ||
        (storedEmail && storedEmail.includes("@") && sEmail === storedEmail) ||
        (validName && sName === storedName);

      if (matches && sId) {
        const amt = normalizeCardAmount(Number(s.amount || 100));
        const resolvedMethod = "cashapp";
        results.set(sId, {
          id: sId,
          orderId: s.orderId || sId,
          customerName: s.customerName || "Valued Guest",
          customerEmail: s.customerEmail || storedEmail || "",
          itemTitle: s.itemTitle || "VIP Experience / Inquiry",
          amount: amt,
          discountedAmount: amt,
          paymentMethod: resolvedMethod,
          status: s.status || "awaiting_admin_details",
          updatedAt: Number(s.updatedAt || s.createdAt || Date.now()),
        });
      }
    });

    inquiriesSnap.forEach((d) => {
      const data = d.data() as Record<string, any>;
      if (!data || isClosed(data.status) || isOrderInvalidated(data)) return;
      const docId = String(data.sessionId || data.orderId || data.id || d.id || "").trim();
      const inqEmail = String(data.customerEmail || "").trim().toLowerCase();
      const inqName = String(data.customerName || "").trim().toLowerCase();

      if (inqEmail && completedEmails.has(inqEmail)) {
        results.delete(docId);
        return;
      }

      const matches =
        savedIds.has(docId) ||
        (urlInquiryId && (docId === urlInquiryId || data.orderId === urlInquiryId)) ||
        (storedEmail && storedEmail.includes("@") && inqEmail === storedEmail) ||
        (validName && inqName === storedName);

      if (matches && docId && !results.has(docId)) {
        const amt = normalizeCardAmount(Number(data.feePaid || 100));
        const resolvedMethod = "cashapp";
        results.set(docId, {
          id: docId,
          orderId: String(data.orderId || docId),
          customerName: String(data.customerName || "Valued Guest"),
          customerEmail: String(data.customerEmail || storedEmail || ""),
          itemTitle: data.favoritePlayer
            ? `Player Inquiry: ${data.favoritePlayer}`
            : "Meet & Greet Inquiry",
          amount: amt,
          discountedAmount: amt,
          paymentMethod: resolvedMethod,
          status: String(data.status || "awaiting_admin_details"),
          updatedAt: parseTimestampMs(data.updatedAt) || parseTimestampMs(data.createdAt) || Date.now(),
        });
      }
    });
  } catch (err) {
    console.warn("Visitor inquiry popup lookup warning:", err);
  }

  return Array.from(results.values()).sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function findApprovedOrdersForReturningVisitor(
  authEmail?: string | null
): Promise<Record<string, any>[]> {
  const saved = getSavedGuestSessions();
  const storedEmail = (() => {
    try {
      return (
        localStorage.getItem("nfl_guest_buyer_email") ||
        localStorage.getItem("user_email") ||
        authEmail ||
        ""
      )
        .trim()
        .toLowerCase();
    } catch {
      return (authEmail || "").trim().toLowerCase();
    }
  })();
  const storedName = (() => {
    try {
      return (localStorage.getItem("nfl_guest_sender_name") || "").trim().toLowerCase();
    } catch {
      return "";
    }
  })();
  const activeTicketId = (() => {
    try {
      return (localStorage.getItem("active_ticket_id") || "").trim();
    } catch {
      return "";
    }
  })();
  const recentTicketIds = (() => {
    try {
      const parsed = JSON.parse(localStorage.getItem("recent_ticket_orders") || "[]");
      return Array.isArray(parsed)
        ? parsed.map((v) => String(v || "").trim().toLowerCase()).filter(Boolean)
        : [];
    } catch {
      return [];
    }
  })();
  const urlQueryIds = (() => {
    try {
      const p = new URLSearchParams(window.location.search);
      return [
        p.get("sessionId"),
        p.get("orderId"),
        p.get("inquiry"),
        p.get("checkTicket"),
        p.get("ticketCode"),
        p.get("passCode"),
        p.get("verifyTicket"),
      ]
        .map((v) => String(v || "").trim().toLowerCase())
        .filter(Boolean);
    } catch {
      return [];
    }
  })();

  const genericNames = new Set([
    "customer",
    "vip guest",
    "ticket guest",
    "guest",
    "vip member",
    "valued fan",
    "patriots collector",
  ]);
  const candidateEmails = new Set<string>(
    [storedEmail, ...saved.map((s) => String(s.customerEmail || "").trim().toLowerCase())].filter(
      (e) => e.includes("@") && e !== "alexwtchmn@gmail.com"
    )
  );
  const candidateNames = new Set<string>(
    [storedName, ...saved.map((s) => String(s.customerName || "").trim().toLowerCase())].filter(
      (n) => n.length >= 3 && !genericNames.has(n)
    )
  );
  const candidateIds = new Set<string>(
    [
      activeTicketId.toLowerCase(),
      ...recentTicketIds,
      ...urlQueryIds,
      ...saved.flatMap((s) => [s.id, s.orderId].map((v) => String(v || "").trim().toLowerCase())),
    ].filter(Boolean)
  );

  if (candidateEmails.size === 0 && candidateNames.size === 0 && candidateIds.size === 0) {
    return [];
  }

  const isRecordApproved = (r: any) => {
    if (!r || isOrderInvalidated(r)) return false;
    const st = String(r.status || "").trim().toLowerCase();
    const ordSt = String(r.orderStatus || "").trim().toUpperCase();
    return (
      st === "approved" ||
      st === "confirmed" ||
      st === "completed" ||
      r.isApproved === true ||
      ordSt.includes("APPROVED") ||
      ordSt.includes("PASS ISSUED")
    );
  };

  const matchesVisitor = (r: any, docId?: string) => {
    const idVals = [
      docId,
      r?.id,
      r?.orderId,
      r?.bookingId,
      r?.sessionId,
      r?.paymentSessionId,
      r?.ticketCode,
      r?.qrCode,
      r?.passCode,
    ]
      .map((v) => String(v || "").trim().toLowerCase().replace(/^order-/i, ""))
      .filter(Boolean);
    if (idVals.some((v) => candidateIds.has(v) || candidateIds.has(`order-${v}`))) {
      return true;
    }

    const emailVals = [r?.buyerEmail, r?.userEmail, r?.customerEmail, r?.email, r?.messagingDetails]
      .map((v) => String(v || "").trim().toLowerCase())
      .filter((v) => v.includes("@"));
    if (emailVals.some((v) => candidateEmails.has(v))) {
      return true;
    }

    const nameVals = [r?.buyerName, r?.passholderName, r?.senderName, r?.customerName, r?.userName]
      .map((v) => String(v || "").trim().toLowerCase())
      .filter((v) => v.length >= 3 && !genericNames.has(v));
    if (nameVals.some((v) => candidateNames.has(v))) {
      return true;
    }

    return false;
  };

  const mergedByPassOrOrder = new Map<string, Record<string, any>>();

  const absorbRecord = (docId: string, raw: any, sourceCol: string) => {
    const sanitized = sanitizeOrderRecordForInvalidation(raw);
    if (!isRecordApproved(sanitized)) return;
    if (!matchesVisitor(sanitized, docId)) return;

    const passKey = String(sanitized.ticketCode || sanitized.qrCode || sanitized.passCode || "")
      .trim()
      .toUpperCase();
    const sessionKey = String(sanitized.paymentSessionId || sanitized.sessionId || "")
      .trim()
      .toUpperCase();
    const orderKey = String(sanitized.orderId || sanitized.bookingId || docId || "")
      .trim()
      .replace(/^order-/i, "")
      .toUpperCase();

    const dedupeKey = passKey || sessionKey || orderKey;
    if (!dedupeKey) return;

    const existing = mergedByPassOrOrder.get(dedupeKey) || {};
    mergedByPassOrOrder.set(dedupeKey, {
      ...existing,
      ...sanitized,
      id: existing.id || sanitized.orderId || sanitized.id || docId.replace(/^order-/i, ""),
      orderId: sanitized.orderId || existing.orderId || docId.replace(/^order-/i, ""),
      ticketCode: sanitized.ticketCode || existing.ticketCode || sanitized.qrCode || existing.qrCode || "",
      qrCode: sanitized.qrCode || existing.qrCode || sanitized.ticketCode || existing.ticketCode || "",
      buyerName:
        sanitized.buyerName ||
        sanitized.passholderName ||
        sanitized.senderName ||
        sanitized.customerName ||
        existing.buyerName ||
        existing.customerName ||
        "Verified VIP Guest",
      buyerEmail:
        sanitized.buyerEmail ||
        sanitized.userEmail ||
        sanitized.customerEmail ||
        existing.buyerEmail ||
        existing.customerEmail ||
        "",
      status: "approved",
      isApproved: true,
      _sourceCol: existing._sourceCol || sourceCol,
    });
  };

  try {
    const [bookingsSnap, ticketOrdersSnap, storeOrdersSnap, sessionsSnap] = await Promise.all([
      getDocs(collection(db, "bookings")),
      getDocs(collection(db, "ticket_orders")),
      getDocs(collection(db, "store_orders")),
      getDocs(collection(db, "payment_sessions")),
    ]);

    bookingsSnap.forEach((d) => absorbRecord(d.id, d.data(), "bookings"));
    ticketOrdersSnap.forEach((d) => absorbRecord(d.id, d.data(), "ticket_orders"));
    storeOrdersSnap.forEach((d) => absorbRecord(d.id, d.data(), "store_orders"));
    sessionsSnap.forEach((d) => {
      const s = d.data() as PaymentSession;
      absorbRecord(
        d.id,
        {
          ...s,
          experienceTitle: s.itemTitle,
          itemName: s.itemTitle,
          buyerName: s.customerName,
          buyerEmail: s.customerEmail,
          totalAmount: s.amount,
          totalPrice: s.amount,
        },
        "payment_sessions"
      );
    });
  } catch (err) {
    console.warn("Approved visitor lookup error:", err);
  }

  return Array.from(mergedByPassOrOrder.values()).sort((a, b) => {
    const aTime =
      parseTimestampMs(a.approvedAt) || parseTimestampMs(a.updatedAt) || parseTimestampMs(a.createdAt) || 0;
    const bTime =
      parseTimestampMs(b.approvedAt) || parseTimestampMs(b.updatedAt) || parseTimestampMs(b.createdAt) || 0;
    return bTime - aTime;
  });
}



