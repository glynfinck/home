import "server-only";

import { SELF_COOKIE, isBot } from "@/lib/visits";

export type DownloadFlag = "agent" | "referrer" | "self";

/**
 * Why a download doesn't look like a person, or undefined when it does.
 * The database adds "burst" on top (several hits on one file in a minute).
 * Flagged downloads are still served; they just aren't counted.
 */
export function downloadFlag(headers: Headers): DownloadFlag | undefined {
  if (hasSelfCookie(headers)) return "self";
  if (isBot(headers.get("user-agent"))) return "agent";
  if (forgedReferrer(headers.get("referer"))) return "referrer";
  return undefined;
}

function hasSelfCookie(headers: Headers) {
  return (headers.get("cookie") ?? "")
    .split(";")
    .some((c) => c.trim().startsWith(`${SELF_COOKIE}=`));
}

/**
 * A browser always sends a path ("https://glyn.dev/"), so a bare origin is a
 * script filling the header in; so is the download URL naming itself.
 */
export function forgedReferrer(referrer: string | null): boolean {
  if (!referrer) return false;
  if (/^https?:\/\/[^/?#]+$/.test(referrer)) return true;
  return /\/api\/(download|resume)(\/|$|\?)/.test(referrer);
}

/**
 * Request context attached to a logged download.
 *
 * `country` comes from Vercel's edge geo-IP header, so it is null in local
 * dev and anywhere the IP can't be resolved. `referrer` is usually one of our
 * own pages (which page the download was started from); an external value
 * means someone deep-linked the file.
 */
export function downloadContext(headers: Headers) {
  // `undefined` rather than `null`: the RPC parameters default to null, and
  // the generated argument types are optional, so a missing header is passed
  // by simply omitting it.
  return {
    referrer: headers.get("referer") ?? undefined,
    country: headers.get("x-vercel-ip-country") ?? undefined,
    flag: downloadFlag(headers),
  };
}
