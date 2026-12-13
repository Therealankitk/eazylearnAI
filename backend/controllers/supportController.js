import env from '../config/env.js';
import ContactMessage from '../models/contactMessage.js';
import { isMailConfigured, sendMail } from '../utils/mailer.js';
import { AppError } from '../utils/appError.js';

const oneLine = (s) => String(s).replace(/[\r\n]+/g, ' ').trim();
const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// @route POST /api/support/contact  { name, email, message }
export const contactUs = async (req, res, next) => {
  try {
    const name = oneLine(req.body.name);
    const email = oneLine(req.body.email);
    const message = String(req.body.message).trim();
    const { username: accountUsername, email: accountEmail } = req.user;

    const record = await ContactMessage.create({ userId: req.user._id, name, email, message, accountUsername, accountEmail });

    if (!isMailConfigured()) {
      console.warn('[support] email is not set up (BREVO_API_KEY, RESEND_API_KEY or SMTP_USER / SMTP_PASS); contact message saved but not emailed:', String(record._id));
      throw new AppError("Messages can't be emailed yet because email isn't set up on the server. Your message was saved.", 503);
    }

    const sentAt = new Date().toUTCString();
    const rows = [
      ['Name', name],
      ['Reply-to email', email],
      ['Account username', accountUsername],
      ['Account email', accountEmail],
      ['Sent', sentAt],
    ];

    try {
      await sendMail({
        to: env.contactTo,
        replyTo: { name, address: email },
        subject: `EazyLearn AI — message from ${name}`.slice(0, 150),
        text: `${rows.map(([k, v]) => `${k}: ${v}`).join('\n')}\n\nMessage:\n${message}\n`,
        html: `<table style="font-family:sans-serif;font-size:14px;border-collapse:collapse">${rows
          .map(([k, v]) => `<tr><td style="padding:2px 12px 2px 0;color:#666">${k}</td><td style="padding:2px 0"><b>${escapeHtml(v)}</b></td></tr>`)
          .join('')}</table><p style="font-family:sans-serif;font-size:14px;white-space:pre-wrap;margin-top:16px">${escapeHtml(message)}</p>`,
      });
    } catch (err) {
      console.error('[support] email failed:', err.message);
      await ContactMessage.updateOne({ _id: record._id }, { emailError: err.message.slice(0, 500) });
      throw new AppError("We couldn't send your message right now. Please try again in a little while.", 502);
    }

    await ContactMessage.updateOne({ _id: record._id }, { emailed: true });
    res.status(200).json({ success: true, message: `Thanks! We'll reply to ${email}.` });
  } catch (error) {
    next(error);
  }
};
