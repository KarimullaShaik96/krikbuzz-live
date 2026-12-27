const authService = require('../services/authService');
const { getCookieOptions } = require('../utils/cookies');
const { env } = require('../config/env');

const signup = async (req, res, next) => {
  try {
    const result = await authService.signup(req.body);
    res.cookie(env.cookieName, result.token, getCookieOptions());
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
};

const login = async (req, res, next) => {
  try {
    const result = await authService.login(req.body);
    res.cookie(env.cookieName, result.token, getCookieOptions());
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
};

const logout = async (req, res) => {
  res.clearCookie(env.cookieName, {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: env.isProd ? 'none' : 'lax',
    path: '/',
  });
  res.status(200).json({ status: 'ok', message: 'Logged out successfully.' });
};

const me = async (req, res, next) => {
  try {
    const data = await authService.getDashboardData(req.user.id);
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
};

module.exports = { signup, login, logout, me };
