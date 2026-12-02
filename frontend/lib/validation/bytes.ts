const encoder = new TextEncoder();

/** UTF-8 byte length (not JavaScript string length). */
export function utf8Bytes(value: string): number {
  return encoder.encode(value).length;
}

const CONTROL_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
const LONE_SURROGATE_RE =
  /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

/** The contract rejects control characters other than \n \r \t, and lone surrogates. */
export function hasForbiddenCharacters(value: string): boolean {
  return CONTROL_RE.test(value) || LONE_SURROGATE_RE.test(value);
}

export function isBlank(value: string): boolean {
  return value.trim().length === 0;
}
