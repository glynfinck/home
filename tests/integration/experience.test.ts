import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { adminClient } from "../helpers/supabase";

// What the database itself promises about experience records, whoever writes
// to it: the admin, Claude through the connector, or an edit in the Supabase
// dashboard. The friendlier refusals the app gives first are tested in
// tests/e2e/mcp.test.ts.

const db = adminClient();
const stamp = Date.now();
const slug = (name: string) => `${name}-${stamp}`;

const record = (name: string, fields: Record<string, unknown> = {}) => ({
  slug: slug(name),
  kind: "project",
  title: name,
  summary: "A test record",
  date: "2024",
  ...fields,
});

async function add(name: string, fields: Record<string, unknown> = {}) {
  const { data, error } = await db.from("experience").insert(record(name, fields)).select("id").single();
  if (error) throw error;
  return data.id as string;
}

const codeOf = async (query: PromiseLike<{ error: { code?: string } | null }>) =>
  (await query).error?.code;

let job: string;
let project: string;
let task: string;

beforeAll(async () => {
  job = await add("job", { kind: "role", date: "2022-01", ended: "2023" });
  project = await add("project", { parent_id: job });
  task = await add("task", { parent_id: project });
});

afterAll(async () => {
  // Children first: a record with others under it can't go.
  for (const id of [task, project, job]) await db.from("experience").delete().eq("id", id);
  await db.from("experience").delete().like("slug", `%-${stamp}`);
  await db.from("experience_kinds").delete().like("slug", `%-${stamp}`);
  await db.from("experience_branches").delete().like("name", `%-${stamp}`);
});

describe("dates", () => {
  it.each(["2024-13", "24", "2024-7", "2024-07-01", "soon", ""])("refuses %j", async (date) => {
    expect(await codeOf(db.from("experience").insert(record("date", { date })))).toBe("23514");
  });

  it("refuses an end before the start", async () => {
    const set = (date: string, ended: string) =>
      codeOf(db.from("experience").update({ date, ended }).eq("id", job));
    expect(await set("2022-01", "2021")).toBe("23514");
    expect(await set("2022-06", "2022-05")).toBe("23514");
    expect(await set("2022", "2021-12")).toBe("23514");
  });

  it("lets a bare year hold any month of it", async () => {
    const set = (date: string, ended: string) =>
      codeOf(db.from("experience").update({ date, ended }).eq("id", job));
    expect(await set("2022-06", "2022")).toBeUndefined();
    expect(await set("2022", "2022-01")).toBeUndefined();
    expect(await set("2022-01", "2022-01")).toBeUndefined();
  });
});

describe("what sits under what", () => {
  const move = (id: string, parent_id: string | null) =>
    codeOf(db.from("experience").update({ parent_id }).eq("id", id));

  it("refuses a loop at any depth", async () => {
    expect(await move(job, job)).toBe("23514");
    expect(await move(job, project)).toBe("23514");
    expect(await move(job, task)).toBe("23514");
  });

  it("allows a move that makes none", async () => {
    expect(await move(task, job)).toBeUndefined();
    expect(await move(task, null)).toBeUndefined();
    expect(await move(task, project)).toBeUndefined();
  });

  it("refuses to delete a record others sit under", async () => {
    expect(await codeOf(db.from("experience").delete().eq("id", project))).toBe("23503");
  });

  it("refuses a parent that isn't there", async () => {
    expect(await move(task, "00000000-0000-4000-8000-000000000000")).toBe("23503");
  });
});

describe("named branches", () => {
  const branch = (name: string, merged_into: string | null = null, split_from: string | null = null) => ({
    id: crypto.randomUUID(),
    name: slug(name),
    split_from,
    merged_into,
  });
  const connect = (p_branches: object[], p_records: object[]) =>
    codeOf(db.rpc("connect_experience", { p_branches, p_records }));
  const placeOf = async (id: string) =>
    (await db.from("experience").select("parent_id, branch_id").eq("id", id).single()).data;
  const branchById = async (id: string) =>
    (await db.from("experience_branches").select("name, split_from, merged_into").eq("id", id).maybeSingle())
      .data;

  let course: string;
  let puzzles: string;
  beforeAll(async () => {
    course = await add("course", { date: "2020" });
    puzzles = await add("puzzles", { date: "2021", parent_id: job });
  });

  it("saves a branch, what is on it and what it led to in one go", async () => {
    const learning = branch("learning", job);
    const on = (id: string) => ({ id, parent_id: null, branch_id: learning.id });
    expect(await connect([learning], [on(course), on(puzzles)])).toBeUndefined();
    expect(await placeOf(puzzles)).toEqual({ parent_id: null, branch_id: learning.id });
    expect(await branchById(learning.id)).toEqual({ name: learning.name, split_from: null, merged_into: job });

    // With its last record gone, so is the branch.
    const off = (id: string) => ({ id, parent_id: null, branch_id: null });
    expect(await connect([], [off(course), off(puzzles)])).toBeUndefined();
    expect(await branchById(learning.id)).toBeNull();
  });

  it("lets two branches trade names, and two records trade places", async () => {
    const [a, b] = [branch("a"), branch("b")];
    await connect([a, b], [
      { id: course, parent_id: null, branch_id: a.id },
      { id: puzzles, parent_id: null, branch_id: b.id },
    ]);
    expect(await connect([{ ...a, name: b.name }, { ...b, name: a.name }], [])).toBeUndefined();
    expect(await branchById(a.id)).toMatchObject({ name: b.name });

    // One under the other, then the other way round.
    await connect([], [
      { id: course, parent_id: null, branch_id: null },
      { id: puzzles, parent_id: course, branch_id: null },
    ]);
    expect(
      await connect([], [
        { id: course, parent_id: puzzles, branch_id: null },
        { id: puzzles, parent_id: null, branch_id: null },
      ]),
    ).toBeUndefined();
    expect(await placeOf(course)).toEqual({ parent_id: puzzles, branch_id: null });
  });

  it("changes nothing when part of it is refused", async () => {
    const whole = branch("whole");
    const put = { id: puzzles, parent_id: null, branch_id: whole.id };
    // Under itself, on a branch that isn't there, and in two places at once.
    expect(await connect([whole], [put, { id: course, parent_id: course, branch_id: null }])).toBe("23514");
    expect(
      await connect([whole], [put, { id: course, parent_id: null, branch_id: crypto.randomUUID() }]),
    ).toBe("23503");
    expect(await connect([whole], [put, { id: course, parent_id: job, branch_id: whole.id }])).toBe("23514");
    expect(await branchById(whole.id)).toBeNull();
    expect((await placeOf(puzzles))?.branch_id).toBeNull();
  });

  it("stays when the job it led to goes, and leaves its records when it goes itself", async () => {
    const goal = await add("goal", { kind: "role", date: "2030" });
    const away = branch("away", goal);
    await connect([away], [{ id: course, parent_id: null, branch_id: away.id }]);
    await db.from("experience").delete().eq("id", goal);
    expect(await branchById(away.id)).toMatchObject({ name: away.name, merged_into: null });
    await db.from("experience_branches").delete().eq("id", away.id);
    expect(await placeOf(course)).toEqual({ parent_id: null, branch_id: null });
  });

  it("breaks one off from another, in any order, and leaves it on the career line when that one goes", async () => {
    const first = branch("first");
    const off = branch("off", course, first.id);
    const on = (id: string, branch_id: string) => ({ id, parent_id: null, branch_id });
    // The spin-off comes before what it broke off from.
    expect(await connect([off, first], [on(course, first.id), on(puzzles, off.id)])).toBeUndefined();
    expect(await branchById(off.id)).toEqual({ name: off.name, split_from: first.id, merged_into: course });

    expect(await connect([{ ...off, split_from: off.id }], [])).toBe("23514");
    expect(await connect([{ ...off, split_from: crypto.randomUUID() }], [])).toBe("23503");

    expect(await connect([], [{ id: course, parent_id: null, branch_id: null }])).toBeUndefined();
    expect(await branchById(first.id)).toBeNull();
    expect(await branchById(off.id)).toMatchObject({ split_from: null });
  });
});

describe("kinds", () => {
  it("refuses a kind that isn't there", async () => {
    expect(await codeOf(db.from("experience").insert(record("odd", { kind: "nope" })))).toBe("23503");
  });

  it("renames follow through to the records, and a kind in use stays", async () => {
    const kind = slug("talk");
    await db.from("experience_kinds").insert({ slug: kind, name: kind });
    const id = await add("talk-record", { kind });
    const renamed = slug("speech");
    expect(await codeOf(db.from("experience_kinds").update({ slug: renamed }).eq("slug", kind))).toBeUndefined();
    const { data } = await db.from("experience").select("kind").eq("id", id).single();
    expect(data?.kind).toBe(renamed);
    expect(await codeOf(db.from("experience_kinds").delete().eq("slug", renamed))).toBe("23503");
  });
});

describe("what a record points at", () => {
  it("outlives the project page it borrows from", async () => {
    const { data: page, error } = await db
      .from("projects")
      .insert({ slug: slug("page"), title: "Page", summary: "A test project" })
      .select("id")
      .single();
    if (error) throw error;
    const id = await add("borrower", { project_id: page.id });
    await db.from("projects").delete().eq("id", page.id);
    const { data } = await db.from("experience").select("title, project_id").eq("id", id).single();
    expect(data).toEqual({ title: "borrower", project_id: null });
  });

  it("holds each proof link once, and takes them with it", async () => {
    const id = await add("proven");
    const link = { experience_id: id, label: "code", url: "https://example.com/code" };
    expect(await codeOf(db.from("experience_evidence").insert(link))).toBeUndefined();
    expect(await codeOf(db.from("experience_evidence").insert(link))).toBe("23505");
    expect(
      await codeOf(db.from("experience_evidence").insert({ ...link, url: "javascript:alert(1)" })),
    ).toBe("23514");
    await db.from("experience").delete().eq("id", id);
    const { count } = await db
      .from("experience_evidence")
      .select("id", { count: "exact", head: true })
      .eq("experience_id", id);
    expect(count).toBe(0);
  });
});

it("starts as a draft", async () => {
  const id = await add("fresh");
  const { data } = await db.from("experience").select("status").eq("id", id).single();
  expect(data?.status).toBe("draft");
});
