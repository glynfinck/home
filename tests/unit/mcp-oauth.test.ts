import { describe, expect, it } from "vitest";

import { authorizationServer, callbackAllowed } from "@/lib/mcp/oauth";

describe("which sign-ins glyn.dev will register", () => {
  it("takes Claude's own callbacks", () => {
    expect(callbackAllowed("https://claude.ai/api/mcp/auth_callback")).toBe(true);
    expect(callbackAllowed("https://claude.com/api/mcp/auth_callback")).toBe(true);
  });

  it("takes an app on the person's own computer", () => {
    expect(callbackAllowed("http://localhost:9999/callback")).toBe(true);
    expect(callbackAllowed("http://127.0.0.1:33418/cb")).toBe(true);
    expect(callbackAllowed("http://[::1]:8080/cb")).toBe(true);
  });

  it("refuses everywhere else", () => {
    expect(callbackAllowed("https://evil.example/cb")).toBe(false);
    expect(callbackAllowed("https://claude.ai.evil.example/api/mcp/auth_callback")).toBe(false);
    expect(callbackAllowed("https://claude.ai/api/mcp/auth_callback/../../steal")).toBe(false);
    expect(callbackAllowed("http://claude.ai/api/mcp/auth_callback")).toBe(false);
    expect(callbackAllowed("https://localhost/cb")).toBe(false);
    expect(callbackAllowed("http://user@localhost/cb")).toBe(false);
    expect(callbackAllowed("http://localhost.evil.example/cb")).toBe(false);
    expect(callbackAllowed("not a url")).toBe(false);
  });
});

describe("authorization server metadata", () => {
  it("names glyn.dev as issuer and registrar, Supabase for sign-in", () => {
    const meta = authorizationServer("https://glyn.dev");
    expect(meta.issuer).toBe("https://glyn.dev");
    expect(meta.registration_endpoint).toBe("https://glyn.dev/oauth/register");
    expect(meta.authorization_endpoint).toMatch(/\/auth\/v1\/oauth\/authorize$/);
    expect(meta.token_endpoint).toMatch(/\/auth\/v1\/oauth\/token$/);
    expect(meta.code_challenge_methods_supported).toEqual(["S256"]);
  });
});
