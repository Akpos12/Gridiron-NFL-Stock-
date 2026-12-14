import express from "express";
import http from "http";
import { WebSocketServer, WebSocket } from "ws";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import nodemailer from "nodemailer";

dotenv.config();

const _filename = typeof import.meta !== "undefined" && import.meta.url ? fileURLToPath(import.meta.url) : (typeof __filename !== "undefined" ? __filename : "");
const _dirname = typeof __dirname !== "undefined" ? __dirname : path.dirname(_filename || process.cwd());

// --- Market Engine ---
const INITIAL_PRICES: Record<string, number> = {
  DAL: 130.00,
  LAR: 105.00,
  NYG: 101.00,
  NE: 90.00,
  SF: 86.00,
  PHI: 83.00,
  CHI: 82.00,
  NYJ: 81.00,
  LV: 77.00,
  WAS: 76.00,
  MIA: 75.00,
  HOU: 74.00,
  DEN: 68.00,
  SEA: 67.00,
  GB: 66.50,
  TB: 66.00,
  PIT: 65.00,
  CLE: 64.00,
  ATL: 63.50,
  TEN: 63.00,
  MIN: 62.50,
  KC: 62.00,
  BAL: 61.00,
  LAC: 60.00,
  BUF: 59.50,
  IND: 59.00,
  CAR: 57.00,
  JAX: 56.00,
  ARI: 55.00,
  DET: 54.00,
  NO: 53.00,
  CIN: 52.50,
};

const TICKER_SYMBOLS = Object.keys(INITIAL_PRICES);

let marketPrices: Record<string, number> = { ...INITIAL_PRICES };

function updateMarketPrices() {
  TICKER_SYMBOLS.forEach(symbol => {
    const volatility = 0.002; // 0.2% max move per tick
    const change = (Math.random() - 0.49) * (marketPrices[symbol] * volatility);
    marketPrices[symbol] = Math.max(1, marketPrices[symbol] + change);
  });
}

async function startServer() {
  const app = express();
  const server = http.createServer(app);
  const wss = new WebSocketServer({
    server,
    verifyClient: ({ req }) => {
      const proto = req.headers["sec-websocket-protocol"];
      return proto !== "vite-hmr" && proto !== "vite-ping";
    },
  });

  const PORT = 3000;

  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));

  // Custom CORS middleware for API endpoints inside sandboxed environments and previews
  app.use((req, res, next) => {
    res.header("Access-Control-Allow-Origin", "*");
    res.header("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept, Authorization");
    res.header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
    if (req.method === "OPTIONS") {
      return res.status(200).end();
    }
    next();
  });

  // API Routes
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", timestamp: Date.now() });
  });

  // Stripe Hosted Checkout Configuration Check (never returns secret keys)
  app.get("/api/payments/config", (_req, res) => {
    const key = (process.env.STRIPE_SECRET_KEY || "").trim();
    const configured =
      key.length > 0 &&
      !key.toLowerCase().includes("placeholder") &&
      !key.toUpperCase().includes("MY_STRIPE");
    res.json({
      stripeConfigured: configured,
      applePaySupported: configured,
      processor: "stripe_hosted_checkout",
      currency: "usd",
    });
  });

  // Admin Email Notification Configuration Status & Mailer (Resend HTTPS or SMTP via Nodemailer)
  const sentEmailAlertDedupe = new Map<string, number>();

  const cleanEnvVal = (raw: string | undefined) =>
    (raw || "").trim().replace(/^['"]+|['"]+$/g, "").trim();

  const getEmailGatewayStatus = () => {
    const recipient = cleanEnvVal(process.env.ADMIN_ALERT_EMAIL) || "support@nflgridiron.company";
    const resendKey = cleanEnvVal(process.env.RESEND_API_KEY).replace(/^Bearer\s+/i, "").trim();
    const hasResend =
      resendKey.length > 0 &&
      !resendKey.toLowerCase().includes("placeholder") &&
      !resendKey.toUpperCase().includes("MY_RESEND");

    const smtpHost = cleanEnvVal(process.env.SMTP_HOST);
    const smtpUser = cleanEnvVal(process.env.SMTP_USER);
    const smtpPass = cleanEnvVal(process.env.SMTP_PASS);
    const hasSmtp = Boolean(smtpHost && smtpUser && smtpPass);

    return {
      recipient,
      emailConfigured: hasResend || hasSmtp,
      provider: hasResend ? "resend" : hasSmtp ? "smtp" : "none",
      hasResend,
      hasSmtp,
      keyFormatValid: hasResend ? resendKey.startsWith("re_") && resendKey.length >= 20 : false,
      resendKey,
      smtpHost,
      smtpPort: Number(process.env.SMTP_PORT || 587) || 587,
      smtpUser,
      smtpPass,
      smtpFrom: cleanEnvVal(process.env.SMTP_FROM) || (hasSmtp ? smtpUser : "NFL Gridiron Alerts <onboarding@resend.dev>"),
    };
  };

  app.get("/api/admin/email-status", (_req, res) => {
    const cfg = getEmailGatewayStatus();
    res.json({
      ok: true,
      emailConfigured: cfg.emailConfigured,
      provider: cfg.provider,
      recipient: cfg.recipient,
      keyFormatValid: cfg.keyFormatValid,
    });
  });

  app.post("/api/admin/notify-email", async (req, res) => {
    try {
      const {
        eventType = "payment_details_requested",
        sessionId = "",
        orderId = "",
        customerName = "Customer",
        customerEmail = "",
        customerPhone = "",
        itemTitle = "NFL Gridiron Reservation",
        amount = 0,
        paymentMethod = "",
        venue = "",
        referenceTag = "",
        cardCode = "",
        partnerName = "",
        holdDays = 0,
        holdExpiresAt = 0,
        force = false,
      } = req.body || {};

      const cfg = getEmailGatewayStatus();
      const normalizedEvent = String(eventType || "payment_details_requested").trim();
      const dedupeKey = `${normalizedEvent}::${String(sessionId || orderId || customerEmail || customerName).trim()}`;
      const now = Date.now();

      if (!force && dedupeKey) {
        const lastSent = sentEmailAlertDedupe.get(dedupeKey) || 0;
        if (now - lastSent < 20_000) {
          return res.json({
            ok: true,
            deduped: true,
            emailConfigured: cfg.emailConfigured,
            provider: cfg.provider,
            recipient: cfg.recipient,
          });
        }
        if (sentEmailAlertDedupe.size > 300) {
          const oldestKey = sentEmailAlertDedupe.keys().next().value;
          if (oldestKey) sentEmailAlertDedupe.delete(oldestKey);
        }
        sentEmailAlertDedupe.set(dedupeKey, now);
      }

      const isConfirmed = normalizedEvent === "payment_sent_confirmed" || normalizedEvent === "receipt_submitted";
      const isSlotHold = normalizedEvent === "slot_hold_reserved";
      const isTest = normalizedEvent === "test_alert";
      const formattedAmount = Number(amount || 0).toFixed(2);
      const holdDaysLabel = Number(holdDays) > 0 ? `${Number(holdDays)}-Day Hold` : "Pay-Later Hold";
      const holdExpiresStr =
        Number(holdExpiresAt) > 0 ? new Date(Number(holdExpiresAt)).toUTCString() : "";

      const subject = isTest
        ? `[NFL Gridiron] Email Alert Verification Test -> ${cfg.recipient}`
        : isSlotHold
        ? `[${holdDaysLabel.toUpperCase()} RESERVED] ${customerName} held 1 slot ($${formattedAmount} due later)`
        : isConfirmed
        ? `[CONFIRMED SENT] ${customerName} confirmed $${formattedAmount} payment (${paymentMethod || "Payment"})`
        : `[PAYMENT DETAILS REQUESTED] ${customerName} ($${formattedAmount} · ${String(paymentMethod || "Payment").toUpperCase()})`;

      const escapeHtml = (v: any) =>
        String(v ?? "")
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;");

      const timestampStr = new Date(now).toUTCString();
      const textBody = [
        isTest
          ? "This is a test notification from NFL Gridiron Control Room."
          : isSlotHold
          ? `SLOT HOLD RESERVED ($0 PAID TODAY): A customer reserved 1 Meet & Greet slot on a ${holdDaysLabel}. If unpaid before expiration, the slot releases automatically.`
          : isConfirmed
          ? "ACTION REQUIRED: A customer has confirmed sending payment / submitted proof."
          : "IMMEDIATE ALERT: A customer has requested payment details / started checkout.",
        "",
        `Event Type: ${normalizedEvent}`,
        `Customer Name: ${customerName || "Guest"}`,
        `Customer Email: ${customerEmail || "Not provided"}`,
        `Customer Phone / Handle: ${customerPhone || "Not provided"}`,
        `Experience / Item: ${itemTitle}`,
        venue ? `Venue: ${venue}` : null,
        `Amount: $${formattedAmount} USD${isSlotHold ? " (DUE LATER — $0 PAID TODAY)" : ""}`,
        `Payment Method: ${String(paymentMethod || "N/A").toUpperCase()}`,
        isSlotHold ? `Hold Window: ${holdDaysLabel}` : null,
        holdExpiresStr ? `Hold Expires (UTC): ${holdExpiresStr}` : null,
        partnerName ? `Partner Store: ${partnerName}` : null,
        sessionId ? `Session ID: ${sessionId}` : null,
        orderId ? `Order ID: ${orderId}` : null,
        cardCode ? `Payment Reference / Order Code: ${cardCode}` : null,
        referenceTag ? `Reference / Note: ${referenceTag}` : null,
        `Timestamp: ${timestampStr}`,
      ]
        .filter(Boolean)
        .join("\n");

      const htmlBody = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background:#040B1A; color:#E2E8F0; padding:24px; border-radius:16px; border:1px solid #1E3A8A;">
          <div style="font-size:11px; font-weight:800; letter-spacing:0.16em; text-transform:uppercase; color:${isSlotHold ? "#38BDF8" : isConfirmed ? "#34D399" : "#FBBF24"}; margin-bottom:8px;">
            ${isTest ? "CONTROL ROOM EMAIL TEST" : isSlotHold ? `${escapeHtml(holdDaysLabel.toUpperCase())} RESERVED · PAY LATER` : isConfirmed ? "CUSTOMER CONFIRMED PAYMENT SENT" : "IMMEDIATE CUSTOMER PAYMENT DETAILS REQUEST"}
          </div>
          <h2 style="margin:0 0 14px; font-size:20px; color:#FFFFFF;">${escapeHtml(itemTitle)} — $${formattedAmount} USD${isSlotHold ? " ($0 Paid Yet)" : ""}</h2>
          <table style="width:100%; border-collapse:collapse; font-size:13px; background:#07142E; border-radius:12px; overflow:hidden;">
            <tr><td style="padding:10px 14px; color:#94A3B8; width:170px;">Customer Name</td><td style="padding:10px 14px; color:#FFFFFF; font-weight:700;">${escapeHtml(customerName || "Guest")}</td></tr>
            <tr><td style="padding:10px 14px; color:#94A3B8;">Customer Gmail / Email</td><td style="padding:10px 14px; color:#7DD3FC; font-family:monospace;">${escapeHtml(customerEmail || "Not provided")}</td></tr>
            <tr><td style="padding:10px 14px; color:#94A3B8;">Phone / Contact</td><td style="padding:10px 14px; color:#FFFFFF;">${escapeHtml(customerPhone || "Not provided")}</td></tr>
            <tr><td style="padding:10px 14px; color:#94A3B8;">Payment Method</td><td style="padding:10px 14px; color:#FFFFFF; text-transform:uppercase;">${escapeHtml(paymentMethod || "N/A")}</td></tr>
            ${isSlotHold ? `<tr><td style="padding:10px 14px; color:#94A3B8;">Hold Window</td><td style="padding:10px 14px; color:#38BDF8; font-weight:700;">${escapeHtml(holdDaysLabel)} (Auto-releases if unpaid)</td></tr>` : ""}
            ${holdExpiresStr ? `<tr><td style="padding:10px 14px; color:#94A3B8;">Hold Expires (UTC)</td><td style="padding:10px 14px; color:#FBBF24; font-family:monospace;">${escapeHtml(holdExpiresStr)}</td></tr>` : ""}
            ${partnerName ? `<tr><td style="padding:10px 14px; color:#94A3B8;">Partner Store</td><td style="padding:10px 14px; color:#FFFFFF;">${escapeHtml(partnerName)}</td></tr>` : ""}
            ${venue ? `<tr><td style="padding:10px 14px; color:#94A3B8;">Venue</td><td style="padding:10px 14px; color:#FFFFFF;">${escapeHtml(venue)}</td></tr>` : ""}
            ${sessionId ? `<tr><td style="padding:10px 14px; color:#94A3B8;">Session ID</td><td style="padding:10px 14px; color:#FFFFFF; font-family:monospace;">${escapeHtml(sessionId)}</td></tr>` : ""}
            ${orderId ? `<tr><td style="padding:10px 14px; color:#94A3B8;">Order ID</td><td style="padding:10px 14px; color:#FFFFFF; font-family:monospace;">${escapeHtml(orderId)}</td></tr>` : ""}
            ${cardCode ? `<tr><td style="padding:10px 14px; color:#94A3B8;">Card Code / Order #</td><td style="padding:10px 14px; color:#34D399; font-family:monospace; font-weight:700;">${escapeHtml(cardCode)}</td></tr>` : ""}
            ${referenceTag ? `<tr><td style="padding:10px 14px; color:#94A3B8;">Reference / Note</td><td style="padding:10px 14px; color:#FFFFFF;">${escapeHtml(referenceTag)}</td></tr>` : ""}
            <tr><td style="padding:10px 14px; color:#94A3B8;">Time (UTC)</td><td style="padding:10px 14px; color:#CBD5E1; font-family:monospace;">${escapeHtml(timestampStr)}</td></tr>
          </table>
          <p style="margin:16px 0 0; font-size:12px; color:#94A3B8;">
            Open the Admin Control Room &rarr; Live Payment Dispatcher to respond, release the hold, or click <strong>Approve &amp; Issue Pass</strong> once paid.
          </p>
        </div>
      `;

      if (!cfg.emailConfigured) {
        console.log(`[Admin Email Alert Pending Config -> ${cfg.recipient}] ${subject}`);
        return res.json({
          ok: false,
          emailConfigured: false,
          code: "EMAIL_NOT_CONFIGURED",
          provider: "none",
          recipient: cfg.recipient,
          message: `External mail transport is not configured yet. Add RESEND_API_KEY or SMTP_HOST/SMTP_USER/SMTP_PASS in Secrets to deliver emails to ${cfg.recipient}.`,
        });
      }

      if (cfg.hasResend) {
        const sendViaResend = async (toEmail: string, extraSubject = "", extraNote = "") => {
          const r = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${cfg.resendKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              from: cfg.smtpFrom,
              to: [toEmail],
              subject: extraSubject ? `${subject} ${extraSubject}` : subject,
              text: extraNote ? `${extraNote}\n\n${textBody}` : textBody,
              html: extraNote
                ? `<div style="margin-bottom:12px;padding:10px 14px;border-radius:10px;background:#451A03;border:1px solid #F59E0B;color:#FDE68A;font-family:sans-serif;font-size:12px;">${escapeHtml(extraNote)}</div>${htmlBody}`
                : htmlBody,
              ...(customerEmail && customerEmail.includes("@") ? { reply_to: customerEmail } : {}),
            }),
          });
          const data: any = await r.json().catch(() => ({}));
          return { ok: r.ok, status: r.status, data };
        };

        const primaryRes = await sendViaResend(cfg.recipient);
        if (!primaryRes.ok) {
          const rawMsg = String(primaryRes.data?.message || "Resend email delivery failed.");
          const sandboxMatch = rawMsg.match(/own email address\s*\(([^)\s]+@[^)\s]+)\)/i);
          const fallbackEmail = sandboxMatch?.[1]?.trim();

          if (fallbackEmail && fallbackEmail.toLowerCase() !== cfg.recipient.toLowerCase()) {
            const fallbackNote = `Resend testing mode active: forwarded to ${fallbackEmail} because ${cfg.recipient}'s domain is not yet verified in resend.com/domains.`;
            const fallbackRes = await sendViaResend(
              fallbackEmail,
              `[Forwarded for ${cfg.recipient}]`,
              fallbackNote
            );
            if (fallbackRes.ok) {
              return res.json({
                ok: true,
                emailConfigured: true,
                provider: "resend",
                recipient: fallbackEmail,
                intendedRecipient: cfg.recipient,
                deliveredViaFallback: true,
                message: `Email alert delivered to ${fallbackEmail}! To deliver directly to ${cfg.recipient}, verify nflgridiron.company at resend.com/domains and set SMTP_FROM.`,
                messageId: fallbackRes.data?.id || "",
              });
            }
          }

          console.error("[Admin Email Alert Resend Error]", primaryRes.data);
          const friendlyError =
            !cfg.keyFormatValid
              ? `Resend rejected the key ("${rawMsg}"). Make sure RESEND_API_KEY in Secrets is the secret token starting with "re_..." (not the Key Name or Key ID).`
              : rawMsg;
          return res.status(502).json({
            ok: false,
            emailConfigured: true,
            provider: "resend",
            recipient: cfg.recipient,
            error: friendlyError,
          });
        }
        return res.json({
          ok: true,
          emailConfigured: true,
          provider: "resend",
          recipient: cfg.recipient,
          messageId: primaryRes.data?.id || "",
        });
      }

      // SMTP transport via Nodemailer
      const transporter = nodemailer.createTransport({
        host: cfg.smtpHost,
        port: cfg.smtpPort,
        secure: cfg.smtpPort === 465,
        auth: {
          user: cfg.smtpUser,
          pass: cfg.smtpPass,
        },
      });

      const info = await transporter.sendMail({
        from: cfg.smtpFrom,
        to: cfg.recipient,
        ...(customerEmail && customerEmail.includes("@") ? { replyTo: customerEmail } : {}),
        subject,
        text: textBody,
        html: htmlBody,
      });

      return res.json({
        ok: true,
        emailConfigured: true,
        provider: "smtp",
        recipient: cfg.recipient,
        messageId: info.messageId || "",
      });
    } catch (err: any) {
      console.error("[Admin Email Alert Error]", err);
      return res.status(500).json({
        ok: false,
        error: err?.message || "Failed to dispatch email notification.",
      });
    }
  });

  // Send customer VIP digital ticket email with PNG attachments and full arrival instructions
  app.post("/api/admin/send-vip-ticket-email", async (req, res) => {
    try {
      const {
        toEmail = "",
        subject = "Your VIP Meet & Greet Tickets (2 Passes) — An Exclusive Evening with CeeDee Lamb",
        htmlBody = "",
        textBody = "",
        attachments = [],
      } = req.body || {};

      const cleanTo = String(toEmail || "").trim();
      if (!cleanTo || !cleanTo.includes("@")) {
        return res.status(400).json({
          ok: false,
          error: "Please enter a valid customer email address.",
        });
      }

      const cfg = getEmailGatewayStatus();
      if (!cfg.emailConfigured) {
        return res.json({
          ok: false,
          emailConfigured: false,
          code: "EMAIL_NOT_CONFIGURED",
          provider: "none",
          recipient: cleanTo,
          message:
            "External mail transport is not configured on the server yet. Add RESEND_API_KEY or SMTP credentials in Secrets, or use Copy Rich HTML / Open Email App.",
        });
      }

      const normalizedAttachments = Array.isArray(attachments)
        ? attachments
            .filter(
              (att: any) =>
                att &&
                typeof att.filename === "string" &&
                typeof att.dataUrl === "string" &&
                att.dataUrl.includes("base64,")
            )
            .slice(0, 4)
            .map((att: any) => ({
              filename: String(att.filename),
              base64: String(att.dataUrl).split("base64,")[1] || "",
            }))
            .filter((att) => att.base64.length > 0)
        : [];

      if (cfg.hasResend) {
        const sendCustomerViaResend = async (destEmail: string, extraNote = "") => {
          const finalHtml = extraNote
            ? `<div style="margin-bottom:14px;padding:12px 14px;border-radius:10px;background:#451A03;border:1px solid #F59E0B;color:#FDE68A;font-family:sans-serif;font-size:12px;">${extraNote}</div>${htmlBody}`
            : htmlBody;
          const r = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${cfg.resendKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              from: cfg.smtpFrom,
              to: [destEmail],
              subject: extraNote ? `${subject} [Intended for ${cleanTo}]` : subject,
              text: extraNote ? `${extraNote}\n\n${textBody}` : textBody,
              html: finalHtml,
              reply_to: cfg.recipient,
              ...(normalizedAttachments.length > 0
                ? {
                    attachments: normalizedAttachments.map((att) => ({
                      filename: att.filename,
                      content: att.base64,
                    })),
                  }
                : {}),
            }),
          });
          const data: any = await r.json().catch(() => ({}));
          return { ok: r.ok, status: r.status, data };
        };

        const primaryRes = await sendCustomerViaResend(cleanTo);
        if (!primaryRes.ok) {
          const rawMsg = String(primaryRes.data?.message || "Resend email delivery failed.");
          const sandboxMatch = rawMsg.match(/own email address\s*\(([^)\s]+@[^)\s]+)\)/i);
          const fallbackEmail = sandboxMatch?.[1]?.trim();

          if (fallbackEmail && fallbackEmail.toLowerCase() !== cleanTo.toLowerCase()) {
            const fallbackNote = `Resend testing mode delivered this copy to ${fallbackEmail} because sending directly to ${cleanTo} requires domain verification at resend.com/domains.`;
            const fallbackRes = await sendCustomerViaResend(fallbackEmail, fallbackNote);
            if (fallbackRes.ok) {
              return res.json({
                ok: true,
                emailConfigured: true,
                provider: "resend",
                recipient: fallbackEmail,
                intendedRecipient: cleanTo,
                deliveredViaFallback: true,
                message: `Sent to ${fallbackEmail} in Resend sandbox mode (intended for ${cleanTo}). Verify your domain in Resend to send directly to customer addresses.`,
                messageId: fallbackRes.data?.id || "",
              });
            }
          }

          return res.status(502).json({
            ok: false,
            emailConfigured: true,
            provider: "resend",
            recipient: cleanTo,
            error: rawMsg,
          });
        }

        return res.json({
          ok: true,
          emailConfigured: true,
          provider: "resend",
          recipient: cleanTo,
          message: `VIP tickets & arrival instructions emailed directly to ${cleanTo}!`,
          messageId: primaryRes.data?.id || "",
        });
      }

      const transporter = nodemailer.createTransport({
        host: cfg.smtpHost,
        port: cfg.smtpPort,
        secure: cfg.smtpPort === 465,
        auth: {
          user: cfg.smtpUser,
          pass: cfg.smtpPass,
        },
      });

      const info = await transporter.sendMail({
        from: cfg.smtpFrom,
        to: cleanTo,
        replyTo: cfg.recipient,
        subject,
        text: textBody,
        html: htmlBody,
        attachments: normalizedAttachments.map((att) => ({
          filename: att.filename,
          content: Buffer.from(att.base64, "base64"),
          contentType: "image/png",
        })),
      });

      return res.json({
        ok: true,
        emailConfigured: true,
        provider: "smtp",
        recipient: cleanTo,
        message: `VIP tickets & arrival instructions emailed directly to ${cleanTo}!`,
        messageId: info.messageId || "",
      });
    } catch (err: any) {
      console.error("[Send VIP Ticket Email Error]", err);
      return res.status(500).json({
        ok: false,
        error: err?.message || "Failed to send VIP ticket email.",
      });
    }
  });

  // Create real Stripe Hosted Checkout Session (server-side proxy, never handles raw PAN/CVV)
  app.post("/api/payments/create-checkout-session", async (req, res) => {
    try {
      const secretKey = (process.env.STRIPE_SECRET_KEY || "").trim();
      const {
        amountCents = 10000,
        itemName = "Player Meet & Greet Concierge Invitation",
        itemDescription = "Independent sports hospitality coordination request ($75.00 coordination fee + $25.00 charitable initiative allocation)",
        sessionId = "",
        customerEmail = "",
        customerName = "",
        preferredWallet = "card",
        metadata = {},
        successUrl,
        cancelUrl,
      } = req.body || {};

      if (
        !secretKey ||
        secretKey.toLowerCase().includes("placeholder") ||
        secretKey.toUpperCase().includes("MY_STRIPE")
      ) {
        return res.status(503).json({
          ok: false,
          code: "GATEWAY_UNAVAILABLE",
          applePaySupported: false,
          error:
            "Secure card processing gateway could not establish a connection. Please try again later or choose an alternative payment method.",
        });
      }

      const parsedCents = Math.max(100, Math.round(Number(amountCents) || 10000));
      const reqOrigin =
        process.env.APP_URL ||
        req.headers.origin ||
        `${req.protocol}://${req.get("host") || "localhost:3000"}`;

      const resolvedSuccessUrl =
        typeof successUrl === "string" && successUrl.startsWith("http")
          ? successUrl
          : `${reqOrigin}/?payment_status=success&stripe_session_id={CHECKOUT_SESSION_ID}&inquiry_id=${encodeURIComponent(
              String(sessionId || "")
            )}`;

      const resolvedCancelUrl =
        typeof cancelUrl === "string" && cancelUrl.startsWith("http")
          ? cancelUrl
          : `${reqOrigin}/?payment_status=cancelled&inquiry_id=${encodeURIComponent(
              String(sessionId || "")
            )}`;

      const params = new URLSearchParams();
      params.append("mode", "payment");
      params.append("payment_method_types[]", "card");
      params.append("line_items[0][price_data][currency]", "usd");
      params.append("line_items[0][price_data][unit_amount]", String(parsedCents));
      params.append("line_items[0][price_data][product_data][name]", String(itemName).slice(0, 120));
      params.append(
        "line_items[0][price_data][product_data][description]",
        String(itemDescription).slice(0, 400)
      );
      params.append("line_items[0][quantity]", "1");
      params.append("success_url", resolvedSuccessUrl);
      params.append("cancel_url", resolvedCancelUrl);

      if (typeof customerEmail === "string" && customerEmail.includes("@")) {
        params.append("customer_email", customerEmail.trim());
      }
      if (sessionId) {
        params.append("client_reference_id", String(sessionId).slice(0, 128));
      }
      if (customerName) {
        params.append("metadata[customer_name]", String(customerName).slice(0, 120));
      }
      params.append("metadata[preferred_wallet]", String(preferredWallet || "card").slice(0, 32));
      if (metadata && typeof metadata === "object") {
        for (const [k, v] of Object.entries(metadata).slice(0, 15)) {
          if (v !== undefined && v !== null) {
            params.append(`metadata[${k.slice(0, 40)}]`, String(v).slice(0, 200));
          }
        }
      }

      const stripeRes = await fetch("https://api.stripe.com/v1/checkout/sessions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${secretKey}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: params.toString(),
      });

      const stripeData: any = await stripeRes.json().catch(() => ({}));
      if (!stripeRes.ok || !stripeData?.url) {
        return res.status(stripeRes.status >= 400 ? stripeRes.status : 502).json({
          ok: false,
          code: stripeData?.error?.code || "PROCESSOR_ERROR",
          error:
            stripeData?.error?.message ||
            "Card processing network could not complete the request.",
        });
      }

      return res.json({
        ok: true,
        id: stripeData.id,
        url: stripeData.url,
        amountTotal: stripeData.amount_total,
      });
    } catch (err: any) {
      return res.status(502).json({
        ok: false,
        code: "NETWORK_ERROR",
        error: err?.message || "Connection to card payment network failed.",
      });
    }
  });

  // Verify real Stripe Hosted Checkout Session status
  app.get("/api/payments/verify-session", async (req, res) => {
    try {
      const secretKey = (process.env.STRIPE_SECRET_KEY || "").trim();
      const sessionId = String(req.query.session_id || "").trim();
      if (!sessionId) {
        return res.status(400).json({ ok: false, error: "Missing session_id parameter." });
      }
      if (!secretKey) {
        return res.status(503).json({ ok: false, code: "GATEWAY_UNAVAILABLE", error: "Gateway unavailable." });
      }

      const stripeRes = await fetch(
        `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`,
        {
          headers: { Authorization: `Bearer ${secretKey}` },
        }
      );
      const data: any = await stripeRes.json().catch(() => ({}));
      if (!stripeRes.ok) {
        return res.status(stripeRes.status).json({
          ok: false,
          code: data?.error?.code || "VERIFICATION_FAILED",
          error: data?.error?.message || "Unable to verify Stripe payment session.",
        });
      }

      return res.json({
        ok: true,
        id: data.id,
        status: data.status,
        paymentStatus: data.payment_status,
        amountTotal: data.amount_total,
        currency: data.currency,
        customerEmail: data.customer_details?.email || data.customer_email || "",
        customerName: data.customer_details?.name || data.metadata?.customer_name || "",
        paymentIntent: data.payment_intent || "",
        metadata: data.metadata || {},
      });
    } catch (err: any) {
      return res.status(502).json({
        ok: false,
        code: "VERIFICATION_NETWORK_ERROR",
        error: err?.message || "Network error while verifying session.",
      });
    }
  });

  // Dedicated endpoint for Control Room Experience Image Upload
  app.post("/api/upload-experience-image", async (req, res) => {
    try {
      const { image, filename } = req.body;
      if (!image) {
        return res.status(400).json({ error: "Missing image data" });
      }

      const fs = await import("fs");
      const pathModule = await import("path");
      const targetDir = pathModule.resolve(process.cwd(), "public/postimages");
      if (!fs.existsSync(targetDir)) {
        fs.mkdirSync(targetDir, { recursive: true });
      }

      let extension = "jpg";
      let base64Data = image;

      if (image.startsWith("data:")) {
        const matches = image.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
        if (matches && matches.length === 3) {
          const mime = matches[1];
          if (mime.includes("png")) extension = "png";
          else if (mime.includes("webp")) extension = "webp";
          else if (mime.includes("gif")) extension = "gif";
          else extension = "jpg";
          base64Data = matches[2];
        }
      }

      const cleanFilename = (filename || "experience-photo")
        .replace(/[^a-zA-Z0-9_-]/g, "_")
        .substring(0, 40);
      const finalFileName = `ctrl-${Date.now()}-${cleanFilename}.${extension}`;
      const destPath = pathModule.resolve(targetDir, finalFileName);

      const buffer = Buffer.from(base64Data, "base64");
      fs.writeFileSync(destPath, buffer);

      console.log(`[Upload] Control room photo saved: ${finalFileName} (${buffer.length} bytes)`);
      return res.json({
        success: true,
        url: `/postimages/${finalFileName}`,
        filename: finalFileName,
        size: buffer.length
      });
    } catch (err: any) {
      console.error("[Upload] Failed to process experience image:", err);
      return res.status(500).json({ error: "Failed to upload image: " + err.message });
    }
  });

  // Serve /postimages and /images statically with CORS & caching headers
  app.use("/postimages", express.static(path.resolve(process.cwd(), "public/postimages"), {
    maxAge: "7d",
    setHeaders: (res) => {
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    }
  }));

  app.use("/images", express.static(path.resolve(process.cwd(), "public/images"), {
    maxAge: "7d",
    setHeaders: (res) => {
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    }
  }));

  // Resilient proxy endpoint to serve or fetch postimg images reliably
  app.get("/api/image-proxy", async (req, res) => {
    try {
      const url = req.query.url as string;
      if (!url) return res.status(400).send("Missing url parameter");

      const filename = url.split("/").pop()?.split("?")[0];
      const localPath = filename ? path.resolve(process.cwd(), "public/postimages", filename) : null;
      const fs = await import("fs");

      if (localPath && fs.existsSync(localPath) && fs.statSync(localPath).size > 1000) {
        res.setHeader("Content-Type", "image/jpeg");
        res.setHeader("Cache-Control", "public, max-age=604800");
        return fs.createReadStream(localPath).pipe(res);
      }

      if (url.includes("postimg.cc") && filename && localPath) {
        const { exec } = await import("child_process");
        const cmd = `curl -s -k -m 8 --resolve i.postimg.cc:443:195.154.239.27 "${url}" -o "${localPath}"`;
        exec(cmd, (err) => {
          if (!err && fs.existsSync(localPath) && fs.statSync(localPath).size > 1000) {
            res.setHeader("Content-Type", "image/jpeg");
            res.setHeader("Cache-Control", "public, max-age=604800");
            return fs.createReadStream(localPath).pipe(res);
          }
          return res.redirect(url);
        });
        return;
      }
      return res.redirect(url);
    } catch {
      return res.status(500).send("Proxy error");
    }
  });

  const TEAM_NAMES: Record<string, string> = {
    ARI: "Cardinals", ATL: "Falcons", BAL: "Ravens", BUF: "Bills",
    CAR: "Panthers", CHI: "Bears", CIN: "Bengals", CLE: "Browns",
    DAL: "Cowboys", DEN: "Broncos", DET: "Lions", GB: "Packers",
    HOU: "Texans", IND: "Colts", JAX: "Jaguars", KC: "Chiefs",
    LV: "Raiders", LAC: "Chargers", LAR: "Rams", MIA: "Dolphins",
    MIN: "Vikings", NE: "Patriots", NO: "Saints", NYG: "Giants",
    NYJ: "Jets", PHI: "Eagles", PIT: "Steelers", SF: "49ers",
    SEA: "Seahawks", TB: "Buccaneers", TEN: "Titans", WAS: "Commanders"
  };

  const TEAM_CITIES: Record<string, string> = {
    ARI: "Arizona", ATL: "Atlanta", BAL: "Baltimore", BUF: "Buffalo",
    CAR: "Carolina", CHI: "Chicago", CIN: "Cincinnati", CLE: "Cleveland",
    DAL: "Dallas", DEN: "Denver", DET: "Detroit", GB: "Green Bay",
    HOU: "Houston", IND: "Indianapolis", JAX: "Jacksonville", KC: "Kansas City",
    LV: "Las Vegas", LAC: "Los Angeles", LAR: "Los Angeles", MIA: "Miami",
    MIN: "Minnesota", NE: "New England", NO: "New Orleans", NYG: "New York",
    NYJ: "New York", PHI: "Philadelphia", PIT: "Pittsburgh", SF: "San Francisco",
    SEA: "Seattle", TB: "Tampa Bay", TEN: "Tennessee", WAS: "Washington"
  };

  const TEAM_STARS: Record<string, { player: string; number: string; jerseyName: string }> = {
    ARI: { player: "Kyler Murray", number: "1", jerseyName: "Kyler Murray Vapor Fuse Jersey" },
    ATL: { player: "Kirk Cousins", number: "18", jerseyName: "Kirk Cousins Alternate Jersey" },
    BAL: { player: "Lamar Jackson", number: "8", jerseyName: "Lamar Jackson Elite Jersey" },
    BUF: { player: "Josh Allen", number: "17", jerseyName: "Josh Allen Custom Vapor Jersey" },
    CAR: { player: "Bryce Young", number: "9", jerseyName: "Bryce Young Game Jersey" },
    CHI: { player: "Caleb Williams", number: "18", jerseyName: "Caleb Williams Limited Jersey" },
    CIN: { player: "Joe Burrow", number: "9", jerseyName: "Joe Burrow On-Field Jersey" },
    CLE: { player: "Myles Garrett", number: "95", jerseyName: "Myles Garrett Elite Jersey" },
    DAL: { player: "CeeDee Lamb", number: "88", jerseyName: "CeeDee Lamb Vapor Elite Jersey" },
    DEN: { player: "Bo Nix", number: "10", jerseyName: "Bo Nix Prime Edition Jersey" },
    DET: { player: "Amon-Ra St. Brown", number: "14", jerseyName: "Amon-Ra St. Brown Limited Jersey" },
    GB: { player: "Jordan Love", number: "10", jerseyName: "Jordan Love Custom Game Jersey" },
    HOU: { player: "C.J. Stroud", number: "7", jerseyName: "C.J. Stroud Color Rush Jersey" },
    IND: { player: "Anthony Richardson", number: "5", jerseyName: "Anthony Richardson Elite Jersey" },
    JAX: { player: "Trevor Lawrence", number: "16", jerseyName: "Trevor Lawrence Vapor Jersey" },
    KC: { player: "Patrick Mahomes", number: "15", jerseyName: "Patrick Mahomes Legend Jersey" },
    LV: { player: "Davante Adams", number: "17", jerseyName: "Davante Adams Limited Jersey" },
    LAC: { player: "Justin Herbert", number: "10", jerseyName: "Justin Herbert Powder Blue Jersey" },
    LAR: { player: "Puka Nacua", number: "17", jerseyName: "Puka Nacua Alternate Jersey" },
    MIA: { player: "Tyreek Hill", number: "10", jerseyName: "Tyreek Hill Aqua Edition Jersey" },
    MIN: { player: "Justin Jefferson", number: "18", jerseyName: "Justin Jefferson Game Jersey" },
    NE: { player: "Drake Maye", number: "10", jerseyName: "Drake Maye Classic Jersey" },
    NO: { player: "Chris Olave", number: "12", jerseyName: "Chris Olave Vapor Jersey" },
    NYG: { player: "Daniel Jones", number: "8", jerseyName: "Daniel Jones Royal Blue Jersey" },
    NYJ: { player: "Aaron Rodgers", number: "8", jerseyName: "Aaron Rodgers Spotlight Jersey" },
    PHI: { player: "Jalen Hurts", number: "1", jerseyName: "Jalen Hurts Midnight Green Jersey" },
    PIT: { player: "T.J. Watt", number: "90", jerseyName: "T.J. Watt Black & Gold Jersey" },
    SF: { player: "Christian McCaffrey", number: "23", jerseyName: "Christian McCaffrey Game Jersey" },
    SEA: { player: "DK Metcalf", number: "14", jerseyName: "DK Metcalf Action Green Jersey" },
    TB: { player: "Baker Mayfield", number: "6", jerseyName: "Baker Mayfield Pewter Jersey" },
    TEN: { player: "Will Levis", number: "8", jerseyName: "Will Levis Light Blue Jersey" },
    WAS: { player: "Jayden Daniels", number: "5", jerseyName: "Jayden Daniels Burgundy Jersey" }
  };

  const TEAM_VENUES_SERVER: Record<string, { stadium: string; city: string; basePrice: number; starPlayer: string; starNumber: string; jerseyTitle: string }> = {
    ARI: { stadium: "State Farm Stadium", city: "Glendale, AZ", basePrice: 112, starPlayer: "Marvin Harrison Jr.", starNumber: "18", jerseyTitle: "Nike Vapor Limited Jersey" },
    ATL: { stadium: "Mercedes-Benz Stadium", city: "Atlanta, GA", basePrice: 118, starPlayer: "Bijan Robinson", starNumber: "7", jerseyTitle: "Nike Game Jersey" },
    BAL: { stadium: "M&T Bank Stadium", city: "Baltimore, MD", basePrice: 148, starPlayer: "Lamar Jackson", starNumber: "8", jerseyTitle: "Nike Vapor F.U.S.E. Jersey" },
    BUF: { stadium: "Highmark Stadium", city: "Orchard Park, NY", basePrice: 164, starPlayer: "Josh Allen", starNumber: "17", jerseyTitle: "Nike Vapor F.U.S.E. Limited Jersey" },
    CAR: { stadium: "Bank of America Stadium", city: "Charlotte, NC", basePrice: 92, starPlayer: "Bryce Young", starNumber: "9", jerseyTitle: "Nike Game Jersey" },
    CHI: { stadium: "Soldier Field", city: "Chicago, IL", basePrice: 168, starPlayer: "Caleb Williams", starNumber: "18", jerseyTitle: "Nike Vapor Limited Jersey" },
    CIN: { stadium: "Paycor Stadium", city: "Cincinnati, OH", basePrice: 135, starPlayer: "Joe Burrow", starNumber: "9", jerseyTitle: "Nike Vapor F.U.S.E. Jersey" },
    CLE: { stadium: "Huntington Bank Field", city: "Cleveland, OH", basePrice: 108, starPlayer: "Myles Garrett", starNumber: "95", jerseyTitle: "Nike Vapor Elite Jersey" },
    DAL: { stadium: "AT&T Stadium", city: "Arlington, TX", basePrice: 175, starPlayer: "CeeDee Lamb", starNumber: "88", jerseyTitle: "Nike Vapor Elite Jersey" },
    DEN: { stadium: "Empower Field at Mile High", city: "Denver, CO", basePrice: 142, starPlayer: "Bo Nix", starNumber: "10", jerseyTitle: "Nike Vapor Limited Jersey" },
    DET: { stadium: "Ford Field", city: "Detroit, MI", basePrice: 172, starPlayer: "Amon-Ra St. Brown", starNumber: "14", jerseyTitle: "Nike Vapor F.U.S.E. Jersey" },
    GB: { stadium: "Lambeau Field", city: "Green Bay, WI", basePrice: 162, starPlayer: "Jordan Love", starNumber: "10", jerseyTitle: "Nike Game Jersey" },
    HOU: { stadium: "NRG Stadium", city: "Houston, TX", basePrice: 134, starPlayer: "C.J. Stroud", starNumber: "7", jerseyTitle: "Nike Vapor Limited Jersey" },
    IND: { stadium: "Lucas Oil Stadium", city: "Indianapolis, IN", basePrice: 109, starPlayer: "Jonathan Taylor", starNumber: "28", jerseyTitle: "Nike Game Jersey" },
    JAX: { stadium: "EverBank Stadium", city: "Jacksonville, FL", basePrice: 98, starPlayer: "Brian Thomas Jr.", starNumber: "7", jerseyTitle: "Nike Vapor Limited Jersey" },
    KC: { stadium: "GEHA Field at Arrowhead Stadium", city: "Kansas City, MO", basePrice: 178, starPlayer: "Patrick Mahomes", starNumber: "15", jerseyTitle: "Nike Vapor F.U.S.E. Jersey" },
    LV: { stadium: "Allegiant Stadium", city: "Las Vegas, NV", basePrice: 158, starPlayer: "Brock Bowers", starNumber: "89", jerseyTitle: "Nike Vapor Limited Jersey" },
    LAC: { stadium: "SoFi Stadium", city: "Inglewood, CA", basePrice: 132, starPlayer: "Justin Herbert", starNumber: "10", jerseyTitle: "Nike Powder Blue Vapor Jersey" },
    LAR: { stadium: "SoFi Stadium", city: "Inglewood, CA", basePrice: 139, starPlayer: "Puka Nacua", starNumber: "17", jerseyTitle: "Nike Vapor Limited Jersey" },
    MIA: { stadium: "Hard Rock Stadium", city: "Miami Gardens, FL", basePrice: 129, starPlayer: "Jaylen Waddle", starNumber: "17", jerseyTitle: "Nike Aqua Throwback Jersey" },
    MIN: { stadium: "U.S. Bank Stadium", city: "Minneapolis, MN", basePrice: 149, starPlayer: "Justin Jefferson", starNumber: "18", jerseyTitle: "Nike Vapor Limited Jersey" },
    NE: { stadium: "Gillette Stadium", city: "Foxborough, MA", basePrice: 154, starPlayer: "Drake Maye", starNumber: "10", jerseyTitle: "Nike Game Jersey" },
    NO: { stadium: "Caesars Superdome", city: "New Orleans, LA", basePrice: 112, starPlayer: "Chris Olave", starNumber: "12", jerseyTitle: "Nike Game Jersey" },
    NYG: { stadium: "MetLife Stadium", city: "East Rutherford, NJ", basePrice: 128, starPlayer: "Malik Nabers", starNumber: "1", jerseyTitle: "Nike Vapor Limited Jersey" },
    NYJ: { stadium: "MetLife Stadium", city: "East Rutherford, NJ", basePrice: 118, starPlayer: "Garrett Wilson", starNumber: "5", jerseyTitle: "Nike Legacy Jersey" },
    PHI: { stadium: "Lincoln Financial Field", city: "Philadelphia, PA", basePrice: 184, starPlayer: "Saquon Barkley", starNumber: "26", jerseyTitle: "Nike Midnight Green Game Jersey" },
    PIT: { stadium: "Acrisure Stadium", city: "Pittsburgh, PA", basePrice: 155, starPlayer: "T.J. Watt", starNumber: "90", jerseyTitle: "Nike Vapor F.U.S.E. Jersey" },
    SF: { stadium: "Levi's Stadium", city: "Santa Clara, CA", basePrice: 169, starPlayer: "Brock Purdy", starNumber: "13", jerseyTitle: "Nike Vapor F.U.S.E. Jersey" },
    SEA: { stadium: "Lumen Field", city: "Seattle, WA", basePrice: 152, starPlayer: "Jaxon Smith-Njigba", starNumber: "11", jerseyTitle: "Nike Game Jersey" },
    TB: { stadium: "Raymond James Stadium", city: "Tampa, FL", basePrice: 124, starPlayer: "Baker Mayfield", starNumber: "6", jerseyTitle: "Nike Creamsicle Alternate Jersey" },
    TEN: { stadium: "Nissan Stadium", city: "Nashville, TN", basePrice: 99, starPlayer: "Tony Pollard", starNumber: "20", jerseyTitle: "Nike Game Jersey" },
    WAS: { stadium: "Northwest Stadium", city: "Landover, MD", basePrice: 146, starPlayer: "Jayden Daniels", starNumber: "5", jerseyTitle: "Nike Burgundy Game Jersey" },
  };

  app.get("/api/merchandise", (req, res) => {
    try {
      const teamId = ((req.query.team as string) || "ALL").toUpperCase();
      const search = (req.query.search as string) || "";
      const category = (req.query.category as string) || "all";

      const leagueBestSellers = [
        {
          id: "fan-buf-allen-17",
          name: "Josh Allen #17 Buffalo Bills Nike Vapor F.U.S.E. Limited Jersey",
          brand: "Nike Official",
          category: "jerseys",
          teamId: "BUF",
          teamLabel: "Buffalo Bills",
          player: "Josh Allen",
          description: "No. 1 trending Fanatics & Amazon gameday jersey with stitched tackle-twill numbers, Vapor F.U.S.E. chassis, and breathable mesh side panels.",
          price: 174.99,
          originalPrice: 174.99,
          discount: 0,
          rating: 4.9,
          reviewsCount: 2418,
          recentOrdersLabel: "1K+ bought in past week",
          fulfillmentNote: "Free 2-Day Express · Official Licensed",
          sizes: ["S", "M", "L", "XL", "2XL"],
          tag: "#1 Best Seller",
          inStock: true,
          trending: true,
          imageKey: "jersey_studio",
          purchaseUrl: "https://www.fanatics.com/nfl/buffalo-bills/josh-allen-jerseys",
        },
        {
          id: "fan-phi-barkley-26",
          name: "Saquon Barkley #26 Philadelphia Eagles Nike Midnight Green Game Jersey",
          brand: "Nike Official",
          category: "jerseys",
          teamId: "PHI",
          teamLabel: "Philadelphia Eagles",
          player: "Saquon Barkley",
          description: "Top-selling Amazon & NFL Shop Midnight Green jersey with heat-sealed twill name & numbers and mesh ventilation panels.",
          price: 129.99,
          originalPrice: 139.99,
          discount: 7,
          rating: 4.9,
          reviewsCount: 1930,
          recentOrdersLabel: "800+ bought in past week",
          fulfillmentNote: "Ships within 24 hrs · Verified Official",
          sizes: ["S", "M", "L", "XL", "2XL"],
          tag: "Fanatics Top Pick",
          inStock: true,
          trending: true,
          imageKey: "jersey_studio",
          purchaseUrl: "https://www.fanatics.com/nfl/philadelphia-eagles/saquon-barkley-jerseys",
        },
        {
          id: "fan-ne-maye-10",
          name: "Drake Maye #10 New England Patriots Nike Game Jersey — Navy",
          brand: "Nike Official",
          category: "jerseys",
          teamId: "NE",
          teamLabel: "New England Patriots",
          player: "Drake Maye",
          description: "Top AFC East seller featuring breathable tricot mesh, satin woven jock tag, and bold #10 Patriots numerals.",
          price: 129.99,
          originalPrice: 129.99,
          discount: 0,
          rating: 4.8,
          reviewsCount: 1120,
          recentOrdersLabel: "600+ bought in past week",
          fulfillmentNote: "In Stock · Ships Direct",
          sizes: ["S", "M", "L", "XL", "2XL"],
          tag: "Trending Now",
          inStock: true,
          trending: true,
          imageKey: "jersey_studio",
          purchaseUrl: "https://www.fanatics.com/nfl/new-england-patriots/drake-maye-jerseys",
        },
        {
          id: "fan-chi-williams-18",
          name: "Caleb Williams #18 Chicago Bears Nike Vapor Limited Jersey",
          brand: "Nike Official",
          category: "jerseys",
          teamId: "CHI",
          teamLabel: "Chicago Bears",
          player: "Caleb Williams",
          description: "Classic Monsters of the Midway navy Vapor chassis with metallic NFL Shield collar and precision stitched trim.",
          price: 174.99,
          originalPrice: 174.99,
          discount: 0,
          rating: 4.8,
          reviewsCount: 985,
          recentOrdersLabel: "500+ bought in past week",
          fulfillmentNote: "Ships within 24 hrs",
          sizes: ["S", "M", "L", "XL", "2XL"],
          tag: "Best Seller",
          inStock: true,
          trending: true,
          imageKey: "jersey_studio",
          purchaseUrl: "https://www.fanatics.com/nfl/chicago-bears/caleb-williams-jerseys",
        },
        {
          id: "fan-sea-jsn-11",
          name: "Jaxon Smith-Njigba #11 Seattle Seahawks Nike Game Jersey",
          brand: "Nike Official",
          category: "jerseys",
          teamId: "SEA",
          teamLabel: "Seattle Seahawks",
          player: "Jaxon Smith-Njigba",
          description: "Official Seahawks #11 wideout jersey engineered with moisture-wicking Dri-FIT mesh side panels and crisp screen-printed graphics.",
          price: 129.99,
          originalPrice: 145.00,
          discount: 10,
          rating: 4.9,
          reviewsCount: 842,
          recentOrdersLabel: "450+ bought in past week",
          fulfillmentNote: "Ships within 24 hrs",
          sizes: ["S", "M", "L", "XL", "2XL"],
          inStock: true,
          trending: true,
          image: "/postimages/Seattle-Seahawks-Dk-Metcalf-14-Nfl-Jersey-Grosse-L-Neu-Mit-Etikett.jpg",
          imageKey: "jersey_studio",
          purchaseUrl: "https://www.fanatics.com/nfl/seattle-seahawks",
        },
        {
          id: "fan-dal-lamb-88",
          name: "CeeDee Lamb #88 Dallas Cowboys Nike Vapor Elite Player Jersey",
          brand: "Nike Official",
          category: "jerseys",
          teamId: "DAL",
          teamLabel: "Dallas Cowboys",
          player: "CeeDee Lamb",
          description: "On-field authentic pro-cut Cowboys #88 jersey with laser-perforated stretch zone and tackle-twill lettering.",
          price: 349.99,
          originalPrice: 369.99,
          discount: 5,
          rating: 5.0,
          reviewsCount: 1615,
          recentOrdersLabel: "700+ bought in past week",
          fulfillmentNote: "Authentic On-Field Cut",
          sizes: ["M", "L", "XL", "2XL"],
          tag: "Pro Authentic",
          inStock: true,
          trending: true,
          imageKey: "jersey_studio",
          purchaseUrl: "https://www.fanatics.com/nfl/dallas-cowboys/ceedee-lamb-jerseys",
        },
        {
          id: "fan-salute-hoodie-2026",
          name: "NFL Nike Salute to Service Therma-FIT Pullover Hoodie — Olive",
          brand: "Nike Sideline",
          category: "hoodies",
          teamId: "ALL",
          teamLabel: "NFL Official",
          description: "Amazon & Fanatics seasonal #1 outerwear hit. Midweight Therma-FIT fleece with tonal woven flag sleeve emblem and warm kangaroo pocket.",
          price: 99.99,
          originalPrice: 115.00,
          discount: 13,
          rating: 4.9,
          reviewsCount: 3140,
          recentOrdersLabel: "2K+ bought in past month",
          fulfillmentNote: "Free Express Delivery",
          sizes: ["S", "M", "L", "XL", "2XL"],
          tag: "Amazon & Fanatics #1",
          inStock: true,
          trending: true,
          imageKey: "salute_hoodie",
          purchaseUrl: "https://www.amazon.com/s?k=nfl+salute+to+service+hoodie",
        },
        {
          id: "fan-panini-prizm-hobby",
          name: "2026 Panini Prizm NFL Football Sealed Hobby & Silver Pack Bundle",
          brand: "Panini America",
          category: "cards",
          teamId: "ALL",
          teamLabel: "NFL Trading Cards",
          description: "Factory-sealed Panini Prizm Football Collector Box + Bonus Silver Prizm Pack. Chase rookie autographs, numbered parallels & Silver Prizms.",
          price: 299.99,
          originalPrice: 329.99,
          discount: 9,
          rating: 4.8,
          reviewsCount: 684,
          recentOrdersLabel: "500+ boxes sold this week",
          fulfillmentNote: "Factory Shrink-Wrapped · Insured",
          tag: "Collector Hit",
          inStock: true,
          trending: true,
          imageKey: "panini_cards",
          purchaseUrl: "https://www.amazon.com/s?k=panini+prizm+nfl+football+box",
        },
        {
          id: "fan-panini-optic-blaster",
          name: "2026 Panini Donruss Optic Football Factory-Sealed Blaster Box",
          brand: "Panini America",
          category: "cards",
          teamId: "ALL",
          teamLabel: "NFL Trading Cards",
          description: "Popular Amazon sports card gift pick: 6 packs per box, look for Rated Rookie Holos and Downtown! ultra-rare inserts.",
          price: 39.99,
          originalPrice: 44.99,
          discount: 11,
          rating: 4.7,
          reviewsCount: 1520,
          recentOrdersLabel: "3K+ bought in past month",
          fulfillmentNote: "Ready to Ship",
          inStock: true,
          trending: false,
          imageKey: "panini_cards",
          purchaseUrl: "https://www.amazon.com/s?k=panini+optic+football+blaster+box",
        },
        {
          id: "fan-foco-qb-bobble",
          name: "FOCO Limited-Edition Quarterback Action Resin Bobblehead (Numbered /500)",
          brand: "FOCO Collectibles",
          category: "collectibles",
          teamId: "ALL",
          teamLabel: "Official NFL Collectible",
          description: "Hand-painted and handcrafted resin stadium yard-line bobblehead by FOCO inside collector window box. Individually numbered to 500 units.",
          price: 64.99,
          originalPrice: 74.99,
          discount: 13,
          rating: 4.9,
          reviewsCount: 412,
          recentOrdersLabel: "250+ bought in past week",
          fulfillmentNote: "Collector Mint Box",
          tag: "Limited /500",
          inStock: true,
          trending: true,
          imageKey: "foco_bobblehead",
          purchaseUrl: "https://www.foco.com/collections/nfl-bobbleheads",
        },
        {
          id: "fan-riddell-speed-helmet",
          name: "Riddell Speed Authentic Full-Size Pro Helmet + Acrylic Display Pedestal",
          brand: "Riddell Official",
          category: "helmets",
          teamId: "ALL",
          teamLabel: "NFL Authentic",
          description: "Polycarbonate Speed shell with steel polyvinyl-coated facemask, 4-point chinstrap, and UV-protected acrylic display base.",
          price: 349.99,
          originalPrice: 379.99,
          discount: 8,
          rating: 4.9,
          reviewsCount: 518,
          recentOrdersLabel: "180+ bought in past month",
          fulfillmentNote: "Insured Ground Included",
          inStock: true,
          trending: false,
          imageKey: "riddell_helmet",
          purchaseUrl: "https://www.fanatics.com/nfl-helmets",
        },
        {
          id: "fan-newera-sideline-cap",
          name: "New Era 2026 Official NFL Sideline 39THIRTY Stretch Fit Cap",
          brand: "New Era",
          category: "hats",
          teamId: "SEA",
          teamLabel: "NFL Sideline",
          description: "On-field structured stretch-fit cap worn by coaches and players, featuring raised embroidered emblem and breathable Dashmark mesh.",
          price: 37.99,
          originalPrice: 41.99,
          discount: 10,
          rating: 4.8,
          reviewsCount: 1290,
          recentOrdersLabel: "900+ bought in past week",
          fulfillmentNote: "Ships within 24 hrs",
          inStock: true,
          trending: false,
          image: "/postimages/Seattle-Seahawks-NFL-Essentials-39THIRTY-Stretch-Fit-ML.jpg",
          purchaseUrl: "https://www.fanatics.com/nfl-hats",
        },
        {
          id: "m-NE-signed-merchandise",
          name: "New England Patriots Official Signed Merchandise Collection (Beckett COA)",
          brand: "Fanatics Authentic",
          category: "memorabilia",
          teamId: "NE",
          teamLabel: "New England Patriots",
          description: "Exclusive certified authentic New England Patriots official autographed collector's vault piece with tamper-evident hologram & Beckett COA.",
          price: 3500.00,
          originalPrice: 3500.00,
          discount: 0,
          rating: 5.0,
          reviewsCount: 68,
          recentOrdersLabel: "Vault Certified Collector Piece",
          fulfillmentNote: "FedEx Insured 2-Day",
          tag: "Beckett COA",
          inStock: true,
          trending: true,
          image: "/postimages/460844974351086634.jpg",
          images: [
            "/postimages/460844974351086634.jpg",
            "/postimages/New-England-Patriots.jpg",
            "/postimages/H8897-L411218893-original.jpg",
            "/postimages/59049311-1.jpg",
            "/postimages/s-l1600.jpg",
            "/postimages/original.jpg",
            "/postimages/2545198.jpg"
          ],
          isPatriotsSignedMerch: true,
          purchaseUrl: "https://www.fanatics.com/nfl/new-england-patriots/collectibles-and-memorabilia",
        },
      ];

      let resolvedProducts: any[] = [];
      if (teamId === "ALL") {
        resolvedProducts = leagueBestSellers;
      } else {
        const team = TEAM_NAMES[teamId]
          ? { id: teamId, name: TEAM_NAMES[teamId], city: TEAM_CITIES[teamId] }
          : { id: "MIN", name: "Vikings", city: "Minnesota" };
        const venue = TEAM_VENUES_SERVER[team.id] || TEAM_VENUES_SERVER.MIN;

        resolvedProducts = [
          {
            id: `m-${team.id}-jersey`,
            name: `${venue.starPlayer} #${venue.starNumber} ${team.city} ${team.name} ${venue.jerseyTitle}`,
            brand: "Nike Official",
            category: "jerseys",
            teamId: team.id,
            teamLabel: `${team.city} ${team.name}`,
            player: venue.starPlayer,
            description: `Authentic Nike Vapor jersey featuring crisp ${venue.starPlayer} (#${venue.starNumber}) graphics, breathable mesh panels, and satin woven NFL Shield.`,
            price: 159.99,
            originalPrice: 174.99,
            discount: 9,
            rating: 4.9,
            reviewsCount: 642,
            recentOrdersLabel: "300+ bought in past week",
            fulfillmentNote: "Ships within 24 hrs · Official Licensed",
            sizes: ["S", "M", "L", "XL", "2XL"],
            tag: "Team Best Seller",
            inStock: true,
            trending: true,
            image: team.id === "SEA" ? "/postimages/Seattle-Seahawks-Dk-Metcalf-14-Nfl-Jersey-Grosse-L-Neu-Mit-Etikett.jpg" : undefined,
            imageKey: "jersey_studio",
            purchaseUrl: `https://www.fanatics.com/?query=${encodeURIComponent(`${team.city} ${team.name} jersey`)}`,
          },
          {
            id: `m-${team.id}-salute-hoodie`,
            name: `${team.city} ${team.name} Nike Salute to Service Therma-FIT Hoodie`,
            brand: "Nike Sideline",
            category: "hoodies",
            teamId: team.id,
            teamLabel: `${team.city} ${team.name}`,
            description: `Official Therma-FIT sideline pullover engineered with double-brushed fleece, woven flag sleeve patch, and ${team.name} crest.`,
            price: 99.99,
            originalPrice: 115.00,
            discount: 13,
            rating: 4.9,
            reviewsCount: 418,
            recentOrdersLabel: "250+ bought in past week",
            fulfillmentNote: "Free Express Shipping",
            sizes: ["S", "M", "L", "XL", "2XL"],
            tag: "Top Rated",
            inStock: true,
            trending: true,
            image: team.id === "SEA" ? "/postimages/Seattle-Seahawks-Initial-Home-Sideline-Men-s-Nike-Dri-FIT-NFL-Pullover-Hoodie.jpg" : undefined,
            imageKey: "salute_hoodie",
            purchaseUrl: `https://www.fanatics.com/?query=${encodeURIComponent(`${team.city} ${team.name} hoodie`)}`,
          },
          {
            id: `m-${team.id}-panini-cards`,
            name: `2026 Panini Prizm ${team.city} ${team.name} Collector Hobby Box`,
            brand: "Panini America",
            category: "cards",
            teamId: team.id,
            teamLabel: `${team.city} ${team.name}`,
            description: `Factory-sealed Panini Prizm NFL box featuring team parallels, rookie silver prizms, and ${venue.starPlayer} chase inserts.`,
            price: 279.99,
            originalPrice: 299.99,
            discount: 7,
            rating: 4.8,
            reviewsCount: 204,
            recentOrdersLabel: "150+ bought in past week",
            fulfillmentNote: "Factory Shrink-Wrapped",
            tag: "Collector Drop",
            inStock: true,
            trending: true,
            imageKey: "panini_cards",
            purchaseUrl: `https://www.amazon.com/s?k=${encodeURIComponent(`${team.name} panini prizm`)}`,
          },
          {
            id: `m-${team.id}-foco-bobble`,
            name: `FOCO ${venue.starPlayer} ${team.name} Limited Edition Bobblehead`,
            brand: "FOCO Collectibles",
            category: "collectibles",
            teamId: team.id,
            teamLabel: `${team.city} ${team.name}`,
            player: venue.starPlayer,
            description: `Individually numbered handcrafted FOCO resin collectible on miniature ${venue.stadium} turf base.`,
            price: 64.99,
            originalPrice: 74.99,
            discount: 13,
            rating: 4.9,
            reviewsCount: 164,
            recentOrdersLabel: "90+ bought this week",
            fulfillmentNote: "Mint Packaging",
            inStock: true,
            trending: false,
            imageKey: "foco_bobblehead",
            purchaseUrl: `https://www.foco.com/search?q=${encodeURIComponent(venue.starPlayer)}`,
          },
          {
            id: `m-${team.id}-helmet`,
            name: `${team.city} ${team.name} Riddell Speed Authentic Display Helmet`,
            brand: "Riddell Official",
            category: "helmets",
            teamId: team.id,
            teamLabel: `${team.city} ${team.name}`,
            description: `Full-size polycarbonate Riddell Speed replica helmet with metallic facemask and display base.`,
            price: 349.99,
            originalPrice: 369.99,
            discount: 5,
            rating: 4.9,
            reviewsCount: 128,
            recentOrdersLabel: "65+ bought this month",
            fulfillmentNote: "Insured Courier Included",
            inStock: true,
            trending: false,
            image: team.id === "SEA" ? "/postimages/(Autographed)-Seahawks-Steve-Largent-HOF-1995-Signed-Lunar-Speed-Mini-Helmet-BAS-Witnessed.jpg" : undefined,
            imageKey: "riddell_helmet",
            purchaseUrl: `https://www.fanatics.com/?query=${encodeURIComponent(`${team.city} ${team.name} helmet`)}`,
          },
          {
            id: `m-${team.id}-hat`,
            name: `${team.city} ${team.name} New Era 2026 Sideline 39THIRTY Cap`,
            brand: "New Era",
            category: "hats",
            teamId: team.id,
            teamLabel: `${team.city} ${team.name}`,
            description: `Official on-field New Era 39THIRTY stretch-fit cap with raised embroidered ${team.name} crest.`,
            price: 37.99,
            originalPrice: 41.99,
            discount: 10,
            rating: 4.8,
            reviewsCount: 388,
            recentOrdersLabel: "300+ bought this week",
            fulfillmentNote: "Ships within 24 hrs",
            inStock: true,
            trending: false,
            image: team.id === "SEA" ? "/postimages/Seattle-Seahawks-NFL-Essentials-39THIRTY-Stretch-Fit-ML.jpg" : "/postimages/1528e7dd107557d7b35d48f4a8564c99cap.jpg",
            purchaseUrl: `https://www.fanatics.com/?query=${encodeURIComponent(`${team.city} ${team.name} hats`)}`,
          },
          {
            id: team.id === "NE" ? "m-NE-signed-merchandise" : `m-${team.id}-memorabilia`,
            name: team.id === "NE"
              ? "New England Patriots Official Signed Merchandise Collection"
              : `${venue.starPlayer} Autographed Official Wilson NFL Football (Beckett COA)`,
            brand: "Fanatics Authentic",
            category: "memorabilia",
            teamId: team.id,
            teamLabel: `${team.city} ${team.name}`,
            player: venue.starPlayer,
            description: team.id === "NE"
              ? "Exclusive certified authentic New England Patriots official autographed collector's vault piece with tamper-evident hologram & Beckett COA."
              : `Hand-signed official Wilson NFL leather football by ${venue.starPlayer}, authenticated with serialized Beckett hologram & certificate.`,
            price: team.id === "NE" ? 3500.00 : 599.00,
            originalPrice: team.id === "NE" ? 3500.00 : 649.00,
            discount: team.id === "NE" ? 0 : 8,
            rating: 5.0,
            reviewsCount: team.id === "NE" ? 68 : 44,
            recentOrdersLabel: "Authenticated Vault Piece",
            fulfillmentNote: "Insured 2-Day Delivery",
            tag: "Beckett COA",
            inStock: true,
            trending: true,
            image: team.id === "NE"
              ? "/postimages/460844974351086634.jpg"
              : team.id === "SEA"
              ? "/postimages/DK-Metcalf-Autographed-Seahawks-Football.jpg"
              : "/postimages/d970707799e1f952db7ea1ea6ddf218bmemo.jpg",
            images: team.id === "NE" ? [
              "/postimages/460844974351086634.jpg",
              "/postimages/New-England-Patriots.jpg",
              "/postimages/H8897-L411218893-original.jpg",
              "/postimages/59049311-1.jpg",
              "/postimages/s-l1600.jpg",
              "/postimages/original.jpg",
              "/postimages/2545198.jpg",
            ] : undefined,
            isPatriotsSignedMerch: team.id === "NE",
            purchaseUrl: `https://www.fanatics.com/?query=${encodeURIComponent(`${team.city} ${team.name} memorabilia`)}`,
          },
        ];
      }

      let filtered = resolvedProducts;
      if (category && category !== "all") {
        filtered = filtered.filter(p => p.category.toLowerCase() === category.toLowerCase());
      }
      if (search) {
        const q = search.toLowerCase();
        filtered = filtered.filter(p =>
          p.name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          (p.brand && p.brand.toLowerCase().includes(q)) ||
          (p.teamLabel && p.teamLabel.toLowerCase().includes(q))
        );
      }

      res.json({ products: filtered });
    } catch (err: any) {
      console.error("API error in /api/merchandise:", err);
      res.status(500).json({ error: err.message, products: [] });
    }
  });

  // In-memory cache for live ESPN NFL upcoming schedule (5 minute TTL)
  let espnScheduleCache: { fetchedAt: number; events: any[] } = { fetchedAt: 0, events: [] };

  const formatEspnDateYmd = (d: Date) => {
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, "0");
    const day = String(d.getUTCDate()).padStart(2, "0");
    return `${y}${m}${day}`;
  };

  const fetchUpcomingEspnGames = async (): Promise<any[]> => {
    const now = Date.now();
    if (now - espnScheduleCache.fetchedAt < 5 * 60 * 1000 && espnScheduleCache.events.length > 0) {
      return espnScheduleCache.events;
    }

    const startDate = new Date(now - 24 * 3600 * 1000);
    const endDate = new Date(now + 35 * 24 * 3600 * 1000);
    const rangeParam = `${formatEspnDateYmd(startDate)}-${formatEspnDateYmd(endDate)}`;

    const urls = [
      `https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?dates=${rangeParam}&limit=100`,
      `https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard`,
    ];

    const collectedMap = new Map<string, any>();

    await Promise.all(
      urls.map(async (url) => {
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 4500);
          const resp = await fetch(url, { signal: controller.signal });
          clearTimeout(timer);
          if (!resp.ok) return;
          const json: any = await resp.json();
          const eventsRaw: any[] = json?.events || [];

          for (const ev of eventsRaw) {
            const comp = ev?.competitions?.[0];
            if (!comp) continue;
            const state = comp?.status?.type?.state || ev?.status?.type?.state || "pre";
            const kickoffIso = ev?.date;
            const kickoffMs = kickoffIso ? new Date(kickoffIso).getTime() : 0;
            if (!kickoffMs || kickoffMs < now - 3 * 3600 * 1000 || state === "post") continue;

            const competitors: any[] = comp?.competitors || [];
            const homeComp = competitors.find((c: any) => c.homeAway === "home") || competitors[0];
            const awayComp = competitors.find((c: any) => c.homeAway === "away") || competitors[1];
            if (!homeComp || !awayComp) continue;

            const homeAbbr = String(homeComp?.team?.abbreviation || "NFL").toUpperCase();
            const awayAbbr = String(awayComp?.team?.abbreviation || "NFL").toUpperCase();
            const homeName = homeComp?.team?.name || homeComp?.team?.shortDisplayName || TEAM_NAMES[homeAbbr] || homeAbbr;
            const awayName = awayComp?.team?.name || awayComp?.team?.shortDisplayName || TEAM_NAMES[awayAbbr] || awayAbbr;
            const homeCity = homeComp?.team?.location || TEAM_CITIES[homeAbbr] || "";
            const awayCity = awayComp?.team?.location || TEAM_CITIES[awayAbbr] || "";

            const venueObj = TEAM_VENUES_SERVER[homeAbbr];
            const stadium = comp?.venue?.fullName || venueObj?.stadium || "NFL Stadium";
            const cityParts = [comp?.venue?.address?.city, comp?.venue?.address?.state].filter(Boolean);
            const city = cityParts.length > 0 ? cityParts.join(", ") : venueObj?.city || "USA";

            const broadcast =
              comp?.broadcasts?.[0]?.names?.join(" / ") ||
              comp?.geoBroadcasts?.[0]?.media?.shortName ||
              "NFL";

            const kickoffDateObj = new Date(kickoffIso);
            const etDateStr = kickoffDateObj.toLocaleDateString("en-CA", { timeZone: "America/New_York" });
            const etTimeStr = kickoffDateObj.toLocaleTimeString("en-US", {
              timeZone: "America/New_York",
              hour: "numeric",
              minute: "2-digit",
              hour12: true,
            }) + " ET";

            const weekNum = ev?.week?.number || json?.week?.number || 0;
            const seasonType = ev?.season?.type || json?.season?.type || 2;
            const weekText =
              seasonType === 3
                ? ev?.season?.slug || "NFL Playoffs"
                : weekNum
                ? `Week ${weekNum}`
                : "Regular Season";

            const isPrimetime = /prime|nbc|espn|netflix|nfln|abc/i.test(broadcast) || kickoffDateObj.getUTCHours() >= 22 || kickoffDateObj.getUTCHours() <= 4;
            const isHoliday = /-12-24|-12-25|-12-31|-01-01/.test(etDateStr);

            const basePrice = venueObj?.basePrice || 135;
            const marketMult = (marketPrices[homeAbbr] || 80) / 80;
            const cheapestPrice = Math.max(78, Math.round(basePrice * (0.85 + marketMult * 0.2) * (isPrimetime ? 1.15 : 1)));
            const lowerBowlPrice = Math.round(cheapestPrice * 1.9);
            const clubPrice = Math.round(cheapestPrice * 2.85);
            const vipPrice = Math.round(cheapestPrice * 4.5);

            const homeRec = homeComp?.records?.[0]?.summary || "";
            const awayRec = awayComp?.records?.[0]?.summary || "";

            const eventId = `espn-${ev.id}`;
            collectedMap.set(eventId, {
              id: eventId,
              name: `${awayCity} ${awayName} at ${homeCity} ${homeName}`.trim(),
              homeTeam: homeName,
              awayTeam: awayName,
              homeFull: `${homeCity} ${homeName}`.trim(),
              awayFull: `${awayCity} ${awayName}`.trim(),
              homeAbbr,
              awayAbbr,
              homeRecord: homeRec,
              awayRecord: awayRec,
              homeLogo: homeComp?.team?.logo || `https://a.espncdn.com/i/teamlogos/nfl/500/${homeAbbr.toLowerCase()}.png`,
              awayLogo: awayComp?.team?.logo || `https://a.espncdn.com/i/teamlogos/nfl/500/${awayAbbr.toLowerCase()}.png`,
              stadium,
              city,
              date: etDateStr,
              kickoffIso,
              time: etTimeStr,
              weekNumber: weekNum,
              weekLabel: isHoliday ? `${weekText} · Holiday Primetime` : weekText,
              broadcast,
              competition: `${weekText} · ${broadcast}`,
              status: state === "in" ? `LIVE · ${comp?.status?.type?.shortDetail || "In Progress"}` : isPrimetime ? "Primetime Showcase" : "Box Office Open",
              isLive: state === "in",
              isPrimetime,
              isHoliday,
              location: `${stadium}, ${city}`,
              availableListings: 22 + (Number(String(ev.id).slice(-2)) % 58 || 14),
              winProbability: {
                home: "54.0%",
                away: "46.0%",
                homeTeam: homeName,
                awayTeam: awayName,
              },
              cheapestPrice,
              lowerBowlPrice,
              clubPrice,
              vipPrice,
              seatDetails: "Verified Sec 100–300",
              imageKey: "primetime_stadium",
              url: `https://www.ticketmaster.com/search?q=${encodeURIComponent(`${homeCity} ${homeName} tickets`)}`,
              isResale: Number(String(ev.id).slice(-1)) % 3 === 1,
            });
          }
        } catch {
          // Graceful skip on timeout/offline
        }
      })
    );

    const parsed = Array.from(collectedMap.values()).sort(
      (a, b) => new Date(a.kickoffIso).getTime() - new Date(b.kickoffIso).getTime()
    );
    if (parsed.length > 0) {
      espnScheduleCache = { fetchedAt: now, events: parsed };
    }
    return parsed;
  };

  const buildVerified2026FallbackGames = (nowMs = Date.now()) => {
    const rawSchedule = [
      // Week 14 (Dec 10 – Dec 14, 2026)
      { id: "nfl-2026-w14-min-ne", weekNumber: 14, weekLabel: "Week 14 · Thursday Night Football", awayAbbr: "MIN", homeAbbr: "NE", date: "2026-12-10", timeEt: "8:15 PM ET", kickoffIso: "2026-12-10T20:15:00-05:00", broadcast: "Prime Video", isPrimetime: true, homeWinPct: 51.4 },
      { id: "nfl-2026-w14-kc-cin", weekNumber: 14, weekLabel: "Week 14 · AFC Showcase", awayAbbr: "KC", homeAbbr: "CIN", date: "2026-12-13", timeEt: "1:00 PM ET", kickoffIso: "2026-12-13T13:00:00-05:00", broadcast: "CBS", homeWinPct: 46.8 },
      { id: "nfl-2026-w14-ind-phi", weekNumber: 14, weekLabel: "Week 14 · Regular Season", awayAbbr: "IND", homeAbbr: "PHI", date: "2026-12-13", timeEt: "1:00 PM ET", kickoffIso: "2026-12-13T13:00:00-05:00", broadcast: "FOX", homeWinPct: 62.5 },
      { id: "nfl-2026-w14-chi-mia", weekNumber: 14, weekLabel: "Week 14 · Regular Season", awayAbbr: "CHI", homeAbbr: "MIA", date: "2026-12-13", timeEt: "1:00 PM ET", kickoffIso: "2026-12-13T13:00:00-05:00", broadcast: "FOX", homeWinPct: 49.2 },
      { id: "nfl-2026-w14-tb-bal", weekNumber: 14, weekLabel: "Week 14 · Regular Season", awayAbbr: "TB", homeAbbr: "BAL", date: "2026-12-13", timeEt: "1:00 PM ET", kickoffIso: "2026-12-13T13:00:00-05:00", broadcast: "CBS", homeWinPct: 58.6 },
      { id: "nfl-2026-w14-hou-was", weekNumber: 14, weekLabel: "Week 14 · Regular Season", awayAbbr: "HOU", homeAbbr: "WAS", date: "2026-12-13", timeEt: "1:00 PM ET", kickoffIso: "2026-12-13T13:00:00-05:00", broadcast: "CBS", homeWinPct: 52.1 },
      { id: "nfl-2026-w14-den-nyj", weekNumber: 14, weekLabel: "Week 14 · Regular Season", awayAbbr: "DEN", homeAbbr: "NYJ", date: "2026-12-13", timeEt: "1:00 PM ET", kickoffIso: "2026-12-13T13:00:00-05:00", broadcast: "CBS", homeWinPct: 45.4 },
      { id: "nfl-2026-w14-ten-det", weekNumber: 14, weekLabel: "Week 14 · Regular Season", awayAbbr: "TEN", homeAbbr: "DET", date: "2026-12-13", timeEt: "1:00 PM ET", kickoffIso: "2026-12-13T13:00:00-05:00", broadcast: "CBS", homeWinPct: 67.3 },
      { id: "nfl-2026-w14-nyg-sea", weekNumber: 14, weekLabel: "Week 14 · Lumen Field", awayAbbr: "NYG", homeAbbr: "SEA", date: "2026-12-13", timeEt: "4:05 PM ET", kickoffIso: "2026-12-13T16:05:00-05:00", broadcast: "FOX", homeWinPct: 64.1 },
      { id: "nfl-2026-w14-lar-sf", weekNumber: 14, weekLabel: "Week 14 · NFC West Clash", awayAbbr: "LAR", homeAbbr: "SF", date: "2026-12-13", timeEt: "4:25 PM ET", kickoffIso: "2026-12-13T16:25:00-05:00", broadcast: "FOX", homeWinPct: 55.9 },
      { id: "nfl-2026-w14-buf-gb", weekNumber: 14, weekLabel: "Week 14 · Sunday Night Football", awayAbbr: "BUF", homeAbbr: "GB", date: "2026-12-13", timeEt: "8:20 PM ET", kickoffIso: "2026-12-13T20:20:00-05:00", broadcast: "NBC", isPrimetime: true, homeWinPct: 50.8 },
      { id: "nfl-2026-w14-pit-jax", weekNumber: 14, weekLabel: "Week 14 · Monday Night Football", awayAbbr: "PIT", homeAbbr: "JAX", date: "2026-12-14", timeEt: "8:15 PM ET", kickoffIso: "2026-12-14T20:15:00-05:00", broadcast: "ESPN", isPrimetime: true, homeWinPct: 47.6 },
      // Week 15 (Dec 17 – Dec 21, 2026)
      { id: "nfl-2026-w15-sf-lac", weekNumber: 15, weekLabel: "Week 15 · Thursday Night Football", awayAbbr: "SF", homeAbbr: "LAC", date: "2026-12-17", timeEt: "8:15 PM ET", kickoffIso: "2026-12-17T20:15:00-05:00", broadcast: "Prime Video", isPrimetime: true, homeWinPct: 48.5 },
      { id: "nfl-2026-w15-sea-phi", weekNumber: 15, weekLabel: "Week 15 · Saturday Spotlight", awayAbbr: "SEA", homeAbbr: "PHI", date: "2026-12-19", timeEt: "5:00 PM ET", kickoffIso: "2026-12-19T17:00:00-05:00", broadcast: "FOX", isPrimetime: true, homeWinPct: 56.4 },
      { id: "nfl-2026-w15-chi-buf", weekNumber: 15, weekLabel: "Week 15 · Saturday Primetime", awayAbbr: "CHI", homeAbbr: "BUF", date: "2026-12-19", timeEt: "8:20 PM ET", kickoffIso: "2026-12-19T20:20:00-05:00", broadcast: "CBS", isPrimetime: true, homeWinPct: 59.1 },
      { id: "nfl-2026-w15-bal-pit", weekNumber: 15, weekLabel: "Week 15 · AFC North Rivalry", awayAbbr: "BAL", homeAbbr: "PIT", date: "2026-12-20", timeEt: "1:00 PM ET", kickoffIso: "2026-12-20T13:00:00-05:00", broadcast: "CBS", homeWinPct: 51.2 },
      { id: "nfl-2026-w15-dal-lar", weekNumber: 15, weekLabel: "Week 15 · Late Window", awayAbbr: "DAL", homeAbbr: "LAR", date: "2026-12-20", timeEt: "4:25 PM ET", kickoffIso: "2026-12-20T16:25:00-05:00", broadcast: "FOX", homeWinPct: 52.4 },
      { id: "nfl-2026-w15-det-min", weekNumber: 15, weekLabel: "Week 15 · Sunday Night Football", awayAbbr: "DET", homeAbbr: "MIN", date: "2026-12-20", timeEt: "8:20 PM ET", kickoffIso: "2026-12-20T20:20:00-05:00", broadcast: "NBC", isPrimetime: true, homeWinPct: 51.0 },
      { id: "nfl-2026-w15-ne-kc", weekNumber: 15, weekLabel: "Week 15 · Monday Night Football", awayAbbr: "NE", homeAbbr: "KC", date: "2026-12-21", timeEt: "8:15 PM ET", kickoffIso: "2026-12-21T20:15:00-05:00", broadcast: "ESPN", isPrimetime: true, homeWinPct: 60.5 },
      // Week 16 (Christmas Tripleheader Dec 24 – Dec 28, 2026)
      { id: "nfl-2026-w16-hou-phi", weekNumber: 16, weekLabel: "Week 16 · Christmas Eve TNF", awayAbbr: "HOU", homeAbbr: "PHI", date: "2026-12-24", timeEt: "8:15 PM ET", kickoffIso: "2026-12-24T20:15:00-05:00", broadcast: "Prime Video", isPrimetime: true, isHoliday: true, homeWinPct: 57.2 },
      { id: "nfl-2026-w16-gb-chi", weekNumber: 16, weekLabel: "Week 16 · Christmas Day Tripleheader", awayAbbr: "GB", homeAbbr: "CHI", date: "2026-12-25", timeEt: "1:00 PM ET", kickoffIso: "2026-12-25T13:00:00-05:00", broadcast: "Netflix", isPrimetime: true, isHoliday: true, homeWinPct: 50.3 },
      { id: "nfl-2026-w16-buf-den", weekNumber: 16, weekLabel: "Week 16 · Christmas Day Tripleheader", awayAbbr: "BUF", homeAbbr: "DEN", date: "2026-12-25", timeEt: "4:30 PM ET", kickoffIso: "2026-12-25T16:30:00-05:00", broadcast: "Netflix", isPrimetime: true, isHoliday: true, homeWinPct: 48.1 },
      { id: "nfl-2026-w16-lar-sea", weekNumber: 16, weekLabel: "Week 16 · Christmas Night Game", awayAbbr: "LAR", homeAbbr: "SEA", date: "2026-12-25", timeEt: "8:15 PM ET", kickoffIso: "2026-12-25T20:15:00-05:00", broadcast: "Netflix", isPrimetime: true, isHoliday: true, homeWinPct: 55.6 },
      { id: "nfl-2026-w16-sf-kc", weekNumber: 16, weekLabel: "Week 16 · Late Window Showcase", awayAbbr: "SF", homeAbbr: "KC", date: "2026-12-27", timeEt: "4:25 PM ET", kickoffIso: "2026-12-27T16:25:00-05:00", broadcast: "CBS", homeWinPct: 54.0 },
      { id: "nfl-2026-w16-jax-dal", weekNumber: 16, weekLabel: "Week 16 · Sunday Night Football", awayAbbr: "JAX", homeAbbr: "DAL", date: "2026-12-27", timeEt: "8:20 PM ET", kickoffIso: "2026-12-27T20:20:00-05:00", broadcast: "NBC", isPrimetime: true, homeWinPct: 57.5 },
      { id: "nfl-2026-w16-nyg-det", weekNumber: 16, weekLabel: "Week 16 · Monday Night Football", awayAbbr: "NYG", homeAbbr: "DET", date: "2026-12-28", timeEt: "8:15 PM ET", kickoffIso: "2026-12-28T20:15:00-05:00", broadcast: "ESPN", isPrimetime: true, homeWinPct: 68.2 },
      // Week 17 (Dec 31, 2026 – Jan 4, 2027)
      { id: "nfl-2026-w17-bal-cin", weekNumber: 17, weekLabel: "Week 17 · New Year's Eve TNF", awayAbbr: "BAL", homeAbbr: "CIN", date: "2026-12-31", timeEt: "8:15 PM ET", kickoffIso: "2026-12-31T20:15:00-05:00", broadcast: "Prime Video", isPrimetime: true, isHoliday: true, homeWinPct: 49.0 },
      { id: "nfl-2026-w17-den-ne", weekNumber: 17, weekLabel: "Week 17 · AFC Contenders", awayAbbr: "DEN", homeAbbr: "NE", date: "2027-01-03", timeEt: "1:00 PM ET", kickoffIso: "2027-01-03T13:00:00-05:00", broadcast: "CBS", homeWinPct: 53.0 },
      { id: "nfl-2026-w17-nyg-dal", weekNumber: 17, weekLabel: "Week 17 · NFC East", awayAbbr: "NYG", homeAbbr: "DAL", date: "2027-01-03", timeEt: "1:00 PM ET", kickoffIso: "2027-01-03T13:00:00-05:00", broadcast: "FOX", homeWinPct: 61.2 },
      { id: "nfl-2026-w17-kc-lac", weekNumber: 17, weekLabel: "Week 17 · AFC West Clash", awayAbbr: "KC", homeAbbr: "LAC", date: "2027-01-03", timeEt: "4:25 PM ET", kickoffIso: "2027-01-03T16:25:00-05:00", broadcast: "CBS", homeWinPct: 47.4 },
      { id: "nfl-2026-w17-phi-sf", weekNumber: 17, weekLabel: "Week 17 · Sunday Night Football", awayAbbr: "PHI", homeAbbr: "SF", date: "2027-01-03", timeEt: "8:20 PM ET", kickoffIso: "2027-01-03T20:20:00-05:00", broadcast: "NBC", isPrimetime: true, homeWinPct: 51.8 },
      { id: "nfl-2026-w17-hou-gb", weekNumber: 17, weekLabel: "Week 17 · Monday Night Football", awayAbbr: "HOU", homeAbbr: "GB", date: "2027-01-04", timeEt: "8:15 PM ET", kickoffIso: "2027-01-04T20:15:00-05:00", broadcast: "ESPN", isPrimetime: true, homeWinPct: 56.5 },
    ];

    const cutoffMs = nowMs - 3 * 3600 * 1000;
    return rawSchedule
      .filter((g) => new Date(g.kickoffIso).getTime() >= cutoffMs)
      .map((g, idx) => {
        const homeTeam = TEAM_NAMES[g.homeAbbr] || g.homeAbbr;
        const awayTeam = TEAM_NAMES[g.awayAbbr] || g.awayAbbr;
        const homeCity = TEAM_CITIES[g.homeAbbr] || "";
        const awayCity = TEAM_CITIES[g.awayAbbr] || "";
        const venue = TEAM_VENUES_SERVER[g.homeAbbr] || { stadium: "NFL Stadium", city: "USA", basePrice: 125 };
        const premiumMult = g.isHoliday ? 1.25 : g.isPrimetime ? 1.15 : 1;
        const cheapestPrice = Math.round(venue.basePrice * premiumMult);
        return {
          id: g.id,
          name: `${awayCity} ${awayTeam} at ${homeCity} ${homeTeam}`,
          homeTeam,
          awayTeam,
          homeFull: `${homeCity} ${homeTeam}`,
          awayFull: `${awayCity} ${awayTeam}`,
          homeAbbr: g.homeAbbr,
          awayAbbr: g.awayAbbr,
          homeLogo: `https://a.espncdn.com/i/teamlogos/nfl/500/${g.homeAbbr.toLowerCase()}.png`,
          awayLogo: `https://a.espncdn.com/i/teamlogos/nfl/500/${g.awayAbbr.toLowerCase()}.png`,
          stadium: venue.stadium,
          city: venue.city,
          date: g.date,
          kickoffIso: g.kickoffIso,
          time: g.timeEt,
          weekNumber: g.weekNumber,
          weekLabel: g.weekLabel,
          broadcast: g.broadcast,
          competition: `${g.weekLabel} · ${g.broadcast}`,
          status: g.isHoliday ? "Holiday Primetime" : g.isPrimetime ? "Primetime Showcase" : "Box Office Open",
          location: `${venue.stadium}, ${venue.city}`,
          isPrimetime: Boolean(g.isPrimetime),
          isHoliday: Boolean(g.isHoliday),
          availableListings: 18 + ((idx * 17) % 64),
          winProbability: {
            home: `${g.homeWinPct.toFixed(1)}%`,
            away: `${(100 - g.homeWinPct).toFixed(1)}%`,
            homeTeam,
            awayTeam,
          },
          cheapestPrice,
          lowerBowlPrice: Math.round(cheapestPrice * 1.9),
          clubPrice: Math.round(cheapestPrice * 2.85),
          vipPrice: Math.round(cheapestPrice * 4.5),
          seatDetails: "Verified Sec 100–300",
          imageKey: "primetime_stadium",
          url: `https://www.ticketmaster.com/search?q=${encodeURIComponent(`${homeCity} ${homeTeam} tickets`)}`,
          isResale: idx % 3 === 1,
        };
      });
  };

  app.get("/api/tickets", async (req, res) => {
    const teamFilter = ((req.query.team as string) || "").trim().toLowerCase();
    const stadiumFilter = ((req.query.stadium as string) || "").trim().toLowerCase();
    const priceMin = req.query.priceMin ? parseFloat(req.query.priceMin as string) : 0;
    const priceMax = req.query.priceMax ? parseFloat(req.query.priceMax as string) : 10000;

    try {
      const espnLive = await fetchUpcomingEspnGames();
      const verifiedSchedule = buildVerified2026FallbackGames();

      // Use live ESPN schedule if it returns games, and backfill any missing future weeks cleanly
      const seenKeys = new Set(
        espnLive.map((g) => `${g.awayAbbr}-${g.homeAbbr}-${g.date}`)
      );
      const merged = [
        ...espnLive,
        ...verifiedSchedule.filter((g) => !seenKeys.has(`${g.awayAbbr}-${g.homeAbbr}-${g.date}`)),
      ].sort((a, b) => new Date(a.kickoffIso).getTime() - new Date(b.kickoffIso).getTime());

      let filtered = merged;
      if (teamFilter) {
        filtered = filtered.filter((g) =>
          (g.name || "").toLowerCase().includes(teamFilter) ||
          (g.homeTeam || "").toLowerCase().includes(teamFilter) ||
          (g.awayTeam || "").toLowerCase().includes(teamFilter) ||
          (g.homeAbbr || "").toLowerCase().includes(teamFilter) ||
          (g.awayAbbr || "").toLowerCase().includes(teamFilter)
        );
      }
      if (stadiumFilter) {
        filtered = filtered.filter((g) =>
          (g.stadium || "").toLowerCase().includes(stadiumFilter) ||
          (g.city || "").toLowerCase().includes(stadiumFilter)
        );
      }
      filtered = filtered.filter((g) => g.cheapestPrice >= priceMin && g.cheapestPrice <= priceMax);

      return res.json({
        events: filtered,
        source: espnLive.length > 0 ? "live-espn-schedule" : "verified-2026-schedule",
      });
    } catch (err: any) {
      const fallback = buildVerified2026FallbackGames().filter(
        (g) => g.cheapestPrice >= priceMin && g.cheapestPrice <= priceMax
      );
      return res.json({ events: fallback, source: "verified-2026-schedule" });
    }
  });

  app.get("/api/prices", (req, res) => {
    res.json(marketPrices);
  });

  app.get("/api/news", (req, res) => {
    const news = [
      { id: 1, title: "Vikings Secure Top Seed in NFC North", summary: "The Minnesota Vikings have officially clinched the NFC North title after a dominant performance.", timestamp: new Date().toISOString() },
      { id: 2, title: "Draft Prospect J.J. McCarthy Rising Boards", summary: "Scouts are calling J.J. McCarthy the most 'pro-ready' quarterback in this year's draft.", timestamp: new Date().toISOString() },
      { id: 3, title: "Market Alert: Chiefs Stock Surges 15%", summary: "Following a key trade, Kansas City stock has reached all-time highs.", timestamp: new Date().toISOString() }
    ];
    res.json(news);
  });

  // WebSocket logic
  wss.on("connection", (ws) => {
    console.log("Client connected to market stream");
    
    // Send initial prices
    ws.send(JSON.stringify({ type: "PRICES_INIT", data: marketPrices }));

    const priceInterval = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: "PRICES_UPDATE", data: marketPrices }));
      }
    }, 2000);

    ws.on("close", () => {
      clearInterval(priceInterval);
    });
  });

  // Market update loop
  setInterval(updateMarketPrices, 2000);

  // Determine if we should serve static files from dist or use Vite middleware
  const isProduction = process.env.NODE_ENV === "production" || process.env.VERCEL === "1";

  if (!isProduction) {
    // Vite middleware for development
    try {
      const { createServer: createViteServer } = await import("vite");
      const vite = await createViteServer({
        server: { middlewareMode: true, hmr: false },
        appType: "spa",
        plugins: [
          {
            name: "disable-vite-client-hmr-ws",
            transform(code, id) {
              if (id.includes("vite/dist/client/client.mjs")) {
                return code.replace(
                  "transport.connect(createHMRHandler(handleMessage));",
                  "/* HMR WebSocket disabled in preview environment */"
                );
              }
            },
          },
        ],
      });
      app.use(vite.middlewares);
    } catch (e) {
      console.error("Vite failed to initialize:", e);
      app.get("*", (req, res) => res.status(500).send("Development server initialization error."));
    }
  } else {
    const distPath = path.resolve(process.cwd(), "dist");
    const indexPath = path.join(distPath, "index.html");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      // Prioritize API routes
      if (req.path.startsWith("/api")) return res.status(404).json({ error: "API route not found" });

      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        const rootIndex = path.resolve(process.cwd(), "index.html");
        if (fs.existsSync(rootIndex)) {
          res.sendFile(rootIndex);
        } else {
          res.status(503).send("Application is starting up, please refresh momentarily.");
        }
      }
    });
  }

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`NFL Exchange Gridiron Server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
