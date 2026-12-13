import bcrypt from 'bcryptjs';
import User from '../models/user.js';
import Session from '../models/session.js';
import { createSession, destroySession, destroyOtherSessions, forgetUserLogins } from '../middleware/auth.js';

// Used to keep login timing identical whether or not the account exists.
const DUMMY_HASH = '$2b$12$C6UzMDM.H6dfI/f/IKcEeO5Ac6tJ7DNbRrLjsF.9X1wqXl3v.Fq7W';

// @route POST /api/auth/register
export const register = async (req, res, next) => {
  try {
    const { username, email, password } = req.body;

    const existing = await User.findOne({ $or: [{ email }, { username }] }).collation({ locale: 'en', strength: 2 });
    if (existing) {
      return res.status(409).json({
        success: false,
        error: existing.email === email ? 'This email is already registered' : 'This username is already taken',
        statusCode: 409,
      });
    }

    const user = await User.create({ username, email, password });
    await createSession(res, user, req);

    res.status(201).json({ success: true, data: { user: user.toPublic() }, message: 'Account created successfully' });
  } catch (error) {
    next(error);
  }
};

// @route POST /api/auth/login
export const login = async (req, res, next) => {
  try {
    const { identifier, password } = req.body;
    const query = identifier.includes('@') ? { email: identifier.toLowerCase() } : { username: identifier };

    const user = await User.findOne(query).collation({ locale: 'en', strength: 2 }).select('+password');
    const valid = user ? await user.matchPassword(password) : (await bcrypt.compare(password, DUMMY_HASH), false);

    if (!user || !valid) {
      return res.status(401).json({ success: false, error: 'Invalid email/username or password', statusCode: 401 });
    }

    await createSession(res, user, req);
    res.status(200).json({ success: true, data: { user: user.toPublic() }, message: 'Logged in successfully' });
  } catch (error) {
    next(error);
  }
};

// @route POST /api/auth/logout
export const logout = async (req, res, next) => {
  try {
    await destroySession(req, res);
    res.status(200).json({ success: true, message: 'Logged out' });
  } catch (error) {
    next(error);
  }
};

// @route POST /api/auth/logout-all
export const logoutAll = async (req, res, next) => {
  try {
    await destroyOtherSessions(req.user._id);
    await destroySession(req, res);
    res.status(200).json({ success: true, message: 'Logged out from all devices' });
  } catch (error) {
    next(error);
  }
};

// @route GET /api/auth/me
export const getProfile = async (req, res, next) => {
  try {
    const activeSessions = await Session.countDocuments({ userId: req.user._id, expiresAt: { $gt: new Date() } });
    res.status(200).json({ success: true, data: { ...req.user.toPublic(), activeSessions } });
  } catch (error) {
    next(error);
  }
};

// @route PUT /api/auth/profile
export const updateProfile = async (req, res, next) => {
  try {
    const { username, email } = req.body;
    const user = req.user;

    if (username && username !== user.username) {
      const taken = await User.exists({ username, _id: { $ne: user._id } }).collation({ locale: 'en', strength: 2 });
      if (taken) return res.status(409).json({ success: false, error: 'This username is already taken', statusCode: 409 });
      user.username = username;
    }
    if (email && email !== user.email) {
      const taken = await User.exists({ email, _id: { $ne: user._id } });
      if (taken) return res.status(409).json({ success: false, error: 'This email is already registered', statusCode: 409 });
      user.email = email;
    }

    await user.save();
    forgetUserLogins(user._id);
    res.status(200).json({ success: true, data: user.toPublic(), message: 'Profile updated' });
  } catch (error) {
    next(error);
  }
};

// @route POST /api/auth/change-password
export const changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const user = await User.findById(req.user._id).select('+password');

    if (!(await user.matchPassword(currentPassword))) {
      return res.status(400).json({ success: false, error: 'Current password is incorrect', statusCode: 400 });
    }
    if (await user.matchPassword(newPassword)) {
      return res.status(400).json({ success: false, error: 'New password must be different from the current one', statusCode: 400 });
    }

    user.password = newPassword;
    await user.save();
    forgetUserLogins(user._id);
    // Sign out every other device; keep this one logged in.
    await destroyOtherSessions(user._id, req.session._id);

    res.status(200).json({ success: true, message: 'Password changed. Other devices have been signed out.' });
  } catch (error) {
    next(error);
  }
};
