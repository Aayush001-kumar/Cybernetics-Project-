/**
 * Input sanitization & XSS/injection defense helpers.
 */
const DANGEROUS_HTML_OR_SCRIPT = /<\s*\/?\s*(script|iframe|object|embed|svg|img|style|link)|javascript\s*:|on\w+\s*=|<[^>]+>/i;

function hasDangerousPayload(input) {
  if (typeof input !== 'string') return false;
  return DANGEROUS_HTML_OR_SCRIPT.test(input);
}

function escapeHtml(str) {
  if (typeof str !== 'string') return str;
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeSearchQuery(q) {
  if (typeof q !== 'string') return '';
  return q.trim().toLowerCase().slice(0, 100);
}

module.exports = {
  hasDangerousPayload,
  escapeHtml,
  normalizeSearchQuery,
};
