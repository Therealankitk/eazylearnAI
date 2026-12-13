import nodemailer from 'nodemailer';
import env from '../config/env.js';

let transporter = null;

// Which service sends email: Brevo or Resend (HTTPS, for hosts that block SMTP), else SMTP (e.g. Gmail).
export const mailProvider = () =>
  env.brevoApiKey ? 'brevo' : env.resendApiKey ? 'resend' : env.smtpUser && env.smtpPass ? 'smtp' : null;

export const usesResend = () => mailProvider() === 'resend';

export const isMailConfigured = () => Boolean(mailProvider());

export const getTransporter = () => {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.smtpHost,
      port: env.smtpPort,
      secure: env.smtpPort === 465,
      auth: { user: env.smtpUser, pass: env.smtpPass },
    });
  }
  return transporter;
};

// Resend's shared test sender can only deliver to the Resend account's own address, which suits
// contact messages to ourselves. Set MAIL_FROM after verifying a domain in Resend to send elsewhere.
const RESEND_DEFAULT_FROM = 'EazyLearn AI <onboarding@resend.dev>';

const sendWithResend = async ({ to, replyTo, subject, text, html }) => {
  const reply = replyTo && (typeof replyTo === 'string' ? replyTo : `${String(replyTo.name || '').replace(/["<>\\]/g, '')} <${replyTo.address}>`.trim());
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.resendApiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.mailFrom || RESEND_DEFAULT_FROM, to: [to], subject, text, html, ...(reply && { reply_to: reply }) }),
    signal: AbortSignal.timeout(15000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Resend ${res.status}: ${body.message || body.error || res.statusText}`);
  return body;
};

// "Name <email>" or "email" -> { name, email }
export const parseAddress = (value) => {
  const m = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(value || '');
  return m ? { name: m[1].trim() || 'EazyLearn AI', email: m[2].trim() } : { name: 'EazyLearn AI', email: String(value || '').trim() };
};

// Brevo sends from a sender address verified in your Brevo account: MAIL_FROM, or CONTACT_TO by default.
export const brevoSender = () => parseAddress(env.mailFrom || env.contactTo);

const sendWithBrevo = async ({ to, replyTo, subject, text, html }) => {
  const reply =
    replyTo && (typeof replyTo === 'string' ? { email: replyTo } : { email: replyTo.address, name: String(replyTo.name || '').replace(/["<>\\]/g, '') || undefined });
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': env.brevoApiKey, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ sender: brevoSender(), to: [{ email: to }], subject, textContent: text, htmlContent: html, ...(reply && { replyTo: reply }) }),
    signal: AbortSignal.timeout(15000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Brevo ${res.status}: ${body.message || body.code || res.statusText}`);
  return body;
};

export const sendMail = (message) => {
  const provider = mailProvider();
  if (provider === 'brevo') return sendWithBrevo(message);
  if (provider === 'resend') return sendWithResend(message);
  return getTransporter().sendMail({ from: `"EazyLearn AI" <${env.smtpUser}>`, ...message });
};
