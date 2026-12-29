import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { checkLinks } from "@/lib/link-check";

import { adminClient } from "../helpers/supabase";

// The daily check against the database, with made-up answers in place of the
// internet: it runs once a day, and a link has to fail on two days to count.

const db = adminClient();
const SLUG = "link-check-test";
const [GOOD, BAD, DRAFT] = ["good", "bad", "draft"].map((name) => `https://${name}.example/proof`);

const clear = async () => {
  for (const run of [
    db.from("link_checks").delete().neq("url", ""),
    db.from("link_check_days").delete().gte("day", "2000-01-01"),
  ]) {
    const { error } = await run;
    if (error) throw error;
  }
};
/** Moves everything known back a day, so the next check is tomorrow's. */
const sleep = async () => {
  const { data, error } = await db.from("link_checks").select("url, status, checked_at, failing_since");
  if (error) throw error;
  const back = (at: string) => new Date(Date.parse(at) - 86_400_000).toISOString();
  await db.from("link_checks").upsert(
    data.map((row) => ({
      ...row,
      checked_at: back(row.checked_at),
      failing_since: row.failing_since && back(row.failing_since),
    })),
  );
  await db.from("link_check_days").delete().gte("day", "2000-01-01");
};
const broken = async () =>
  (await db.from("link_checks").select("url").eq("broken", true)).data!.map((row) => row.url);
const answers = (bad: number | null) => async (url: string) => (url === BAD ? bad : 200);

beforeAll(async () => {
  const kind = (await db.from("experience_kinds").select("slug").eq("career", false).limit(1).single()).data!.slug;
  const add = async (slug: string, status: string, urls: string[]) => {
    const { data, error } = await db
      .from("experience")
      .insert({ slug, title: slug, summary: slug, kind, date: "2020", status })
      .select("id")
      .single();
    if (error) throw error;
    const rows = urls.map((url, i) => ({ experience_id: data.id, label: url, url, sort_order: i }));
    const { error: failed } = await db.from("experience_evidence").insert(rows);
    if (failed) throw failed;
  };
  await add(SLUG, "published", [GOOD, BAD]);
  await add(`${SLUG}-draft`, "draft", [DRAFT]);
});
beforeEach(clear);
afterAll(async () => {
  await clear();
  await db.from("experience").delete().like("slug", `${SLUG}%`);
});

describe("the daily link check", () => {
  it("opens each published link once, and no draft's", async () => {
    const asked: string[] = [];
    await checkLinks(async (url) => (asked.push(url), 200));
    expect(asked).toEqual(expect.arrayContaining([GOOD, BAD]));
    expect(asked).not.toContain(DRAFT);
    expect(new Set(asked).size).toBe(asked.length);
  });

  it("runs once a day, however many ask at the same moment", async () => {
    const runs = await Promise.all(Array.from({ length: 5 }, () => checkLinks(answers(200))));
    expect(runs.filter(Boolean)).toHaveLength(1);
    expect(await checkLinks(answers(200))).toBeNull();
  });

  it("calls a link broken on its second bad day, and takes it back when it opens", async () => {
    expect(await checkLinks(answers(404))).toMatchObject({ broken: 0, changed: false });
    await sleep();
    expect(await checkLinks(answers(null))).toMatchObject({ broken: 1, changed: true });
    expect(await broken()).toEqual([BAD]);
    await sleep();
    expect(await checkLinks(answers(404))).toMatchObject({ broken: 1, changed: false });
    await sleep();
    expect(await checkLinks(answers(200))).toMatchObject({ broken: 0, changed: true });
    expect(await broken()).toEqual([]);
  });

  it("forgets a link nothing points at any more", async () => {
    const old = "https://gone.example";
    await db.from("link_checks").insert({ url: old, status: 200 });
    await checkLinks(answers(200));
    expect((await db.from("link_checks").select("url").eq("url", old)).data).toEqual([]);
  });
});
