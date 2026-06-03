/**
 * TriNut AI — Lead Capture Backend
 * ─────────────────────────────────
 * Handles form submissions from the website contact section.
 * Saves each lead to a local JSON file and sends an email notification.
 *
 * Setup:
 *   1. cp .env.example .env
 *   2. Fill in your Gmail + App Password in .env
 *   3. npm install
 *   4. npm start
 */

require("dotenv").config();
const express = require("express");
const cors = require("cors");
const nodemailer = require("nodemailer");
const rateLimit = require("express-rate-limit");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3001;
const LEADS_FILE = process.env.LEADS_FILE || "./data/leads.json";

// ── Middleware ────────────────────────────────────────────────────────────────

app.use(express.json());
app.use(
  cors({
    origin: process.env.ALLOWED_ORIGIN || "http://localhost:3000",
    methods: ["GET", "POST"],
    allowedHeaders: ["Content-Type"],
  })
);

// Rate limiting — max 5 form submissions per IP per hour
const submitLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 5,
  message: {
    ok: false,
    error: "Too many submissions from this IP. Please try again later.",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// ── Data Storage ──────────────────────────────────────────────────────────────

function ensureDataDir() {
  const dir = path.dirname(LEADS_FILE);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (!fs.existsSync(LEADS_FILE)) {
    fs.writeFileSync(LEADS_FILE, JSON.stringify([], null, 2));
  }
}

function readLeads() {
  ensureDataDir();
  try {
    return JSON.parse(fs.readFileSync(LEADS_FILE, "utf-8"));
  } catch {
    return [];
  }
}

function saveLead(lead) {
  ensureDataDir();
  const leads = readLeads();
  leads.push(lead);
  fs.writeFileSync(LEADS_FILE, JSON.stringify(leads, null, 2));
}

// ── Email ─────────────────────────────────────────────────────────────────────

function createTransporter() {
  // Using Gmail SMTP — works out of the box with an App Password
  return nodemailer.createTransport({
    service: "gmail",
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

function buildNotificationEmail(lead) {
  const time = new Date(lead.submittedAt).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "full",
    timeStyle: "short",
  });

  return {
    from: `"TriNut AI Website" <${process.env.SMTP_USER}>`,
    to: process.env.NOTIFY_EMAIL,
    subject: `🚀 New Lead: ${lead.name} — ${lead.company || "No company"}`,
    html: `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #f4f4f8; margin: 0; padding: 20px; }
    .card { background: #ffffff; border-radius: 12px; max-width: 600px; margin: 0 auto; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.08); }
    .header { background: linear-gradient(135deg, #7c3aed, #2563eb); padding: 28px 32px; }
    .header h1 { color: #fff; margin: 0; font-size: 20px; font-weight: 700; }
    .header p { color: rgba(255,255,255,0.75); margin: 4px 0 0; font-size: 13px; }
    .body { padding: 28px 32px; }
    .field { margin-bottom: 18px; }
    .label { font-size: 11px; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; color: #9ca3af; margin-bottom: 4px; }
    .value { font-size: 15px; color: #111827; }
    .message-box { background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 14px 16px; font-size: 14px; color: #374151; line-height: 1.6; }
    .footer { border-top: 1px solid #f0f0f0; padding: 16px 32px; background: #fafafa; font-size: 12px; color: #9ca3af; }
    .badge { display: inline-block; background: #ede9fe; color: #7c3aed; font-size: 12px; font-weight: 600; padding: 3px 10px; border-radius: 50px; }
    .divider { border: none; border-top: 1px solid #f0f0f0; margin: 20px 0; }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <h1>New Strategy Call Request</h1>
      <p>Submitted ${time}</p>
    </div>
    <div class="body">
      <div class="field">
        <div class="label">Full Name</div>
        <div class="value">${escapeHtml(lead.name)}</div>
      </div>
      <div class="field">
        <div class="label">Email Address</div>
        <div class="value"><a href="mailto:${escapeHtml(lead.email)}" style="color:#7c3aed">${escapeHtml(lead.email)}</a></div>
      </div>
      ${lead.company ? `
      <div class="field">
        <div class="label">Company</div>
        <div class="value">${escapeHtml(lead.company)}</div>
      </div>` : ""}
      ${lead.industry ? `
      <div class="field">
        <div class="label">Industry</div>
        <div class="value"><span class="badge">${escapeHtml(lead.industry)}</span></div>
      </div>` : ""}
      ${lead.message ? `
      <hr class="divider">
      <div class="field">
        <div class="label">Their Message</div>
        <div class="message-box">${escapeHtml(lead.message)}</div>
      </div>` : ""}
    </div>
    <div class="footer">
      Lead ID: ${lead.id} · TriNut AI CRM · Reply directly to this email to reach ${escapeHtml(lead.name)}.
    </div>
  </div>
</body>
</html>`,
    // Plain text fallback
    text: `New lead from TriNut AI website\n\nName: ${lead.name}\nEmail: ${lead.email}\nCompany: ${lead.company || "—"}\nIndustry: ${lead.industry || "—"}\n\nMessage:\n${lead.message || "—"}\n\nSubmitted: ${time}\nLead ID: ${lead.id}`,
    // Allow direct reply to the lead's email
    replyTo: lead.email,
  };
}

function buildAutoReplyEmail(lead) {
  return {
    from: `"TriNut AI" <${process.env.SMTP_USER}>`,
    to: lead.email,
    subject: `Got your message, ${lead.name.split(" ")[0]} — We'll be in touch`,
    html: `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #f4f4f8; margin: 0; padding: 20px; }
    .card { background: #ffffff; border-radius: 12px; max-width: 560px; margin: 0 auto; overflow: hidden; }
    .header { background: linear-gradient(135deg, #7c3aed, #2563eb); padding: 32px; text-align: center; }
    .logo { color: #fff; font-size: 22px; font-weight: 800; letter-spacing: -0.02em; }
    .body { padding: 32px; color: #374151; font-size: 15px; line-height: 1.7; }
    .body h2 { color: #111827; font-size: 20px; margin: 0 0 12px; }
    .highlight { background: #f5f3ff; border-left: 3px solid #7c3aed; padding: 14px 18px; border-radius: 0 8px 8px 0; margin: 20px 0; font-size: 14px; color: #4c1d95; }
    .footer { padding: 20px 32px; background: #f9fafb; border-top: 1px solid #f0f0f0; font-size: 12px; color: #9ca3af; text-align: center; }
  </style>
</head>
<body>
  <div class="card">
    <div class="header"><div class="logo">TriNut AI</div></div>
    <div class="body">
      <h2>Thanks for reaching out, ${escapeHtml(lead.name.split(" ")[0])}!</h2>
      <p>We've received your message and will get back to you within <strong>1 business day</strong> to schedule your free strategy call.</p>
      <div class="highlight">
        On the call, we'll take a look at your current workflow and show you exactly which parts could be automated — with realistic timelines and honest pricing.
      </div>
      <p>In the meantime, feel free to reply to this email with any questions.</p>
      <p style="margin-top:24px">— The TriNut AI Team</p>
    </div>
    <div class="footer">TriNut AI · hello@trinutai.com · This is an automated confirmation.</div>
  </div>
</body>
</html>`,
    text: `Hi ${lead.name.split(" ")[0]},\n\nThanks for reaching out! We've received your message and will get back to you within 1 business day to schedule your free strategy call.\n\n— The TriNut AI Team`,
  };
}

function escapeHtml(str) {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// ── Validation ────────────────────────────────────────────────────────────────

function validateLead(body) {
  const errors = [];
  const { name, email, company, industry, message } = body;

  if (!name || typeof name !== "string" || name.trim().length < 2) {
    errors.push("Name must be at least 2 characters.");
  }
  if (!email || typeof email !== "string") {
    errors.push("Email is required.");
  } else {
    const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRe.test(email.trim())) errors.push("Invalid email address.");
  }
  if (name && name.trim().length > 100) errors.push("Name is too long.");
  if (email && email.trim().length > 200) errors.push("Email is too long.");
  if (company && company.trim().length > 200) errors.push("Company name is too long.");
  if (message && message.trim().length > 2000) errors.push("Message is too long (max 2000 chars).");

  return errors;
}

// ── Routes ────────────────────────────────────────────────────────────────────

// Health check
app.get("/health", (req, res) => {
  res.json({ ok: true, service: "TriNut AI Backend", timestamp: new Date().toISOString() });
});

// Get all leads (protect this in production with auth middleware)
app.get("/leads", (req, res) => {
  const secret = req.headers["x-admin-secret"];
  if (!secret || secret !== process.env.ADMIN_SECRET) {
    return res.status(401).json({ ok: false, error: "Unauthorized" });
  }
  const leads = readLeads();
  res.json({ ok: true, count: leads.length, leads });
});

// Submit a lead
app.post("/contact", submitLimiter, async (req, res) => {
  const errors = validateLead(req.body);
  if (errors.length > 0) {
    return res.status(400).json({ ok: false, errors });
  }

  const lead = {
    id: `lead_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: req.body.name.trim(),
    email: req.body.email.trim().toLowerCase(),
    company: req.body.company?.trim() || "",
    industry: req.body.industry?.trim() || "",
    message: req.body.message?.trim() || "",
    submittedAt: new Date().toISOString(),
    ip: req.ip,
  };

  // 1. Save to file
  try {
    saveLead(lead);
    console.log(`✅ Lead saved: ${lead.name} <${lead.email}> [${lead.id}]`);
  } catch (err) {
    console.error("Failed to save lead:", err);
    return res.status(500).json({ ok: false, error: "Failed to save submission. Please try again." });
  }

  // 2. Send emails (non-blocking — don't fail the response if email fails)
  if (process.env.SMTP_USER && process.env.SMTP_PASS) {
    const transporter = createTransporter();

    // Notification to you
    transporter.sendMail(buildNotificationEmail(lead)).then(() => {
      console.log(`📧 Notification sent to ${process.env.NOTIFY_EMAIL}`);
    }).catch((err) => {
      console.error("Notification email failed:", err.message);
    });

    // Auto-reply to the lead
    transporter.sendMail(buildAutoReplyEmail(lead)).then(() => {
      console.log(`📧 Auto-reply sent to ${lead.email}`);
    }).catch((err) => {
      console.error("Auto-reply email failed:", err.message);
    });
  } else {
    console.warn("⚠️  SMTP not configured — emails skipped. Set SMTP_USER and SMTP_PASS in .env");
  }

  res.status(201).json({
    ok: true,
    message: "Thanks! We'll be in touch within 1 business day.",
    leadId: lead.id,
  });
});

// ── Start ─────────────────────────────────────────────────────────────────────

ensureDataDir();
app.listen(PORT, () => {
  console.log(`\n🤖 TriNut AI Backend running on http://localhost:${PORT}`);
  console.log(`   Health: http://localhost:${PORT}/health`);
  console.log(`   Leads stored at: ${path.resolve(LEADS_FILE)}`);
  if (!process.env.SMTP_USER) {
    console.warn("   ⚠️  Email not configured — set SMTP_USER/SMTP_PASS in .env to enable notifications");
  }
  console.log("");
});
