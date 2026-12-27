/**
 * Sanitizes plain text input by trimming and removing ASCII control chars
 * and angle brackets to mitigate stored XSS.
 */
const sanitizeText = (input, maxLen = 500) => {
  if (typeof input !== 'string') return '';
  return input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, maxLen);
};

module.exports = { sanitizeText };
