import crypto from 'crypto';
import env from '../config/env.js';
import User from '../models/user.js';
import PasswordReset from '../models/passwordReset.js';
import { destroyOtherSessions } from '../middleware/auth.js';
import { isMailConfigured, sendMail } from '../utils/mailer.js';
import { AppError } from '../utils/appError.js';

const LINK_MINUTES = 30;
// At most one reset email per account per minute, so the form can't be used to flood someone's inbox.
const EMAIL_GAP_MS = 60 * 1000;

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');
const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const SENT_MESSAGE = `If an account uses that email, we've sent it a link to reset the password. The link works for ${LINK_MINUTES} minutes.`;
const INVALID_LINK = 'This reset link is invalid or has expired. Please request a new one.';

const resetEmail = (user, link) => ({
  subject: 'Reset your EazyLearn AI password',
  text:
    `Hi ${user.username},\n\n` +
    `Someone (hopefully you) asked to reset the password for your EazyLearn AI account.\n\n` +
    `Open this link to choose a new password (it works for ${LINK_MINUTES} minutes, once):\n${link}\n\n` +
    `If you didn't ask for this, you can ignore this email: your password stays the same.\n`,
  html: `<div style="font-family:sans-serif;font-size:15px;line-height:1.5;color:#1a1a2e;max-width:520px">
<p>Hi ${escapeHtml(user.username)},</p>
<p>Someone (hopefully you) asked to reset the password for your EazyLearn AI account.</p>
<p style="margin:24px 0"><a href="${escapeHtml(link)}" style="background:#2f2a8a;color:#fff;text-decoration:none;padding:12px 22px;border-radius:10px;font-weight:600;display:inline-block">Choose a new password</a></p>
<p style="color:#555;font-size:13px">The link works for ${LINK_MINUTES} minutes and can be used once. If the button doesn't work, copy this address into your browser:<br><span style="word-break:break-all">${escapeHtml(link)}</span></p>
<p style="color:#555;font-size:13px">If you didn't ask for this, you can ignore this email: your password stays the same.</p>
</div>`,
});

const sendResetLink = async (user) => {
  const recent = await PasswordReset.exists({ userId: user._id, createdAt: { $gt: new Date(Date.now() - EMAIL_GAP_MS) } });
  if (recent) return;

  const token = crypto.randomBytes(32).toString('base64url');
  // Only the newest link works.
  await PasswordReset.deleteMany({ userId: user._id });
  await PasswordReset.create({
    userId: user._id,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + LINK_MINUTES * 60 * 1000),
  });
  // The link always points at our own site (APP_URL / CLIENT_URL), never at a host taken from the request.
  await sendMail({ to: user.email, ...resetEmail(user, `${env.appUrl}/reset-password?token=${token}`) });
};

const findValidReset = (token) => {
  if (typeof token !== 'string' || token.length < 20 || token.length > 200) return null;
  return PasswordReset.findOne({ tokenHash: hashToken(token), expiresAt: { $gt: new Date() } });
};

// @route POST /api/auth/forgot-password  { email }
export const forgotPassword = async (req, res, next) => {
  try {
    if (!isMailConfigured()) {
      throw new AppError("Password reset by email isn't available right now. Please try again later.", 503);
    }
    const user = await User.findOne({ email: req.body.email });
    if (user) {
      // Not awaited: the reply takes the same time whether or not the account exists,
      // so the form can't be used to find out who has an account.
      sendResetLink(user).catch((err) => console.error('[auth] password reset email failed:', err.message));
    }
    res.status(200).json({ success: true, message: SENT_MESSAGE });
  } catch (error) {
    next(error);
  }
};

// @route POST /api/auth/reset-password/check  { token }
export const checkResetToken = async (req, res, next) => {
  try {
    const reset = await findValidReset(req.body.token);
    res.status(200).json({ success: true, data: { valid: Boolean(reset) } });
  } catch (error) {
    next(error);
  }
};

// @route POST /api/auth/reset-password  { token, password }
export const resetPassword = async (req, res, next) => {
  try {
    const reset = await findValidReset(req.body.token);
    if (!reset) return res.status(400).json({ success: false, error: INVALID_LINK, statusCode: 400 });

    // Claim the link before using it, so the same link can't be used twice at the same moment.
    const claimed = await PasswordReset.deleteOne({ _id: reset._id });
    const user = claimed.deletedCount ? await User.findById(reset.userId).select('+password') : null;
    if (!user) return res.status(400).json({ success: false, error: INVALID_LINK, statusCode: 400 });

    user.password = req.body.password;
    await user.save();
    await PasswordReset.deleteMany({ userId: user._id });
    // Sign out every device (and drop cached logins): whoever had the old password is locked out.
    await destroyOtherSessions(user._id);

    res.status(200).json({ success: true, message: 'Your password has been changed. Log in with your new password.' });
  } catch (error) {
    next(error);
  }
};
