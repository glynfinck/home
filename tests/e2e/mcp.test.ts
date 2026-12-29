import { createHash, randomBytes } from "node:crypto";

import { beforeAll, describe, expect, it } from "vitest";

import { SUPABASE_URL, adminClient, anonClient, createUser, signIn } from "../helpers/supabase";

// The admin MCP over real HTTP (lib/mcp/server.ts): an app signs in the way
// Claude does, registering through the site's gatekeeper (/oauth/register),
// then through the local stack's OAuth server and the site's consent page, then manages the site through /mcp, and only through /mcp. Deletes
// wait for Glyn's approval on /approve/<id>.

const BASE = "http://localhost:3000";
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const BACK = "http://localhost:9999/callback";
const stamp = Date.now();

const auth = (path: string, init: RequestInit = {}) =>
  fetch(`${SUPABASE_URL}/auth/v1${path}`, {
    ...init,
    redirect: "manual",
    headers: { apikey: ANON_KEY, ...(init.headers ?? {}) },
  });

const register = (body: Record<string, unknown>) =>
  fetch(`${BASE}/oauth/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      ...body,
    }),
  });

/** The whole OAuth dance for `email`, as Claude and the consent page do it. Returns the app's access token. */
async function connect(email: string): Promise<string> {
  const registered = await register({
    client_name: "Test MCP client",
    redirect_uris: [BACK],
    token_endpoint_auth_method: "none",
  });
  expect(registered.status).toBe(201);
  const { client_id: clientId } = (await registered.json()) as { client_id: string };

  const meta = (await (await fetch(`${BASE}/.well-known/oauth-protected-resource/mcp`)).json()) as {
    resource: string;
    scopes_supported: string[];
  };
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const asked = await auth(
    `/oauth/authorize?response_type=code&client_id=${clientId}&redirect_uri=${encodeURIComponent(BACK)}&state=s1` +
      `&code_challenge=${challenge}&code_challenge_method=S256&scope=${encodeURIComponent(meta.scopes_supported.join(" "))}` +
      `&resource=${encodeURIComponent(meta.resource)}&prompt=consent`,
  );
  expect(asked.status).toBe(302);
  const consent = new URL(asked.headers.get("location")!);
  expect(consent.pathname).toBe("/oauth/consent");
  const authorizationId = consent.searchParams.get("authorization_id")!;

  // What the consent page does, signed in.
  const person = await signIn(email);
  const { data: details, error } = await person.auth.oauth.getAuthorizationDetails(authorizationId);
  expect(error).toBeNull();
  expect(details).toMatchObject({ client: { id: clientId, name: "Test MCP client" } });
  const { data: allowed } = await person.auth.oauth.approveAuthorization(authorizationId, {
    skipBrowserRedirect: true,
  });
  const back = new URL(allowed!.redirect_url);
  expect(back.searchParams.get("state")).toBe("s1");

  const token = await auth("/oauth/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code: back.searchParams.get("code")!,
      client_id: clientId,
      redirect_uri: BACK,
      code_verifier: verifier,
    }),
  });
  expect(token.status).toBe(200);
  const { access_token: accessToken } = (await token.json()) as { access_token: string };
  const claims = JSON.parse(Buffer.from(accessToken.split(".")[1], "base64url").toString()) as {
    client_id?: string;
  };
  expect(claims.client_id).toBe(clientId);
  return accessToken;
}

type RpcAnswer = {
  result?: { isError?: boolean; content: { text: string }[]; structuredContent?: Record<string, unknown>; tools?: unknown[] };
  error?: { code: number; message: string; data?: { elicitations?: { url: string; elicitationId: string }[] } };
};

async function rpc(token: string | null, method: string, params: Record<string, unknown> = {}) {
  const res = await fetch(`${BASE}/mcp`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": "2025-06-18",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const text = await res.text();
  const json = text.trimStart().startsWith("{")
    ? text
    : text
        .split("\n")
        .filter((l) => l.startsWith("data: "))
        .map((l) => l.slice(6))
        .join("");
  return { status: res.status, headers: res.headers, body: (json ? JSON.parse(json) : {}) as RpcAnswer };
}

const call = async (token: string, name: string, args: Record<string, unknown> = {}) =>
  (await rpc(token, "tools/call", { name, arguments: args })).body;

const ok = (answer: RpcAnswer) => {
  expect(answer.error, JSON.stringify(answer.error)).toBeUndefined();
  expect(answer.result?.isError, answer.result?.content[0]?.text).toBeFalsy();
  return answer.result!.structuredContent as Record<string, unknown>;
};

const email = { admin: `mcp-admin-${stamp}@ci.test`, user: `mcp-user-${stamp}@ci.test` };
let token: string;

beforeAll(async () => {
  const adminId = await createUser(email.admin, "MCP Admin");
  await adminClient().from("profiles").update({ is_admin: true }).eq("id", adminId);
  await createUser(email.user, "MCP User");
  token = await connect(email.admin);
});

describe("signing in", () => {
  it("names glyn.dev as where to sign in, with Supabase's endpoints", async () => {
    const res = await fetch(`${BASE}/.well-known/oauth-protected-resource/mcp`);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ resource: `${BASE}/mcp`, authorization_servers: [BASE] });

    const as = await fetch(`${BASE}/.well-known/oauth-authorization-server`);
    expect(as.status).toBe(200);
    expect(await as.json()).toMatchObject({
      issuer: BASE,
      registration_endpoint: `${BASE}/oauth/register`,
      authorization_endpoint: `${SUPABASE_URL}/auth/v1/oauth/authorize`,
      token_endpoint: `${SUPABASE_URL}/auth/v1/oauth/token`,
    });
  });

  it("keeps Supabase's own open registration shut", async () => {
    const res = await auth("/oauth/clients/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ client_name: "Sneaky", redirect_uris: [BACK], token_endpoint_auth_method: "none" }),
    });
    expect(res.status).toBeGreaterThanOrEqual(400);
  });

  it("refuses to register an app that sends people anywhere but Claude or their own computer", async () => {
    const res = await register({ client_name: "Phish", redirect_uris: ["https://evil.example/cb"] });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: "invalid_redirect_uri" });
    const mixed = await register({ client_name: "Phish", redirect_uris: [BACK, "https://evil.example/cb"] });
    expect(mixed.status).toBe(400);
  });

  it("hands the same public app back its existing entry", async () => {
    const body = { client_name: "Test MCP client", redirect_uris: [BACK], token_endpoint_auth_method: "none" };
    const first = (await (await register(body)).json()) as { client_id: string; client_secret?: string };
    const again = (await (await register(body)).json()) as { client_id: string };
    expect(again.client_id).toBe(first.client_id);
    expect(first.client_secret).toBeUndefined();
  });

  it("gives an app with a secret its secret", async () => {
    const res = await register({
      client_name: `Claude ${stamp}`,
      redirect_uris: ["https://claude.ai/api/mcp/auth_callback"],
      token_endpoint_auth_method: "client_secret_post",
    });
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({ client_secret: expect.any(String), token_endpoint_auth_method: "client_secret_post" });
  });

  it("challenges a request with no token", async () => {
    const res = await rpc(null, "tools/list");
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate")).toContain("resource_metadata=");
  });

  it("refuses an app connected by someone who isn't the admin", async () => {
    const userToken = await connect(email.user);
    const res = await rpc(userToken, "tools/list");
    expect(res.status).toBe(403);
  });

  it("refuses the app's token at the Data API and Storage directly", async () => {
    const headers = { apikey: ANON_KEY, authorization: `Bearer ${token}`, "content-type": "application/json" };
    const rest = await fetch(`${SUPABASE_URL}/rest/v1/posts`, {
      method: "POST",
      headers,
      body: JSON.stringify({ title: "Sneaky", slug: `sneaky-${stamp}`, content: "", status: "draft" }),
    });
    expect(rest.status).toBeGreaterThanOrEqual(400);
    const upload = await fetch(`${SUPABASE_URL}/storage/v1/object/media/mdx/sneaky-${stamp}.json`, {
      method: "POST",
      headers,
      body: "{}",
    });
    expect(upload.status).toBeGreaterThanOrEqual(400);
  });
});

describe("tools", () => {
  it("lists one tool per operation, deletes marked destructive", async () => {
    const { body } = await rpc(token, "tools/list");
    const tools = body.result!.tools as { name: string; annotations: { readOnlyHint: boolean; destructiveHint: boolean } }[];
    const byName = Object.fromEntries(tools.map((t) => [t.name, t]));
    expect(byName.list_posts.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false });
    expect(byName.save_post.annotations).toMatchObject({ readOnlyHint: false, destructiveHint: false });
    expect(byName.delete_post.annotations).toMatchObject({ destructiveHint: true });
    expect(tools.length).toBeGreaterThan(40);
  });

  it("creates a post, reads it, and changes only the fields given", async () => {
    const made = ok(await call(token, "save_post", { title: `MCP post ${stamp}`, excerpt: "Kept", content: "# Hi" }));
    expect(made.slug).toBe(`mcp-post-${stamp}`);
    ok(await call(token, "save_post", { id: made.id, title: "Renamed" }));
    const post = ok(await call(token, "get_post", { slug: made.slug }));
    expect(post).toMatchObject({ title: "Renamed", excerpt: "Kept", content: "# Hi", status: "draft" });
  });

  it("refuses bad input in the schema's words", async () => {
    const answer = await call(token, "save_post", { title: "No good", slug: "Not A Slug" });
    const text = answer.result?.content[0]?.text ?? answer.error?.message ?? "";
    expect(text).toMatch(/lowercase letters/);
  });

  it("uploads to the media bucket and lists it", async () => {
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
      "base64",
    ).toString("base64");
    const up = ok(await call(token, "upload_media", { base64: png, filename: `dot-${stamp}.png`, folder: "mdx" }));
    expect(up.url).toMatch(/\/storage\/v1\/object\/public\/media\/mdx\/\d+-dot-\d+\.png$/);
    const listed = ok(await call(token, "list_media", { folder: "mdx" }));
    expect((listed.files as { path: string }[]).some((f) => f.path === up.path)).toBe(true);
  });
});

/** What the server says when it refuses a call. */
const refusal = async (name: string, args: Record<string, unknown>) => {
  const answer = await call(token, name, args);
  expect(answer.error ?? answer.result?.isError, JSON.stringify(answer)).toBeTruthy();
  return answer.result?.content[0]?.text ?? answer.error?.message ?? "";
};

describe("experience records", () => {
  const story = (part: string, text: string) => [{ part, text }];

  it("saves a job and something built there, changes only what is given, and lists both in page order", async () => {
    const job = ok(
      await call(token, "save_experience", {
        title: `Job ${stamp}`,
        kind: "role",
        summary: "Built systems",
        date: "2031-01",
        ended: "2032",
      }),
    );
    expect(job.slug).toBe(`job-${stamp}`);
    const tool = ok(
      await call(token, "save_experience", {
        title: `Tool ${stamp}`,
        kind: "improvement",
        summary: "Made it faster",
        date: "2031-06",
        // Something done has one date, so this is dropped.
        ended: "2031-07",
        parent_id: job.id,
        keywords: ["kdb"],
        story: [{ part: "what-changed", changes: [{ before: "days", after: "minutes" }, { before: "half", after: "" }] }],
        links: [
          { label: "code", url: "https://github.com/glynfinck/one" },
          { label: "docs", url: "https://example.com/docs" },
        ],
      }),
    );
    ok(
      await call(token, "save_experience", {
        id: tool.id,
        summary: "Made it much faster",
        links: [
          { label: "results", url: "https://example.com/results" },
          { label: "source", url: "https://github.com/glynfinck/one" },
        ],
      }),
    );

    expect(ok(await call(token, "get_experience", { slug: tool.slug }))).toMatchObject({
      title: `Tool ${stamp}`,
      summary: "Made it much faster",
      status: "draft",
      ended: null,
      keywords: ["kdb"],
      story: [{ part: "what-changed", changes: [{ before: "days", after: "minutes" }] }],
      links: [
        { label: "results", url: "https://example.com/results" },
        { label: "source", url: "https://github.com/glynfinck/one" },
      ],
    });
    // Leaving links out leaves them alone.
    ok(await call(token, "save_experience", { id: tool.id, date: "2031-08" }));
    expect((ok(await call(token, "get_experience", { id: tool.id })).links as unknown[]).length).toBe(2);

    const { records } = ok(await call(token, "list_experience")) as {
      records: { id: string; proof: string; under: { id: string } | null }[];
    };
    const at = records.findIndex((r) => r.id === tool.id);
    expect(records[at]).toMatchObject({ proof: "checkable", under: { id: job.id, title: `Job ${stamp}` } });
    expect(records[at + 1]).toMatchObject({ id: job.id, proof: "own account" });

    // The job can't go under its own tool, or under itself.
    expect(await refusal("save_experience", { id: job.id, parent_id: tool.id })).toMatch(/already sits under/);
    expect(await refusal("save_experience", { id: job.id, parent_id: job.id })).toMatch(/under itself/);

    // Deleting asks first, and is refused while the tool sits under the job.
    const held = await call(token, "delete_experience", { id: job.id });
    expect(held.error?.code).toBe(-32042);
    const approvalId = held.error!.data!.elicitations![0].url.split("/").pop()!;
    await adminClient().from("mcp_approvals").update({ approved_at: new Date().toISOString() }).eq("id", approvalId);
    expect(await refusal("delete_experience", { id: job.id })).toMatch(/sit under this one/);
  });

  it("puts records on a named branch that merges into the job it led to, all at once or not at all", async () => {
    const saved = async (title: string, fields: Record<string, unknown>) =>
      ok(await call(token, "save_experience", { title: `${title} ${stamp}`, summary: "x", ...fields })).id as string;
    const goal = await saved("Goal", { kind: "role", date: "2030-01" });
    const course = await saved("Course", { kind: "project", date: "2028" });
    const later = await saved("Later", { kind: "project", date: "2030-03" });
    const branch = { id: crypto.randomUUID(), name: `learning ${stamp}`, split_from: null, merged_into: goal };
    const on = (id: string, to: { id: string } = branch) => ({ id, parent_id: null, branch_id: to.id });

    // The branch can't lead to a job that started before it was over.
    expect(
      await refusal("connect_experience", { branches: [branch], records: [on(course), on(later)] }),
    ).toMatch(/isn't from before/);
    const listed = async () =>
      ok(await call(token, "list_experience")) as {
        branches: { id: string; broke_off_from: { id: string } | null; led_to: { id: string } | null }[];
      };
    expect((await listed()).branches.some((b) => b.id === branch.id)).toBe(false);

    ok(await call(token, "connect_experience", { branches: [branch], records: [on(course)] }));
    expect((await listed()).branches.find((b) => b.id === branch.id)).toMatchObject({
      broke_off_from: null,
      led_to: { id: goal },
    });
    expect(ok(await call(token, "get_experience", { id: course })).branch_id).toBe(branch.id);

    // Another breaks off from it, and merges back into it.
    const contest = await saved("Contest", { kind: "project", date: "2028-09" });
    const site = await saved("Site", { kind: "project", date: "2029-02" });
    const spinOff = { id: crypto.randomUUID(), name: `contests ${stamp}`, split_from: branch.id, merged_into: site };
    const away = { branches: [spinOff], records: [on(contest, spinOff), on(site)] };
    expect(
      await refusal("connect_experience", { ...away, branches: [{ ...spinOff, merged_into: course }] }),
    ).toMatch(/isn't from before/);
    ok(await call(token, "connect_experience", away));
    expect((await listed()).branches.find((b) => b.id === spinOff.id)).toMatchObject({
      broke_off_from: { id: branch.id },
      led_to: { id: site },
    });
    // It can't have broken off before the other one started.
    expect(await refusal("save_experience", { id: contest, date: "2027" })).toMatch(/can't break off from it/);
    ok(await call(token, "connect_experience", { records: [contest, site].map((id) => ({ id, parent_id: null, branch_id: null })) }));
    expect((await listed()).branches.some((b) => b.id === spinOff.id)).toBe(false);

    // One record can also be put on it, or taken under a job, by itself.
    expect(await refusal("save_experience", { id: later, branch_id: branch.id })).toMatch(/isn't from before/);
    // Moved under the job, it leaves the branch, which goes with its last record.
    ok(await call(token, "save_experience", { id: course, parent_id: goal }));
    expect(ok(await call(token, "get_experience", { id: course })).branch_id).toBeNull();
    expect((await listed()).branches.some((b) => b.id === branch.id)).toBe(false);
  });

  it("refuses what would leave a broken record", async () => {
    const base = { title: `Broken ${stamp}`, kind: "improvement", summary: "x", date: "2026-07" };
    expect(await refusal("save_experience", { ...base, kind: "hobby" })).toMatch(/No kind called .hobby.*improvement/);
    expect(await refusal("save_experience", { ...base, story: story("problme", "typo") })).toMatch(/No part called .problme/);
    expect(await refusal("save_experience", { ...base, date: "July" })).toMatch(/year and month/);
    expect(await refusal("save_experience", { ...base, kind: "role", ended: "2025" })).toMatch(/before it started/);
    expect(
      await refusal("save_experience", { ...base, links: [{ label: "page", url: "https://glyn.dev/projects/jonz" }] }),
    ).toMatch(/isn't proof/);
    expect(await refusal("save_experience", { title: "Only a title" })).toBeTruthy();
    const { data } = await adminClient().from("experience").select("id").eq("title", base.title);
    expect(data).toHaveLength(0);
  });

  it("adds a kind, keeps a part's words when its label is reworded, and won't delete a kind in use", async () => {
    const kind = ok(
      await call(token, "save_experience_kind", {
        name: `Talk ${stamp}`,
        parts: [{ label: "What it was about", type: "text" }],
      }),
    );
    const read = async () => {
      const { kinds } = ok(await call(token, "list_experience_kinds")) as {
        kinds: { id: string; uses: number; parts: { key: string; label: string }[] }[];
      };
      return kinds.find((k) => k.id === kind.id)!;
    };
    expect((await read()).parts[0]).toMatchObject({ key: "what-it-was-about", label: "What it was about" });
    ok(
      await call(token, "save_experience", {
        title: `A talk ${stamp}`,
        kind: kind.slug,
        summary: "Spoke about it",
        date: "2026",
        story: story("what-it-was-about", "Agents"),
      }),
    );
    // Renaming the kind and its part carries the record along.
    ok(
      await call(token, "save_experience_kind", {
        id: kind.id,
        slug: `speaking-${stamp}`,
        parts: [{ key: "what-it-was-about", label: "The subject", type: "text" }],
      }),
    );
    expect(await read()).toMatchObject({ uses: 1, parts: [{ key: "what-it-was-about", label: "The subject" }] });
    expect(ok(await call(token, "get_experience", { slug: `a-talk-${stamp}` })).kind).toBe(`speaking-${stamp}`);
    expect(
      await refusal("save_experience_kind", {
        id: kind.id,
        parts: [
          { label: "Same", type: "text" },
          { label: "same", type: "text" },
        ],
      }),
    ).toMatch(/same label/);

    const held = await call(token, "delete_experience_kind", { id: kind.id });
    const approvalId = held.error!.data!.elicitations![0].url.split("/").pop()!;
    await adminClient().from("mcp_approvals").update({ approved_at: new Date().toISOString() }).eq("id", approvalId);
    expect(await refusal("delete_experience_kind", { id: kind.id })).toMatch(/still use this kind/);
  });
});

describe("approvals", () => {
  it("holds a delete until it is approved, then runs it once", async () => {
    const made = ok(await call(token, "save_post", { title: `Doomed ${stamp}` }));

    const held = await call(token, "delete_post", { id: made.id });
    expect(held.error?.code).toBe(-32042);
    const url = held.error!.data!.elicitations![0].url;
    expect(url).toMatch(new RegExp(`^${BASE}/approve/[0-9a-f-]{36}$`));
    const approvalId = url.split("/").pop()!;
    // Still there while it waits; asking again points at the same request.
    expect((await adminClient().from("posts").select("id").eq("id", made.id)).data).toHaveLength(1);
    expect((await call(token, "delete_post", { id: made.id })).error!.data!.elicitations![0].url).toBe(url);

    // The approve page opens (signed out here, it asks to sign in).
    const page = await fetch(url);
    expect(page.status).toBe(200);

    // What the page's Approve does (lib/actions/approvals.ts), once the admin's session is checked.
    await adminClient().from("mcp_approvals").update({ approved_at: new Date().toISOString() }).eq("id", approvalId);
    ok(await call(token, "delete_post", { id: made.id }));
    expect((await adminClient().from("posts").select("id").eq("id", made.id)).data).toHaveLength(0);

    // Used once: the same request again needs a new approval.
    const again = await call(token, "delete_post", { id: made.id });
    expect(again.error?.code).toBe(-32042);
    expect(again.error!.data!.elicitations![0].url).not.toBe(url);
  });

  it("says no once Glyn declines", async () => {
    const made = ok(await call(token, "save_post", { title: `Spared ${stamp}` }));
    const held = await call(token, "delete_post", { id: made.id });
    const approvalId = held.error!.data!.elicitations![0].url.split("/").pop()!;
    await adminClient().from("mcp_approvals").update({ declined_at: new Date().toISOString() }).eq("id", approvalId);
    const answer = await call(token, "delete_post", { id: made.id });
    expect(answer.result?.isError).toBe(true);
    expect(answer.result?.content[0].text).toMatch(/said no/);
  });

  it("keeps approval rows away from signed-in people and apps", async () => {
    const { data, error } = await anonClient().from("mcp_approvals").select("id");
    expect(error ?? data?.length === 0).toBeTruthy();
    const res = await fetch(`${SUPABASE_URL}/rest/v1/mcp_approvals?select=id`, {
      headers: { apikey: ANON_KEY, authorization: `Bearer ${token}` },
    });
    expect(res.status).toBeGreaterThanOrEqual(400);
  });
});
