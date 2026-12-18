import { collection, doc, getDoc, getDocs, query, setDoc, where } from "firebase/firestore";
import { db, safeSetDoc } from "../lib/firebase";
import {
  ALBERTO_CEEDEE_EVENT_DEFAULTS,
  CeeDeeVipEventConfig,
  CeeDeeVipSinglePass,
  generateUniqueCeeDeeTicketCode,
} from "./ceedeeVipTicketExport";
import { isCeeDeeMeetGreetRecord } from "./ceedeeOrderInvalidation";

export interface MatchedDocRef {
  col: "bookings" | "store_orders" | "ticket_orders" | "customer_inquiries";
  docId: string;
}

const TARGET_COLLECTIONS: Array<MatchedDocRef["col"]> = [
  "bookings",
  "store_orders",
  "ticket_orders",
  "customer_inquiries",
];

/**
 * Finds all Firestore documents linked to an order/booking/inquiry across
 * bookings, store_orders, ticket_orders, and customer_inquiries.
 */
export async function findLinkedOrderDocs(item: any): Promise<MatchedDocRef[]> {
  const map = new Map<string, MatchedDocRef>();
  const addRef = (col: MatchedDocRef["col"], docId?: string) => {
    const clean = String(docId || "").trim();
    if (!clean) return;
    map.set(`${col}::${clean}`, { col, docId: clean });
  };

  if (Array.isArray(item?._sourceDocs)) {
    for (const src of item._sourceDocs) {
      if (src?.col && src?.docId && TARGET_COLLECTIONS.includes(src.col)) {
        addRef(src.col, src.docId);
      }
    }
  }

  const rawIds = [item?.id, item?._docId, item?.orderId, item?.bookingId]
    .map((v) => String(v || "").trim())
    .filter(Boolean);

  const baseIds = new Set<string>();
  for (const r of rawIds) {
    baseIds.add(r);
    if (r.startsWith("order-")) {
      baseIds.add(r.slice("order-".length));
    } else {
      addRef("store_orders", `order-${r}`);
    }
  }

  for (const baseId of baseIds) {
    for (const col of TARGET_COLLECTIONS) {
      addRef(col, baseId);
    }
    addRef("store_orders", `order-${baseId}`);
  }

  // Query store_orders, ticket_orders, customer_inquiries where orderId == baseId
  for (const baseId of baseIds) {
    for (const col of ["store_orders", "ticket_orders", "customer_inquiries"] as const) {
      try {
        const snap = await getDocs(query(collection(db, col), where("orderId", "==", baseId)));
        snap.forEach((d) => addRef(col, d.id));
      } catch {
        // Ignore query error and rely on deterministic IDs
      }
    }
  }

  // Also query all 4 collections by paymentSessionId / sessionId so Control Room approvals
  // always reach checkout bookings even if orderId on the session wasn't identical.
  const sessionIds = new Set<string>(
    [item?.paymentSessionId, item?.sessionId]
      .map((v) => String(v || "").trim())
      .filter(Boolean)
  );
  for (const sid of sessionIds) {
    for (const col of TARGET_COLLECTIONS) {
      try {
        const psSnap = await getDocs(query(collection(db, col), where("paymentSessionId", "==", sid)));
        psSnap.forEach((d) => addRef(col, d.id));
      } catch {}
      try {
        const sSnap = await getDocs(query(collection(db, col), where("sessionId", "==", sid)));
        sSnap.forEach((d) => addRef(col, d.id));
      } catch {}
    }
  }

  return Array.from(map.values());
}

async function updateExistingOrKnownDocs(
  refs: MatchedDocRef[],
  buildPayload: (col: MatchedDocRef["col"]) => Record<string, any>
) {
  // Always update primary bookings / ticket_orders / customer_inquiries if they exist or match primary id,
  // and merge into any discovered _sourceDocs or queried docs without creating orphan ghost records.
  await Promise.all(
    refs.map(async ({ col, docId }) => {
      try {
        const snap = await getDocs(query(collection(db, col), where("__name__", "==", docId)));
        if (!snap.empty) {
          await safeSetDoc(doc(db, col, docId), buildPayload(col), { merge: true });
        }
      } catch {
        // Fallback: try direct merge write for known primary collections when __name__ check isn't needed
        try {
          await setDoc(doc(db, col, docId), buildPayload(col), { merge: true });
        } catch {
          // Ignore non-existent or restricted docs
        }
      }
    })
  );
}

export async function syncApproveOrder(params: {
  item: any;
  issuedCode?: string;
  reviewedBy?: string;
  approvalNote?: string;
}) {
  const { item, issuedCode, reviewedBy = "NFL Gridiron Box Office Admin", approvalNote } = params;
  const baseId = String(item?.orderId || item?.id || "PASS").trim();
  const isCeeDee = isCeeDeeMeetGreetRecord(item);
  const finalCode =
    issuedCode ||
    item?.ticketCode ||
    item?.qrCode ||
    (isCeeDee
      ? generateUniqueCeeDeeTicketCode()
      : `NFL-PASS-${baseId.slice(-6).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`);
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  const attendee = item?.senderName || item?.buyerName || item?.userName || item?.customerName || "Valued Fan";
  const subject = item?.favoritePlayer
    ? `${item.favoritePlayer} Experience Inquiry`
    : item?.experienceTitle || item?.itemName || item?.gameName || item?.itemTitle || "NFL Gridiron Experience";
  const defaultApprovalMessage =
    approvalNote ||
    `Yes — payment has been received and confirmed for ${attendee} (${subject}). Your official Ticket ID is ${finalCode}. Click "Download Pass" at the top of the website and enter your email, name, or Ticket ID to download your ticket.`;

  const refs = await findLinkedOrderDocs(item);

  await updateExistingOrKnownDocs(refs, (col) => ({
    status: col === "ticket_orders" ? "confirmed" : "approved",
    orderStatus: "APPROVED · PASS ISSUED",
    approvalStatus: "PAYMENT RECEIVED & APPROVED BY BOX OFFICE",
    isApproved: true,
    paymentReceivedConfirmed: true,
    paymentReceivedAt: nowIso,
    requiresReceiptReupload: false,
    rejectReason: "",
    rejectionReason: "",
    ticketCode: finalCode,
    qrCode: finalCode,
    passCode: finalCode,
    approvedAt: nowIso,
    reviewedAt: nowIso,
    reviewedBy,
    approvedBy: reviewedBy,
    notificationStatus: item?.notificationStatus === "sent" ? "sent" : "ready_to_notify",
    approvalNotificationMessage: defaultApprovalMessage,
    updatedAt: nowIso,
  }));

  // Also mark any linked payment_sessions document completed so Control Room stays 100% synced
  const candidateSessionIds = new Set<string>();
  const directSessIds = [item?.paymentSessionId, item?.sessionId]
    .map((v) => String(v || "").trim())
    .filter(Boolean);
  for (const sid of directSessIds) {
    candidateSessionIds.add(sid);
  }
  if (baseId.startsWith("ORD-APPLE-")) {
    candidateSessionIds.add(baseId.slice("ORD-APPLE-".length));
  } else if (/^(PAY-|INQ-|CDL88-|APPLE-|JWVIP-|MERCH-|TKT-)/.test(baseId)) {
    candidateSessionIds.add(baseId);
  }

  await Promise.all(
    Array.from(candidateSessionIds).map(async (sid) => {
      try {
        const snap = await getDocs(query(collection(db, "payment_sessions"), where("__name__", "==", sid)));
        if (!snap.empty) {
          await safeSetDoc(
            doc(db, "payment_sessions", sid),
            {
              status: "completed",
              paymentReceivedConfirmed: true,
              paymentReceivedAt: nowMs,
              ticketCode: finalCode,
              approvedAt: nowMs,
              approvedBy: reviewedBy,
              updatedAt: nowMs,
            },
            { merge: true }
          );
        }
      } catch {
        // ignore if missing
      }
    })
  );

  return { finalCode, approvedAt: nowIso, approvalNotificationMessage: defaultApprovalMessage };
}

/**
 * One-click approval directly from the Control Room Live Payment Dispatcher.
 * Marks payment_sessions as completed AND updates/creates a verified bookings + linked records
 * so the customer receives their pass live on screen and in the Ticket Check Portal.
 */
export async function approveControlRoomSession(params: {
  session: any;
  issuedCode?: string;
  reviewedBy?: string;
}) {
  const { session, issuedCode, reviewedBy = "Control Room Admin" } = params;
  const sessionId = String(session?.id || "").trim();

  // Discover any pre-existing linked order/booking doc created at checkout time
  const discoveredRefs = await findLinkedOrderDocs({
    id: session?.orderId,
    orderId: session?.orderId,
    paymentSessionId: sessionId,
    sessionId,
  });
  let existingBookingDoc: any = null;
  let existingBookingId = "";
  for (const ref of discoveredRefs) {
    if (ref.col === "bookings") {
      try {
        const snap = await getDoc(doc(db, "bookings", ref.docId));
        if (snap.exists()) {
          existingBookingDoc = snap.data();
          existingBookingId = ref.docId;
          break;
        }
      } catch {}
    }
  }

  const orderId = String(
    existingBookingId ||
      session?.orderId ||
      (sessionId.startsWith("ORD-") ? sessionId : `ORD-APPLE-${sessionId}`)
  ).trim();

  const isCeeDee = isCeeDeeMeetGreetRecord(existingBookingDoc || session);
  const finalCode =
    issuedCode ||
    existingBookingDoc?.ticketCode ||
    existingBookingDoc?.qrCode ||
    session?.ticketCode ||
    (isCeeDee
      ? generateUniqueCeeDeeTicketCode()
      : `NFL-PASS-${orderId.slice(-6).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`);
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  const buyerName = String(existingBookingDoc?.buyerName || existingBookingDoc?.senderName || session?.customerName || "Valued Fan").trim();
  const buyerEmail = String(existingBookingDoc?.buyerEmail || existingBookingDoc?.userEmail || session?.customerEmail || "").trim();
  const buyerPhone = String(existingBookingDoc?.buyerPhone || session?.customerPhone || "").trim();
  const title = String(existingBookingDoc?.experienceTitle || session?.itemTitle || "NFL Gridiron Experience").trim();
  const venue = String(existingBookingDoc?.stadium || session?.venue || (title.toLowerCase().includes("ceedee") ? "AT&T Stadium · Arlington, Texas" : "NFL Gridiron Stadium")).trim();
  const amount = Number(existingBookingDoc?.totalPrice ?? session?.amount ?? 100);
  const hasJersey =
    Boolean(existingBookingDoc?.signedJerseyIncluded) ||
    Boolean(session?.signedJerseyIncluded) ||
    /signed\s*(#88\s*)?jersey/i.test(title) ||
    amount >= 350;
  const qty = Math.max(1, Math.min(4, Number(existingBookingDoc?.quantity || existingBookingDoc?.guestsCount || session?.quantity || 1) || 1));

  // 1. Update payment_sessions directly with confirmation + Download Pass buyer instructions message
  if (sessionId) {
    const existingMessages = Array.isArray(session?.messages) ? session.messages : [];
    const hasReceiptMsg = existingMessages.some((m: any) =>
      String(m?.subject || "").toLowerCase().includes("payment received")
    );
    const confirmationMessage = {
      id: `msg-paid-${nowMs}`,
      sender: "admin",
      senderName: "NFL Gridiron Box Office",
      subject: "Payment Has Been Received — Download Your Pass",
      body: `Yes — your payment has been received! Click "Download Pass" at the top of the website (or inside this window) and enter Ticket ID ${finalCode}${buyerEmail ? ` or your email (${buyerEmail})` : ""} to download your official ticket.`,
      createdAt: nowMs,
      readByCustomer: false,
    };

    await safeSetDoc(
      doc(db, "payment_sessions", sessionId),
      {
        orderId,
        status: "completed",
        paymentReceivedConfirmed: true,
        paymentReceivedAt: nowMs,
        ticketCode: finalCode,
        approvedAt: nowMs,
        approvedBy: reviewedBy,
        updatedAt: nowMs,
        ...(!hasReceiptMsg ? { messages: [...existingMessages, confirmationMessage] } : {}),
      },
      { merge: true }
    );
  }

  // 2. Ensure bookings record exists & is approved (merge existing metadata cleanly when present)
  await safeSetDoc(
    doc(db, "bookings", orderId),
    existingBookingDoc
      ? {
          paymentSessionId: sessionId || existingBookingDoc.paymentSessionId || orderId,
          sessionId: sessionId || existingBookingDoc.sessionId || orderId,
          ticketCode: finalCode,
          qrCode: finalCode,
          passCode: finalCode,
          status: "approved",
          paymentReceivedConfirmed: true,
          paymentReceivedAt: nowIso,
          ...(existingBookingDoc.inquiryStatus ? { inquiryStatus: "approved" } : {}),
          ...(existingBookingDoc.playerDetailsStatus ? { playerDetailsStatus: "confirmed" } : {}),
          orderStatus: "APPROVED · PASS ISSUED",
          approvalStatus: "PAYMENT RECEIVED & CONFIRMED BY BOX OFFICE · PASS ISSUED",
          isApproved: true,
          approvedAt: nowIso,
          reviewedAt: nowIso,
          reviewedBy,
          approvedBy: reviewedBy,
          updatedAt: nowIso,
        }
      : {
          id: orderId,
          orderId,
          bookingId: orderId,
          paymentSessionId: sessionId || orderId,
          sessionId: sessionId || orderId,
          ticketCode: finalCode,
          qrCode: finalCode,
          passCode: finalCode,
          experienceTitle: title,
          itemName: title,
          gameName: title,
          stadium: venue,
          venue,
          date: isCeeDee ? ALBERTO_CEEDEE_EVENT_DEFAULTS.eventDate : undefined,
          time: isCeeDee ? ALBERTO_CEEDEE_EVENT_DEFAULTS.eventTime : undefined,
          timeSlot: isCeeDee ? ALBERTO_CEEDEE_EVENT_DEFAULTS.eventTime : undefined,
          signedJerseyIncluded: hasJersey,
          isCeeDeeVip: isCeeDee,
          buyerName,
          userName: buyerName,
          senderName: buyerName,
          passholderName: buyerName,
          buyerEmail,
          userEmail: buyerEmail,
          email: buyerEmail,
          buyerPhone: buyerPhone || buyerEmail,
          guestsCount: qty,
          quantity: qty,
          unitPrice: amount / qty,
          price: amount,
          totalPrice: amount,
          totalAmount: amount,
          dueToday: amount,
          paymentMethod: session?.paymentMethod || "card",
          paymentRef: session?.referenceTag || "PAYMENT RECEIVED IN CONTROL ROOM",
          paymentReceivedConfirmed: true,
          paymentReceivedAt: nowIso,
          status: "approved",
          orderStatus: "APPROVED · PASS ISSUED",
          approvalStatus: "PAYMENT RECEIVED & CONFIRMED BY BOX OFFICE · PASS ISSUED",
          isApproved: true,
          approvedAt: nowIso,
          reviewedAt: nowIso,
          reviewedBy,
          approvedBy: reviewedBy,
          createdAt: nowIso,
          updatedAt: nowIso,
        },
    { merge: true }
  );

  // 3. Also ensure a ticket_orders mirror exists so lookup by email/name/Ticket ID finds it cleanly
  await safeSetDoc(
    doc(db, "ticket_orders", orderId),
    {
      id: orderId,
      orderId,
      paymentSessionId: sessionId || orderId,
      sessionId: sessionId || orderId,
      ticketCode: finalCode,
      qrCode: finalCode,
      passCode: finalCode,
      experienceTitle: title,
      itemName: title,
      gameName: title,
      stadium: venue,
      venue,
      ...(isCeeDee
        ? {
            date: ALBERTO_CEEDEE_EVENT_DEFAULTS.eventDate,
            time: ALBERTO_CEEDEE_EVENT_DEFAULTS.eventTime,
            timeSlot: ALBERTO_CEEDEE_EVENT_DEFAULTS.eventTime,
            isCeeDeeVip: true,
            signedJerseyIncluded: hasJersey,
          }
        : {}),
      buyerName,
      senderName: buyerName,
      passholderName: buyerName,
      buyerEmail,
      userEmail: buyerEmail,
      guestsCount: qty,
      quantity: qty,
      totalPrice: amount,
      totalAmount: amount,
      paymentReceivedConfirmed: true,
      paymentReceivedAt: nowIso,
      status: "confirmed",
      orderStatus: "APPROVED · PASS ISSUED",
      approvalStatus: "PAYMENT RECEIVED & CONFIRMED BY BOX OFFICE",
      isApproved: true,
      approvedAt: nowIso,
      reviewedBy,
      approvedBy: reviewedBy,
      updatedAt: nowIso,
    },
    { merge: true }
  );

  // 4. Sync all matching linked records across store_orders / ticket_orders / customer_inquiries / bookings
  const syncRes = await syncApproveOrder({
    item: {
      id: orderId,
      orderId,
      paymentSessionId: sessionId,
      sessionId,
      _sourceDocs: discoveredRefs,
      customerName: buyerName,
      buyerName,
      buyerEmail,
      userEmail: buyerEmail,
      experienceTitle: title,
      itemTitle: title,
      ticketCode: finalCode,
    },
    issuedCode: finalCode,
    reviewedBy,
  });

  return syncRes;
}

export interface CreateCeeDeeVipTicketParams {
  buyerName: string;
  buyerEmail?: string;
  tier: "standard" | "jersey";
  quantity: number;
  amountUsd?: number;
  eventTitle?: string;
  eventName?: string;
  eventDate?: string;
  eventTime?: string;
  venue?: string;
  admitLabel?: string;
  customNote?: string;
  reviewedBy?: string;
  linkedSessionId?: string;
  ticketCodeOverride?: string;
}

/**
 * Issues a brand-new CeeDee Lamb Public Meet & Greet VIP Ticket (horizontal Navy & Metallic Silver design)
 * directly from the Admin Control Room after payment is received (e.g. via Selar).
 */
export async function createAndApproveCeeDeeVipOrder(params: CreateCeeDeeVipTicketParams) {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const qty = Math.max(1, Math.min(4, Math.round(Number(params.quantity) || 1)));
  const isJersey = params.tier === "jersey";
  const unitUsd = isJersey ? 350 : 100;
  const totalAmount = Number.isFinite(Number(params.amountUsd)) && Number(params.amountUsd) > 0
    ? Number(params.amountUsd)
    : unitUsd * qty;

  const cleanName = params.buyerName.trim() || "Verified VIP Guest";
  const cleanEmail = (params.buyerEmail || "").trim();
  const reviewedBy = (params.reviewedBy || "NFL Gridiron Box Office Admin").trim();

  const primaryCode = (params.ticketCodeOverride || "").trim().toUpperCase() || generateUniqueCeeDeeTicketCode();
  const admission = isJersey ? "VIP ACCESS · #88 JERSEY" : "VIP ACCESS";
  const eventTitle = (params.eventTitle || ALBERTO_CEEDEE_EVENT_DEFAULTS.eventTitle).trim();
  const eventName = (
    params.eventName ||
    (isJersey
      ? "An Exclusive Evening with CeeDee Lamb + Signed #88 Jersey"
      : ALBERTO_CEEDEE_EVENT_DEFAULTS.eventName)
  ).trim();
  const eventDate = (params.eventDate || ALBERTO_CEEDEE_EVENT_DEFAULTS.eventDate).trim();
  const eventTime = (params.eventTime || ALBERTO_CEEDEE_EVENT_DEFAULTS.eventTime).trim();
  const venue = (params.venue || ALBERTO_CEEDEE_EVENT_DEFAULTS.venue).trim();
  const admitLabel = (params.admitLabel || "ADMIT ONE").trim();
  const customNote = (params.customNote || "").trim();

  const origin =
    typeof window !== "undefined" && window.location.origin
      ? window.location.origin
      : "https://www.nflgridiron.company";

  const config: CeeDeeVipEventConfig = {
    customerName: cleanName,
    customerEmail: cleanEmail,
    eventTitle,
    eventName,
    eventDate,
    eventTime,
    venue,
    admission,
    admitLabel,
    customNote,
  };

  const passes: CeeDeeVipSinglePass[] = Array.from({ length: qty }, (_, idx) => {
    const ticketId = qty === 1 ? primaryCode : `${primaryCode}-${String(idx + 1).padStart(2, "0")}`;
    return {
      ticketId,
      passNumber: idx + 1,
      totalPasses: qty,
      seatLabel: `VIP Club Level · Pass ${idx + 1} of ${qty}`,
      verifyUrl: `${origin}/?verifyTicket=${encodeURIComponent(ticketId)}`,
    };
  });

  const experienceTitle = `${eventName} · ${admission}`;
  const approvalMsg = `Yes — your payment has been received and confirmed! Click "Download Pass" at the top of the website and enter Ticket ID ${primaryCode}${cleanEmail ? ` or your email (${cleanEmail})` : ""} to download your official ticket.`;

  const baseRecord: Record<string, any> = {
    id: primaryCode,
    orderId: primaryCode,
    refCode: primaryCode,
    ticketCode: primaryCode,
    qrCode: primaryCode,
    passCode: primaryCode,
    ...(params.linkedSessionId ? { paymentSessionId: params.linkedSessionId, sessionId: params.linkedSessionId } : {}),
    experienceId: "exp-ceedee-public-meet-greet",
    experienceTitle,
    itemName: experienceTitle,
    itemTitle: experienceTitle,
    gameName: eventName,
    homeTeam: "Dallas Cowboys",
    awayTeam: "CeeDee Lamb #88",
    favoritePlayer: "CeeDee Lamb",
    teamId: "DAL",
    date: eventDate,
    time: eventTime,
    timeSlot: eventTime,
    stadium: "AT&T Stadium · Club Level",
    city: "Arlington, TX",
    venue,
    tier: admission,
    seatDetails: passes.map((p) => p.seatLabel).join(" / "),
    signedJerseyIncluded: isJersey,
    isCeeDeeVip: true,
    customEventConfig: config,
    passesSummary: passes,
    buyerName: cleanName,
    userName: cleanName,
    senderName: cleanName,
    passholderName: cleanName,
    customerName: cleanName,
    buyerEmail: cleanEmail,
    userEmail: cleanEmail,
    email: cleanEmail,
    customerEmail: cleanEmail,
    guestsCount: qty,
    quantity: qty,
    unitPrice: unitUsd,
    price: totalAmount,
    totalPrice: totalAmount,
    totalAmount,
    dueToday: totalAmount,
    paymentMethod: "card",
    paymentRef: `SELAR-CONFIRMED-${primaryCode}`,
    paymentReceivedConfirmed: true,
    paymentReceivedAt: nowIso,
    status: "approved",
    isApproved: true,
    orderStatus: "APPROVED · PASS ISSUED",
    approvalStatus: "PAYMENT RECEIVED & CONFIRMED BY BOX OFFICE · PASS ISSUED",
    approvalNotificationMessage: approvalMsg,
    approvedAt: nowIso,
    reviewedAt: nowIso,
    reviewedBy,
    approvedBy: reviewedBy,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await Promise.all([
    safeSetDoc(doc(db, "bookings", primaryCode), baseRecord, { merge: true }),
    safeSetDoc(
      doc(db, "ticket_orders", primaryCode),
      { ...baseRecord, status: "confirmed" },
      { merge: true }
    ),
    ...(params.linkedSessionId
      ? [
          safeSetDoc(
            doc(db, "payment_sessions", params.linkedSessionId),
            {
              orderId: primaryCode,
              status: "completed",
              paymentReceivedConfirmed: true,
              paymentReceivedAt: nowMs,
              ticketCode: primaryCode,
              customerName: cleanName,
              customerEmail: cleanEmail,
              itemTitle: experienceTitle,
              amount: totalAmount,
              quantity: qty,
              signedJerseyIncluded: isJersey,
              isCeeDeeVip: true,
              customEventConfig: config,
              approvedAt: nowMs,
              approvedBy: reviewedBy,
              updatedAt: nowMs,
            },
            { merge: true }
          ),
        ]
      : []),
  ]);

  return {
    orderId: primaryCode,
    ticketCode: primaryCode,
    config,
    passes,
    orderRecord: baseRecord,
    approvalMessage: approvalMsg,
  };
}

export const MAYRA_RAMIREZ_SESSION_ID = "PAY-CD-MAYRA-2TIX";
export const MAYRA_RAMIREZ_ORDER_ID = "DAL-CD88-VIP-2026-MR";
export const MAYRA_RAMIREZ_EMAIL = "ocana.mayra@yahoo.com";

const MAYRA_CREATED_MS = 1797459600000; // 2026-12-16T22:20:00.000Z
const MAYRA_CREATED_ISO = new Date(MAYRA_CREATED_MS).toISOString();

export const MAYRA_RAMIREZ_PASSES: CeeDeeVipSinglePass[] = [
  {
    ticketId: "DAL-CD88-VIP-2026-MR-01",
    passNumber: 1,
    totalPasses: 2,
    seatLabel: "VIP Club Level · Pass 1 of 2",
  },
  {
    ticketId: "DAL-CD88-VIP-2026-MR-02",
    passNumber: 2,
    totalPasses: 2,
    seatLabel: "VIP Club Level · Pass 2 of 2",
  },
];

export const MAYRA_RAMIREZ_CONFIG: CeeDeeVipEventConfig = {
  ...ALBERTO_CEEDEE_EVENT_DEFAULTS,
  customerName: "Mayra Ramirez",
  customerEmail: MAYRA_RAMIREZ_EMAIL,
  eventTitle: ALBERTO_CEEDEE_EVENT_DEFAULTS.eventTitle,
  eventName: ALBERTO_CEEDEE_EVENT_DEFAULTS.eventName,
  admission: "VIP ACCESS",
  admitLabel: "ADMIT ONE",
  customNote: "",
};

export const MAYRA_RAMIREZ_ORDER_RECORD: Record<string, any> = {
  id: MAYRA_RAMIREZ_ORDER_ID,
  orderId: MAYRA_RAMIREZ_ORDER_ID,
  refCode: MAYRA_RAMIREZ_ORDER_ID,
  ticketCode: MAYRA_RAMIREZ_ORDER_ID,
  qrCode: MAYRA_RAMIREZ_ORDER_ID,
  passCode: MAYRA_RAMIREZ_ORDER_ID,
  paymentSessionId: MAYRA_RAMIREZ_SESSION_ID,
  sessionId: MAYRA_RAMIREZ_SESSION_ID,
  experienceId: "exp-ceedee-public-meet-greet",
  experienceTitle: "An Exclusive Evening with CeeDee Lamb · VIP ACCESS (2 Tickets)",
  itemName: "CeeDee Lamb Public Meet & Greet · VIP Access (2 Tickets)",
  itemTitle: "CeeDee Lamb Public Meet & Greet · VIP Access (2 Tickets)",
  gameName: ALBERTO_CEEDEE_EVENT_DEFAULTS.eventName,
  homeTeam: "Dallas Cowboys",
  awayTeam: "CeeDee Lamb #88",
  favoritePlayer: "CeeDee Lamb",
  teamId: "DAL",
  date: ALBERTO_CEEDEE_EVENT_DEFAULTS.eventDate,
  time: ALBERTO_CEEDEE_EVENT_DEFAULTS.eventTime,
  timeSlot: ALBERTO_CEEDEE_EVENT_DEFAULTS.eventTime,
  stadium: "AT&T Stadium · Club Level",
  city: "Arlington, TX",
  venue: ALBERTO_CEEDEE_EVENT_DEFAULTS.venue,
  tier: "VIP ACCESS",
  seatDetails: "VIP Club Level · Pass 1 of 2 / VIP Club Level · Pass 2 of 2",
  signedJerseyIncluded: false,
  isCeeDeeVip: true,
  customEventConfig: MAYRA_RAMIREZ_CONFIG,
  passesSummary: MAYRA_RAMIREZ_PASSES,
  buyerName: "Mayra Ramirez",
  userName: "Mayra Ramirez",
  senderName: "Mayra Ramirez",
  passholderName: "Mayra Ramirez",
  customerName: "Mayra Ramirez",
  buyerEmail: MAYRA_RAMIREZ_EMAIL,
  userEmail: MAYRA_RAMIREZ_EMAIL,
  email: MAYRA_RAMIREZ_EMAIL,
  customerEmail: MAYRA_RAMIREZ_EMAIL,
  guestsCount: 2,
  quantity: 2,
  unitPrice: 100,
  price: 200,
  totalPrice: 200,
  totalAmount: 200,
  dueToday: 200,
  paymentMethod: "card",
  paymentRef: "SELAR-CARD-MAYRA-2TIX",
  paymentReceivedConfirmed: true,
  paymentReceivedAt: MAYRA_CREATED_ISO,
  status: "approved",
  isApproved: true,
  orderStatus: "APPROVED · 2 PASSES ISSUED",
  approvalStatus: "PAYMENT RECEIVED & CONFIRMED BY BOX OFFICE · 2 PASSES ISSUED",
  approvalNotificationMessage:
    'Yes — your payment for 2 CeeDee Lamb VIP tickets has been received! Click "Download Pass" at the top of the website and enter ocana.mayra@yahoo.com or DAL-CD88-VIP-2026-MR to download both tickets.',
  approvedAt: MAYRA_CREATED_ISO,
  reviewedAt: MAYRA_CREATED_ISO,
  reviewedBy: "NFL Gridiron Box Office Admin",
  approvedBy: "NFL Gridiron Box Office Admin",
  createdAt: MAYRA_CREATED_ISO,
  updatedAt: MAYRA_CREATED_ISO,
};

let mayraSyncPromise: Promise<void> | null = null;
const MAYRA_LOCAL_SYNC_FLAG = "nfl_mayra_ramirez_2tix_synced_v1";

/**
 * Ensures Mayra Ramirez's 2-ticket CeeDee Lamb payment session and VIP order records
 * exist in Firestore (runs idempotently at most once per browser/session).
 */
export async function ensureMayraRamirezOrderSynced(force = false): Promise<void> {
  if (!force) {
    try {
      if (typeof window !== "undefined" && localStorage.getItem(MAYRA_LOCAL_SYNC_FLAG) === "1") {
        return;
      }
    } catch {}
  }

  if (mayraSyncPromise && !force) return mayraSyncPromise;

  mayraSyncPromise = (async () => {
    try {
      const psRef = doc(db, "payment_sessions", MAYRA_RAMIREZ_SESSION_ID);
      const bkRef = doc(db, "bookings", MAYRA_RAMIREZ_ORDER_ID);
      const [psSnap, bkSnap] = await Promise.all([getDoc(psRef), getDoc(bkRef)]);

      if (!psSnap.exists()) {
        await safeSetDoc(
          psRef,
          {
            id: MAYRA_RAMIREZ_SESSION_ID,
            orderId: MAYRA_RAMIREZ_ORDER_ID,
            customerName: "Mayra Ramirez",
            customerEmail: MAYRA_RAMIREZ_EMAIL,
            itemType: "ticket",
            itemTitle: "CeeDee Lamb Public Meet & Greet · VIP Access (2 Tickets)",
            venue: ALBERTO_CEEDEE_EVENT_DEFAULTS.venue,
            amount: 200,
            quantity: 2,
            paymentMethod: "card",
            status: "completed",
            customerConfirmedSent: true,
            sentConfirmedAt: MAYRA_CREATED_MS,
            paymentReceivedConfirmed: true,
            paymentReceivedAt: MAYRA_CREATED_MS,
            ticketCode: MAYRA_RAMIREZ_ORDER_ID,
            referenceTag: "SELAR-CARD-MAYRA-2TIX",
            isCeeDeeVip: true,
            signedJerseyIncluded: false,
            customEventConfig: MAYRA_RAMIREZ_CONFIG,
            passesSummary: MAYRA_RAMIREZ_PASSES,
            approvedAt: MAYRA_CREATED_MS,
            approvedBy: "NFL Gridiron Box Office Admin",
            lastAdminMessageAt: MAYRA_CREATED_MS,
            createdAt: MAYRA_CREATED_MS,
            updatedAt: MAYRA_CREATED_MS,
            messages: [
              {
                id: `msg-mayra-approved-${MAYRA_CREATED_MS}`,
                sender: "admin",
                senderName: "NFL Gridiron Box Office",
                subject: "Payment Received — Click Download Pass for Your 2 Tickets",
                body:
                  'Hi Mayra Ramirez, yes — your payment for 2 CeeDee Lamb VIP tickets has been received! Click "Download Pass" in the navigation bar at the top of the website and enter your email (ocana.mayra@yahoo.com) or Ticket ID (DAL-CD88-VIP-2026-MR) to download both passes.',
                createdAt: MAYRA_CREATED_MS,
              },
            ],
          },
          { merge: true }
        );
      }

      if (!bkSnap.exists()) {
        await Promise.all([
          safeSetDoc(bkRef, MAYRA_RAMIREZ_ORDER_RECORD, { merge: true }),
          safeSetDoc(
            doc(db, "ticket_orders", MAYRA_RAMIREZ_ORDER_ID),
            { ...MAYRA_RAMIREZ_ORDER_RECORD, status: "confirmed" },
            { merge: true }
          ),
        ]);
      }

      try {
        if (typeof window !== "undefined") {
          localStorage.setItem(MAYRA_LOCAL_SYNC_FLAG, "1");
        }
      } catch {}
    } catch (err) {
      console.warn("Could not sync Mayra Ramirez 2-ticket order:", err);
    } finally {
      mayraSyncPromise = null;
    }
  })();

  return mayraSyncPromise;
}

export const LISA_KARTY_SESSION_ID = "PAY-CD-LISA-4TIX";
export const LISA_KARTY_ORDER_ID = "DAL-CD88-VIP-2026-LK";
export const LISA_KARTY_EMAIL = "lisa_karty_garcia@yahoo.com";

const LISA_CREATED_MS = 1797462748000; // 2026-12-16T23:12:28.000Z
const LISA_CREATED_ISO = new Date(LISA_CREATED_MS).toISOString();

export const LISA_KARTY_PASSES: CeeDeeVipSinglePass[] = [
  {
    ticketId: "DAL-CD88-VIP-2026-LK-01",
    passNumber: 1,
    totalPasses: 4,
    seatLabel: "VIP Club Level · Pass 1 of 4",
  },
  {
    ticketId: "DAL-CD88-VIP-2026-LK-02",
    passNumber: 2,
    totalPasses: 4,
    seatLabel: "VIP Club Level · Pass 2 of 4",
  },
  {
    ticketId: "DAL-CD88-VIP-2026-LK-03",
    passNumber: 3,
    totalPasses: 4,
    seatLabel: "VIP Club Level · Pass 3 of 4",
  },
  {
    ticketId: "DAL-CD88-VIP-2026-LK-04",
    passNumber: 4,
    totalPasses: 4,
    seatLabel: "VIP Club Level · Pass 4 of 4",
  },
];

export const LISA_KARTY_CONFIG: CeeDeeVipEventConfig = {
  ...ALBERTO_CEEDEE_EVENT_DEFAULTS,
  customerName: "Lisa Karty",
  customerEmail: LISA_KARTY_EMAIL,
  eventTitle: ALBERTO_CEEDEE_EVENT_DEFAULTS.eventTitle,
  eventName: ALBERTO_CEEDEE_EVENT_DEFAULTS.eventName,
  admission: "VIP ACCESS",
  admitLabel: "ADMIT ONE",
  customNote: "",
};

export const LISA_KARTY_ORDER_RECORD: Record<string, any> = {
  id: LISA_KARTY_ORDER_ID,
  orderId: LISA_KARTY_ORDER_ID,
  refCode: LISA_KARTY_ORDER_ID,
  ticketCode: LISA_KARTY_ORDER_ID,
  qrCode: LISA_KARTY_ORDER_ID,
  passCode: LISA_KARTY_ORDER_ID,
  paymentSessionId: LISA_KARTY_SESSION_ID,
  sessionId: LISA_KARTY_SESSION_ID,
  userId: LISA_KARTY_EMAIL,
  itemType: "ticket",
  experienceId: "exp-ceedee-public-meet-greet",
  experienceTitle: "An Exclusive Evening with CeeDee Lamb · VIP ACCESS (4 Tickets)",
  itemName: "CeeDee Lamb Public Meet & Greet · VIP Access (4 Tickets)",
  itemTitle: "CeeDee Lamb Public Meet & Greet · VIP Access (4 Tickets)",
  gameName: ALBERTO_CEEDEE_EVENT_DEFAULTS.eventName,
  homeTeam: "Dallas Cowboys",
  awayTeam: "CeeDee Lamb #88",
  favoritePlayer: "CeeDee Lamb",
  teamId: "DAL",
  date: ALBERTO_CEEDEE_EVENT_DEFAULTS.eventDate,
  time: ALBERTO_CEEDEE_EVENT_DEFAULTS.eventTime,
  timeSlot: ALBERTO_CEEDEE_EVENT_DEFAULTS.eventTime,
  stadium: "AT&T Stadium · Club Level",
  city: "Arlington, TX",
  venue: ALBERTO_CEEDEE_EVENT_DEFAULTS.venue,
  tier: "VIP ACCESS",
  seatDetails:
    "VIP Club Level · Pass 1 of 4 / Pass 2 of 4 / Pass 3 of 4 / Pass 4 of 4",
  signedJerseyIncluded: false,
  isCeeDeeVip: true,
  customEventConfig: LISA_KARTY_CONFIG,
  passesSummary: LISA_KARTY_PASSES,
  buyerName: "Lisa Karty",
  userName: "Lisa Karty",
  senderName: "Lisa Karty",
  passholderName: "Lisa Karty",
  customerName: "Lisa Karty",
  buyerEmail: LISA_KARTY_EMAIL,
  userEmail: LISA_KARTY_EMAIL,
  email: LISA_KARTY_EMAIL,
  customerEmail: LISA_KARTY_EMAIL,
  guestsCount: 4,
  quantity: 4,
  unitPrice: 100,
  price: 400,
  totalPrice: 400,
  totalAmount: 400,
  dueToday: 400,
  paymentMethod: "card",
  paymentRef: "SELAR-CARD-LISA-4TIX",
  paymentReceivedConfirmed: true,
  paymentReceivedAt: LISA_CREATED_ISO,
  status: "approved",
  isApproved: true,
  orderStatus: "APPROVED · 4 PASSES ISSUED",
  approvalStatus: "PAYMENT RECEIVED & CONFIRMED BY BOX OFFICE · 4 PASSES ISSUED",
  approvalNotificationMessage:
    'Yes — your payment for 4 CeeDee Lamb VIP tickets has been received! Click "Download Pass" at the top of the website and enter lisa_karty_garcia@yahoo.com or DAL-CD88-VIP-2026-LK to download all 4 tickets.',
  approvedAt: LISA_CREATED_ISO,
  reviewedAt: LISA_CREATED_ISO,
  reviewedBy: "NFL Gridiron Box Office Admin",
  approvedBy: "NFL Gridiron Box Office Admin",
  timestamp: LISA_CREATED_ISO,
  createdAt: LISA_CREATED_ISO,
  updatedAt: LISA_CREATED_ISO,
};

let lisaSyncPromise: Promise<void> | null = null;
const LISA_LOCAL_SYNC_FLAG = "nfl_lisa_karty_4tix_synced_v1";

/**
 * Ensures Lisa Karty's 4-ticket CeeDee Lamb store order, bookings, and payment session
 * exist in Firestore (runs idempotently at most once per browser/session).
 */
export async function ensureLisaKartyOrderSynced(force = false): Promise<void> {
  if (!force) {
    try {
      if (typeof window !== "undefined" && localStorage.getItem(LISA_LOCAL_SYNC_FLAG) === "1") {
        return;
      }
    } catch {}
  }

  if (lisaSyncPromise && !force) return lisaSyncPromise;

  lisaSyncPromise = (async () => {
    try {
      const storeOrderDocId = `order-${LISA_KARTY_ORDER_ID}`;
      const storeRef = doc(db, "store_orders", storeOrderDocId);
      const bkRef = doc(db, "bookings", LISA_KARTY_ORDER_ID);
      const psRef = doc(db, "payment_sessions", LISA_KARTY_SESSION_ID);

      const [storeSnap, bkSnap, psSnap] = await Promise.all([
        getDoc(storeRef),
        getDoc(bkRef),
        getDoc(psRef),
      ]);

      const writes: Promise<any>[] = [];

      if (!storeSnap.exists()) {
        writes.push(safeSetDoc(storeRef, LISA_KARTY_ORDER_RECORD, { merge: true }));
      }

      if (!bkSnap.exists()) {
        writes.push(
          safeSetDoc(bkRef, LISA_KARTY_ORDER_RECORD, { merge: true }),
          safeSetDoc(
            doc(db, "ticket_orders", LISA_KARTY_ORDER_ID),
            { ...LISA_KARTY_ORDER_RECORD, status: "confirmed" },
            { merge: true }
          )
        );
      }

      if (!psSnap.exists()) {
        writes.push(
          safeSetDoc(
            psRef,
            {
              id: LISA_KARTY_SESSION_ID,
              orderId: LISA_KARTY_ORDER_ID,
              customerName: "Lisa Karty",
              customerEmail: LISA_KARTY_EMAIL,
              itemType: "ticket",
              itemTitle: "CeeDee Lamb Public Meet & Greet · VIP Access (4 Tickets)",
              venue: ALBERTO_CEEDEE_EVENT_DEFAULTS.venue,
              amount: 400,
              quantity: 4,
              paymentMethod: "card",
              status: "completed",
              customerConfirmedSent: true,
              sentConfirmedAt: LISA_CREATED_MS,
              paymentReceivedConfirmed: true,
              paymentReceivedAt: LISA_CREATED_MS,
              ticketCode: LISA_KARTY_ORDER_ID,
              referenceTag: "SELAR-CARD-LISA-4TIX",
              isCeeDeeVip: true,
              signedJerseyIncluded: false,
              customEventConfig: LISA_KARTY_CONFIG,
              passesSummary: LISA_KARTY_PASSES,
              approvedAt: LISA_CREATED_MS,
              approvedBy: "NFL Gridiron Box Office Admin",
              lastAdminMessageAt: LISA_CREATED_MS,
              createdAt: LISA_CREATED_MS,
              updatedAt: LISA_CREATED_MS,
              messages: [
                {
                  id: `msg-lisa-approved-${LISA_CREATED_MS}`,
                  sender: "admin",
                  senderName: "NFL Gridiron Box Office",
                  subject: "Payment Received — Click Download Pass for Your 4 Tickets",
                  body:
                    'Hi Lisa Karty, yes — your payment for 4 CeeDee Lamb VIP tickets has been received! Click "Download Pass" in the navigation bar at the top of the website and enter your email (lisa_karty_garcia@yahoo.com) or Ticket ID (DAL-CD88-VIP-2026-LK) to download all 4 passes.',
                  createdAt: LISA_CREATED_MS,
                },
              ],
            },
            { merge: true }
          )
        );
      }

      if (writes.length > 0) {
        await Promise.all(writes);
      }

      try {
        if (typeof window !== "undefined") {
          localStorage.setItem(LISA_LOCAL_SYNC_FLAG, "1");
        }
      } catch {}
    } catch (err) {
      console.warn("Could not sync Lisa Karty 4-ticket store order:", err);
    } finally {
      lisaSyncPromise = null;
    }
  })();

  return lisaSyncPromise;
}

export async function syncRejectOrder(params: {
  item: any;
  reason: string;
  reviewedBy?: string;
}) {
  const { item, reason, reviewedBy = "NFL Gridiron Box Office Admin" } = params;
  const nowIso = new Date().toISOString();
  const cleanReason = reason.trim() || "Proof of payment was unclear or invalid. Please upload a corrected receipt.";

  const refs = await findLinkedOrderDocs(item);

  await updateExistingOrKnownDocs(refs, () => ({
    status: "rejected",
    orderStatus: "RECEIPT REJECTED · RE-UPLOAD REQUIRED",
    approvalStatus: "PROOF OF PAYMENT REJECTED",
    isApproved: false,
    requiresReceiptReupload: true,
    rejectReason: cleanReason,
    rejectionReason: cleanReason,
    reviewNotes: `Receipt rejected: ${cleanReason}`,
    rejectedAt: nowIso,
    reviewedAt: nowIso,
    reviewedBy,
    notificationStatus: "rejection_logged",
    updatedAt: nowIso,
  }));

  return { rejectedAt: nowIso, reason: cleanReason };
}

export async function syncMarkNotificationSent(params: {
  item: any;
  channel: string;
  message: string;
}) {
  const { item, channel, message } = params;
  const nowIso = new Date().toISOString();
  const refs = await findLinkedOrderDocs(item);

  await updateExistingOrKnownDocs(refs, () => ({
    notificationStatus: "sent",
    notifiedAt: nowIso,
    notifiedChannel: channel,
    approvalNotificationMessage: message,
    updatedAt: nowIso,
  }));

  return { notifiedAt: nowIso, channel };
}

export async function syncResubmitReceipt(params: {
  item: any;
  receiptImages: string[];
  paymentRef?: string;
}) {
  const { item, receiptImages, paymentRef } = params;
  const cleanImages = receiptImages.filter((u) => typeof u === "string" && u.trim().length > 0);
  if (cleanImages.length === 0) {
    throw new Error("Please attach at least one corrected receipt image.");
  }

  const nowIso = new Date().toISOString();
  const refs = await findLinkedOrderDocs(item);
  const previousReason = item?.rejectReason || item?.rejectionReason || "";

  await updateExistingOrKnownDocs(refs, (col) => ({
    status:
      col === "store_orders"
        ? "pending_approval"
        : col === "customer_inquiries"
        ? "awaiting_verification"
        : "pending",
    orderStatus: "CORRECTED RECEIPT SUBMITTED · AWAITING VERIFICATION",
    approvalStatus: "CORRECTED RECEIPT AWAITING VERIFICATION",
    isApproved: false,
    requiresReceiptReupload: false,
    rejectReason: "",
    rejectionReason: "",
    previousRejectReason: previousReason,
    receiptImage: cleanImages[0],
    receiptImageUrl: cleanImages[0],
    receiptImages: cleanImages,
    ...(paymentRef && paymentRef.trim() ? { paymentRef: paymentRef.trim(), paymentReference: paymentRef.trim() } : {}),
    receiptResubmittedAt: nowIso,
    updatedAt: nowIso,
  }));

  return { resubmittedAt: nowIso, receiptImages: cleanImages };
}

export function buildMessagingDispatchLinks(params: {
  platform?: string;
  handle?: string;
  phone?: string;
  customerName?: string;
  itemTitle?: string;
  favoritePlayer?: string;
  ticketCode?: string;
  status: "approved" | "rejected";
  rejectReason?: string;
}) {
  const rawPlatform = (params.platform || "").trim();
  const normalizedPlatform = rawPlatform.toLowerCase();
  const handle = (params.handle || params.phone || "").trim();
  const attendee = params.customerName || "Valued Fan";
  const subject = params.favoritePlayer
    ? `${params.favoritePlayer} NFL Experience Inquiry`
    : params.itemTitle || "NFL Gridiron Experience";
  const code = params.ticketCode || "CONFIRMED";

  const message =
    params.status === "approved"
      ? `Hi ${attendee}! Great news from NFL Gridiron Box Office — your $50 payment receipt for your ${subject} has been verified and APPROVED. Your official passcode is ${code}. You can now proceed! Reply here if you need assistance with next steps.`
      : `Hi ${attendee}, regarding your ${subject} on NFL Gridiron: we could not verify your uploaded payment receipt (${params.rejectReason || "image was unclear or incomplete"}). Please upload a corrected proof of payment in the Ticket & Inquiry Check Portal using reference ${code} so we can verify and approve your submission.`;

  const encodedText = encodeURIComponent(message);
  let href = "";
  let actionLabel = "Copy Message";

  if (normalizedPlatform.includes("whatsapp")) {
    const digits = handle.replace(/[^\d]/g, "");
    href = digits
      ? `https://wa.me/${digits}?text=${encodedText}`
      : "https://wa.me/message/WJWFZMEGWUS3A1";
    actionLabel = "Send via WhatsApp";
  } else if (normalizedPlatform.includes("telegram")) {
    const cleanHandle = handle.replace(/^@+/, "").trim();
    if (cleanHandle && !/^\+?\d+$/.test(cleanHandle)) {
      href = `https://t.me/${encodeURIComponent(cleanHandle)}`;
      actionLabel = "Open Telegram Chat";
    } else {
      href = `https://t.me/share/url?url=${encodeURIComponent(typeof window !== "undefined" ? window.location.origin : "https://nflgridiron.app")}&text=${encodedText}`;
      actionLabel = "Send via Telegram";
    }
  } else if (normalizedPlatform.includes("zangi")) {
    actionLabel = "Copy Message for Zangi";
  }

  return {
    platform: rawPlatform || "Messaging App",
    handle,
    message,
    href,
    actionLabel,
  };
}
