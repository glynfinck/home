/** Object path inside the public `media` bucket from its public URL, or null. */
export function mediaPathFromPublicUrl(url: string): string | null {
  const marker = "/storage/v1/object/public/media/";
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  return decodeURIComponent(url.slice(idx + marker.length).split("?")[0]);
}
