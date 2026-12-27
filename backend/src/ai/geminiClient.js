const { GoogleGenerativeAI } = require('@google/generative-ai');
const { env } = require('../config/env');
const { logger } = require('../config/logger');

let cachedClient = null;

const isGeminiConfigured = () => Boolean(env.geminiApiKey && env.geminiApiKey.trim().length > 10);

const getGeminiModel = (options = {}) => {
  if (!isGeminiConfigured()) return null;
  if (!cachedClient) {
    cachedClient = new GoogleGenerativeAI(env.geminiApiKey);
  }
  return cachedClient.getGenerativeModel({
    model: env.geminiModel || 'gemini-2.0-flash',
    ...options,
  });
};

const generateWithTimeout = async (prompt, options = {}, timeoutMs = 8000) => {
  const model = getGeminiModel(options);
  if (!model) return null;

  let timer;
  try {
    const timeoutPromise = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('Gemini API request timed out')), timeoutMs);
    });

    const result = await Promise.race([model.generateContent(prompt), timeoutPromise]);
    const text = result?.response?.text?.();
    return text ? text.trim() : null;
  } catch (err) {
    logger.warn('Gemini call failed, using safe fallback', { error: err.message });
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
};

module.exports = {
  isGeminiConfigured,
  getGeminiModel,
  generateWithTimeout,
};
