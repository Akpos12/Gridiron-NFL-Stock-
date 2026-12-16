import QRCode from "qrcode";
import { triggerBlobDownload } from "./jayneVipExport";

export type CeeDeeVipExportMode = "ticket_1" | "ticket_2" | "both";

export interface CeeDeeVipEventConfig {
  customerName: string;
  customerEmail?: string;
  eventTitle: string;
  eventName: string;
  eventDate: string;
  eventTime: string;
  venue: string;
  admission: string;
  admitLabel: string;
  customNote?: string;
}

export interface CeeDeeVipSinglePass {
  ticketId: string;
  passNumber: number;
  totalPasses: number;
  seatLabel: string;
  verifyUrl?: string;
}

export const ALBERTO_CEEDEE_EVENT_DEFAULTS: CeeDeeVipEventConfig = {
  customerName: "Liliana Reyna",
  customerEmail: "",
  eventTitle: "VIP MEET & GREET EXPERIENCE",
  eventName: "An Exclusive Evening with CeeDee Lamb",
  eventDate: "Saturday, December 26, 2026",
  eventTime: "11:00 AM – 3:00 PM CST (VIP Check-In 10:15 AM)",
  venue: "AT&T Stadium · Club Level, Arlington, TX",
  admission: "VIP ACCESS",
  admitLabel: "ADMIT ONE",
  customNote: "",
};

export const ALBERTO_CEEDEE_PASSES: CeeDeeVipSinglePass[] = [
  {
    ticketId: "DAL-CD88-VIP-2026-AB01",
    passNumber: 1,
    totalPasses: 2,
    seatLabel: "VIP Club Level · Pass 1 of 2",
  },
  {
    ticketId: "DAL-CD88-VIP-2026-AB02",
    passNumber: 2,
    totalPasses: 2,
    seatLabel: "VIP Club Level · Pass 2 of 2",
  },
];

export function buildCeeDeeVipInstructions(
  config: CeeDeeVipEventConfig,
  passes: CeeDeeVipSinglePass[]
): Array<{ title: string; detail: string }> {
  const holderName = config.customerName || "Valued Guest";
  const idsText = passes.map((p) => p.ticketId).join(" and ");
  const hasSignedJersey =
    config.admission.toLowerCase().includes("jersey") ||
    config.eventName.toLowerCase().includes("jersey");

  return [
    {
      title:
        passes.length > 1
          ? `${passes.length} Individual VIP Passes Included`
          : "Official Verified VIP Pass Included",
      detail:
        passes.length > 1
          ? `Your order includes ${passes.length} separate ADMIT ONE passes (${idsText}). Both guests should present their individual QR pass at check-in or arrive together under ${holderName}.`
          : `Your verified ADMIT ONE pass (${idsText}) is confirmed under ${holderName}. Present this digital pass or its printed PDF/PNG at the VIP check-in desk.`,
    },
    {
      title: "Arrival & VIP Check-In Window",
      detail: `Please arrive at ${config.venue} at 10:15 AM CST for priority credential check-in ahead of the ${config.eventTime.replace(/\s*\(VIP Check-In.*\)/i, "")} session.`,
    },
    {
      title: "Photo ID & QR Code Verification",
      detail: `Bring a valid government-issued photo ID matching ${holderName} along with your scannable QR code${passes.length > 1 ? "s" : ""} (on your phone screen or printed PDF/PNG).`,
    },
    {
      title: "Meet & Greet Format & Inclusions",
      detail: hasSignedJersey
        ? "Your VIP Access pass grants priority entry for an in-person greeting with CeeDee Lamb (#88), a photo opportunity, an official signed 8×10 commemorative print, and your official autographed #88 Dallas Cowboys Jersey."
        : "Your VIP Access pass grants priority entry for an in-person greeting with CeeDee Lamb (#88), an individual photo opportunity, and an official signed 8×10 commemorative print.",
    },
    {
      title: "AT&T Stadium Clear Bag Policy",
      detail:
        'NFL stadium security enforces the Clear Bag Policy (clear plastic bags no larger than 12" × 6" × 12" or a small clutch up to 4.5" × 6.5").',
    },
    {
      title: "VIP Concierge & Support",
      detail: `For gate updates or guest details prior to arrival, contact support@nflgridiron.company and reference Ticket ID ${passes.map((p) => p.ticketId).join(" / ")}.`,
    },
  ];
}

export const ALBERTO_VIP_INSTRUCTIONS: Array<{ title: string; detail: string }> =
  buildCeeDeeVipInstructions(ALBERTO_CEEDEE_EVENT_DEFAULTS, ALBERTO_CEEDEE_PASSES);

export function buildCeeDeeVipConfigAndPassesFromOrder(
  order: any,
  originOverride?: string
): {
  config: CeeDeeVipEventConfig;
  passes: CeeDeeVipSinglePass[];
} {
  const rawCode = String(
    order?.ticketCode || order?.qrCode || order?.passCode || order?.orderId || order?.id || ""
  ).trim();
  const upperCode = rawCode.toUpperCase();
  const rawName = String(
    order?.buyerName || order?.passholderName || order?.senderName || order?.customerName || ""
  ).trim();

  const isLilianaLegacy =
    order?.isCeeDeeAlbertoVip === true ||
    upperCode.startsWith("DAL-CD88-VIP-2026-AB") ||
    rawName.toLowerCase().includes("liliana reyna") ||
    rawName.toLowerCase().includes("alberto benavidez");

  if (isLilianaLegacy) {
    const cleanName =
      rawName && !rawName.toLowerCase().includes("alberto benavidez")
        ? rawName
        : ALBERTO_CEEDEE_EVENT_DEFAULTS.customerName;
    return {
      config: order?.customEventConfig || {
        ...ALBERTO_CEEDEE_EVENT_DEFAULTS,
        customerName: cleanName,
        customerEmail: String(order?.buyerEmail || order?.userEmail || order?.customerEmail || ""),
      },
      passes: ALBERTO_CEEDEE_PASSES,
    };
  }

  const origin =
    originOverride ||
    (typeof window !== "undefined" && window.location.origin
      ? window.location.origin
      : "https://www.nflgridiron.company");

  const resolvedName =
    rawName &&
    !["customer", "guest", "vip guest", "valued fan"].includes(rawName.toLowerCase())
      ? rawName
      : "Verified VIP Guest";

  const combinedTitle = [
    order?.itemName,
    order?.itemTitle,
    order?.experienceTitle,
    order?.gameName,
    order?.inquiryObjective,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  const qty = Math.max(1, Math.min(4, Number(order?.quantity || order?.guestsCount || 1) || 1));

  const hasSignedJersey =
    order?.signedJerseyIncluded === true
      ? true
      : order?.signedJerseyIncluded === false
      ? false
      : combinedTitle.includes("signed #88") ||
        combinedTitle.includes("signed jersey") ||
        (qty === 1 && Number(order?.amount || order?.totalAmount || order?.totalPrice || 0) >= 350);

  const primaryTicketId =
    rawCode || `PASS-INQ-${String(order?.orderId || order?.id || "CD88VIP").slice(-8).toUpperCase()}`;

  const config: CeeDeeVipEventConfig = order?.customEventConfig || {
    customerName: resolvedName,
    customerEmail: String(
      order?.buyerEmail || order?.userEmail || order?.customerEmail || order?.messagingDetails || ""
    ).trim(),
    eventTitle: "VIP MEET & GREET EXPERIENCE",
    eventName: hasSignedJersey
      ? "An Exclusive Evening with CeeDee Lamb + Signed #88 Jersey"
      : "An Exclusive Evening with CeeDee Lamb",
    eventDate: ALBERTO_CEEDEE_EVENT_DEFAULTS.eventDate,
    eventTime: ALBERTO_CEEDEE_EVENT_DEFAULTS.eventTime,
    venue: ALBERTO_CEEDEE_EVENT_DEFAULTS.venue,
    admission: hasSignedJersey ? "VIP ACCESS · #88 JERSEY" : "VIP ACCESS",
    admitLabel: "ADMIT ONE",
    customNote: "",
  };

  const passes: CeeDeeVipSinglePass[] =
    Array.isArray(order?.passesSummary) && order.passesSummary.length > 0
      ? order.passesSummary.map((p: any, idx: number) => ({
          ticketId: String(p?.ticketId || (qty === 1 ? primaryTicketId : `${primaryTicketId}-${String(idx + 1).padStart(2, "0")}`)),
          passNumber: Number(p?.passNumber || idx + 1),
          totalPasses: Number(p?.totalPasses || order.passesSummary.length),
          seatLabel: String(p?.seatLabel || `VIP Club Level · Pass ${idx + 1} of ${order.passesSummary.length}`),
          verifyUrl:
            p?.verifyUrl ||
            `${origin}/?verifyTicket=${encodeURIComponent(
              String(p?.ticketId || primaryTicketId)
            )}`,
        }))
      : Array.from({ length: qty }, (_, idx) => {
          const passCode = qty === 1 ? primaryTicketId : `${primaryTicketId}-${String(idx + 1).padStart(2, "0")}`;
          return {
            ticketId: passCode,
            passNumber: idx + 1,
            totalPasses: qty,
            seatLabel: `AT&T Stadium · Pass ${idx + 1} of ${qty}`,
            verifyUrl: `${origin}/?verifyTicket=${encodeURIComponent(passCode)}`,
          };
        });

  return { config, passes };
}

export const CEEDEE_PLAYER_PHOTO_URL = "/assets/aistudio/IMG_1832_f33e4b9e.jpeg";
export const NFL_SHIELD_LOGO_URL = "/nfl_logo.svg";

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawCowboysStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number
) {
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? outerR : innerR;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();

  // Outer metallic silver outline
  ctx.fillStyle = "#041E42";
  ctx.fill();
  ctx.lineWidth = Math.max(2, outerR * 0.12);
  ctx.strokeStyle = "#E2E8F0";
  ctx.stroke();

  // Inner crisp white outline + navy core
  ctx.beginPath();
  const s = 0.78;
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = (i % 2 === 0 ? outerR : innerR) * s;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = "#0A2B5E";
  ctx.fill();
  ctx.lineWidth = Math.max(1.2, outerR * 0.06);
  ctx.strokeStyle = "#FFFFFF";
  ctx.stroke();
  ctx.restore();
}

function drawWrappedLine(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
): number {
  const words = text.split(/\s+/);
  let line = "";
  let curY = y;
  for (let i = 0; i < words.length; i++) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      ctx.fillText(line, x, curY);
      line = words[i];
      curY += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, curY);
    curY += lineHeight;
  }
  return curY;
}

async function loadImage(src: string): Promise<HTMLImageElement | null> {
  if (typeof window === "undefined" || typeof Image === "undefined") return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawSingleCeeDeeTicketOnCanvas(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  pass: CeeDeeVipSinglePass,
  config: CeeDeeVipEventConfig,
  playerImg: HTMLImageElement | null,
  nflShieldImg: HTMLImageElement | null,
  qrImg: HTMLImageElement | null
) {
  // 1. Clipped rounded ticket body with Cowboys Navy gradient & stadium lighting
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, 30);
  ctx.clip();

  const baseGrad = ctx.createLinearGradient(x, y, x + w, y + h);
  baseGrad.addColorStop(0, "#020B1A");
  baseGrad.addColorStop(0.42, "#041E42");
  baseGrad.addColorStop(0.76, "#072A5E");
  baseGrad.addColorStop(1, "#020B1A");
  ctx.fillStyle = baseGrad;
  ctx.fillRect(x, y, w, h);

  // Subtle stadium overhead floodlight radial glows
  const glowLeft = ctx.createRadialGradient(x + w * 0.3, y - 30, 10, x + w * 0.3, y + 60, 520);
  glowLeft.addColorStop(0, "rgba(196, 206, 212, 0.22)");
  glowLeft.addColorStop(0.45, "rgba(56, 189, 248, 0.08)");
  glowLeft.addColorStop(1, "rgba(4, 30, 66, 0)");
  ctx.fillStyle = glowLeft;
  ctx.fillRect(x, y, w, h);

  const glowRight = ctx.createRadialGradient(x + w * 0.72, y + h, 10, x + w * 0.72, y + h * 0.75, 420);
  glowRight.addColorStop(0, "rgba(196, 206, 212, 0.14)");
  glowRight.addColorStop(1, "rgba(2, 11, 26, 0)");
  ctx.fillStyle = glowRight;
  ctx.fillRect(x, y, w, h);

  // Subtle architectural stadium truss arcs
  ctx.strokeStyle = "rgba(196, 206, 212, 0.08)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + 360, y + 120);
  ctx.quadraticCurveTo(x + w * 0.52, y + 20, x + w * 0.78, y + 120);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + 380, y + h - 45);
  ctx.quadraticCurveTo(x + w * 0.54, y + h - 105, x + w * 0.74, y + h - 45);
  ctx.stroke();

  // Stub panel darker navy/obsidian surface on right 24%
  const stubX = x + Math.round(w * 0.755);
  const stubGrad = ctx.createLinearGradient(stubX, y, stubX, y + h);
  stubGrad.addColorStop(0, "rgba(2, 9, 24, 0.94)");
  stubGrad.addColorStop(1, "rgba(1, 6, 16, 0.98)");
  ctx.fillStyle = stubGrad;
  ctx.fillRect(stubX, y, x + w - stubX, h);

  // Top brushed silver metallic trim band inside ticket
  const trimGrad = ctx.createLinearGradient(x, y, x + w, y);
  trimGrad.addColorStop(0, "#8A99A8");
  trimGrad.addColorStop(0.28, "#F8FAFC");
  trimGrad.addColorStop(0.5, "#C4CED4");
  trimGrad.addColorStop(0.75, "#F8FAFC");
  trimGrad.addColorStop(1, "#8A99A8");
  ctx.fillStyle = trimGrad;
  ctx.fillRect(x, y, w, 7);

  ctx.restore();

  // Outer metallic silver frame
  const borderGrad = ctx.createLinearGradient(x, y, x + w, y + h);
  borderGrad.addColorStop(0, "#E2E8F0");
  borderGrad.addColorStop(0.35, "#8A99A8");
  borderGrad.addColorStop(0.65, "#F8FAFC");
  borderGrad.addColorStop(1, "#94A3B8");
  ctx.strokeStyle = borderGrad;
  ctx.lineWidth = 3.5;
  drawRoundedRect(ctx, x, y, w, h, 30);
  ctx.stroke();

  // Inner silver hairline frame
  const inset = 18;
  ctx.strokeStyle = "rgba(196, 206, 212, 0.38)";
  ctx.lineWidth = 1.4;
  drawRoundedRect(ctx, x + inset, y + inset, w - inset * 2, h - inset * 2, 20);
  ctx.stroke();

  // Vertical perforation line + top/bottom ticket punch notches
  ctx.save();
  ctx.setLineDash([10, 9]);
  ctx.strokeStyle = "rgba(196, 206, 212, 0.55)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(stubX, y + inset + 16);
  ctx.lineTo(stubX, y + h - inset - 16);
  ctx.stroke();
  ctx.restore();

  for (const ny of [y, y + h]) {
    ctx.save();
    ctx.fillStyle = "#030712";
    ctx.strokeStyle = "#C4CED4";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(stubX, ny, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 2. LEFT PHOTO COLUMN — CeeDee Lamb #88 Portrait
  const photoX = x + 36;
  const photoY = y + 40;
  const photoW = 350;
  const photoH = h - 80;

  ctx.save();
  drawRoundedRect(ctx, photoX, photoY, photoW, photoH, 20);
  ctx.clip();
  ctx.fillStyle = "#061938";
  ctx.fillRect(photoX, photoY, photoW, photoH);

  if (playerImg) {
    // Cover-fit focusing on upper torso/head
    const imgRatio = playerImg.naturalWidth / Math.max(1, playerImg.naturalHeight);
    const boxRatio = photoW / photoH;
    let dw = photoW;
    let dh = photoH;
    let dx = photoX;
    let dy = photoY;
    if (imgRatio > boxRatio) {
      dh = photoH;
      dw = dh * imgRatio;
      dx = photoX - (dw - photoW) / 2;
    } else {
      dw = photoW;
      dh = dw / imgRatio;
      dy = photoY; // top-aligned so CeeDee's face & jersey #88 stay framed cleanly
    }
    ctx.drawImage(playerImg, dx, dy, dw, dh);
  }

  // Bottom dark navy gradient scrim for legible caption
  const scrim = ctx.createLinearGradient(photoX, photoY + photoH * 0.58, photoX, photoY + photoH);
  scrim.addColorStop(0, "rgba(2, 11, 26, 0)");
  scrim.addColorStop(0.55, "rgba(2, 11, 26, 0.72)");
  scrim.addColorStop(1, "rgba(2, 11, 26, 0.96)");
  ctx.fillStyle = scrim;
  ctx.fillRect(photoX, photoY, photoW, photoH);

  ctx.textAlign = "left";
  ctx.fillStyle = "#C4CED4";
  ctx.font = "700 14px 'Plus Jakarta Sans', Arial, sans-serif";
  ctx.fillText("DALLAS COWBOYS  ·  WR #88", photoX + 20, photoY + photoH - 48);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "800 30px 'Barlow Condensed', Arial, sans-serif";
  ctx.fillText("CEEDEE LAMB", photoX + 20, photoY + photoH - 18);
  ctx.restore();

  // Silver frame around photo
  ctx.strokeStyle = "rgba(226, 232, 240, 0.65)";
  ctx.lineWidth = 2.5;
  drawRoundedRect(ctx, photoX, photoY, photoW, photoH, 20);
  ctx.stroke();

  // 3. CENTER MAIN TICKET BODY
  const bodyX = photoX + photoW + 38;
  const bodyMaxW = stubX - bodyX - 34;

  // Top Official Authorization Bar (NFL Shield + Cowboys Star + Copy)
  if (nflShieldImg) {
    ctx.drawImage(nflShieldImg, bodyX, y + 40, 34, 46);
  }
  drawCowboysStar(ctx, bodyX + (nflShieldImg ? 64 : 22), y + 63, 21, 8.5);

  const authTextX = bodyX + (nflShieldImg ? 98 : 56);
  ctx.textAlign = "left";
  ctx.fillStyle = "#E2E8F0";
  ctx.font = "700 13px 'Plus Jakarta Sans', Arial, sans-serif";
  ctx.fillText("OFFICIAL NFL & DALLAS COWBOYS AUTHORIZED VIP PASS", authTextX, y + 58);
  ctx.fillStyle = "#94A3B8";
  ctx.font = "600 12px 'JetBrains Mono', monospace";
  ctx.fillText(`PASS ${pass.passNumber} OF ${pass.totalPasses}   ·   ARLINGTON, TX`, authTextX, y + 77);

  // Top-right admission indicator inside center body
  ctx.textAlign = "right";
  ctx.fillStyle = "#C4CED4";
  ctx.font = "700 11px 'Plus Jakarta Sans', Arial, sans-serif";
  ctx.fillText("ADMISSION", stubX - 36, y + 54);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "800 18px 'Barlow Condensed', Arial, sans-serif";
  ctx.fillText(config.admission.toUpperCase(), stubX - 36, y + 76);

  // Thin silver rule under header
  ctx.strokeStyle = "rgba(196, 206, 212, 0.28)";
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(bodyX, y + 104);
  ctx.lineTo(stubX - 34, y + 104);
  ctx.stroke();

  // Large Bold Title + Event Name
  ctx.textAlign = "left";
  const titleGrad = ctx.createLinearGradient(bodyX, y + 125, bodyX + bodyMaxW, y + 185);
  titleGrad.addColorStop(0, "#FFFFFF");
  titleGrad.addColorStop(0.55, "#F1F5F9");
  titleGrad.addColorStop(1, "#C4CED4");
  ctx.fillStyle = titleGrad;
  ctx.font = "800 54px 'Barlow Condensed', Arial, sans-serif";
  ctx.fillText(config.eventTitle.toUpperCase(), bodyX, y + 162);

  ctx.fillStyle = "#E2E8F0";
  ctx.font = "italic 600 28px 'Cormorant Garamond', Georgia, serif";
  ctx.fillText(config.eventName, bodyX, y + 202);

  // Customer Name & Ticket ID Highlight Panel
  const boxY = y + 232;
  const boxH = 148;
  ctx.save();
  drawRoundedRect(ctx, bodyX, boxY, bodyMaxW, boxH, 16);
  ctx.fillStyle = "rgba(2, 11, 26, 0.72)";
  ctx.fill();
  ctx.strokeStyle = "rgba(196, 206, 212, 0.42)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();

  // Left half of highlight panel: Customer Name
  ctx.fillStyle = "#94A3B8";
  ctx.font = "700 12px 'Plus Jakarta Sans', Arial, sans-serif";
  ctx.fillText("CUSTOMER NAME", bodyX + 24, boxY + 34);

  ctx.fillStyle = "#FFFFFF";
  const maxNameWidth = Math.round(bodyMaxW * 0.56) - 42;
  let nameFontPx = 34;
  ctx.font = `700 ${nameFontPx}px 'Plus Jakarta Sans', Arial, sans-serif`;
  while (ctx.measureText(config.customerName).width > maxNameWidth && nameFontPx > 20) {
    nameFontPx -= 2;
    ctx.font = `700 ${nameFontPx}px 'Plus Jakarta Sans', Arial, sans-serif`;
  }
  ctx.fillText(config.customerName, bodyX + 24, boxY + 76);

  ctx.fillStyle = "#C4CED4";
  ctx.font = "600 13px 'Plus Jakarta Sans', Arial, sans-serif";
  ctx.fillText(`Verified Ticket Holder · ${pass.seatLabel}`, bodyX + 24, boxY + 114);

  // Right half of highlight panel: Ticket ID + Admission
  const midBoxX = bodyX + Math.round(bodyMaxW * 0.56);
  ctx.strokeStyle = "rgba(196, 206, 212, 0.22)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(midBoxX, boxY + 20);
  ctx.lineTo(midBoxX, boxY + boxH - 20);
  ctx.stroke();

  ctx.fillStyle = "#94A3B8";
  ctx.font = "700 12px 'Plus Jakarta Sans', Arial, sans-serif";
  ctx.fillText("TICKET ID", midBoxX + 24, boxY + 34);

  ctx.fillStyle = "#F8FAFC";
  ctx.font = "700 22px 'JetBrains Mono', monospace";
  ctx.fillText(pass.ticketId, midBoxX + 24, boxY + 68);

  ctx.fillStyle = "#94A3B8";
  ctx.font = "700 12px 'Plus Jakarta Sans', Arial, sans-serif";
  ctx.fillText("ADMISSION CLEARANCE", midBoxX + 24, boxY + 100);

  ctx.fillStyle = "#E2E8F0";
  ctx.font = "700 17px 'Plus Jakarta Sans', Arial, sans-serif";
  ctx.fillText(config.admission, midBoxX + 24, boxY + 125);

  // Bottom Details Grid: Event Date & Venue
  const metaY = y + 414;
  ctx.strokeStyle = "rgba(196, 206, 212, 0.28)";
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(bodyX, metaY - 14);
  ctx.lineTo(stubX - 34, metaY - 14);
  ctx.stroke();

  const col2X = bodyX + Math.round(bodyMaxW * 0.48);

  ctx.fillStyle = "#94A3B8";
  ctx.font = "700 12px 'Plus Jakarta Sans', Arial, sans-serif";
  ctx.fillText("EVENT DATE", bodyX, metaY + 14);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "700 20px 'Plus Jakarta Sans', Arial, sans-serif";
  ctx.fillText(config.eventDate, bodyX, metaY + 42);
  ctx.fillStyle = "#C4CED4";
  ctx.font = "500 14px 'Plus Jakarta Sans', Arial, sans-serif";
  ctx.fillText(config.eventTime, bodyX, metaY + 66);

  ctx.fillStyle = "#94A3B8";
  ctx.font = "700 12px 'Plus Jakarta Sans', Arial, sans-serif";
  ctx.fillText("VENUE", col2X, metaY + 14);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "700 20px 'Plus Jakarta Sans', Arial, sans-serif";
  drawWrappedLine(ctx, config.venue, col2X, metaY + 42, stubX - 34 - col2X, 26);

  // Subtle security footer inside main ticket body
  ctx.fillStyle = "rgba(196, 206, 212, 0.72)";
  ctx.font = "600 12px 'JetBrains Mono', monospace";
  ctx.fillText(
    `DIGITAL GATE VERIFICATION ENABLED  ·  NON-TRANSFERABLE  ·  ${pass.ticketId}`,
    bodyX,
    y + h - 42
  );

  // 4. RIGHT PERFORATED STUB — ADMIT ONE + QR CODE
  const stubCenter = stubX + (x + w - inset - stubX) / 2;

  // Engraved metallic ADMIT ONE banner
  const admitW = 240;
  const admitH = 44;
  const admitX = stubCenter - admitW / 2;
  const admitY = y + 42;
  ctx.save();
  drawRoundedRect(ctx, admitX, admitY, admitW, admitH, 8);
  const silverPlate = ctx.createLinearGradient(admitX, admitY, admitX + admitW, admitY);
  silverPlate.addColorStop(0, "#CBD5E1");
  silverPlate.addColorStop(0.5, "#FFFFFF");
  silverPlate.addColorStop(1, "#94A3B8");
  ctx.fillStyle = silverPlate;
  ctx.fill();
  ctx.restore();

  ctx.textAlign = "center";
  ctx.fillStyle = "#041E42";
  ctx.font = "800 21px 'Barlow Condensed', Arial, sans-serif";
  ctx.fillText(config.admitLabel.toUpperCase(), stubCenter, admitY + 30);

  ctx.fillStyle = "#C4CED4";
  ctx.font = "700 12px 'JetBrains Mono', monospace";
  ctx.fillText(`TICKET ${pass.passNumber} OF ${pass.totalPasses}  ·  VIP ACCESS`, stubCenter, admitY + 68);

  // Crisp White/Silver QR Card
  const qrBoxSize = 242;
  const qrBoxX = stubCenter - qrBoxSize / 2;
  const qrBoxY = y + 132;

  ctx.save();
  drawRoundedRect(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize + 42, 16);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.strokeStyle = "#C4CED4";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  if (qrImg) {
    ctx.drawImage(qrImg, qrBoxX + 18, qrBoxY + 16, qrBoxSize - 36, qrBoxSize - 36);
  }

  ctx.fillStyle = "#041E42";
  ctx.font = "800 13px 'Plus Jakarta Sans', Arial, sans-serif";
  ctx.fillText("SCAN FOR GATE VERIFICATION", stubCenter, qrBoxY + qrBoxSize + 24);

  // Simulated barcode bars at bottom of stub
  const barW = 236;
  const barX = stubCenter - barW / 2;
  const barY = y + 436;
  for (let i = 0; i < 38; i++) {
    const bw = i % 4 === 0 ? 4 : i % 2 === 0 ? 2 : 3;
    const bx = barX + i * 6.2;
    if (bx + bw <= barX + barW) {
      ctx.fillStyle = i % 3 === 0 ? "rgba(255,255,255,0.9)" : "rgba(196,206,212,0.55)";
      ctx.fillRect(bx, barY, bw, 36);
    }
  }

  ctx.fillStyle = "#FFFFFF";
  ctx.font = "700 15px 'JetBrains Mono', monospace";
  ctx.fillText(pass.ticketId, stubCenter, barY + 60);

  ctx.fillStyle = "#94A3B8";
  ctx.font = "600 11px 'Plus Jakarta Sans', Arial, sans-serif";
  ctx.fillText("AT&T STADIUM · VIP CLUB GATE", stubCenter, barY + 82);
}

export async function renderCeeDeeVipTicketDataUrl(
  mode: CeeDeeVipExportMode,
  config: CeeDeeVipEventConfig = ALBERTO_CEEDEE_EVENT_DEFAULTS,
  originOverride?: string,
  passesOverride?: CeeDeeVipSinglePass[]
): Promise<{ blob: Blob; blobUrl: string; dataUrl: string; filename: string }> {
  try {
    if (typeof document !== "undefined" && document.fonts?.ready) {
      await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 800))]);
    }
  } catch {}

  const origin =
    originOverride ||
    (typeof window !== "undefined" && window.location.origin
      ? window.location.origin
      : "https://www.nflgridiron.company");

  const activePasses = passesOverride && passesOverride.length > 0 ? passesOverride : ALBERTO_CEEDEE_PASSES;

  const passesToDraw =
    mode === "ticket_1"
      ? [activePasses[0]]
      : mode === "ticket_2" && activePasses[1]
      ? [activePasses[1]]
      : activePasses;

  const width = 1860;
  const padding = 44;
  const ticketW = width - padding * 2;
  const ticketH = 580;
  const gap = 42;
  const height =
    passesToDraw.length === 1
      ? padding * 2 + ticketH
      : padding * 2 + ticketH * passesToDraw.length + gap * (passesToDraw.length - 1);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable.");

  ctx.fillStyle = "#030712";
  ctx.fillRect(0, 0, width, height);

  const [playerImg, nflShieldImg] = await Promise.all([
    loadImage(CEEDEE_PLAYER_PHOTO_URL),
    loadImage(NFL_SHIELD_LOGO_URL),
  ]);

  const qrImgs = await Promise.all(
    passesToDraw.map(async (p) => {
      try {
        const verifyUrl =
          p.verifyUrl ||
          (p.ticketId.toUpperCase().startsWith("DAL-CD88-VIP-2026-AB")
            ? `${origin}/?vipInvite=liliana_reyna&verifyTicket=${encodeURIComponent(p.ticketId)}`
            : `${origin}/?verifyTicket=${encodeURIComponent(p.ticketId)}`);
        const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
          margin: 1,
          width: 480,
          errorCorrectionLevel: "H",
          color: { dark: "#041E42", light: "#FFFFFF" },
        });
        return await loadImage(qrDataUrl);
      } catch {
        return null;
      }
    })
  );

  passesToDraw.forEach((pass, idx) => {
    const ty = padding + idx * (ticketH + gap);
    drawSingleCeeDeeTicketOnCanvas(
      ctx,
      padding,
      ty,
      ticketW,
      ticketH,
      pass,
      config,
      playerImg,
      nflShieldImg,
      qrImgs[idx]
    );
  });

  const slug = config.customerName.trim().replace(/[^a-zA-Z0-9]+/g, "-") || "Liliana-Reyna";
  const singleCode = passesToDraw[0]?.ticketId ? `-${passesToDraw[0].ticketId}` : "";
  const filename =
    passesToDraw.length === 1
      ? `${slug}-CeeDee-Lamb-VIP-Ticket${singleCode}.png`
      : mode === "ticket_1"
      ? `${slug}-CeeDee-Lamb-VIP-Ticket-1-of-${passesToDraw.length}.png`
      : mode === "ticket_2"
      ? `${slug}-CeeDee-Lamb-VIP-Ticket-2-of-${passesToDraw.length}.png`
      : passesToDraw.length === 2
      ? `${slug}-CeeDee-Lamb-VIP-Tickets-1-and-2.png`
      : `${slug}-CeeDee-Lamb-VIP-Tickets-1-to-${passesToDraw.length}.png`;

  const blob: Blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("PNG export failed."))),
      "image/png",
      1.0
    );
  });

  const blobUrl = URL.createObjectURL(blob);
  const dataUrl = canvas.toDataURL("image/png", 1.0);
  return { blob, blobUrl, dataUrl, filename };
}

export async function renderCeeDeeVipTicketPng(
  mode: CeeDeeVipExportMode,
  config: CeeDeeVipEventConfig = ALBERTO_CEEDEE_EVENT_DEFAULTS,
  passesOverride?: CeeDeeVipSinglePass[]
) {
  const result = await renderCeeDeeVipTicketDataUrl(mode, config, undefined, passesOverride);
  triggerBlobDownload(result.blobUrl, result.filename);
  return result;
}

export function buildAlbertoEmailContent(
  config: CeeDeeVipEventConfig = ALBERTO_CEEDEE_EVENT_DEFAULTS,
  originOverride?: string
) {
  const origin =
    originOverride ||
    (typeof window !== "undefined" && window.location.origin
      ? window.location.origin
      : "https://www.nflgridiron.company");
  const directPassUrl = `${origin}/?vipInvite=liliana_reyna`;
  const subject = `Your 2 VIP Tickets & Instructions — ${config.eventName} (${config.customerName})`;

  const textBody = [
    `Dear ${config.customerName},`,
    "",
    `Your two (2) official ${config.admission} digital passes for "${config.eventName}" (${config.eventTitle}) are confirmed and ready.`,
    "",
    "============================================================",
    "OFFICIAL VIP TICKET SUMMARY (2 TICKETS · ADMIT ONE EACH)",
    "============================================================",
    `Customer Name: ${config.customerName}`,
    `Event:         ${config.eventName}`,
    `Experience:    ${config.eventTitle}`,
    `Event Date:    ${config.eventDate}`,
    `Time Window:   ${config.eventTime}`,
    `Venue:         ${config.venue}`,
    `Admission:     ${config.admission}`,
    "",
    `Ticket 1 of 2: ${ALBERTO_CEEDEE_PASSES[0].ticketId} (ADMIT ONE · Pass 1 of 2)`,
    `Verify Pass 1: ${origin}/?vipInvite=liliana_reyna&verifyTicket=${encodeURIComponent(ALBERTO_CEEDEE_PASSES[0].ticketId)}`,
    "",
    `Ticket 2 of 2: ${ALBERTO_CEEDEE_PASSES[1].ticketId} (ADMIT ONE · Pass 2 of 2)`,
    `Verify Pass 2: ${origin}/?vipInvite=liliana_reyna&verifyTicket=${encodeURIComponent(ALBERTO_CEEDEE_PASSES[1].ticketId)}`,
    "",
    `View & Download Both Passes Online:`,
    directPassUrl,
    ...(config.customNote?.trim() ? ["", "Concierge Note:", config.customNote.trim()] : []),
    "",
    "============================================================",
    "EVENT DAY CHECK-IN & ARRIVAL INSTRUCTIONS",
    "============================================================",
    ...ALBERTO_VIP_INSTRUCTIONS.map((inst, idx) => `${idx + 1}. ${inst.title}: ${inst.detail}`),
    "",
    "Need assistance? Reply to this email or contact support@nflgridiron.company.",
    "Gridiron Fan Hospitality · NFL Gridiron Experience",
  ].join("\n");

  const escapeHtml = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  const htmlBody = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:24px;background-color:#030712;font-family:'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#F8FAFC;">
  <div style="max-width:720px;margin:0 auto;background:#041E42;border:1px solid #C4CED4;border-radius:16px;overflow:hidden;">
    <div style="height:6px;background:linear-gradient(90deg,#8A99A8,#FFFFFF,#C4CED4);"></div>
    <div style="padding:28px 32px;background:linear-gradient(135deg,#020B1A 0%,#041E42 65%,#072A5E 100%);">
      <p style="margin:0 0 6px;font-size:11px;font-weight:700;letter-spacing:0.18em;text-transform:uppercase;color:#C4CED4;">
        OFFICIAL NFL &amp; DALLAS COWBOYS VIP CREDENTIAL · 2 PASSES ISSUED
      </p>
      <h1 style="margin:0 0 6px;font-size:28px;font-weight:800;letter-spacing:0.03em;text-transform:uppercase;color:#FFFFFF;">
        ${escapeHtml(config.eventTitle)}
      </h1>
      <p style="margin:0 0 20px;font-size:17px;font-style:italic;color:#E2E8F0;">
        ${escapeHtml(config.eventName)}
      </p>
      <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#E2E8F0;">
        Dear <strong style="color:#FFFFFF;">${escapeHtml(config.customerName)}</strong>, your two (<strong style="color:#FFFFFF;">2</strong>) <strong style="color:#FFFFFF;">${escapeHtml(config.admission)}</strong> passes are confirmed. Present the attached high-resolution ticket passes or open your live digital passes online at check-in.
      </p>

      ${
        config.customNote?.trim()
          ? `<div style="margin:0 0 18px;padding:12px 16px;background:rgba(2,11,26,0.75);border:1px solid rgba(196,206,212,0.4);border-radius:10px;font-size:13px;color:#F8FAFC;"><strong>Concierge Note:</strong> ${escapeHtml(config.customNote.trim())}</div>`
          : ""
      }

      ${ALBERTO_CEEDEE_PASSES.map(
        (p) => `
        <div style="margin-bottom:14px;padding:18px 20px;background:#020B1A;border:1px solid rgba(196,206,212,0.5);border-radius:12px;">
          <table style="width:100%;border-collapse:collapse;">
            <tr>
              <td style="vertical-align:top;">
                <span style="display:inline-block;padding:3px 10px;background:#E2E8F0;color:#041E42;font-size:10px;font-weight:800;letter-spacing:0.14em;border-radius:4px;">${escapeHtml(config.admitLabel)} · PASS ${p.passNumber} OF ${p.totalPasses}</span>
                <div style="margin-top:8px;font-size:18px;font-weight:700;color:#FFFFFF;">${escapeHtml(config.customerName)}</div>
                <div style="margin-top:4px;font-family:monospace;font-size:14px;font-weight:700;color:#C4CED4;">Ticket ID: ${escapeHtml(p.ticketId)}</div>
                <div style="margin-top:8px;font-size:12px;color:#CBD5E1;">
                  <strong>Date:</strong> ${escapeHtml(config.eventDate)} · ${escapeHtml(config.eventTime)}<br/>
                  <strong>Venue:</strong> ${escapeHtml(config.venue)}<br/>
                  <strong>Admission:</strong> ${escapeHtml(config.admission)}
                </div>
              </td>
            </tr>
          </table>
        </div>`
      ).join("")}

      <div style="text-align:center;margin:22px 0 8px;">
        <a href="${escapeHtml(directPassUrl)}" style="display:inline-block;padding:14px 26px;background:#FFFFFF;color:#041E42;font-size:13px;font-weight:800;text-transform:uppercase;letter-spacing:0.08em;text-decoration:none;border-radius:10px;">
          Open &amp; Download Your 2 VIP Passes Online &rarr;
        </a>
      </div>
    </div>

    <div style="padding:24px 32px;background:#020B1A;border-top:1px solid rgba(196,206,212,0.25);">
      <h2 style="margin:0 0 12px;font-size:14px;font-weight:800;text-transform:uppercase;letter-spacing:0.12em;color:#FFFFFF;">
        Arrival &amp; Event Check-In Instructions
      </h2>
      <ol style="margin:0;padding-left:18px;font-size:13px;line-height:1.65;color:#CBD5E1;">
        ${ALBERTO_VIP_INSTRUCTIONS.map(
          (inst) => `<li style="margin-bottom:8px;"><strong style="color:#FFFFFF;">${escapeHtml(inst.title)}:</strong> ${escapeHtml(inst.detail)}</li>`
        ).join("")}
      </ol>
      <p style="margin:18px 0 0;font-size:12px;color:#94A3B8;">
        Questions or concierge updates? Contact <a href="mailto:support@nflgridiron.company" style="color:#E2E8F0;">support@nflgridiron.company</a>.
      </p>
    </div>
  </div>
</body>
</html>`;

  const mailtoUrl = `mailto:${encodeURIComponent(config.customerEmail || "")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(textBody)}`;

  return { subject, textBody, htmlBody, directPassUrl, mailtoUrl };
}

export function generateUniqueCeeDeeTicketCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 4; i++) {
    suffix += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  // Avoid colliding with Liliana's AB01/AB02 reserved codes
  if (suffix === "AB01" || suffix === "AB02") {
    suffix = `CD${chars.charAt(Math.floor(Math.random() * chars.length))}${chars.charAt(Math.floor(Math.random() * chars.length))}`;
  }
  return `DAL-CD88-VIP-2026-${suffix}`;
}

export async function renderCeeDeeSinglePassDataUrl(
  pass: CeeDeeVipSinglePass,
  config: CeeDeeVipEventConfig,
  originOverride?: string
) {
  return renderCeeDeeVipTicketDataUrl("both", config, originOverride, [pass]);
}

export function buildGenericCeeDeeEmailContent(
  config: CeeDeeVipEventConfig,
  passes: CeeDeeVipSinglePass[],
  originOverride?: string
) {
  const origin =
    originOverride ||
    (typeof window !== "undefined" && window.location.origin
      ? window.location.origin
      : "https://www.nflgridiron.company");

  const safePasses = passes.length > 0 ? passes : [
    {
      ticketId: generateUniqueCeeDeeTicketCode(),
      passNumber: 1,
      totalPasses: 1,
      seatLabel: "AT&T Stadium · Pass 1 of 1",
    },
  ];
  const primaryTicketId = safePasses[0].ticketId;
  const directPassUrl =
    safePasses[0].verifyUrl ||
    `${origin}/?verifyTicket=${encodeURIComponent(primaryTicketId)}`;
  const downloadPassHubUrl = `${origin}/?payment=received&downloadPass=1`;
  const passCountLabel = safePasses.length === 1 ? "1 VIP Ticket" : `${safePasses.length} VIP Tickets`;
  const instructions = buildCeeDeeVipInstructions(config, safePasses);

  const subject = `Payment Received · Your ${passCountLabel} & Download Instructions — ${config.eventName} (${config.customerName})`;

  const pickupMessage = [
    `Hi ${config.customerName},`,
    "",
    `Yes — your payment has been received and confirmed! Your official ${passCountLabel} for the CeeDee Lamb Public Meet & Greet (${config.eventDate}) ${safePasses.length === 1 ? "is" : "are"} ready.`,
    "",
    "HOW TO DOWNLOAD YOUR TICKET:",
    `1. Visit ${origin} and click "Download Pass" at the top of the page.`,
    `2. Enter your Ticket ID (${primaryTicketId}), your email address${config.customerEmail ? ` (${config.customerEmail})` : ""}, or your full name (${config.customerName}).`,
    `3. Click "Download Ticket (PNG)" or "Download Official Pass (PDF)" to save your ticket.`,
    "",
    `Direct 1-Click Ticket Link: ${directPassUrl}`,
    `Download Pass Portal: ${downloadPassHubUrl}`,
  ].join("\n");

  const textBody = [
    `Dear ${config.customerName},`,
    "",
    `Yes — your payment has been received and confirmed by the NFL Gridiron Box Office!`,
    `Your official ${config.admission} digital ${safePasses.length === 1 ? "pass" : `bundle (${safePasses.length} passes)`} for "${config.eventName}" (${config.eventTitle}) is ready.`,
    "",
    "============================================================",
    "HOW TO DOWNLOAD YOUR PASS (QUICK PICKUP INSTRUCTIONS)",
    "============================================================",
    `1. Go to ${origin} and click "Download Pass" in the top bar.`,
    `2. Enter Ticket ID: ${primaryTicketId}${config.customerEmail ? ` (or Email: ${config.customerEmail})` : ""} or your full name (${config.customerName}).`,
    `3. Click "Download Ticket (PNG)" or "Download Official Pass (PDF)".`,
    "",
    `Direct 1-Click Link to Your Ticket:`,
    directPassUrl,
    "",
    "============================================================",
    `OFFICIAL VIP TICKET SUMMARY (${safePasses.length} ${safePasses.length === 1 ? "TICKET" : "TICKETS"} · ${config.admitLabel})`,
    "============================================================",
    `Customer Name: ${config.customerName}`,
    ...(config.customerEmail ? [`Customer Email: ${config.customerEmail}`] : []),
    `Event:         ${config.eventName}`,
    `Experience:    ${config.eventTitle}`,
    `Event Date:    ${config.eventDate}`,
    `Time Window:   ${config.eventTime}`,
    `Venue:         ${config.venue}`,
    `Admission:     ${config.admission}`,
    "",
    ...safePasses.flatMap((p) => [
      `Ticket ${p.passNumber} of ${p.totalPasses}: ${p.ticketId} (${p.seatLabel})`,
      `Verify Link: ${p.verifyUrl || `${origin}/?verifyTicket=${encodeURIComponent(p.ticketId)}`}`,
      "",
    ]),
    ...(config.customNote?.trim() ? ["Concierge Note:", config.customNote.trim(), ""] : []),
    "============================================================",
    "EVENT DAY CHECK-IN & ARRIVAL INSTRUCTIONS",
    "============================================================",
    ...instructions.map((inst, idx) => `${idx + 1}. ${inst.title}: ${inst.detail}`),
    "",
    "Need assistance? Reply to this email or contact support@nflgridiron.company.",
    "Gridiron Fan Hospitality · NFL Gridiron Experience",
  ].join("\n");

  const escapeHtml = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  const htmlBody = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:24px;background-color:#030712;font-family:'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#F8FAFC;">
  <div style="max-width:720px;margin:0 auto;background:#041E42;border:1px solid #C4CED4;border-radius:16px;overflow:hidden;">
    <div style="height:6px;background:linear-gradient(90deg,#10B981,#FFFFFF,#C4CED4);"></div>
    <div style="padding:28px 32px;background:linear-gradient(135deg,#020B1A 0%,#041E42 65%,#072A5E 100%);">
      <p style="margin:0 0 6px;font-size:11px;font-weight:700;letter-spacing:0.18em;text-transform:uppercase;color:#34D399;">
        PAYMENT RECEIVED &amp; CONFIRMED · ${safePasses.length} VIP ${safePasses.length === 1 ? "PASS" : "PASSES"} ISSUED
      </p>
      <h1 style="margin:0 0 6px;font-size:28px;font-weight:800;letter-spacing:0.03em;text-transform:uppercase;color:#FFFFFF;">
        ${escapeHtml(config.eventTitle)}
      </h1>
      <p style="margin:0 0 20px;font-size:17px;font-style:italic;color:#E2E8F0;">
        ${escapeHtml(config.eventName)}
      </p>
      <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#E2E8F0;">
        Dear <strong style="color:#FFFFFF;">${escapeHtml(config.customerName)}</strong>, your payment has been received and verified! Your official <strong style="color:#FFFFFF;">${escapeHtml(config.admission)}</strong> digital ticket is ready. Click <strong style="color:#FFFFFF;">Download Pass</strong> on our site (or use the direct button below) to download your pass.
      </p>

      <div style="margin:0 0 18px;padding:16px 18px;background:rgba(16,185,129,0.12);border:1px solid rgba(52,211,153,0.45);border-radius:12px;">
        <div style="font-size:11px;font-weight:800;letter-spacing:0.14em;text-transform:uppercase;color:#34D399;margin-bottom:6px;">How to Download Your Ticket</div>
        <ol style="margin:0;padding-left:18px;font-size:13px;line-height:1.6;color:#E2E8F0;">
          <li>Go to <strong style="color:#FFFFFF;">${escapeHtml(origin)}</strong> and click <strong style="color:#FFFFFF;">Download Pass</strong> at the top of the page.</li>
          <li>Enter your Ticket ID <strong style="color:#FFFFFF;font-family:monospace;">${escapeHtml(primaryTicketId)}</strong>${config.customerEmail ? `, email (<strong style="color:#FFFFFF;">${escapeHtml(config.customerEmail)}</strong>),` : ""} or full name (<strong style="color:#FFFFFF;">${escapeHtml(config.customerName)}</strong>).</li>
          <li>Click <strong style="color:#FFFFFF;">Download Ticket (PNG)</strong> or <strong style="color:#FFFFFF;">Download Official Pass (PDF)</strong>.</li>
        </ol>
      </div>

      ${
        config.customNote?.trim()
          ? `<div style="margin:0 0 18px;padding:12px 16px;background:rgba(2,11,26,0.75);border:1px solid rgba(196,206,212,0.4);border-radius:10px;font-size:13px;color:#F8FAFC;"><strong>Concierge Note:</strong> ${escapeHtml(config.customNote.trim())}</div>`
          : ""
      }

      ${safePasses
        .map(
          (p) => `
        <div style="margin-bottom:14px;padding:18px 20px;background:#020B1A;border:1px solid rgba(196,206,212,0.5);border-radius:12px;">
          <span style="display:inline-block;padding:3px 10px;background:#E2E8F0;color:#041E42;font-size:10px;font-weight:800;letter-spacing:0.14em;border-radius:4px;">${escapeHtml(config.admitLabel)} · PASS ${p.passNumber} OF ${p.totalPasses}</span>
          <div style="margin-top:8px;font-size:18px;font-weight:700;color:#FFFFFF;">${escapeHtml(config.customerName)}</div>
          <div style="margin-top:4px;font-family:monospace;font-size:14px;font-weight:700;color:#C4CED4;">Ticket ID: ${escapeHtml(p.ticketId)}</div>
          <div style="margin-top:8px;font-size:12px;color:#CBD5E1;">
            <strong>Date:</strong> ${escapeHtml(config.eventDate)} · ${escapeHtml(config.eventTime)}<br/>
            <strong>Venue:</strong> ${escapeHtml(config.venue)}<br/>
            <strong>Admission:</strong> ${escapeHtml(config.admission)}
          </div>
        </div>`
        )
        .join("")}

      <div style="text-align:center;margin:22px 0 8px;">
        <a href="${escapeHtml(directPassUrl)}" style="display:inline-block;padding:14px 26px;background:#FFFFFF;color:#041E42;font-size:13px;font-weight:800;text-transform:uppercase;letter-spacing:0.08em;text-decoration:none;border-radius:10px;">
          Click to Download Your VIP Pass &rarr;
        </a>
      </div>
    </div>

    <div style="padding:24px 32px;background:#020B1A;border-top:1px solid rgba(196,206,212,0.25);">
      <h2 style="margin:0 0 12px;font-size:14px;font-weight:800;text-transform:uppercase;letter-spacing:0.12em;color:#FFFFFF;">
        Arrival &amp; Event Check-In Instructions
      </h2>
      <ol style="margin:0;padding-left:18px;font-size:13px;line-height:1.65;color:#CBD5E1;">
        ${instructions
          .map(
            (inst) =>
              `<li style="margin-bottom:8px;"><strong style="color:#FFFFFF;">${escapeHtml(inst.title)}:</strong> ${escapeHtml(inst.detail)}</li>`
          )
          .join("")}
      </ol>
      <p style="margin:18px 0 0;font-size:12px;color:#94A3B8;">
        Questions or concierge updates? Contact <a href="mailto:support@nflgridiron.company" style="color:#E2E8F0;">support@nflgridiron.company</a>.
      </p>
    </div>
  </div>
</body>
</html>`;

  const mailtoUrl = `mailto:${encodeURIComponent(config.customerEmail || "")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(textBody)}`;

  return { subject, textBody, htmlBody, directPassUrl, downloadPassHubUrl, pickupMessage, mailtoUrl };
}

