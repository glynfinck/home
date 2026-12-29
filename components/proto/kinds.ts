/** The starting list. In the real build these are rows Glyn can add to, not code. */
export const KINDS = {
  role: { label: "Job", career: true, parts: ["the job", "day to day"] },
  project: { label: "Project", career: false, parts: ["what it is", "what I did", "what changed", "my part"] },
  improvement: { label: "Improvement", career: false, parts: ["problem", "what I did", "what changed", "my part"] },
  competition: { label: "Competition", career: false, parts: ["the brief", "what we built", "how it went", "my part"] },
  research: { label: "Research", career: false, parts: ["question", "what I did", "what I found"] },
  education: { label: "Education", career: true, parts: ["what I studied", "worth knowing"] },
  award: { label: "Award", career: false, parts: ["what it was for"] },
} as const satisfies Record<string, { label: string; career: boolean; parts: readonly string[] }>;
export type KindId = keyof typeof KINDS;
