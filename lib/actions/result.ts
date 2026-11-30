/** What an admin page's server action answers its form. */
export type ActionResult =
  | { ok: true; id?: string; message?: string }
  | { ok: false; error: string };
