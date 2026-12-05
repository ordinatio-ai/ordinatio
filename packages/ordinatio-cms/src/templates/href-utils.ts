// Link addresses an author supplies, made safe to write into an href.

/**
 * Returns the URL only if it is safe to put in an href: http(s), mailto, tel, sms,
 * or a scheme-less relative/anchor link. Anything else (javascript:, data:,
 * vbscript:, …) and an empty value become '#'.
 */
export function sanitizeHref(url: string): string {
  const compact = url.replace(/[\u0000-\u0020\u007f-\u009f]/g, '');
  if (!compact) return '#';
  const scheme = compact.match(/^([a-z][a-z0-9+.-]*):/i);
  if (scheme && !['http', 'https', 'mailto', 'tel', 'sms'].includes(scheme[1].toLowerCase())) return '#';
  return url.trim();
}

/**
 * sanitizeHref for values that may be empty or not text: a safe value comes
 * back exactly as written, so pages that already render keep their bytes;
 * only an unsafe scheme is replaced.
 */
export function safeHref(value: unknown): string {
  const url = typeof value === 'string' ? value : value == null ? '' : String(value);
  if (url.trim() === '') return url;
  const safe = sanitizeHref(url);
  return safe === url.trim() ? url : safe;
}
