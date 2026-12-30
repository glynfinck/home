import { describe, expect, it } from "vitest";

import { blobUrl, rawUrl, repoOf } from "@/lib/github-repo";
import { commitsBy, layoutOf, readableFiles } from "@/lib/github-sync";

// Which files of a public repository the chat may open. The check itself runs
// against a database and a made-up GitHub in tests/integration/github-sync.test.ts.

const blob = (path: string, size = 100, mode = "100644") => ({ path, size, mode, type: "blob" });
const kept = (...paths: string[]) => readableFiles(paths.map((p) => blob(p)));

describe("readableFiles", () => {
  it("keeps what a person wrote", () => {
    const written = ["Dockerfile", "README.md", "package.json", "app/page.tsx", "lib/deal.py", "q/tables.q", "robot/launch/map.launch"];
    expect(kept(...written)).toEqual(expect.arrayContaining(written));
    expect(kept(...written)).toHaveLength(written.length);
  });

  it("leaves out what a tool wrote, what came from elsewhere and what isn't text", () => {
    expect(
      kept(
        "package-lock.json", "pnpm-lock.yaml", "node_modules/a/index.js", "web/dist/app.js", "vendor/lib.php",
        "static/app.min.js", "api/user_pb2.pb.go", "logo.png", "model.onnx", "report.pdf", "data.csv", "notebook.ipynb",
      ),
    ).toEqual([]);
  });

  it("never points out something that looks like a secret", () => {
    expect(
      kept(".env", ".env.production", "server/.env.local", ".npmrc", "config/credentials.json", "firebase-service-account.json", "secrets.yml", "data/secrets_base.py", "src/secrets.ts", "id_rsa", "server.pem"),
    ).toEqual([]);
  });

  it("leaves out links, empty files and files too long to read", () => {
    expect(readableFiles([blob("a.ts", 0), blob("b.ts", 300_000), blob("c.json", 50_000), blob("d.ts", 10, "120000")])).toEqual([]);
    expect(readableFiles([{ path: "src", mode: "040000", type: "tree" }])).toEqual([]);
  });

  it("puts what is nearest the top first, and stops at a number", () => {
    expect(kept("a/b/c.ts", "z.ts", "a/b.ts")).toEqual(["z.ts", "a/b.ts", "a/b/c.ts"]);
    expect(kept(...Array.from({ length: 5000 }, (_, i) => `src/f${i}.ts`))).toHaveLength(4000);
  });
});

describe("layoutOf", () => {
  it("says what is at the top, the fullest folder first", () => {
    expect(layoutOf(["README.md", "app/a.ts", "lib/a.ts", "lib/b/c.ts"])).toBe("lib (2 files), app (1 file), README.md");
    expect(layoutOf([])).toBe("");
  });
});

describe("commitsBy", () => {
  const commit = (message: string, over: { login?: string | null; date?: string; parents?: number } = {}) => ({
    commit: { message, author: { date: over.date ?? "2026-05-01T10:00:00Z" } },
    author: over.login === null ? null : { login: over.login ?? "Me" },
    parents: Array.from({ length: over.parents ?? 1 }, () => ({})),
  });
  const said = (...commits: ReturnType<typeof commit>[]) => commitsBy(["me", "my-team"], commits).map((c) => c.message);

  it("keeps the first line of each, without the pull request's number", () => {
    expect(said(commit("Deal chores fairly (#12)\n\nA long story\n\nCo-Authored-By: someone <a@b.c>"))).toEqual(["Deal chores fairly"]);
    expect(said(commit("x".repeat(900)))[0]).toHaveLength(200);
  });

  it("leaves out other people's, ones from nobody GitHub knows, and merges", () => {
    expect(
      said(commit("mine"), commit("theirs", { login: "them" }), commit("nobody's", { login: null }), commit("Merge branch 'main'", { parents: 2 }), commit("")),
    ).toEqual(["mine"]);
  });

  it("has the latest first, and stops at a number", () => {
    expect(said(commit("old", { date: "2026-01-01T00:00:00Z" }), commit("new", { date: "2026-06-01T00:00:00+02:00" }))).toEqual(["new", "old"]);
    expect(said(...Array.from({ length: 60 }, (_, i) => commit(`change ${i}`)))).toHaveLength(20);
  });
});

describe("addresses", () => {
  it("knows a repository by any of its links", () => {
    for (const url of ["https://github.com/a/b.c", "https://github.com/a/b.c.git", "http://www.github.com/a/b.c/tree/main/src?x=1"]) {
      expect(repoOf(url), url).toBe("a/b.c");
    }
    for (const url of ["https://github.com/a", "https://gist.github.com/a/b", "https://github.com.evil.test/a/b", "https://glyn.dev/github.com/a/b", ""]) {
      expect(repoOf(url), url).toBeNull();
    }
  });

  it("can't be led out of a repository by a file's name", () => {
    expect(rawUrl("a/b", "c0", "x y/#?.ts")).toBe("https://raw.githubusercontent.com/a/b/c0/x%20y/%23%3F.ts");
    expect(blobUrl("a/b", "c0", "src/a.ts")).toBe("https://github.com/a/b/blob/c0/src/a.ts");
  });
});
