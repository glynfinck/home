/** Same length in lines, so a link to a line on GitHub still points at it. */
const hidden = (text: string) => text.replace(/[^\n]+/g, "[hidden]");

const PHONES = [
  /(?<![\w+])\+[1-9](?:[ ()-]{0,2}\d){8,14}(?!\d)/g,
  /(?<![\w.-])(?:\(\d{3}\) ?|\d{3}[-.])\d{3}[-.]\d{4}(?![\w-])/g,
  /(?<![\w.+-])07\d{3}[ -]?\d{3}[ -]?\d{3}(?![\w-])/g,
];

const KEYS = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
  /\b(?:gh[a-z]_\w{20,}|github_pat_\w{20,}|sk-[\w-]{20,}|sk_(?:live|test)_\w{10,}|AKIA[0-9A-Z]{16}|AIza[\w-]{30,}|xox[a-z]-[\w-]{10,}|eyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]+)/g,
];

/** `postgres://user:password@host` */
const IN_ADDRESS = /(\b[a-z][a-z0-9+.-]*:\/\/[^\s:@/"']+:)[^\s@/"']+(?=@)/gi;
/** `API_KEY = "..."`, `"password": "..."` */
const ASSIGNED = /((?:passw(?:or)?d|secret|token|api[_-]?key)\w*["']?\s*[:=]\s*(["'`]))[^"'`\s]{8,}(?=\2)/gi;

/**
 * Public code can still hold a phone number, or a key somebody forgot. Being
 * on GitHub is no reason for the chat to read it out.
 */
export function hidePrivate(text: string): string {
  let out = text;
  for (const pattern of KEYS) out = out.replace(pattern, hidden);
  out = out.replace(IN_ADDRESS, "$1[hidden]").replace(ASSIGNED, "$1[hidden]");
  for (const pattern of PHONES) out = out.replace(pattern, "[phone number]");
  return out;
}
