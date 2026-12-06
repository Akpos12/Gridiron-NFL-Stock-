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

  app.get("/api/merchandise", (req, res) => {
    try {
      const teamId = (req.query.team as string) || "MIN";
      const search = (req.query.search as string) || "";
      const category = (req.query.category as string) || "all";

      const team = TEAM_NAMES[teamId] 
        ? { id: teamId, name: TEAM_NAMES[teamId], city: TEAM_CITIES[teamId] } 
        : { id: "MIN", name: "Vikings", city: "Minnesota" };
      
      const star = TEAM_STARS[team.id] || { player: "Justin Jefferson", number: "18", jerseyName: "Justin Jefferson Game Jersey" };

      const baseProducts = [
        {
          id: `m-${team.id}-jersey`,
          name: `${team.city} ${team.name} ${star.jerseyName}`,
          description: `Authentic Nike Vapor Elite jersey featuring premium stitched graphics for franchise star ${star.player} (#${star.number}). On-field specifications.`,
          basePrice: 175,
          category: "jerseys",
          discount: 10,
          image: team.id === "SEA"
            ? "/postimages/Seattle-Seahawks-Dk-Metcalf-14-Nfl-Jersey-Grosse-L-Neu-Mit-Etikett.jpg"
            : "/postimages/339feabb3b77fc4fd27637e3e0791cc9jersey.jpg",
          inStock: true,
          trending: true,
          rating: 4.9,
          reviewsCount: 142
        },
        {
          id: `m-${team.id}-hoodie`,
          name: `${team.city} ${team.name} Tech Fleece Sideline Hoodie`,
          description: `Official NFL Sideline technical performance wear. Engineered with Therma-FIT double-brushed premium comfort fabric.`,
          basePrice: 85,
          category: "hoodies",
          discount: 15,
          image: team.id === "SEA"
            ? "/postimages/Seattle-Seahawks-Initial-Home-Sideline-Men-s-Nike-Dri-FIT-NFL-Pullover-Hoodie.jpg"
            : "/postimages/5252ceda2d79871dfbdb18431d89a468hoodie.jpg",
          inStock: true,
          trending: false,
          rating: 4.7,
          reviewsCount: 88
        },
        {
          id: `m-${team.id}-helmet`,
          name: `${team.city} ${team.name} Authentic Riddell Speed Replica Helmet`,
          description: `Full-size Riddell replica helmet. Detailed internal padding, 4-point chinstrap, authentic team shell paint and decals. Great for office display.`,
          basePrice: 350,
          category: "helmets",
          discount: 0,
          image: team.id === "SEA"
            ? "/postimages/(Autographed)-Seahawks-Steve-Largent-HOF-1995-Signed-Lunar-Speed-Mini-Helmet-BAS-Witnessed.jpg"
            : "/postimages/535f637d8a827845da41c33e6f994795helmet.jpg",
          inStock: true,
          trending: false,
          rating: 4.8,
          reviewsCount: 31
        },
        {
          id: `m-${team.id}-helmet-mini`,
          name: team.id === "SEA"
            ? `Seahawks Steve Largent HOF Signed Lunar Speed Mini Helmet (BAS Witnessed)`
            : `${team.city} ${team.name} On-Field Speed Mini Helmet Collector Edition`,
          description: team.id === "SEA"
            ? `Certified authentic autographed Seattle Seahawks Lunar Eclipse Speed mini helmet signed by Pro Football Hall of Famer Steve Largent (HOF 1995). BAS Witnessed with certificate.`
            : `Official 1/2 scale replica mini helmet featuring high-gloss team shell and face mask. Ideal for autographs and office showcases.`,
          basePrice: team.id === "SEA" ? 185 : 42,
          category: "helmets",
          discount: 5,
          image: team.id === "SEA"
            ? "/postimages/(Autographed)-Seahawks-Steve-Largent-HOF-1995-Signed-Lunar-Speed-Mini-Helmet-BAS-Witnessed.jpg"
            : "/postimages/535f637d8a827845da41c33e6f994795helmet.jpg",
          inStock: true,
          trending: false,
          rating: 4.9,
          reviewsCount: 64
        },
        {
          id: `m-${team.id}-hat`,
          name: team.id === "SEA"
            ? `Seattle Seahawks NFL Essentials 39THIRTY Stretch Fit Cap`
            : `${team.city} ${team.name} Nike Sideline Club Adjustable Cap`,
          description: team.id === "SEA"
            ? `Official New Era Seattle Seahawks 39THIRTY stretch fit cap in dark navy with raised embroidered team logo and structured contoured crown.`
            : `Relaxed fit adjustable hat with premium raised embroidery of the official ${team.name} logo. High breathability mesh cells.`,
          basePrice: 35,
          category: "hats",
          discount: 5,
          image: team.id === "SEA"
            ? "/postimages/Seattle-Seahawks-NFL-Essentials-39THIRTY-Stretch-Fit-ML.jpg"
            : "/postimages/1528e7dd107557d7b35d48f4a8564c99cap.jpg",
          inStock: true,
          trending: true,
          rating: 4.8,
          reviewsCount: 215
        },
        {
          id: `m-${team.id}-beanie`,
          name: `${team.city} ${team.name} Official Sideline Cold Weather Knit Beanie`,
          description: `Official Sideline fleece-lined knit cap with pom and embroidered team logo for maximum winter comfort.`,
          basePrice: 32,
          category: "hats",
          discount: 0,
          image: team.id === "SEA"
            ? "/postimages/Seattle-Seahawks-NFL-Essentials-39THIRTY-Stretch-Fit-ML.jpg"
            : "/postimages/1528e7dd107557d7b35d48f4a8564c99cap.jpg",
          inStock: true,
          trending: false,
          rating: 4.8,
          reviewsCount: 94
        },
        {
          id: `m-${team.id}-memorabilia`,
          name: team.id === "NE"
            ? `New England Patriots Official Signed Merchandise Collection`
            : (team.id === "SEA"
              ? `DK Metcalf Autographed Seahawks Official Football`
              : `${star.player} Autographed Duke Official NFL Wilson Football`),
          description: team.id === "NE"
            ? `Certified authentic autographed official New England Patriots collector's vault piece with tamper-evident hologram, certificate of authenticity (COA), and presentation display.`
            : (team.id === "SEA"
              ? `Certified authentic autographed official Wilson NFL leather football signed personally by star athlete DK Metcalf. Includes tamper-evident hologram.`
              : `Certified authentic autographed official leather Wilson football signed personally by star athlete ${star.player}. Includes certificate.`),
          basePrice: team.id === "NE" ? 3500 : 599,
          category: "memorabilia",
          discount: 0,
          image: team.id === "NE"
            ? "/postimages/460844974351086634.jpg"
            : (team.id === "SEA"
              ? "/postimages/DK-Metcalf-Autographed-Seahawks-Football.jpg"
              : "/postimages/d970707799e1f952db7ea1ea6ddf218bmemo.jpg"),
          images: team.id === "NE" ? [
            "/postimages/460844974351086634.jpg",
            "/postimages/New-England-Patriots.jpg",
            "/postimages/H8897-L411218893-original.jpg",
            "/postimages/59049311-1.jpg",
            "/postimages/s-l1600.jpg",
            "/postimages/original.jpg",
            "/postimages/2545198.jpg"
          ] : undefined,
          isPatriotsSignedMerch: team.id === "NE",
          inStock: true,
          trending: true,
          rating: 5.0,
          reviewsCount: team.id === "NE" ? 64 : 12
        },
        {
          id: `m-${team.id}-signed-photo`,
          name: team.id === "SEA"
            ? `DK Metcalf Signed Seahawks Framed 16x20 Stretched Canvas (Beckett W/Holo)`
            : `${star.player} Framed 16x20 Autographed Action Photo & Coin Collection`,
          description: team.id === "SEA"
            ? `Custom framed 16x20 stretched canvas signed personally by DK Metcalf with Beckett Witnessed Authentication and serialized holographic verification.`
            : `Custom framed 16x20 photo personally signed by ${star.player}, featuring dual minted 39mm silver-plated team coins and COA.`,
          basePrice: 280,
          category: "memorabilia",
          discount: 10,
          image: team.id === "SEA"
            ? "/postimages/DK-Metcalf-Signed-Seattle-Seahawks-Framed-16x20-Stretched-Canvas-Beckett-W-Holo.jpg"
            : "/postimages/d970707799e1f952db7ea1ea6ddf218bmemo.jpg",
          inStock: true,
          trending: false,
          rating: 4.9,
          reviewsCount: 28
        },
        {
          id: `m-${team.id}-limited`,
          name: team.id === "SEA"
            ? `Pro Standard Seahawks Old English Rib Wool Varsity Jacket`
            : `${team.city} ${team.name} Varsity Wool & Leather Heritage Jacket`,
          description: team.id === "SEA"
            ? `Official Pro Standard NFL varsity jacket in Midnight Navy & White. Premium rib wool body, genuine leather sleeves, custom Old English chenille chest patch.`
            : `Extremely limited historical release. Full grain premium leather sleeves, heavy melton wool, direct satin stitching design.`,
          basePrice: 450,
          category: "limited",
          discount: 20,
          image: team.id === "SEA"
            ? "/postimages/Pro-Standard-NFL-SEATTLE-SEAHAWKS-OLD-ENGLISH-MEN-S-RIB-WOOL-VARSITY-JACKET-(MIDNIGHT-NAVY-WHITE)-M.jpg"
            : "/postimages/4bbf77eabd2406831269772d206b3186.jpg",
          inStock: true,
          trending: false,
          rating: 4.9,
          reviewsCount: 19
        },
        {
          id: `m-${team.id}-pass-regular`,
          name: `${team.city} ${team.name} Full Season Pass (Lower Bowl Reserved)`,
          description: `Guaranteed lower bowl seat allocation for all home games + pre-season access + 15% in-stadium merchandise discount.`,
          basePrice: 1850,
          category: "season_pass",
          discount: 10,
          image: team.id === "SEA" 
            ? "/postimages/1417fbb0e328f1a5932e49913ac23af2sea.jpg" 
            : "https://images.unsplash.com/photo-1540747913346-19e32dc3e97e?auto=format&fit=crop&q=80&w=800",
          inStock: true,
          trending: true,
          rating: 5.0,
          reviewsCount: 56
        },
        {
          id: `m-${team.id}-pass-vip`,
          name: `${team.city} ${team.name} VIP Sideline & Tunnel Season Pass`,
          description: `All-access VIP pass: Sideline pre-game access, VIP parking, tunnel walk, complimentary dining in the Owners' Lounge for all home games.`,
          basePrice: 4800,
          category: "season_pass",
          discount: 5,
          image: team.id === "SEA" 
            ? "/postimages/146bf6266e6b98ad33cc56df4d0abeb3ssss.jpg" 
            : "https://images.unsplash.com/photo-1574629810360-7efbbe195018?auto=format&fit=crop&q=80&w=800",
          inStock: true,
          trending: true,
          rating: 5.0,
          reviewsCount: 32
        },
        {
          id: `m-${team.id}-pass-club`,
          name: `${team.city} ${team.name} Club Level Pass (Executive Hospitality)`,
          description: `Climate-controlled Club Level access with leather recliners, gourmet buffet, craft beverages & autographed keepsake.`,
          basePrice: 2950,
          category: "season_pass",
          discount: 10,
          image: team.id === "SEA" 
            ? "/postimages/c94bbc7aac5de3ed9a567156e4dbffd8seahawks.jpg" 
            : "https://images.unsplash.com/photo-1551244072-5d12893278ab?auto=format&fit=crop&q=80&w=800",
          inStock: true,
          trending: true,
          rating: 4.9,
          reviewsCount: 24
        },
        {
          id: `m-${team.id}-pass-allaccess`,
          name: `${team.city} ${team.name} All-Franchise Passport`,
          description: `All Home Games + 5 Away Game Lower Bowl Tickets, Dedicated Concierge travel & hotel booking support, Private Suite Access.`,
          basePrice: 8500,
          category: "season_pass",
          discount: 0,
          image: team.id === "SEA" 
            ? "https://res.cloudinary.com/dxq7dktn4/image/upload/v1784922234/videoframe_000_ylyaeo.png" 
            : "https://images.unsplash.com/photo-1566577739112-5180d4bf9390?auto=format&fit=crop&q=80&w=800",
          inStock: true,
          trending: true,
          rating: 5.0,
          reviewsCount: 18
        }
      ];

      const currentPrice = marketPrices[team.id] || 100;
      const ratio = currentPrice / 100;

      const resolvedProducts = baseProducts.map(p => {
        const searchStr = encodeURIComponent(`${team.city} ${team.name} ${p.category}`);
        const purchaseUrl = `https://www.nflshop.com/?query=${searchStr}`;

        if (p.isPatriotsSignedMerch) {
          return {
            ...p,
            price: 3500.00,
            originalPrice: 3500.00,
            purchaseUrl
          };
        }

        const livePrice = Number((p.basePrice * ratio).toFixed(2));
        const finalPrice = p.discount > 0 ? Number((livePrice * (1 - p.discount / 100)).toFixed(2)) : livePrice;

        return {
          ...p,
          price: finalPrice,
          originalPrice: livePrice,
          purchaseUrl
        };
      });

      let filtered = resolvedProducts;
      if (category && category !== "all") {
        filtered = filtered.filter(p => p.category.toLowerCase() === category.toLowerCase());
      }
      if (search) {
        const q = search.toLowerCase();
        filtered = filtered.filter(p => p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q));
      }

      res.json({ products: filtered });
    } catch (err: any) {
      console.error("API error in /api/merchandise:", err);
      res.status(500).json({ error: err.message, products: [] });
    }
  });

  app.get("/api/tickets", async (req, res) => {
    const apiKey = process.env.TICKETMASTER_API_KEY;
    const teamFilter = req.query.team as string;
    const stadiumFilter = req.query.stadium as string;
    const priceMin = req.query.priceMin ? parseFloat(req.query.priceMin as string) : 0;
    const priceMax = req.query.priceMax ? parseFloat(req.query.priceMax as string) : 10000;

    function isGamePlayed(dateStr: string, timeStr?: string): boolean {
      if (!dateStr || dateStr === "TBA") return false;
      try {
        const now = new Date();
        const parts = dateStr.split("-").map(p => parseInt(p, 10));
        if (parts.length === 3) {
          const year = parts[0];
          const month = parts[1] - 1;
          const day = parts[2];

          let hours = 23;
          let minutes = 59;

          if (timeStr && timeStr !== "TBA") {
            const timeClean = timeStr.trim().toLowerCase();
            if (timeClean.includes("am") || timeClean.includes("pm")) {
              const isPM = timeClean.includes("pm");
              const timeDigits = timeClean.replace(/[^0-9:]/g, "");
              const [hStr, mStr] = timeDigits.split(":");
              let parsedH = parseInt(hStr || "0", 10);
              const parsedM = parseInt(mStr || "0", 10);
              if (isPM && parsedH < 12) parsedH += 12;
              if (!isPM && parsedH === 12) parsedH = 0;
              hours = parsedH;
              minutes = parsedM;
            } else if (timeClean.includes(":")) {
              const [hStr, mStr] = timeClean.split(":");
              hours = parseInt(hStr || "0", 10);
              minutes = parseInt(mStr || "0", 10);
            }
          }

          const gameDateTime = new Date(year, month, day, hours, minutes, 0);
          return gameDateTime.getTime() <= now.getTime();
        }
        const d = new Date(dateStr);
        return !isNaN(d.getTime()) && d.getTime() <= now.getTime();
      } catch (e) {
        return false;
      }
    }

    const fallbackGames = [
      {
        id: "tm-sea-lac-oct4",
        name: "Seattle Seahawks vs Los Angeles Chargers",
        homeTeam: "Seahawks",
        awayTeam: "Chargers",
        stadium: "Lumen Field",
        city: "Seattle, WA",
        date: "2026-10-04",
        time: "1:25 PM PDT (4:25 PM ET)",
        competition: "NFL Regular Season · Week 4",
        status: "Today · Sun, Oct 4 · 1:25 PM PDT (4:25 PM ET)",
        location: "Lumen Field, Seattle, WA",
        winProbability: {
          home: "56.8%",
          away: "43.2%",
          homeTeam: "Seahawks",
          awayTeam: "Chargers"
        },
        cheapestPrice: 300,
        vipPrice: 850,
        seasonPassPrice: 4500,
        url: "https://www.ticketmaster.com/seattle-seahawks-tickets/artist/806020",
        image: "/postimages/IMG-0463.jpg",
        isResale: false
      },
      {
        id: "tm-sea-training-session",
        name: "Seattle Seahawks Official Training Session Access",
        homeTeam: "Seahawks",
        awayTeam: "Training Camp",
        stadium: "Virginia Mason Athletic Center (VMAC)",
        city: "Renton, WA",
        date: "2026-08-20",
        time: "9:30 AM",
        competition: "Official NFL Training Camp & Practice Access",
        status: "Daily Live Access · 9:30 AM",
        location: "Virginia Mason Athletic Center (VMAC), Renton, WA",
        winProbability: {
          home: "100%",
          away: "0%",
          homeTeam: "Seahawks",
          awayTeam: "Scrimmage"
        },
        cheapestPrice: 250,
        vipPrice: 450,
        seasonPassPrice: 750,
        url: "https://www.seahawks.com/tickets/",
        image: "/postimages/341007003061882166.jpg",
        isResale: false
      },
      {
        id: "tm-sea-lv-pre",
        name: "Seattle Seahawks vs Las Vegas Raiders",
        homeTeam: "Seahawks",
        awayTeam: "Raiders",
        stadium: "Lumen Field",
        city: "Seattle, WA",
        date: "2026-08-22",
        time: "5:00 PM",
        competition: "Pre Season Week 3 · NFL",
        status: "Upcoming · Sat 5:00 PM",
        location: "Lumen Field, Seattle",
        winProbability: {
          home: "58.2%",
          away: "41.8%",
          homeTeam: "Seahawks",
          awayTeam: "Raiders"
        },
        cheapestPrice: 1200,
        vipPrice: 5000,
        seasonPassPrice: 8000,
        url: "https://www.ticketmaster.com/seattle-seahawks-tickets/artist/806020",
        image: "/postimages/IMG-0463.jpg",
        isResale: false
      },
      {
        id: "tm-sea-ne-sep10",
        name: "Seattle Seahawks vs New England Patriots",
        homeTeam: "Seahawks",
        awayTeam: "Patriots",
        stadium: "Lumen Field",
        city: "Seattle, WA",
        date: "2026-09-09",
        time: "8:20 PM ET / 5:20 PM PT",
        competition: "NFL Regular Season · Primetime",
        status: "Wed, Sept 9 · 8:20 PM ET (5:20 PM PT)",
        location: "Lumen Field, Seattle",
        venue: "Lumen Field, Seattle",
        timezone: "8:20 PM Eastern Time (ET) · 5:20 PM Pacific Time (PT)",
        winProbability: {
          home: "58.0%",
          away: "42.0%",
          homeTeam: "Seahawks",
          awayTeam: "Patriots"
        },
        cheapestPrice: 1000,
        vipPrice: 2500,
        sidelinePassPrice: 1200,
        seasonPassPrice: 8000,
        url: "https://www.ticketmaster.com/seattle-seahawks-tickets/artist/806020",
        image: "/postimages/IMG-0463.jpg",
        venueMapImage: "/postimages/IMG-0464.jpg",
        seatDetails: "Sec 333SR–100 · Row SR–A · Seat assigned at selection",
        isResale: true
      },
      {
        id: "tm-sea-sf-wk1",
        name: "Seattle Seahawks vs San Francisco 49ers",
        homeTeam: "Seahawks",
        awayTeam: "49ers",
        stadium: "Lumen Field",
        city: "Seattle, WA",
        date: "2026-09-13",
        time: "1:05 PM",
        competition: "NFL Week 1 · Regular Season Opener",
        status: "Season Opener · 1:05 PM",
        location: "Lumen Field, Seattle",
        winProbability: {
          home: "52.0%",
          away: "48.0%",
          homeTeam: "Seahawks",
          awayTeam: "49ers"
        },
        cheapestPrice: 1200,
        vipPrice: 5000,
        seasonPassPrice: 8000,
        url: "https://www.ticketmaster.com/seattle-seahawks-tickets/artist/806020",
        image: "https://images.unsplash.com/photo-1566577739112-5180d4bf9390?auto=format&fit=crop&q=80&w=800",
        isResale: false
      },
      {
        id: "tm-sea-lar-wk2",
        name: "Seattle Seahawks vs Los Angeles Rams",
        homeTeam: "Seahawks",
        awayTeam: "Rams",
        stadium: "Lumen Field",
        city: "Seattle, WA",
        date: "2026-09-20",
        time: "1:25 PM",
        competition: "NFL Week 2 · NFC West Showdown",
        status: "Upcoming · 1:25 PM",
        location: "Lumen Field, Seattle",
        winProbability: {
          home: "55.4%",
          away: "44.6%",
          homeTeam: "Seahawks",
          awayTeam: "Rams"
        },
        cheapestPrice: 1200,
        vipPrice: 5000,
        seasonPassPrice: 8000,
        url: "https://www.ticketmaster.com/seattle-seahawks-tickets/artist/806020",
        image: "https://images.unsplash.com/photo-1587280501635-68a0e82cd5ff?auto=format&fit=crop&q=80&w=800",
        isResale: false
      },
      {
        id: "tm-7",
        name: "Minnesota Vikings vs Green Bay Packers",
        homeTeam: "Vikings",
        awayTeam: "Packers",
        stadium: "U.S. Bank Stadium",
        city: "Minneapolis, MN",
        date: "2026-10-04",
        time: "13:00",
        competition: "NFL Week 4 · NFC North",
        status: "Upcoming · 1:00 PM",
        cheapestPrice: 115,
        vipPrice: 800,
        url: "https://www.ticketmaster.com/minnesota-vikings-tickets/artist/805967",
        image: "https://images.unsplash.com/photo-1551244072-5d12893278ab?auto=format&fit=crop&q=80&w=800",
        isResale: false
      },
      {
        id: "tm-1",
        name: "Dallas Cowboys vs Philadelphia Eagles",
        homeTeam: "Cowboys",
        awayTeam: "Eagles",
        stadium: "AT&T Stadium",
        city: "Arlington, TX",
        date: "2026-09-13",
        time: "16:25",
        competition: "NFL Week 1 · NFC East",
        status: "Upcoming · 4:25 PM",
        cheapestPrice: 125,
        vipPrice: 850,
        url: "https://www.ticketmaster.com/dallas-cowboys-tickets/artist/805934",
        image: "/postimages/IMG-0463.jpg",
        isResale: false
      },
      {
        id: "tm-2",
        name: "Kansas City Chiefs vs Baltimore Ravens",
        homeTeam: "Chiefs",
        awayTeam: "Ravens",
        stadium: "GEHA Field at Arrowhead Stadium",
        city: "Kansas City, MO",
        date: "2026-09-10",
        time: "20:20",
        competition: "NFL Kickoff Game",
        status: "Upcoming · 8:20 PM",
        cheapestPrice: 165,
        vipPrice: 1200,
        url: "https://www.ticketmaster.com/kansas-city-chiefs-tickets/artist/805961",
        image: "https://images.unsplash.com/photo-1569437061241-a848be43cc82?auto=format&fit=crop&q=80&w=800",
        isResale: true
      },
      {
        id: "tm-3",
        name: "San Francisco 49ers vs Los Angeles Rams",
        homeTeam: "49ers",
        awayTeam: "Rams",
        stadium: "Levi's Stadium",
        city: "Santa Clara, CA",
        date: "2026-09-14",
        time: "17:15",
        competition: "Monday Night Football",
        status: "Upcoming · 5:15 PM",
        cheapestPrice: 110,
        vipPrice: 750,
        url: "https://www.ticketmaster.com/san-francisco-49ers-tickets/artist/806018",
        image: "https://images.unsplash.com/photo-1587280501635-68a0e82cd5ff?auto=format&fit=crop&q=80&w=800",
        isResale: false
      },
      {
        id: "tm-4",
        name: "Green Bay Packers vs Chicago Bears",
        homeTeam: "Packers",
        awayTeam: "Bears",
        stadium: "Lambeau Field",
        city: "Green Bay, WI",
        date: "2026-09-20",
        time: "13:00",
        competition: "NFL Week 2 · Historic Rivalry",
        status: "Upcoming · 1:00 PM",
        cheapestPrice: 95,
        vipPrice: 650,
        url: "https://www.ticketmaster.com/green-bay-packers-tickets/artist/805947",
        image: "/postimages/IMG-0463.jpg",
        isResale: false
      },
      {
        id: "tm-5",
        name: "Miami Dolphins vs Buffalo Bills",
        homeTeam: "Dolphins",
        awayTeam: "Bills",
        stadium: "Hard Rock Stadium",
        city: "Miami Gardens, FL",
        date: "2026-09-20",
        time: "13:00",
        competition: "NFL Week 2 · AFC East",
        status: "Upcoming · 1:00 PM",
        cheapestPrice: 85,
        vipPrice: 580,
        url: "https://www.ticketmaster.com/miami-dolphins-tickets/artist/805969",
        image: "https://images.unsplash.com/photo-1566577739112-5180d4bf9390?auto=format&fit=crop&q=80&w=800",
        isResale: true
      },
      {
        id: "tm-6",
        name: "New York Jets vs New England Patriots",
        homeTeam: "Jets",
        awayTeam: "Patriots",
        stadium: "MetLife Stadium",
        city: "East Rutherford, NJ",
        date: "2026-09-24",
        time: "20:15",
        competition: "Thursday Night Football",
        status: "Upcoming · 8:15 PM",
        cheapestPrice: 75,
        vipPrice: 500,
        url: "https://www.ticketmaster.com/new-york-jets-tickets/artist/805987",
        image: "/postimages/IMG-0463.jpg",
        isResale: false
      }
    ];

    const generateFallback = () => {
      // Remove any game that has already been played
      const unplayedGames = fallbackGames.filter(game => !isGamePlayed(game.date, game.time));

      const activeTickets = unplayedGames.map(game => {
        const homeTicker = Object.keys(TEAM_NAMES).find(key => TEAM_NAMES[key].toLowerCase() === game.homeTeam.toLowerCase()) || "MIN";
        const marketPrice = marketPrices[homeTicker] || 100;
        
        const realCheapest = Math.round(game.cheapestPrice * (marketPrice / 100));
        const realVip = Math.round(game.vipPrice * (marketPrice / 100));
        
        return {
          ...game,
          cheapestPrice: realCheapest,
          vipPrice: realVip
        };
      });

      let filtered = activeTickets;
      if (teamFilter) {
        filtered = filtered.filter(g => 
          g.name.toLowerCase().includes(teamFilter.toLowerCase()) || 
          g.homeTeam.toLowerCase().includes(teamFilter.toLowerCase()) ||
          g.awayTeam.toLowerCase().includes(teamFilter.toLowerCase())
        );
      }
      if (stadiumFilter) {
        filtered = filtered.filter(g => g.stadium.toLowerCase().includes(stadiumFilter.toLowerCase()));
      }
      filtered = filtered.filter(g => g.cheapestPrice >= priceMin && g.cheapestPrice <= priceMax);
      return filtered;
    };

    const hasValidKey = apiKey && apiKey.trim() !== "" && !apiKey.toUpperCase().includes("YOUR") && !apiKey.toLowerCase().includes("placeholder");

    if (!hasValidKey) {
      return res.json({ events: generateFallback(), source: "simulated-live" });
    }

    try {
      const tmUrl = `https://app.ticketmaster.com/discovery/v2/events.json?apikey=${apiKey}&keyword=NFL&classificationName=Sports&size=40&sort=date,asc`;
      const response = await fetch(tmUrl);
      if (!response.ok) {
        console.log(`[Ticketmaster Notice] Status returned ${response.status}. Initiating gameday simulated exchange fallback.`);
        return res.json({ events: generateFallback(), source: "live-fallback", error: `Status ${response.status}` });
      }
      const data = await response.json();
      const eventsRaw = data._embedded?.events || [];
      
      const formattedEvents = eventsRaw.map((e: any) => {
        const cheapestPrice = e.priceRanges?.[0]?.min || 75;
        const vipPrice = e.priceRanges?.[0]?.max || (cheapestPrice * 6);
        const city = e._embedded?.venues?.[0]?.city?.name || "USA";
        const state = e._embedded?.venues?.[0]?.state?.stateCode || "";
        const stadium = e._embedded?.venues?.[0]?.name || "Stadium";
        
        return {
          id: e.id,
          name: e.name,
          homeTeam: e.name.split(" vs ")?.[0] || e.name,
          awayTeam: e.name.split(" vs ")?.[1] || "",
          stadium,
          city: `${city}, ${state}`,
          date: e.dates?.start?.localDate || "TBA",
          time: e.dates?.start?.localTime?.substring(0, 5) || "TBA",
          cheapestPrice,
          vipPrice,
          url: e.url || "https://www.ticketmaster.com",
          image: e.images?.[0]?.url || "https://images.unsplash.com/photo-1540747913346-19e32dc3e97e?auto=format&fit=crop&q=80&w=800",
          isResale: e.priceRanges?.[0]?.type === "resale"
        };
      });

      let filtered = formattedEvents.filter((g: any) => !isGamePlayed(g.date, g.time));
      if (teamFilter) {
        filtered = filtered.filter((g: any) => g.name.toLowerCase().includes(teamFilter.toLowerCase()));
      }
      if (stadiumFilter) {
        filtered = filtered.filter((g: any) => g.stadium.toLowerCase().includes(stadiumFilter.toLowerCase()));
      }
      filtered = filtered.filter((g: any) => g.cheapestPrice >= priceMin && g.cheapestPrice <= priceMax);

      return res.json({ events: filtered, source: "live-ticketmaster" });
    } catch (err: any) {
      console.log(`[Ticketmaster Handled Catch] Query failed with: ${err.message}. Initiating fallback.`);
      return res.json({ events: generateFallback(), source: "error-fallback", error: err.message });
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
