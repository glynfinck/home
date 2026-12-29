import "server-only";

import {
  CLIENT_CAPABILITIES_META_KEY,
  createMcpHandler,
  inputRequired,
  McpServer,
  UrlElicitationRequiredError,
} from "@modelcontextprotocol/server";
import { clientAllowed } from "@/lib/mcp/clients";
import { revalidatePath, revalidateTag } from "next/cache";
import type { z } from "zod";

import { askApproval, approvalUrl, useApproval } from "@/lib/mcp/approvals";
import { OPERATIONS } from "@/lib/ops";
import { adminFromToken } from "@/lib/ops/context";
import { OpError, type OpContext, type Operation, type Revalidate } from "@/lib/ops/define";
import { runOperation } from "@/lib/ops/run";
import { can } from "@/lib/permissions";

// glyn.dev's admin over MCP, at /mcp: one tool per operation in the registry
// (lib/ops), run as the signed-in admin with the same code as the admin
// pages. Stateless: each request builds its own server, so any instance
// answers any request. Sign-in is Supabase Auth's OAuth 2.1 server; the
// consent page is /oauth/consent. Modelled on Jonz's /mcp.

const MCP_INFO = { name: "glyn-dev-admin", version: "1.0.0" } as const;

/** What an MCP client reads before it calls a tool. */
export const MCP_INSTRUCTIONS = [
  "This is the admin of glyn.dev, Glyn Finck's personal site: a blog (posts in MDX), projects, research papers with PDFs, experience records, charts drawn from versioned datasets, technology tag logos, an About page, comments and share links. You act as Glyn, the site's only admin, and every change goes live on the site within seconds.",
  "Read before you change: list_* and get_* show what is there. save_* tools create a row without an id, or change the row with that id, taking only the fields that change; everything left out stays as it is. New posts, projects, papers, experience records, datasets and charts start as drafts; set status published to show one on the site, archived to hide it without deleting.",
  "An experience record is one thing Glyn could be asked about in an interview: a job, a project, a big improvement at work, a competition, a degree. Read list_experience_kinds first: the kind says which parts the story has. Everything in a record is written to be public and there is no field for private notes, so leave out anything confidential and ask Glyn instead. Say what his own part was. links hold proof anyone can open outside glyn.dev; his own posts add detail but are not proof.",
  "Images: every image on the site lives in the media bucket, never on another host. To use an image from elsewhere, copy it in with upload_media (from its URL) and use the URL it returns. A paper's PDF goes in with upload_paper_pdf, whose pdf_path and pdf_size_bytes go on save_paper.",
  "MDX bodies can use <Chart slug=\"…\" /> for a chart from list_charts, <Figure>, <Callout>, <Sidenote>, maths in $…$ and code blocks. Keep Glyn's voice: plain, precise, first person.",
  "Tools that delete are marked destructive and don't run until Glyn approves that exact request on glyn.dev: the call answers with a link to approve it, and once he has, call it again with the same input. Say exactly what will go, and prefer archiving to deleting.",
].join("\n\n");

/** The hints Claude's and ChatGPT's directories ask for, all said outright. */
export function toolAnnotations(op: Operation) {
  const read = op.effect === "read";
  return {
    title: op.about.split(/[.:]/)[0],
    readOnlyHint: read,
    destructiveHint: !read && op.destructive === true,
    idempotentHint: read,
    openWorldHint: op.name === "upload_media" || op.name === "upload_paper_pdf" || op.name === "read_github_repo",
  };
}

/** A route handler's way to expire what a write left stale: at once, so the next visit refetches. */
function expireNow(revalidate?: Revalidate) {
  for (const tag of revalidate?.tags ?? []) revalidateTag(tag, { expire: 0 });
  for (const { path, type } of revalidate?.paths ?? []) revalidatePath(path, type);
}

const text = (value: string) => ({ type: "text" as const, text: value });

interface ToolContext {
  mcpReq: { envelope?: Record<string, unknown> };
}

/**
 * Sends Glyn to glyn.dev to approve, by URL elicitation (MCP 2025-11-25): on
 * the 2026 revision as an input request when the client says it can open one;
 * on 2025 revisions as the urlElicitationRequired error (-32042); otherwise as
 * a tool error carrying the link, which any client can show.
 */
function askToApprove(url: string, id: string, tool: ToolContext) {
  const message = `This can't be undone, so approve it on glyn.dev first: ${url}`;
  const elicitation = { elicitationId: id, url, message: "Approve this on glyn.dev. It can't be undone." };
  const envelope = tool.mcpReq.envelope;
  if (envelope === undefined) throw new UrlElicitationRequiredError([{ mode: "url", ...elicitation }], message);
  const capabilities = envelope[CLIENT_CAPABILITIES_META_KEY] as { elicitation?: { url?: unknown } } | undefined;
  if (capabilities?.elicitation?.url !== undefined) {
    return inputRequired({ inputRequests: { approve: inputRequired.elicitUrl(elicitation) } });
  }
  return { isError: true, content: [text(`approval_required: ${message}`)] };
}

/** The OAuth client a token was issued to (Supabase puts it in `client_id`), or null for a person's own session. */
export function tokenClientId(token: string): string | null {
  try {
    const payload = JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString("utf8")) as {
      client_id?: unknown;
    };
    return typeof payload.client_id === "string" ? payload.client_id : null;
  } catch {
    return null;
  }
}

/** The tools for one request, each run as `ctx`: only the ones its role may use (lib/permissions.ts). */
export function buildMcpServer(
  ctx: OpContext,
  client: { clientId: string | null } = { clientId: null },
  operations: readonly Operation[] = OPERATIONS,
): McpServer {
  const server = new McpServer(MCP_INFO, { capabilities: { tools: {} }, instructions: MCP_INSTRUCTIONS });
  for (const op of operations.filter((o) => can(ctx.role, o.permission))) {
    server.registerTool(
      op.name,
      {
        title: toolAnnotations(op).title,
        description: `${op.about}.`,
        inputSchema: op.input as unknown as z.ZodObject,
        annotations: toolAnnotations(op),
      },
      async (input: Record<string, unknown>, tool: ToolContext) => {
        let release: (() => Promise<void>) | null = null;
        if (op.destructive) {
          // What can't be undone waits for Glyn's approval of this exact
          // request (the checked input), asked for by URL elicitation.
          const parsed = op.input.safeParse(input ?? {});
          if (parsed.success) {
            const ask = { operation: op.name, input: parsed.data, userId: ctx.user.id, clientId: client.clientId };
            release = await useApproval(ask);
            if (!release) {
              const asked = await askApproval(ask);
              if ("declined" in asked) {
                return { isError: true, content: [text("Glyn said no to this on glyn.dev. Don't retry it.")] };
              }
              return askToApprove(approvalUrl(siteOrigin(), asked.id), asked.id, tool);
            }
          }
        }
        const outcome = await runOperation(op, ctx, input);
        if (!outcome.ok && release) await release();
        if (!outcome.ok) {
          if (outcome.fault) console.error(`[mcp ${op.name}]`, outcome.fault);
          return { isError: true, content: [text(outcome.error)] };
        }
        expireNow(outcome.revalidate);
        const body = outcome.message ? { ...(outcome.data as object), message: outcome.message } : outcome.data;
        const structured =
          body !== null && typeof body === "object" && !Array.isArray(body)
            ? (body as Record<string, unknown>)
            : { result: body };
        return { content: [text(JSON.stringify(body ?? null))], structuredContent: structured };
      },
    );
  }
  return server;
}

/** The site's own origin, where /mcp is served. */
export const siteOrigin = () =>
  (process.env.NEXT_PUBLIC_SITE_URL ?? "https://glyn.dev").replace(/\/$/, "");

const metadataUrl = () => `${siteOrigin()}/.well-known/oauth-protected-resource/mcp`;

/**
 * Where a client learns how to sign in for /mcp (RFC 9728): Supabase Auth's
 * OAuth server. Only scopes Supabase issues are listed, because a client such
 * as Claude asks for every scope listed and Supabase turns a sign-in with an
 * unknown one away. What the client may do is decided on every call, by
 * is_admin and the `connector` column of lib/permissions.ts, not by scopes.
 */
export function protectedResource() {
  return {
    resource: `${siteOrigin()}/mcp`,
    // glyn.dev itself: its metadata names Supabase Auth's endpoints, and
    // registration through its own gatekeeper (lib/mcp/oauth.ts).
    authorization_servers: [siteOrigin()],
    bearer_methods_supported: ["header"],
    scopes_supported: ["openid", "email", "profile", "offline_access"],
    resource_name: "glyn.dev admin",
  };
}

function challenge(message: string, error?: "invalid_token") {
  const params = [`resource_metadata="${metadataUrl()}"`, ...(error ? [`error="${error}"`] : [])];
  return Response.json(
    { error: "unauthenticated", message },
    { status: 401, headers: { "WWW-Authenticate": `Bearer ${params.join(", ")}` } },
  );
}

/** Answers one /mcp request: signs the caller in, then hands it to a fresh server. */
export async function handleMcp(request: Request): Promise<Response> {
  const authorization = request.headers.get("authorization") ?? "";
  const token = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
  // Tells the client where to sign in (MCP authorization, RFC 9728 §5.1).
  if (!token) return challenge("Sign in to glyn.dev to use this.");

  let ctx: OpContext | null;
  try {
    ctx = await adminFromToken(token);
  } catch (error) {
    if (error instanceof OpError) {
      return Response.json({ error: "forbidden", message: error.message }, { status: 403 });
    }
    console.error("[mcp] sign-in check failed", error);
    return Response.json({ error: "internal", message: "Something went wrong on the site's side" }, { status: 500 });
  }
  if (!ctx) return challenge("Your sign-in has expired. Sign in again.", "invalid_token");

  const client = { clientId: tokenClientId(token) };
  if (!clientAllowed(client.clientId)) {
    return Response.json(
      { error: "forbidden", message: "This app isn't one glyn.dev lets in (MCP_CLIENT_IDS)." },
      { status: 403 },
    );
  }
  const handler = createMcpHandler(() => buildMcpServer(ctx, client));
  return handler.fetch(request);
}
