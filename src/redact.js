// Best effort only: catches common credential shapes before anything is stored.
// Every quantifier is bounded or unambiguous so hostile input cannot cause backtracking.
const RULES = [
  [/-----BEGIN [A-Z ]{0,40}PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]{0,40}PRIVATE KEY-----|$)/g, '[REDACTED PRIVATE KEY]'],
  [/\bsk-[A-Za-z0-9_-]{16,}/g, '[REDACTED]'],
  [/\b[rs]k_(?:live|test)_[A-Za-z0-9]{16,}/g, '[REDACTED]'],
  [/\bgh[pousr]_[A-Za-z0-9]{20,}/g, '[REDACTED]'],
  [/\bgithub_pat_[A-Za-z0-9_]{20,}/g, '[REDACTED]'],
  [/\bglpat-[A-Za-z0-9_-]{16,}/g, '[REDACTED]'],
  [/\bnpm_[A-Za-z0-9]{30,}/g, '[REDACTED]'],
  [/\bxox[abeoprs]-[A-Za-z0-9-]{10,}/g, '[REDACTED]'],
  [/\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g, '[REDACTED]'],
  [/\bAIza[A-Za-z0-9_-]{30,}/g, '[REDACTED]'],
  [/\bsb_secret_[A-Za-z0-9_-]{16,}/g, '[REDACTED]'],
  [/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, '[REDACTED JWT]'],
  [/\b(Bearer|Authorization["']?[ \t]{0,4}:[ \t]{0,4}["']?Basic)[ \t]{1,4}[A-Za-z0-9._~+/=-]{16,}/gi, '$1 [REDACTED]'],
  [/(:\/\/[^\s/:@]{0,200}):[^\s/@]{1,200}@/g, '$1:[REDACTED]@'],
  [
    /\b([A-Za-z0-9_-]{0,60}(?:password|passwd|secret|token|api_?key|access_?key|private_?key))(["']?[ \t]{0,4}[=:][ \t]{0,4})(?:"[^"\n]{6,500}"|'[^'\n]{6,500}'|[^\s"',;]{8,500})/gi,
    '$1$2[REDACTED]',
  ],
];

export function redact(text) {
  return RULES.reduce((out, [pattern, replacement]) => out.replace(pattern, replacement), text);
}
