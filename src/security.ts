/**
 * Client-side DOM escaping and URL scheme validation utilities.
 */

export function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Restrict external links to explicit HTTP(S) destinations so javascript:/data:
 * URIs can never be rendered into anchor attributes.
 */
export function sanitizeExternalUrl(rawUrl?: string | null): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed, window.location.origin);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.href;
    }
  } catch {
    return null;
  }

  return null;
}

/**
 * Restrict contact & social links to safe explicit schemes (`https:`, `http:`,
 * `mailto:`, `tel:`) while rejecting unreplaced `YOUR_*` placeholders or script URIs.
 */
export function sanitizeContactUrl(rawUrl?: string | null): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || /^YOUR_[A-Z0-9_]+$/i.test(trimmed)) return null;

  try {
    const parsed = new URL(trimmed, window.location.origin);
    if (
      parsed.protocol === "https:" ||
      parsed.protocol === "http:" ||
      parsed.protocol === "mailto:" ||
      parsed.protocol === "tel:"
    ) {
      return parsed.href;
    }
  } catch {
    return null;
  }

  return null;
}
