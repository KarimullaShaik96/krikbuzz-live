const { generateWithTimeout, isGeminiConfigured } = require('./geminiClient');

// Baseline deterministic moderation rules (active even when Gemini is unavailable)
const BLOCKED_PATTERNS = [
  { regex: /\b(idiot|moron|stupid|dumbass|bastard|asshole|bullshit|shit|fuck|fucking|fck|bitch|dick|cunt|whore|slut|retard|scumbag|loser)\b/i, reason: 'Abusive language' },
  { regex: /\b(kill\s+you|kill\s+yourself|kys|die\s+you|i\s+will\s+hurt|bomb|terrorist)\b/i, reason: 'Violent or threatening language' },
  { regex: /\b(nigger|nigga|faggot|chink|paki|kike|spic)\b/i, reason: 'Hate speech or slur' },
  { regex: /(free\s+crypto|click\s+here\s+now|buy\s+followers|whatsapp\s*\+?\d{7,}|telegram\s+@)/i, reason: 'Spam or promotional content' },
  { regex: /(.)\1{10,}/, reason: 'Spam message' },
];

const runDeterministicModeration = (text) => {
  const normalized = (text || '').trim();
  if (!normalized) {
    return { allowed: false, reason: 'Message cannot be empty' };
  }
  for (const rule of BLOCKED_PATTERNS) {
    if (rule.regex.test(normalized)) {
      return { allowed: false, reason: rule.reason };
    }
  }
  return { allowed: true, reason: null };
};

/**
 * Evaluates a fan chat message before storage or broadcast.
 * Always returns structured { allowed: boolean, reason: string | null }.
 * Fails safely if Gemini is unavailable (still enforces deterministic filter).
 */
const moderateChatMessage = async (text) => {
  const deterministic = runDeterministicModeration(text);
  if (!deterministic.allowed) {
    return deterministic;
  }

  if (!isGeminiConfigured()) {
    return { allowed: true, reason: null };
  }

  const prompt = [
    'You are a strict live cricket fan-chat content moderator.',
    'Decide whether the following message is safe for a sports fan chat.',
    'Block: profanity, abusive language, insults, harassment, hate speech, threats, sexual content, or spam.',
    'Allow: enthusiastic cricket banter, cheering, team rivalry without insults or slurs.',
    'Respond with ONLY valid JSON in this exact format: {"allowed": true, "reason": null} or {"allowed": false, "reason": "Short reason"}',
    `Message: ${JSON.stringify(text)}`,
  ].join('\n');

  const raw = await generateWithTimeout(
    prompt,
    {
      generationConfig: {
        temperature: 0,
        maxOutputTokens: 80,
        responseMimeType: 'application/json',
      },
    },
    5000
  );

  if (!raw) {
    // Fail safely: deterministic check already passed and blocked known abuse
    return { allowed: true, reason: null };
  }

  try {
    const cleaned = raw.replace(/```json|```/g, '').trim();
    const parsed = JSON.parse(cleaned);
    if (typeof parsed.allowed === 'boolean') {
      return {
        allowed: parsed.allowed,
        reason: parsed.allowed ? null : String(parsed.reason || 'Message violates community guidelines').slice(0, 120),
      };
    }
  } catch {
    // Malformed AI output: fall back safely to deterministic result
  }

  return { allowed: true, reason: null };
};

module.exports = {
  moderateChatMessage,
  runDeterministicModeration,
};
