import { describe, expect, it } from "vitest";

import {
  applyCopies,
  copiedNote,
  findExternalImages,
  isExternalImageUrl,
  replaceExternalImages,
} from "@/lib/external-images";
import { privateAddress, sniffType } from "@/lib/external-images-copy";

const own = ["https://abc.supabase.co", "https://glyn.dev"];
const media = "https://abc.supabase.co/storage/v1/object/public/media/mdx/1-a.png";

describe("isExternalImageUrl", () => {
  it("flags other hosts", () => {
    expect(isExternalImageUrl("https://raw.githubusercontent.com/x/y.png", own)).toBe(true);
    expect(isExternalImageUrl("http://example.com/a.jpg", own)).toBe(true);
    expect(isExternalImageUrl("//cdn.example.com/a.jpg", own)).toBe(true);
  });

  it("leaves our own images alone", () => {
    expect(isExternalImageUrl(media, own)).toBe(false);
    expect(isExternalImageUrl("https://glyn.dev/og.png", own)).toBe(false);
    expect(isExternalImageUrl("/plates/scan.svg", own)).toBe(false);
    expect(isExternalImageUrl("data:image/svg+xml;base64,AAAA", own)).toBe(false);
    expect(isExternalImageUrl("", own)).toBe(false);
  });
});

describe("findExternalImages", () => {
  it("finds Figure, img and Markdown images", () => {
    const mdx = [
      '<Figure src="https://a.com/one.png" alt="One" />',
      "<img alt='x > y' src='https://b.com/two.jpg' />",
      "<Figure",
      '  alt="multi line"',
      '  src={"https://c.com/three.webp"}',
      "/>",
      'Text ![four](https://d.com/four.gif "Title") more.',
      "![five](<https://e.com/five.png>)",
    ].join("\n");
    expect(findExternalImages(mdx, own).map((m) => m.url)).toEqual([
      "https://a.com/one.png",
      "https://b.com/two.jpg",
      "https://c.com/three.webp",
      "https://d.com/four.gif",
      "https://e.com/five.png",
    ]);
  });

  it("skips Media images, links, charts and code", () => {
    const mdx = [
      `<Figure src="${media}" alt="ours" />`,
      "[a link](https://example.com/page.png)",
      '<Chart src="https://example.com/data.json" />',
      "`![inline](https://x.com/inline.png)`",
      "```mdx",
      '<Figure src="https://x.com/fenced.png" alt="" />',
      "```",
    ].join("\n");
    expect(findExternalImages(mdx, own)).toEqual([]);
  });

  it("reports exact positions", () => {
    const mdx = 'a <Figure src="https://a.com/x.png" alt="" /> ![b](https://b.com/y.png)';
    for (const m of findExternalImages(mdx, own)) {
      expect(mdx.slice(m.start, m.end)).toBe(m.url);
    }
  });
});

describe("replaceExternalImages", () => {
  it("swaps every occurrence and nothing else", () => {
    const mdx = [
      '<Figure src="https://a.com/x.png" alt="https://a.com/x.png" />',
      "![again](https://a.com/x.png)",
      "```",
      "![code](https://a.com/x.png)",
      "```",
    ].join("\n");
    const out = replaceExternalImages(mdx, own, new Map([["https://a.com/x.png", media]]));
    expect(out).toBe(
      [
        `<Figure src="${media}" alt="https://a.com/x.png" />`,
        `![again](${media})`,
        "```",
        "![code](https://a.com/x.png)",
        "```",
      ].join("\n"),
    );
  });
});

describe("applyCopies", () => {
  it("rewrites nested strings", () => {
    const values = { content: "![x](https://a.com/x.png)", cover: "https://a.com/x.png", n: 2, tags: ["a"] };
    expect(applyCopies(values, [{ from: "https://a.com/x.png", to: media }])).toEqual({
      content: `![x](${media})`,
      cover: media,
      n: 2,
      tags: ["a"],
    });
    expect(applyCopies(values, undefined)).toBe(values);
  });

  it("words the toast", () => {
    expect(copiedNote([])).toBe("");
    expect(copiedNote([{ from: "a", to: "b" }])).toBe(" · copied 1 outside image into Media");
  });
});

describe("privateAddress", () => {
  it("blocks local and private networks", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "172.20.0.1", "192.168.1.1", "169.254.169.254", "0.0.0.0", "::1", "fd00::1", "::ffff:127.0.0.1"]) {
      expect(privateAddress(ip), ip).toBe(true);
    }
  });
  it("allows public addresses", () => {
    for (const ip of ["185.199.108.133", "8.8.8.8", "2606:4700::1111"]) {
      expect(privateAddress(ip), ip).toBe(false);
    }
  });
});

describe("sniffType", () => {
  const bytes = (...parts: (string | number[])[]) =>
    Uint8Array.from(parts.flatMap((p) => (typeof p === "string" ? [...p].map((c) => c.charCodeAt(0)) : p)));
  it("reads common image headers", () => {
    expect(sniffType(bytes([0x89], "PNG\r\n"))).toBe("image/png");
    expect(sniffType(bytes([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffType(bytes("GIF89a"))).toBe("image/gif");
    expect(sniffType(bytes("RIFF", [0, 0, 0, 0], "WEBPVP8 "))).toBe("image/webp");
    expect(sniffType(bytes('<?xml version="1.0"?>\n<svg xmlns="x">'))).toBe("image/svg+xml");
  });
  it("rejects pages that aren't images", () => {
    expect(sniffType(bytes("<!doctype html><html>"))).toBeNull();
  });
});
