import "server-only";

import { createHash } from "node:crypto";

/** The cookie the admin sets on its own browser, so its visits aren't counted. */
export const SELF_COOKIE = "gf_self";

const BOT =
  /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|facebookexternalhit|embedly|quora link|whatsapp|telegram|discord|slack|vercel|curl|wget|python|node-fetch|axios|go-http|java\/|httpclient|monitor|uptime|scan/i;

export function isBot(userAgent: string | null): boolean {
  return !userAgent || BOT.test(userAgent);
}

export function deviceOf(userAgent: string): "mobile" | "desktop" {
  return /Mobi|Android|iPhone|iPad/i.test(userAgent) ? "mobile" : "desktop";
}

/**
 * The same person on the same day gets the same id; nothing links one day to
 * the next, and neither the IP nor the user agent is stored.
 */
export function visitorId(ip: string, userAgent: string, now = new Date()): string {
  const day = now.toISOString().slice(0, 10);
  const secret = process.env.VISIT_SALT ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  return createHash("sha256")
    .update(`${day}|${secret}|${ip}|${userAgent}`)
    .digest("hex")
    .slice(0, 16);
}

export function clientIp(headers: Headers): string {
  return (
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    headers.get("x-real-ip") ||
    "unknown"
  );
}

/** Glyn's own browser, going by the cookie the admin sets on it. */
export const isOwnBrowser = (headers: Headers): boolean =>
  (headers.get("cookie") ?? "").split(";").some((c) => c.trim().startsWith(`${SELF_COOKIE}=`));

/**
 * What is kept about someone, on a page view and on a question to the chat, so
 * that the two can be put side by side. Null when they ask not to be tracked.
 */
export function visitorOf(headers: Headers) {
  if (headers.get("dnt") === "1") return null;
  const userAgent = headers.get("user-agent") ?? "";
  return {
    visitor: visitorId(clientIp(headers), userAgent),
    // From Vercel's edge, so there is none in local development.
    country: headers.get("x-vercel-ip-country"),
    device: deviceOf(userAgent),
  };
}

/** Paths worth counting: public pages only. */
export function countablePath(path: unknown): path is string {
  return (
    typeof path === "string" &&
    path.startsWith("/") &&
    path.length <= 300 &&
    !/^\/(admin|api|auth|r\/|_next)/.test(path)
  );
}

/** A referrer from another site, reduced to its host; our own pages drop out. */
export function externalReferrer(referrer: unknown, siteHost: string | null): string | null {
  if (typeof referrer !== "string" || !referrer) return null;
  try {
    const url = new URL(referrer);
    if (siteHost && url.host === siteHost) return null;
    return url.host.replace(/^www\./, "");
  } catch {
    return null;
  }
}

export const REF_CODE = /^[a-z0-9][a-z0-9-]{1,39}$/;

/**
 * The target page's HTML as a link previewer should see it for a share link:
 * og:url points back at the share link itself. Without this, LinkedIn (and
 * others) build the preview card from the page's own og:url, so a post made
 * with glyn.dev/r/linkedin ends up linking to plain glyn.dev and the click is
 * never counted.
 */
export function sharePreviewHtml(html: string, shareUrl: string): string {
  const tag = `<meta property="og:url" content="${shareUrl.replace(/"/g, "&quot;")}"/>`;
  const existing = /<meta[^>]*property="og:url"[^>]*>/i;
  if (existing.test(html)) return html.replace(existing, tag);
  return html.replace(/<head([^>]*)>/i, `<head$1>${tag}`);
}
