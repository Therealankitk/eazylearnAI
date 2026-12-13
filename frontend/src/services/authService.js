import api, { unwrap } from '../utils/api';

const authService = {
  me: () => unwrap(api.get('/api/auth/me')).then((r) => r.data),
  login: (identifier, password) => unwrap(api.post('/api/auth/login', { identifier, password })).then((r) => r.data.user),
  register: (username, email, password) =>
    unwrap(api.post('/api/auth/register', { username, email, password })).then((r) => r.data.user),
  logout: () => unwrap(api.post('/api/auth/logout')),
  logoutAll: () => unwrap(api.post('/api/auth/logout-all')),
  updateProfile: (payload) => unwrap(api.put('/api/auth/profile', payload)),
  changePassword: (currentPassword, newPassword) =>
    unwrap(api.post('/api/auth/change-password', { currentPassword, newPassword })),
  forgotPassword: (email) => unwrap(api.post('/api/auth/forgot-password', { email })),
  checkResetToken: (token) => unwrap(api.post('/api/auth/reset-password/check', { token })).then((r) => r.data.valid),
  resetPassword: (token, password) => unwrap(api.post('/api/auth/reset-password', { token, password })),
};

export default authService;
