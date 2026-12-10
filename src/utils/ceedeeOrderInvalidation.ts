/**
 * CeeDee Lamb Meet & Greet Order Invalidation Cutoff
 *
 * Every CeeDee Lamb Meet & Greet order, booking, payment session, slot hold,
 * or pass code created strictly before CEEDEE_LEGIT_ORDER_CUTOFF_MS (including
 * orders already deleted from the Admin Store) is permanently invalidated.
 * Only legitimate orders placed at or after this cutoff timestamp are valid.
 */

export const CEEDEE_LEGIT_ORDER_CUTOFF_MS = 1796886850000; // 2026-12-10T07:14:10.000Z

let liveFirestoreCutoffMs = 0;

export function setLiveCeeDeeOrderCutoffMs(ms: unknown): void {
  if (typeof ms === "number" && Number.isFinite(ms) && ms > liveFirestoreCutoffMs) {
    liveFirestoreCutoffMs = ms;
  }
}

export function getActiveCeeDeeOrderCutoffMs(): number {
  return Math.max(CEEDEE_LEGIT_ORDER_CUTOFF_MS, liveFirestoreCutoffMs);
}

export const CEEDEE_INVALIDATED_TITLE = "Order Invalidated — Prior Release Void";
export const CEEDEE_INVALIDATED_REASON =
  "This CeeDee Lamb Meet & Greet order or pass was placed prior to the current release reset and has been permanently invalidated. Only new legitimate orders placed after the reset are valid.";

const PROTECTED_CODES = new Set([
  "DAL-FAN-CARD-2026-WB01",
  "MV-VIP-2027-JW01",
  "SEA-CARD-VIP-2026-DJ08",
]);

function parseAnyTimestampMs(raw: unknown): number {
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) {
    return raw < 1e12 ? raw * 1000 : raw;
  }
  if (typeof raw === "string" && raw.trim()) {
    const trimmed = raw.trim();
    if (/^\d{10,13}$/.test(trimmed)) {
      const n = Number(trimmed);
      return n < 1e12 ? n * 1000 : n;
    }
    const parsed = Date.parse(trimmed);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  if (raw && typeof raw === "object") {
    const obj = raw as Record<string, any>;
    if (typeof obj.toMillis === "function") {
      const ms = obj.toMillis();
      if (typeof ms === "number" && Number.isFinite(ms) && ms > 0) return ms;
    }
    if (typeof obj.toDate === "function") {
      const d = obj.toDate();
      if (d instanceof Date && !isNaN(d.getTime())) return d.getTime();
    }
    if (typeof obj.seconds === "number" && Number.isFinite(obj.seconds) && obj.seconds > 0) {
      return obj.seconds * 1000;
    }
  }
  return 0;
}

/**
 * Extracts a creation epoch millisecond timestamp encoded inside deterministic
 * order/pass/session IDs such as ORD-INQ-179..., PASS-INQ-MX..., INQ-MX..., HOLD-MX...
 */
export function extractTimestampFromCodeOrId(rawId: unknown): number {
  const s = String(rawId || "").trim().toUpperCase();
  if (!s) return 0;

  // Decimal 13-digit ms inside ORD-INQ-179..., RFID-INQ-ORD-INQ-179..., ord-179...-xxxx
  const decMatch = s.match(/(?:ORD-INQ-|ORD-|ORDER-)(\d{13})/);
  if (decMatch) {
    const ms = Number(decMatch[1]);
    if (Number.isFinite(ms) && ms > 1_700_000_000_000) return ms;
  }

  // Base36 ms inside PASS-INQ-<base36>, INQ-<base36>-..., HOLD-<base36>-..., ORD-HOLD-<base36>-...
  const b36Match = s.match(/^(?:PASS-INQ-|INQ-|ORD-HOLD-|HOLD-|CDL88-)([A-Z0-9]{7,10})(?:-|$)/);
  if (b36Match) {
    const ms = parseInt(b36Match[1], 36);
    if (Number.isFinite(ms) && ms > 1_700_000_000_000 && ms < 2_200_000_000_000) {
      return ms;
    }
  }

  return 0;
}

export function extractOrderTimestampMs(record: any): number {
  if (!record || typeof record !== "object") return 0;

  const candidates = [
    record.createdAt,
    record.timestamp,
    record.submittedAt,
    record.sentConfirmedAt,
    record.partnerClickedAt,
    record.approvedAt,
    record.updatedAt,
  ];
  for (const c of candidates) {
    const ms = parseAnyTimestampMs(c);
    if (ms > 0) return ms;
  }

  const idCandidates = [
    record.orderId,
    record.id,
    record.sessionId,
    record.paymentSessionId,
    record.ticketCode,
    record.qrCode,
    record.passCode,
  ];
  for (const idVal of idCandidates) {
    const ms = extractTimestampFromCodeOrId(idVal);
    if (ms > 0) return ms;
  }

  return 0;
}

export function isProtectedNonCeeDeeRecord(record: any): boolean {
  if (!record || typeof record !== "object") return false;
  if (
    record.isWinknocaFanCard === true ||
    record.isCommemorative === true ||
    record.isJayneWelageVip === true
  ) {
    return true;
  }

  const codes = [record.id, record.orderId, record.ticketCode, record.qrCode, record.passCode]
    .map((v) => String(v || "").trim().toUpperCase())
    .filter(Boolean);

  for (const c of codes) {
    if (
      PROTECTED_CODES.has(c) ||
      c.startsWith("ORDER-PURDY-") ||
      c.startsWith("RFID-SEA-")
    ) {
      return true;
    }
  }

  const text = [
    record.buyerName,
    record.senderName,
    record.buyerEmail,
    record.userEmail,
    record.experienceTitle,
    record.gameName,
    record.itemName,
    record.itemTitle,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  if (
    text.includes("winknoca") ||
    text.includes("jayne welage") ||
    text.includes("jayne_welage") ||
    text.includes("dena johnston") ||
    text.includes("brock purdy") ||
    text.includes("seattle seahawks")
  ) {
    return true;
  }

  return false;
}

export function isCeeDeeMeetGreetRecord(record: any): boolean {
  if (!record || typeof record !== "object") return false;
  if (isProtectedNonCeeDeeRecord(record)) return false;

  const text = [
    record.id,
    record.orderId,
    record.sessionId,
    record.paymentSessionId,
    record.experienceId,
    record.gameId,
    record.type,
    record.itemTitle,
    record.itemName,
    record.experienceTitle,
    record.gameName,
    record.eventTitle,
    record.securitySignature,
    record.favoritePlayer,
    record.player,
    record.seatDetails,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  if (
    text.includes("ceedee") ||
    text.includes("ceedée") ||
    text.includes("exp-ceedee-public") ||
    text.includes("ceedee_public_meet_greet") ||
    text.includes("ceedee_slot_hold") ||
    text.includes("cdl88-") ||
    text.includes("public meet & greet")
  ) {
    return true;
  }

  // Dedicated CeeDee pay-later slot hold prefix
  const ids = [record.id, record.orderId, record.sessionId]
    .map((v) => String(v || "").trim().toUpperCase())
    .filter(Boolean);
  if (ids.some((id) => id.startsWith("HOLD-") || id.startsWith("ORD-HOLD-"))) {
    return true;
  }

  return false;
}

export function isOrderInvalidated(record: any): boolean {
  if (!record || typeof record !== "object") return false;
  if (isProtectedNonCeeDeeRecord(record)) return false;

  const status = String(record.status || "").trim().toLowerCase();
  const orderStatus = String(record.orderStatus || "").trim().toUpperCase();
  if (
    record.invalidated === true ||
    status === "invalidated" ||
    orderStatus.includes("INVALIDATED")
  ) {
    return true;
  }

  if (isCeeDeeMeetGreetRecord(record)) {
    const ts = extractOrderTimestampMs(record);
    if (ts > 0 && ts < getActiveCeeDeeOrderCutoffMs()) {
      return true;
    }
  }

  return false;
}

export function sanitizeOrderRecordForInvalidation<T extends Record<string, any>>(record: T): T {
  if (!record || typeof record !== "object") return record;
  if (!isOrderInvalidated(record)) return record;

  return {
    ...record,
    status: "invalidated",
    invalidated: true,
    isApproved: false,
    requiresReceiptReupload: false,
    adminPaymentDetails: null,
    ticketCode: "",
    qrCode: "",
    passCode: "",
    orderStatus: "INVALIDATED · PRE-RESET ORDER VOID",
    approvalStatus: "ORDER INVALIDATED · NO LONGER VALID",
    rejectReason: record.rejectReason || CEEDEE_INVALIDATED_REASON,
    rejectionReason: record.rejectionReason || CEEDEE_INVALIDATED_REASON,
    invalidatedAt: record.invalidatedAt || getActiveCeeDeeOrderCutoffMs(),
  };
}

/**
 * When a customer searches a previously issued CeeDee / Meet & Greet order ID,
 * session ID, hold ID, or pass/QR code that was already deleted from the store
 * (so no document exists in Firestore) AND its embedded timestamp precedes the
 * current cutoff, returns an explicit invalidated record for display in Ticket Check.
 */
export function buildInvalidatedDeletedOrderMatch(rawQuery: string): Record<string, any> | null {
  const clean = String(rawQuery || "").trim();
  if (!clean) return null;
  const upper = clean.toUpperCase();

  if (PROTECTED_CODES.has(upper) || upper.startsWith("ORDER-PURDY-") || upper.startsWith("RFID-SEA-")) {
    return null;
  }

  const looksLikeOrderOrPassCode =
    /^(?:ORD-INQ-|PASS-INQ-|RFID-INQ-|INQ-|HOLD-|ORD-HOLD-|CDL88-)/.test(upper);

  if (!looksLikeOrderOrPassCode) return null;

  const embeddedTs = extractTimestampFromCodeOrId(upper);
  const cutoff = getActiveCeeDeeOrderCutoffMs();
  const isDeletedLegacyCdl = upper.startsWith("CDL88-") && embeddedTs === 0;

  if ((embeddedTs > 0 && embeddedTs < cutoff) || isDeletedLegacyCdl) {
    return {
      id: clean,
      orderId: clean,
      experienceTitle: "CeeDee Lamb Public Meet & Greet — Prior Order",
      gameName: "CeeDee Lamb Public Meet & Greet · December 26th",
      stadium: "AT&T Stadium",
      city: "Arlington, Texas",
      date: "December 26th",
      tier: "INVALIDATED ORDER",
      buyerName: "Prior Order Record",
      status: "invalidated",
      invalidated: true,
      isApproved: false,
      ticketCode: "",
      qrCode: "",
      passCode: "",
      orderStatus: "INVALIDATED · DELETED / PRE-RESET ORDER",
      approvalStatus: "ORDER INVALIDATED · NO LONGER VALID",
      rejectReason: CEEDEE_INVALIDATED_REASON,
      rejectionReason: CEEDEE_INVALIDATED_REASON,
      createdAt: embeddedTs > 0 ? new Date(embeddedTs).toISOString() : undefined,
      invalidatedAt: cutoff,
    };
  }

  return null;
}
