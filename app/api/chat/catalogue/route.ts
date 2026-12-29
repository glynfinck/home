import { getCatalogue } from "@/lib/chat/library";

/**
 * What the chat's window draws its cards from. Fetched when the window first
 * opens, like the search index, so pages nobody asks from don't carry it.
 * Public data only (published rows), so it is cacheable at the edge.
 */
export async function GET() {
  return Response.json(await getCatalogue(), {
    headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=86400" },
  });
}
