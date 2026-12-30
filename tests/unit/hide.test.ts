import { describe, expect, it } from "vitest";

import { hidePrivate } from "@/lib/chat/hide";

// The numbers are from ranges kept for fiction, the keys are made up.
describe("hidePrivate", () => {
  it("hides phone numbers", () => {
    for (const phone of ["+44 7700 900123", "+447700900123", "+1 (604) 555-0123", "+1-604-555-0123", "(604) 555-0123", "604-555-0123", "604.555.0123", "07700 900123", "07700900123"]) {
      expect(hidePrivate(`- Phone: ${phone}\n- GitHub`), phone).toBe("- Phone: [phone number]\n- GitHub");
    }
    expect(hidePrivate('<a href="tel:+447700900123">Call</a>')).toBe('<a href="tel:[phone number]">Call</a>');
  });

  it("hides keys and passwords", () => {
    const key = "a1B2".repeat(8);
    for (const line of [`ghp_${key}`, `github_pat_${key}`, `sk-ant-${key}`, `sk_live_${key}`, "AKIAABCDEFGHIJKLMNOP", `xoxb-${key}`, `eyJ${key}.${key}.${key}`]) {
      expect(hidePrivate(`use ${line} here`), line).toBe("use [hidden] here");
    }
    expect(hidePrivate("postgresql://trader:hunter2@db.test:5432/x")).toBe("postgresql://trader:[hidden]@db.test:5432/x");
    expect(hidePrivate('KRAKEN_API_KEY = "Zm9vYmFyYmF6"')).toBe('KRAKEN_API_KEY = "[hidden]"');
    expect(hidePrivate(`{ "password": "correct-horse" }`)).toBe(`{ "password": "[hidden]" }`);
  });

  it("keeps every line where it was", () => {
    const file = "a\n-----BEGIN RSA PRIVATE KEY-----\nabc\ndef\n-----END RSA PRIVATE KEY-----\nb";
    expect(hidePrivate(file)).toBe("a\n[hidden]\n[hidden]\n[hidden]\n[hidden]\nb");
  });

  it("leaves code alone", () => {
    const code = [
      "const at = 1798623645576; // 2026-12-30",
      "x = y +12 * 3.14159265358979",
      "id: 3e2b0b86-d721-466c-9a7d-b3209c2797e2",
      "[100, 200, 3000], 192.168.100.200, 5432:5432",
      "const token = process.env.API_TOKEN;",
      'api_key = os.environ["KRAKEN_API_KEY"]',
      "https://github.com/jonzapp/jonz/blob/main/README.md",
      'secret = Secret.load("kraken")',
    ].join("\n");
    expect(hidePrivate(code)).toBe(code);
  });
});
